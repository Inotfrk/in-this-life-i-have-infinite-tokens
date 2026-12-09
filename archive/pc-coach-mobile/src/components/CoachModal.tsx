import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  getModelLabel,
  offlineFallbackReply,
  type CoachProviderId,
  type CoachProviderOption,
  type CoachRequest,
  type CoachResponse,
  type CoachStats,
} from '../ai/coach.ts';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MIN_TAP_TARGET,
  getCartoonPalette,
  type ThemeMode,
} from '../theme/cartoonTokens.ts';

export interface CoachClientLike {
  ask?: (req: CoachRequest) => Promise<CoachResponse>;
  askCoach?: (req: Omit<CoachRequest, 'kind'>) => Promise<CoachResponse>;
  explainError?: (req: Omit<CoachRequest, 'kind'>) => Promise<CoachResponse>;
  generateBuildHints?: (req: Omit<CoachRequest, 'kind'>) => Promise<CoachResponse>;
  explainInventorConcept?: (req: Omit<CoachRequest, 'kind'>) => Promise<CoachResponse>;
  getStats?: () => CoachStats;
}

export interface CoachModalProps {
  visible: boolean;
  onClose: () => void;
  stageLabel?: string;
  contextSummary?: string;
  latestErrorCode?: string;
  latestErrorText?: string;
  initialPrompt?: string;
  modelName?: string;
  themeMode?: ThemeMode;
  onAsk?: (req: CoachRequest) => Promise<CoachResponse>;
  coach?: CoachClientLike;
  stats?: CoachStats;
  providerId?: CoachProviderId;
  providers?: readonly CoachProviderOption[];
  onSelectProvider?: (providerId: CoachProviderId) => void;
}

export const COACH_QUICK_CHIPS: readonly { id: string; label: string; prompt: string }[] = [
  { id: 'slot', label: '🔌 为什么插不进去？', prompt: '为什么插不进去？' },
  { id: 'rear', label: '🔄 背面线怎么插？', prompt: '背面线怎么插？' },
  { id: 'paste', label: '🧴 硅脂怎么涂？', prompt: '硅脂怎么涂？' },
  { id: 'post', label: '💡 开机灯亮哪颗？', prompt: '开机灯亮哪颗？' },
];

function sourceBadgeMeta(
  source: CoachResponse['source'],
  palette: Record<keyof typeof CARTOON_PALETTE, string>,
  model: string
): {
  label: string;
  icon: string;
  bg: string;
  fg: string;
} {
  if (source === 'deepseek-api' || source === 'openai-api') {
    return {
      label: getModelLabel(model),
      icon: '✨',
      bg: palette.primary,
      fg: palette.white,
    };
  }
  if (source === 'cache') {
    return {
      label: '本地缓存',
      icon: '⚡',
      bg: palette.sky,
      fg: palette.white,
    };
  }
  return {
    label: '离线百科兜底',
    icon: '📘',
    bg: palette.sun,
    fg: CARTOON_PALETTE.ink,
  };
}

