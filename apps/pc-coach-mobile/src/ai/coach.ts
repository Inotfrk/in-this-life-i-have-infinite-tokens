export type CoachProviderId = 'deepseek' | 'openai';

export type CoachApiProtocol = 'chat-completions' | 'responses';

export interface CoachConfig {
  provider?: CoachProviderId;
  protocol?: CoachApiProtocol;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  maxRequestsPerMinute?: number;
  maxSessionRequests?: number;
  maxTokens?: number;
  timeoutMs?: number;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export type DeepSeekConfig = CoachConfig;
export type OpenAIConfig = CoachConfig;

export type CoachTaskKind = 'explain-error' | 'build-hints' | 'qa' | 'inventor';

export type SupportedDeepSeekModel = 'deepseek-v4.1-flash' | 'deepseek-chat';

export const SUPPORTED_DEEPSEEK_MODELS: ReadonlyArray<SupportedDeepSeekModel> = [
  'deepseek-v4.1-flash',
  'deepseek-chat',
];

export const DEEPSEEK_MODEL_LABELS: Record<SupportedDeepSeekModel, string> = {
  'deepseek-v4.1-flash': 'DeepSeek V4.1 flash',
  'deepseek-chat': 'DeepSeek Chat',
};

export type SupportedOpenAIModel =
  | 'gpt-5-codex'
  | 'gpt-5.1-codex'
  | 'gpt-5.1-codex-mini'
  | 'gpt-5'
  | 'gpt-5.1';

export const SUPPORTED_OPENAI_MODELS: ReadonlyArray<SupportedOpenAIModel> = [
  'gpt-5-codex',
  'gpt-5.1-codex',
  'gpt-5.1-codex-mini',
  'gpt-5',
  'gpt-5.1',
];

export const OPENAI_MODEL_LABELS: Record<SupportedOpenAIModel, string> = {
  'gpt-5-codex': 'Codex (GPT-5 Codex)',
  'gpt-5.1-codex': 'Codex (GPT-5.1 Codex)',
  'gpt-5.1-codex-mini': 'Codex Mini',
  'gpt-5': 'GPT-5',
  'gpt-5.1': 'GPT-5.1',
};

export function getModelLabel(model: string): string {
  const normalized = (model ?? '').trim().toLowerCase();
  if (normalized in DEEPSEEK_MODEL_LABELS) {
    return DEEPSEEK_MODEL_LABELS[normalized as SupportedDeepSeekModel];
  }
  if (normalized in OPENAI_MODEL_LABELS) {
    return OPENAI_MODEL_LABELS[normalized as SupportedOpenAIModel];
  }
  return model.trim() || DEEPSEEK_MODEL_LABELS['deepseek-v4.1-flash'];
}

export function getDeepSeekModelLabel(model: string): string {
  return getModelLabel(model);
}

export interface CoachRequest {
  kind: CoachTaskKind;
  prompt: string;
  errorCode?: string;
  stage?: string;
  contextSummary?: string;
}

export interface CoachResponse {
  text: string;
  source: 'deepseek-api' | 'openai-api' | 'cache' | 'offline-fallback';
  model: string;
  provider?: CoachProviderId;
  cached: boolean;
  fallbackReason?: string;
}

export interface CoachStats {
  totalCalls: number;
  apiCalls: number;
  cacheHits: number;
  fallbackCount: number;
  sessionRemaining: number;
}

interface CacheEntry {
  text: string;
  createdAt: number;
}

interface ProviderDefaults {
  model: string;
  baseUrl: string;
  protocol: CoachApiProtocol;
}

const PROVIDER_DEFAULTS: Record<CoachProviderId, ProviderDefaults> = {
  deepseek: {
    model: 'deepseek-chat',
    baseUrl: 'https://api.deepseek.com',
    protocol: 'chat-completions',
  },
  openai: {
    model: 'gpt-5-codex',
    baseUrl: 'https://api.openai.com',
    protocol: 'responses',
  },
};

const PROVIDER_ENV_KEYS: Record<CoachProviderId, { apiKey: string; model: string; baseUrl: string }> = {
  deepseek: {
    apiKey: 'EXPO_PUBLIC_DEEPSEEK_API_KEY',
    model: 'EXPO_PUBLIC_DEEPSEEK_MODEL',
    baseUrl: 'EXPO_PUBLIC_DEEPSEEK_BASE_URL',
  },
  openai: {
    apiKey: 'EXPO_PUBLIC_OPENAI_API_KEY',
    model: 'EXPO_PUBLIC_OPENAI_MODEL',
    baseUrl: 'EXPO_PUBLIC_OPENAI_BASE_URL',
  },
};

const DEFAULT_MAX_RPM = 12;
const DEFAULT_MAX_SESSION = 40;
const DEFAULT_MAX_TOKENS = 220;
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_MAX_CACHE_ENTRIES = 100;

function readEnv(name: string): string | undefined {
  return typeof process !== 'undefined' && process.env ? process.env[name] : undefined;
}

const PLACEHOLDER_FRAGMENTS = [
  'your-api-key',
  'your-deepseek',
  'your-key',
  'api-key-here',
  'placeholder',
  'changeme',
  'replace-me',
  'replace-with',
  'example',
  'sk-xxx',
  'sk-test',
  'sk-demo',
  'sk-placeholder',
];

export function isConfiguredKey(key?: string): boolean {
  if (typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (trimmed.length < 8 || /\s/.test(trimmed)) return false;
  if (trimmed.startsWith('<') && trimmed.endsWith('>')) return false;
  if (trimmed.startsWith('${') && trimmed.endsWith('}')) return false;

  const lower = trimmed.toLowerCase();
  if (
    lower === 'none' ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'demo' ||
    lower === 'test' ||
    lower === 'changeme'
  ) {
    return false;
  }

  const normalized = lower.replace(/_/g, '-');
  for (const fragment of PLACEHOLDER_FRAGMENTS) {
    if (normalized.includes(fragment)) return false;
  }

  return true;
}

function sanitizeErrorReason(reason: string, secretKey: string | undefined): string {
  let out = reason;
  if (secretKey && secretKey.trim().length > 0) {
    out = out.split(secretKey.trim()).join('[REDACTED]');
  }
  out = out.replace(/sk-[A-Za-z0-9_-]{4,}/g, '[REDACTED]');
  return out;
}

function normalizeText(value: string | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ');
}

function buildCacheKey(req: CoachRequest, model: string): string {
  return JSON.stringify({
    k: req.kind,
    m: model,
    p: normalizeText(req.prompt),
    e: normalizeText(req.errorCode),
    s: normalizeText(req.stage),
    c: normalizeText(req.contextSummary),
  });
}

function buildSystemPrompt(kind: CoachTaskKind): string {
  if (kind === 'explain-error') {
    return (
      '你是“装机小机灵”，一位耐心友善的电脑装机入门教练。' +
      '请用简洁易懂的中文分2句话回答：第1句解释当前报错或故障原因，第2句给出具体的下一步排查动作。不要使用复杂术语堆砌。'
    );
  }
  if (kind === 'build-hints') {
    return (
      '你是“装机小机灵”，请根据用户当前的机箱规格、已装配件与课程阶段，给出2到3条简短清晰的装机检查清单提示（中文）。'
    );
  }
  if (kind === 'inventor') {
    return (
      '你是“装机小机灵”的 2D 虚拟发明者讲师搭档，正在向初学者讲述硬件或接口“当初为什么这样设计”。' +
      '请用生动易懂的中文分2到3句回答：说明设计初衷、为什么能稳定工作（如防呆口/协议分层），并附上一条实操安全提示。'
    );
  }
  return (
    '你是“装机小机灵”，一位面向新手的电脑硬件、软件排障与伪代码学习教练。' +
    '请结合用户提供的机箱/插线/课程上下文，用友善、简明的中文回答，重点提醒安全与常见踩坑（如独立显卡与主板视频口区别、电源总开关、硅脂用量、快捷方式与卸载区别）。'
  );
}

function buildUserPrompt(req: CoachRequest): string {
  const parts: string[] = [];
  if (req.stage) parts.push(`当前阶段：${req.stage}`);
  if (req.errorCode) parts.push(`状态/错误码：${req.errorCode}`);
  if (req.contextSummary) parts.push(`当前场景信息：${req.contextSummary}`);
  parts.push(`用户问题：${req.prompt}`);
  return parts.join('\n');
}

export function offlineFallbackReply(req: CoachRequest): string {
  const code = (req.errorCode ?? '').toUpperCase();
  const combined = `${req.errorCode ?? ''} ${req.stage ?? ''} ${req.prompt ?? ''} ${req.contextSummary ?? ''}`.toLowerCase();

  if (req.kind === 'explain-error') {
    if (code.includes('NO_POWER') || combined.includes('通电') || combined.includes('电源开关') || combined.includes('跳线')) {
      return '主机目前还没有通电：可能是背面电源线没插紧、电源总开关还停在 O（关闭），或者机箱开机跳线未接。请点击翻转机箱到背面，依次插好 AC 电源线、把总开关拨到 I（开启），并确认开机跳线已连接。';
    }
    if (code.includes('NO_DISPLAY') || code.includes('VGA') || combined.includes('核显') || combined.includes('黑屏')) {
      return '主机已经通电但显示器没有画面，常见原因是显示器信号线插错了位置或未接独立显卡。请翻转到机箱背面，把 HDMI/DP 线从主板 I/O 口改插到下方独立显卡的输出口再试。';
    }
    if (code.includes('THERMAL') || combined.includes('过热') || combined.includes('硅脂') || combined.includes('stale')) {
      return 'CPU 温度过高触发了保护：散热器与 CPU 之间缺少有效导热硅脂，或旧硅脂在拆下散热器后已失效。请重新涂抹约 0.1ml 均匀硅脂并重新压紧散热器，再检查风道朝向。';
    }
    if (code.includes('SOCKET') || combined.includes('接口') || combined.includes('am5') || combined.includes('lga1700')) {
      return 'CPU 与主板插槽型号不一致（例如 AM5 与 LGA1700 不能混用），强行安装会损坏针脚。请更换与当前主板插槽同系列的 CPU 或主板。';
    }
    if (code.includes('RAM') || code.includes('DRAM') || combined.includes('ddr4') || combined.includes('ddr5')) {
      return '内存代数与主板不匹配（DDR4 和 DDR5 防呆口位置不同），导致无法完成自检。请选用与主板标明规格一致的内存条。';
    }
    if (code.includes('GPU-LENGTH') || code.includes('COOLER-HEIGHT') || code.includes('FORM-FACTOR') || combined.includes('装不下') || combined.includes('限长') || combined.includes('限高')) {
      return '所选配件尺寸超出了当前机箱的物理空间限制（主板版型、显卡限长或散热器限高）。请切换到更大的机箱（如 ATX），或换用更紧凑的显卡/散热器。';
    }
    if (code.includes('PSU') || combined.includes('瓦数') || combined.includes('供电不足')) {
      return '电源额定功率余量不足，满载时容易出现掉电或无法开机。建议选择额定功率大于整机预估功耗 1.35 倍以上的电源。';
    }
    if (code.includes('HAZARD') || combined.includes('通电擦') || combined.includes('腐蚀')) {
      return '当前操作存在触电或损坏屏幕涂层的风险！请务必先关闭显示器电源并拔掉插头，再使用干燥微纤维布轻柔擦拭。';
    }
    if (code.includes('WATER') || code.includes('MARK') || combined.includes('喷雾') || combined.includes('纸巾') || combined.includes('用力')) {
      return '直接使用液体喷雾容易渗水，而纸巾或用力按压会刮伤防眩光膜。请切换为微纤维布并选择“轻柔”力度进行擦拭。';
    }
    if (combined.includes('dp') && (combined.includes('console') || combined.includes('游戏机'))) {
      return '这台设备只配备了物理防呆的 HDMI 接口，DP 接头形状不同无法插入。请改选托盘里的 HDMI 线连接设备与显示器。';
    }
    if (combined.includes('laptop') || combined.includes('笔记本')) {
      return '笔记本电脑把屏幕、主机和键盘集成在一起，不属于台式机的“机箱主机”槽位。请选择桌面台式主机箱放到主机位置。';
    }
    return '当前步骤遇到了小阻拦：硬件接口、连线方向或安全前置条件还没有满足。请根据上方状态提示逐项核对配件匹配与背面插线状态后再试一次。';
  }

  if (req.kind === 'build-hints') {
    if (combined.includes('itx')) {
      return '迷你 ITX 装机重点检查：1）确认主板为 ITX 版型；2）核对显卡长度不超过 255mm、散热器高度不超过 140mm；3）完成安装后翻转机箱检查背面电源开关与独显视频口。';
    }
    if (combined.includes('care') || combined.includes('保养')) {
      return '屏幕保养黄金四步：1）先关机；2）再拔掉电源插头；3）选微纤维布并调为轻柔力度；4）依次擦净上、中、下三区后放回工具。';
    }
    if (combined.includes('connect') || combined.includes('连线')) {
      return '虚拟连线小贴士：先看清接头形状（HDMI 与 DP 防呆口不同），电脑主机和游戏机两个场景都要单独连到显示器才算完成。';
    }
    return '装机检查清单：1）核对 CPU 接口、内存代数与机箱空间限长/限高；2）涂抹约 0.1ml 硅脂并保持 0° 标准风道；3）翻转机箱到背面接好电源线、拨开总开关 I，并把视频线插到独立显卡输出口。';
  }

  if (req.kind === 'inventor') {
    if (combined.includes('usb')) {
      return '接口设计师小贴士：USB-A 做成扁口防呆，而 USB-C 虽正反都能盲插，但“外形一样”不等于“功能一样”——有的线只供电，带 DP 视频标记的全功能口才能传画面！';
    }
    if (combined.includes('hdmi') || combined.includes('dp') || combined.includes('显示')) {
      return '信号桥梁师小贴士：HDMI 是对称斜角梯形，DP 是一边直角一边斜角；接口做不同形状就是为了物理防呆，遇到插不进千万别硬按，先看设备背面标牌。';
    }
    if (combined.includes('cpu') || combined.includes('处理器')) {
      return '架构师冯小诺提示：CPU 把“算术逻辑+控制调度”浓缩在一颗芯片上，买主板前一定要核对插槽（AM5 对 AM5，LGA1700 对 LGA1700），缺口对齐再轻放。';
    }
    if (combined.includes('内存') || combined.includes('ram')) {
      return '暂存博士提示：内存是 CPU 身边的“高速临时备菜台”，断电数据会清空；DDR4 和 DDR5 防呆口位置不同，不能混插同一块主板。';
    }
    if (combined.includes('显卡') || combined.includes('gpu')) {
      return '像素工匠提示：显卡把上千个并行小算盘排在一起同时算画面，装了独显后记得把显示器线插在机箱下方横排独显口，插主板口会黑屏。';
    }
    if (combined.includes('主板') || combined.includes('motherboard')) {
      return '总线工程师提示：主板就像硬件城市的多层铜箔高速路网，选机箱时要确认 ATX / mATX / ITX 版型能放得下。';
    }
    if (combined.includes('电源') || combined.includes('psu')) {
      return '电流管家提示：电源把 220V 交流电稳压成 12V/5V/3.3V 直流电；如果开机没反应，先检查 AC 电源线、背面开关 I/O 和额定功率余量。';
    }
    if (combined.includes('硬盘') || combined.includes('ssd') || combined.includes('storage')) {
      return '闪存守护者提示：SSD 靠电荷长期保存系统与文件，断电不丢失；但编辑中的文档必须点保存才能落盘。';
    }
    if (combined.includes('散热') || combined.includes('硅脂') || combined.includes('cooler')) {
      return '热力学小队长提示：硅脂用来填平 CPU 与散热器之间的微米级空气缝隙，中心挤约 0.1ml 即可；拆过散热器一定要擦净重涂。';
    }
    if (combined.includes('机箱') || combined.includes('case')) {
      return '结构师提示：机箱既防尘屏蔽又组织前后风道，买之前要同时核对“显卡限长”和“散热器限高”两项参数。';
    }
    return '虚拟发明者小贴士：每个硬件接口与防呆缺口都是为了“防插错、稳供电、高散热”而设计的，对照模型上的部件标签一步步观察就会明白！';
  }

  if (combined.includes('爆炸图') || combined.includes('3渲2') || combined.includes('标签')) {
    return '打开「💥 爆炸图」可以把机箱里的主板、CPU、散热器、内存、显卡和电源立体拆开观察层次；再配合「🏷️ 标签」就能一眼认出每个部件名称与位置。';
  }
  if (combined.includes('快捷方式') || combined.includes('回收站') || combined.includes('卸载')) {
    return '桌面图标通常只是“快捷方式”（相当于门牌号），拖进回收站并不会真正卸载软件；要彻底清理应该去系统设置或应用列表里执行正式卸载，失效快捷方式再按提示清理即可。';
  }
  if (combined.includes('u盘') || combined.includes('启动修复') || combined.includes('开机')) {
    return '如果电脑开机卡在启动修复或报错循环，先检查是否忘了拔掉多余的 U 盘导致引导顺序被抢占；拔出 U 盘后再重启往往就能恢复正常引导。';
  }
  if (combined.includes('正版') || combined.includes('盗版') || combined.includes('下载器')) {
    return '下载软件请认准官方网站或系统自带应用商店，警惕搜索广告里伪装的“高速下载器”和捆绑安装包，它们常夹带弹窗广告甚至恶意程序。';
  }
  if (combined.includes('黑白模式') || combined.includes('深色') || combined.includes('对比度')) {
    return '黑白（深浅色）模式不只是换皮肤：在暗光环境切换深色护眼的同时，文字与背景仍需保持足够高对比度，才能保证阅读清晰。';
  }
  if (combined.includes('多系统') || combined.includes('android') || combined.includes('ios')) {
    return '不同系统装卸和快捷键不同：Windows 常见是设置/控制面板卸载与 Ctrl+Z 撤销，而手机平板（Android / iOS）多用长按图标或应用商店管理。';
  }
  if (combined.includes('伪代码') || combined.includes('python') || combined.includes('javascript') || combined.includes('转真代码') || combined.includes('循环')) {
    return '伪代码帮你先用清晰的中文/英文逻辑梳理分支（IF/ELSE）与循环（FOR/WHILE），再对照“转真代码”看 Python 或 JavaScript 的缩进与语法映射；注意只有修改代码后重跑才会更新计算结果。';
  }

  if (combined.includes('背面') || combined.includes('后面') || combined.includes('插线') || combined.includes('开关') || combined.includes('跳线')) {
    return '点击机箱即可平滑翻转到背面插线面：下方是电源 AC 三相插座和 I/O 总开关（开机前必须拨到 I），上方是主板后置 I/O，中间插槽才是独立显卡视频输出口。如果按开机没反应，记得同时检查开机跳线是否已接上！';
  }
  if (combined.includes('核显') || combined.includes('独显') || combined.includes('hdmi') || combined.includes('dp') || combined.includes('显示器')) {
    return '装了独立显卡后，显示器线一定要插在机箱中下方“横排的独显输出口”，如果误插到上方主板竖排的核显口，主机通电也会黑屏无信号。';
  }
  if (combined.includes('硅脂') || combined.includes('散热') || combined.includes('温度')) {
    return '导热硅脂只需在 CPU 顶盖中心点约 0.1ml（黄豆大小），压上散热器后就会均匀铺开；如果取下过散热器，旧硅脂会失效，必须重新涂抹新硅脂。';
  }
  if (combined.includes('post') || combined.includes('自检') || combined.includes('灯')) {
    return '主板自检灯对应四个阶段：CPU（处理器/过热）、DRAM（内存）、VGA（显卡/视频线）、BOOT（系统引导）。点亮哪颗灯，就优先检查对应部件和背面连线。';
  }
  return '装机小机灵提醒你：先确认配件接口与机箱尺寸匹配，装好硬件后点击机箱翻转到背面，依次接好电源线、打开电源开关并将视频线插在独立显卡口上，就能顺利点亮啦！';
}

function toFinitePositive(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return value;
}

function toFiniteNonNegative(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function extractChatCompletionText(payload: unknown): string {
  const choices = (payload as { choices?: Array<{ message?: { content?: unknown } }> } | null)?.choices;
  const rawContent = Array.isArray(choices) ? choices[0]?.message?.content : undefined;
  return typeof rawContent === 'string' ? rawContent.trim() : '';
}

function extractResponsesText(payload: unknown): string {
  const data = payload as
    | {
        output_text?: unknown;
        output?: Array<{ content?: Array<{ type?: unknown; text?: unknown }> }>;
      }
    | null;

  if (data && typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const chunks: string[] = [];
  const output = Array.isArray(data?.output) ? data?.output : [];
  for (const item of output) {
    const parts = Array.isArray(item.content) ? item.content : [];
    for (const part of parts) {
      if (typeof part?.text === 'string' && (part.type === 'output_text' || part.type === 'text')) {
        chunks.push(part.text);
      }
    }
  }
  return chunks.join('\n').trim();
}

export function createProviderCoach(config: CoachConfig = {}) {
  const provider: CoachProviderId = config.provider ?? 'deepseek';
  const defaults = PROVIDER_DEFAULTS[provider];
  const envKeys = PROVIDER_ENV_KEYS[provider];
  const apiKey = config.apiKey !== undefined ? config.apiKey : readEnv(envKeys.apiKey);
  const rawModel = config.model !== undefined ? config.model : readEnv(envKeys.model);
  const model = (rawModel ?? defaults.model).trim() || defaults.model;
  const rawBaseUrl = config.baseUrl !== undefined ? config.baseUrl : readEnv(envKeys.baseUrl);
  const baseUrl = ((rawBaseUrl ?? defaults.baseUrl).trim() || defaults.baseUrl).replace(/\/+$/, '');
  const protocol: CoachApiProtocol = config.protocol ?? defaults.protocol;

  const maxRequestsPerMinute = toFinitePositive(config.maxRequestsPerMinute, DEFAULT_MAX_RPM);
  const maxSessionRequests = toFiniteNonNegative(config.maxSessionRequests, DEFAULT_MAX_SESSION);
  const maxTokens = toFinitePositive(config.maxTokens, DEFAULT_MAX_TOKENS);
  const timeoutMs = toFinitePositive(config.timeoutMs, DEFAULT_TIMEOUT_MS);
  const cacheTtlMs = toFiniteNonNegative(config.cacheTtlMs, DEFAULT_CACHE_TTL_MS);
  const maxCacheEntries = toFiniteNonNegative(config.maxCacheEntries, DEFAULT_MAX_CACHE_ENTRIES);
  const fetchImpl =
    config.fetchImpl ?? (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined);
  const now = config.now ?? (() => Date.now());

  const cache = new Map<string, CacheEntry>();
  const requestTimestamps: number[] = [];

  let totalCalls = 0;
  let apiCalls = 0;
  let cacheHits = 0;
  let fallbackCount = 0;

  function makeFallback(req: CoachRequest, fallbackReason: string): CoachResponse {
    fallbackCount += 1;
    return {
      text: offlineFallbackReply(req),
      source: 'offline-fallback',
      model,
      provider,
      cached: false,
      fallbackReason: sanitizeErrorReason(fallbackReason, apiKey),
    };
  }

  function pruneExpired(nowMs: number): void {
    if (cacheTtlMs <= 0) {
      cache.clear();
      return;
    }
    for (const [key, entry] of cache.entries()) {
      if (nowMs - entry.createdAt >= cacheTtlMs) {
        cache.delete(key);
      }
    }
  }

  function setCache(key: string, text: string, nowMs: number): void {
    if (maxCacheEntries <= 0 || cacheTtlMs <= 0) return;
    if (cache.has(key)) {
      cache.delete(key);
    }
    while (cache.size >= maxCacheEntries) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }
    cache.set(key, { text, createdAt: nowMs });
  }

  async function ask(req: CoachRequest): Promise<CoachResponse> {
    totalCalls += 1;
    const nowMs = now();
    pruneExpired(nowMs);

    const cacheKey = buildCacheKey(req, model);
    const hit = cache.get(cacheKey);
    if (hit && nowMs - hit.createdAt < cacheTtlMs) {
      cache.delete(cacheKey);
      cache.set(cacheKey, hit);
      cacheHits += 1;
      return {
        text: hit.text,
        source: 'cache',
        model,
        provider,
        cached: true,
      };
    }

    if (!isConfiguredKey(apiKey)) {
      return makeFallback(req, 'missing-api-key');
    }

    if (!fetchImpl) {
      return makeFallback(req, 'fetch-unavailable');
    }

    if (apiCalls >= maxSessionRequests) {
      return makeFallback(req, 'session-budget-exceeded');
    }

    while (requestTimestamps.length > 0 && nowMs - requestTimestamps[0] >= 60_000) {
      requestTimestamps.shift();
    }
    if (requestTimestamps.length >= maxRequestsPerMinute) {
      return makeFallback(req, 'rate-limit-exceeded');
    }

    requestTimestamps.push(nowMs);
    apiCalls += 1;

    const root = baseUrl.endsWith('/v1') ? baseUrl : `${baseUrl}/v1`;
    const endpoint = protocol === 'responses' ? `${root}/responses` : `${root}/chat/completions`;
    const systemPrompt = buildSystemPrompt(req.kind);
    const userPrompt = buildUserPrompt(req);
    const requestBody =
      protocol === 'responses'
        ? {
            model,
            instructions: systemPrompt,
            input: [{ role: 'user', content: [{ type: 'input_text', text: userPrompt }] }],
            max_output_tokens: maxTokens,
          }
        : {
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            max_tokens: maxTokens,
            temperature: 0.4,
          };

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    if (controller) {
      timeoutHandle = setTimeout(() => {
        controller.abort();
      }, timeoutMs);
    }

    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey!.trim()}`,
        },
        body: JSON.stringify(requestBody),
        signal: controller?.signal,
      });

      if (!response || !response.ok) {
        const status = response ? response.status : 'unknown';
        return makeFallback(req, `http-error-${status}`);
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return makeFallback(req, 'malformed-json');
      }

      const content = protocol === 'responses' ? extractResponsesText(payload) : extractChatCompletionText(payload);

      if (!content) {
        return makeFallback(req, 'empty-response');
      }

      setCache(cacheKey, content, nowMs);
      return {
        text: content,
        source: provider === 'openai' ? 'openai-api' : 'deepseek-api',
        model,
        provider,
        cached: false,
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const message = err instanceof Error ? err.message : String(err ?? 'network-error');
      const reason = name === 'AbortError' ? 'request-timeout' : `network-error: ${message}`;
      return makeFallback(req, reason);
    } finally {
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  function explainError(req: CoachRequest | Omit<CoachRequest, 'kind'>): Promise<CoachResponse> {
    return ask({ ...req, kind: 'explain-error' });
  }

  function generateBuildHints(req: CoachRequest | Omit<CoachRequest, 'kind'>): Promise<CoachResponse> {
    return ask({ ...req, kind: 'build-hints' });
  }

  function askCoach(req: CoachRequest | Omit<CoachRequest, 'kind'>): Promise<CoachResponse> {
    return ask({ ...req, kind: 'qa' });
  }

  function explainInventorConcept(req: CoachRequest | Omit<CoachRequest, 'kind'>): Promise<CoachResponse> {
    return ask({ ...req, kind: 'inventor' });
  }

  function getStats(): CoachStats {
    return {
      totalCalls,
      apiCalls,
      cacheHits,
      fallbackCount,
      sessionRemaining: Math.max(0, maxSessionRequests - apiCalls),
    };
  }

  function clearCache(): void {
    cache.clear();
  }

  function getProvider(): CoachProviderId {
    return provider;
  }

  function getModel(): string {
    return model;
  }

  function getProtocol(): CoachApiProtocol {
    return protocol;
  }

  function isConfigured(): boolean {
    return isConfiguredKey(apiKey);
  }

  return {
    ask,
    explainError,
    generateBuildHints,
    askCoach,
    explainInventorConcept,
    getStats,
    clearCache,
    getProvider,
    getModel,
    getProtocol,
    isConfigured,
  };
}

export type CoachClient = ReturnType<typeof createProviderCoach>;

export function createDeepSeekCoach(config: CoachConfig = {}): CoachClient {
  return createProviderCoach({ ...config, provider: 'deepseek', protocol: config.protocol ?? 'chat-completions' });
}

export function createOpenAICoach(config: CoachConfig = {}): CoachClient {
  return createProviderCoach({ ...config, provider: 'openai', protocol: config.protocol ?? 'responses' });
}

export const COACH_PROVIDER_LABELS: Record<CoachProviderId, string> = {
  deepseek: 'DeepSeek',
  openai: 'Codex',
};

export interface CoachProviderOption {
  id: CoachProviderId;
  label: string;
}

export interface CreateCoachOptions {
  provider?: CoachProviderId;
  deepseek?: CoachConfig;
  openai?: CoachConfig;
}

export function readPreferredProviderFromEnv(): CoachProviderId | undefined {
  const raw = readEnv('EXPO_PUBLIC_AI_PROVIDER')?.trim().toLowerCase();
  if (raw === 'deepseek') return 'deepseek';
  if (raw === 'openai' || raw === 'codex') return 'openai';
  return undefined;
}

export function createCoach(options: CreateCoachOptions = {}) {
  const providerIds: CoachProviderId[] = ['deepseek', 'openai'];
  const clients: Record<CoachProviderId, CoachClient> = {
    deepseek: createDeepSeekCoach(options.deepseek ?? {}),
    openai: createOpenAICoach(options.openai ?? {}),
  };

  function listProviders(): CoachProviderOption[] {
    const configured = providerIds.filter((id) => clients[id].isConfigured());
    const visible = configured.length > 0 ? configured : providerIds;
    return visible.map((id) => ({ id, label: COACH_PROVIDER_LABELS[id] }));
  }

  function pickInitialProvider(): CoachProviderId {
    const wanted = options.provider ?? readPreferredProviderFromEnv();
    const configured = providerIds.filter((id) => clients[id].isConfigured());
    if (wanted && configured.includes(wanted)) return wanted;
    if (configured.length > 0) return configured[0];
    return wanted ?? 'deepseek';
  }

  let active: CoachProviderId = pickInitialProvider();

  function setProvider(id: CoachProviderId): void {
    active = id;
  }

  function getStats(): CoachStats {
    const stats: CoachStats = {
      totalCalls: 0,
      apiCalls: 0,
      cacheHits: 0,
      fallbackCount: 0,
      sessionRemaining: clients[active].getStats().sessionRemaining,
    };
    for (const id of providerIds) {
      const item = clients[id].getStats();
      stats.totalCalls += item.totalCalls;
      stats.apiCalls += item.apiCalls;
      stats.cacheHits += item.cacheHits;
      stats.fallbackCount += item.fallbackCount;
    }
    return stats;
  }

  function clearCache(): void {
    for (const id of providerIds) {
      clients[id].clearCache();
    }
  }

  return {
    ask: (req: CoachRequest) => clients[active].ask(req),
    explainError: (req: CoachRequest | Omit<CoachRequest, 'kind'>) => clients[active].explainError(req),
    generateBuildHints: (req: CoachRequest | Omit<CoachRequest, 'kind'>) =>
      clients[active].generateBuildHints(req),
    askCoach: (req: CoachRequest | Omit<CoachRequest, 'kind'>) => clients[active].askCoach(req),
    explainInventorConcept: (req: CoachRequest | Omit<CoachRequest, 'kind'>) =>
      clients[active].explainInventorConcept(req),
    getStats,
    clearCache,
    getProvider: () => active,
    setProvider,
    listProviders,
    getModel: () => clients[active].getModel(),
    getProtocol: () => clients[active].getProtocol(),
    isConfigured: () => clients[active].isConfigured(),
    getActiveModel: () => clients[active].getModel(),
    getActiveProtocol: () => clients[active].getProtocol(),
  };
}

export type CoachRouter = ReturnType<typeof createCoach>;
