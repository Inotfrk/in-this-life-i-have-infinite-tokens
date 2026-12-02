extends Control
## 硬件课主控（对应 app.js）：把 course.apply() 的状态机、3D 教室与 UI 缝在一起。
##
## 结构：全屏 SubViewport（三渲二教室，HcWorld）+ 叠在上层的 Control UI（HcUI）。
## 所有交互——无论是点 UI 按钮还是点 3D 里的物件——都归到同一条 dispatch(action)。
## 状态每次动作后写进 Store（user://state/hardware_course.json），进场景读回。

const HcCourse := preload("res://scripts/hardware_course/hc_course.gd")
const HcUI := preload("res://scripts/hardware_course/hc_ui.gd")
const HcWorld := preload("res://scripts/hardware_course/hc_world.gd")

const SAVE_KEY := "hardware_course"

var state: Dictionary
var world: HcWorld
var ui: HcUI
var view_container: SubViewportContainer
var sub_viewport: SubViewport

var _cursor_pointing := false
var _last_done_all := false

func _ready() -> void:
	UIKit.apply_theme(self)
	mouse_filter = Control.MOUSE_FILTER_PASS
	state = HcCourse.restore(Store.load_json(SAVE_KEY, null))
	_build_3d()

	ui = HcUI.new()
	ui.dispatch = Callable(self, "_dispatch")
	ui.get_state = Callable(self, "_get_state")
	ui.build(self)
	ui.drawer_callback = Callable(world, "set_drawer_open")
	ui.camera_callback = Callable(world, "reset_camera")
	ui.set_drawer_open(false)
	_apply_debug_env()
	_render(true)
	_last_done_all = bool(HcCourse.completion(state)["all"])
	print("hardware_course: 环节=%s XP=%d" % [String(state["lesson"]), int(state["guild"]["xp"])])
	if OS.get_environment("HC_SELFTEST") == "1":
		call_deferred("_run_scene_selftest")

func _build_3d() -> void:
	view_container = SubViewportContainer.new()
	view_container.name = "View3D"
	view_container.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	view_container.stretch = true
	view_container.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(view_container)

	sub_viewport = SubViewport.new()
	sub_viewport.name = "Viewport3D"
	sub_viewport.own_world_3d = true
	sub_viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	sub_viewport.msaa_3d = Viewport.MSAA_2X
	view_container.add_child(sub_viewport)

	world = HcWorld.new()
	world.name = "World"
	sub_viewport.add_child(world)

# ---------------------------------------------------------------- 截图 / 验收用的演示钩子

## 只读环境变量，方便离屏截图与验收：
##   HC_LESSON=care      直接切到某个环节
##   HC_PREVIEW=intro    按网页版 ?preview= 的脚本把某个环节推进到展示状态
##   HC_DRAWER=1         展开右下操作面板
func _apply_debug_env() -> void:
	var wanted := OS.get_environment("HC_LESSON")
	if wanted != "" and HcCourse.has_lesson(wanted):
		state = HcCourse.apply(state, {"type": "lesson", "id": wanted})["state"]
	var preview := OS.get_environment("HC_PREVIEW")
	if preview != "" and HcCourse.has_lesson(preview):
		state = HcCourse.apply(state, {"type": "lesson", "id": preview})["state"]
		for action in _preview_scripts(preview):
			state = HcCourse.apply(state, action)["state"]
	var play := OS.get_environment("HC_PLAY")
	if play != "" and HcCourse.has_lesson(play):
		state = HcCourse.apply(state, {"type": "lesson", "id": play})["state"]
		state = HcCourse.apply(state, {"type": "reset", "lesson": play})["state"]
		var reward: Variant = null
		for action in _complete_scripts(play):
			var result: Dictionary = HcCourse.apply(state, action)
			state = result["state"]
			if result["reward"] != null:
				reward = result["reward"]
		if reward != null:
			ui.show_reward(reward)
	if OS.get_environment("HC_DRAWER") == "1":
		ui.set_drawer_open(true)

