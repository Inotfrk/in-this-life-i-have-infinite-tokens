extends Control
## 软 · Software Sandbox (plan §2.2.5).
## Refined device-bezel sandbox hosting VirtualDesktop, a sleek OsGateModal when
## os_skin == "", a clean TaskHeader (6 scenarios + Undo/Reset + SafeHelpBtn),
## and duck-typed `bind_shell(shell)` integration.

signal os_skin_selected(skin: String)
signal scenario_changed(scenario_id: String)
signal scenario_completed(scenario_id: String)
signal progress_changed(ratio: float)

const UI := preload("res://scripts/core/ui_kit.gd")
const ThemeScript := preload("res://scripts/core/theme_manager.gd")
const ContractScript := preload("res://scripts/core/module_contract.gd")
const DesktopScene := preload("res://scenes/software/virtual_desktop.tscn")
const DesktopScript := preload("res://scripts/software/virtual_desktop.gd")

const SCENARIOS := [
	{"id": "dark_mode", "title": "黑白模式", "goal": "打开「设置」，切换深色/浅色模式。", "hint_win": "settings", "safety": false},
	{"id": "uninstall_trap", "title": "安装/卸载陷阱", "goal": "先看桌面入口，再去「设置」真正卸载 PhotoPal。", "hint_win": "photopal", "safety": false},
	{"id": "genuine_search", "title": "正版查找", "goal": "在「浏览器」中辨别官网、广告下载站与破解版。", "hint_win": "browser", "safety": false},
	{"id": "shortcuts", "title": "快捷键", "goal": "打开「文档」输入文字，并用触屏快捷键 Ctrl+Z 撤销。", "hint_win": "docs", "safety": false},
	{"id": "boot_repair", "title": "开机修复", "goal": "完成「启动修复向导」3 步排障，或随时点安全求助出口。", "hint_win": "boot", "safety": true},
	{"id": "file_save", "title": "文件保存", "goal": "在「文档」输入内容后按 Ctrl+S 保存到「文档」文件夹。", "hint_win": "docs", "safety": false},
]

const OS_CHOICES := [
	{"id": "windows", "title": "Windows", "subtitle": "桌面网格 · 底部任务栏", "color": Color("#2F6FE4")},
	{"id": "ios", "title": "iOS / iPadOS", "subtitle": "圆角图标 · 悬浮 Dock 栏", "color": Color("#2E9E5B")},
	{"id": "android", "title": "Android", "subtitle": "Material 图标 · 胶囊导航条", "color": Color("#D9822B")},
]

var os_skin: String = ""
var _scenario_id: String = "dark_mode"
var _completed_ids: Array = []
var _contracts: Dictionary = {}
var _shell: Node = null

var _backdrop: ColorRect
var _main_vbox: VBoxContainer
var _task_header: HBoxContainer
var _scenario_bar: HBoxContainer
var _scenario_title: Label
var _goal_label: Label
var _undo_btn: Button
var _reset_btn: Button
var _safe_help_btn: Button
var _os_switch_btn: Button
var _scenario_buttons: Dictionary = {}

var _bezel: PanelContainer
var _desktop_host: Control
var _desktop: Control
var _os_gate_scrim: ColorRect
var _os_gate_modal: PanelContainer


func _ready() -> void:
	name = "SoftwareWorkspace"
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_init_contracts()
	_load_saved_os()
	_build_ui()
	var tm: Node = _tm()
	if tm != null and tm.has_signal("theme_changed"):
		tm.connect("theme_changed", _on_theme_changed)
	_sync_ui()


# ------------------------------------------------------------------ theme / store
func _autoload(n: String) -> Node:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		return (loop as SceneTree).root.get_node_or_null(n)
	return null


func _tm() -> Node:
	return _autoload("ThemeManager")


func _tk() -> Dictionary:
	var tm: Node = _tm()
	if tm != null:
		var d: Dictionary = tm.call("tokens")
		return d
	return (ThemeScript.TOKENS["day"] as Dictionary)


func _on_theme_changed(_id: String) -> void:
	var saved_win := ""
	if _desktop != null and _desktop.has_method("current_window"):
		saved_win = String(_desktop.call("current_window"))
	_rebuild_chrome_styles()
	if _desktop != null and _desktop.has_method("rebuild"):
		_desktop.call("rebuild")
		if saved_win != "" and _desktop.has_method("open_window"):
			_desktop.call("open_window", saved_win)


