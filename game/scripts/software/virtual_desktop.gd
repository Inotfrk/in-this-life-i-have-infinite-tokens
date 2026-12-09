extends Control
## 软 · VirtualDesktop (plan §2.2.5). A self-contained, simulated OS surface that adapts to
## `os_skin` = "windows" | "ios" | "android". Zero real OS calls: every action only mutates the
## in-memory `_state` dictionary and emits `action_done(action, before, after)`.

signal action_done(action: StringName, before: Dictionary, after: Dictionary)
signal window_changed(kind: String)
signal safe_help_requested

const UI := preload("res://scripts/core/ui_kit.gd")
const ThemeScript := preload("res://scripts/core/theme_manager.gd")

const SKINS := ["windows", "ios", "android"]

const APPS := [
	{"id": "settings", "name": "设置", "glyph": "设", "key": "ink_muted"},
	{"id": "store", "name": "应用商店", "glyph": "店", "key": "accent"},
	{"id": "browser", "name": "浏览器", "glyph": "网", "key": "success"},
	{"id": "docs", "name": "文档", "glyph": "文", "key": "warning"},
	{"id": "bin", "name": "回收站", "glyph": "收", "key": "ink_muted"},
	{"id": "photopal", "name": "PhotoPal", "glyph": "P", "key": "danger"},
]

const BOOT_STEPS := [
	{"q": "电脑蓝屏，提示「启动设备不可用」。第一步怎么做？",
		"opts": ["反复按电源键强制关机", "等待自动重启，进入「高级启动选项」", "立刻重装系统"], "correct": 1},
	{"q": "进入「疑难解答」后，选哪一项？",
		"opts": ["启动修复", "重置并删除所有文件", "格式化系统盘"], "correct": 0},
	{"q": "修复完成后应该？",
		"opts": ["重新启动，确认能进入桌面", "直接拔掉电源", "再次反复修复"], "correct": 0},
]

var os_skin: String = "windows"
var _state: Dictionary = {}
var _history: Array = []
var _window: String = ""
var _save_open: bool = false
var _feedback_text: String = ""
var _feedback_tone: String = "neutral"
var _shortcut_visible: bool = false

var _window_panel: PanelContainer
var _window_body: VBoxContainer
var _toast: PanelContainer
var _toast_label: Label
var _toast_serial: int = 0


func _ready() -> void:
	name = "VirtualDesktop"
	clip_contents = true
	if _state.is_empty():
		_state = _default_state()
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var tm: Node = _tm()
	if tm != null and tm.has_signal("theme_changed"):
		tm.connect("theme_changed", func(_id: String) -> void: rebuild())
	rebuild()


# ------------------------------------------------------------------ state
func _default_state() -> Dictionary:
	return {
		"dark": false, "shortcut_present": true, "installed": true, "in_bin": false,
		"bin_emptied": false, "download_pick": "", "doc_text": "", "undo_used": false,
		"saved_location": "", "boot_step": 0, "boot_fixed": false,
	}


func get_state() -> Dictionary:
	return _state.duplicate(true)


func is_dark() -> bool:
	return bool(_state["dark"])


func reset() -> void:
	_state = _default_state()
	_history.clear()
	_window = ""
	_save_open = false
	rebuild()


func undo() -> bool:
	if _history.is_empty():
		return false
	_state = _history.pop_back()
	rebuild()
	return true


func can_undo() -> bool:
	return not _history.is_empty()


func _commit(action: StringName, changes: Dictionary) -> void:
	var before := get_state()
	_history.append(before.duplicate(true))
	for k in changes.keys():
		_state[k] = changes[k]
	var after := get_state()
	if JSON.stringify(before) == JSON.stringify(after):
		_history.pop_back()
	action_done.emit(action, before, after)
	rebuild()


func set_os_skin(skin: String) -> void:
	if not SKINS.has(skin):
		return
	os_skin = skin
	_window = ""
	if is_inside_tree():
		rebuild()


func current_window() -> String:
	return _window


func open_window(kind: String) -> void:
	_window = kind
	_save_open = false
	window_changed.emit(kind)
	rebuild()


