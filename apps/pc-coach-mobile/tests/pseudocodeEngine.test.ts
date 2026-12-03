import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PILOT_EXAMPLE,
  PSEUDO_LIMITS,
  applyPseudoWorkspaceAction,
  createInitialPseudoWorkspace,
  createPseudocodeRunner,
  runPseudocode,
} from '../src/domain/pseudocodeEngine.ts';

test('pilot example produces identical raw outputs in zh and en locales without translating program strings', () => {
  const zh = runPseudocode(DEFAULT_PILOT_EXAMPLE, 'zh');
  const en = runPseudocode(DEFAULT_PILOT_EXAMPLE, 'en');
  assert.equal(zh.status, 'success');
  assert.equal(en.status, 'success');
  assert.deepEqual(zh.outputs, ['0', '1', '2', '完成']);
  assert.deepEqual(en.outputs, ['0', '1', '2', '完成']);
});

test('operator precedence, unselected IF branch, boolean output, and # inside string literal', () => {
  const code = [
    'OUTPUT 2 + 3 * 4',
    'OUTPUT (2 + 3) * 4',
    'IF 1 = 2 THEN',
    '  OUTPUT "nope"',
    'ENDIF',
    'IF "a#b" = "a#b" THEN',
    '  OUTPUT "ok#1"',
    'ENDIF',
    'a <- 5',
    'OUTPUT a >= 5',
  ].join('\n');

  const res = runPseudocode(code, 'zh');
  assert.equal(res.status, 'success');
  assert.deepEqual(res.outputs, ['14', '20', 'ok#1', 'TRUE']);
});

test('diagnostics report accurate 1-based line/column, consistent error codes across zh/en, and reject unsafe host syntax', () => {
  const missingVarZh = runPseudocode('OUTPUT missing', 'zh');
  const missingVarEn = runPseudocode('OUTPUT missing', 'en');
  assert.equal(missingVarZh.status, 'error');
  assert.equal(missingVarZh.diagnostic?.code, 'UNASSIGNED_VAR');
  assert.equal(missingVarZh.diagnostic?.line, 1);
  assert.equal(missingVarZh.diagnostic?.column, 8);
  assert.equal(missingVarEn.diagnostic?.code, 'UNASSIGNED_VAR');
  assert.equal(missingVarEn.diagnostic?.line, 1);
  assert.notEqual(missingVarZh.diagnostic?.message, missingVarEn.diagnostic?.message);

  const missingEndif = runPseudocode('IF 1 = 1 THEN\nOUTPUT 1', 'zh');
  assert.equal(missingEndif.status, 'error');
  assert.equal(missingEndif.diagnostic?.code, 'MISSING_ENDIF');

  const overflow = runPseudocode('x <- 1000 * 1001', 'zh');
  assert.equal(overflow.status, 'error');
  assert.equal(overflow.diagnostic?.code, 'INT_OVERFLOW');

  const nonBool = runPseudocode('IF 1 + 2 THEN\nOUTPUT 1\nENDIF', 'zh');
  assert.equal(nonBool.status, 'error');
  assert.equal(nonBool.diagnostic?.code, 'NON_BOOLEAN_COND');

  // Host import or script injection rejected safely
  const hostImport = runPseudocode('IMPORT os', 'zh');
  assert.equal(hostImport.status, 'error');
  assert.equal(hostImport.diagnostic?.code, 'SYNTAX_ERROR');
});