func _load_saved_os() -> void:
	var store := _autoload("AppStore")
	if store != null and store.has_method("get_setting"):
		var s: Variant = store.call("get_setting", "software_os_skin", "")
		if typeof(s) == TYPE_STRING and DesktopScript.SKINS.has(String(s)):
			os_skin = String(s)


# ------------------------------------------------------------------ contracts
func _init_contracts() -> void:
	var preds := {
		"dark_mode": func(s: Dictionary) -> bool: return bool(s.get("dark", false)),
		"uninstall_trap": func(s: Dictionary) -> bool: return not bool(s.get("installed", true)),
		"genuine_search": func(s: Dictionary) -> bool: return String(s.get("download_pick", "")) == "official",
		"shortcuts": func(s: Dictionary) -> bool: return bool(s.get("undo_used", false)),
		"boot_repair": func(s: Dictionary) -> bool: return bool(s.get("boot_fixed", false)),
		"file_save": func(s: Dictionary) -> bool: return String(s.get("saved_location", "")) == "documents",
	}
	for sc in SCENARIOS:
		var sid := String(sc["id"])
		var c := ContractScript.new("software", "sw-" + sid, {}, preds[sid])
		c.lesson_completed.connect(_on_contract_completed.bind(sid))
		_contracts[sid] = c


func _on_contract_completed(lesson_id: String, evidence: Dictionary, sid: String) -> void:
	if not _completed_ids.has(sid):
		_completed_ids.append(sid)
	var store := _autoload("AppStore")
	if store != null and store.has_method("record_completion"):
		store.call("record_completion", "software", lesson_id, evidence)
	scenario_completed.emit(sid)
	progress_changed.emit(progress())
	_sync_ui()


# ------------------------------------------------------------------ build UI
func _build_ui() -> void:
	var tk := _tk()
	_backdrop = ColorRect.new()
	_backdrop.name = "Backdrop"
	_backdrop.color = tk["bg"] as Color
	_backdrop.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_backdrop)

	var outer := MarginContainer.new()
	outer.name = "OuterMargin"
	outer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	outer.add_theme_constant_override("margin_left", 16)
	outer.add_theme_constant_override("margin_right", 16)
	outer.add_theme_constant_override("margin_top", 12)
	outer.add_theme_constant_override("margin_bottom", 14)
	add_child(outer)

	_main_vbox = VBoxContainer.new()
	_main_vbox.name = "MainVBox"
	_main_vbox.add_theme_constant_override("separation", 10)
	outer.add_child(_main_vbox)

	# --- TaskHeader (plan §2.2.5)
	_task_header = HBoxContainer.new()
	_task_header.name = "TaskHeader"
	_task_header.add_theme_constant_override("separation", 8)
	_main_vbox.add_child(_task_header)

	var title_col := VBoxContainer.new()
	title_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title_col.add_theme_constant_override("separation", 2)
	_scenario_title = UI.make_label("", "section", tk)
	_scenario_title.name = "ScenarioTitle"
	_goal_label = UI.make_label("", "caption", tk)
	_goal_label.name = "GoalLabel"
	title_col.add_child(_scenario_title)
	title_col.add_child(_goal_label)
	_task_header.add_child(title_col)

	_os_switch_btn = UI.make_button("系统：未选", Vector2(124, 44), "ghost", tk)
	_os_switch_btn.name = "OsSwitchBtn"
	_os_switch_btn.pressed.connect(open_os_gate)
	_task_header.add_child(_os_switch_btn)

	_undo_btn = UI.make_button("撤销", Vector2(96, 44), "secondary", tk)
	_undo_btn.name = "UndoBtn"
	_undo_btn.pressed.connect(undo_action)
	_task_header.add_child(_undo_btn)

	_reset_btn = UI.make_button("重置", Vector2(88, 44), "secondary", tk)
	_reset_btn.name = "ResetBtn"
	_reset_btn.pressed.connect(reset_scenario)
	_task_header.add_child(_reset_btn)

	_safe_help_btn = UI.make_button("安全求助出口", Vector2(136, 44), "danger", tk)
	_safe_help_btn.name = "SafeHelpBtn"
	_safe_help_btn.visible = false
	_safe_help_btn.pressed.connect(_on_safe_help_pressed)
	_task_header.add_child(_safe_help_btn)

	# --- Sleek pill scenario switcher bar
	var bar_scroll := ScrollContainer.new()
	bar_scroll.name = "ScenarioScroll"
	bar_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	bar_scroll.custom_minimum_size = Vector2(0, 50)
	_main_vbox.add_child(bar_scroll)

	_scenario_bar = HBoxContainer.new()
	_scenario_bar.name = "ScenarioBar"
	_scenario_bar.add_theme_constant_override("separation", 8)
	bar_scroll.add_child(_scenario_bar)
	for sc in SCENARIOS:
		var sid := String(sc["id"])
		var b := UI.make_button(String(sc["title"]), Vector2(116, 44), "ghost", tk)
		b.name = "Scenario_" + sid
		b.pressed.connect(select_scenario.bind(sid))
		_scenario_bar.add_child(b)
		_scenario_buttons[sid] = b

	# --- Refined device bezel + DesktopHost (plan §2.2.5)
	_bezel = PanelContainer.new()
	_bezel.name = "DeviceBezel"
	_bezel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_bezel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_main_vbox.add_child(_bezel)

	_desktop_host = Control.new()
	_desktop_host.name = "DesktopHost"
	_desktop_host.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_desktop_host.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_desktop_host.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_bezel.add_child(_desktop_host)

	_desktop = DesktopScene.instantiate()
	_desktop_host.add_child(_desktop)
	if _desktop.has_signal("action_done"):
		_desktop.connect("action_done", _on_desktop_action)

	# --- OsGateModal (plan §2.2.5)
	_build_os_gate()
	_rebuild_chrome_styles()