func close_window() -> void:
	_window = ""
	_save_open = false
	window_changed.emit("")
	rebuild()


func show_feedback(text: String, tone: String = "neutral") -> void:
	_feedback_text = text
	_feedback_tone = tone
	_toast_serial += 1
	var serial := _toast_serial
	if _toast != null:
		_apply_toast()
		if is_inside_tree():
			var tw := create_tween()
			tw.tween_interval(5.0)
			tw.tween_callback(func() -> void:
				if serial == _toast_serial and _toast != null:
					_toast.visible = false)


# ------------------------------------------------------------------ simulated actions
func set_dark(on: bool) -> void:
	_commit(&"toggle_dark", {"dark": on})
	show_feedback("已切换为" + ("深色" if on else "浅色") + "模式", "success")


func delete_shortcut() -> void:
	if not bool(_state["shortcut_present"]):
		return
	_commit(&"delete_shortcut", {"shortcut_present": false, "in_bin": true})
	show_feedback("只删除了快捷方式，程序仍安装在设备里、仍占用空间。", "warning")


func uninstall_app() -> void:
	if not bool(_state["installed"]):
		return
	_commit(&"uninstall_app", {"installed": false, "shortcut_present": false})
	show_feedback("已通过系统「设置」卸载，程序文件与入口都已清除。", "success")


func install_app() -> void:
	if bool(_state["installed"]):
		return
	_commit(&"install_app", {"installed": true, "shortcut_present": true})
	show_feedback("已安装 PhotoPal。", "success")


func restore_from_bin() -> void:
	if not bool(_state["in_bin"]):
		return
	_commit(&"restore_shortcut", {"in_bin": false, "shortcut_present": true})
	show_feedback("快捷方式已还原。", "success")


func empty_bin() -> void:
	if not bool(_state["in_bin"]):
		return
	_commit(&"empty_bin", {"in_bin": false, "bin_emptied": true})
	show_feedback("回收站已清空；注意：程序本身仍然装着。", "warning")


func pick_download(pick: String) -> void:
	_commit(&"pick_download", {"download_pick": pick})
	match pick:
		"official":
			show_feedback("选对了：认准官方域名与官方标识。", "success")
		"ad":
			show_feedback("这是广告下载站，常捆绑额外软件，换官方来源。", "warning")
		_:
			show_feedback("破解版有木马风险，千万别下载。", "danger")


func type_line() -> void:
	var text := String(_state["doc_text"])
	var n := text.split("\n", false).size() + 1
	var line := "第 %d 行：学习电脑真有趣" % n
	_commit(&"type_line", {"doc_text": (text + "\n" + line) if text != "" else line, "saved_location": ""})


func shortcut_undo() -> void:
	var text := String(_state["doc_text"])
	if text == "":
		show_feedback("没有可撤销的内容，先输入一行。", "warning")
		return
	var lines := text.split("\n", false)
	lines.remove_at(lines.size() - 1)
	_commit(&"shortcut_undo", {"doc_text": "\n".join(lines), "undo_used": true})
	show_feedback("Ctrl+Z：已撤销上一步输入。", "success")


func shortcut_save() -> void:
	if String(_state["doc_text"]) == "":
		show_feedback("先输入内容再保存。", "warning")
		return
	_window = "docs"
	_save_open = true
	rebuild()
	show_feedback("Ctrl+S：选择要保存到的位置。", "neutral")


func save_to(location: String) -> void:
	_save_open = false
	_commit(&"save_file", {"saved_location": location})
	if location == "documents":
		show_feedback("已保存到「文档」文件夹，下次容易找到。", "success")
	else:
		show_feedback("已保存，但放在这里不容易找回，建议存到「文档」。", "warning")


