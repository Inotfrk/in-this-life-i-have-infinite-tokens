import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { PSEUDO_EXERCISES } from '../src/domain/pseudocodeExercises.ts';
import {
  DEFAULT_PILOT_EXAMPLE,
  PSEUDO_LIMITS,
  applyPseudoWorkspaceAction,
  createInitialPseudoWorkspace,
  createPseudocodeRunner,
  getActivePseudoFile,
  runPseudocode,
  transpilePseudocode,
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
  assert.equal(missingVarEn.diagnostic?.detail, 'missing');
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

test('execution trace follows actual control flow with positions and stays bounded after interruption', () => {
  const source = [
    'i <- start',
    'WHILE i < 2 DO',
    '  OUTPUT i',
    '  i <- i + 1',
    'ENDWHILE',
    'IF i = 2 THEN',
    '  OUTPUT i > 1',
    'ELSE',
    '  OUTPUT neverAssigned',
    'ENDIF',
  ].join('\n');
  const options = { initialVariables: { start: 1 }, captureTrace: true };
  const traced = runPseudocode(source, 'zh', options);
  assert.deepEqual(traced.outputs, ['1', 'TRUE']);
  assert.equal(traced.traceTruncated, false);
  assert.deepEqual(traced.trace, [
    { kind: 'assign', line: 1, column: 1, name: 'i', value: '1' },
    { kind: 'condition', line: 2, column: 1, branch: 'WHILE', value: true },
    { kind: 'output', line: 3, column: 3, value: '1' },
    { kind: 'assign', line: 4, column: 3, name: 'i', value: '2' },
    { kind: 'condition', line: 2, column: 1, branch: 'WHILE', value: false },
    { kind: 'condition', line: 6, column: 1, branch: 'IF', value: true },
    { kind: 'output', line: 7, column: 3, value: 'TRUE' },
  ]);
  assert.equal(runPseudocode(source, 'zh', { initialVariables: { start: 1 } }).trace, undefined);

  const runner = createPseudocodeRunner(source, 'zh', options);
  assert.equal(runner.stepChunk(1).done, false);
  const cancelled = runner.cancel();
  assert.equal(cancelled.status, 'cancelled');
  assert.deepEqual(cancelled.trace, traced.trace?.slice(0, 1));
  assert.equal(runner.stepChunk().result, cancelled);

  const limited = runPseudocode('WHILE 1 = 1 DO\nENDWHILE', 'zh', {
    captureTrace: true,
    maxSteps: PSEUDO_LIMITS.maxTraceEntries * 6,
  });
  assert.equal(limited.diagnostic?.code, 'STEP_LIMIT');
  assert.equal(limited.trace?.length, PSEUDO_LIMITS.maxTraceEntries);
  assert.equal(limited.traceTruncated, true);
});

test('exercise inputs remain per-run and must match identifier and integer limits', () => {
  assert.deepEqual(runPseudocode('OUTPUT score', 'zh', { initialVariables: { score: -3 } }).outputs, ['-3']);
  assert.equal(runPseudocode('OUTPUT score', 'zh').diagnostic?.code, 'UNASSIGNED_VAR');
  const inherited = Object.create({ score: 3 }) as Record<string, number>;
  assert.equal(runPseudocode('OUTPUT score', 'zh', { initialVariables: inherited }).diagnostic?.code, 'UNASSIGNED_VAR');
  const oversized = Object.fromEntries(
    Array.from({ length: PSEUDO_LIMITS.maxInitialVariables + 1 }, (_, index) => [`v${index}`, index])
  );
  for (const initialVariables of [{ OUTPUT: 3 }, { 'a-b': 3 }, { score: 1.1 }, { score: PSEUDO_LIMITS.maxInt + 1 }, oversized]) {
    const result = runPseudocode('OUTPUT 0', 'en', { initialVariables });
    assert.equal(result.diagnostic?.code, 'INVALID_INITIAL_VARIABLE');
    assert.equal(result.diagnostic?.line, null);
  }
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

test('workspace rename-file, delete-file, monotonic nextFileSeq, and per-file lastRunUnchanged behavior', () => {
  let ws = createInitialPseudoWorkspace();
  assert.equal(ws.nextFileSeq, 2);
  assert.equal(ws.lastRunUnchanged, false);

  // Refuses deleting the last remaining file
  const refusedDelete = applyPseudoWorkspaceAction(ws, { type: 'delete-file', fileId: 'file-1' });
  assert.equal(refusedDelete.files.length, 1);
  assert.ok(refusedDelete.feedback.includes('至少'));

  // Create file-2 and file-3
  ws = applyPseudoWorkspaceAction(ws, { type: 'create-file', name: 'loop.pseudo' });
  assert.equal(ws.activeFileId, 'file-2');
  assert.equal(ws.nextFileSeq, 3);
  ws = applyPseudoWorkspaceAction(ws, { type: 'create-file', name: 'branch.pseudo' });
  assert.equal(ws.activeFileId, 'file-3');
  assert.equal(ws.nextFileSeq, 4);

  // Rename file-2 validly
  ws = applyPseudoWorkspaceAction(ws, { type: 'rename-file', fileId: 'file-2', name: 'loop_v2.pseudo' });
  assert.equal(ws.files.find((f) => f.id === 'file-2')?.name, 'loop_v2.pseudo');

  // Reject duplicate name (case-insensitive)
  const dupRename = applyPseudoWorkspaceAction(ws, {
    type: 'rename-file',
    fileId: 'file-3',
    name: 'LOOP_V2.PSEUDO',
  });
  assert.equal(dupRename.files.find((f) => f.id === 'file-3')?.name, 'branch.pseudo');
  assert.ok(dupRename.feedback.includes('同名'));

  // Reject empty or unsafe names
  for (const badName of ['', '   ', '../evil.pseudo', 'dir/file.pseudo', 'dir\\file.pseudo', 'a'.repeat(65)]) {
    const badRes = applyPseudoWorkspaceAction(ws, {
      type: 'rename-file',
      fileId: 'file-3',
      name: badName,
    });
    assert.equal(badRes.files.find((f) => f.id === 'file-3')?.name, 'branch.pseudo');
  }

  // Run file-3 once -> lastRunUnchanged false, recorded in lastRunByFileId
  const f3Res = runPseudocode(getActivePseudoFile(ws).content, ws.locale);
  ws = applyPseudoWorkspaceAction(ws, { type: 'set-run-result', result: f3Res });
  assert.equal(ws.lastRunUnchanged, false);
  assert.equal(ws.lastRunByFileId['file-3'], getActivePseudoFile(ws).content);

  // Run file-3 again without editing -> lastRunUnchanged true & feedback notices unchanged
  ws = applyPseudoWorkspaceAction(ws, { type: 'set-run-result', result: f3Res });
  assert.equal(ws.lastRunUnchanged, true);
  assert.ok(ws.feedback.includes('代码未变化'));

  // Switching to file-2 resets lastRunUnchanged to false (never leaks unchanged banner across files)
  ws = applyPseudoWorkspaceAction(ws, { type: 'select-file', fileId: 'file-2' });
  assert.equal(ws.activeFileId, 'file-2');
  assert.equal(ws.lastRunUnchanged, false);

  // Running file-2 for the first time also has lastRunUnchanged === false
  const f2Res = runPseudocode(getActivePseudoFile(ws).content, ws.locale);
  ws = applyPseudoWorkspaceAction(ws, { type: 'set-run-result', result: f2Res });
  assert.equal(ws.lastRunUnchanged, false);

  // Delete file-3 -> cleans lastRunByFileId['file-3'], nextFileSeq stays monotonic so new file gets file-4
  ws = applyPseudoWorkspaceAction(ws, { type: 'delete-file', fileId: 'file-3' });
  assert.equal(ws.lastRunByFileId['file-3'], undefined);
  assert.equal(ws.files.some((f) => f.id === 'file-3'), false);
  ws = applyPseudoWorkspaceAction(ws, { type: 'create-file', name: 'fresh.pseudo' });
  assert.equal(ws.activeFileId, 'file-4');
  assert.equal(ws.nextFileSeq, 5);
});

test('background or stale runs stay tied to the launch file without clearing another draft or unlocking progress', () => {
  let ws = createInitialPseudoWorkspace();
  const demo = getActivePseudoFile(ws);
  const defaultResult = runPseudocode(demo.content, 'zh');
  const pendingDefault = {
    type: 'set-run-result' as const,
    result: defaultResult,
    run: { fileId: demo.id, source: demo.content },
  };
  ws = applyPseudoWorkspaceAction(ws, { type: 'create-file' });
  const scratch = getActivePseudoFile(ws);
  ws = applyPseudoWorkspaceAction(ws, pendingDefault);
  assert.equal(ws.mastered, false);
  assert.equal(getActivePseudoFile(ws).dirty, true);
  assert.equal(ws.lastResult, null);
  assert.equal(ws.runsByFileId[demo.id]?.result, defaultResult);
  assert.equal(ws.runsByFileId[scratch.id], undefined);

  ws = applyPseudoWorkspaceAction(ws, {
    type: 'set-run-result',
    result: runPseudocode(scratch.content, 'zh'),
  });
  assert.equal(ws.mastered, false, 'a new but unmodified template is not a solution');
  const previousSource = 'OUTPUT 42';
  ws = applyPseudoWorkspaceAction(ws, { type: 'edit-source', content: previousSource });
  ws = applyPseudoWorkspaceAction(ws, { type: 'edit-source', content: 'OUTPUT 45' });
  ws = applyPseudoWorkspaceAction(ws, {
    type: 'set-run-result',
    result: runPseudocode(previousSource, 'zh'),
    run: { fileId: scratch.id, source: previousSource },
  });
  assert.equal(ws.mastered, false);
  assert.equal(getActivePseudoFile(ws).dirty, true);
  assert.equal(ws.runsByFileId[scratch.id]?.source, previousSource);
  assert.deepEqual(ws.consoleLines, ['42']);

  ws = applyPseudoWorkspaceAction(ws, { type: 'select-file', fileId: demo.id });
  assert.equal(ws.lastResult, defaultResult);
  ws = applyPseudoWorkspaceAction(ws, { type: 'clear-console' });
  assert.equal(ws.runsByFileId[demo.id], undefined);
  assert.equal(ws.lastRunByFileId[demo.id], demo.content);
  assert.equal(ws.runsByFileId[scratch.id]?.source, previousSource);
  ws = applyPseudoWorkspaceAction(ws, { type: 'delete-file', fileId: scratch.id });
  assert.equal(ws.runsByFileId[scratch.id], undefined);
  assert.equal(ws.lastRunByFileId[scratch.id], undefined);

  const reset = applyPseudoWorkspaceAction(ws, { type: 'reset-workspace' });
  assert.notEqual(getActivePseudoFile(reset).id, demo.id);
  assert.equal(applyPseudoWorkspaceAction(reset, pendingDefault), reset);
});

test('guided exercise names never overwrite notes, drafts reopen, and all cases must match the current source', () => {
  const exercise = PSEUDO_EXERCISES[0];
  let ws = createInitialPseudoWorkspace();
  ws = applyPseudoWorkspaceAction(ws, { type: 'create-file', name: exercise.fileName.toUpperCase() });
  const note = getActivePseudoFile(ws);
  const duplicate = applyPseudoWorkspaceAction(ws, { type: 'create-file', name: exercise.fileName });
  assert.equal(duplicate.files, ws.files);
  ws = applyPseudoWorkspaceAction(ws, { type: 'open-exercise', exerciseId: exercise.id });
  const draft = getActivePseudoFile(ws);
  assert.equal(draft.exerciseId, exercise.id);
  assert.equal(draft.content, exercise.starter);
  assert.notEqual(draft.name.toLowerCase(), note.name.toLowerCase());
  assert.equal(ws.files.find((file) => file.id === note.id), note);

  function runCases(source: string) {
    const result = runPseudocode(source, 'zh', { initialVariables: exercise.cases[0].variables });
    const checks = exercise.cases.map(({ label, variables, expected }) => {
      const run = runPseudocode(source, 'zh', { initialVariables: variables });
      const actual = run.outputs;
      const passed = run.status === 'success' &&
        actual.length === expected.length && expected.every((line, index) => actual[index] === line);
      return { label, expected, actual, passed };
    });
    return { type: 'set-run-result' as const, result, run: { fileId: draft.id, source, checks } };
  }

  ws = applyPseudoWorkspaceAction(ws, runCases(draft.content));
  assert.deepEqual(ws.completedExerciseIds, []);
  assert.equal(ws.mastered, false);

  const hardcoded = 'OUTPUT 255';
  ws = applyPseudoWorkspaceAction(ws, { type: 'edit-source', content: hardcoded });
  const wrongRun = runCases(hardcoded);
  assert.equal(wrongRun.run.checks[0].passed, true);
  ws = applyPseudoWorkspaceAction(ws, wrongRun);
  assert.deepEqual(ws.completedExerciseIds, []);

  const solution = 'OUTPUT unitPrice * quantity + shipping';
  const correctRun = runCases(solution);
  ws = applyPseudoWorkspaceAction(ws, correctRun);
  assert.deepEqual(ws.completedExerciseIds, [], 'a valid result for a stale snapshot does not complete the task');
  ws = applyPseudoWorkspaceAction(ws, { type: 'edit-source', content: solution });
  ws = applyPseudoWorkspaceAction(ws, {
    ...correctRun,
    run: { ...correctRun.run, checks: correctRun.run.checks.slice(0, 1) },
  });
  assert.deepEqual(ws.completedExerciseIds, [], 'a passing subset does not complete the task');
  ws = applyPseudoWorkspaceAction(ws, correctRun);
  ws = applyPseudoWorkspaceAction(ws, correctRun);
  assert.deepEqual(ws.completedExerciseIds, [exercise.id]);
  assert.equal(ws.mastered, true);
  assert.equal(ws.runsByFileId[draft.id]?.checks?.length, exercise.cases.length);

  const fileCount = ws.files.length;
  ws = applyPseudoWorkspaceAction(ws, { type: 'select-file', fileId: note.id });
  ws = applyPseudoWorkspaceAction(ws, { type: 'open-exercise', exerciseId: exercise.id });
  assert.equal(ws.files.length, fileCount);
  assert.equal(getActivePseudoFile(ws).id, draft.id);
  assert.equal(getActivePseudoFile(ws).content, solution);
});

test('transpilePseudocode emits pure Python and JavaScript AST translations and checks source limit before parse', () => {
  const src = [
    'x <- 1',
    'WHILE x <> 4 DO',
    '  IF x = 2 THEN',
    '    y <- x * 10',
    '    OUTPUT y',
    '  ELSE',
    '    OUTPUT "step"',
    '  ENDIF',
    '  x <- x + 1',
    'ENDWHILE',
  ].join('\n');

  const py = transpilePseudocode(src, 'python', 'zh');
  assert.equal(py.ok, true);
  if (py.ok) {
    assert.ok(py.code.includes('while x != 4:'));
    assert.ok(py.code.includes('if x == 2:'));
    assert.ok(py.code.includes('print(y)'));
    assert.ok(py.code.includes('print("step")'));
  }

  const js = transpilePseudocode(src, 'javascript', 'en');
  assert.equal(js.ok, true);
  if (js.ok) {
    assert.ok(js.code.includes('let y;'), 'Nested-first variable must be hoisted in JS');
    assert.ok(js.code.includes('let x = 1;'));
    assert.ok(js.code.includes('while (x !== 4) {'));
    assert.ok(js.code.includes('if (x === 2) {'));
    assert.ok(js.code.includes('console.log(y);'));
  }

  // Enforces maxSourceBytes before parsing
  const oversized = `# ${'x'.repeat(PSEUDO_LIMITS.maxSourceBytes + 16)}`;
  const limitRes = transpilePseudocode(oversized, 'python', 'en');
  assert.equal(limitRes.ok, false);
  if (!limitRes.ok) {
    assert.equal(limitRes.diagnostic.code, 'SOURCE_LIMIT');
  }

  // Reports syntax diagnostics cleanly
  const badSyntax = transpilePseudocode('IF 1 = 1 THEN\nOUTPUT 1', 'javascript', 'zh');
  assert.equal(badSyntax.ok, false);
  if (!badSyntax.ok) {
    assert.equal(badSyntax.diagnostic.code, 'MISSING_ENDIF');
  }
});

test('transpilePseudocode preserves right-child subtraction parentheses for a - (b + c) and a - (b - c)', () => {
  const src = [
    'a <- 10',
    'b <- 2',
    'c <- 3',
    'x <- a - (b + c)',
    'y <- a - (b - c)',
    'z <- 10 - (2 + 3)',
    'OUTPUT x',
    'OUTPUT y',
    'OUTPUT z',
  ].join('\n');

  const interp = runPseudocode(src, 'zh');
  assert.equal(interp.status, 'success');
  assert.deepEqual(interp.outputs, ['5', '11', '5']);

  const py = transpilePseudocode(src, 'python', 'zh');
  assert.equal(py.ok, true);
  if (py.ok) {
    assert.ok(py.code.includes('x = a - (b + c)'), `Expected 'x = a - (b + c)' in:\n${py.code}`);
    assert.ok(py.code.includes('y = a - (b - c)'), `Expected 'y = a - (b - c)' in:\n${py.code}`);
    assert.ok(py.code.includes('z = 10 - (2 + 3)'), `Expected 'z = 10 - (2 + 3)' in:\n${py.code}`);
  }

  const js = transpilePseudocode(src, 'javascript', 'en');
  assert.equal(js.ok, true);
  if (js.ok) {
    assert.ok(js.code.includes('let x = a - (b + c);'), `Expected 'let x = a - (b + c);' in:\n${js.code}`);
    assert.ok(js.code.includes('let y = a - (b - c);'), `Expected 'let y = a - (b - c);' in:\n${js.code}`);
    assert.ok(js.code.includes('let z = 10 - (2 + 3);'), `Expected 'let z = 10 - (2 + 3);' in:\n${js.code}`);

    const logged: string[] = [];
    vm.runInNewContext(js.code, {
      console: {
        log: (v: unknown) => logged.push(String(v)),
      },
    });
    assert.deepEqual(logged, ['5', '11', '5']);
  }
});