func _build_os_gate() -> void:
	var tk := _tk()
	_os_gate_scrim = ColorRect.new()
	_os_gate_scrim.name = "OsGateScrim"
	_os_gate_scrim.color = tk.get("overlay_scrim", Color(0, 0, 0, 0.45)) as Color
	_os_gate_scrim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_os_gate_scrim)

	_os_gate_modal = PanelContainer.new()
	_os_gate_modal.name = "OsGateModal"
	_os_gate_modal.anchor_left = 0.5
	_os_gate_modal.anchor_right = 0.5
	_os_gate_modal.anchor_top = 0.5
	_os_gate_modal.anchor_bottom = 0.5
	_os_gate_modal.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_os_gate_modal.grow_vertical = Control.GROW_DIRECTION_BOTH
	_os_gate_modal.custom_minimum_size = Vector2(680, 0)
	add_child(_os_gate_modal)

	var mv := VBoxContainer.new()
	mv.name = "GateVBox"
	mv.add_theme_constant_override("separation", 20)
	_os_gate_modal.add_child(mv)

	var title := UI.make_label("选择你熟悉的设备系统", "title", tk)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var sub := UI.make_label("沙箱会切换对应的桌面布局、Dock 栏与操作习惯，练习过程可随时更改。", "caption", tk)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	mv.add_child(title)
	mv.add_child(sub)

	var row := HBoxContainer.new()
	row.name = "OsChoicesRow"
	row.add_theme_constant_override("separation", 14)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	mv.add_child(row)

	for ch in OS_CHOICES:
		var card := PanelContainer.new()
		card.name = "OsCard_" + String(ch["id"])
		var csb := UI.make_style("panel", tk) as StyleBoxFlat
		csb.set_corner_radius_all(22)
		csb.set_content_margin_all(18)
		csb.bg_color = tk["surface_alt"] as Color
		csb.border_color = Color(ch["color"] as Color, 0.35)
		csb.set_border_width_all(1)
		card.add_theme_stylebox_override("panel", csb)
		card.custom_minimum_size = Vector2(204, 210)
		var cv := VBoxContainer.new()
		cv.add_theme_constant_override("separation", 10)
		cv.alignment = BoxContainer.ALIGNMENT_CENTER
		var badge := DesktopScript.OsBadge.new()
		badge.skin = String(ch["id"])
		badge.tint = ch["color"] as Color
		badge.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		cv.add_child(badge)
		var t := UI.make_label(String(ch["title"]), "section", tk)
		t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var d := UI.make_label(String(ch["subtitle"]), "caption", tk)
		d.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		cv.add_child(t)
		cv.add_child(d)
		var btn := UI.make_button("进入 " + String(ch["title"]), Vector2(168, 46), "primary", tk)
		btn.name = "PickOs_" + String(ch["id"])
		btn.pressed.connect(select_os_skin.bind(String(ch["id"])))
		cv.add_child(btn)
		card.add_child(cv)
		row.add_child(card)


