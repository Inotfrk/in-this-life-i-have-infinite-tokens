import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  formatDiagnostic,
  transpilePseudocode,
  type PseudoDiagnostic,
  type PseudoLocale,
  type PseudoRunResult,
  type PseudoTraceEntry,
} from '../domain/pseudocodeEngine.ts';
import type { PseudoExerciseCheck } from '../domain/pseudocodeExercises.ts';
import { MIN_TAP_TARGET, type ThemeMode } from '../theme/cartoonTokens.ts';

export type PseudoResultTab = 'output' | 'trace' | 'preview';

interface PseudocodeResultsPanelProps {
  themeMode: ThemeMode;
  tab: PseudoResultTab;
  onTabChange: (tab: PseudoResultTab) => void;
  source: string;
  locale: PseudoLocale;
  result: PseudoRunResult | null;
  checks?: readonly PseudoExerciseCheck[];
  activity?: 'run' | 'check';
  stale: boolean;
  unchanged: boolean;
  onClear: () => void;
  onJump: (line: number, column: number) => void;
  initialVariables?: Readonly<Record<string, number>>;
}

const LIGHT = {
  surface: '#ffffff',
  border: '#dce4ee',
  text: '#15253c',
  muted: '#53657a',
  code: '#f4f7fb',
  accent: '#2354ba',
  selection: '#eaf0ff',
  success: '#116644',
  successSurface: '#ebf7ef',
  error: '#a12937',
  errorSurface: '#fff0f1',
  warning: '#83501a',
  warningSurface: '#fff4e5',
};

const DARK: typeof LIGHT = {
  surface: '#202227',
  border: '#454850',
  text: '#f3f4f6',
  muted: '#bec3cd',
  code: '#10151d',
  accent: '#bed2ff',
  selection: '#27344e',
  success: '#a2e2bc',
  successSurface: '#20382e',
  error: '#ffb6bf',
  errorSurface: '#45272d',
  warning: '#ffce94',
  warningSurface: '#413222',
};

type PanelColors = typeof LIGHT;
type StatusTone = 'neutral' | 'active' | 'success' | 'error' | 'warning';

const TABS: readonly { id: PseudoResultTab; label: string }[] = [
  { id: 'output', label: '输出' },
  { id: 'trace', label: '轨迹' },
  { id: 'preview', label: '转译' },
];

function runStatus(
  result: PseudoRunResult | null,
  activity: PseudocodeResultsPanelProps['activity'],
  stale: boolean,
  checks: readonly PseudoExerciseCheck[],
): { label: string; tone: StatusTone } {
  if (activity === 'run') return { label: '运行中', tone: 'active' };
  if (activity === 'check') return { label: '验证中', tone: 'active' };
  if (!result) return { label: '就绪', tone: 'neutral' };
  if (stale) return { label: '结果已过期', tone: 'warning' };
  if (result.status === 'error') return { label: '运行错误', tone: 'error' };
  if (result.status === 'cancelled') return { label: '已停止', tone: 'warning' };
  if (checks.length > 0) {
    return checks.every((check) => check.passed)
      ? { label: '验证通过', tone: 'success' }
      : { label: '未全部通过', tone: 'warning' };
  }
  return { label: '运行成功', tone: 'success' };
}

function statusColors(colors: PanelColors, tone: StatusTone): { foreground: string; background: string } {
  switch (tone) {
    case 'active':
      return { foreground: colors.accent, background: colors.selection };
    case 'success':
      return { foreground: colors.success, background: colors.successSurface };
    case 'error':
      return { foreground: colors.error, background: colors.errorSurface };
    case 'warning':
      return { foreground: colors.warning, background: colors.warningSurface };
    default:
      return { foreground: colors.muted, background: colors.code };
  }
}

function traceDescription(entry: PseudoTraceEntry): { label: string; code: string } {
  switch (entry.kind) {
    case 'assign':
      return { label: '变量赋值', code: `${entry.name} <- ${entry.value}` };
    case 'output':
      return { label: '程序输出', code: `OUTPUT  ${entry.value}` };
    case 'condition':
      return { label: '条件判断', code: `${entry.branch} · ${entry.value ? '条件成立' : '条件不成立'}` };
  }
}

