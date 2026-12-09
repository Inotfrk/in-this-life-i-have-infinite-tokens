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
  type CoachRequest,
  type CoachResponse,
} from '../ai/coach.ts';
import {
  INVENTOR_PERSONAS,
  getInventorByTopic,
  type InventorPersona,
  type InventorTopicId,
} from '../domain/inventors.ts';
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

export interface InventorCoachLike {
  explainInventorConcept?: (req: Omit<CoachRequest, 'kind'>) => Promise<CoachResponse>;
  askCoach?: (req: Omit<CoachRequest, 'kind'>) => Promise<CoachResponse>;
  ask?: (req: CoachRequest) => Promise<CoachResponse>;
}

export interface InventorDrawerProps {
  visible: boolean;
  topic?: string;
  themeMode?: ThemeMode;
  modelName?: string;
  coach: InventorCoachLike;
  onSelectTopic?: (topic: InventorTopicId) => void;
  onClose: () => void;
}

const TOPIC_DISPLAY_ORDER: ReadonlyArray<InventorTopicId> = [
  'cpu',
  'gpu',
  'ram',
  'motherboard',
  'psu',
  'storage',
  'cooler',
  'case',
  'hdmi-dp',
  'usb',
];

const TOPIC_SHORT_LABELS: Record<InventorTopicId, string> = {
  cpu: 'CPU',
  gpu: 'GPU',
  ram: 'RAM',
  motherboard: '主板',
  psu: '电源',
  storage: '硬盘',
  cooler: '散热',
  case: '机箱',
  'hdmi-dp': 'HDMI/DP',
  usb: 'USB',
};

const ORDERED_PERSONAS: ReadonlyArray<InventorPersona> = TOPIC_DISPLAY_ORDER.map(
  (id) => INVENTOR_PERSONAS.find((item) => item.id === id) ?? getInventorByTopic(id)
);