func boot_choose(index: int) -> void:
	var step := int(_state["boot_step"])
	if step >= BOOT_STEPS.size():
		return
	if index == int((BOOT_STEPS[step] as Dictionary)["correct"]):
		var ns := step + 1
		_commit(&"boot_step", {"boot_step": ns, "boot_fixed": ns >= BOOT_STEPS.size()})
		if ns >= BOOT_STEPS.size():
			show_feedback("修复成功，电脑可以正常启动了。", "success")
		else:
			show_feedback("这一步正确，继续。", "success")
	else:
		show_feedback("这样做可能丢数据或加重故障，再想想；也可以点「安全求助出口」。", "danger")


func request_safe_help() -> void:
	safe_help_requested.emit()
	open_window("help")


# ------------------------------------------------------------------ theme / palette
func _tm() -> Node:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		return (loop as SceneTree).root.get_node_or_null("ThemeManager")
	return null


func _tk() -> Dictionary:
	var tm: Node = _tm()
	if tm != null:
		var d: Dictionary = tm.call("tokens")
		return d
	return (ThemeScript.TOKENS["day"] as Dictionary)


func _pal() -> Dictionary:
	if is_dark():
		return {"wall": Color("#141A26"), "wall2": Color("#1F2A3D"), "win": Color("#232A36"), "ink": Color("#E6EAF2"),
			"muted": Color("#9AA4B5"), "bar": Color(0.08, 0.1, 0.15, 0.82), "line": Color(1, 1, 1, 0.12)}
	return {"wall": Color("#CFE0F5"), "wall2": Color("#EAF1FB"), "win": Color("#FFFFFF"), "ink": Color("#1E2430"),
		"muted": Color("#5C667A"), "bar": Color(1, 1, 1, 0.78), "line": Color(0, 0, 0, 0.10)}


func _lbl(text: String, size: int, color: Color) -> Label:
	var l := UI.make_label(text, "body", _tk())
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l


func _flat(color: Color, radius: int, border: Color = Color(0, 0, 0, 0), bw: int = 0, margin: int = 10) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = color
	sb.set_corner_radius_all(radius)
	sb.set_border_width_all(bw)
	sb.border_color = border
	sb.set_content_margin_all(margin)
	sb.anti_aliasing = true
	return sb


func _tile_color(key: String) -> Color:
	var tk := _tk()
	var c: Color = tk.get(key, tk["accent"]) as Color
	return c


# ------------------------------------------------------------------ build
func _clear_all() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()


func rebuild() -> void:
	if not is_inside_tree():
		return
	_clear_all()
	var tk := _tk()
	var pal := _pal()

	var wall := ColorRect.new()
	wall.name = "Wallpaper"
	wall.color = pal["wall"] as Color
	wall.mouse_filter = Control.MOUSE_FILTER_IGNORE
	wall.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(wall)
	var glow := TextureRect.new()
	glow.name = "WallpaperGlow"
	var wg := Gradient.new()
	wg.set_color(0, Color(pal["wall2"] as Color, 0.95))
	wg.set_color(1, Color(pal["wall2"] as Color, 0.0))
	var wt := GradientTexture2D.new()
	wt.gradient = wg
	wt.fill = GradientTexture2D.FILL_RADIAL
	wt.fill_from = Vector2(0.7, 0.18)
	wt.fill_to = Vector2(1.25, 0.18)
	wt.width = 256
	wt.height = 256
	glow.texture = wt
	glow.stretch_mode = TextureRect.STRETCH_SCALE
	glow.mouse_filter = Control.MOUSE_FILTER_IGNORE
	glow.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(glow)

	var margin := MarginContainer.new()
	margin.name = "Surface"
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	margin.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var m := 0 if os_skin == "windows" else 14
	margin.add_theme_constant_override("margin_left", m)
	margin.add_theme_constant_override("margin_right", m)
	margin.add_theme_constant_override("margin_top", 0)
	margin.add_theme_constant_override("margin_bottom", 0 if os_skin == "windows" else 12)
	add_child(margin)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	margin.add_child(v)

	if os_skin != "windows":
		v.add_child(_build_status_bar(pal))

	var area := MarginContainer.new()
	area.size_flags_vertical = Control.SIZE_EXPAND_FILL
	area.mouse_filter = Control.MOUSE_FILTER_IGNORE
	area.add_theme_constant_override("margin_left", 16 if os_skin == "windows" else 4)
	area.add_theme_constant_override("margin_top", 12)
	area.add_theme_constant_override("margin_right", 16 if os_skin == "windows" else 4)
	v.add_child(area)
	area.add_child(_build_grid(pal, tk))

	_shortcut_visible = _window == "docs"
	var sc := _build_shortcut_bar(pal, tk)
	v.add_child(sc)
	v.add_child(_build_dock(pal, tk))

	_build_window(pal, tk)
	_build_toast(tk)
	_apply_toast()


