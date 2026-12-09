import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { CartoonCard } from '../components/CartoonCard.tsx';
import { MascotBanner } from '../components/MascotBanner.tsx';
import {
  PSEUDO_LIMITS,
  PSEUDO_SYNTAX_DISCLAIMER,
  SYMBOL_BAR_TOKENS,
  createPseudocodeRunner,
  getActivePseudoFile,
  transpilePseudocode,
  type PseudoWorkspaceAction,
  type PseudoWorkspaceState,
  type PseudocodeRunner,
} from '../domain/pseudocodeEngine.ts';
import { useKeyboardNav } from '../hooks/useKeyboardNav.ts';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MIN_TAP_TARGET,
  getCartoonPalette,
  type ThemeMode,
} from '../theme/cartoonTokens.ts';

export interface PseudocodeLabScreenProps {
  state: PseudoWorkspaceState;
  onDispatch: (action: PseudoWorkspaceAction) => void;
  reducedMotion?: boolean;
  themeMode?: ThemeMode;
  soundEnabled?: boolean;
  keyboardEnabled?: boolean;
  onOpenCoach: (opts?: {
    stageLabel?: string;
    contextSummary?: string;
    latestErrorCode?: string;
    latestErrorText?: string;
  }) => void;
  onContextChange?: (ctx: {
    stageLabel?: string;
    contextSummary?: string;
    latestErrorCode?: string;
    latestErrorText?: string;
  }) => void;
  onStepChange?: (info: { sectionLabel: string; stepBadge: string }) => void;
}

function triggerHaptic(kind: 'ok' | 'error' | 'info', reducedMotion?: boolean): void {
  if (reducedMotion) return;
  try {
    if (kind === 'ok') {
      void Promise.resolve(
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      ).catch(() => undefined);
    } else if (kind === 'error') {
      void Promise.resolve(
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      ).catch(() => undefined);
    } else {
      void Promise.resolve(Haptics.selectionAsync()).catch(() => undefined);
    }
  } catch {
    // Ignore when haptics are unavailable
  }
}