func _rebuild_chrome_styles() -> void:
	var tk := _tk()
	if _backdrop != null:
		_backdrop.color = tk["bg"] as Color
	if _bezel != null:
		var bezel_sb := StyleBoxFlat.new()
		bezel_sb.bg_color = tk["surface"] as Color
		bezel_sb.border_color = tk["border_subtle"] as Color
		bezel_sb.set_border_width_all(1)
		bezel_sb.set_corner_radius_all(30)
		bezel_sb.set_content_margin_all(10)
		bezel_sb.shadow_color = tk.get("shadow_soft", Color(0, 0, 0, 0.12)) as Color
		bezel_sb.shadow_size = 32
		bezel_sb.shadow_offset = Vector2(0, 12)
		_bezel.add_theme_stylebox_override("panel", bezel_sb)
	if _os_gate_scrim != null:
		_os_gate_scrim.color = tk.get("overlay_scrim", Color(0, 0, 0, 0.45)) as Color
	if _os_gate_modal != null:
		_os_gate_modal.add_theme_stylebox_override("panel", UI.make_style("card", tk))
	if _scenario_title != null:
		_scenario_title.add_theme_color_override("font_color", tk["ink"] as Color)
	if _goal_label != null:
		_goal_label.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	if _undo_btn != null:
		UI.style_button(_undo_btn, "secondary", tk)
	if _reset_btn != null:
		UI.style_button(_reset_btn, "secondary", tk)
	if _safe_help_btn != null:
		UI.style_button(_safe_help_btn, "danger", tk)
	if _os_switch_btn != null:
		UI.style_button(_os_switch_btn, "ghost", tk)
	_sync_ui()


# ------------------------------------------------------------------ state & actions
func _scenario_def(sid: String) -> Dictionary:
	for sc in SCENARIOS:
		if String(sc["id"]) == sid:
			return sc
	return SCENARIOS[0]


func select_os_skin(skin: String) -> void:
	if not DesktopScript.SKINS.has(skin):
		return
	os_skin = skin
	var store := _autoload("AppStore")
	if store != null and store.has_method("set_setting"):
		store.call("set_setting", "software_os_skin", skin)
	if _desktop != null and _desktop.has_method("set_os_skin"):
		_desktop.call("set_os_skin", skin)
	os_skin_selected.emit(skin)
	_sync_ui()


func open_os_gate() -> void:
	if _os_gate_modal != null:
		_os_gate_modal.visible = true
	if _os_gate_scrim != null:
		_os_gate_scrim.visible = true


func select_scenario(sid: String) -> void:
	var found := false
	for sc in SCENARIOS:
		if String(sc["id"]) == sid:
			found = true
	if not found:
		return
	_scenario_id = sid
	if _desktop != null and _desktop.has_method("reset"):
		_desktop.call("reset")
		var hint_win := String(_scenario_def(sid).get("hint_win", ""))
		if hint_win != "" and _desktop.has_method("open_window"):
			_desktop.call("open_window", hint_win)
	scenario_changed.emit(sid)
	_sync_ui()


func undo_action() -> void:
	if _desktop != null and _desktop.has_method("undo"):
		_desktop.call("undo")
	_sync_ui()


func reset_scenario() -> void:
	if _contracts.has(_scenario_id):
		(_contracts[_scenario_id] as RefCounted).call("reset")
	if _desktop != null and _desktop.has_method("reset"):
		_desktop.call("reset")
		var hint_win := String(_scenario_def(_scenario_id).get("hint_win", ""))
		if hint_win != "" and _desktop.has_method("open_window"):
			_desktop.call("open_window", hint_win)
	_sync_ui()


func _on_safe_help_pressed() -> void:
	if _desktop != null and _desktop.has_method("request_safe_help"):
		_desktop.call("request_safe_help")


func _on_desktop_action(action: StringName, before: Dictionary, after: Dictionary) -> void:
	if _contracts.has(_scenario_id):
		var c: RefCounted = _contracts[_scenario_id]
		c.call("record_simulated_action", action, before, after)
	_sync_ui()


func progress() -> float:
	return float(_completed_ids.size()) / float(SCENARIOS.size())