## 一把通关某个环节的动作序列（截图 / 验收用，和自检走同一套 action）
func _complete_scripts(lesson: String) -> Array:
	match lesson:
		"intro":
			var steps: Array = []
			for pair in [["monitor", "monitor"], ["host", "host"], ["keyboard", "keyboard"], ["mouse", "mouse"]]:
				steps.append({"type": "intro-pick", "id": String(pair[0])})
				steps.append({"type": "intro-place", "slot": String(pair[1])})
				steps.append({"type": "intro-pick-label", "device": String(pair[0])})
				steps.append({"type": "intro-label", "label": String(pair[0])})
			for pair in [["cpu", "compute"], ["ram", "memory"], ["gpu", "graphics"], ["storage", "longterm"]]:
				steps.append({"type": "intro-pick-card", "id": String(pair[0])})
				steps.append({"type": "intro-drop-card", "bin": String(pair[1])})
			return steps
		"connect":
			return [
				{"type": "connect-cable", "cable": "hdmi"},
				{"type": "connect-port", "device": "pc", "port": "hdmi"},
				{"type": "connect-port", "device": "monitor", "port": "hdmi"},
				{"type": "connect-scene", "scene": "console"},
				{"type": "connect-cable", "cable": "hdmi"},
				{"type": "connect-port", "device": "console", "port": "hdmi"},
				{"type": "connect-port", "device": "monitor", "port": "hdmi"},
				{"type": "connect-scene", "scene": "pc"},
			]
		"care":
			return [
				{"type": "care-power"}, {"type": "care-unplug"},
				{"type": "care-tool", "tool": "microfiber"},
				{"type": "care-strength", "strength": "light"},
				{"type": "care-wipe", "zone": "top"}, {"type": "care-wipe", "zone": "mid"},
				{"type": "care-wipe", "zone": "bottom"}, {"type": "care-stow"},
			]
		"build":
			return [
				{"type": "build-select", "part": "cpu"}, {"type": "build-place", "slot": "cpu"},
				{"type": "build-select", "part": "ram"}, {"type": "build-place", "slot": "ram"},
				{"type": "build-select", "part": "gpu"}, {"type": "build-place", "slot": "gpu"},
			]
	return []

## 与 app.js 的 PREVIEW_SCRIPTS 一致：把某个环节驱动到一个方便截图的状态。
func _preview_scripts(lesson: String) -> Array:
	match lesson:
		"intro":
			return [
				{"type": "intro-pick", "id": "monitor"}, {"type": "intro-place", "slot": "monitor"},
				{"type": "intro-pick", "id": "host"}, {"type": "intro-place", "slot": "host"},
				{"type": "intro-pick", "id": "keyboard"}, {"type": "intro-place", "slot": "keyboard"},
				{"type": "intro-pick", "id": "mouse"}, {"type": "intro-place", "slot": "mouse"},
				{"type": "intro-pick-label", "device": "monitor"}, {"type": "intro-label", "label": "monitor"},
				{"type": "intro-pick-label", "device": "host"}, {"type": "intro-label", "label": "host"},
				{"type": "intro-pick-card", "id": "cpu"}, {"type": "intro-drop-card", "bin": "compute"},
				{"type": "intro-pick-card", "id": "ram"}, {"type": "intro-drop-card", "bin": "memory"},
			]
		"connect":
			return [
				{"type": "connect-cable", "cable": "hdmi"},
				{"type": "connect-port", "device": "pc", "port": "hdmi"},
				{"type": "connect-port", "device": "monitor", "port": "hdmi"},
			]
		"care":
			return [
				{"type": "care-power"}, {"type": "care-unplug"}, {"type": "care-tool", "tool": "microfiber"},
				{"type": "care-strength", "strength": "light"},
				{"type": "care-wipe", "zone": "top"}, {"type": "care-wipe", "zone": "mid"},
			]
		"build":
			return [
				{"type": "build-select", "part": "cpu"}, {"type": "build-place", "slot": "cpu"},
				{"type": "build-select", "part": "ram"}, {"type": "build-place", "slot": "ram"},
			]
	return []

# ---------------------------------------------------------------- 渲染 / 派发

func _render(instant: bool) -> void:
	if ui != null:
		ui.render(state)
	if world != null:
		world.update_visual(HcCourse.visual_state(state), instant)

func _get_state() -> Dictionary:
	return state

func _dispatch(action: Dictionary) -> void:
	var resolved := _resolve_action(action)
	var result: Dictionary = HcCourse.apply(state, resolved)
	state = result["state"]
	Store.save_json(SAVE_KEY, state)
	_render(false)

	var reward: Variant = result["reward"]
	if reward != null:
		ui.show_reward(reward)
		var done: Dictionary = HcCourse.completion(state)
		if bool(done["all"]) and not _last_done_all:
			_last_done_all = true
			ui.show_toast("四个环节全部完成 · 这台模拟电脑可以收工了", UIKit.OK)
	else:
		var feedback: Dictionary = result["feedback"]
		if String(feedback["kind"]) == "error":
			ui.show_toast(String(feedback["text"]), UIKit.DANGER)