export function PseudocodeLabScreen({
  state,
  onDispatch,
  reducedMotion,
  themeMode = 'light',
  soundEnabled = true,
  keyboardEnabled = true,
  onOpenCoach,
  onContextChange,
  onStepChange,
}: PseudocodeLabScreenProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const palette = getCartoonPalette(themeMode);
  const activeFile = getActivePseudoFile(state);

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [cursorPos, setCursorPos] = useState<number>(activeFile.content.length);
  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [confirmResetVisible, setConfirmResetVisible] = useState<boolean>(false);
  const [transpileTarget, setTranspileTarget] = useState<'python' | 'javascript'>('python');

  const runnerRef = useRef<PseudocodeRunner | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onContextChangeRef = useRef(onContextChange);
  onContextChangeRef.current = onContextChange;
  const onStepChangeRef = useRef(onStepChange);
  onStepChangeRef.current = onStepChange;

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const diag = state.lastResult?.diagnostic;
    onContextChangeRef.current?.({
      stageLabel: `伪代码运行工具 · ${activeFile.name}`,
      contextSummary: `当前文件 ${activeFile.name}（语言 ${state.locale}），通关状态：${state.mastered ? '已通关' : '进行中'}。`,
      latestErrorCode: diag?.code,
      latestErrorText: diag?.message,
    });
  }, [activeFile.name, state.locale, state.mastered, state.lastResult, onContextChange]);

  useEffect(() => {
    onStepChangeRef.current?.({
      sectionLabel: activeFile.name,
      stepBadge: state.mastered ? '已通关' : `${state.files.length} 文件`,
    });
  }, [activeFile.name, state.mastered, state.files.length, onStepChange]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleRun = useCallback(() => {
    if (isRunning) return;
    triggerHaptic('info', reducedMotion);
    stopTimer();
    const runner = createPseudocodeRunner(activeFile.content, state.locale);
    runnerRef.current = runner;
    setIsRunning(true);

    const pump = () => {
      const activeRunner = runnerRef.current;
      if (!activeRunner) {
        setIsRunning(false);
        return;
      }
      const chunk = activeRunner.stepChunk(250);
      if (chunk.done && chunk.result) {
        runnerRef.current = null;
        setIsRunning(false);
        onDispatch({ type: 'set-run-result', result: chunk.result });
        triggerHaptic(chunk.result.status === 'success' ? 'ok' : 'error', reducedMotion);
        return;
      }
      timerRef.current = setTimeout(pump, 16);
    };

    timerRef.current = setTimeout(pump, 0);
  }, [isRunning, reducedMotion, stopTimer, activeFile.content, state.locale, onDispatch]);

  const handleStop = useCallback(() => {
    stopTimer();
    const activeRunner = runnerRef.current;
    runnerRef.current = null;
    setIsRunning(false);
    if (activeRunner) {
      const res = activeRunner.cancel();
      onDispatch({ type: 'set-run-result', result: res });
      triggerHaptic('info', reducedMotion);
    }
  }, [stopTimer, onDispatch, reducedMotion]);

  const handleRunRef = useRef(handleRun);
  handleRunRef.current = handleRun;
  const handleStopRef = useRef(handleStop);
  handleStopRef.current = handleStop;

  const keyboardShortcuts = useMemo(
    () => [
      { key: 'Enter', ctrlOrMeta: true, handler: () => handleRunRef.current() },
      { key: 'Escape', handler: () => handleStopRef.current() },
    ],
    []
  );

  const { getFocusProps, getFocusStyle } = useKeyboardNav({
    enabled: keyboardEnabled,
    shortcuts: keyboardShortcuts,
  });

  const transpileResult = useMemo(
    () => transpilePseudocode(activeFile.content, transpileTarget, state.locale),
    [activeFile.content, transpileTarget, state.locale]
  );

  const hasDirtyOrExtraFiles = state.files.some((f) => f.dirty) || state.files.length > 1;
  const canDeleteActiveFile = state.files.length > 1;

  function handleStartRename() {
    triggerHaptic('info', reducedMotion);
    setConfirmResetVisible(false);
    setEditingFileId(activeFile.id);
    setRenameDraft(activeFile.name);
  }

  function handleConfirmRename() {
    if (!editingFileId) return;
    triggerHaptic('info', reducedMotion);
    onDispatch({ type: 'rename-file', fileId: editingFileId, name: renameDraft });
    setEditingFileId(null);
  }

  function handleCancelRename() {
    triggerHaptic('info', reducedMotion);
    setEditingFileId(null);
  }

  function handleDeleteActiveFile() {
    if (!canDeleteActiveFile) return;
    triggerHaptic('info', reducedMotion);
    setEditingFileId(null);
    setConfirmResetVisible(false);
    onDispatch({ type: 'delete-file', fileId: activeFile.id });
  }

  function handleRequestReset() {
    if (hasDirtyOrExtraFiles) {
      triggerHaptic('info', reducedMotion);
      setConfirmResetVisible(true);
      return;
    }
    handleStop();
    setEditingFileId(null);
    setConfirmResetVisible(false);
    onDispatch({ type: 'reset-workspace' });
  }

  function handleConfirmReset() {
    triggerHaptic('info', reducedMotion);
    handleStop();
    setEditingFileId(null);
    setConfirmResetVisible(false);
    onDispatch({ type: 'reset-workspace' });
  }

  const sourceLines = activeFile.content.split(/\r?\n/);
  const errorLine = state.lastResult?.diagnostic?.line ?? null;
  const feedbackKind: 'ok' | 'error' | 'info' =
    state.lastResult?.status === 'error'
      ? 'error'
      : state.mastered
        ? 'ok'
        : 'info';

  const editorBg = themeMode === 'dark' ? palette.paperBg : palette.white;
  const consoleBg = themeMode === 'dark' ? '#12141B' : CARTOON_PALETTE.ink;
  const consoleEmptyColor = themeMode === 'dark' ? palette.mutedInk : CARTOON_PALETTE.trayBg;

  return (
    <KeyboardAvoidingView
      style={styles.flexOne}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={[styles.root, { backgroundColor: palette.paperBg }]}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Pilot Syntax Disclaimer */}
        <CartoonCard
          tone="sky"
          themeMode={themeMode}
          icon="⌨️"
          title="伪代码纯代码解释器（试点语法）"
          badge={state.mastered ? '🎉 已实操通关' : '⏳ 需改写并成功运行'}
          headerRight={
            <View style={styles.localeGroup}>
              {(['zh', 'en'] as const).map((loc) => {
                const active = state.locale === loc;
                const focusId = `pseudo-locale-${loc}`;
                return (
                  <Pressable
                    key={loc}
                    {...getFocusProps(focusId)}
                    onPress={() => {
                      triggerHaptic('info', reducedMotion);
                      onDispatch({ type: 'set-locale', locale: loc });
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={loc === 'zh' ? '切换为中文错误提示' : 'Switch to English diagnostics'}
                    style={({ pressed }) => [
                      styles.localeBtn,
                      {
                        backgroundColor: active ? palette.ink : palette.cardBg,
                        borderColor: palette.ink,
                      },
                      getFocusStyle(focusId),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.localeText,
                        { color: active ? palette.paperBg : palette.ink },
                      ]}
                    >
                      {loc === 'zh' ? '中文' : 'EN'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          }
        >
          <Text style={[styles.disclaimerText, { color: palette.ink }]}>
            {PSEUDO_SYNTAX_DISCLAIMER}
          </Text>
          <Text style={[styles.limitText, { color: palette.mutedInk }]}>
            运行限额：步数 ≤{PSEUDO_LIMITS.maxSteps} ｜ 时长 ≤{PSEUDO_LIMITS.maxWallTimeMs}ms ｜ 输出 ≤
            {PSEUDO_LIMITS.maxOutputLines} 行 ｜ 虚拟文件 ≤{PSEUDO_LIMITS.maxVirtualFiles} 个（刷新不保存）
            {soundEnabled ? ' ｜ 🔊 提示音开' : ' ｜ 🔇 提示音关'}
          </Text>
        </CartoonCard>

        <MascotBanner
          themeMode={themeMode}
          feedback={{ kind: feedbackKind, text: state.feedback }}
          celebrate={state.mastered}
          subtitle={
            state.locale === 'zh'
              ? '提示：只运行默认示例不算通关；请亲自改写代码或新建文件并运行成功。快捷键：Ctrl/Cmd+Enter 运行，Esc 停止。'
              : 'Tip: Running the unchanged example does not pass; edit or create a file and run cleanly. Keys: Ctrl/Cmd+Enter Run, Esc Stop.'
          }
          onAskCoach={() =>
            onOpenCoach({
              stageLabel: `伪代码运行工具 · ${activeFile.name}`,
              contextSummary: `正在编辑 ${activeFile.name}（${sourceLines.length} 行）。`,
              latestErrorCode: state.lastResult?.diagnostic?.code,
              latestErrorText: state.lastResult?.diagnostic?.message,
            })
          }
          coachButtonLabel="问小助教"
        />

        {/* Virtual Files Bar */}
        <CartoonCard
          tone="tray"
          themeMode={themeMode}
          icon="📂"
          title={`内存虚拟文件 (${state.files.length}/${PSEUDO_LIMITS.maxVirtualFiles})`}
          headerRight={
            <View style={styles.fileHeaderActions}>
              <Pressable
                {...getFocusProps('pseudo-create-file')}
                onPress={() => {
                  triggerHaptic('info', reducedMotion);
                  setEditingFileId(null);
                  setConfirmResetVisible(false);
                  onDispatch({ type: 'create-file' });
                }}
                accessibilityRole="button"
                accessibilityLabel="新建虚拟伪代码文件"
                style={({ pressed }) => [
                  styles.smallActionBtn,
                  {
                    backgroundColor: palette.sun,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('pseudo-create-file'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.smallActionText, { color: CARTOON_PALETTE.ink }]}>
                  ＋ 新建文件
                </Text>
              </Pressable>

              <Pressable
                {...getFocusProps('pseudo-rename-trigger')}
                onPress={handleStartRename}
                accessibilityRole="button"
                accessibilityLabel={`重命名当前文件 ${activeFile.name}`}
                style={({ pressed }) => [
                  styles.smallSecondaryBtn,
                  {
                    backgroundColor: palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('pseudo-rename-trigger'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.smallSecondaryText, { color: palette.ink }]}>
                  ✏️ 重命名
                </Text>
              </Pressable>

              <Pressable
                {...getFocusProps('pseudo-delete-file')}
                onPress={handleDeleteActiveFile}
                disabled={!canDeleteActiveFile}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canDeleteActiveFile }}
                accessibilityLabel={`删除当前文件 ${activeFile.name}`}
                style={({ pressed }) => [
                  styles.smallDangerBtn,
                  {
                    backgroundColor: canDeleteActiveFile ? palette.dangerSoft : palette.trayBg,
                    borderColor: canDeleteActiveFile ? palette.danger : palette.mutedInk,
                    shadowColor: palette.ink,
                    opacity: canDeleteActiveFile ? 1 : 0.55,
                  },
                  getFocusStyle('pseudo-delete-file'),
                  pressed && canDeleteActiveFile ? styles.btnPressed : null,
                ]}
              >
                <Text
                  style={[
                    styles.smallDangerText,
                    { color: canDeleteActiveFile ? palette.danger : palette.mutedInk },
                  ]}
                >
                  🗑️ 删除文件
                </Text>
              </Pressable>
            </View>
          }
        >
          <View style={styles.fileTabRow}>
            {state.files.map((file) => {
              const selected = file.id === activeFile.id;
              const focusId = `pseudo-tab-${file.id}`;
              return (
                <Pressable
                  key={file.id}
                  {...getFocusProps(focusId)}
                  onPress={() => {
                    triggerHaptic('info', reducedMotion);
                    setEditingFileId(null);
                    setConfirmResetVisible(false);
                    onDispatch({ type: 'select-file', fileId: file.id });
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.fileTabBtn,
                    {
                      backgroundColor: selected ? palette.sky : palette.cardBg,
                      borderColor: palette.ink,
                    },
                    getFocusStyle(focusId),
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.fileTabText,
                      { color: selected ? palette.white : palette.ink },
                    ]}
                  >
                    {file.name}
                    {file.dirty ? ' •' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {editingFileId ? (
            <View
              style={[
                styles.inlineBar,
                { backgroundColor: palette.paperBg, borderColor: palette.ink },
              ]}
            >
              <Text style={[styles.inlineBarLabel, { color: palette.ink }]}>
                新文件名：
              </Text>
              <TextInput
                value={renameDraft}
                onChangeText={setRenameDraft}
                onSubmitEditing={handleConfirmRename}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="例如 loop_demo.pseudo"
                placeholderTextColor={palette.mutedInk}
                accessibilityLabel="输入新的虚拟文件名"
                style={[
                  styles.inlineInput,
                  {
                    backgroundColor: editorBg,
                    borderColor: palette.ink,
                    color: palette.ink,
                  },
                ]}
              />
              <Pressable
                {...getFocusProps('pseudo-rename-confirm')}
                onPress={handleConfirmRename}
                accessibilityRole="button"
                accessibilityLabel="确认重命名文件"
                style={({ pressed }) => [
                  styles.inlineConfirmBtn,
                  {
                    backgroundColor: palette.primary,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('pseudo-rename-confirm'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.whiteBtnText, { color: palette.white }]}>✓ 确认</Text>
              </Pressable>
              <Pressable
                {...getFocusProps('pseudo-rename-cancel')}
                onPress={handleCancelRename}
                accessibilityRole="button"
                accessibilityLabel="取消重命名文件"
                style={({ pressed }) => [
                  styles.inlineCancelBtn,
                  {
                    backgroundColor: palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('pseudo-rename-cancel'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>✕ 取消</Text>
              </Pressable>
            </View>
          ) : null}
        </CartoonCard>

        {/* Main Editor & Console Split */}
        <View style={[styles.twoCol, isWide ? styles.twoColWide : null]}>
          {/* Left: High-contrast Editor + Symbol Bar */}
          <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
            <CartoonCard
              tone="default"
              themeMode={themeMode}
              icon="📝"
              title={`编辑区：${activeFile.name}`}
              badge={isRunning ? '⏳ running' : activeFile.dirty ? '● 未运行/已改' : '✓ 最新'}
            >
              {/* On-screen symbol bar (inserts characters only) */}
              <Text style={[styles.symbolHint, { color: palette.mutedInk }]}>
                触屏符号条（仅插入字符，不生成整行代码）：
              </Text>
              <View style={styles.symbolBar}>
                {SYMBOL_BAR_TOKENS.map((tok) => {
                  const focusId = `pseudo-sym-${tok}`;
                  return (
                    <Pressable
                      key={tok}
                      {...getFocusProps(focusId)}
                      onPress={() => {
                        triggerHaptic('info', reducedMotion);
                        setConfirmResetVisible(false);
                        onDispatch({ type: 'insert-symbol', token: tok, cursorPos });
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`插入符号 ${tok}`}
                      style={({ pressed }) => [
                        styles.symbolBtn,
                        {
                          backgroundColor: palette.sunSoft,
                          borderColor: palette.ink,
                          shadowColor: palette.ink,
                        },
                        getFocusStyle(focusId),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={[styles.symbolBtnText, { color: palette.ink }]}>{tok}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Monospace Line Gutter + Editor */}
              <View
                style={[
                  styles.editorFrame,
                  { backgroundColor: editorBg, borderColor: palette.ink },
                ]}
              >
                <View
                  style={[
                    styles.gutter,
                    { backgroundColor: palette.trayBg, borderRightColor: palette.ink },
                  ]}
                >
                  {sourceLines.map((_, idx) => {
                    const lineNo = idx + 1;
                    const isErr = errorLine === lineNo;
                    return (
                      <Text
                        key={lineNo}
                        style={[
                          styles.gutterLine,
                          { color: palette.mutedInk },
                          isErr
                            ? [
                                styles.gutterLineError,
                                { backgroundColor: palette.danger, color: palette.white },
                              ]
                            : null,
                        ]}
                      >
                        {lineNo}
                      </Text>
                    );
                  })}
                </View>
                <TextInput
                  value={activeFile.content}
                  onChangeText={(content) => {
                    setConfirmResetVisible(false);
                    onDispatch({ type: 'edit-source', content });
                  }}
                  onSelectionChange={(e) => setCursorPos(e.nativeEvent.selection.start)}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  accessibilityLabel="伪代码源码输入区"
                  style={[styles.codeInput, { color: palette.ink }]}
                />
              </View>

              {/* Run / Stop / Reset Actions */}
              <View style={styles.actionRow}>
                {isRunning ? (
                  <Pressable
                    {...getFocusProps('pseudo-stop-btn')}
                    onPress={handleStop}
                    accessibilityRole="button"
                    accessibilityLabel="停止运行伪代码"
                    style={({ pressed }) => [
                      styles.stopBtn,
                      {
                        backgroundColor: palette.danger,
                        borderColor: palette.ink,
                        shadowColor: palette.ink,
                      },
                      getFocusStyle('pseudo-stop-btn'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.whiteBtnText, { color: palette.white }]}>⏹ 停止运行</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    {...getFocusProps('pseudo-run-btn')}
                    onPress={handleRun}
                    accessibilityRole="button"
                    accessibilityLabel="运行当前伪代码"
                    style={({ pressed }) => [
                      styles.runBtn,
                      {
                        backgroundColor: palette.primary,
                        borderColor: palette.ink,
                        shadowColor: palette.ink,
                      },
                      getFocusStyle('pseudo-run-btn'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.whiteBtnText, { color: palette.white }]}>▶ 运行代码</Text>
                  </Pressable>
                )}

                <Pressable
                  {...getFocusProps('pseudo-clear-console')}
                  onPress={() => {
                    handleStop();
                    onDispatch({ type: 'clear-console' });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="清空假控制台输出"
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    getFocusStyle('pseudo-clear-console'),
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                    🧹 清空控制台
                  </Text>
                </Pressable>

                <Pressable
                  {...getFocusProps('pseudo-reset-btn')}
                  onPress={handleRequestReset}
                  accessibilityRole="button"
                  accessibilityLabel="重置伪代码工作区"
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    getFocusStyle('pseudo-reset-btn'),
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                    🔄 重置文件
                  </Text>
                </Pressable>
              </View>

              {confirmResetVisible ? (
                <View
                  style={[
                    styles.confirmResetBar,
                    {
                      backgroundColor: palette.dangerSoft,
                      borderColor: palette.danger,
                    },
                  ]}
                >
                  <Text style={[styles.confirmResetText, { color: palette.ink }]}>
                    ⚠️ 当前存在未保存改动或新建虚拟文件，确认重置为默认示例吗？
                  </Text>
                  <View style={styles.confirmResetActions}>
                    <Pressable
                      {...getFocusProps('pseudo-reset-confirm')}
                      onPress={handleConfirmReset}
                      accessibilityRole="button"
                      accessibilityLabel="确认重置工作区"
                      style={({ pressed }) => [
                        styles.confirmDangerBtn,
                        {
                          backgroundColor: palette.danger,
                          borderColor: palette.ink,
                          shadowColor: palette.ink,
                        },
                        getFocusStyle('pseudo-reset-confirm'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={[styles.whiteBtnText, { color: palette.white }]}>确认重置</Text>
                    </Pressable>
                    <Pressable
                      {...getFocusProps('pseudo-reset-cancel')}
                      onPress={() => setConfirmResetVisible(false)}
                      accessibilityRole="button"
                      accessibilityLabel="取消重置工作区"
                      style={({ pressed }) => [
                        styles.inlineCancelBtn,
                        {
                          backgroundColor: palette.cardBg,
                          borderColor: palette.ink,
                          shadowColor: palette.ink,
                        },
                        getFocusStyle('pseudo-reset-cancel'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>取消</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </CartoonCard>
          </View>

          {/* Right: Fake Console & Bilingual Diagnostics */}
          <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
            <CartoonCard
              tone={
                state.lastResult?.status === 'error'
                  ? 'danger'
                  : state.lastResult?.status === 'success'
                    ? 'primary'
                    : 'default'
              }
              themeMode={themeMode}
              icon="📺"
              title="假控制台输出（非真实终端）"
              badge={
                isRunning
                  ? 'running'
                  : state.lastResult
                    ? `${state.lastResult.status} · ${state.lastResult.steps}步`
                    : 'ready'
              }
            >
              {state.lastRunUnchanged ? (
                <View
                  style={[
                    styles.unchangedBanner,
                    {
                      backgroundColor: palette.sunSoft,
                      borderColor: palette.accent,
                    },
                  ]}
                  accessibilityRole="alert"
                >
                  <Text style={[styles.unchangedBannerText, { color: palette.ink }]}>
                    🔁 代码未变化（与上次运行源码相同）
                  </Text>
                </View>
              ) : null}

              <View
                style={[
                  styles.consoleBox,
                  { backgroundColor: consoleBg, borderColor: palette.ink },
                ]}
              >
                {state.consoleLines.length === 0 ? (
                  <Text style={[styles.consoleEmpty, { color: consoleEmptyColor }]}>
                    （暂无输出，点击「▶ 运行代码」查看逐行结果；程序输出内容不会被自动翻译）
                  </Text>
                ) : (
                  state.consoleLines.map((line, i) => (
                    <Text key={i} style={[styles.consoleLine, { color: palette.sun }]}>
                      {`${i + 1}> ${line}`}
                    </Text>
                  ))
                )}
              </View>

              {state.lastResult?.diagnostic ? (
                <View
                  style={[
                    styles.diagBox,
                    {
                      backgroundColor: palette.dangerSoft,
                      borderColor: palette.danger,
                    },
                  ]}
                >
                  <Text style={[styles.diagCode, { color: palette.danger }]}>
                    ⚠️ {state.lastResult.diagnostic.code}
                    {state.lastResult.diagnostic.line !== null
                      ? ` · L${state.lastResult.diagnostic.line}:C${state.lastResult.diagnostic.column ?? 1}`
                      : ''}
                  </Text>
                  <Text style={[styles.diagMsg, { color: palette.ink }]}>
                    {state.lastResult.diagnostic.message}
                  </Text>
                </View>
              ) : null}

              <View
                style={[
                  styles.syntaxRefBox,
                  { backgroundColor: palette.paperBg, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.syntaxRefTitle, { color: palette.ink }]}>
                  📌 试点白名单速查
                </Text>
                <Text style={[styles.syntaxRefLine, { color: palette.mutedInk }]}>
                  • 赋值：`x &lt;- 10`　输出：`OUTPUT x`　注释：`# 说明`
                </Text>
                <Text style={[styles.syntaxRefLine, { color: palette.mutedInk }]}>
                  • 条件：`IF x = 10 THEN ... ELSE ... ENDIF`
                </Text>
                <Text style={[styles.syntaxRefLine, { color: palette.mutedInk }]}>
                  • 循环：`WHILE x &lt; 3 DO ... ENDWHILE`
                </Text>
              </View>
            </CartoonCard>
          </View>
        </View>

        {/* Pure-AST Transpiler Preview */}
        <CartoonCard
          tone="accent"
          themeMode={themeMode}
          icon="🔀"
          title="伪代码转译对照预览"
          badge={transpileTarget === 'python' ? 'Python 3' : 'JavaScript'}
          headerRight={
            <View style={styles.localeGroup}>
              {(['python', 'javascript'] as const).map((target) => {
                const active = transpileTarget === target;
                const focusId = `pseudo-transpile-${target}`;
                return (
                  <Pressable
                    key={target}
                    {...getFocusProps(focusId)}
                    onPress={() => {
                      triggerHaptic('info', reducedMotion);
                      setTranspileTarget(target);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={
                      target === 'python' ? '切换为 Python 预览' : '切换为 JavaScript 预览'
                    }
                    style={({ pressed }) => [
                      styles.localeBtn,
                      {
                        backgroundColor: active ? palette.ink : palette.cardBg,
                        borderColor: palette.ink,
                      },
                      getFocusStyle(focusId),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.localeText,
                        { color: active ? palette.paperBg : palette.ink },
                      ]}
                    >
                      {target === 'python' ? 'Python' : 'JavaScript'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          }
        >
          <Text style={[styles.transpileDisclaimer, { color: palette.ink }]}>
            纯语法树转换预览（不执行宿主代码）
          </Text>
          {transpileResult.ok ? (
            <View
              style={[
                styles.transpileBox,
                { backgroundColor: consoleBg, borderColor: palette.ink },
              ]}
            >
              <Text style={[styles.transpileCode, { color: palette.sun }]}>
                {transpileResult.code.length > 0
                  ? transpileResult.code
                  : '# （当前源码仅含空行或注释，暂无可生成语句）'}
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.diagBox,
                {
                  backgroundColor: palette.dangerSoft,
                  borderColor: palette.danger,
                },
              ]}
            >
              <Text style={[styles.diagCode, { color: palette.danger }]}>
                ⚠️ {transpileResult.diagnostic.code}
                {transpileResult.diagnostic.line !== null
                  ? ` · L${transpileResult.diagnostic.line}:C${transpileResult.diagnostic.column ?? 1}`
                  : ''}
              </Text>
              <Text style={[styles.diagMsg, { color: palette.ink }]}>
                {transpileResult.diagnostic.message}
              </Text>
            </View>
          )}
        </CartoonCard>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  root: {
    flex: 1,
    backgroundColor: CARTOON_PALETTE.paperBg,
  },
  scrollContent: {
    padding: CARTOON_SPACING.md,
    gap: CARTOON_SPACING.md,
    paddingBottom: CARTOON_SPACING.xl,
  },
  disclaimerText: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    lineHeight: 20,
  },
  limitText: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  localeGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  localeBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  localeText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  fileHeaderActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  smallActionBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    backgroundColor: CARTOON_PALETTE.sun,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  smallActionText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  smallSecondaryBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  smallSecondaryText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  smallDangerBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    backgroundColor: CARTOON_PALETTE.dangerSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.danger,
    borderRadius: CARTOON_RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  smallDangerText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.danger,
  },
  fileTabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
  },
  fileTabBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fileTabText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  inlineBar: {
    marginTop: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.paperBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: CARTOON_SPACING.xs,
  },
  inlineBarLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  inlineInput: {
    flex: 1,
    minWidth: 160,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    backgroundColor: CARTOON_PALETTE.white,
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
  },
  inlineConfirmBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: CARTOON_PALETTE.primary,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  inlineCancelBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  twoCol: {
    gap: CARTOON_SPACING.md,
  },
  twoColWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  colPane: {
    width: '100%',
  },
  colHalf: {
    flex: 1,
  },
  symbolHint: {
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
    marginBottom: 6,
  },
  symbolBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: CARTOON_SPACING.sm,
  },
  symbolBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 10,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  symbolBtnText: {
    fontFamily: MONO_FONT,
    fontSize: 15,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  editorFrame: {
    flexDirection: 'row',
    minHeight: 220,
    backgroundColor: CARTOON_PALETTE.white,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    overflow: 'hidden',
  },
  gutter: {
    width: 38,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.trayBg,
    borderRightWidth: 2,
    borderRightColor: CARTOON_PALETTE.ink,
    alignItems: 'center',
  },
  gutterLine: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    lineHeight: 22,
    color: CARTOON_PALETTE.mutedInk,
    fontWeight: '700',
  },
  gutterLineError: {
    backgroundColor: CARTOON_PALETTE.danger,
    color: CARTOON_PALETTE.white,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  codeInput: {
    flex: 1,
    padding: 10,
    fontFamily: MONO_FONT,
    fontSize: 15,
    lineHeight: 22,
    color: CARTOON_PALETTE.ink,
    textAlignVertical: 'top',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
    marginTop: CARTOON_SPACING.sm,
  },
  runBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.primary,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  stopBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.danger,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  whiteBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: CARTOON_PALETTE.white,
  },
  secondaryBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  confirmResetBar: {
    marginTop: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.dangerSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.danger,
    borderRadius: CARTOON_RADIUS.md,
    gap: CARTOON_SPACING.xs,
  },
  confirmResetText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    lineHeight: 19,
  },
  confirmResetActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
  },
  confirmDangerBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: CARTOON_PALETTE.danger,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  unchangedBanner: {
    marginBottom: CARTOON_SPACING.sm,
    paddingHorizontal: CARTOON_SPACING.sm,
    paddingVertical: 8,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.accent,
    borderRadius: CARTOON_RADIUS.sm,
  },
  unchangedBannerText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  consoleBox: {
    minHeight: 140,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.ink,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    gap: 4,
  },
  consoleEmpty: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    color: CARTOON_PALETTE.trayBg,
    lineHeight: 20,
  },
  consoleLine: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    color: CARTOON_PALETTE.sun,
    fontWeight: '700',
    lineHeight: 21,
  },
  diagBox: {
    marginTop: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.dangerSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.danger,
    borderRadius: CARTOON_RADIUS.md,
    gap: 4,
  },
  diagCode: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.danger,
  },
  diagMsg: {
    fontSize: 13,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
    lineHeight: 19,
  },
  syntaxRefBox: {
    marginTop: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.paperBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    gap: 3,
  },
  syntaxRefTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  syntaxRefLine: {
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  transpileDisclaimer: {
    fontSize: 12,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    marginBottom: CARTOON_SPACING.xs,
  },
  transpileBox: {
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.ink,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
  },
  transpileCode: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '700',
    color: CARTOON_PALETTE.sun,
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
