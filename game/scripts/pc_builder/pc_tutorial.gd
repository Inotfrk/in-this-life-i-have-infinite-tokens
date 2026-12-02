class_name PcTutorial
extends RefCounted
## 硅脂教程（对应 .migrate-src/pc/tutorial.js）：分步引导 + 每步的完成条件。
##
## 步骤数据是纯的（title / body / tip / target / check），所以能无头直接测；
## 高亮和卡片渲染在 pc_builder.gd 里做，检查点读的是真实装配状态。

## 教程条目：id / title / body / tip / target（高亮的控件名）
const PASTE_TUTORIAL := [
	{
		"id": "cpu",
		"title": "① 先把 CPU 放进插座",
		"body": "AM5 的三角对准插座的三角，两侧缺口对凸台，再压下扣具。方向错了压不下去——别硬来，针弯了就废了。",
		"tip": "没有 CPU 就没有顶盖可涂，硅脂只涂在 CPU 顶盖上。",
		"target": "parts",
	},
	{
		"id": "pattern",
		"title": "② 选一种涂法",
		"body": "中点法最稳：正中挤一颗黄豆大小，靠扣具压力自己摊开。一条线、十字也行；刮平覆盖最快，但容易裹气泡。",
		"tip": "新手别纠结形状，「盖得均匀」比「涂得好看」重要得多。",
		"target": "pastePatterns",
	},
	{
		"id": "amount",
		"title": "③ 调用量",
		"body": "0.08 ~ 0.15ml 就够（面板上的单位是 μl，100μl = 0.1ml）。多了会往顶盖外面溢、弄脏主板；少了压开后四角是空的。",
		"tip": "真实用量参考：一支 1g 的硅脂大概能用 3~4 次。",
		"target": "pasteAmountRow",
	},
	{
		"id": "apply",
		"title": "④ 涂上去",
		"body": "点「涂上」，顶盖上会先出现一小团硅脂——这时候还没摊开，覆盖率是「压开以后」的预估。",
		"tip": "工具只是涂，真正让它铺满的是散热器的扣具压力。",
		"target": "btnPaste",
	},
	{
		"id": "mount",
		"title": "⑤ 压上散热器",
		"body": "把散热器拖到 CPU 上方、对准扣具位置松手。扣具一压，硅脂才会摊开成薄薄一层——这一步做完才算真的涂好。",
		"tip": "散热器的风道要朝机箱尾部（前 → 后），装反了温度会明显变高。",
		"target": "parts",
	},
	{
		"id": "check",
		"title": "⑥ 检查覆盖",
		"body": "看覆盖率：90% 以上、并且没有明显溢出，就是一次合格的涂抹。挤压出来的硅脂别用手抹，用无绒布加酒精擦。",
		"tip": "拆下散热器后硅脂已经被压过一次，重新安装必须擦掉重涂。",
		"target": "pasteStats",
	},
]

## 每一步的完成条件（读真实装配状态 facts）
static func check_done(step_id: String, facts: Dictionary) -> bool:
	match step_id:
		"cpu":
			return bool(facts.get("hasCpu", false))
		"pattern":
			return bool(facts.get("patternChosen", false))
		"amount":
			return bool(facts.get("amountChosen", false)) \
				and float(facts.get("pasteAmount", 0.0)) >= 0.08 \
				and float(facts.get("pasteAmount", 0.0)) <= 0.15
		"apply":
			return bool(facts.get("pasteApplied", false))
		"mount":
			return bool(facts.get("coolerMounted", false)) and bool(facts.get("pastePressed", false))
		"check":
			return bool(facts.get("pastePressed", false)) \
				and float(facts.get("coverage", 0.0)) >= 0.9 \
				and float(facts.get("spill", 0.0)) < 0.3
		_:
			return false

## 每一步的完成情况
static func tutorial_progress(steps: Array = PASTE_TUTORIAL, facts: Dictionary = {}) -> Dictionary:
	var done: Array = []
	var completed := 0
	for step in steps:
		var ok := check_done(String((step as Dictionary)["id"]), facts)
		done.append(ok)
		if ok:
			completed += 1
	return {
		"done": done,
		"completed": completed,
		"total": steps.size(),
		"finished": completed == steps.size(),
	}

## 当前这一步要不要提示「条件还没满足」
static func step_status(step: Dictionary, facts: Dictionary) -> String:
	if step.is_empty():
		return "unknown"
	return "done" if check_done(String(step["id"]), facts) else "pending"

static func is_done(step: Dictionary, facts: Dictionary) -> bool:
	return step_status(step, facts) == "done"

## 从某一步开始找第一个没完成的（关掉教程再打开时接着走）
static func first_unfinished(steps: Array = PASTE_TUTORIAL, facts: Dictionary = {}) -> int:
	for i in steps.size():
		if step_status(steps[i], facts) == "pending":
			return i
	return maxi(0, steps.size() - 1)

## 教程状态机：打开/关闭/翻页（UI 只负责画）
class State:
	extends RefCounted
	var open := false
	var index := 0
	var highlighted := ""
	var auto_shown := false
	var pattern_chosen := false
	var amount_chosen := false

	func open_at(steps: Array, facts: Dictionary, step_index: int = -1) -> void:
		open = true
		index = step_index if step_index >= 0 else PcTutorial.first_unfinished(steps, facts)
		highlighted = ""

	func close() -> void:
		open = false
		highlighted = ""

	func goto(step_index: int, total: int) -> void:
		index = clampi(step_index, 0, maxi(0, total - 1))
		highlighted = ""

	func current(steps: Array) -> Dictionary:
		if steps.is_empty():
			return {}
		return steps[clampi(index, 0, steps.size() - 1)]
