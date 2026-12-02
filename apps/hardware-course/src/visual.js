/**
 * 状态 → 画面：把课程状态翻译成「3D 里该显示什么」的纯数据。
 *
 * 这样三渲二场景可以独立实现/替换，而映射关系能在 node 里单测（不需要 WebGL）。
 */
import { completion } from './course.js';

export function visualState(state) {
  const links = state.connect.linksByScene[state.connect.scene] ?? [];
  return {
    lesson: state.lesson,
    done: completion(state),
    intro: {
      picked: state.intro.picked,
      pickedCard: state.intro.pickedCard,
      // 桌面位置 → 设备
      desk: Object.fromEntries(Object.entries(state.intro.desk)),
      placed: Object.values(state.intro.desk),
      labels: Object.fromEntries(Object.entries(state.intro.labels).map(([device, label]) => [device, label === device])),
      cards: Object.fromEntries(Object.entries(state.intro.cards))
    },
    connect: {
      scene: state.connect.scene,
      cable: state.connect.cable,
      pending: state.connect.pending ? { device: state.connect.pending.device, port: state.connect.pending.port } : null,
      links: links.map((link) => ({
        cable: link.cable,
        from: { device: link.from.device, port: link.from.port },
        to: { device: link.to.device, port: link.to.port }
      }))
    },
    care: {
      powered: state.care.powered,
      plugged: state.care.plugged,
      tool: state.care.tool,
      strength: state.care.strength,
      zones: { ...state.care.zones }
    },
    build: {
      selected: state.build.selected,
      installed: Object.fromEntries(Object.entries(state.build.installed))
    }
  };
}