func _build_status_bar(pal: Dictionary) -> Control:
	var h := HBoxContainer.new()
	h.name = "StatusBar"
	h.custom_minimum_size = Vector2(0, 30)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var t := _lbl("9:41", 15, pal["ink"] as Color)
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(t)
	h.add_child(_lbl("5G  ▮▮▮▯" if os_skin == "ios" else "Wi-Fi  ▮▮▮▮", 14, pal["muted"] as Color))
	return h


func _icon_button(app: Dictionary, size: float, radius: int) -> Button:
	var b := UI.make_button(String(app["glyph"]), Vector2(size, size), "secondary", _tk())
	b.name = "Icon_" + String(app["id"])
	var col := _tile_color(String(app["key"]))
	var nsb := _flat(col, radius)
	nsb.border_color = Color(1, 1, 1, 0.22)
	nsb.set_border_width_all(1)
	nsb.shadow_color = Color(col.darkened(0.5), 0.28)
	nsb.shadow_size = 8
	nsb.shadow_offset = Vector2(0, 3)
	b.add_theme_stylebox_override("normal", nsb)
	b.add_theme_stylebox_override("hover", _flat(col.lightened(0.12), radius))
	b.add_theme_stylebox_override("pressed", _flat(col.darkened(0.12), radius))
	b.add_theme_stylebox_override("focus", _flat(Color(0, 0, 0, 0), radius, _tk()["select_ring"] as Color, 3))
	var ink := Color.WHITE
	for k in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(k, ink)
	b.add_theme_font_size_override("font_size", 26)
	b.pressed.connect(_on_app_pressed.bind(String(app["id"])))
	return b


func _visible_apps() -> Array:
	var out: Array = []
	for a in APPS:
		if a["id"] == "photopal" and not bool(_state["shortcut_present"]):
			continue
		out.append(a)
	return out


func _build_grid(pal: Dictionary, _tk_: Dictionary) -> Control:
	var grid := GridContainer.new()
	grid.name = "DesktopGrid"
	grid.columns = 6 if os_skin == "windows" else 4
	grid.add_theme_constant_override("h_separation", 18 if os_skin == "windows" else 26)
	grid.add_theme_constant_override("v_separation", 14 if os_skin == "windows" else 22)
	grid.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if os_skin != "windows":
		grid.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var radius := 14 if os_skin == "windows" else (22 if os_skin == "ios" else 28)
	for a in _visible_apps():
		var cell := VBoxContainer.new()
		cell.add_theme_constant_override("separation", 4)
		cell.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var icon := _icon_button(a, 72, radius)
		icon.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		cell.add_child(icon)
		var nm := _lbl(String(a["name"]), 14, pal["ink"] as Color)
		nm.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		nm.autowrap_mode = TextServer.AUTOWRAP_OFF
		cell.add_child(nm)
		grid.add_child(cell)
	return grid


