/**
 * Pro Build & Compatibility Studio + Thermals/Paste + FPS/Bottlenecks + POST Sandbox.
 * Zero external dependencies; erasable TypeScript syntax only.
 */

import { type Feedback } from './courseMachine.ts';
import {
  CATEGORIES,
  COMPACT_ITX_BUILD_IDS,
  DEMO_BUILD_IDS,
  demoBuildParts,
  partById,
  type FormFactor,
  type HardwarePart,
  type PartCategory,
} from './catalog.ts';

export type PastePatternId = 'dot' | 'line' | 'cross' | 'spread';
export type CoolerOrientationDeg = 0 | 90 | 180 | 270;
export type PsuOrientationDeg = 0 | 180;
export type DisplayCableTarget = 'none' | 'gpu' | 'motherboard';

export interface PasteState {
  patternId: PastePatternId;
  amountMl: number;
  offsetCm: number;
  pressed: boolean;
  stale: boolean;
}

export interface RearWiringState {
  psuCordPlugged: boolean;
  psuSwitchOn: boolean;
  displayCableTarget: DisplayCableTarget;
  frontPanelPowerWired: boolean;
}

export interface PasteEvaluation {
  patternId: PastePatternId;
  patternLabel: string;
  amountMl: number;
  coverage: number;
  spill: number;
  thickness: number;
  bubble: number;
  offsetCm: number;
  penaltyC: number;
  quality: 'good' | 'ok' | 'poor';
  pressed: boolean;
  stale: boolean;
  notes: Array<{ level: 'info' | 'warn'; text: string }>;
}

export interface CompatIssue {
  level: 'error' | 'warn' | 'info';
  code: string;
  text: string;
}

export interface BuildScoreReport {
  total: number;
  gaming: number;
  productivity: number;
  cpu: number;
  gpu: number;
  memory: number;
  storage: number;
  cooling: number;
  load: {
    cpuTdp: number;
    gpuTdp: number;
    rest: number;
    total: number;
    recommendedPsu: number;
  };
  psuHeadroom: number;
  fps: {
    fhd: number;
    qhd: number;
    uhd: number;
  };
  tier: '入门' | '主流' | '主流偏高' | '高端' | '旗舰';
  bottlenecks: string[];
  missing: string[];
}

export interface ThermalReport {
  cpuTemp: number | null;
  gpuTemp: number | null;
  coolerPenaltyC: number;
  psuPenaltyC: number;
  pastePenaltyC: number;
  issues: Array<{ level: 'error' | 'warn' | 'info'; text: string }>;
}

export type PostStage = 'NO_POWER' | 'POST_ERROR' | 'NO_DISPLAY' | 'THERMAL_THROTTLE' | 'BOOT_OK';
export type PostDebugLed = 'OFF' | 'CPU' | 'DRAM' | 'VGA' | 'BOOT' | 'OK';

export interface PostDiagnosticReport {
  booted: boolean;
  stage: PostStage;
  debugLed: PostDebugLed;
  beepCode: string;
  title: string;
  summary: string;
  errors: Array<{ code: string; text: string }>;
  warnings: Array<{ code: string; text: string }>;
}

export interface ProStudioState {
  parts: Partial<Record<PartCategory, HardwarePart>>;
  paste: PasteState | null;
  coolerDeg: CoolerOrientationDeg;
  psuDeg: PsuOrientationDeg;
  wiring: RearWiringState;
  lastPost: PostDiagnosticReport | null;
  feedback: Feedback;
}

export type ProStudioAction =
  | { type: 'select-part'; partId: string }
  | { type: 'remove-part'; category: PartCategory }
  | { type: 'load-preset'; preset: 'demo' | 'compact-itx' | 'empty' }
  | { type: 'set-paste'; patternId: PastePatternId; amountMl: number; offsetCm?: number }
  | { type: 'clear-paste' }
  | { type: 'set-cooler-orientation'; degrees: CoolerOrientationDeg }
  | { type: 'set-psu-orientation'; degrees: PsuOrientationDeg }
  | { type: 'toggle-psu-cord' }
  | { type: 'toggle-psu-switch' }
  | { type: 'set-display-cable'; target: DisplayCableTarget }
  | { type: 'toggle-front-panel-power' }
  | { type: 'run-post' }
  | { type: 'reset-studio' };

export const IDEAL_PASTE_ML = 0.1;
const IHS_AREA_CM2 = 16.0;

export const PASTE_PATTERNS: ReadonlyArray<{
  id: PastePatternId;
  label: string;
  hint: string;
  spread: number;
  bubble: number;
}> = [
  {
    id: 'dot',
    label: '中点法',
    hint: '挤一颗黄豆大小在正中，靠扣具压力自己摊开',
    spread: 1.0,
    bubble: 0.02,
  },
  {
    id: 'line',
    label: '一条线',
    hint: '沿长边挤一条，适合顶盖偏长的平台',
    spread: 0.95,
    bubble: 0.04,
  },
  {
    id: 'cross',
    label: '十字',
    hint: '横竖各一条，覆盖快但容易挤多',
    spread: 0.92,
    bubble: 0.05,
  },
  {
    id: 'spread',
    label: '刮平',
    hint: '用刮刀抹匀，覆盖率高但容易裹气泡',
    spread: 1.06,
    bubble: 0.12,
  },
];

