import test from 'node:test';
import assert from 'node:assert/strict';
import { runPseudocode } from '../src/domain/pseudocodeEngine.ts';
import {
  PSEUDO_EXERCISES,
  type PseudoExercise,
  type PseudoExerciseId,
} from '../src/domain/pseudocodeExercises.ts';

const SOLUTIONS: Record<PseudoExerciseId, string> = {
  'parts-total': 'OUTPUT unitPrice * quantity + shipping',
  'cpu-temperature': [
    'IF temperature >= 80 THEN',
    '  OUTPUT "检查散热"',
    'ELSE',
    '  OUTPUT "温度正常"',
    'ENDIF',
  ].join('\n'),
  'rounds-sum': [
    'current <- 1',
    'total <- 0',
    'WHILE current <= rounds DO',
    '  total <- total + current',
    '  current <- current + 1',
    'ENDWHILE',
    'OUTPUT total',
  ].join('\n'),
};

function runExerciseCases(exercise: PseudoExercise, source: string) {
  return exercise.cases.map(({ label, variables }) => {
    const result = runPseudocode(source, 'zh', { initialVariables: variables });
    assert.equal(result.status, 'success', `${exercise.id} / ${label}: ${result.diagnostic?.message ?? ''}`);
    return result.outputs;
  });
}

for (const exercise of PSEUDO_EXERCISES) {
  test(`${exercise.id}: reference solution succeeds, starter and a fixed sample cannot pass`, () => {
    const expected = exercise.cases.map((testCase) => testCase.expected);
    const sampleLine = exercise.cases[0].expected[0];
    assert.deepEqual(runExerciseCases(exercise, SOLUTIONS[exercise.id]), expected);
    assert.notDeepEqual(runExerciseCases(exercise, exercise.starter), expected);
    assert.notDeepEqual(runExerciseCases(exercise, `OUTPUT ${JSON.stringify(sampleLine)}`), expected);
  });
}

test('the temperature exercise rejects > 80 at the boundary only', () => {
  const exercise = PSEUDO_EXERCISES.find(({ id }) => id === 'cpu-temperature');
  assert.ok(exercise);
  const observed = runExerciseCases(exercise, SOLUTIONS['cpu-temperature'].replace('>=', '>'));
  const failedTemperatures = exercise.cases
    .filter((testCase, index) => observed[index][0] !== testCase.expected[0])
    .map((testCase) => testCase.variables.temperature);
  assert.deepEqual(failedTemperatures, [80]);
});
