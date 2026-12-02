/**
 * 状态 → 画面：把课程进度翻译成「3D 里该显示什么」的纯数据。
 *
 * 这样三渲二场景可以独立实现/替换，而映射关系能在 node 里单测（不需要 WebGL）。
 */
import { completion, rankOf, PROGRESS, LESSONS } from './course.js';

export function visualState(state) {
  const links = state.connect.linksByScene[state.connect.scene] ?? [];
  const rank = rankOf(state.guild?.xp ?? 0);
  return {
    lesson: state.lesson,
    done: completion(state),
    guild: {
      xp: state.guild?.xp ?? 0,
      rank: {
        id: rank.id,
        name: rank.name,
        index: rank.index,
        progress: rank.progress,
        toNext: rank.toNext,
        next: rank.next ? { name: rank.next.name, minXp: rank.next.minXp } : null
      },
      awarded: { ...(state.guild?.awarded ?? {}) }
    },
    quests: LESSONS.map((lesson) => ({
      id: lesson.id,
      code: PROGRESS.quests[lesson.id].code,
      title: PROGRESS.quests[lesson.id].title,
      brief: PROGRESS.quests[lesson.id].brief,
      xp: PROGRESS.quests[lesson.id].xp,
      done: Boolean(state.guild?.awarded?.[lesson.id]),
      cleared: Boolean(completion(state)[lesson.id])
    })),
    intro: {
      picked: state.intro.picked,
      pickedCard: state.intro.pickedCard,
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
