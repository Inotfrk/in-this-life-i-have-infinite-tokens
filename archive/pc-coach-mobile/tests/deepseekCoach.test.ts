import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEEPSEEK_MODEL_LABELS,
  SUPPORTED_DEEPSEEK_MODELS,
  createDeepSeekCoach,
  getDeepSeekModelLabel,
  isConfiguredKey,
  offlineFallbackReply,
  type CoachRequest,
} from '../src/ai/deepseekCoach.ts';

const DUMMY_KEY = ['sk', 'validfake9876543210'].join('-');
const PLACEHOLDER_KEY = 'your-deepseek-api-key-here';

function makeReq(overrides: Partial<CoachRequest> = {}): CoachRequest {
  return {
    kind: 'explain-error',
    prompt: '开机显示 NO_DISPLAY 怎么办？',
    errorCode: 'NO_DISPLAY',
    stage: 'pro',
    contextSummary: '已安装独显 RTX 4070 Ti SUPER，显示器线插在主板口。',
    ...overrides,
  };
}

test('isConfiguredKey rejects missing, whitespace, and placeholder keys', () => {
  assert.equal(isConfiguredKey(undefined), false);
  assert.equal(isConfiguredKey(''), false);
  assert.equal(isConfiguredKey('   '), false);
  assert.equal(isConfiguredKey(PLACEHOLDER_KEY), false);
  assert.equal(isConfiguredKey('your_api_key_here'), false);
  assert.equal(isConfiguredKey('REPLACE_ME'), false);
  assert.equal(isConfiguredKey(DUMMY_KEY), true);
});

test('missing or placeholder apiKey deterministically returns offlineFallbackReply with zero fetch calls', async () => {
  let fetchCount = 0;
  const coach = createDeepSeekCoach({
    apiKey: PLACEHOLDER_KEY,
    fetchImpl: (async () => {
      fetchCount += 1;
      throw new Error('Should not be called');
    }) as typeof fetch,
  });

  const req = makeReq();
  const res = await coach.explainError(req);
  assert.equal(fetchCount, 0);
  assert.equal(res.source, 'offline-fallback');
  assert.equal(res.cached, false);
  assert.equal(res.text, offlineFallbackReply(req));
  assert.ok(res.text.length > 0);
  assert.equal(res.text.includes(PLACEHOLDER_KEY), false);
});

test('API success path caches subsequent identical calls and respects TTL via injected now', async () => {
  let nowMs = 1_000_000;
  let fetchCount = 0;
  let lastAuthHeader = '';

  const coach = createDeepSeekCoach({
    apiKey: DUMMY_KEY,
    model: 'deepseek-v4.1-flash',
    cacheTtlMs: 60_000,
    now: () => nowMs,
    fetchImpl: (async (_url: string | URL | Request, init?: RequestInit) => {
      fetchCount += 1;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      lastAuthHeader = headers.Authorization ?? headers.authorization ?? '';
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: '请把显示器线从主板插口改插到独立显卡接口。' } }],
        }),
      } as Response;
    }) as typeof fetch,
  });

  const req = makeReq();
  const r1 = await coach.explainError(req);
  assert.equal(fetchCount, 1);
  assert.equal(r1.source, 'deepseek-api');
  assert.equal(r1.cached, false);
  assert.equal(r1.model, 'deepseek-v4.1-flash');
  assert.match(r1.text, /独立显卡/);
  assert.equal(lastAuthHeader, `Bearer ${DUMMY_KEY}`);

  // Cache hit consumes zero fetch calls
  nowMs += 5_000;
  const r2 = await coach.explainError(req);
  assert.equal(fetchCount, 1);
  assert.equal(r2.source, 'cache');
  assert.equal(r2.cached, true);
  assert.equal(r2.text, r1.text);

  // Cache expires after TTL -> fetches again
  nowMs += 65_000;
  const r3 = await coach.explainError(req);
  assert.equal(fetchCount, 2);
  assert.equal(r3.source, 'deepseek-api');
  assert.equal(r3.cached, false);

  const stats = coach.getStats();
  assert.equal(stats.totalCalls, 3);
  assert.equal(stats.apiCalls, 2);
  assert.equal(stats.cacheHits, 1);
  assert.equal(JSON.stringify(stats).includes(DUMMY_KEY), false);
});