func _build_dock(pal: Dictionary, tk: Dictionary) -> Control:
	var panel := PanelContainer.new()
	panel.name = "TaskbarOrDock"
	var row := HBoxContainer.new()
	row.name = "DockRow"
	row.add_theme_constant_override("separation", 10)
	var ids := ["settings", "browser", "docs", "store"]
	match os_skin:
		"windows":
			panel.add_theme_stylebox_override("panel", _flat(pal["bar"] as Color, 0, pal["line"] as Color, 1, 6))
			var start := UI.make_button("开始", Vector2(72, 44), "primary", tk)
			start.name = "StartBtn"
			start.pressed.connect(open_window.bind("settings"))
			row.add_child(start)
			for id in ids:
				row.add_child(_dock_button(id, 12, 48))
			var sp := Control.new()
			sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			sp.mouse_filter = Control.MOUSE_FILTER_IGNORE
			row.add_child(sp)
			var clk := _lbl("9:41", 15, pal["ink"] as Color)
			clk.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			row.add_child(clk)
			panel.size_flags_horizontal = Control.SIZE_FILL
		"ios":
			panel.add_theme_stylebox_override("panel", _flat(pal["bar"] as Color, 30, pal["line"] as Color, 1, 12))
			panel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
			for id in ids:
				row.add_child(_dock_button(id, 18, 60))
		_:
			panel.add_theme_stylebox_override("panel", _flat(pal["bar"] as Color, 999, pal["line"] as Color, 1, 10))
			panel.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
			for id in ["browser", "docs", "store"]:
				row.add_child(_dock_button(id, 999, 52))
			var home := _flat(pal["muted"] as Color, 999, Color(0, 0, 0, 0), 0, 0)
			var pill := PanelContainer.new()
			pill.custom_minimum_size = Vector2(72, 6)
			pill.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			pill.add_theme_stylebox_override("panel", home)
			pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
			row.add_child(pill)
	if os_skin != "windows":
		var dsb := panel.get_theme_stylebox("panel") as StyleBoxFlat
		dsb.shadow_color = Color(0, 0, 0, 0.14)
		dsb.shadow_size = 16
		dsb.shadow_offset = Vector2(0, 5)
	panel.add_child(row)
	return panel


func _dock_button(id: String, radius: int, size: float) -> Button:
	var app: Dictionary = {}
	for a in APPS:
		if a["id"] == id:
			app = a
	var b := _icon_button(app, size, radius)
	b.name = "Dock_" + id
	b.add_theme_font_size_override("font_size", 20)
	return b


func _build_shortcut_bar(pal: Dictionary, tk: Dictionary) -> Control:
	var panel := PanelContainer.new()
	panel.name = "TouchShortcutPanel"
	panel.add_theme_stylebox_override("panel", _flat(pal["bar"] as Color, 999, pal["line"] as Color, 1, 6))
	panel.size_flags_horizontal = Control.SIZE_SHRINK_END
	panel.visible = _shortcut_visible
	var h := HBoxContainer.new()
	h.name = "TouchShortcutBar"
	h.add_theme_constant_override("separation", 6)
	h.add_child(_lbl("快捷键", 14, pal["muted"] as Color))
	var z := UI.make_button("Ctrl+Z", Vector2(96, 44), "secondary", tk)
	z.name = "ShortcutUndoBtn"
	z.pressed.connect(shortcut_undo)
	var s := UI.make_button("Ctrl+S", Vector2(96, 44), "secondary", tk)
	s.name = "ShortcutSaveBtn"
	s.pressed.connect(shortcut_save)
	h.add_child(z)
	h.add_child(s)
	panel.add_child(h)
	return panel


func _on_app_pressed(id: String) -> void:
	open_window(id)


