import type { PseudoDiagnostic } from './pseudocodeEngine.ts';

export type PseudoExerciseId = 'parts-total' | 'cpu-temperature' | 'rounds-sum';

interface PseudoExerciseCase {
  readonly label: string;
  readonly variables: Readonly<Record<string, number>>;
  readonly expected: readonly string[];
}

export interface PseudoExercise {
  readonly id: PseudoExerciseId;
  readonly title: string;
  readonly goal: string;
  readonly hint: string;
  readonly fileName: string;
  readonly starter: string;
  readonly cases: readonly [PseudoExerciseCase, ...PseudoExerciseCase[]];
}

export interface PseudoExerciseCheck {
  label: string;
  expected: readonly string[];
  actual: readonly string[];
  passed: boolean;
  variables?: Readonly<Record<string, number>>;
  diagnostic?: PseudoDiagnostic;
}

export const PSEUDO_EXERCISES: readonly PseudoExercise[] = [
  {
    id: 'parts-total',
    title: '算出配件合计',
    goal: '系统提供配件单价 unitPrice、数量 quantity 和运费 shipping。计算合计金额（元），只输出一行数字，不加单位。',
    hint: '先用乘法得到配件小计，再加运费。可以把小计和合计分别存到变量里。',
    fileName: 'parts-total.pseudo',
    starter: [
      '# 系统已提供 unitPrice、quantity 和 shipping。',
      '# TODO：计算合计，用合计替换下面的单价输出。',
      'OUTPUT unitPrice',
    ].join('\n'),
    cases: [
      { label: '两件配件，有运费', variables: { unitPrice: 120, quantity: 2, shipping: 15 }, expected: ['255'] },
      { label: '三件配件，免运费', variables: { unitPrice: 90, quantity: 3, shipping: 0 }, expected: ['270'] },
      { label: '单件配件，有运费', variables: { unitPrice: 37, quantity: 1, shipping: 8 }, expected: ['45'] },
      { label: '空清单，无运费', variables: { unitPrice: 75, quantity: 0, shipping: 0 }, expected: ['0'] },
    ],
  },
  {
    id: 'cpu-temperature',
    title: '判断 CPU 温度',
    goal: '系统提供 CPU 温度 temperature（°C）。本练习用 80°C 作为阈值：达到或超过 80 时输出「检查散热」，否则输出「温度正常」。只输出一行。',
    hint: '用 IF 和 ELSE 分开两种情况；想一想温度刚好等于 80 时应该走哪条分支。',
    fileName: 'cpu-temperature.pseudo',
    starter: [
      '# 系统已提供 temperature。',
      '# TODO：根据温度输出对应的文字，而不是直接输出数字。',
      'OUTPUT temperature',
    ].join('\n'),
    cases: [
      { label: '常温 · 72°C', variables: { temperature: 72 }, expected: ['温度正常'] },
      { label: '低于阈值 · 79°C', variables: { temperature: 79 }, expected: ['温度正常'] },
      { label: '达到阈值 · 80°C', variables: { temperature: 80 }, expected: ['检查散热'] },
      { label: '高于阈值 · 92°C', variables: { temperature: 92 }, expected: ['检查散热'] },
    ],
  },
  {
    id: 'rounds-sum',
    title: '累加检测轮次',
    goal: '系统提供检测总轮数 rounds。使用 WHILE，把检测编号从 1 一直加到 rounds。没有检测时总和为 0。只输出一行总和。',
    hint: '用一个变量记录当前编号，一个变量记录总和。每轮把当前编号加入总和，再把编号加 1。',
    fileName: 'rounds-sum.pseudo',
    starter: [
      '# 系统已提供 rounds。',
      'current <- 1',
      'total <- 0',
      '# TODO：在输出之前，循环把每个编号加进 total。',
      'OUTPUT total',
    ].join('\n'),
    cases: [
      { label: '4 轮检测', variables: { rounds: 4 }, expected: ['10'] },
      { label: '没有检测', variables: { rounds: 0 }, expected: ['0'] },
      { label: '仅 1 轮检测', variables: { rounds: 1 }, expected: ['1'] },
      { label: '7 轮检测', variables: { rounds: 7 }, expected: ['28'] },
      { label: '20 轮检测', variables: { rounds: 20 }, expected: ['210'] },
    ],
  },
];
