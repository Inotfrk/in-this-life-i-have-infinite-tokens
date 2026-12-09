import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import {
  PSEUDO_LIMITS, SYMBOL_BAR_TOKENS, formatDiagnostic, getActivePseudoFile,
  isSafeVirtualFileName, utf8ByteLength, type PseudoRunResult, type PseudoWorkspaceAction,
  type PseudoWorkspaceState,
} from '../domain/pseudocodeEngine.ts';
import { PSEUDO_EXERCISES, type PseudoExerciseId } from '../domain/pseudocodeExercises.ts';
import { useKeyboardNav } from '../hooks/useKeyboardNav.ts';
import { usePseudocodeRun } from '../hooks/usePseudocodeRun.ts';
import { MIN_TAP_TARGET, type ThemeMode } from '../theme/cartoonTokens.ts';
import { PseudocodeResultsPanel, type PseudoResultTab } from './PseudocodeResultsPanel.tsx';
import { PseudocodeSourceEditor } from './PseudocodeSourceEditor.tsx';

interface CoachContext {
  stageLabel?: string;
  contextSummary?: string;
  latestErrorCode?: string;
  latestErrorText?: string;
}

export interface PseudocodeLabScreenProps {
  state: PseudoWorkspaceState;
  onDispatch: (action: PseudoWorkspaceAction) => void;
  reducedMotion?: boolean;
  themeMode?: ThemeMode;
  soundEnabled?: boolean;
  keyboardEnabled?: boolean;
  onOpenCoach: (opts?: CoachContext) => void;
  onContextChange?: (context: CoachContext) => void;
  onStepChange?: (info: { sectionLabel: string; stepBadge: string }) => void;
}

const LIGHT = {
  backdrop: '#edf2f8', surface: '#ffffff', border: '#dce4ee', inset: '#f4f7fb',
  ink: '#15253c', muted: '#53657a', accent: '#2354ba', accentTint: '#eaf0ff',
  primaryText: '#ffffff', danger: '#a12937', dangerBg: '#fff0f1', success: '#116644',
};
const DARK: typeof LIGHT = {
  backdrop: '#17191e', surface: '#202227', border: '#454850', inset: '#10151d',
  ink: '#f3f4f6', muted: '#bec3cd', accent: '#bed2ff', accentTint: '#27344e',
  primaryText: '#18233a', danger: '#ffb6bf', dangerBg: '#45272d', success: '#a2e2bc',
};
type LabColors = typeof LIGHT;
type FilePrompt = 'rename' | 'delete' | 'reset';

const CONCEPTS = ['赋值与表达式', '条件分支', '循环与累加'];
const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

function haptic(result: PseudoRunResult, reducedMotion?: boolean) {
  if (Platform.OS === 'web' || reducedMotion) return;
  const type = result.status === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error;
  if (result.status !== 'cancelled') void Haptics.notificationAsync(type).catch(() => undefined);
}

function LabButton({
  title, label, onPress, colors, tone = 'default', disabled, selected, role = 'button', expanded,
}: {
  title: string;
  label?: string;
  onPress: () => void;
  colors: LabColors;
  tone?: 'default' | 'primary' | 'danger' | 'quiet';
  disabled?: boolean;
  selected?: boolean;
  role?: 'button' | 'tab';
  expanded?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  let background = colors.surface;
  let text = colors.ink;
  if (tone === 'primary') {
    background = colors.accent;
    text = colors.primaryText;
  } else if (tone === 'danger') {
    background = colors.dangerBg;
    text = colors.danger;
  } else if (selected) {
    background = colors.accentTint;
    text = colors.accent;
  }

  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label ?? title}
      accessibilityState={{ disabled, selected, expanded }}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, {
          backgroundColor: background,
          borderColor: focused || tone === 'primary' ? colors.accent : tone === 'quiet' ? 'transparent' : colors.border,
          opacity: disabled ? 0.4 : pressed ? 0.76 : 1,
        },
        focused && { shadowColor: colors.accent, shadowOpacity: 0.38, shadowRadius: 3, shadowOffset: { width: 0, height: 0 } },
      ]}
    >
      <Text style={[styles.buttonText, { color: text }]}>{title}</Text>
    </Pressable>
  );
}

function offsetAt(source: string, line: number, column: number): number {
  const lines = source.split('\n');
  const index = Math.min(lines.length - 1, Math.max(0, line - 1));
  const lineStart = lines.slice(0, index).reduce((offset, text) => offset + text.length + 1, 0);
  // Diagnostic columns count characters; DOM/native selections count UTF-16 code units.
  const prefix = Array.from(lines[index]).slice(0, Math.max(0, column - 1)).join('');
  return lineStart + prefix.length;
}