# ------------------------------------------------------------------ window
func _build_window(pal: Dictionary, tk: Dictionary) -> void:
	_window_panel = PanelContainer.new()
	_window_panel.name = "AppWindow"
	var radius := 10 if os_skin == "windows" else (28 if os_skin == "ios" else 24)
	var sb := _flat(pal["win"] as Color, radius, pal["line"] as Color, 1, 16)
	sb.shadow_color = Color(0, 0, 0, 0.16)
	sb.shadow_size = 36
	sb.shadow_offset = Vector2(0, 14)
	sb.content_margin_left = 22
	sb.content_margin_right = 22
	sb.content_margin_top = 16
	sb.content_margin_bottom = 20
	_window_panel.add_theme_stylebox_override("panel", sb)
	_window_panel.anchor_left = 0.5
	_window_panel.anchor_right = 0.5
	_window_panel.anchor_top = 0.45
	_window_panel.anchor_bottom = 0.45
	_window_panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_window_panel.grow_vertical = Control.GROW_DIRECTION_BOTH
	_window_panel.custom_minimum_size = Vector2(420, 0)
	_window_panel.visible = _window != ""
	add_child(_window_panel)
	_window_body = VBoxContainer.new()
	_window_body.name = "WindowBody"
	_window_body.add_theme_constant_override("separation", 12)
	_window_panel.add_child(_window_body)
	if _window == "":
		return
	var head := HBoxContainer.new()
	var title := _lbl(_window_title(), 20, pal["ink"] as Color)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	head.add_child(title)
	var close := UI.make_button("关闭", Vector2(72, 44), "ghost", tk)
	close.name = "WindowCloseBtn"
	close.pressed.connect(close_window)
	head.add_child(close)
	_window_body.add_child(head)
	var hr := HSeparator.new()
	hr.add_theme_stylebox_override("separator", _flat(pal["line"] as Color, 0, Color(0, 0, 0, 0), 0, 0))
	hr.add_theme_constant_override("separation", 1)
	_window_body.add_child(hr)
	match _window:
		"settings":
			_content_settings(pal, tk)
		"store":
			_content_store(pal, tk)
		"browser":
			_content_browser(pal, tk)
		"docs":
			_content_docs(pal, tk)
		"bin":
			_content_bin(pal, tk)
		"photopal":
			_content_photopal(pal, tk)
		"boot":
			_content_boot(pal, tk)
		"help":
			_content_help(pal, tk)


func _window_title() -> String:
	match _window:
		"settings":
			return "系统设置"
		"store":
			return "应用商店"
		"browser":
			return "浏览器 · 搜索 PhotoPal"
		"docs":
			return "文档编辑器"
		"bin":
			return "回收站"
		"photopal":
			return "PhotoPal 照片助手"
		"boot":
			return "启动修复向导"
		"help":
			return "安全求助出口"
	return ""


func _body(text: String, pal: Dictionary, muted: bool = false) -> Label:
	var l := _lbl(text, 16, (pal["muted"] if muted else pal["ink"]) as Color)
	l.custom_minimum_size = Vector2(380, 0)
	return l


func _row_with_button(label: String, btn: Button, pal: Dictionary) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 12)
	var l := _lbl(label, 16, pal["ink"] as Color)
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(l)
	h.add_child(btn)
	return h


func _content_settings(pal: Dictionary, tk: Dictionary) -> void:
	var dark := is_dark()
	var t := UI.make_button("已开启" if dark else "已关闭", Vector2(104, 44), "primary" if dark else "secondary", tk)
	t.name = "DarkToggle"
	t.pressed.connect(func() -> void: set_dark(not is_dark()))
	_window_body.add_child(_row_with_button("深色模式", t, pal))
	_window_body.add_child(_body("应用与存储", pal, true))
	if bool(_state["installed"]):
		var u := UI.make_button(_uninstall_label(), Vector2(104, 44), "danger", tk)
		u.name = "UninstallBtn"
		u.pressed.connect(uninstall_app)
		_window_body.add_child(_row_with_button("PhotoPal 照片助手 · 248 MB", u, pal))
	else:
		_window_body.add_child(_body("没有可卸载的示例软件。", pal, true))


func _uninstall_label() -> String:
	return "删除 App" if os_skin == "ios" else "卸载"


func _content_store(pal: Dictionary, tk: Dictionary) -> void:
	var inst := bool(_state["installed"])
	var b := UI.make_button("已安装" if inst else "安装", Vector2(104, 44), "secondary" if inst else "primary", tk)
	b.name = "StoreInstallBtn"
	b.disabled = inst
	b.pressed.connect(install_app)
	_window_body.add_child(_row_with_button("PhotoPal 照片助手 · 官方", b, pal))
	_window_body.add_child(_body("只从系统自带的应用商店或官网安装，避免来路不明的安装包。", pal, true))