test('resource limits enforce step limit, output limit, string limit, source limit, nesting limit, and runner cancellation', () => {
  const infLoop = ['WHILE 1 = 1 DO', 'ENDWHILE'].join('\n');
  const stepLimited = runPseudocode(infLoop, 'zh', { maxSteps: 120 });
  assert.equal(stepLimited.status, 'error');
  assert.equal(stepLimited.diagnostic?.code, 'STEP_LIMIT');

  // Cancellable runner stops cleanly mid-loop
  const runner = createPseudocodeRunner(infLoop, 'zh', { maxSteps: 10000 });
  const chunk = runner.stepChunk(50);
  assert.equal(chunk.done, false);
  const cancelled = runner.cancel();
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.diagnostic?.code, 'CANCELLED');

  // Output line limit
  const spam = ['i <- 0', 'WHILE i < 20 DO', '  OUTPUT i', '  i <- i + 1', 'ENDWHILE'].join('\n');
  const outLimited = runPseudocode(spam, 'zh', { maxOutputLines: 5 });
  assert.equal(outLimited.status, 'error');
  assert.equal(outLimited.diagnostic?.code, 'OUTPUT_LIMIT');
  assert.equal(outLimited.outputs.length, 5);

  // String length limit
  const hugeStr = `OUTPUT "${'A'.repeat(PSEUDO_LIMITS.maxStringChars + 5)}"`;
  assert.equal(runPseudocode(hugeStr, 'zh').diagnostic?.code, 'STRING_LIMIT');

  // Source byte limit
  const hugeSrc = `# ${'x'.repeat(PSEUDO_LIMITS.maxSourceBytes + 10)}`;
  assert.equal(runPseudocode(hugeSrc, 'zh').diagnostic?.code, 'SOURCE_LIMIT');

  // Nesting depth limit
  let deep = '';
  for (let i = 0; i < 10; i += 1) deep += 'IF 1 = 1 THEN\n';
  deep += 'OUTPUT 1\n';
  for (let i = 0; i < 10; i += 1) deep += 'ENDIF\n';
  assert.equal(runPseudocode(deep, 'zh', { maxNestingDepth: 5 }).diagnostic?.code, 'STRUCTURE_LIMIT');
});

test('virtual file workspace caps at 10 files, symbol bar inserts tokens only, and running unchanged example never grants mastery', () => {
  let ws = createInitialPseudoWorkspace();
  assert.equal(ws.mastered, false);

  // Running unchanged example -> success but mastered remains false
  const defaultRes = runPseudocode(ws.files[0].content, ws.locale);
  ws = applyPseudoWorkspaceAction(ws, { type: 'set-run-result', result: defaultRes });
  assert.equal(ws.mastered, false);

  // Symbol bar inserts single token only
  const beforeLen = ws.files[0].content.length;
  ws = applyPseudoWorkspaceAction(ws, { type: 'insert-symbol', token: '<-', cursorPos: beforeLen });
  assert.equal(ws.files[0].content.length, beforeLen + 2);

  // Create up to 10 virtual files (11th rejected)
  for (let i = 2; i <= 10; i += 1) {
    ws = applyPseudoWorkspaceAction(ws, { type: 'create-file', name: `f${i}.pseudo` });
  }
  assert.equal(ws.files.length, 10);
  ws = applyPseudoWorkspaceAction(ws, { type: 'create-file', name: 'f11.pseudo' });
  assert.equal(ws.files.length, 10);

  // Edit active file and run cleanly -> mastered turns true
  ws = applyPseudoWorkspaceAction(ws, {
    type: 'edit-source',
    content: 'x <- 42\nOUTPUT x\n',
  });
  const customRes = runPseudocode(ws.files[ws.files.length - 1].content, ws.locale);
  ws = applyPseudoWorkspaceAction(ws, { type: 'set-run-result', result: customRes });
  assert.equal(ws.mastered, true);

  // Clear console preserves source
  ws = applyPseudoWorkspaceAction(ws, { type: 'clear-console' });
  assert.equal(ws.consoleLines.length, 0);
  assert.equal(ws.files[ws.files.length - 1].content, 'x <- 42\nOUTPUT x\n');

  // Reset clears mastery
  ws = applyPseudoWorkspaceAction(ws, { type: 'reset-workspace' });
  assert.equal(ws.mastered, false);
  assert.equal(ws.files.length, 1);
});