## 3D 里「点已装部件 = 取下」「点已摆好的设备 = 贴标签」这类依赖当前状态的点击，
## 在这里翻译成状态机认识的具体动作（UI 按钮则直接给出具体动作）。
func _resolve_action(action: Dictionary) -> Dictionary:
	var type := String(action.get("type", ""))
	if type == "build-part":
		var part := String(action.get("part", ""))
		if bool(state["build"]["installed"].get(part, false)):
			return {"type": "build-remove", "part": part}
		return {"type": "build-select", "part": part}
	if type == "intro-device":
		var device := String(action.get("device", ""))
		if (state["intro"]["desk"] as Dictionary).values().has(device):
			return {"type": "intro-pick-label", "device": device}
		return {"type": "intro-pick", "id": device}
	if type == "intro-slot":
		var slot := String(action.get("slot", ""))
		var occupied := String(state["intro"]["desk"].get(slot, ""))
		if occupied.is_empty():
			return {"type": "intro-place", "slot": slot}
		return {"type": "intro-pick-label", "device": occupied}
	return action

# ---------------------------------------------------------------- 3D 交互（点 / 悬停 / 转视角）

func _unhandled_input(event: InputEvent) -> void:
	if world == null:
		return
	if event is InputEventMouseMotion and not (event as InputEventMouseMotion).button_mask & MOUSE_BUTTON_MASK_LEFT:
		var hit := world.hover((event as InputEventMouseMotion).position)
		_set_cursor(not hit.is_empty())
		if ui != null:
			ui.set_hover_text(("点它：" + String(hit["label"])) if not hit.is_empty() else "")
	var handled: Dictionary = world.handle_input(event)
	if bool(handled.get("used", false)):
		_dispatch(handled["action"])
		get_viewport().set_input_as_handled()

func _set_cursor(pointing: bool) -> void:
	if _cursor_pointing == pointing:
		return
	_cursor_pointing = pointing
	Input.set_default_cursor_shape(Input.CURSOR_POINTING_HAND if pointing else Input.CURSOR_ARROW)
# ---------------------------------------------------------------- 无头端到端自检（HC_SELFTEST=1）

