export type CaseFace = 'front' | 'rear';

export type CaseHotspotId =
  | 'case-body'
  | 'rear-mb-io'
  | 'rear-gpu-port'
  | 'rear-psu-inlet'
  | 'rear-psu-switch'
  | 'rear-front-panel'
  | 'course-pc-hdmi'
  | 'course-pc-dp'
  | 'course-console-hdmi'
  | 'course-console-dp'
  | 'course-console-power';

export interface CaseHotspot {
  id: CaseHotspotId;
  label: string;
  face: CaseFace;
  actionType: string;
}

export interface CaseFlipState {
  face: CaseFace;
  targetFace: CaseFace;
  angleRad: number;
  targetAngleRad: number;
  isAnimating: boolean;
  flipCount: number;
}

const SNAP_EPSILON = 0.002;
const MAX_STEP_MS = 100;
const EASE_RATE_PER_MS = 0.012;

function targetAngleForFace(face: CaseFace): number {
  return face === 'rear' ? Math.PI : 0;
}

function clampAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 0;
  return Math.min(Math.PI, Math.max(0, angle));
}

export function createCaseFlipState(face: CaseFace = 'front'): CaseFlipState {
  const safeFace: CaseFace = face === 'rear' ? 'rear' : 'front';
  const angle = targetAngleForFace(safeFace);
  return {
    face: safeFace,
    targetFace: safeFace,
    angleRad: angle,
    targetAngleRad: angle,
    isAnimating: false,
    flipCount: 0,
  };
}

export function setCaseFace(state: CaseFlipState, face: CaseFace): CaseFlipState {
  const nextTargetFace: CaseFace = face === 'rear' ? 'rear' : 'front';
  const nextTargetAngle = targetAngleForFace(nextTargetFace);
  const currentAngle = clampAngle(state.angleRad);
  const needsAnimation = Math.abs(nextTargetAngle - currentAngle) > SNAP_EPSILON;
  const changedTarget = nextTargetFace !== state.targetFace;

  return {
    face: needsAnimation ? state.face : nextTargetFace,
    targetFace: nextTargetFace,
    angleRad: needsAnimation ? currentAngle : nextTargetAngle,
    targetAngleRad: nextTargetAngle,
    isAnimating: needsAnimation,
    flipCount: changedTarget ? state.flipCount + 1 : state.flipCount,
  };
}

export function toggleCaseFlip(state: CaseFlipState): CaseFlipState {
  const nextFace: CaseFace = state.targetFace === 'front' ? 'rear' : 'front';
  return setCaseFace(state, nextFace);
}

export function stepCaseFlip(state: CaseFlipState, deltaMs: number): CaseFlipState {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
    return state;
  }

  const target = targetAngleForFace(state.targetFace);
  const current = clampAngle(state.angleRad);

  if (Math.abs(target - current) <= SNAP_EPSILON) {
    if (!state.isAnimating && state.angleRad === target && state.face === state.targetFace) {
      return state;
    }
    return {
      ...state,
      face: state.targetFace,
      angleRad: target,
      targetAngleRad: target,
      isAnimating: false,
    };
  }

  const clampedDelta = Math.min(MAX_STEP_MS, Math.max(0, deltaMs));
  const alpha = 1 - Math.exp(-EASE_RATE_PER_MS * clampedDelta);
  const next = clampAngle(current + (target - current) * alpha);

  if (Math.abs(target - next) <= SNAP_EPSILON) {
    return {
      ...state,
      face: state.targetFace,
      angleRad: target,
      targetAngleRad: target,
      isAnimating: false,
    };
  }

  return {
    ...state,
    angleRad: next,
    targetAngleRad: target,
    isAnimating: true,
  };
}

const FRONT_HOTSPOTS: readonly CaseHotspot[] = [
  {
    id: 'case-body',
    label: '点击机箱翻转到背面插线面',
    face: 'front',
    actionType: 'toggle-flip',
  },
];

const REAR_HOTSPOTS: readonly CaseHotspot[] = [
  {
    id: 'case-body',
    label: '点击翻转回正面玻璃仓',
    face: 'rear',
    actionType: 'toggle-flip',
  },
  {
    id: 'rear-mb-io',
    label: '主板后置 I/O 区（USB / 网口 / 核显 HDMI）',
    face: 'rear',
    actionType: 'set-display-motherboard',
  },
  {
    id: 'rear-gpu-port',
    label: '独立显卡输出口（DP / HDMI）',
    face: 'rear',
    actionType: 'set-display-gpu',
  },
  {
    id: 'rear-psu-inlet',
    label: '电源 AC 三相插座',
    face: 'rear',
    actionType: 'toggle-psu-cord',
  },
  {
    id: 'rear-psu-switch',
    label: '电源背面总开关 (I / O)',
    face: 'rear',
    actionType: 'toggle-psu-switch',
  },
  {
    id: 'rear-front-panel',
    label: '机箱开机跳线 / 前面板开关排针',
    face: 'rear',
    actionType: 'toggle-front-panel-power',
  },
];

const COURSE_PC_REAR_HOTSPOTS: readonly CaseHotspot[] = [
  {
    id: 'case-body',
    label: '点击电脑主机翻回正面',
    face: 'rear',
    actionType: 'toggle-flip',
  },
  {
    id: 'course-pc-hdmi',
    label: '电脑背面 HDMI 接口（插/拔信号线）',
    face: 'rear',
    actionType: 'course-port-pc-hdmi',
  },
  {
    id: 'course-pc-dp',
    label: '电脑背面 DP 接口（插/拔信号线）',
    face: 'rear',
    actionType: 'course-port-pc-dp',
  },
];

const COURSE_CONSOLE_REAR_HOTSPOTS: readonly CaseHotspot[] = [
  {
    id: 'case-body',
    label: '点击游戏主机翻回正面',
    face: 'rear',
    actionType: 'toggle-flip',
  },
  {
    id: 'course-console-hdmi',
    label: '游戏主机背面 HDMI 接口（插/拔 HDMI 线）',
    face: 'rear',
    actionType: 'course-port-console-hdmi',
  },
  {
    id: 'course-console-dp',
    label: '游戏主机背面预留槽（DP 线不匹配）',
    face: 'rear',
    actionType: 'course-port-console-dp',
  },
  {
    id: 'course-console-power',
    label: '游戏主机背面 AC 电源口（接通/断开）',
    face: 'rear',
    actionType: 'course-console-power',
  },
];

export function visibleCaseHotspots(
  face: CaseFace,
  mode: 'pro' | 'course' = 'pro',
  connectScene: 'pc' | 'console' = 'pc'
): CaseHotspot[] {
  if (face !== 'rear') {
    return FRONT_HOTSPOTS.map((item) => ({ ...item }));
  }
  if (mode === 'course') {
    const list = connectScene === 'console' ? COURSE_CONSOLE_REAR_HOTSPOTS : COURSE_PC_REAR_HOTSPOTS;
    return list.map((item) => ({ ...item }));
  }
  return REAR_HOTSPOTS.map((item) => ({ ...item }));
}