export function PseudocodeLabScreen({
  state, onDispatch, reducedMotion, themeMode = 'light', keyboardEnabled = true,
  onOpenCoach, onContextChange, onStepChange,
}: PseudocodeLabScreenProps) {
  const { width } = useWindowDimensions();
  const fullWorkbench = width >= 1000;
  const splitResults = width >= 900;
  const colors = themeMode === 'dark' ? DARK : LIGHT;
  const active = getActivePseudoFile(state);
  const exercise = PSEUDO_EXERCISES.find((item) => item.id === active.exerciseId);
  const lastRun = state.runsByFileId[active.id];
  const stale = lastRun !== undefined && lastRun.source !== active.content;
  const lastResult = useMemo(() => {
    const result = lastRun?.result;
    if (!result) return null;
    if (!result.diagnostic) return result;
    const { code, line, column, detail } = result.diagnostic;
    return { ...result, diagnostic: formatDiagnostic(code, state.locale, line, column, detail) };
  }, [lastRun, state.locale]);
  const diagnostic = stale ? null : lastResult?.diagnostic;
  const [resultTab, setResultTab] = useState<PseudoResultTab>('output');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [prompt, setPrompt] = useState<FilePrompt | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState('');
  const [sourceError, setSourceError] = useState('');
  const [selection, setSelection] = useState<{ fileId: string; start: number; end: number } | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ offset: number } | null>(null);
  const pageScroll = useRef<ScrollView>(null);
  const resultPosition = useRef({ board: 0, main: 0, panel: 0 });

  const { activity, start, stop } = usePseudocodeRun((action) => {
    onDispatch(action);
    haptic(action.result, reducedMotion);
  });
  const activeActivity = activity?.fileId === active.id ? activity.phase : undefined;
  const runningElsewhere = activity !== null && activity.fileId !== active.id;

  const context = useMemo<CoachContext>(() => ({
    stageLabel: exercise?.title ?? active.name,
    contextSummary: exercise?.goal ?? '当前在伪代码工作台，使用试点语法。',
    latestErrorCode: diagnostic?.code,
    latestErrorText: diagnostic?.message,
  }), [active.name, exercise, diagnostic]);

  useEffect(() => {
    onContextChange?.(context);
  }, [context, onContextChange]);
  useEffect(() => {
    onStepChange?.({
      sectionLabel: active.name,
      stepBadge: state.mastered ? '已通关' : state.completedExerciseIds.length + '/' + PSEUDO_EXERCISES.length + ' 练习',
    });
  }, [active.name, state.mastered, state.completedExerciseIds.length, onStepChange]);

  function run() {
    if (prompt || !start(active, state.locale, exercise)) return;
    setResultTab('output');
  }

  const shortcutsRef = useRef({ run, escape });
  shortcutsRef.current = { run, escape };
  const shortcuts = useMemo(() => [
    { key: 'Enter', ctrlOrMeta: true, handler: () => shortcutsRef.current.run() },
    { key: 'Escape', handler: () => shortcutsRef.current.escape() },
  ], []);
  const { getFocusProps, getFocusStyle } = useKeyboardNav({ enabled: keyboardEnabled, shortcuts });

  function escape() {
    if (prompt) setPrompt(null);
    else if (activity) stop();
  }

  function select(action: PseudoWorkspaceAction) {
    setPrompt(null);
    setHintOpen(false);
    setSourceError('');
    setFocusRequest(null);
    setSelection(null);
    onDispatch(action);
    if (!fullWorkbench) pageScroll.current?.scrollTo({ y: 0, animated: false });
  }

  const selectRange = useCallback((startOffset: number, endOffset: number) => {
    setSelection({ fileId: active.id, start: startOffset, end: endOffset });
  }, [active.id]);
  const cursor = selection?.fileId === active.id ? Math.min(active.content.length, selection.start) : 0;
  const prefix = active.content.slice(0, cursor);
  const caretLine = prefix.split('\n').length;
  const caretColumn = Array.from(prefix.slice(prefix.lastIndexOf('\n') + 1)).length + 1;

  function jump(line: number, column: number) {
    setFocusRequest({ offset: offsetAt(active.content, line, column) });
  }

  function changeSource(source: string): boolean {
    if (utf8ByteLength(source) > PSEUDO_LIMITS.maxSourceBytes) {
      setSourceError('单个文件最多 64 KiB。未接受本次修改，之前的源码仍保留。');
      return false;
    }
    setSourceError('');
    if (source !== active.content) onDispatch({ type: 'edit-source', content: source });
    return true;
  }

  function insertSymbol(token: string) {
    const range = selection?.fileId === active.id ? selection : undefined;
    const startOffset = Math.min(active.content.length, range?.start ?? active.content.length);
    const endOffset = Math.min(active.content.length, range?.end ?? active.content.length);
    const next = active.content.slice(0, startOffset) + token + active.content.slice(endOffset);
    if (changeSource(next)) setFocusRequest({ offset: startOffset + token.length });
  }

  function rename() {
    const name = nameDraft.trim();
    if (!isSafeVirtualFileName(name)) {
      setNameError('请使用 1–64 个字符，且不要包含路径分隔符或连续的点。');
      return;
    }
    if (state.files.some((file) => file.id !== active.id && file.name.toLowerCase() === name.toLowerCase())) {
      setNameError('已有同名文件，请换一个名字。');
      return;
    }
    onDispatch({ type: 'rename-file', fileId: active.id, name });
    setPrompt(null);
  }

  function openExercise(exerciseId: PseudoExerciseId) {
    select({ type: 'open-exercise', exerciseId });
    setSidebarOpen(false);
  }

  const fileLimit = state.files.length >= PSEUDO_LIMITS.maxVirtualFiles;
  const cardStyle = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }];
  const textStyle = { color: colors.ink };
  const mutedStyle = { color: colors.muted };
  const runningLabel = activity?.phase === 'check' ? '验证中' : '运行中';

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={pageScroll}
        style={[styles.fill, { backgroundColor: colors.backdrop }]}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
      >
        <View style={[styles.workbench, { paddingHorizontal: width < 540 ? 12 : 22 }]}>
          <View style={styles.masthead}>
            <View style={styles.mastheadCopy}>
              <Text accessibilityRole="header" style={[styles.title, textStyle]}>伪代码工作台</Text>
              <Text style={[styles.body, mutedStyle]}>试点语法 · 与 IGCSE / A-Level 考试语法不同</Text>
            </View>
            <View style={styles.actions}>
              {!fullWorkbench && <LabButton
                title="文件与练习"
                onPress={() => setSidebarOpen((open) => !open)}
                expanded={sidebarOpen}
                colors={colors}
              />}
              <LabButton title="语法速查" onPress={() => setReferenceOpen((open) => !open)} expanded={referenceOpen} colors={colors} />
              <LabButton title="问助教" onPress={() => onOpenCoach(context)} colors={colors} />
            </View>
          </View>

          {referenceOpen && <View style={[cardStyle, styles.reference]}>
            <Text accessibilityRole="header" style={[styles.cardTitle, textStyle]}>试点语法速查</Text>
            <View style={styles.referenceGrid}>
              <View style={styles.referenceItem}>
                <Text style={[styles.label, textStyle]}>赋值和输出</Text>
                <Text style={[styles.code, textStyle]}>{'score <- 10\nOUTPUT score\n# 以井号开始的内容是注释'}</Text>
              </View>
              <View style={styles.referenceItem}>
                <Text style={[styles.label, textStyle]}>条件分支</Text>
                <Text style={[styles.code, textStyle]}>{'IF score >= 8 THEN\n  OUTPUT "通过"\nELSE\n  OUTPUT "重试"\nENDIF'}</Text>
              </View>
              <View style={styles.referenceItem}>
                <Text style={[styles.label, textStyle]}>循环</Text>
                <Text style={[styles.code, textStyle]}>{'WHILE score < 12 DO\n  score <- score + 1\nENDWHILE'}</Text>
              </View>
            </View>
            <Text style={[styles.caption, mutedStyle]}>算术：+、-、*。比较：=、&lt;&gt;、&lt;、&lt;=、&gt;、&gt;=。程序在本地解释器中运行。</Text>
          </View>}

          <View
            style={[styles.board, fullWorkbench && styles.rowTop]}
            onLayout={(event) => { resultPosition.current.board = event.nativeEvent.layout.y; }}
          >
            {(fullWorkbench || sidebarOpen) && (
              <View style={[styles.rail, fullWorkbench && styles.railWide]}>
                <View style={[cardStyle, styles.sidebarCard]}>
                  <View style={styles.between}>
                    <Text accessibilityRole="header" aria-level={2} style={[styles.cardTitle, textStyle]}>文件</Text>
                    <LabButton title="＋ 新建" label="新建虚拟伪代码文件" disabled={fileLimit} colors={colors} onPress={() => {
                      select({ type: 'create-file' });
                      setSidebarOpen(false);
                    }} />
                  </View>
                  <View accessibilityRole="tablist" accessibilityLabel="伪代码文件" style={styles.itemList}>
                    {state.files.map((file) => {
                      const selected = file.id === active.id;
                      const focusId = 'file-' + file.id;
                      return <Pressable
                        key={file.id}
                        accessibilityRole="tab"
                        accessibilityLabel={file.name}
                        accessibilityState={{ selected }}
                        onPress={() => {
                          select({ type: 'select-file', fileId: file.id });
                          setSidebarOpen(false);
                        }}
                        {...getFocusProps(focusId)}
                        style={[
                          styles.listItem, {
                            backgroundColor: selected ? colors.accentTint : colors.surface,
                            borderColor: selected ? colors.accentTint : 'transparent',
                          }, getFocusStyle(focusId),
                        ]}
                      >
                        <Text style={[styles.fileMark, { color: selected ? colors.accent : colors.muted }]}>{'</>'}</Text>
                        <Text numberOfLines={1} style={[styles.fileName, { color: selected ? colors.accent : colors.ink }]}>{file.name}</Text>
                      </Pressable>;
                    })}
                  </View>
                  <Text style={[styles.caption, mutedStyle]}>{state.files.length}/{PSEUDO_LIMITS.maxVirtualFiles} 个文件{fileLimit ? ' · 已达上限' : ' · 本次会话'}</Text>
                </View>

                <View style={[cardStyle, styles.sidebarCard]}>
                  <View style={styles.between}>
                    <Text accessibilityRole="header" aria-level={2} style={[styles.cardTitle, textStyle]}>算法练习</Text>
                    <Text style={[styles.caption, mutedStyle]}>{state.completedExerciseIds.length}/{PSEUDO_EXERCISES.length} 通过</Text>
                  </View>
                  <View style={styles.itemList}>
                    {PSEUDO_EXERCISES.map((item, index) => {
                      const selected = item.id === active.exerciseId;
                      const passed = state.completedExerciseIds.includes(item.id);
                      const disabled = fileLimit && !state.files.some((file) => file.exerciseId === item.id);
                      const focusId = 'exercise-' + item.id;
                      return <Pressable
                        key={item.id}
                        accessibilityRole="button"
                        accessibilityLabel={item.title + (passed ? '，已通过' : '')}
                        accessibilityState={{ selected, disabled }}
                        disabled={disabled}
                        onPress={() => openExercise(item.id)}
                        {...getFocusProps(focusId)}
                        style={[
                          styles.listItem, {
                            backgroundColor: selected ? colors.accentTint : colors.inset,
                            borderColor: selected ? colors.accent : colors.inset,
                            opacity: disabled ? 0.5 : 1,
                          }, getFocusStyle(focusId),
                        ]}
                      >
                        <View style={styles.exerciseCopy}>
                          <Text style={[styles.label, textStyle]}>{item.title}</Text>
                          <Text style={[styles.caption, mutedStyle]}>{CONCEPTS[index]}</Text>
                        </View>
                        {passed && <Text style={[styles.label, { color: colors.success }]}>✓</Text>}
                      </Pressable>;
                    })}
                  </View>
                </View>
              </View>
            )}

            <View
              style={[styles.main, splitResults && styles.rowTop]}
              onLayout={(event) => { resultPosition.current.main = event.nativeEvent.layout.y; }}
            >
              <View style={[cardStyle, styles.editor]}>
                <View style={styles.editorTop}>
                  <View style={styles.editorTitle}>
                    <Text accessibilityRole="header" aria-level={2} style={[styles.cardTitle, textStyle]}>源代码</Text>
                    <Text numberOfLines={1} style={[styles.fileName, mutedStyle]}>{active.name}</Text>
                  </View>
                  {activity
                    ? <LabButton title="■ 停止" label="停止运行伪代码" onPress={stop} colors={colors} tone="danger" />
                    : <LabButton title={exercise ? '▶ 运行并验题' : '▶ 运行'} label={exercise ? '运行并验题' : '运行当前伪代码'} onPress={run} colors={colors} tone="primary" disabled={prompt !== null} />}
                </View>
                {runningElsewhere && <Text accessibilityLiveRegion="polite" style={[styles.caption, mutedStyle]}>
                  {runningLabel}：{activity.fileName}。当前文件仍可编辑。
                </Text>}

                {exercise && <View style={[styles.task, { backgroundColor: colors.inset, borderColor: colors.border }]}>
                  <View style={styles.between}>
                    <Text accessibilityRole="header" aria-level={3} style={[styles.taskTitle, textStyle]}>{exercise.title}</Text>
                    <LabButton title={hintOpen ? '收起提示' : '查看提示'} onPress={() => setHintOpen((open) => !open)} colors={colors} tone="quiet" expanded={hintOpen} />
                  </View>
                  <Text style={[styles.body, textStyle]}>{exercise.goal}</Text>
                  <Text style={[styles.caption, mutedStyle]}>
                    样例：{Object.entries(exercise.cases[0].variables).map(([name, value]) => name + ' = ' + value).join('，')} → {exercise.cases[0].expected.join(' / ')}
                  </Text>
                  {hintOpen && <Text style={[styles.body, { color: colors.accent }]}>{exercise.hint}</Text>}
                </View>}

                <PseudocodeSourceEditor
                  key={active.id}
                  source={active.content}
                  height={splitResults ? 328 : 280}
                  themeMode={themeMode}
                  focusRequest={focusRequest}
                  problemLine={activeActivity ? undefined : diagnostic?.line ?? undefined}
                  onChange={changeSource}
                  onSelect={selectRange}
                  onRun={run}
                  onEscape={activity || prompt ? escape : undefined}
                  keyboardEnabled={keyboardEnabled}
                />

                {sourceError !== '' && <Text accessibilityRole="alert" style={[styles.caption, { color: colors.danger }]}>
                  {sourceError}
                </Text>}

                <View style={styles.symbolRow} accessibilityLabel="快速插入符号">
                  {SYMBOL_BAR_TOKENS.map((token) => (
                    <LabButton
                      key={token}
                      title={token}
                      label={'插入符号 ' + token}
                      colors={colors}
                      onPress={() => insertSymbol(token)}
                    />
                  ))}
                </View>
                <View style={[styles.between, styles.editorFooter, { borderTopColor: colors.border }]}>
                  <Text style={[styles.caption, mutedStyle]}>
                    第 {caretLine} 行 · 第 {caretColumn} 列
                    {Platform.OS === 'web' && width >= 620 ? ' · Ctrl/⌘+Enter 运行，Esc 停止' : ''}
                  </Text>
                  <View style={styles.actions}>
                    {!splitResults && lastResult && <LabButton title="查看结果" colors={colors} onPress={() => {
                      const { board, main, panel } = resultPosition.current;
                      pageScroll.current?.scrollTo({ y: board + main + panel, animated: !reducedMotion });
                    }} />}
                    <LabButton title="重命名" label={'重命名当前文件 ' + active.name} colors={colors} tone="quiet" onPress={() => {
                      setNameDraft(active.name);
                      setNameError('');
                      setPrompt('rename');
                    }} />
                    <LabButton title="删除" label={'删除当前文件 ' + active.name} colors={colors} tone="quiet" disabled={state.files.length === 1 || activity !== null}
                      onPress={() => setPrompt('delete')} />
                    <LabButton title="重置" label="重置伪代码工作区" colors={colors} tone="quiet" disabled={activity !== null}
                      onPress={() => setPrompt('reset')} />
                  </View>
                </View>
                {prompt && <View style={[styles.task, styles.filePrompt, { backgroundColor: colors.inset, borderColor: colors.border }]}>
                  {prompt === 'rename' ? <>
                    <Text style={[styles.label, textStyle]}>重命名文件</Text>
                    <TextInput
                      accessibilityLabel="新文件名"
                      value={nameDraft}
                      onChangeText={(name) => { setNameDraft(name); setNameError(''); }}
                      onSubmitEditing={rename}
                      autoFocus
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[styles.nameInput, textStyle, { borderColor: colors.border, backgroundColor: colors.surface }]}
                    />
                    {nameError !== '' && <Text accessibilityRole="alert" style={[styles.caption, { color: colors.danger }]}>{nameError}</Text>}
                    <View style={styles.actions}>
                      <LabButton title="保存名称" onPress={rename} colors={colors} tone="primary" />
                      <LabButton title="取消" onPress={() => setPrompt(null)} colors={colors} />
                    </View>
                  </> : <>
                    <Text style={[styles.body, textStyle]}>{prompt === 'delete'
                      ? '删除「' + active.name + '」？该文件的源码和结果会被移除。'
                      : '重置后本次会话的文件、运行结果和练习进度都会清除。'}</Text>
                    <View style={styles.actions}>
                      <LabButton title={prompt === 'delete' ? '确认删除' : '确认重置'} colors={colors} tone="danger" onPress={() => {
                        if (prompt === 'delete') select({ type: 'delete-file', fileId: active.id });
                        else {
                          select({ type: 'reset-workspace' });
                          setResultTab('output');
                        }
                      }} />
                      <LabButton title="取消" onPress={() => setPrompt(null)} colors={colors} />
                    </View>
                  </>}
                </View>}
              </View>

              <View
                style={splitResults ? styles.resultsWide : styles.results}
                onLayout={(event) => { resultPosition.current.panel = event.nativeEvent.layout.y; }}
              >
                <PseudocodeResultsPanel
                  themeMode={themeMode}
                  tab={resultTab}
                  onTabChange={setResultTab}
                  source={active.content}
                  locale={state.locale}
                  result={lastResult}
                  checks={lastRun?.checks}
                  activity={activeActivity}
                  stale={stale}
                  unchanged={state.lastRunUnchanged}
                  onClear={() => onDispatch({ type: 'clear-console' })}
                  onJump={jump}
                  initialVariables={exercise?.cases[0].variables}
                />
              </View>
            </View>
          </View>

          <View style={styles.sessionFooter}>
            <Text style={[styles.caption, mutedStyle]}>文件仅在本次会话保留。每次运行最多 10,000 步、2 秒和 1,000 行输出。</Text>
            <View style={styles.actions}>
              <Text style={[styles.caption, mutedStyle]}>诊断语言</Text>
              <LabButton title="中文" label="切换为中文错误提示" colors={colors} selected={state.locale === 'zh'}
                onPress={() => onDispatch({ type: 'set-locale', locale: 'zh' })} />
              <LabButton title="EN" label="Switch to English diagnostics" colors={colors} selected={state.locale === 'en'}
                onPress={() => onDispatch({ type: 'set-locale', locale: 'en' })} />
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, paddingVertical: 18 },
  workbench: { width: '100%', maxWidth: 1540, alignSelf: 'center', gap: 16 },
  masthead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  mastheadCopy: { flexShrink: 1, gap: 4 },
  title: { fontSize: 28, fontWeight: '800', lineHeight: 35 },
  cardTitle: { fontSize: 16, fontWeight: '800', lineHeight: 22 },
  taskTitle: { flexShrink: 1, fontSize: 16, fontWeight: '800', lineHeight: 22 },
  body: { fontSize: 14, lineHeight: 21, flexShrink: 1 },
  caption: { fontSize: 12, lineHeight: 18, flexShrink: 1 },
  label: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  code: { fontFamily: MONO, fontSize: 12, lineHeight: 19 },
  board: { gap: 14 },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start' },
  card: { borderWidth: 1, borderRadius: 14, minWidth: 0 },
  reference: { padding: 15, gap: 12 },
  referenceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  referenceItem: { minWidth: 190, flexGrow: 1, gap: 6 },
  rail: { width: '100%', gap: 12 },
  railWide: { width: 204 },
  sidebarCard: { padding: 12, gap: 9 },
  itemList: { gap: 5 },
  main: { flex: 1, minWidth: 0, gap: 14 },
  editor: { flex: 1, padding: 13, gap: 10 },
  editorTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  editorTitle: { flex: 1, minWidth: 0, gap: 2 },
  fileName: { flexShrink: 1, fontFamily: MONO, fontSize: 12, lineHeight: 18 },
  fileMark: { fontFamily: MONO, fontSize: 12, fontWeight: '700' },
  listItem: {
    minHeight: MIN_TAP_TARGET, minWidth: 0, paddingHorizontal: 9, paddingVertical: 6, borderWidth: 1,
    borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  exerciseCopy: { flex: 1, minWidth: 0 },
  task: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8, gap: 5 },
  filePrompt: { gap: 8 },
  nameInput: { minHeight: MIN_TAP_TARGET, paddingHorizontal: 10, borderRadius: 7, borderWidth: 1, fontSize: 14 },
  editorFooter: { borderTopWidth: 1, paddingTop: 3 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  symbolRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  button: {
    borderWidth: 1, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 6,
    minWidth: MIN_TAP_TARGET, minHeight: MIN_TAP_TARGET, alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  results: { minWidth: 0 },
  resultsWide: { width: '37%', minWidth: 300, maxWidth: 400 },
  sessionFooter: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' },
});
