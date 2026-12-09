import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COACH_PROVIDER_LABELS,
  createCoach,
  createOpenAICoach,
  getModelLabel,
  type CoachRequest,
} from '../src/ai/coach.ts';

const DEEPSEEK_KEY = ['sk', 'deepseek-fake-key-1234567890'].join('-');
const OPENAI_KEY = ['sk', 'openai-fake-key-1234567890'].join('-');

function makeReq(overrides: Partial<CoachRequest> = {}): CoachRequest {
  return {
    kind: 'qa',
    prompt: '装了独显还是黑屏怎么办？',
    stage: 'pro',
    ...overrides,
  };
}

test('OpenAI/Codex provider posts to the Responses API and parses output text', async () => {
  let capturedUrl = '';
  let capturedAuth = '';
  let capturedBody: {
    model?: string;
    instructions?: unknown;
    input?: Array<{ content: Array<{ text: string }> }>;
    temperature?: unknown;
  } = {};

  const coach = createOpenAICoach({
    apiKey: OPENAI_KEY,
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedAuth = String((init?.headers as Record<string, string>)?.Authorization ?? '');
      capturedBody = JSON.parse(String(init?.body ?? '{}'));
      return {
        ok: true,
        status: 200,
        json: async () => ({
          output: [
            {
              type: 'message',
              content: [{ type: 'output_text', text: '  把显示器线改插独立显卡输出口。  ' }],
            },
          ],
        }),
      } as Response;
    }) as typeof fetch,
  });

  const res = await coach.ask(makeReq());

  assert.equal(capturedUrl, 'https://api.openai.com/v1/responses');
  assert.equal(capturedAuth, `Bearer ${OPENAI_KEY}`);
  assert.equal(capturedBody.model, 'gpt-5-codex');
  assert.equal(typeof capturedBody.instructions, 'string');
  assert.equal(capturedBody.input?.[0].content[0].text.includes('装了独显还是黑屏怎么办'), true);
  assert.equal('temperature' in capturedBody, false);
  assert.equal(res.source, 'openai-api');
  assert.equal(res.provider, 'openai');
  assert.equal(res.text, '把显示器线改插独立显卡输出口。');
});

test('OpenAI provider accepts output_text shortcut and falls back offline without a key', async () => {
  const withShortcut = createOpenAICoach({
    apiKey: OPENAI_KEY,
    fetchImpl: (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({ output_text: '先检查电源总开关是否拨到 I。' }),
      }) as Response) as typeof fetch,
  });
  const ok = await withShortcut.ask(makeReq());
  assert.equal(ok.text, '先检查电源总开关是否拨到 I。');
  assert.equal(ok.source, 'openai-api');

  const offline = createOpenAICoach({
    apiKey: '',
    fetchImpl: (async () => {
      throw new Error('Should not be called');
    }) as typeof fetch,
  });
  const res = await offline.ask(makeReq());
  assert.equal(res.source, 'offline-fallback');
  assert.equal(res.provider, 'openai');
});

test('createCoach router switches kernels and shares one stats ledger', async () => {
  const calls: string[] = [];
  const coach = createCoach({
    deepseek: {
      apiKey: DEEPSEEK_KEY,
      fetchImpl: (async (url: string | URL | Request) => {
        calls.push(`deepseek:${String(url)}`);
        return {
          ok: true,
          status: 200,
          json: async () => ({ choices: [{ message: { content: 'DeepSeek 回答' } }] }),
        } as Response;
      }) as typeof fetch,
    },
    openai: {
      apiKey: OPENAI_KEY,
      fetchImpl: (async (url: string | URL | Request) => {
        calls.push(`openai:${String(url)}`);
        return {
          ok: true,
          status: 200,
          json: async () => ({ output_text: 'Codex 回答' }),
        } as Response;
      }) as typeof fetch,
    },
  });

  assert.deepEqual(
    coach.listProviders().map((option) => option.id),
    ['deepseek', 'openai']
  );
  assert.equal(coach.getProvider(), 'deepseek');

  const first = await coach.ask(makeReq({ prompt: '第一个问题' }));
  assert.equal(first.text, 'DeepSeek 回答');
  assert.equal(first.provider, 'deepseek');

  coach.setProvider('openai');
  assert.equal(coach.getProvider(), 'openai');
  assert.equal(coach.getActiveModel(), 'gpt-5-codex');
  const second = await coach.ask(makeReq({ prompt: '第二个问题' }));
  assert.equal(second.text, 'Codex 回答');
  assert.equal(second.provider, 'openai');

  assert.equal(calls.length, 2);
  assert.match(calls[1], /^openai:https:\/\/api\.openai\.com\/v1\/responses$/);
  assert.equal(coach.getStats().apiCalls, 2);
});

test('router always lists both kernels, flags unconfigured ones, and defaults to a configured kernel', async () => {
  const coach = createCoach({
    deepseek: { apiKey: '' },
    openai: {
      apiKey: OPENAI_KEY,
      fetchImpl: (async () =>
        ({
          ok: true,
          status: 200,
          json: async () => ({ output_text: 'Codex 回答' }),
        }) as Response) as typeof fetch,
    },
  });

  assert.deepEqual(
    coach.listProviders().map((option) => ({ id: option.id, configured: option.configured })),
    [
      { id: 'deepseek', configured: false },
      { id: 'openai', configured: true },
    ]
  );
  assert.equal(coach.getProvider(), 'openai');
  const online = await coach.ask(makeReq());
  assert.equal(online.provider, 'openai');
  assert.equal(online.source, 'openai-api');

  coach.setProvider('deepseek');
  const fallback = await coach.ask(makeReq({ prompt: '另一个问题' }));
  assert.equal(fallback.source, 'offline-fallback');
  assert.equal(fallback.provider, 'deepseek');
  assert.equal(fallback.fallbackReason, 'missing-api-key');
});

test('model labels cover DeepSeek and Codex while keeping the legacy helper', () => {
  assert.equal(getModelLabel('gpt-5-codex'), 'Codex (GPT-5 Codex)');
  assert.equal(getModelLabel('GPT-5.1-CODEX'), 'Codex (GPT-5.1 Codex)');
  assert.equal(getModelLabel('deepseek-chat'), 'DeepSeek Chat');
  assert.equal(getModelLabel('deepseek-v4.1-flash'), 'DeepSeek V4.1 flash');
  assert.equal(getModelLabel('custom-model'), 'custom-model');
  assert.equal(COACH_PROVIDER_LABELS.openai, 'Codex');
  assert.equal(COACH_PROVIDER_LABELS.deepseek, 'DeepSeek');
});