function getAnswerBadgeMeta(
  source: CoachResponse['source'],
  palette: Record<keyof typeof CARTOON_PALETTE, string>,
  model: string
): { label: string; icon: string; bg: string; fg: string } {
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

export function InventorDrawer({
  visible,
  topic = 'cpu',
  themeMode = 'light',
  modelName,
  coach,
  onSelectTopic,
  onClose,
}: InventorDrawerProps) {
  const palette = getCartoonPalette(themeMode);
  const [activeTopicId, setActiveTopicId] = useState<InventorTopicId>(() =>
    getInventorByTopic(topic).id
  );
  const [followUpText, setFollowUpText] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [responsesByTopic, setResponsesByTopic] = useState<
    Partial<Record<InventorTopicId, CoachResponse>>
  >({});

  useEffect(() => {
    if (visible && topic) {
      setActiveTopicId(getInventorByTopic(topic).id);
    }
  }, [visible, topic]);

  const persona = getInventorByTopic(activeTopicId);
  const activeResponse = responsesByTopic[persona.id] ?? null;
  const envModel =
    typeof process !== 'undefined' && process.env
      ? process.env.EXPO_PUBLIC_DEEPSEEK_MODEL
      : undefined;
  const activeModel = activeResponse?.model ?? modelName ?? envModel ?? 'deepseek-v4.1-flash';
  const answerBadge = activeResponse
    ? getAnswerBadgeMeta(activeResponse.source, palette, activeResponse.model)
    : null;

  function handleSelectTopic(id: InventorTopicId) {
    setActiveTopicId(id);
    onSelectTopic?.(id);
  }

  async function handleAskInventor(promptOverride?: string) {
    const customPrompt = (promptOverride ?? followUpText).trim();
    const prompt =
      customPrompt ||
      `请以“${persona.figureName}”的视角，用通俗例子再讲讲“${persona.componentName}”为什么这样设计，新手最容易踩什么坑？`;

    const reqPayload: Omit<CoachRequest, 'kind'> = {
      prompt,
      stage: `2D 发明者讲解 · ${persona.componentName}`,
      contextSummary: `讲师：${persona.figureName}（${persona.eraOrRole}）；核心原理：${persona.designThought}`,
    };

    setLoading(true);
    try {
      let result: CoachResponse;
      if (coach.explainInventorConcept) {
        result = await coach.explainInventorConcept(reqPayload);
      } else if (coach.askCoach) {
        result = await coach.askCoach(reqPayload);
      } else if (coach.ask) {
        result = await coach.ask({ ...reqPayload, kind: 'inventor' });
      } else {
        result = {
          text: offlineFallbackReply({ ...reqPayload, kind: 'inventor' }),
          source: 'offline-fallback',
          model: activeModel,
          cached: false,
          fallbackReason: 'coach-not-bound',
        };
      }
      setResponsesByTopic((prev) => ({
        ...prev,
        [persona.id]: result,
      }));
    } catch {
      setResponsesByTopic((prev) => ({
        ...prev,
        [persona.id]: {
          text: offlineFallbackReply({ ...reqPayload, kind: 'inventor' }),
          source: 'offline-fallback',
          model: activeModel,
          cached: false,
          fallbackReason: 'ui-error-fallback',
        },
      }));
    } finally {
      setLoading(false);
    }
  }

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
          {
            backgroundColor:
              themeMode === 'dark' ? 'rgba(10, 12, 18, 0.68)' : 'rgba(42, 39, 33, 0.45)',
          },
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
              <Text style={[styles.headerTitle, { color: palette.ink }]}>
                👨‍🔬 2D 发明者讲解
              </Text>
              <View
                style={[
                  styles.rolePill,
                  { backgroundColor: palette.accentSoft, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.rolePillText, { color: palette.ink }]}>
                  设计初心视角
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="关闭 2D 发明者讲解"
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

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Topic selector row */}
            <Text style={[styles.sectionLabel, { color: palette.ink }]}>
              🧩 选择要听讲解的部件 / 接口
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.topicRow}
            >
              {ORDERED_PERSONAS.map((item) => {
                const selected = item.id === persona.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleSelectTopic(item.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`查看${item.componentName}发明者讲解`}
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      styles.topicPill,
                      {
                        backgroundColor: selected ? palette.primary : palette.cardBg,
                        borderColor: palette.ink,
                        shadowColor: palette.ink,
                      },
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.topicPillText,
                        { color: selected ? palette.white : palette.ink },
                      ]}
                    >
                      {item.avatarEmoji} {TOPIC_SHORT_LABELS[item.id]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Active 2D Cartoon Inventor Avatar Card */}
            <View
              style={[
                styles.personaCard,
                {
                  backgroundColor: palette.cardBg,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
              ]}
            >
              <View style={styles.personaHeader}>
                <View
                  style={[
                    styles.avatarFrame,
                    {
                      backgroundColor: persona.avatarColor,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                  ]}
                  accessible={false}
                >
                  <Text style={styles.avatarEmoji}>{persona.avatarEmoji}</Text>
                </View>

                <View style={styles.personaMeta}>
                  <View
                    style={[
                      styles.componentBadge,
                      { backgroundColor: palette.sunSoft, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.componentBadgeText, { color: palette.ink }]}>
                      {persona.componentName}
                    </Text>
                  </View>
                  <Text style={[styles.figureName, { color: palette.ink }]}>
                    {persona.figureName}
                  </Text>
                  <Text style={[styles.eraRole, { color: palette.mutedInk }]}>
                    {persona.eraOrRole}
                  </Text>
                </View>
              </View>

              {/* 3 structured explanation blocks */}
              <View
                style={[
                  styles.storyBox,
                  { backgroundColor: palette.skySoft, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.storyHeading, { color: palette.ink }]}>
                  💭 我当时是怎么想的
                </Text>
                <Text style={[styles.storyBody, { color: palette.ink }]}>
                  {persona.designThought}
                </Text>
              </View>

              <View
                style={[
                  styles.storyBox,
                  { backgroundColor: palette.primarySoft, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.storyHeading, { color: palette.ink }]}>
                  ⚙️ 为什么这样能工作
                </Text>
                <Text style={[styles.storyBody, { color: palette.ink }]}>
                  {persona.whyItWorks}
                </Text>
              </View>

              <View
                style={[
                  styles.storyBox,
                  { backgroundColor: palette.sunSoft, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.storyHeading, { color: palette.ink }]}>
                  💡 新手一句话口诀
                </Text>
                <Text style={[styles.storyBody, { color: palette.ink }]}>
                  {persona.beginnerTip}
                </Text>
              </View>
            </View>

            {/* Dedicated DeepSeek Inventor Follow-Up Section (separate from general CoachModal) */}
            <View
              style={[
                styles.followUpCard,
                {
                  backgroundColor: palette.trayBg,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
              ]}
            >
              <View style={styles.followUpHeader}>
                <Text style={[styles.followUpTitle, { color: palette.ink }]}>
                  🗣️ 听发明者再多讲一点
                </Text>
                <View
                  style={[
                    styles.modelPill,
                    { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  ]}
                >
                  <Text style={[styles.modelPillText, { color: palette.ink }]}>
                    {getModelLabel(activeModel)}
                  </Text>
                </View>
              </View>

              <Text style={[styles.followUpDesc, { color: palette.mutedInk }]}>
                专注当前部件“设计原理与防呆理由”追问（与通用 AI 助教弹窗独立）。
              </Text>

              <View style={styles.quickFollowRow}>
                <Pressable
                  onPress={() =>
                    void handleAskInventor(
                      `关于${persona.componentName}，为什么接口要做成防呆形状？`
                    )
                  }
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityLabel="追问为什么要有防呆设计"
                  style={({ pressed }) => [
                    styles.quickFollowBtn,
                    {
                      backgroundColor: palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.quickFollowText, { color: palette.ink }]}>
                    🔒 为什么有防呆设计？
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    void handleAskInventor(
                      `新手接触${persona.componentName}时最容易犯什么错误？`
                    )
                  }
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityLabel="追问新手最容易犯什么错误"
                  style={({ pressed }) => [
                    styles.quickFollowBtn,
                    {
                      backgroundColor: palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.quickFollowText, { color: palette.ink }]}>
                    ⚠️ 新手易错点？
                  </Text>
                </Pressable>
              </View>

              <View style={styles.inputRow}>
                <TextInput
                  value={followUpText}
                  onChangeText={setFollowUpText}
                  placeholder={`向${persona.figureName.split('·')[1]?.trim() || '讲师'}追问（可留空直接听补充）`}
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
                  onSubmitEditing={() => void handleAskInventor()}
                  accessibilityLabel="向发明者输入追问问题"
                />
                <Pressable
                  onPress={() => void handleAskInventor()}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityLabel="向他提问 (DeepSeek)"
                  style={({ pressed }) => [
                    styles.askBtn,
                    {
                      backgroundColor: palette.accent,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    loading ? styles.askBtnDisabled : null,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.askBtnText, { color: palette.white }]}>
                    向他提问 (DeepSeek)
                  </Text>
                </Pressable>
              </View>

              {/* Follow-up answer area */}
              <View
                style={[
                  styles.answerCard,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                ]}
              >
                <View style={styles.answerHeader}>
                  <Text style={[styles.answerTitle, { color: palette.ink }]}>
                    {persona.avatarEmoji} 讲师补充回答
                  </Text>
                  {answerBadge ? (
                    <View
                      style={[
                        styles.sourceBadge,
                        { backgroundColor: answerBadge.bg, borderColor: palette.ink },
                      ]}
                    >
                      <Text style={[styles.sourceBadgeText, { color: answerBadge.fg }]}>
                        {answerBadge.icon} {answerBadge.label}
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
                        ⏳ 点击上方按钮追问
                      </Text>
                    </View>
                  )}
                </View>

                {loading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={palette.accent} />
                    <Text style={[styles.loadingText, { color: palette.mutedInk }]}>
                      2D 发明者正在整理设计手稿...
                    </Text>
                  </View>
                ) : activeResponse ? (
                  <View style={styles.answerBody}>
                    <Text style={[styles.answerText, { color: palette.ink }]}>
                      {activeResponse.text}
                    </Text>
                    {activeResponse.fallbackReason ? (
                      <Text style={[styles.metaNote, { color: palette.mutedInk }]}>
                        ℹ️ 当前使用本地离线发明者手稿兜底（离线也可完整学习）
                      </Text>
                    ) : null}
                  </View>
                ) : (
                  <Text style={[styles.placeholderText, { color: palette.mutedInk }]}>
                    点一点“向他提问 (DeepSeek)”或上方快捷追问按钮，听讲师聊聊它为什么能稳定工作。
                  </Text>
                )}
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: CARTOON_SPACING.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '90%',
    borderWidth: CARTOON_BORDER_WIDTH,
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
  },
  rolePill: {
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  rolePillText: {
    fontSize: CARTOON_TYPOGRAPHY.badge,
    fontWeight: '800',
  },
  closeBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  bodyScroll: {
    marginTop: CARTOON_SPACING.sm,
  },
  bodyContent: {
    gap: CARTOON_SPACING.sm,
    paddingBottom: CARTOON_SPACING.sm,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  topicPill: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  topicPillText: {
    fontSize: 13,
    fontWeight: '800',
  },
  personaCard: {
    borderWidth: CARTOON_BORDER_WIDTH,
    borderRadius: CARTOON_RADIUS.lg,
    padding: CARTOON_SPACING.md,
    gap: CARTOON_SPACING.sm,
    ...CARTOON_HARD_SHADOW_SM,
  },
  personaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: CARTOON_SPACING.md,
  },
  avatarFrame: {
    width: 68,
    height: 68,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: CARTOON_BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...CARTOON_HARD_SHADOW_SM,
  },
  avatarEmoji: {
    fontSize: 34,
  },
  personaMeta: {
    flex: 1,
    gap: 4,
  },
  componentBadge: {
    alignSelf: 'flex-start',
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  componentBadgeText: {
    fontSize: CARTOON_TYPOGRAPHY.badge,
    fontWeight: '800',
  },
  figureName: {
    fontSize: CARTOON_TYPOGRAPHY.titleMd,
    fontWeight: '900',
  },
  eraRole: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  storyBox: {
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.md,
    padding: CARTOON_SPACING.sm,
    gap: 4,
  },
  storyHeading: {
    fontSize: 14,
    fontWeight: '900',
  },
  storyBody: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    lineHeight: 22,
    fontWeight: '600',
  },
  followUpCard: {
    borderWidth: CARTOON_BORDER_WIDTH,
    borderRadius: CARTOON_RADIUS.lg,
    padding: CARTOON_SPACING.md,
    gap: CARTOON_SPACING.sm,
    ...CARTOON_HARD_SHADOW_SM,
  },
  followUpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  followUpTitle: {
    fontSize: 15,
    fontWeight: '900',
  },
  modelPill: {
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  modelPillText: {
    fontSize: CARTOON_TYPOGRAPHY.badge,
    fontWeight: '800',
  },
  followUpDesc: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '600',
    lineHeight: 18,
  },
  quickFollowRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickFollowBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  quickFollowText: {
    fontSize: 13,
    fontWeight: '800',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  textInput: {
    flex: 1,
    minWidth: 180,
    minHeight: MIN_TAP_TARGET,
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '600',
  },
  askBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  askBtnDisabled: {
    opacity: 0.6,
  },
  askBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  answerCard: {
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.md,
    padding: CARTOON_SPACING.sm,
    gap: 6,
  },
  answerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  answerTitle: {
    fontSize: 14,
    fontWeight: '900',
  },
  sourceBadge: {
    borderWidth: 2,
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
    paddingVertical: 6,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '700',
  },
  answerBody: {
    gap: 6,
  },
  answerText: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    lineHeight: 22,
    fontWeight: '700',
  },
  metaNote: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '600',
  },
  placeholderText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