function PanelButton({
  colors, label, onPress, selected, disabled = false, role = 'button',
}: {
  colors: PanelColors;
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  role?: 'button' | 'tab';
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: selected || pressed ? colors.selection : colors.surface,
          borderColor: selected || focused ? colors.accent : colors.border,
        },
        focused ? { ...styles.focusRing, shadowColor: colors.accent } : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <Text style={[styles.buttonText, { color: selected || focused ? colors.accent : colors.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function CodeBlock({ colors, text, empty }: { colors: PanelColors; text: string; empty: boolean }) {
  return (
    <ScrollView
      nestedScrollEnabled
      style={[styles.codeBlock, { backgroundColor: colors.code, borderColor: colors.border }]}
      contentContainerStyle={styles.codeContent}
    >
      <Text selectable={!empty} style={[styles.mono, { color: empty ? colors.muted : colors.text }]}>
        {text}
      </Text>
    </ScrollView>
  );
}

function DiagnosticNotice({
  colors, diagnostic, canJump, onJump, cancelled = false,
}: {
  colors: PanelColors;
  diagnostic: PseudoDiagnostic;
  canJump: boolean;
  onJump: PseudocodeResultsPanelProps['onJump'];
  cancelled?: boolean;
}) {
  const line = diagnostic.line;
  const column = diagnostic.column ?? 1;
  return (
    <View
      style={[
        styles.notice,
        { backgroundColor: cancelled ? colors.warningSurface : colors.errorSurface, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.diagnosticCode, { color: cancelled ? colors.warning : colors.error }]}>
        {diagnostic.code}{line !== null ? ` · L${line}:C${column}` : ''}
      </Text>
      <Text selectable style={[styles.bodyText, { color: colors.text }]}>{diagnostic.message}</Text>
      {canJump && line !== null ? (
        <View style={styles.actionRow}>
          <PanelButton
            colors={colors}
            label={`定位到第 ${line} 行`}
            onPress={() => onJump(line, column)}
          />
        </View>
      ) : null}
    </View>
  );
}

function ExerciseChecks({ checks, colors, locale }: {
  checks: readonly PseudoExerciseCheck[];
  colors: PanelColors;
  locale: PseudoLocale;
}) {
  const passedCount = checks.filter((check) => check.passed).length;
  return (
    <View style={styles.stack}>
      <Text accessibilityRole="header" aria-level={3} style={[styles.sectionTitle, { color: colors.text }]}>
        用例结果 · {passedCount} / {checks.length} 通过
      </Text>
      {checks.map((check) => (
        <View key={check.label} style={[styles.check, { borderColor: colors.border }]}>
          <View style={styles.spread}>
            <Text style={[styles.checkLabel, { color: colors.text }]}>{check.label}</Text>
            <Text style={[styles.meta, { color: check.passed ? colors.success : colors.error }]}>
              {check.passed ? '通过' : '未通过'}
            </Text>
          </View>
          {check.variables && (
            <Text style={[styles.meta, { color: colors.muted }]}>
              {Object.entries(check.variables).map(([name, value]) => name + ' = ' + value).join(' · ')}
            </Text>
          )}
          {check.diagnostic && (
            <Text style={[styles.bodyText, { color: colors.error }]}>
              {formatDiagnostic(check.diagnostic.code, locale, check.diagnostic.line,
                check.diagnostic.column, check.diagnostic.detail).message}
            </Text>
          )}
          {!check.passed ? (
            <View style={styles.actionRow}>
              <View style={styles.checkColumn}>
                <Text style={[styles.meta, { color: colors.muted }]}>预期输出</Text>
                <CodeBlock
                  colors={colors}
                  text={check.expected.length > 0 ? check.expected.join('\n') : '无输出'}
                  empty={check.expected.length === 0}
                />
              </View>
              <View style={styles.checkColumn}>
                <Text style={[styles.meta, { color: colors.muted }]}>实际输出</Text>
                <CodeBlock
                  colors={colors}
                  text={check.actual.length > 0 ? check.actual.join('\n') : '无输出'}
                  empty={check.actual.length === 0}
                />
              </View>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function PseudocodeResultsPanel({
  themeMode,
  tab,
  onTabChange,
  source,
  locale,
  result,
  checks = [],
  activity,
  stale,
  unchanged,
  onClear,
  onJump,
  initialVariables,
}: PseudocodeResultsPanelProps) {
  const colors = themeMode === 'dark' ? DARK : LIGHT;
  const [target, setTarget] = useState<'python' | 'javascript'>('python');
  const [traceIndex, setTraceIndex] = useState(0);

  useEffect(() => setTraceIndex(0), [result]);

  const preview = useMemo(
    () => tab === 'preview' ? transpilePseudocode(source, target, locale) : null,
    [tab, source, target, locale],
  );
  const trace = result?.trace;
  const traceLength = trace?.length ?? 0;
  const index = Math.min(traceIndex, Math.max(0, traceLength - 1));
  const entry = trace?.[index];
  const traceStep = entry ? traceDescription(entry) : null;
  const variables = useMemo(() => {
    if (tab !== 'trace' || stale || activity || !trace?.length) return [];

    const values = new Map<string, string>(
      Object.entries(initialVariables ?? {}).map(([name, value]) => [name, String(value)]),
    );
    for (let i = 0; i <= index; i += 1) {
      const step = trace[i];
      if (step.kind === 'assign') values.set(step.name, step.value);
    }
    return [...values.entries()];
  }, [tab, stale, activity, trace, index, initialVariables]);

  const status = runStatus(result, activity, stale, checks);
  const tone = statusColors(colors, status.tone);
  const canClear = !activity && (result !== null || checks.length > 0);
  const emptyOutput = result?.status === 'success'
    ? '程序没有输出。用 OUTPUT 显示结果。'
    : '未产生输出。';

  return (
    <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.header, styles.spread]}>
        <Text accessibilityRole="header" aria-level={2} style={[styles.title, { color: colors.text }]}>运行结果</Text>
        <Text
          aria-live="polite"
          style={[styles.status, { color: tone.foreground, backgroundColor: tone.background }]}
        >
          {status.label}
        </Text>
      </View>

      <View
        accessibilityRole="tablist"
        accessibilityLabel="结果视图"
        style={[styles.tabs, { borderColor: colors.border }]}
      >
        {TABS.map(({ id, label }) => (
          <PanelButton
            key={id}
            colors={colors}
            role="tab"
            label={label}
            selected={tab === id}
            onPress={() => onTabChange(id)}
          />
        ))}
      </View>

      <View style={styles.content}>
        {tab === 'output' ? (
          <View style={styles.stack}>
            <View style={styles.spread}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>程序输出</Text>
              <PanelButton colors={colors} label="清空结果" disabled={!canClear} onPress={onClear} />
            </View>
            {activity ? (
              <Text style={[styles.bodyText, { color: colors.muted }]}>
                {activity === 'check' ? '正在验证练习用例…' : '正在执行当前文件…'}
              </Text>
            ) : null}
            {!activity && !result ? (
              <CodeBlock colors={colors} text="运行代码后，在这里查看输出。" empty />
            ) : null}
            {!activity && result ? (
              <View style={styles.stack}>
                {stale ? (
                  <Text style={[styles.bodyText, { color: colors.warning }]}>
                    此处保留上次运行结果，请重新运行以匹配当前源码。
                  </Text>
                ) : null}
                <Text style={[styles.meta, { color: colors.muted }]}>
                  {result.outputs.length} 行输出 · {result.steps} 步{unchanged && !stale ? ' · 代码未变化' : ''}
                </Text>
                <CodeBlock
                  colors={colors}
                  text={result.outputs.length > 0 ? result.outputs.join('\n') : emptyOutput}
                  empty={result.outputs.length === 0}
                />
                {result.diagnostic ? (
                  <DiagnosticNotice
                    colors={colors}
                    diagnostic={result.diagnostic}
                    cancelled={result.status === 'cancelled'}
                    canJump={!stale}
                    onJump={onJump}
                  />
                ) : null}
                {checks.length > 0 ? <ExerciseChecks checks={checks} colors={colors} locale={locale} /> : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {tab === 'trace' ? (
          <View style={styles.stack}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>执行回放</Text>
            {!entry || !traceStep || stale || activity ? (
              <CodeBlock
                colors={colors}
                text={activity
                  ? '执行结束后即可回放。'
                  : stale
                    ? '重新运行当前源码后即可回放。'
                    : result
                      ? '本次运行没有可回放的步骤。'
                      : '运行程序后，可逐步查看变量、分支和输出。'}
                empty
              />
            ) : (
              <View style={styles.stack}>
                <View style={styles.spread}>
                  <Text style={[styles.meta, { color: colors.muted }]} aria-live="polite">
                    第 {index + 1} / {traceLength} 步
                  </Text>
                  <Text style={[styles.meta, { color: colors.accent }]}>
                    {traceStep.label}
                  </Text>
                </View>
                <CodeBlock colors={colors} text={traceStep.code} empty={false} />
                <View style={styles.actionRow}>
                  <PanelButton
                    colors={colors}
                    label="上一步"
                    disabled={index === 0}
                    onPress={() => setTraceIndex(index - 1)}
                  />
                  <PanelButton
                    colors={colors}
                    label="下一步"
                    disabled={index + 1 >= traceLength}
                    onPress={() => setTraceIndex(index + 1)}
                  />
                  <PanelButton
                    colors={colors}
                    label={`查看第 ${entry.line} 行`}
                    onPress={() => onJump(entry.line, entry.column)}
                  />
                </View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>此步之后的变量</Text>
                <CodeBlock
                  colors={colors}
                  text={variables.length > 0
                    ? variables.map(([name, value]) => `${name} = ${value}`).join('\n')
                    : '尚无已赋值变量。'}
                  empty={variables.length === 0}
                />
                {checks.length > 1 ? (
                  <Text style={[styles.meta, { color: colors.muted }]}>轨迹展示首个验证用例。</Text>
                ) : null}
                {result?.traceTruncated ? (
                  <Text style={[styles.meta, { color: colors.warning }]}>已达到轨迹记录上限。</Text>
                ) : null}
              </View>
            )}
          </View>
        ) : null}

        {tab === 'preview' && preview ? (
          <View style={styles.stack}>
            <View style={styles.actionRow} accessibilityLabel="转译目标">
              <PanelButton
                colors={colors}
                label="Python"
                selected={target === 'python'}
                onPress={() => setTarget('python')}
              />
              <PanelButton
                colors={colors}
                label="JavaScript"
                selected={target === 'javascript'}
                onPress={() => setTarget('javascript')}
              />
            </View>
            <Text style={[styles.bodyText, { color: colors.muted }]}>
              只对照语法，不执行生成的代码。
              {initialVariables && Object.keys(initialVariables).length > 0 ? ' 预览不包含练习注入的变量值。' : ''}
            </Text>
            {preview.ok ? (
              <CodeBlock
                colors={colors}
                text={preview.code || '源码尚无可转译的语句。'}
                empty={preview.code.length === 0}
              />
            ) : (
              <DiagnosticNotice
                colors={colors}
                diagnostic={preview.diagnostic}
                canJump={!activity}
                onJump={onJump}
              />
            )}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { minWidth: 0, borderWidth: 1, borderRadius: 14 },
  header: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
  title: { fontSize: 17, fontWeight: '700', lineHeight: 24 },
  status: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, fontSize: 12, fontWeight: '700' },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  content: { padding: 16, minHeight: 212, minWidth: 0 },
  stack: { gap: 10, minWidth: 0 },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  sectionTitle: { fontSize: 14, lineHeight: 20, fontWeight: '700', flexShrink: 1 },
  bodyText: { fontSize: 13, lineHeight: 20 },
  meta: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
  actionRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 11,
    paddingVertical: 8,
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    maxWidth: '100%',
    borderWidth: 1,
    borderRadius: 9,
  },
  buttonText: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
  focusRing: { shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.5, shadowRadius: 3 },
  disabled: { opacity: 0.5 },
  codeBlock: { maxHeight: 232, minHeight: 44, borderWidth: 1, borderRadius: 9 },
  codeContent: { paddingHorizontal: 11, paddingVertical: 10 },
  mono: { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 13, lineHeight: 20 },
  notice: { gap: 6, borderRadius: 9, borderWidth: 1, padding: 10 },
  diagnosticCode: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
  },
  check: { gap: 8, borderRadius: 9, borderWidth: 1, padding: 10 },
  checkLabel: { flexShrink: 1, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  checkColumn: { minWidth: 110, flex: 1, gap: 5, alignSelf: 'flex-start' },
});