func _sync_ui() -> void:
	if _scenario_title == null:
		return
	var tk := _tk()
	var gate_open := os_skin == ""
	if _os_gate_modal != null:
		_os_gate_modal.visible = gate_open
	if _os_gate_scrim != null:
		_os_gate_scrim.visible = gate_open
	if os_skin != "" and _desktop != null and _desktop.get("os_skin") != os_skin:
		_desktop.call("set_os_skin", os_skin)

	var sc := _scenario_def(_scenario_id)
	var done := _completed_ids.has(_scenario_id)
	_scenario_title.text = String(sc["title"]) + ("  ✓ 已完成" if done else "")
	_goal_label.text = String(sc["goal"])
	_os_switch_btn.text = "系统：" + (os_skin.to_upper() if os_skin != "" else "未选")
	_safe_help_btn.visible = bool(sc.get("safety", false))
	if _desktop != null and _desktop.has_method("can_undo"):
		_undo_btn.disabled = not bool(_desktop.call("can_undo"))

	for sid in _scenario_buttons.keys():
		var b: Button = _scenario_buttons[sid]
		var is_cur := String(sid) == _scenario_id
		var is_done := _completed_ids.has(sid)
		b.text = ("✓ " if is_done else "") + String(_scenario_def(String(sid))["title"])
		UI.style_button(b, "primary" if is_cur else "ghost", tk)
	_push_shell()


# ------------------------------------------------------------------ shell binding
func rail_items() -> Array:
	var out: Array = []
	var idx := 1
	for sc in SCENARIOS:
		var sid := String(sc["id"])
		out.append({
			"id": sid,
			"key": str(idx),
			"num": str(idx),
			"label": String(sc["title"]),
			"active": sid == _scenario_id,
			"important": sid == _scenario_id or sid == "boot_repair",
		})
		idx += 1
	var help_vis := _safe_help_btn != null and _safe_help_btn.visible
	out.append({"id": "safe_help", "key": "?", "num": "?", "label": "安全求助", "active": help_vis, "toggle": true, "on": help_vis, "important": true})
	return out


func handle_rail(id: String) -> void:
	if id == "safe_help":
		_on_safe_help_pressed()
		return
	select_scenario(id)


func _on_shell_hint_requested() -> void:
	if _shell != null and is_instance_valid(_shell) and _shell.has_method("show_hint_toast"):
		var sc := _scenario_def(_scenario_id)
		_shell.call("show_hint_toast", "目标提示：" + String(sc.get("goal", "")))


func bind_shell(shell: Node) -> void:
	if shell == null or not is_instance_valid(shell):
		return
	_shell = shell
	if shell.has_signal("rail_item_selected") and not shell.is_connected("rail_item_selected", handle_rail):
		shell.connect("rail_item_selected", handle_rail)
	if shell.has_signal("rail_item_pressed") and not shell.is_connected("rail_item_pressed", handle_rail):
		shell.connect("rail_item_pressed", handle_rail)
	if shell.has_signal("hint_requested") and not shell.is_connected("hint_requested", _on_shell_hint_requested):
		shell.connect("hint_requested", _on_shell_hint_requested)
	_push_shell()


func unbind_shell() -> void:
	if _shell != null and is_instance_valid(_shell):
		if _shell.has_signal("rail_item_selected") and _shell.is_connected("rail_item_selected", handle_rail):
			_shell.disconnect("rail_item_selected", handle_rail)
		if _shell.has_signal("rail_item_pressed") and _shell.is_connected("rail_item_pressed", handle_rail):
			_shell.disconnect("rail_item_pressed", handle_rail)
		if _shell.has_signal("hint_requested") and _shell.is_connected("hint_requested", _on_shell_hint_requested):
			_shell.disconnect("hint_requested", _on_shell_hint_requested)
	_shell = null


func _push_shell() -> void:
	if _shell == null or not is_instance_valid(_shell):
		return
	var typed_rail: Array[Dictionary] = []
	for x in rail_items():
		typed_rail.append(x as Dictionary)
	var empty_tray: Array[Dictionary] = []
	if _shell.has_method("set_rail_items"):
		if _shell.get_method_argument_count(&"set_rail_items") >= 2:
			_shell.call("set_rail_items", typed_rail, _scenario_id)
		else:
			_shell.call("set_rail_items", typed_rail)
	if _shell.has_method("set_tray_items"):
		_shell.call("set_tray_items", empty_tray)
	if _shell.has_method("set_tray_visible"):
		_shell.call("set_tray_visible", false)
	if _shell.has_method("set_progress"):
		if _shell.get_method_argument_count(&"set_progress") >= 4:
			var sc := _scenario_def(_scenario_id)
			_shell.call("set_progress", progress(), "目标：" + String(sc.get("goal", "")), "软件 · 系统操作", false)
		else:
			_shell.call("set_progress", progress())