test('HTTP 500, timeout/abort, and empty choices content fall back cleanly without leaking apiKey', async () => {
  const reqHints = makeReq({
    kind: 'build-hints',
    prompt: '给我装机检查清单',
  });
  const reqQa = makeReq({
    kind: 'qa',
    prompt: '硅脂挤多少合适？',
  });

  // HTTP 500
  const coach500 = createDeepSeekCoach({
    apiKey: DUMMY_KEY,
    fetchImpl: (async () =>
      ({
        ok: false,
        status: 500,
        json: async () => ({ error: `Upstream rejected ${DUMMY_KEY}` }),
      }) as Response) as typeof fetch,
  });
  const res500 = await coach500.generateBuildHints(reqHints);
  assert.equal(res500.source, 'offline-fallback');
  assert.equal(res500.text, offlineFallbackReply(reqHints));
  assert.equal((res500.fallbackReason ?? '').includes(DUMMY_KEY), false);
  assert.equal(res500.text.includes(DUMMY_KEY), false);

  // Fetch throws / timeout
  const coachErr = createDeepSeekCoach({
    apiKey: DUMMY_KEY,
    fetchImpl: (async () => {
      throw new Error(`Network timeout with key ${DUMMY_KEY}`);
    }) as typeof fetch,
  });
  const resErr = await coachErr.askCoach(reqQa);
  assert.equal(resErr.source, 'offline-fallback');
  assert.equal(resErr.text, offlineFallbackReply(reqQa));
  assert.equal((resErr.fallbackReason ?? '').includes(DUMMY_KEY), false);

  // Empty choices[0].message.content
  const coachEmpty = createDeepSeekCoach({
    apiKey: DUMMY_KEY,
    fetchImpl: (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: '   ' } }] }),
      }) as Response) as typeof fetch,
  });
  const resEmpty = await coachEmpty.askCoach(reqQa);
  assert.equal(resEmpty.source, 'offline-fallback');
  assert.equal(resEmpty.text, offlineFallbackReply(reqQa));
});

test('per-minute and session rate budgets enforce offline fallback without calling fetch', async () => {
  let nowMs = 100_000;
  let fetchCount = 0;

  const coach = createDeepSeekCoach({
    apiKey: DUMMY_KEY,
    maxRequestsPerMinute: 2,
    maxSessionRequests: 3,
    now: () => nowMs,
    fetchImpl: (async () => {
      fetchCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: `回答 #${fetchCount}` } }],
        }),
      } as Response;
    }) as typeof fetch,
  });

  // 1st and 2nd distinct calls succeed
  const a = await coach.askCoach(makeReq({ kind: 'qa', prompt: '问题1' }));
  const b = await coach.askCoach(makeReq({ kind: 'qa', prompt: '问题2' }));
  assert.equal(a.source, 'deepseek-api');
  assert.equal(b.source, 'deepseek-api');
  assert.equal(fetchCount, 2);

  // 3rd call in same minute hits per-minute budget
  const c = await coach.askCoach(makeReq({ kind: 'qa', prompt: '问题3' }));
  assert.equal(c.source, 'offline-fallback');
  assert.equal(fetchCount, 2);

  // Advance > 60s: 4th call succeeds (consumes 3rd/final session slot)
  nowMs += 61_000;
  const d = await coach.askCoach(makeReq({ kind: 'qa', prompt: '问题4' }));
  assert.equal(d.source, 'deepseek-api');
  assert.equal(fetchCount, 3);
  assert.equal(coach.getStats().sessionRemaining, 0);

  // Advance another > 60s: session budget exhausted -> offline fallback
  nowMs += 61_000;
  const e = await coach.askCoach(makeReq({ kind: 'qa', prompt: '问题5' }));
  assert.equal(e.source, 'offline-fallback');
  assert.equal(fetchCount, 3);
});