## 在真实场景里跑一遍「UI 按钮 → dispatch → 状态机 → 3D/UI 重绘」的链路，
## 顺便验证存档往返与奖励弹窗。headless 下也能跑（不依赖渲染结果）。
func _run_scene_selftest() -> void:
	var results: Array = []
	var checks := func(name: String, ok: bool) -> void:
		results.append({"name": name, "ok": ok})
		print("[scene-selftest] %s %s" % ["ok  " if ok else "FAIL", name])

	_dispatch({"type": "reset", "lesson": "all"})
	checks.call("初始进度 0/12", int(HcCourse.progress_of(state)["counts"]["intro"][0]) == 0)
	checks.call("初始段位见习学员", String(HcCourse.rank_of(int(state["guild"]["xp"]))["name"]) == "见习学员")

	# 环节 Ⅰ：走一遍真实按钮链路
	var steps := [
		{"type": "intro-pick", "id": "monitor"}, {"type": "intro-place", "slot": "monitor"},
		{"type": "intro-pick-label", "device": "monitor"}, {"type": "intro-label", "label": "monitor"},
		{"type": "intro-pick", "id": "host"}, {"type": "intro-place", "slot": "host"},
		{"type": "intro-pick-label", "device": "host"}, {"type": "intro-label", "label": "host"},
		{"type": "intro-pick", "id": "keyboard"}, {"type": "intro-place", "slot": "keyboard"},
		{"type": "intro-pick-label", "device": "keyboard"}, {"type": "intro-label", "label": "keyboard"},
		{"type": "intro-pick", "id": "mouse"}, {"type": "intro-place", "slot": "mouse"},
		{"type": "intro-pick-label", "device": "mouse"}, {"type": "intro-label", "label": "mouse"},
		{"type": "intro-pick-card", "id": "cpu"}, {"type": "intro-drop-card", "bin": "compute"},
		{"type": "intro-pick-card", "id": "ram"}, {"type": "intro-drop-card", "bin": "memory"},
		{"type": "intro-pick-card", "id": "gpu"}, {"type": "intro-drop-card", "bin": "graphics"},
		{"type": "intro-pick-card", "id": "storage"}, {"type": "intro-drop-card", "bin": "longterm"},
	]
	for action in steps:
		_dispatch(action)
	checks.call("环节 Ⅰ 进度拉到 12/12", int(HcCourse.progress_of(state)["counts"]["intro"][0]) == 12)
	checks.call("环节 Ⅰ 结算 +100 XP", int(state["guild"]["xp"]) == 100)
	checks.call("奖励弹窗弹出", ui.reward_overlay.visible)
	ui.reward_overlay.visible = false

	# 环节 Ⅱ / Ⅲ / Ⅳ 快速打通
	for action in [
		{"type": "connect-cable", "cable": "hdmi"},
		{"type": "connect-port", "device": "pc", "port": "hdmi"},
		{"type": "connect-port", "device": "monitor", "port": "hdmi"},
		{"type": "connect-scene", "scene": "console"},
		{"type": "connect-cable", "cable": "hdmi"},
		{"type": "connect-port", "device": "console", "port": "hdmi"},
		{"type": "connect-port", "device": "monitor", "port": "hdmi"},
		{"type": "care-power"}, {"type": "care-unplug"},
		{"type": "care-tool", "tool": "microfiber"}, {"type": "care-strength", "strength": "light"},
		{"type": "care-wipe", "zone": "top"}, {"type": "care-wipe", "zone": "mid"},
		{"type": "care-wipe", "zone": "bottom"}, {"type": "care-stow"},
		{"type": "build-select", "part": "cpu"}, {"type": "build-place", "slot": "cpu"},
		{"type": "build-select", "part": "ram"}, {"type": "build-place", "slot": "ram"},
		{"type": "build-select", "part": "gpu"}, {"type": "build-place", "slot": "gpu"},
	]:
		_dispatch(action)
	var done: Dictionary = HcCourse.completion(state)
	checks.call("四个环节全部完成", bool(done["all"]))
	checks.call("满 XP 400 升硬件大师", int(state["guild"]["xp"]) == 400
		and String(HcCourse.rank_of(int(state["guild"]["xp"]))["name"]) == "硬件大师")

	# 每个环节都切一遍：3D 舞台 + 面板重建不炸
	for lesson in HcCourse.LESSONS:
		var lid := String(lesson["id"])
		var quest_title := String(HcCourse.QUESTS[lid]["title"])
		_dispatch({"type": "lesson", "id": lid})
		var lesson_ok: bool = world.active_lesson == lid 			and ui.drawer_header_title.text.contains(quest_title) 			and world.is_stage_visible(lid)
		checks.call("切换到「%s」舞台" % quest_title, lesson_ok)

	# 面板开合 + 镜头构图
	ui.set_drawer_open(true)
	checks.call("操作面板可展开", ui.is_drawer_open() and ui.drawer.visible)
	ui.set_drawer_open(false)
	checks.call("操作面板可收起", not ui.is_drawer_open() and not ui.drawer.visible)


	# 存档往返
	Store.save_json("hardware_course", state)
	var back: Dictionary = HcCourse.restore(Store.load_json("hardware_course", null))
	checks.call("存档读回 XP 一致", int(back["guild"]["xp"]) == int(state["guild"]["xp"]))
	checks.call("存档读回四环节都完成", bool(HcCourse.completion(back)["all"]))
	Store.erase("hardware_course")

	# 3D 热区拾取：把 CPU 部件投影到屏幕，点它应该等于 build-select（最后做，会改状态）
	_dispatch({"type": "lesson", "id": "build"})
	_dispatch({"type": "build-reset"})
	world.snap_camera()
	var cpu_screen := world.screen_of(world.global_of_part("cpu") + Vector3(0, 2.0, 0))
	var hit: Dictionary = world.pick(cpu_screen)
	checks.call("3D 射线拾取有命中", not hit.is_empty())
	checks.call("3D 命中标签是 CPU", not hit.is_empty() and String(hit["label"]) == "CPU")
	if not hit.is_empty():
		_dispatch(_resolve_action(hit["action"]))
		checks.call("点 3D 部件 = 拿起（同一套 action）", String(state["build"]["selected"]) == "cpu")

	# 3D 动态动作解析：点零件盘设备 = 拿起；点空位 = 放下；点已摆好的设备/已占的位 = 贴标签
	_dispatch({"type": "lesson", "id": "intro"})
	_dispatch({"type": "reset", "lesson": "intro"})
	checks.call("点零件盘设备 → 拿起",
		String(_resolve_action({"type": "intro-device", "device": "monitor"})["type"]) == "intro-pick")
	_dispatch({"type": "intro-pick", "id": "monitor"})
	_dispatch(_resolve_action({"type": "intro-slot", "slot": "monitor"}))
	checks.call("点空位 → 放下设备", String(state["intro"]["desk"].get("monitor", "")) == "monitor")
	checks.call("点已摆好的设备 → 贴标签",
		String(_resolve_action({"type": "intro-device", "device": "monitor"})["type"]) == "intro-pick-label")
	checks.call("点已占的位 → 贴标签",
		String(_resolve_action({"type": "intro-slot", "slot": "monitor"})["type"]) == "intro-pick-label")

	var failed: Array = []
	for item in results:
		if not bool(item["ok"]):
			failed.append(String(item["name"]))
	print("")
	if failed.is_empty():
		print("HARDWARE_COURSE_SCENE_PASS (%d/%d)" % [results.size(), results.size()])
		get_tree().quit(0)
	else:
		print("HARDWARE_COURSE_SCENE_FAIL (%d/%d)" % [results.size() - failed.size(), results.size()])
		for name in failed:
			print("  FAIL · " + name)
		get_tree().quit(1)