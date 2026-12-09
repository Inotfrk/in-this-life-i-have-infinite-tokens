import test from 'node:test';
import assert from 'node:assert/strict';

import {
  INVENTOR_PERSONAS,
  getInventorByTopic,
  type InventorTopicId,
} from '../src/domain/inventors.ts';

const EXPECTED_TOPICS: ReadonlyArray<InventorTopicId> = [
  'cpu',
  'ram',
  'gpu',
  'motherboard',
  'psu',
  'storage',
  'cooler',
  'case',
  'hdmi-dp',
  'usb',
];

test('INVENTOR_PERSONAS covers all 10 hardware and port topics with complete 2D persona copy', () => {
  assert.equal(INVENTOR_PERSONAS.length, 10);
  const ids = INVENTOR_PERSONAS.map((item) => item.id);
  assert.deepEqual(ids, EXPECTED_TOPICS);

  for (const topic of EXPECTED_TOPICS) {
    const persona = getInventorByTopic(topic);
    assert.equal(persona.id, topic);
    assert.ok(persona.componentName.trim().length > 0, `${topic}: componentName must be non-empty`);
    assert.ok(persona.figureName.trim().length > 0, `${topic}: figureName must be non-empty`);
    assert.ok(persona.eraOrRole.trim().length > 0, `${topic}: eraOrRole must be non-empty`);
    assert.ok(persona.avatarEmoji.trim().length > 0, `${topic}: avatarEmoji must be non-empty`);
    assert.match(persona.avatarColor, /^#[0-9a-fA-F]{6}$/, `${topic}: avatarColor must be hex`);
    assert.ok(persona.designThought.trim().length > 10, `${topic}: designThought must be meaningful`);
    assert.ok(persona.whyItWorks.trim().length > 10, `${topic}: whyItWorks must be meaningful`);
    assert.ok(persona.beginnerTip.trim().length > 8, `${topic}: beginnerTip must be meaningful`);
  }
});

test('getInventorByTopic resolves aliases, normalizes whitespace/casing, and falls back to cpu', () => {
  const aliasCases: ReadonlyArray<[string, InventorTopicId]> = [
    ['processor', 'cpu'],
    ['  CPU ', 'cpu'],
    ['memory', 'ram'],
    ['RAM', 'ram'],
    ['graphics', 'gpu'],
    ['mb', 'motherboard'],
    ['power', 'psu'],
    ['ssd', 'storage'],
    ['paste', 'cooler'],
    ['chassis', 'case'],
    ['hdmi', 'hdmi-dp'],
    ['dp', 'hdmi-dp'],
    ['monitor', 'hdmi-dp'],
    ['usb-a', 'usb'],
    ['usb-c', 'usb'],
    ['usb-c-video', 'usb'],
    ['usb-c-power', 'usb'],
  ];

  for (const [input, expectedId] of aliasCases) {
    assert.equal(getInventorByTopic(input).id, expectedId, `Alias '${input}' -> ${expectedId}`);
  }

  for (const unknown of ['', '   ', 'unknown-part', '__proto__', 'constructor']) {
    assert.equal(getInventorByTopic(unknown).id, 'cpu', `Unknown '${unknown}' falls back to cpu`);
  }
});