export function CoachModal({
  visible,
  onClose,
  stageLabel = '装机课堂',
  contextSummary,
  latestErrorCode,
  latestErrorText,
  initialPrompt = '',
  modelName,
  themeMode = 'light',
  onAsk,
  coach,
  stats,
  providerId,
  providers,
  onSelectProvider,
}: CoachModalProps) {
  const palette = getCartoonPalette(themeMode);
  const [question, setQuestion] = useState<string>(initialPrompt);
  const [loading, setLoading] = useState<boolean>(false);
  const [response, setResponse] = useState<CoachResponse | null>(null);
  const [liveStats, setLiveStats] = useState<CoachStats | undefined>(stats ?? coach?.getStats?.());

  const isOpenAI = providerId === 'openai';
  const envModel =
    typeof process !== 'undefined' && process.env
      ? process.env[isOpenAI ? 'EXPO_PUBLIC_OPENAI_MODEL' : 'EXPO_PUBLIC_DEEPSEEK_MODEL']
      : undefined;
  const activeModel =
    response?.model ?? modelName ?? envModel ?? (isOpenAI ? 'gpt-5-codex' : 'deepseek-v4.1-flash');
  const activeModelLabel = getModelLabel(activeModel);
  const activeProviderOption = providers?.find(
    (option) => option.id === (providerId ?? providers[0]?.id)
  );

  useEffect(() => {
    setResponse(null);
  }, [providerId]);

  useEffect(() => {
    if (visible && initialPrompt) {
      setQuestion(initialPrompt);
    }
  }, [visible, initialPrompt]);

  useEffect(() => {
    setLiveStats(stats ?? coach?.getStats?.());
  }, [stats, coach, visible]);

  async function dispatchRequest(req: CoachRequest) {
    setLoading(true);
    try {
      let result: CoachResponse;
      if (onAsk) {
        result = await onAsk(req);
      } else if (coach?.ask) {
        result = await coach.ask(req);
      } else if (req.kind === 'explain-error' && coach?.explainError) {
        result = await coach.explainError(req);
      } else if (req.kind === 'build-hints' && coach?.generateBuildHints) {
        result = await coach.generateBuildHints(req);
      } else if (req.kind === 'inventor' && coach?.explainInventorConcept) {
        result = await coach.explainInventorConcept(req);
      } else if (coach?.askCoach) {
        result = await coach.askCoach(req);
      } else {
        result = {
          text: offlineFallbackReply(req),
          source: 'offline-fallback',
          model: activeModel,
          cached: false,
          fallbackReason: 'coach-not-bound',
        };
      }
      setResponse(result);
      if (coach?.getStats) {
        setLiveStats(coach.getStats());
      }
    } catch {
      setResponse({
        text: offlineFallbackReply(req),
        source: 'offline-fallback',
        model: activeModel,
        cached: false,
        fallbackReason: 'ui-error-fallback',
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSendQuestion(promptOverride?: string) {
    const trimmed = (promptOverride ?? question).trim();
    if (!trimmed) return;
    if (promptOverride) {
      setQuestion(promptOverride);
    }
    void dispatchRequest({
      kind: 'qa',
      prompt: trimmed,
      stage: stageLabel,
      errorCode: latestErrorCode,
      contextSummary,
    });
  }

  function handleExplainError() {
    const prompt = latestErrorText || latestErrorCode || '当前步骤遇到报错，请帮我解释原因和下一步怎么操作。';
    void dispatchRequest({
      kind: 'explain-error',
      prompt,
      stage: stageLabel,
      errorCode: latestErrorCode,
      contextSummary,
    });
  }

  function handleBuildHints() {
    void dispatchRequest({
      kind: 'build-hints',
      prompt: '请根据当前装机与连线进度，给我 3 条简洁的下一步检查清单。',
      stage: stageLabel,
      contextSummary,
    });
  }

  const badge = response ? sourceBadgeMeta(response.source, palette, response.model) : null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          { backgroundColor: themeMode === 'dark' ? 'rgba(10, 12, 18, 0.65)' : 'rgba(42, 39, 33, 0.45)' },
        ]}
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.paperBg,
              borderColor: palette.ink,
              shadowColor: palette.ink,
            },
          ]}
          accessibilityViewIsModal
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: palette.trayBg }]}>
            <View style={styles.headerTitleGroup}>
              <Text style={[styles.headerTitle, { color: palette.ink }]}>🤖 小机灵 AI 教练</Text>
              <View
                style={[
                  styles.modelPill,
                  { backgroundColor: palette.skySoft, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.modelPillText, { color: palette.ink }]}>
                  {activeModelLabel}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="关闭小机灵 AI 教练"
              style={({ pressed }) => [
                styles.closeBtn,
                {
                  backgroundColor: palette.cardBg,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.closeBtnText, { color: palette.ink }]}>✕ 关闭</Text>
            </Pressable>
          </View>

          {/* Model kernel switch (DeepSeek / Codex) — always visible so both kernels can be discovered */}
          {providers && providers.length > 0 ? (
            <View style={[styles.providerRow, { borderBottomColor: palette.trayBg }]}>
              <Text style={[styles.providerLabel, { color: palette.mutedInk }]}>🧠 模型内核</Text>
              <View style={styles.providerChips}>
                {providers.map((option) => {
                  const selected = (providerId ?? providers[0]?.id) === option.id;
                  const ready = option.configured;
                  return (
                    <Pressable
                      key={option.id}
                      onPress={() => onSelectProvider?.(option.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={
                        ready
                          ? `切换模型内核为 ${option.label}`
                          : `切换模型内核为 ${option.label}（未配置 Key，将使用离线兜底）`
                      }
                      style={({ pressed }) => [
                        styles.providerChip,
                        {
                          backgroundColor: selected ? palette.primary : palette.cardBg,
                          borderColor: ready ? palette.ink : palette.mutedInk,
                          borderStyle: ready ? 'solid' : 'dashed',
                        },
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.providerChipText,
                          { color: selected ? palette.white : ready ? palette.ink : palette.mutedInk },
                        ]}
                      >
                        {option.label}
                        {ready ? '' : ' · 未配 Key'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {activeProviderOption && !activeProviderOption.configured ? (
            <Text style={[styles.providerHint, { color: palette.mutedInk }]}>
              {activeProviderOption.label} 还没配置 Key：在 archive/pc-coach-mobile/.env.local 里填对应
              {activeProviderOption.id === 'openai' ? ' EXPO_PUBLIC_OPENAI_API_KEY' : ' EXPO_PUBLIC_DEEPSEEK_API_KEY'}
              ，再执行 npx expo start -c 重启即可生效；现在提问会走离线百科兜底。
            </Text>
          ) : null}

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Context strip */}
            <View
              style={[
                styles.contextBox,
                { backgroundColor: palette.cardBg, borderColor: palette.ink },
              ]}
            >
              <Text style={[styles.contextTitle, { color: palette.ink }]}>
                📍 当前阶段：{stageLabel}
              </Text>
              {contextSummary ? (
                <Text style={[styles.contextText, { color: palette.mutedInk }]}>
                  {contextSummary}
                </Text>
              ) : (
                <Text style={[styles.contextText, { color: palette.mutedInk }]}>
                  支持实时解答线材接口、机箱背面插线、硅脂涂抹与开机自检灯。
                </Text>
              )}
            </View>

            {/* Quick-help beginner chips */}
            <Text style={[styles.sectionLabel, { color: palette.ink }]}>
              💬 新手常问（点击即问）
            </Text>
            <View style={styles.chipsWrap}>
              {COACH_QUICK_CHIPS.map((chip) => (
                <Pressable
                  key={chip.id}
                  onPress={() => handleSendQuestion(chip.prompt)}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityLabel={chip.prompt}
                  style={({ pressed }) => [
                    styles.chipBtn,
                    {
                      backgroundColor: palette.sunSoft,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.chipText, { color: palette.ink }]}>{chip.label}</Text>
                </Pressable>
              ))}
            </View>

            {/* Contextual helper action buttons */}
            <View style={styles.actionRow}>
              {latestErrorCode || latestErrorText ? (
                <Pressable
                  onPress={handleExplainError}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityLabel="解释当前报错"
                  style={({ pressed }) => [
                    styles.helperBtn,
                    styles.helperBtnWarn,
                    {
                      backgroundColor: palette.accentSoft,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.helperBtnText, { color: palette.ink }]}>
                    🩺 解释当前报错
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={handleBuildHints}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="生成下一步检查清单"
                style={({ pressed }) => [
                  styles.helperBtn,
                  {
                    backgroundColor: palette.skySoft,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.helperBtnText, { color: palette.ink }]}>
                  📋 下一步检查清单
                </Text>
              </Pressable>
            </View>

            {/* Input row */}
            <Text style={[styles.sectionLabel, { color: palette.ink }]}>✍️ 自定义提问</Text>
            <View style={styles.inputRow}>
              <TextInput
                value={question}
                onChangeText={setQuestion}
                placeholder="例如：显示器线插主板还是显卡？"
                placeholderTextColor={palette.mutedInk}
                style={[
                  styles.textInput,
                  {
                    backgroundColor: palette.cardBg,
                    borderColor: palette.ink,
                    color: palette.ink,
                  },
                ]}
                multiline={false}
                returnKeyType="send"
                onSubmitEditing={() => handleSendQuestion()}
                accessibilityLabel="向小机灵提问"
              />
              <Pressable
                onPress={() => handleSendQuestion()}
                disabled={loading || !question.trim()}
                accessibilityRole="button"
                accessibilityLabel="发送问题"
                style={({ pressed }) => [
                  styles.sendBtn,
                  {
                    backgroundColor: palette.primary,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  (!question.trim() || loading) ? styles.sendBtnDisabled : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.sendBtnText, { color: palette.white }]}>🚀 发送</Text>
              </Pressable>
            </View>

            {/* Response Box */}
            <View
              style={[
                styles.responseCard,
                {
                  backgroundColor: palette.cardBg,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
              ]}
            >
              <View style={styles.responseHeader}>
                <Text style={[styles.responseTitle, { color: palette.ink }]}>💡 小机灵回答</Text>
                {badge ? (
                  <View
                    style={[
                      styles.sourceBadge,
                      { backgroundColor: badge.bg, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.sourceBadgeText, { color: badge.fg }]}>
                      {badge.icon} {badge.label}
                    </Text>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.sourceBadge,
                      { backgroundColor: palette.trayBg, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.sourceBadgeText, { color: palette.ink }]}>
                      ⏳ 等待提问
                    </Text>
                  </View>
                )}
              </View>

              {loading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={palette.primary} />
                  <Text style={[styles.loadingText, { color: palette.mutedInk }]}>
                    小机灵正在查阅装机手册...
                  </Text>
                </View>
              ) : response ? (
                <View style={styles.responseBody}>
                  <Text style={[styles.responseText, { color: palette.ink }]}>{response.text}</Text>
                  {response.fallbackReason ? (
                    <Text style={[styles.metaNote, { color: palette.mutedInk }]}>
                      ℹ️ 当前使用本地离线百科兜底（无需联网也能继续学习）
                    </Text>
                  ) : null}
                </View>
              ) : (
                <Text style={[styles.placeholderText, { color: palette.mutedInk }]}>
                  点击上面的新手常问标签，或者输入你的疑问，小机灵会用通俗易懂的话告诉你怎么做！
                </Text>
              )}
            </View>

            {/* Quota & cache telemetry readout */}
            {liveStats ? (
              <View
                style={[
                  styles.statsBar,
                  { backgroundColor: palette.trayBg, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.statsText, { color: palette.ink }]}>
                  📊 会话配额剩余：{liveStats.sessionRemaining} 次 · 命中缓存：{liveStats.cacheHits} · 真实 API：{liveStats.apiCalls} · 离线兜底：{liveStats.fallbackCount}
                </Text>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(42, 39, 33, 0.45)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: CARTOON_SPACING.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '88%',
    backgroundColor: CARTOON_PALETTE.paperBg,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.lg,
    padding: CARTOON_SPACING.md,
    ...CARTOON_HARD_SHADOW,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: CARTOON_SPACING.sm,
    paddingBottom: CARTOON_SPACING.sm,
    borderBottomWidth: 2,
    borderBottomColor: CARTOON_PALETTE.trayBg,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    fontSize: CARTOON_TYPOGRAPHY.titleLg,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  modelPill: {
    backgroundColor: CARTOON_PALETTE.skySoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  modelPillText: {
    fontSize: CARTOON_TYPOGRAPHY.badge,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  closeBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  bodyScroll: {
    marginTop: CARTOON_SPACING.sm,
  },
  bodyContent: {
    gap: CARTOON_SPACING.sm,
    paddingBottom: CARTOON_SPACING.sm,
  },
  contextBox: {
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: CARTOON_SPACING.sm,
    gap: 4,
  },
  contextTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  contextText: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    lineHeight: 19,
    color: CARTOON_PALETTE.mutedInk,
    fontWeight: '600',
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    marginTop: 4,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  helperBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.skySoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  helperBtnWarn: {
    backgroundColor: CARTOON_PALETTE.accentSoft,
  },
  helperBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textInput: {
    flex: 1,
    minHeight: MIN_TAP_TARGET,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '600',
    color: CARTOON_PALETTE.ink,
  },
  sendBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: 88,
    paddingHorizontal: 14,
    backgroundColor: CARTOON_PALETTE.primary,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  sendBtnDisabled: {
    opacity: 0.55,
  },
  sendBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.white,
  },
  responseCard: {
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: CARTOON_SPACING.md,
    gap: CARTOON_SPACING.sm,
    ...CARTOON_HARD_SHADOW_SM,
  },
  responseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  responseTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  sourceBadge: {
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  sourceBadgeText: {
    fontSize: CARTOON_TYPOGRAPHY.badge,
    fontWeight: '800',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  responseBody: {
    gap: 6,
  },
  responseText: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    lineHeight: 23,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
  },
  metaNote: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '600',
    color: CARTOON_PALETTE.mutedInk,
  },
  placeholderText: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '600',
    color: CARTOON_PALETTE.mutedInk,
  },
  statsBar: {
    backgroundColor: CARTOON_PALETTE.trayBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statsText: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
  },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 2,
  },
  providerLabel: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '800',
  },
  providerChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  providerChip: {
    minHeight: MIN_TAP_TARGET,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: CARTOON_RADIUS.pill,
    borderWidth: 2,
  },
  providerChipText: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '800',
  },
  providerHint: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '600',
    lineHeight: 19,
    paddingTop: 8,
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
