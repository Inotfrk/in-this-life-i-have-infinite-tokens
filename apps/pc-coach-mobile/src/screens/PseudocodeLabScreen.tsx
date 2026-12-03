import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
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
  type PseudoWorkspaceAction,
  type PseudoWorkspaceState,
  type PseudocodeRunner,
} from '../domain/pseudocodeEngine.ts';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MIN_TAP_TARGET,
} from '../theme/cartoonTokens.ts';

export interface PseudocodeLabScreenProps {
  state: PseudoWorkspaceState;
  onDispatch: (action: PseudoWorkspaceAction) => void;
  reducedMotion?: boolean;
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
  onOpenCoach,
  onContextChange,
}: PseudocodeLabScreenProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const activeFile = getActivePseudoFile(state);

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [cursorPos, setCursorPos] = useState<number>(activeFile.content.length);
  const runnerRef = useRef<PseudocodeRunner | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const diag = state.lastResult?.diagnostic;
    onContextChange?.({
      stageLabel: `伪代码运行工具 · ${activeFile.name}`,
      contextSummary: `当前文件 ${activeFile.name}（语言 ${state.locale}），通关状态：${state.mastered ? '已通关' : '进行中'}。`,
      latestErrorCode: diag?.code,
      latestErrorText: diag?.message,
    });
  }, [activeFile.name, state.locale, state.mastered, state.lastResult, onContextChange]);

  function stopTimer() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function handleRun() {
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
  }

  function handleStop() {
    stopTimer();
    const activeRunner = runnerRef.current;
    runnerRef.current = null;
    setIsRunning(false);
    if (activeRunner) {
      const res = activeRunner.cancel();
      onDispatch({ type: 'set-run-result', result: res });
      triggerHaptic('info', reducedMotion);
    }
  }

  const sourceLines = activeFile.content.split(/\r?\n/);
  const errorLine = state.lastResult?.diagnostic?.line ?? null;
  const feedbackKind: 'ok' | 'error' | 'info' =
    state.lastResult?.status === 'error'
      ? 'error'
      : state.mastered
        ? 'ok'
        : 'info';

  return (
    <KeyboardAvoidingView
      style={styles.flexOne}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Pilot Syntax Disclaimer */}
        <CartoonCard
          tone="sky"
          icon="⌨️"
          title="伪代码纯代码解释器（试点语法）"
          badge={state.mastered ? '🎉 已实操通关' : '⏳ 需改写并成功运行'}
          headerRight={
            <View style={styles.localeGroup}>
              {(['zh', 'en'] as const).map((loc) => {
                const active = state.locale === loc;
                return (
                  <Pressable
                    key={loc}
                    onPress={() => {
                      triggerHaptic('info', reducedMotion);
                      onDispatch({ type: 'set-locale', locale: loc });
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={loc === 'zh' ? '切换为中文错误提示' : 'Switch to English diagnostics'}
                    style={({ pressed }) => [
                      styles.localeBtn,
                      active ? styles.localeBtnActive : null,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.localeText,
                        active ? styles.localeTextActive : null,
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
          <Text style={styles.disclaimerText}>{PSEUDO_SYNTAX_DISCLAIMER}</Text>
          <Text style={styles.limitText}>
            运行限额：步数 ≤{PSEUDO_LIMITS.maxSteps} ｜ 时长 ≤{PSEUDO_LIMITS.maxWallTimeMs}ms ｜ 输出 ≤
            {PSEUDO_LIMITS.maxOutputLines} 行 ｜ 虚拟文件 ≤{PSEUDO_LIMITS.maxVirtualFiles} 个（刷新不保存）
          </Text>
        </CartoonCard>

        <MascotBanner
          feedback={{ kind: feedbackKind, text: state.feedback }}
          celebrate={state.mastered}
          subtitle={
            state.locale === 'zh'
              ? '提示：只运行默认示例不算通关；请亲自改写代码或新建文件并运行成功。'
              : 'Tip: Running the unchanged example does not pass; edit or create a file and run cleanly.'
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
          icon="📂"
          title={`内存虚拟文件 (${state.files.length}/${PSEUDO_LIMITS.maxVirtualFiles})`}
          headerRight={
            <Pressable
              onPress={() => {
                triggerHaptic('info', reducedMotion);
                onDispatch({ type: 'create-file' });
              }}
              accessibilityRole="button"
              accessibilityLabel="新建虚拟伪代码文件"
              style={({ pressed }) => [
                styles.smallActionBtn,
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={styles.smallActionText}>＋ 新建文件</Text>
            </Pressable>
          }
        >
          <View style={styles.fileTabRow}>
            {state.files.map((file) => {
              const selected = file.id === activeFile.id;
              return (
                <Pressable
                  key={file.id}
                  onPress={() => {
                    triggerHaptic('info', reducedMotion);
                    onDispatch({ type: 'select-file', fileId: file.id });
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.fileTabBtn,
                    selected ? styles.fileTabBtnActive : null,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.fileTabText,
                      selected ? styles.fileTabTextActive : null,
                    ]}
                  >
                    {file.name}
                    {file.dirty ? ' •' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </CartoonCard>

        {/* Main Editor & Console Split */}
        <View style={[styles.twoCol, isWide ? styles.twoColWide : null]}>
          {/* Left: High-contrast Editor + Symbol Bar */}
          <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
            <CartoonCard
              tone="default"
              icon="📝"
              title={`编辑区：${activeFile.name}`}
              badge={isRunning ? '⏳ running' : activeFile.dirty ? '● 未运行/已改' : '✓ 最新'}
            >
              {/* On-screen symbol bar (inserts characters only) */}
              <Text style={styles.symbolHint}>
                触屏符号条（仅插入字符，不生成整行代码）：
              </Text>
              <View style={styles.symbolBar}>
                {SYMBOL_BAR_TOKENS.map((tok) => (
                  <Pressable
                    key={tok}
                    onPress={() => {
                      triggerHaptic('info', reducedMotion);
                      onDispatch({ type: 'insert-symbol', token: tok, cursorPos });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`插入符号 ${tok}`}
                    style={({ pressed }) => [
                      styles.symbolBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.symbolBtnText}>{tok}</Text>
                  </Pressable>
                ))}
              </View>

              {/* Monospace Line Gutter + Editor */}
              <View style={styles.editorFrame}>
                <View style={styles.gutter}>
                  {sourceLines.map((_, idx) => {
                    const lineNo = idx + 1;
                    const isErr = errorLine === lineNo;
                    return (
                      <Text
                        key={lineNo}
                        style={[styles.gutterLine, isErr ? styles.gutterLineError : null]}
                      >
                        {lineNo}
                      </Text>
                    );
                  })}
                </View>
                <TextInput
                  value={activeFile.content}
                  onChangeText={(content) => onDispatch({ type: 'edit-source', content })}
                  onSelectionChange={(e) => setCursorPos(e.nativeEvent.selection.start)}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  accessibilityLabel="伪代码源码输入区"
                  style={styles.codeInput}
                />
              </View>

              {/* Run / Stop / Reset Actions */}
              <View style={styles.actionRow}>
                {isRunning ? (
                  <Pressable
                    onPress={handleStop}
                    accessibilityRole="button"
                    accessibilityLabel="停止运行伪代码"
                    style={({ pressed }) => [
                      styles.stopBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.whiteBtnText}>⏹ 停止运行</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={handleRun}
                    accessibilityRole="button"
                    accessibilityLabel="运行当前伪代码"
                    style={({ pressed }) => [
                      styles.runBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.whiteBtnText}>▶ 运行代码</Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={() => {
                    handleStop();
                    onDispatch({ type: 'clear-console' });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="清空假控制台输出"
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={styles.secondaryBtnText}>🧹 清空控制台</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    handleStop();
                    onDispatch({ type: 'reset-workspace' });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="重置伪代码工作区"
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={styles.secondaryBtnText}>🔄 重置文件</Text>
                </Pressable>
              </View>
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
              <View style={styles.consoleBox}>
                {state.consoleLines.length === 0 ? (
                  <Text style={styles.consoleEmpty}>
                    （暂无输出，点击「▶ 运行代码」查看逐行结果；程序输出内容不会被自动翻译）
                  </Text>
                ) : (
                  state.consoleLines.map((line, i) => (
                    <Text key={i} style={styles.consoleLine}>
                      {`${i + 1}> ${line}`}
                    </Text>
                  ))
                )}
              </View>

              {state.lastResult?.diagnostic ? (
                <View style={styles.diagBox}>
                  <Text style={styles.diagCode}>
                    ⚠️ {state.lastResult.diagnostic.code}
                    {state.lastResult.diagnostic.line !== null
                      ? ` · L${state.lastResult.diagnostic.line}:C${state.lastResult.diagnostic.column ?? 1}`
                      : ''}
                  </Text>
                  <Text style={styles.diagMsg}>{state.lastResult.diagnostic.message}</Text>
                </View>
              ) : null}

              <View style={styles.syntaxRefBox}>
                <Text style={styles.syntaxRefTitle}>📌 试点白名单速查</Text>
                <Text style={styles.syntaxRefLine}>
                  • 赋值：`x &lt;- 10`　输出：`OUTPUT x`　注释：`# 说明`
                </Text>
                <Text style={styles.syntaxRefLine}>
                  • 条件：`IF x = 10 THEN ... ELSE ... ENDIF`
                </Text>
                <Text style={styles.syntaxRefLine}>
                  • 循环：`WHILE x &lt; 3 DO ... ENDWHILE`
                </Text>
              </View>
            </CartoonCard>
          </View>
        </View>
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
  localeBtnActive: {
    backgroundColor: CARTOON_PALETTE.ink,
  },
  localeText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  localeTextActive: {
    color: CARTOON_PALETTE.white,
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
  fileTabBtnActive: {
    backgroundColor: CARTOON_PALETTE.sky,
  },
  fileTabText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  fileTabTextActive: {
    color: CARTOON_PALETTE.white,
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
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