func _content_photopal(pal: Dictionary, tk: Dictionary) -> void:
	_window_body.add_child(_body("这是桌面上的 PhotoPal 入口（快捷方式）。", pal))
	var d := UI.make_button("删除快捷方式（移入回收站）", Vector2(260, 48), "secondary", tk)
	d.name = "ShortcutDeleteBtn"
	d.pressed.connect(delete_shortcut)
	_window_body.add_child(d)
	_window_body.add_child(_body("提示：删除入口 ≠ 卸载程序。想真正卸载，请去「设置 → 应用」。", pal, true))


func _content_browser(pal: Dictionary, tk: Dictionary) -> void:
	var results := [
		{"id": "official", "title": "PhotoPal 官方网站", "url": "photopal.example.org", "tag": "官方", "tone": "success"},
		{"id": "ad", "title": "PhotoPal 免费高速下载站", "url": "dl-fast.example.cc", "tag": "广告", "tone": "warning"},
		{"id": "crack", "title": "PhotoPal 破解版 无需激活", "url": "crack.example.xyz", "tag": "风险", "tone": "danger"},
	]
	for r in results:
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", _flat((pal["wall2"] as Color), 12, pal["line"] as Color, 1, 10))
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 10)
		var col := VBoxContainer.new()
		col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		col.add_child(_lbl(String(r["title"]), 16, pal["ink"] as Color))
		col.add_child(_lbl(String(r["url"]), 14, pal["muted"] as Color))
		h.add_child(col)
		h.add_child(UI.make_pill(String(r["tag"]), String(r["tone"]), tk))
		var b := UI.make_button("下载", Vector2(80, 44), "primary" if r["id"] == "official" else "secondary", tk)
		b.name = "Download_" + String(r["id"])
		b.pressed.connect(pick_download.bind(String(r["id"])))
		h.add_child(b)
		card.add_child(h)
		_window_body.add_child(card)


func _content_bin(pal: Dictionary, tk: Dictionary) -> void:
	if bool(_state["in_bin"]):
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 8)
		var l := _lbl("PhotoPal 快捷方式", 16, pal["ink"] as Color)
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		h.add_child(l)
		var r := UI.make_button("还原", Vector2(80, 44), "secondary", tk)
		r.name = "RestoreBtn"
		r.pressed.connect(restore_from_bin)
		var e := UI.make_button("清空", Vector2(80, 44), "danger", tk)
		e.name = "EmptyBinBtn"
		e.pressed.connect(empty_bin)
		h.add_child(r)
		h.add_child(e)
		_window_body.add_child(h)
	else:
		_window_body.add_child(_body("回收站是空的。", pal, true))


func _content_docs(pal: Dictionary, tk: Dictionary) -> void:
	var text := String(_state["doc_text"])
	var page := PanelContainer.new()
	page.add_theme_stylebox_override("panel", _flat((pal["wall2"] as Color), 10, pal["line"] as Color, 1, 12))
	var tl := _lbl(text if text != "" else "（空白文档，点「输入一行」开始）", 16, (pal["ink"] if text != "" else pal["muted"]) as Color)
	tl.name = "DocText"
	tl.custom_minimum_size = Vector2(380, 96)
	page.add_child(tl)
	_window_body.add_child(page)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 8)
	var t := UI.make_button("输入一行", Vector2(112, 48), "primary", tk)
	t.name = "TypeLineBtn"
	t.pressed.connect(type_line)
	var s := UI.make_button("保存…", Vector2(96, 48), "secondary", tk)
	s.name = "SaveBtn"
	s.pressed.connect(shortcut_save)
	h.add_child(t)
	h.add_child(s)
	_window_body.add_child(h)
	var loc := String(_state["saved_location"])
	if _save_open:
		_window_body.add_child(_body("保存到哪里？", pal, true))
		var sh := HBoxContainer.new()
		sh.add_theme_constant_override("separation", 8)
		for opt in [["documents", "文档"], ["desktop", "桌面"], ["temp", "临时文件夹"]]:
			var ob := UI.make_button(String(opt[1]), Vector2(104, 48), "primary" if opt[0] == "documents" else "secondary", tk)
			ob.name = "SaveTo_" + String(opt[0])
			ob.pressed.connect(save_to.bind(String(opt[0])))
			sh.add_child(ob)
		_window_body.add_child(sh)
	elif loc != "":
		_window_body.add_child(_body("已保存到：" + loc, pal, true))


