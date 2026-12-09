/**
 * 兼容入口：AI 教练实现已迁到 `coach.ts`
 * （DeepSeek chat-completions + OpenAI/Codex Responses 双协议）。
 * 这里显式转出，保证既有 `import ... from './deepseekCoach.ts'` 继续可用。
 */
export {
  COACH_PROVIDER_LABELS,
  DEEPSEEK_MODEL_LABELS,
  OPENAI_MODEL_LABELS,
  SUPPORTED_DEEPSEEK_MODELS,
  SUPPORTED_OPENAI_MODELS,
  createCoach,
  createDeepSeekCoach,
  createOpenAICoach,
  createProviderCoach,
  getDeepSeekModelLabel,
  getModelLabel,
  isConfiguredKey,
  offlineFallbackReply,
  readPreferredProviderFromEnv,
  type CoachApiProtocol,
  type CoachClient,
  type CoachConfig,
  type CoachProviderId,
  type CoachProviderOption,
  type CoachRequest,
  type CoachResponse,
  type CoachRouter,
  type CoachStats,
  type CoachTaskKind,
  type CreateCoachOptions,
  type DeepSeekConfig,
  type OpenAIConfig,
  type SupportedDeepSeekModel,
  type SupportedOpenAIModel,
} from './coach.ts';