const FORM_FACTOR_RANK: Record<FormFactor, number> = {
  ITX: 1,
  mATX: 2,
  ATX: 3,
};

const COOLER_ORIENTATIONS: Record<CoolerOrientationDeg, { label: string; penaltyC: number; note?: string }> = {
  0: { label: '风道 前 → 后', penaltyC: 0 },
  90: { label: '风道 下 → 上', penaltyC: 4, note: '竖着装：热风往顶上走，和机箱的前后风道对不上' },
  180: { label: '风道 后 → 前', penaltyC: 8, note: '装反了：风扇把热风往前面板吹，机箱里自己循环' },
  270: { label: '风道 上 → 下', penaltyC: 6, note: '竖着装还朝下：热风顶在显卡上' },
};

const PSU_ORIENTATIONS: Record<PsuOrientationDeg, { label: string; penaltyC: number; note?: string }> = {
  0: { label: '风扇朝网孔进风', penaltyC: 0 },
  180: { label: '风扇朝托盘', penaltyC: 9, note: '电源风扇朝托盘吸不到风，电源会闷到过热' },
};

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function numMetric(part: HardwarePart | undefined, key: string, fallback = 0): number {
  const val = part?.metrics[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function strMetric(part: HardwarePart | undefined, key: string): string {
  const val = part?.metrics[key];
  return typeof val === 'string' ? val : '';
}

function formFactorRank(part: HardwarePart | undefined): number {
  const ff = strMetric(part, 'formFactor');
  if (ff === 'ITX' || ff === 'mATX' || ff === 'ATX') {
    return FORM_FACTOR_RANK[ff];
  }
  return 0;
}

function cloneStudioState(state: ProStudioState): ProStudioState {
  return JSON.parse(JSON.stringify(state)) as ProStudioState;
}

function loadEstimate(parts: Partial<Record<PartCategory, HardwarePart>>) {
  const cpuTdp = numMetric(parts.cpu, 'tdp', 0);
  const gpuTdp = numMetric(parts.gpu, 'tdp', 0);
  const rest = 70;
  const total = cpuTdp + gpuTdp + rest;
  const recommendedPsu = Math.ceil((total * 1.4) / 50) * 50;
  return { cpuTdp, gpuTdp, rest, total, recommendedPsu };
}

export function checkCompatibility(parts: Partial<Record<PartCategory, HardwarePart>>): CompatIssue[] {
  const issues: CompatIssue[] = [];
  const add = (level: CompatIssue['level'], code: string, text: string) => {
    issues.push({ level, code, text });
  };

  for (const c of CATEGORIES) {
    if (!parts[c.id]) {
      add('info', `missing-${c.id}`, `还没选${c.label}`);
    }
  }

  const { cpu, motherboard: mb, ram, gpu, psu, cooler, case: chassis } = parts;

  if (cpu && mb && strMetric(cpu, 'socket') !== strMetric(mb, 'socket')) {
    add('error', 'socket', `CPU 插槽 ${strMetric(cpu, 'socket')} 与主板 ${strMetric(mb, 'socket')} 不匹配`);
  }

  if (ram && mb && strMetric(ram, 'type') !== strMetric(mb, 'memType')) {
    add('error', 'ram-type', `内存是 ${strMetric(ram, 'type')}，主板只支持 ${strMetric(mb, 'memType')}`);
  }

  if (mb && chassis) {
    const mbRank = formFactorRank(mb);
    const caseRank = formFactorRank(chassis);
    const mbFf = strMetric(mb, 'formFactor');
    const caseFf = strMetric(chassis, 'formFactor');
    if (mbRank > caseRank) {
      add('error', 'form-factor-fit', `${mbFf} 主板尺寸大于 ${caseFf} 机箱，装不进去`);
    } else if (mbRank > 0 && mbRank < caseRank) {
      add('warn', 'form-factor-small', `${mbFf} 小板装在 ${caseFf} 机箱里可用，但空间略显空旷`);
    }
  }

  if (gpu && chassis && numMetric(gpu, 'lengthMM') > numMetric(chassis, 'gpuMaxMM')) {
    add(
      'error',
      'gpu-length',
      `显卡 ${numMetric(gpu, 'lengthMM')}mm 超过机箱限长 ${numMetric(chassis, 'gpuMaxMM')}mm`
    );
  }

  if (cooler && chassis && numMetric(cooler, 'heightMM') > numMetric(chassis, 'coolerMaxMM')) {
    add(
      'error',
      'cooler-height',
      `散热器 ${numMetric(cooler, 'heightMM')}mm 超过机箱限高 ${numMetric(chassis, 'coolerMaxMM')}mm`
    );
  }

  if (psu) {
    const load = loadEstimate(parts);
    const wattage = numMetric(psu, 'wattage');
    if (wattage < load.total * 1.1) {
      add('error', 'psu-power', `整机估算 ${load.total}W，${wattage}W 电源扛不住`);
    } else if (wattage < load.total * 1.35) {
      add('warn', 'psu-headroom', `${wattage}W 对 ${load.total}W 的负载余量偏紧`);
    }
  }

  if (cooler && cpu && numMetric(cooler, 'tdpCapacity') < numMetric(cpu, 'tdp')) {
    add(
      'warn',
      'cooler-tdp',
      `散热器解热 ${numMetric(cooler, 'tdpCapacity')}W 低于 CPU TDP ${numMetric(cpu, 'tdp')}W`
    );
  }

  return issues;
}

export function isBuildComplete(parts: Partial<Record<PartCategory, HardwarePart>>): boolean {
  return CATEGORIES.every((c) => Boolean(parts[c.id])) && !checkCompatibility(parts).some((i) => i.level === 'error');
}

export function evaluatePaste(input: {
  patternId: PastePatternId;
  amountMl: number;
  offsetCm?: number;
  pressed?: boolean;
  stale?: boolean;
}): PasteEvaluation {
  const pattern = PASTE_PATTERNS.find((p) => p.id === input.patternId) ?? PASTE_PATTERNS[0];
  const ml = Number.isFinite(input.amountMl) ? clamp(input.amountMl, 0, 0.5) : 0;
  const offset =
    input.offsetCm !== undefined && Number.isFinite(input.offsetCm) ? clamp(input.offsetCm, 0, 3) : 0;
  const ratio = ml / IDEAL_PASTE_ML;

  const notes: Array<{ level: 'info' | 'warn'; text: string }> = [];
  let coverage = clamp(0.28 + ratio * 0.78 * pattern.spread, 0, 1);
  const offFactor = clamp(1 - offset / 3.2, 0, 1);
  coverage = clamp(coverage * (0.55 + 0.45 * offFactor), 0, 1);
  const bubble = pattern.bubble * (1 + Math.max(0, ratio - 1));
  coverage = clamp(coverage - bubble * 0.35, 0, 1);

  const spill = clamp((ratio - 1.25) / 0.75, 0, 1);
  const thickness = coverage > 0.05 ? ml / (IHS_AREA_CM2 * coverage) : 0;

  if (ml < 0.04) notes.push({ level: 'warn', text: '硅脂太少了，压开后边角肯定盖不满' });
  if (ratio > 1.5) notes.push({ level: 'warn', text: '挤太多了，会溢出到顶盖外面，弄脏主板' });
  if (offset > 1.0) notes.push({ level: 'warn', text: '涂抹点偏离中心，压开后中间厚、四角空' });
  if (pattern.id === 'spread') notes.push({ level: 'info', text: '刮平容易裹气泡，长期高低温循环会泵出' });

  const pressed = Boolean(input.pressed);
  const stale = Boolean(input.stale);
  if (stale) notes.push({ level: 'warn', text: '拆过散热器后旧硅脂已压散失效，需擦净重涂' });

  const uncovered = clamp(1 - coverage, 0, 1);
  const penaltyC = uncovered * 22 + bubble * 14 + spill * 3;
  const quality: PasteEvaluation['quality'] =
    !stale && coverage > 0.92 && spill < 0.15 ? 'good' : !stale && coverage > 0.75 ? 'ok' : 'poor';

  return {
    patternId: pattern.id,
    patternLabel: pattern.label,
    amountMl: +ml.toFixed(3),
    coverage: +coverage.toFixed(3),
    spill: +spill.toFixed(3),
    thickness: +thickness.toFixed(4),
    bubble: +bubble.toFixed(3),
    offsetCm: +offset.toFixed(2),
    penaltyC: +penaltyC.toFixed(1),
    quality,
    pressed,
    stale,
    notes,
  };
}

function isPasteEvaluation(p: PasteState | PasteEvaluation): p is PasteEvaluation {
  return 'penaltyC' in p && typeof p.penaltyC === 'number' && 'coverage' in p;
}

export function thermalReport(input: {
  parts: Partial<Record<PartCategory, HardwarePart>>;
  paste: PasteState | PasteEvaluation | null;
  coolerDeg?: CoolerOrientationDeg;
  psuDeg?: PsuOrientationDeg;
}): ThermalReport {
  const { parts, paste, coolerDeg = 0, psuDeg = 0 } = input;
  const issues: ThermalReport['issues'] = [];
  let cpuTemp: number | null = null;
  let gpuTemp: number | null = null;

  const coolerAir = COOLER_ORIENTATIONS[coolerDeg] ?? COOLER_ORIENTATIONS[0];
  const psuAir = PSU_ORIENTATIONS[psuDeg] ?? PSU_ORIENTATIONS[0];
  const coolerPenaltyC = parts.cooler ? coolerAir.penaltyC : 0;
  const psuPenaltyC = parts.psu ? psuAir.penaltyC : 0;
  let pastePenaltyC = 0;

  const { cpu, cooler, gpu, psu } = parts;
  if (cpu) {
    const capacity = numMetric(cooler, 'tdpCapacity', 0);
    const cpuTdp = numMetric(cpu, 'tdp', 65);
    let temp = 0;
    if (!cooler) {
      temp = 97;
      issues.push({ level: 'error', text: '没装散热器，CPU 开机就会撞温度墙' });
    } else {
      const load = cpuTdp / Math.max(capacity, 1);
      temp = 33 + 47 * clamp(load, 0.2, 1.7);
      if (!paste) {
        pastePenaltyC = 17;
        temp += pastePenaltyC;
        issues.push({ level: 'error', text: '散热器和 CPU 之间没有硅脂：空隙里全是空气，温度直接高十几度' });
      } else {
        const evaluated = isPasteEvaluation(paste) ? paste : evaluatePaste(paste);
        if (evaluated.stale) {
          pastePenaltyC = Math.max(14, evaluated.penaltyC);
          temp += pastePenaltyC;
          issues.push({ level: 'error', text: '拆过散热器后旧硅脂已失效，必须擦净重涂才能压住温度' });
        } else if (!evaluated.pressed) {
          pastePenaltyC = evaluated.penaltyC;
          temp += pastePenaltyC;
          issues.push({ level: 'warn', text: '硅脂还没被扣具压开，装上散热器才会摊匀' });
        } else {
          pastePenaltyC = evaluated.penaltyC;
          temp += pastePenaltyC;
          if (evaluated.coverage < 0.8) {
            issues.push({
              level: 'warn',
              text: `硅脂只盖住 ${Math.round(evaluated.coverage * 100)}% 的顶盖，边角是空的`,
            });
          }
          if (evaluated.spill > 0.3) {
            issues.push({ level: 'warn', text: '硅脂挤多了，已经糊到顶盖外面' });
          }
        }
      }
      temp += coolerAir.penaltyC;
      if (coolerAir.note) {
        issues.push({ level: 'warn', text: coolerAir.note });
      }
    }
    cpuTemp = Math.round(temp);
  }

  if (gpu) {
    gpuTemp = Math.round(38 + numMetric(gpu, 'tdp', 120) / 6);
  }

  if (psu && psuAir.note) {
    issues.push({ level: 'warn', text: psuAir.note });
  }

  return {
    cpuTemp,
    gpuTemp,
    coolerPenaltyC,
    psuPenaltyC,
    pastePenaltyC: +pastePenaltyC.toFixed(1),
    issues,
  };
}

function memoryScore(ram: HardwarePart | undefined): number {
  if (!ram) return 0;
  const capacityGB = numMetric(ram, 'capacityGB', 0);
  const speedMTs = numMetric(ram, 'speedMTs', 0);
  return clamp((capacityGB / 64) * 55 + (speedMTs / 8000) * 45, 0, 100);
}

function storageScore(ssd: HardwarePart | undefined): number {
  if (!ssd) return 0;
  const readMBs = numMetric(ssd, 'readMBs', 0);
  const writeMBs = numMetric(ssd, 'writeMBs', 0);
  return clamp((readMBs / 7450) * 70 + (writeMBs / 6900) * 30, 0, 100);
}

function coolingScore(parts: Partial<Record<PartCategory, HardwarePart>>): number {
  const { cpu, cooler } = parts;
  if (!cpu || !cooler) return 0;
  const headroom = numMetric(cooler, 'tdpCapacity', 0) - numMetric(cpu, 'tdp', 0);
  return clamp(55 + (headroom / 250) * 45, 0, 100);
}

function tierOf(score: number): BuildScoreReport['tier'] {
  if (score >= 88) return '旗舰';
  if (score >= 75) return '高端';
  if (score >= 60) return '主流偏高';
  if (score >= 40) return '主流';
  return '入门';
}

export function scoreBuild(parts: Partial<Record<PartCategory, HardwarePart>>): BuildScoreReport {
  const cpu = numMetric(parts.cpu, 'score', 0);
  const gpu = numMetric(parts.gpu, 'score', 0);
  const memory = memoryScore(parts.ram);
  const storage = storageScore(parts.storage);
  const cooling = coolingScore(parts);
  const load = loadEstimate(parts);

  const gaming = cpu * 0.25 + gpu * 0.5 + memory * 0.1 + storage * 0.1 + cooling * 0.05;
  const productivity = cpu * 0.5 + gpu * 0.2 + memory * 0.15 + storage * 0.15;
  const total = Math.round(gaming * 0.6 + productivity * 0.4);

  const cpuFactor = clamp(0.55 + cpu / 200, 0.55, 1.05);
  const fhd = Math.round(gpu * 2.2 * cpuFactor);
  const qhd = Math.round(fhd * 0.62);
  const uhd = Math.round(fhd * 0.33);

  const psuHeadroom = numMetric(parts.psu, 'wattage', 0) - load.total;
  const bottlenecks: string[] = [];
  if (parts.gpu && parts.cpu && gpu - cpu > 15) {
    bottlenecks.push('显卡强于 CPU：1080p 下 CPU 可能先到顶，显卡吃不满。');
  }
  if (parts.cpu && parts.gpu && cpu - gpu > 15) {
    bottlenecks.push('CPU 强于显卡：瓶颈在显卡，升级显卡收益更大。');
  }
  if (parts.cooler && parts.cpu && numMetric(parts.cooler, 'tdpCapacity') < numMetric(parts.cpu, 'tdp') * 0.9) {
    bottlenecks.push('散热解热能力低于 CPU TDP，长时间高负载会降频。');
  }
  if (parts.psu && psuHeadroom < load.total * 0.2) {
    bottlenecks.push('电源余量偏小（不足 20%），建议换更大瓦数。');
  }

  const missing = CATEGORIES.filter((c) => !parts[c.id]).map((c) => c.label);

  return {
    total,
    gaming: Math.round(gaming),
    productivity: Math.round(productivity),
    cpu,
    gpu,
    memory: Math.round(memory),
    storage: Math.round(storage),
    cooling: Math.round(cooling),
    load,
    psuHeadroom: Math.round(psuHeadroom),
    fps: { fhd, qhd, uhd },
    tier: tierOf(total),
    bottlenecks,
    missing,
  };
}

function resolveDebugLed(codes: string[]): PostDebugLed {
  if (
    codes.some(
      (c) =>
        c === 'socket' ||
        c === 'missing-cpu' ||
        c === 'missing-cooler' ||
        c === 'missing-motherboard' ||
        c === 'missing-case' ||
        c === 'cooler-height' ||
        c === 'form-factor-fit' ||
        c === 'psu-power'
    )
  ) {
    return 'CPU';
  }
  if (codes.some((c) => c === 'ram-type' || c === 'missing-ram')) {
    return 'DRAM';
  }
  if (codes.some((c) => c === 'gpu-length' || c === 'missing-gpu')) {
    return 'VGA';
  }
  if (codes.some((c) => c === 'missing-storage')) {
    return 'BOOT';
  }
  return 'CPU';
}

export function runPostDiagnostics(input: {
  parts: Partial<Record<PartCategory, HardwarePart>>;
  paste: PasteState | PasteEvaluation | null;
  coolerDeg?: CoolerOrientationDeg;
  psuDeg?: PsuOrientationDeg;
  wiring: RearWiringState;
}): PostDiagnosticReport {
  const { parts, paste, coolerDeg = 0, psuDeg = 0, wiring } = input;
  const compat = checkCompatibility(parts);
  const compatErrors = compat.filter((i) => i.level === 'error');
  const missingInfos = compat.filter((i) => i.level === 'info');
  const compatWarnings = compat
    .filter((i) => i.level === 'warn')
    .map((i) => ({ code: i.code, text: i.text }));

  const thermal = thermalReport({ parts, paste, coolerDeg, psuDeg });
  const thermalWarnings = thermal.issues
    .filter((i) => i.level === 'warn')
    .map((i, idx) => ({ code: `thermal-warn-${idx}`, text: i.text }));
  const warnings = [...compatWarnings, ...thermalWarnings];

  // 1. Power path check
  if (!parts.psu || !wiring.psuCordPlugged || !wiring.psuSwitchOn || !wiring.frontPanelPowerWired) {
    const errors: Array<{ code: string; text: string }> = [];
    if (!parts.psu) errors.push({ code: 'missing-psu', text: '机箱里还没有安装电源' });
    if (!wiring.psuCordPlugged) errors.push({ code: 'psu-cord-unplugged', text: '电源背面 AC 电源线还没插上' });
    if (!wiring.psuSwitchOn) errors.push({ code: 'psu-switch-off', text: '电源背面总开关还在 O（关闭）位置，请拨到 I（开启）' });
    if (!wiring.frontPanelPowerWired) {
      errors.push({ code: 'front-panel-unwired', text: '机箱前面板开机跳线（POWER SW）还没接上主板' });
    }
    return {
      booted: false,
      stage: 'NO_POWER',
      debugLed: 'OFF',
      beepCode: 'none',
      title: '无法通电（NO_POWER）',
      summary: errors[0]?.text ?? '整机未通电，请检查电源线、背面开关和开机跳线。',
      errors,
      warnings,
    };
  }

  // 2. Missing parts or hardware compatibility errors
  if (missingInfos.length > 0 || compatErrors.length > 0) {
    const errors = [
      ...compatErrors.map((i) => ({ code: i.code, text: i.text })),
      ...missingInfos.map((i) => ({ code: i.code, text: i.text })),
    ];
    const debugLed = resolveDebugLed(errors.map((e) => e.code));
    return {
      booted: false,
      stage: 'POST_ERROR',
      debugLed,
      beepCode: '2-short',
      title: `自检卡在 ${debugLed} 灯（POST_ERROR）`,
      summary: errors[0]?.text ?? '存在硬件缺失或兼容性错误，无法通过开机自检。',
      errors,
      warnings,
    };
  }

  // 3. Display cable target check
  if (
    wiring.displayCableTarget === 'none' ||
    (wiring.displayCableTarget === 'motherboard' && Boolean(parts.gpu)) ||
    (wiring.displayCableTarget === 'gpu' && !parts.gpu)
  ) {
    const errors: Array<{ code: string; text: string }> = [];
    if (wiring.displayCableTarget === 'none') {
      errors.push({ code: 'display-cable-none', text: '显示器信号线还没插到主机背面接口' });
    } else if (wiring.displayCableTarget === 'motherboard' && parts.gpu) {
      errors.push({
        code: 'display-cable-motherboard',
        text: '显示器线插在了主板核显口上！已安装独立显卡时必须插在显卡输出口才能亮屏。',
      });
    } else {
      errors.push({ code: 'display-cable-no-gpu', text: '显示器线接到了独显口，但当前未安装独立显卡' });
    }
    return {
      booted: false,
      stage: 'NO_DISPLAY',
      debugLed: 'VGA',
      beepCode: '1-long-3-short',
      title: '开机黑屏无显示（NO_DISPLAY）',
      summary: errors[0].text,
      errors,
      warnings,
    };
  }

  // 4. Thermal / paste check
  if (!paste || paste.stale || (thermal.cpuTemp !== null && thermal.cpuTemp >= 95)) {
    const errors: Array<{ code: string; text: string }> = [];
    if (!paste) {
      errors.push({ code: 'no-paste', text: '还没涂导热硅脂，CPU 表面与散热器底座之间存在空气隔热层' });
    } else if (paste.stale) {
      errors.push({ code: 'stale-paste', text: '拆下过散热器后旧硅脂已压散失效，必须擦净重涂再开机' });
    }
    if (thermal.cpuTemp !== null && thermal.cpuTemp >= 95) {
      errors.push({
        code: 'thermal-throttle',
        text: `CPU 温度估算达 ${thermal.cpuTemp}°C，已触发过热保护降频/关机`,
      });
    }
    return {
      booted: false,
      stage: 'THERMAL_THROTTLE',
      debugLed: 'CPU',
      beepCode: 'continuous-high',
      title: '过热保护报警（THERMAL_THROTTLE）',
      summary: errors[0]?.text ?? 'CPU 散热异常，触发过热保护。',
      errors,
      warnings,
    };
  }

  // 5. Boot OK
  return {
    booted: true,
    stage: 'BOOT_OK',
    debugLed: 'OK',
    beepCode: '1-short',
    title: '点亮成功！顺利进入系统（BOOT_OK）',
    summary: `嘀——自检全绿！CPU 约 ${thermal.cpuTemp ?? '--'}°C，显卡约 ${thermal.gpuTemp ?? '--'}°C。`,
    errors: [],
    warnings,
  };
}

function mapErrorCodeToCategories(code: string): PartCategory[] {
  if (code === 'socket') return ['cpu', 'motherboard'];
  if (code === 'ram-type') return ['ram', 'motherboard'];
  if (code === 'form-factor-fit') return ['motherboard', 'case'];
  if (code === 'gpu-length') return ['gpu', 'case'];
  if (code === 'cooler-height') return ['cooler', 'case'];
  if (
    code === 'psu-power' ||
    code === 'missing-psu' ||
    code === 'psu-cord-unplugged' ||
    code === 'psu-switch-off'
  ) {
    return ['psu'];
  }
  if (code === 'front-panel-unwired') return ['case', 'motherboard'];
  if (code === 'no-paste' || code === 'stale-paste' || code === 'thermal-throttle') {
    return ['cpu', 'cooler'];
  }
  if (code.startsWith('display-cable-')) return ['gpu', 'motherboard'];
  if (code.startsWith('missing-')) {
    const cat = code.slice('missing-'.length) as PartCategory;
    if (CATEGORIES.some((c) => c.id === cat)) {
      return [cat];
    }
  }
  return [];
}

export function getHighlightedErrorCategories(
  parts: Partial<Record<PartCategory, HardwarePart>>,
  lastPost: PostDiagnosticReport | null
): PartCategory[] {
  const highlighted = new Set<PartCategory>();
  const compatErrors = checkCompatibility(parts).filter((issue) => issue.level === 'error');
  for (const issue of compatErrors) {
    for (const cat of mapErrorCodeToCategories(issue.code)) {
      highlighted.add(cat);
    }
  }
  if (lastPost && lastPost.errors.length > 0) {
    for (const err of lastPost.errors) {
      for (const cat of mapErrorCodeToCategories(err.code)) {
        highlighted.add(cat);
      }
    }
  }
  return Array.from(highlighted);
}

export function createProStudioState(initialBuild?: Partial<Record<PartCategory, string>>): ProStudioState {
  const parts: Partial<Record<PartCategory, HardwarePart>> = {};
  if (initialBuild) {
    for (const [cat, id] of Object.entries(initialBuild) as Array<[PartCategory, string | undefined]>) {
      if (!id) continue;
      const found = partById(id);
      if (found && found.category === cat) {
        parts[cat] = found;
      }
    }
  }

  return {
    parts,
    paste: null,
    coolerDeg: 0,
    psuDeg: 0,
    wiring: {
      psuCordPlugged: false,
      psuSwitchOn: false,
      displayCableTarget: 'none',
      frontPanelPowerWired: true,
    },
    lastPost: null,
    feedback: {
      kind: 'info',
      text: initialBuild ? '已载入初始配置，可检查兼容性、涂硅脂或翻转机箱背面接线。' : '先选择机箱与核心硬件，也可以一键载入演示配置。',
    },
  };
}

function reduceProStudio(state: ProStudioState, action: ProStudioAction): Feedback {
  switch (action.type) {
    case 'select-part': {
      const part = partById(action.partId);
      if (!part) return { kind: 'error', text: '零件库里没有找到这件硬件' };

      const prevCpu = state.parts.cpu;
      state.parts[part.category] = part;
      state.lastPost = null;

      if (part.category === 'cpu' && prevCpu && prevCpu.id !== part.id) {
        state.paste = null;
      }
      if (part.category === 'cooler' && state.paste && !state.paste.stale) {
        state.paste = { ...state.paste, pressed: true };
      }

      const compatErrors = checkCompatibility(state.parts).filter((i) => i.level === 'error');
      if (compatErrors.length > 0) {
        return {
          kind: 'error',
          text: `已装上 ${part.name}，但发现兼容冲突：${compatErrors[0].text}`,
        };
      }
      return { kind: 'ok', text: `已安装 ${part.name}。` };
    }

    case 'remove-part': {
      const existing = state.parts[action.category];
      if (!existing) return { kind: 'info', text: '这个槽位本来就是空的。' };
      delete state.parts[action.category];
      state.lastPost = null;

      if (action.category === 'cpu') {
        state.paste = null;
        return { kind: 'info', text: `已拆下 ${existing.name}，顶盖上的硅脂也一并清理。` };
      }
      if (action.category === 'cooler' && state.paste && state.paste.pressed) {
        state.paste = { ...state.paste, pressed: false, stale: true };
        return { kind: 'info', text: `已拆下 ${existing.name}：旧硅脂已压散失效，重装前记得重涂！` };
      }
      return { kind: 'info', text: `已拆下 ${existing.name}。` };
    }

    case 'load-preset': {
      state.lastPost = null;
      state.coolerDeg = 0;
      state.psuDeg = 0;
      state.wiring = {
        psuCordPlugged: false,
        psuSwitchOn: false,
        displayCableTarget: 'none',
        frontPanelPowerWired: true,
      };
      if (action.preset === 'empty') {
        state.parts = {};
        state.paste = null;
        return { kind: 'info', text: '已清空装机工作台。' };
      }
      const ids = action.preset === 'compact-itx' ? COMPACT_ITX_BUILD_IDS : DEMO_BUILD_IDS;
      state.parts = demoBuildParts(ids);
      state.paste = {
        patternId: 'dot',
        amountMl: IDEAL_PASTE_ML,
        offsetCm: 0,
        pressed: true,
        stale: false,
      };
      const label = action.preset === 'compact-itx' ? '紧凑 ITX 小钢炮预设' : 'ATX 海景房演示预设';
      return { kind: 'ok', text: `已载入${label}（含标准中点硅脂），可以翻转机箱接背面电源与显示线试开机！` };
    }

    case 'set-paste': {
      const evaluated = evaluatePaste({
        patternId: action.patternId,
        amountMl: action.amountMl,
        offsetCm: action.offsetCm ?? 0,
        pressed: Boolean(state.parts.cooler),
        stale: false,
      });
      state.paste = {
        patternId: evaluated.patternId,
        amountMl: evaluated.amountMl,
        offsetCm: evaluated.offsetCm,
        pressed: evaluated.pressed,
        stale: false,
      };
      state.lastPost = null;
      if (evaluated.notes.some((n) => n.level === 'warn')) {
        return {
          kind: 'info',
          text: `已涂抹${evaluated.patternLabel}（${evaluated.amountMl}ml）：${evaluated.notes[0].text}`,
        };
      }
      return {
        kind: 'ok',
        text: `已涂抹${evaluated.patternLabel}（${evaluated.amountMl}ml，覆盖率 ${Math.round(evaluated.coverage * 100)}%）。`,
      };
    }

    case 'clear-paste': {
      state.paste = null;
      state.lastPost = null;
      return { kind: 'info', text: '已用酒精棉片擦净 CPU 顶盖上的硅脂。' };
    }

    case 'set-cooler-orientation': {
      if (
        typeof action.degrees !== 'number' ||
        !Object.prototype.hasOwnProperty.call(COOLER_ORIENTATIONS, action.degrees)
      ) {
        return { kind: 'error', text: '无效的散热器朝向角度（仅支持 0° / 90° / 180° / 270°）。' };
      }
      state.coolerDeg = action.degrees;
      state.lastPost = null;
      const info = COOLER_ORIENTATIONS[action.degrees];
      if (info.penaltyC > 0) {
        return { kind: 'info', text: `散热器朝向改为 ${action.degrees}°（${info.label}）：${info.note}` };
      }
      return { kind: 'ok', text: `散热器朝向设为 ${action.degrees}°（${info.label}），风道顺畅！` };
    }

    case 'set-psu-orientation': {
      if (
        typeof action.degrees !== 'number' ||
        !Object.prototype.hasOwnProperty.call(PSU_ORIENTATIONS, action.degrees)
      ) {
        return { kind: 'error', text: '无效的电源朝向角度（仅支持 0° / 180°）。' };
      }
      state.psuDeg = action.degrees;
      state.lastPost = null;
      const info = PSU_ORIENTATIONS[action.degrees];
      if (info.penaltyC > 0) {
        return { kind: 'info', text: `电源朝向改为 ${action.degrees}°（${info.label}）：${info.note}` };
      }
      return { kind: 'ok', text: `电源朝向设为 ${action.degrees}°（${info.label}），进风正常。` };
    }

    case 'toggle-psu-cord': {
      state.wiring.psuCordPlugged = !state.wiring.psuCordPlugged;
      state.lastPost = null;
      return state.wiring.psuCordPlugged
        ? { kind: 'ok', text: '电源背面 AC 电源线已插好。' }
        : { kind: 'info', text: '电源背面 AC 电源线已拔出。' };
    }

    case 'toggle-psu-switch': {
      state.wiring.psuSwitchOn = !state.wiring.psuSwitchOn;
      state.lastPost = null;
      return state.wiring.psuSwitchOn
        ? { kind: 'ok', text: '电源背面开关已拨到 I（通电）。' }
        : { kind: 'info', text: '电源背面开关已拨到 O（断电）。' };
    }

    case 'set-display-cable': {
      state.wiring.displayCableTarget = action.target;
      state.lastPost = null;
      if (action.target === 'none') {
        return { kind: 'info', text: '显示器信号线已拔下。' };
      }
      if (action.target === 'motherboard' && state.parts.gpu) {
        return {
          kind: 'error',
          text: '提示：你把显示器线插到了主板核显口，装了独显时开机可能会黑屏！',
        };
      }
      return {
        kind: 'ok',
        text: action.target === 'gpu' ? '显示器信号线已接入独立显卡输出口。' : '显示器信号线已接入主板 I/O 输出口。',
      };
    }

    case 'toggle-front-panel-power': {
      state.wiring.frontPanelPowerWired = !state.wiring.frontPanelPowerWired;
      state.lastPost = null;
      return state.wiring.frontPanelPowerWired
        ? { kind: 'ok', text: '机箱前面板开机跳线（POWER SW）已接好。' }
        : { kind: 'info', text: '机箱前面板开机跳线（POWER SW）已拔开，按开机键将无反应。' };
    }

    case 'run-post': {
      const report = runPostDiagnostics({
        parts: state.parts,
        paste: state.paste,
        coolerDeg: state.coolerDeg,
        psuDeg: state.psuDeg,
        wiring: state.wiring,
      });
      state.lastPost = report;
      return {
        kind: report.booted ? 'ok' : 'error',
        text: `${report.title}：${report.summary}`,
      };
    }

    case 'reset-studio': {
      const fresh = createProStudioState();
      state.parts = fresh.parts;
      state.paste = fresh.paste;
      state.coolerDeg = fresh.coolerDeg;
      state.psuDeg = fresh.psuDeg;
      state.wiring = fresh.wiring;
      state.lastPost = fresh.lastPost;
      return { kind: 'info', text: '装机实验室已重置为初始空状态。' };
    }

    default:
      return { kind: 'error', text: '未知的工作台动作' };
  }
}

export function applyProStudioAction(
  state: ProStudioState,
  action: ProStudioAction
): { state: ProStudioState; feedback: Feedback } {
  const next = cloneStudioState(state);
  const feedback = reduceProStudio(next, action);
  next.feedback = feedback;
  return { state: next, feedback };
}