func _content_boot(pal: Dictionary, tk: Dictionary) -> void:
	var step := int(_state["boot_step"])
	if step >= BOOT_STEPS.size():
		_window_body.add_child(_body("修复完成：电脑已能正常进入桌面。", pal))
		return
	var cur: Dictionary = BOOT_STEPS[step]
	_window_body.add_child(_lbl("第 %d / %d 步" % [step + 1, BOOT_STEPS.size()], 14, pal["muted"] as Color))
	_window_body.add_child(_body(String(cur["q"]), pal))
	var i := 0
	for o in cur["opts"]:
		var b := UI.make_button(String(o), Vector2(380, 48), "secondary", tk)
		b.name = "BootOpt_%d" % i
		b.pressed.connect(boot_choose.bind(i))
		_window_body.add_child(b)
		i += 1


func _content_help(pal: Dictionary, _tk_: Dictionary) -> void:
	for line in [
		"1. 先停手：不要乱点弹窗，不要输入密码或验证码。",
		"2. 记下提示文字或拍照，不要自己格式化或重装。",
		"3. 联系老师、家长或官方客服，说明刚才做了什么。",
		"4. 模拟练习里随时可以「重置」，不会损坏真实设备。",
	]:
		_window_body.add_child(_body(line, pal))


# ------------------------------------------------------------------ toast
func _build_toast(tk: Dictionary) -> void:
	_toast = PanelContainer.new()
	_toast.name = "FeedbackToast"
	_toast.anchor_left = 0.5
	_toast.anchor_right = 0.5
	_toast.offset_top = 14
	_toast.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_toast.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toast_label = UI.make_label("", "body", tk)
	_toast_label.autowrap_mode = TextServer.AUTOWRAP_OFF
	_toast.add_child(_toast_label)
	add_child(_toast)


func _apply_toast() -> void:
	if _toast == null:
		return
	var tone := _feedback_tone if _feedback_tone != "" else "neutral"
	_toast.visible = _feedback_text != ""
	_toast.add_theme_stylebox_override("panel", UI.make_style("pill_" + tone, _tk()))
	_toast_label.text = _feedback_text
	var key := {"success": "success", "warning": "warning", "danger": "danger"}.get(tone, "ink") as String
	_toast_label.add_theme_color_override("font_color", _tk()[key] as Color)


# ------------------------------------------------------------------ OS badge (shared with the OS gate)
class OsBadge extends Control:
	var skin: String = "windows"
	var tint: Color = Color(0.2, 0.4, 0.9)

	func _init() -> void:
		custom_minimum_size = Vector2(72, 72)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var r := Rect2(Vector2.ZERO, size)
		var sb := StyleBoxFlat.new()
		sb.bg_color = tint
		sb.set_corner_radius_all(20)
		sb.anti_aliasing = true
		draw_style_box(sb, r)
		var c := r.get_center()
		var w := Color.WHITE
		match skin:
			"windows":
				for ix in [0, 1]:
					for iy in [0, 1]:
						draw_rect(Rect2(c + Vector2(-17 + ix * 18.0, -17 + iy * 18.0), Vector2(16, 16)), w)
			"ios":
				for ix in [0, 1]:
					for iy in [0, 1]:
						var q := StyleBoxFlat.new()
						q.bg_color = w
						q.set_corner_radius_all(6)
						q.anti_aliasing = true
						draw_style_box(q, Rect2(c + Vector2(-17 + ix * 18.0, -17 + iy * 18.0), Vector2(16, 16)))
			_:
				draw_arc(c + Vector2(0, 6), 20, PI, TAU, 28, w, 5.0, true)
				draw_line(c + Vector2(-20, 6), c + Vector2(20, 6), w, 5.0, true)
				draw_circle(c + Vector2(-8, -2), 3, tint)
				draw_circle(c + Vector2(8, -2), 3, tint)
