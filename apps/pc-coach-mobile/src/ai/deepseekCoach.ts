export interface DeepSeekConfig {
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

export type CoachTaskKind = 'explain-error' | 'build-hints' | 'qa';

export interface CoachRequest {
  kind: CoachTaskKind;
  prompt: string;
  errorCode?: string;
  stage?: string;
  contextSummary?: string;
}

export interface CoachResponse {
  text: string;
  source: 'deepseek-api' | 'cache' | 'offline-fallback';
  model: string;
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

const DEFAULT_MODEL = 'deepseek-chat';
const DEFAULT_BASE_URL = 'https://api.deepseek.com';
const DEFAULT_MAX_RPM = 12;
const DEFAULT_MAX_SESSION = 40;
const DEFAULT_MAX_TOKENS = 220;
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_MAX_CACHE_ENTRIES = 100;

function readEnvApiKey(): string | undefined {
  return typeof process !== 'undefined' && process.env
    ? process.env.EXPO_PUBLIC_DEEPSEEK_API_KEY
    : undefined;
}

function readEnvModel(): string | undefined {
  return typeof process !== 'undefined' && process.env
    ? process.env.EXPO_PUBLIC_DEEPSEEK_MODEL
    : undefined;
}

function readEnvBaseUrl(): string | undefined {
  return typeof process !== 'undefined' && process.env
    ? process.env.EXPO_PUBLIC_DEEPSEEK_BASE_URL
    : undefined;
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
  return (
    '你是“装机小机灵”，一位面向新手的电脑硬件与虚拟装机教练。' +
    '请结合用户提供的机箱/插线/课程上下文，用友善、简明的中文回答，重点提醒安全与常见踩坑（如独立显卡与主板视频口区别、电源总开关、硅脂用量）。'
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

export function createDeepSeekCoach(config: DeepSeekConfig = {}) {
  const apiKey = config.apiKey !== undefined ? config.apiKey : readEnvApiKey();
  const rawModel = config.model !== undefined ? config.model : readEnvModel();
  const model = (rawModel ?? DEFAULT_MODEL).trim() || DEFAULT_MODEL;
  const rawBaseUrl = config.baseUrl !== undefined ? config.baseUrl : readEnvBaseUrl();
  const baseUrl = ((rawBaseUrl ?? DEFAULT_BASE_URL).trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');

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

    const endpoint = baseUrl.endsWith('/v1')
      ? `${baseUrl}/chat/completions`
      : `${baseUrl}/v1/chat/completions`;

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
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: buildSystemPrompt(req.kind) },
            { role: 'user', content: buildUserPrompt(req) },
          ],
          max_tokens: maxTokens,
          temperature: 0.4,
        }),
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

      const choices = (payload as { choices?: Array<{ message?: { content?: unknown } }> } | null)?.choices;
      const rawContent = Array.isArray(choices) ? choices[0]?.message?.content : undefined;
      const content = typeof rawContent === 'string' ? rawContent.trim() : '';

      if (!content) {
        return makeFallback(req, 'empty-response');
      }

      setCache(cacheKey, content, nowMs);
      return {
        text: content,
        source: 'deepseek-api',
        model,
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

  return {
    ask,
    explainError,
    generateBuildHints,
    askCoach,
    getStats,
    clearCache,
  };
}