test('DeepSeek V4.1 flash labels, explainInventorConcept, and topic-aware offline fallback work with zero network calls', async () => {
  assert.ok(SUPPORTED_DEEPSEEK_MODELS.includes('deepseek-v4.1-flash'));
  assert.equal(DEEPSEEK_MODEL_LABELS['deepseek-v4.1-flash'], 'DeepSeek V4.1 flash');
  assert.equal(getDeepSeekModelLabel('deepseek-v4.1-flash'), 'DeepSeek V4.1 flash');
  assert.equal(getDeepSeekModelLabel('  DEEPSEEK-V4.1-FLASH '), 'DeepSeek V4.1 flash');
  assert.equal(getDeepSeekModelLabel('deepseek-chat'), 'DeepSeek Chat');

  let fetchCalls = 0;
  const offlineCoach = createDeepSeekCoach({
    apiKey: PLACEHOLDER_KEY,
    model: 'deepseek-v4.1-flash',
    fetchImpl: (async () => {
      fetchCalls += 1;
      throw new Error('Must not call network');
    }) as typeof fetch,
  });

  const invCpu = await offlineCoach.explainInventorConcept({ prompt: '为什么需要 CPU？' });
  assert.equal(fetchCalls, 0);
  assert.equal(invCpu.source, 'offline-fallback');
  assert.equal(invCpu.model, 'deepseek-v4.1-flash');
  assert.match(invCpu.text, /AM5|LGA1700|冯小诺/);

  const invUsb = await offlineCoach.explainInventorConcept({ prompt: 'USB-C 接口怎么区分视频和充电？' });
  assert.equal(fetchCalls, 0);
  assert.match(invUsb.text, /USB-C/);

  const swTopic = await offlineCoach.askCoach({ kind: 'qa', prompt: '删掉桌面快捷方式算卸载吗？' });
  assert.match(swTopic.text, /快捷方式|卸载/);

  const pseudoTopic = await offlineCoach.askCoach({ kind: 'qa', prompt: '伪代码转真代码 Python 怎么看？' });
  assert.match(pseudoTopic.text, /伪代码|Python/);

  const toonTopic = await offlineCoach.askCoach({ kind: 'qa', prompt: '3渲2 爆炸图怎么用？' });
  assert.match(toonTopic.text, /爆炸图/);

  // API path for explainInventorConcept sends kind='inventor' prompt & caches
  let seenSystemPrompt = '';
  let apiCount = 0;
  const onlineCoach = createDeepSeekCoach({
    apiKey: DUMMY_KEY,
    model: 'deepseek-v4.1-flash',
    fetchImpl: (async (_url: unknown, init?: RequestInit) => {
      apiCount += 1;
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        model?: string;
        messages?: Array<{ role: string; content: string }>;
      };
      seenSystemPrompt = body.messages?.[0]?.content ?? '';
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: '发明者视角回复' } }] }),
      } as Response;
    }) as typeof fetch,
  });

  const apiRes1 = await onlineCoach.explainInventorConcept({ prompt: 'HDMI 和 DP 怎么区分？' });
  assert.equal(apiRes1.source, 'deepseek-api');
  assert.equal(apiRes1.model, 'deepseek-v4.1-flash');
  assert.match(seenSystemPrompt, /发明者/);
  const apiRes2 = await onlineCoach.explainInventorConcept({ prompt: 'HDMI 和 DP 怎么区分？' });
  assert.equal(apiRes2.source, 'cache');
  assert.equal(apiCount, 1);
});
