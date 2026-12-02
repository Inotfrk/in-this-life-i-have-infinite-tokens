extends Control
## 装机工坊 / PC BUILDER —— apps/pc-builder 网页原型的 Godot 迁移版。
##
## 交互链路（每一步都跟真机对齐）：
## 1. 按住部件卡片拖动 → 部件跟着鼠标在机箱里飘，**不会直接飞到插槽里**；
## 2. 靠近安装位到容差以内、朝向也对，才显示绿色可装；否则松手就是掉件（有物理）；
## 3. 装错方向：CPU / 内存 / 显卡 / M.2 有防呆，直接塞不进去；散热器和电源装得上但温度遭罪；
## 4. 装完 CPU 先涂硅脂，再压散热器——覆盖率直接决定温度。
##
## 逻辑与表现分离：数据 / 判定在 pc_*.gd 里，这里只做 UI、3D 编排与输入。

const TUTORIAL_KEY := "pcbuilder.pasteTutorialDone"

# ---------------------------------------------------------------- 版面常量
const LEFT_W := 236
const RIGHT_W := 272

const PAGE_BG := Color("#efebe2")
const CARD_BG := Color("#fffdf8")
const CARD_LINE := Color("#e3ddcf")
const INK := Color("#22333b")
const INK_SOFT := Color("#4b5d63")
const INK_DIM := Color("#8b8578")
const ACCENT := Color("#c9902b")
const OK_GREEN := Color("#3f9e6b")
const BAD_RED := Color("#c4554f")

const DARK_CHIP := Color(0.09, 0.11, 0.13, 0.88)
const DARK_CHIP_LINE := Color("#333a44")
const DARK_TEXT := Color("#e7ebf2")

# ---------------------------------------------------------------- 状态
var _installed: Dictionary = {}      # category -> {part, node, degrees}
var _loose: Array = []               # [{body, node, center, bounds}]
var _selected := ""
var _vendor := ""
var _paste: Dictionary = {}
var _paste_pattern := "dot"
var _paste_amount := PcPaste.IDEAL_ML
var _boot: Dictionary = {}
var _carry: Dictionary = {}
var _grab: Dictionary = {}
var _anim: Dictionary = {}
var _cinema := false
var _cinema_index := 0
var _cinema_clock := 0.0
var _toast_text := ""
var _toast_left := 0.0
var _hint_default := "把「机箱」拖进来开始装机"
var _tutorial := PcTutorial.State.new()
var _fps_frames := 0
var _fps_time := 0.0
var _fps_value := 0

# 3D
var _sub: SubViewportContainer
var _viewport: SubViewport
var _world: Node3D
var _rig: OrbitRig
var _ghosts: Dictionary = {}         # category -> Array[Node3D]
var _guide: MeshInstance3D
var _guide_mat: StandardMaterial3D
var _guide_ring: Node3D
var _selection_box: Node3D
var _organs: Node3D                  # 机箱 / 部件与散件的父节点

# UI
var _left_scroll: ScrollContainer
var _left_list: VBoxContainer
var _filters: HFlowContainer
var _right_col: VBoxContainer
var _paste_card: VBoxContainer
var _detail_card: VBoxContainer
var _thermal_card: VBoxContainer
var _score_card: VBoxContainer
var _bom_card: VBoxContainer
var _left_card: PanelContainer
var _hint_panel: PanelContainer
var _hint_label: Label
var _hud_panel: PanelContainer
var _hud_label: Label
var _fps_label: Label
var _quick_label: Label
var _aim: Panel
var _tutorial_panel: PanelContainer
var _tutorial_title: Label
var _tutorial_body: Label
var _tutorial_tip: Label
var _tutorial_dots: HBoxContainer
var _tutorial_progress: Label
var _tutorial_next: Button
var _tutorial_prev: Button
var _menu_panel: PanelContainer
var _menu_title: Label
var _menu_category := ""
var _cinema_btn: Button

# ---------------------------------------------------------------- 生命周期

func _ready() -> void:
	UIKit.apply_theme(self)
	_build_ui()
	_build_world()
	_build_ghosts()
	_refresh()
	_handle_dev_args()
	if DisplayServer.get_name() == "headless":
		print("pc_builder: headless smoke ok")

## 开发 / 截图用：PCB_DEV=autofill,tutorial（或命令行追加同名参数），对应原型的 ?autofill=1 等参数
func _handle_dev_args() -> void:
	var flags: Array = []
	for raw in OS.get_cmdline_user_args():
		flags.append(String(raw))
	for raw in OS.get_environment("PCB_DEV").split(",", false):
		flags.append(String(raw).strip_edges())
	var want_autofill := false
	var want_cinema := false
	var want_tutorial := false
	var want_clean := false
	var want_carry := false
	for raw in flags:
		match String(raw):
			"autofill":
				want_autofill = true
			"cinema":
				want_cinema = true
			"tutorial":
				want_tutorial = true
			"clean":
				want_clean = true
			"carry":
				want_carry = true
	if want_autofill:
		_auto_fill()
	if want_clean:
		_close_tutorial(false)
	if want_carry:
		_demo_carry()
	if want_tutorial:
		_open_tutorial(0)
	if want_cinema:
		_start_cinema()

## 截图 / 调试用：把一块显卡「拿在手上」悬在插槽前，看幽灵框与引导线
func _demo_carry() -> void:
	var part := PcCatalog.part_by_id("gpu-nvidia-4070tis")
	if part.is_empty():
		return
	_start_carry(part)
	if _carry.is_empty():
		return
	_carry["moved"] = true
	_demo_carry_locked = true
	var node: Node3D = _carry["node"]
	node.position = PcLayout.mount_point("gpu") + Vector3(-6.0, 7.0, 9.0)
	_carry["distance"] = _carry_distance()
	var verdict := _seat("gpu", 0.0, float(_carry["distance"]), part)
	_carry["verdict"] = verdict
	_tint_ghosts("gpu", _verdict_color(verdict), bool(verdict.get("ok", false)))
	_update_guide("gpu", _verdict_color(verdict))
	_hud_label.text = "0° · 风扇朝下 · 还差 %.1fcm" % float(_carry["distance"])
	_hud_label.add_theme_color_override("font_color", Color("#f0d79a"))

func _process(delta: float) -> void:
	_step_loose(delta)
	_step_anim(delta)
	_step_cinema(delta)
	_step_toast(delta)
	_count_fps(delta)

# ================================================================ UI 搭建

func _build_ui() -> void:
	var bg := ColorRect.new()
	bg.color = PAGE_BG
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)

	var root := VBoxContainer.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_theme_constant_override("separation", 0)
	add_child(root)
	root.add_child(_build_header())

	var body := HBoxContainer.new()
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 0)
	root.add_child(body)
	body.add_child(_build_left())
	body.add_child(_build_center())
	body.add_child(_build_right())

func _build_header() -> Control:
	var p := PanelContainer.new()
	p.custom_minimum_size = Vector2(0, 56)
	p.add_theme_stylebox_override("panel", UIKit.box(Color("#f7f4ec"), 0, CARD_LINE, 0, 10))
	var row := UIKit.hbox(p, 10)

	var logo := UIKit.panel(row, INK, 10, Color(0, 0, 0, 0), 7)
	logo.custom_minimum_size = Vector2(34, 34)
	var logo_label := UIKit.label(logo, "◈", 18, Color("#f7f0e0"))
	logo_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER

	var titles := UIKit.vbox(row, 0)
	var title_row := UIKit.hbox(titles, 8)
	UIKit.label(title_row, "装机工作台", 19, INK)
	var chip := UIKit.chip(title_row, "交互原型", Color("#8a6d2f"), Color("#f6e9c9"))
	chip.custom_minimum_size = Vector2(0, 20)
	UIKit.label(titles, "拖拽部件到插槽附近 · 按住机箱里的部件可拖动/移出 · R 旋转 · 滚轮缩放", 10, INK_DIM)

	UIKit.spacer(row, 0, true)

	_fps_label = UIKit.label(row, "— fps", 12, INK_SOFT)
	_quick_label = UIKit.label(row, "¥0 · 预估 0W", 13, INK)
	var back := UIKit.button(row, "← 返回首页", "paper", 13)
	back.custom_minimum_size = Vector2(0, 30)
	back.pressed.connect(func() -> void: Router.home())
	return p

func _build_left() -> Control:
	var wrap := MarginContainer.new()
	wrap.custom_minimum_size = Vector2(LEFT_W, 0)
	wrap.add_theme_constant_override("margin_left", 12)
	wrap.add_theme_constant_override("margin_right", 12)
	wrap.add_theme_constant_override("margin_top", 12)
	wrap.add_theme_constant_override("margin_bottom", 12)

	var col := UIKit.vbox(wrap, 8)

	var head := UIKit.hbox(col, 6)
	UIKit.label(head, "硬件部件库", 15, INK)
	UIKit.spacer(head, 0, true)
	UIKit.label(head, "01 / LIBRARY", 10, INK_DIM)

	UIKit.label(col, "选厂商后把部件拖进机箱；装好的可以再拖出来。", 11, INK_SOFT, true)
	UIKit.label(col, "缺前置条件也能放，只是标成「未生效」。", 11, INK_DIM, true)

	_filters = HFlowContainer.new()
	_filters.add_theme_constant_override("h_separation", 5)
	_filters.add_theme_constant_override("v_separation", 5)
	col.add_child(_filters)

	_left_card = UIKit.panel(col, CARD_BG, 12, CARD_LINE, 8)
	_left_card.size_flags_vertical = Control.SIZE_EXPAND_FILL

	_left_scroll = ScrollContainer.new()
	_left_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_left_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_left_card.add_child(_left_scroll)
	_left_list = UIKit.vbox(_left_scroll, 8)
	_left_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return wrap

func _build_center() -> Control:
	var holder := PanelContainer.new()
	holder.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	holder.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var sb := UIKit.box(Color("#0a0b0d"), 0, Color(0, 0, 0, 0), 0, 0)
	holder.add_theme_stylebox_override("panel", sb)

	_sub = SubViewportContainer.new()
	_sub.stretch = true
	_sub.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_sub.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_sub.mouse_filter = Control.MOUSE_FILTER_STOP
	holder.add_child(_sub)

	_viewport = SubViewport.new()
	_viewport.own_world_3d = true
	_viewport.transparent_bg = false
	_viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	_viewport.msaa_3d = Viewport.MSAA_2X
	_sub.add_child(_viewport)

	_world = Node3D.new()
	_world.name = "World"
	_viewport.add_child(_world)

	# --- 覆盖层（都在 holder 里，跟着视口缩放） ---
	var overlay := Control.new()
	overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(overlay)

	# 顶部：视图标题 + 工具栏（窄窗口自动换行，不会顶出视口）
	var top := VBoxContainer.new()
	top.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	top.offset_left = 12
	top.offset_right = -12
	top.offset_top = 10
	top.offset_bottom = 86
	top.add_theme_constant_override("separation", 8)
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	overlay.add_child(top)

	var row1 := UIKit.hbox(top, 8)
	row1.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UIKit.chip(row1, "● 装配视图  REALTIME 3D", Color("#cfe3d6"), Color(0.07, 0.09, 0.11, 0.72))
	UIKit.spacer(row1, 0, true)
	UIKit.label(row1, "左键转视角 · 滚轮缩放", 10, Color("#7d8794"))

	var toolbar := HFlowContainer.new()
	toolbar.alignment = FlowContainer.ALIGNMENT_END
	toolbar.add_theme_constant_override("h_separation", 6)
	toolbar.add_theme_constant_override("v_separation", 6)
	top.add_child(toolbar)
	var t_buttons := [
		["硅脂教程", func() -> void: _toggle_tutorial()],
		["旋转", func() -> void: _rotate_carry(90)],
		["重置视角", func() -> void: _reset_view()],
		["电影环绕", func() -> void: _toggle_cinema()],
		["清空配置", func() -> void: _clear_all()],
		["开机自检", func() -> void: _run_boot()],
		["＋ 示例装机", func() -> void: _auto_fill()],
	]
	for item in t_buttons:
		var b := _dark_chip(toolbar, String(item[0]), String(item[0]).begins_with("＋"))
		b.pressed.connect(item[1] as Callable)
		if String(item[0]) == "电影环绕":
			_cinema_btn = b

	_hud_panel = UIKit.panel(overlay, Color(0.08, 0.1, 0.12, 0.82), 10, Color("#3a424e"), 8)
	_hud_panel.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	_hud_panel.position = Vector2(-150, -96)
	_hud_panel.custom_minimum_size = Vector2(300, 28)
	_hud_panel.visible = false
	_hud_label = UIKit.label(_hud_panel, "", 12, DARK_TEXT)
	_hud_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER

	_aim = Panel.new()
	_aim.custom_minimum_size = Vector2(12, 12)
	_aim.size = Vector2(12, 12)
	_aim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_aim.visible = false
	var aim_sb := StyleBoxFlat.new()
	aim_sb.bg_color = Color(0, 0, 0, 0)
	aim_sb.set_border_width_all(2)
	aim_sb.border_color = Color("#4ade80")
	aim_sb.corner_radius_top_left = 6
	aim_sb.corner_radius_top_right = 6
	aim_sb.corner_radius_bottom_left = 6
	aim_sb.corner_radius_bottom_right = 6
	_aim.add_theme_stylebox_override("panel", aim_sb)
	overlay.add_child(_aim)

	_hint_panel = UIKit.panel(overlay, Color(0.08, 0.1, 0.12, 0.86), 10, Color("#3a424e"), 9)
	_hint_panel.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	_hint_panel.position = Vector2(14, -48)
	_hint_panel.custom_minimum_size = Vector2(0, 30)
	_hint_label = UIKit.label(_hint_panel, _hint_default, 12, DARK_TEXT)

	_build_tutorial(overlay)
	_build_menu(overlay)

	# 视口输入
	_sub.gui_input.connect(_on_viewport_gui_input)
	return holder

func _build_right() -> Control:
	var wrap := MarginContainer.new()
	wrap.custom_minimum_size = Vector2(RIGHT_W, 0)
	wrap.add_theme_constant_override("margin_left", 10)
	wrap.add_theme_constant_override("margin_right", 12)
	wrap.add_theme_constant_override("margin_top", 12)
	wrap.add_theme_constant_override("margin_bottom", 12)

	var col := UIKit.vbox(wrap, 8)
	var head := UIKit.hbox(col, 6)
	UIKit.label(head, "配置概览", 15, INK)
	UIKit.spacer(head, 0, true)
	UIKit.label(head, "02 / INSPECTOR", 10, INK_DIM)

	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	col.add_child(scroll)
	_right_col = UIKit.vbox(scroll, 8)
	_right_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return wrap

func _build_tutorial(overlay: Control) -> void:
	_tutorial_panel = UIKit.panel(overlay, Color(0.055, 0.065, 0.08, 0.97), 14, Color("#c9902b"), 14)
	_tutorial_panel.anchor_left = 0.5
	_tutorial_panel.anchor_right = 0.5
	_tutorial_panel.anchor_top = 1.0
	_tutorial_panel.anchor_bottom = 1.0
	_tutorial_panel.offset_left = -215
	_tutorial_panel.offset_right = 215
	_tutorial_panel.offset_top = -232
	_tutorial_panel.offset_bottom = -14
	_tutorial_panel.visible = false

	var col := UIKit.vbox(_tutorial_panel, 8)
	var head := UIKit.hbox(col, 8)
	UIKit.label(head, "🎓 硅脂教程", 11, Color("#e0c382"))
	_tutorial_progress = UIKit.label(head, "", 11, Color("#8a94a2"))
	_tutorial_progress.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_tutorial_progress.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var close := UIKit.button(head, "✕", "ghost", 12)
	close.custom_minimum_size = Vector2(26, 22)
	close.pressed.connect(func() -> void: _close_tutorial(false))

	_tutorial_title = UIKit.label(col, "", 16, DARK_TEXT)
	_tutorial_body = UIKit.label(col, "", 12, Color("#c6cedb"), true)
	_tutorial_body.custom_minimum_size = Vector2(0, 46)
	_tutorial_tip = UIKit.label(col, "", 11, Color("#d8b06a"), true)

	var dots := UIKit.hbox(col, 5)
	_tutorial_dots = dots

	var actions := UIKit.hbox(col, 8)
	_tutorial_prev = UIKit.button(actions, "上一步", "solid", 12)
	_tutorial_prev.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_tutorial_prev.pressed.connect(func() -> void: _goto_step(_tutorial.index - 1))
	_tutorial_next = UIKit.button(actions, "下一步", "gold", 12)
	_tutorial_next.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_tutorial_next.pressed.connect(func() -> void: _tutorial_next_step())

func _build_menu(overlay: Control) -> void:
	_menu_panel = UIKit.panel(overlay, Color(0.07, 0.08, 0.1, 0.97), 10, Color("#3a424e"), 8)
	_menu_panel.custom_minimum_size = Vector2(168, 0)
	_menu_panel.visible = false
	var col := UIKit.vbox(_menu_panel, 5)
	_menu_title = UIKit.label(col, "", 10, Color("#8a94a2"), true)
	UIKit.hline(col, Color("#2b313b"))
	var grab_btn := UIKit.button(col, "⊙ 拿起移动", "solid", 12)
	grab_btn.pressed.connect(func() -> void: _menu_action("grab"))
	var remove_btn := UIKit.button(col, "⌫ 拆下", "solid", 12)
	remove_btn.pressed.connect(func() -> void: _menu_action("remove"))
	var cancel_btn := UIKit.button(col, "✕ 取消", "solid", 12)
	cancel_btn.pressed.connect(func() -> void: _hide_menu())

# ================================================================ 3D 世界

func _build_world() -> void:
	_rig = PcScene.build(_world)
	_rig.enabled = false   # 视角由本脚本转发（和拖拽互斥）

	_organs = Node3D.new()
	_organs.name = "Organs"
	_world.add_child(_organs)

	# 引导虚线：从部件连到它要去的安装位
	_guide = MeshInstance3D.new()
	_guide.name = "Guide"
	_guide.mesh = ImmediateMesh.new()
	_guide_mat = StandardMaterial3D.new()
	_guide_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_guide_mat.albedo_color = Color("#4ade80")
	_guide_mat.no_depth_test = true
	_guide.top_level = true
	_world.add_child(_guide)
	_guide.visible = false

	_guide_ring = MeshKit.group(_world, "GuideRing")
	_guide_ring_mat = StandardMaterial3D.new()
	_guide_ring_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_guide_ring_mat.albedo_color = Color("#4ade80")
	_guide_ring_mat.no_depth_test = true
	MeshKit.ring(_guide_ring, 1.4, 0.1, _guide_ring_mat, Vector3.ZERO, Vector3(0, 0, 90), 20)
	_guide_ring.visible = false

func _build_ghosts() -> void:
	for cat in PcCatalog.CATEGORIES:
		var id := String(cat["id"])
		var size: Vector3 = PcLayout.MOUNTS[id]["size"]
		var list: Array = []
		if id == "ram":
			for z in PcLayout.MOUNTS["ram"]["slots"]:
				var g := PcModels.make_ghost(size)
				g.position = Vector3(
					float(PcLayout.BOARD["x"]),
					float(PcLayout.BOARD["y1"]) - float(PcLayout.BOARD_FEATURES["dimm"]["length"]) + 6.6,
					float(z))
				_organs.add_child(g)
				g.visible = false
				list.append(g)
		else:
			var g := PcModels.make_ghost(size)
			g.position = PcLayout.mount_point(id) if id != "case" else Vector3(0, float(PcLayout.CASE["height"]) / 2.0, 0)
			_organs.add_child(g)
			g.visible = false
			list.append(g)
		_ghosts[id] = list

# ================================================================ 左栏：部件库

func _render_filters() -> void:
	_clear(_filters)
	var all := _chip_button(_filters, "全部厂商", _vendor == "")
	all.pressed.connect(func() -> void:
		_vendor = ""
		_render_filters()
		_render_parts())
	for vendor in PcCatalog.used_vendors():
		var b := _chip_button(_filters, String(vendor), _vendor == String(vendor))
		b.pressed.connect(func() -> void:
			_vendor = "" if _vendor == String(vendor) else String(vendor)
			_render_filters()
			_render_parts())

func _chip_button(parent: Node, text: String, active: bool) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 11)
	b.custom_minimum_size = Vector2(0, 24)
	if active:
		b.add_theme_stylebox_override("normal", UIKit.box(INK, 999, Color(0, 0, 0, 0), 0, 7))
		b.add_theme_stylebox_override("hover", UIKit.box(INK, 999, Color(0, 0, 0, 0), 0, 7))
		b.add_theme_color_override("font_color", Color("#f7f0e0"))
		b.add_theme_color_override("font_hover_color", Color("#f7f0e0"))
	else:
		b.add_theme_stylebox_override("normal", UIKit.box(Color("#fbf8f0"), 999, CARD_LINE, 1, 7))
		b.add_theme_stylebox_override("hover", UIKit.box(Color("#ffffff"), 999, ACCENT, 1, 7))
		b.add_theme_color_override("font_color", INK_SOFT)
		b.add_theme_color_override("font_hover_color", INK)
	parent.add_child(b)
	return b

func _render_parts() -> void:
	var keep := _left_scroll.scroll_vertical if _left_scroll else 0
	_clear(_left_list)
	for cat in PcCatalog.CATEGORIES:
		var id := String(cat["id"])
		var list: Array = []
		for part in PcCatalog.PARTS:
			if String(part["category"]) != id:
				continue
			if _vendor != "" and String(part["vendor"]) != _vendor:
				continue
			list.append(part)
		if list.is_empty():
			continue

		var head := UIKit.hbox(_left_list, 6)
		head.add_theme_constant_override("separation", 6)
		var dot := ColorRect.new()
		dot.color = PcCatalog.tint_of(id)
		dot.custom_minimum_size = Vector2(8, 8)
		dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		head.add_child(dot)
		UIKit.label(head, String(cat["label"]), 12, INK)
		UIKit.spacer(head, 0, true)
		UIKit.label(head, str(list.size()), 10, INK_DIM)

		for part in list:
			_left_list.add_child(_part_card(part))
	if _left_scroll:
		_left_scroll.scroll_vertical = keep

func _part_card(part: Dictionary) -> Control:
	var category := String(part["category"])
	var installed_entry: Dictionary = _installed.get(category, {})
	var is_installed := not installed_entry.is_empty() and String(installed_entry["part"]["id"]) == String(part["id"])
	var blocked := _prerequisite_of(category) if is_installed else ""

	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(0, 52)
	b.tooltip_text = String(part["summary"])
	var normal_bg := Color("#fdf8ea") if is_installed else Color("#ffffff")
	b.add_theme_stylebox_override("normal", UIKit.box(normal_bg, 9, CARD_LINE, 1, 0))
	b.add_theme_stylebox_override("hover", UIKit.box(Color("#ffffff"), 9, ACCENT, 1, 0))
	b.add_theme_stylebox_override("pressed", UIKit.box(Color("#f4eddc"), 9, ACCENT, 1, 0))

	var pad := MarginContainer.new()
	pad.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	pad.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pad.add_theme_constant_override("margin_left", 9)
	pad.add_theme_constant_override("margin_right", 8)
	pad.add_theme_constant_override("margin_top", 6)
	pad.add_theme_constant_override("margin_bottom", 6)
	b.add_child(pad)
	var col := UIKit.vbox(pad, 2)
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE

	var name_label := UIKit.label(col, String(part["name"]), 12, INK)
	name_label.clip_text = true
	name_label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	name_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var meta_row := UIKit.hbox(col, 5)
	meta_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var meta := UIKit.label(meta_row, "%s · %s" % [part["vendor"], PcCatalog.money(int(part["price"]))], 10, INK_DIM)
	meta.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	meta.clip_text = true
	meta.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	meta.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if is_installed:
		var badge := UIKit.chip(meta_row, "未生效" if blocked != "" else "已装",
			Color("#8a6d2f") if blocked != "" else Color("#2f7a58"),
			Color("#f1e6c8") if blocked != "" else Color("#dff0e6"))
		badge.mouse_filter = Control.MOUSE_FILTER_IGNORE

	b.button_down.connect(func() -> void: _start_carry(part))
	return b

# ================================================================ 右栏：检视器

func _card(parent: Node, title: String, hint: String = "") -> VBoxContainer:
	var p := UIKit.panel(parent, CARD_BG, 12, CARD_LINE, 11)
	p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var v := UIKit.vbox(p, 7)
	var head := UIKit.hbox(v, 6)
	UIKit.label(head, title, 13, INK)
	if hint != "":
		var h := UIKit.label(head, hint, 9, INK_DIM)
		h.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	return v

func _render_detail() -> void:
	var entry: Dictionary = _installed.get(_selected, {})
	if _selected == "" or entry.is_empty():
		_detail_card = _card(_right_col, "部件详情")
		UIKit.label(_detail_card, "点一下机箱里的部件，或者从左边拖一个进来。", 11, INK_DIM, true)
		return
	var part: Dictionary = entry["part"]
	var info := PcAssembly.orientation_info(String(part["category"]), float(entry["degrees"]))
	_detail_card = _card(_right_col, "部件详情", PcCatalog.label_of(String(part["category"])))
	UIKit.label(_detail_card, String(part["name"]), 13, INK, true)
	UIKit.label(_detail_card, "%s · %s · %s" % [
		part["vendor"], PcCatalog.label_of(String(part["category"])), PcCatalog.money(int(part["price"]))],
		10, INK_DIM, true)
	UIKit.label(_detail_card, String(part["summary"]), 11, INK_SOFT, true)

	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 8)
	grid.add_theme_constant_override("v_separation", 3)
	_detail_card.add_child(grid)
	for key in part["specs"]:
		var k := UIKit.label(grid, String(key), 10, INK_DIM)
		k.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var v := UIKit.label(grid, String(part["specs"][key]), 10, INK)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	UIKit.hline(_detail_card, CARD_LINE)

	var note := UIKit.panel(_detail_card, Color("#faf3e2"), 8, Color("#eddfbc"), 7)
	UIKit.label(note, "安装朝向：%s%s" % [info["label"], (" · " + String(info["note"])) if String(info["note"]) != "" else ""], 10, Color("#7a5c23"), true)

	var blocked := _prerequisite_of(String(part["category"]))
	if blocked != "":
		var idle := UIKit.panel(_detail_card, Color("#fbeeea"), 8, Color("#eccfc9"), 7)
		UIKit.label(idle, "未生效：%s" % blocked, 10, BAD_RED, true)
	if String(part["category"]) == "cooler" or String(part["category"]) == "cpu":
		var paste_text := "还没涂硅脂"
		if not _paste.is_empty():
			paste_text = "硅脂覆盖率 %d%% · %s" % [
				int(round(float(_paste["coverage"]) * 100.0)),
				"已压开" if bool(_paste.get("pressed", false)) else "还没压开"]
		var paste_note := UIKit.panel(_detail_card, Color("#eef4f3"), 8, Color("#cfe0dd"), 7)
		UIKit.label(paste_note, paste_text, 10, INK_SOFT, true)

	UIKit.label(_detail_card, "按住它就能拖出来重新摆；拖到别处松手 = 放回部件库（Delete 同效）。", 10, INK_DIM, true)
	var remove := UIKit.button(_detail_card, "↩ 拆下这个部件", "danger", 11)
	remove.custom_minimum_size = Vector2(0, 28)
	remove.pressed.connect(func() -> void: _remove_category(String(part["category"])))

func _render_paste() -> void:
	_paste_card = _card(_right_col, "硅脂", "PASTE")
	var has_cpu := _installed.has("cpu")
	if not has_cpu:
		UIKit.label(_paste_card, "先装 CPU，才有顶盖可以涂。", 11, INK_DIM, true)
		var help := UIKit.button(_paste_card, "🎓 先看看怎么装 CPU / 涂硅脂", "paper", 11)
		help.pressed.connect(func() -> void: _open_tutorial())
		return

	var row := UIKit.hbox(_paste_card, 4)
	row.set_meta("tutorial_target", "pastePatterns")
	for pattern in PcPaste.PATTERNS:
		var id := String(pattern["id"])
		var b := Button.new()
		b.text = String(pattern["label"])
		b.tooltip_text = String(pattern["hint"])
		b.focus_mode = Control.FOCUS_NONE
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.custom_minimum_size = Vector2(0, 26)
		b.add_theme_font_size_override("font_size", 11)
		if _paste_pattern == id:
			b.add_theme_stylebox_override("normal", UIKit.box(INK, 8, Color(0, 0, 0, 0), 0, 5))
			b.add_theme_stylebox_override("hover", UIKit.box(INK, 8, Color(0, 0, 0, 0), 0, 5))
			b.add_theme_color_override("font_color", Color("#f7f0e0"))
			b.add_theme_color_override("font_hover_color", Color("#f7f0e0"))
		else:
			b.add_theme_stylebox_override("normal", UIKit.box(Color("#fbf8f0"), 8, CARD_LINE, 1, 5))
			b.add_theme_stylebox_override("hover", UIKit.box(Color("#ffffff"), 8, ACCENT, 1, 5))
			b.add_theme_color_override("font_color", INK_SOFT)
		b.pressed.connect(func() -> void:
			_paste_pattern = id
			_tutorial.pattern_chosen = true
			_refresh())
		row.add_child(b)

	var amount_row := UIKit.hbox(_paste_card, 6)
	amount_row.set_meta("tutorial_target", "pasteAmountRow")
	UIKit.label(amount_row, "用量", 10, INK_DIM)
	var slider := HSlider.new()
	slider.min_value = 2
	slider.max_value = 30
	slider.step = 1
	slider.value = round(float(_paste_amount) * 100.0)
	slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	slider.custom_minimum_size = Vector2(0, 18)
	slider.focus_mode = Control.FOCUS_NONE
	amount_row.add_child(slider)
	var amount_label := UIKit.label(amount_row, PcPaste.ml_to_ul_text(_paste_amount), 10, INK)
	amount_label.custom_minimum_size = Vector2(46, 0)
	amount_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	slider.value_changed.connect(func(value: float) -> void:
		_paste_amount = PcPaste.slider_to_ml(int(value))
		_tutorial.amount_chosen = true
		amount_label.text = PcPaste.ml_to_ul_text(_paste_amount)
		if _tutorial.open:
			_render_tutorial())

	var actions := UIKit.hbox(_paste_card, 6)
	actions.set_meta("tutorial_target", "btnPaste")
	var apply_btn := UIKit.button(actions, "涂上", "solid", 11)
	apply_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	apply_btn.custom_minimum_size = Vector2(0, 28)
	apply_btn.pressed.connect(func() -> void: _apply_paste_now(_paste_pattern, _paste_amount))
	var wipe_btn := UIKit.button(actions, "擦干净", "paper", 11)
	wipe_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	wipe_btn.custom_minimum_size = Vector2(0, 28)
	wipe_btn.pressed.connect(func() -> void: _wipe_paste())

	if not _paste.is_empty():
		var stats := UIKit.hbox(_paste_card, 4)
		stats.set_meta("tutorial_target", "pasteStats")
		var quality_color := BAD_RED if String(_paste["quality"]) == "poor" else (OK_GREEN if String(_paste["quality"]) == "good" else Color("#b58a2f"))
		for spec in [
			["%d%%" % int(round(float(_paste["coverage"]) * 100.0)), "覆盖率"],
			["%d" % int(round(float(_paste["amount"]) * 1000.0)), "μl 用量"],
			["+%.1f" % float(_paste["penaltyC"]), "°C 惩罚"],
		]:
			var cell := UIKit.panel(stats, Color("#f7f3e9"), 8, CARD_LINE, 5)
			cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			var v := UIKit.vbox(cell, 0)
			var big := UIKit.label(v, String(spec[0]), 13, quality_color)
			big.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			var small := UIKit.label(v, String(spec[1]), 9, INK_DIM)
			small.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var note_text := "%s · %s" % ["已经压开" if bool(_paste.get("pressed", false)) else "还没压", _paste["patternLabel"]]
		var notes: Array = _paste.get("notes", [])
		if not notes.is_empty():
			note_text += " · " + String(notes[0]["text"])
		var note := UIKit.label(_paste_card, note_text, 10, BAD_RED if String(_paste["quality"]) == "poor" else INK_SOFT, true)
		note.set_meta("tutorial_target", "pasteStats")

	var help2 := UIKit.button(_paste_card, "🎓 六步学会涂硅脂", "paper", 11)
	help2.pressed.connect(func() -> void: _open_tutorial())

	# 第一次装好 CPU 时自动把教程推到面前（看过一次就不再打扰）
	if not _tutorial_seen() and not _tutorial.open and not _tutorial.auto_shown:
		_tutorial.auto_shown = true
		_open_tutorial(0)

func _render_thermal() -> void:
	var parts := _effective_parts()
	var report := PcAssembly.thermal_report({
		"parts": parts, "paste": _paste, "orientations": _orientations()})
	_thermal_card = _card(_right_col, "温度与风道", "THERMAL")

	var grid := UIKit.hbox(_thermal_card, 6)
	for spec in [["CPU ℃", int(report["cpuTemp"])], ["显卡 ℃", int(report["gpuTemp"])]]:
		var temp := int(spec[1])
		var color := INK_DIM
		if temp >= 0:
			color = BAD_RED if temp >= 90 else (Color("#b58a2f") if temp >= 75 else OK_GREEN)
		var cell := UIKit.panel(grid, Color("#f7f3e9"), 8, CARD_LINE, 7)
		cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var v := UIKit.vbox(cell, 2)
		var big := UIKit.label(v, "—" if temp < 0 else str(temp), 22, color)
		big.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var small := UIKit.label(v, String(spec[0]), 9, INK_DIM)
		small.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var bar := UIKit.progress(v, color, 4)
		bar.max_value = 100
		bar.value = clampi(temp, 0, 100)

	var list := UIKit.vbox(_thermal_card, 3)
	for issue in report["issues"]:
		var level := String(issue["level"])
		UIKit.label(list, ("✕ " if level == "error" else "! ") + String(issue["text"]), 10,
			BAD_RED if level == "error" else Color("#a97a20"), true)
	if not _boot.is_empty():
		for e in _boot.get("errors", []):
			UIKit.label(list, "✕ " + String(e["text"]), 10, BAD_RED, true)
		for w in _boot.get("warnings", []):
			UIKit.label(list, "! " + String(w["text"]), 10, Color("#a97a20"), true)
		if bool(_boot.get("ok", false)):
			UIKit.label(list, "✓ 自检通过，可以点亮开机", 10, OK_GREEN, true)

func _render_score() -> void:
	var parts := _effective_parts()
	var score := PcPerf.score_build(parts)
	var issues := PcCompat.check_compatibility(parts)
	_score_card = _card(_right_col, "综合评估", "SCORE")

	var top := UIKit.hbox(_score_card, 8)
	var big := UIKit.label(top, str(score["total"]), 30, INK)
	big.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var tier := UIKit.label(top, "%s\n游戏 %d / 生产力 %d" % [score["tier"], score["gaming"], score["productivity"]], 10, INK_SOFT, true)
	tier.size_flags_vertical = Control.SIZE_SHRINK_CENTER

	for spec in [
		["CPU", int(score["cpu"]), Color("#c9902b")],
		["显卡", int(score["gpu"]), Color("#c4554f")],
		["内存", int(score["memory"]), Color("#7c6fc4")],
		["硬盘", int(score["storage"]), Color("#2f8f84")],
		["散热", int(score["cooling"]), Color("#4a86b8")],
	]:
		var row := UIKit.hbox(_score_card, 6)
		var label := UIKit.label(row, String(spec[0]), 10, INK_DIM)
		label.custom_minimum_size = Vector2(30, 0)
		var bar := UIKit.progress(row, spec[2], 6)
		bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bar.max_value = 100
		bar.value = int(spec[1])
		var value := UIKit.label(row, str(spec[1]), 10, INK_SOFT)
		value.custom_minimum_size = Vector2(22, 0)
		value.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT

	var fps := UIKit.label(_score_card, "1080p %d fps · 2K %d fps · 整机 %d W" % [
		score["fps"]["fhd"], score["fps"]["qhd"], score["load"]["total"]], 10, INK_SOFT, true)
	fps.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART

	var missing: Array = score["missing"]
	var idle_count := 0
	for category in _installed.keys():
		if not parts.has(category):
			idle_count += 1
	var rows := UIKit.vbox(_score_card, 2)
	for issue in issues:
		var level := String(issue["level"])
		if level == "info":
			continue
		UIKit.label(rows, ("✕ " if level == "error" else "! ") + String(issue["text"]), 10,
			BAD_RED if level == "error" else Color("#a97a20"), true)
	if not missing.is_empty():
		UIKit.label(rows, "还缺：" + "、".join(missing), 10, INK_DIM, true)
	if idle_count > 0:
		UIKit.label(rows, "有 %d 件装上了但未生效（缺前置条件）" % idle_count, 10, Color("#a97a20"), true)
	var all_clear := missing.is_empty() and idle_count == 0
	for issue in issues:
		if String(issue["level"]) != "info":
			all_clear = false
	if all_clear:
		UIKit.label(rows, "所有检查通过，可以开机。", 10, OK_GREEN, true)
	for b in score["bottlenecks"]:
		UIKit.label(rows, "· " + String(b), 10, Color("#a97a20"), true)

func _render_bom() -> void:
	var parts := _installed_parts()
	_bom_card = _card(_right_col, "配置清单", "BOM")
	var total := 0
	var any := false
	for cat in PcCatalog.CATEGORIES:
		var id := String(cat["id"])
		if not parts.has(id):
			continue
		any = true
		var part: Dictionary = parts[id]
		total += int(part["price"])
		var row := UIKit.hbox(_bom_card, 5)
		var cat_label := UIKit.label(row, String(cat["label"]), 10, INK_DIM)
		cat_label.custom_minimum_size = Vector2(30, 0)
		var name := UIKit.label(row, String(part["name"]), 10, INK)
		name.clip_text = true
		name.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var price := UIKit.label(row, PcCatalog.money(int(part["price"])), 10, INK_SOFT)
		price.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	if not any:
		UIKit.label(_bom_card, "还是空的。", 10, INK_DIM)
		return
	UIKit.hline(_bom_card, CARD_LINE)
	var total_row := UIKit.hbox(_bom_card, 6)
	UIKit.label(total_row, "合计", 11, INK)
	UIKit.spacer(total_row, 0, true)
	UIKit.label(total_row, PcCatalog.money(total), 12, INK)

func _refresh() -> void:
	_render_filters()
	_render_parts()
	_clear(_right_col)
	_render_detail()
	_render_paste()
	_render_thermal()
	_render_score()
	_render_bom()
	_render_tutorial()
	_update_selection_box()
	_update_quick_stats()

func _update_quick_stats() -> void:
	var parts := _effective_parts()
	var total := 0
	for category in parts.keys():
		total += int(parts[category]["price"])
	var load := PcPerf.load_estimate(parts)
	_quick_label.text = "%s · 预估 %dW" % [PcCatalog.money(total), int(load["total"])]
	if not _installed.is_empty():
		_hint_panel.visible = _toast_left > 0.0
	else:
		_hint_panel.visible = true
		if _toast_left <= 0.0:
			_hint_label.text = _hint_default

# ================================================================ 工具函数

func _clear(node: Node) -> void:
	if node == null:
		return
	for child in node.get_children():
		node.remove_child(child)
		child.queue_free()

func _free_node(node: Node) -> void:
	if node == null:
		return
	if node.get_parent():
		node.get_parent().remove_child(node)
	node.queue_free()

func _installed_parts() -> Dictionary:
	var out := {}
	for category in _installed.keys():
		out[category] = (_installed[category] as Dictionary)["part"]
	return out

func _installed_record() -> Dictionary:
	var out := {}
	for category in _installed.keys():
		out[category] = {"degrees": float((_installed[category] as Dictionary)["degrees"])}
	return out

func _orientations() -> Dictionary:
	var out := {}
	for category in _installed.keys():
		out[category] = float((_installed[category] as Dictionary)["degrees"])
	return out

## 有没有「起作用」：缺前置条件也能放上去，只是不参与评分。
func _prerequisite_of(category: String) -> String:
	if category == "case":
		return ""
	if not _installed.has("case"):
		return "还没有机箱，暂时不起作用"
	if ["motherboard", "cpu", "ram", "gpu", "storage"].has(category) and not _installed.has("motherboard"):
		return "还没有主板，插不上去，暂时不起作用"
	if category == "cooler" and not _installed.has("cpu"):
		return "还没有 CPU，散热器没得扣"
	return ""

func _effective_parts() -> Dictionary:
	var out := {}
	for category in _installed.keys():
		if _prerequisite_of(String(category)) == "":
			out[category] = (_installed[category] as Dictionary)["part"]
	return out

func _dark_chip(parent: Node, text: String, strong: bool = false) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 11)
	b.custom_minimum_size = Vector2(0, 28)
	if strong:
		b.add_theme_stylebox_override("normal", UIKit.box(Color("#efe7d6"), 8, Color(0, 0, 0, 0), 0, 8))
		b.add_theme_stylebox_override("hover", UIKit.box(Color("#fff8e8"), 8, Color(0, 0, 0, 0), 0, 8))
		b.add_theme_color_override("font_color", Color("#1b1d20"))
		b.add_theme_color_override("font_hover_color", Color("#1b1d20"))
	else:
		b.add_theme_stylebox_override("normal", UIKit.box(DARK_CHIP, 8, DARK_CHIP_LINE, 1, 8))
		b.add_theme_stylebox_override("hover", UIKit.box(Color(0.14, 0.16, 0.19, 0.95), 8, Color("#c9902b"), 1, 8))
		b.add_theme_color_override("font_color", DARK_TEXT)
		b.add_theme_color_override("font_hover_color", Color("#f3d79a"))
	parent.add_child(b)
	return b

func _toast(text: String, color: Color = Color("#f0d79a")) -> void:
	_toast_text = text
	_toast_left = 2.8
	_hint_label.text = text
	_hint_label.add_theme_color_override("font_color", color)
	_hint_panel.visible = true

func _step_toast(delta: float) -> void:
	if _toast_left <= 0.0:
		return
	_toast_left -= delta
	if _toast_left <= 0.0:
		_hint_label.add_theme_color_override("font_color", DARK_TEXT)
		if _installed.is_empty():
			_hint_label.text = _hint_default
		else:
			_hint_panel.visible = false

func _count_fps(delta: float) -> void:
	_fps_frames += 1
	_fps_time += delta
	if _fps_time >= 0.6:
		_fps_value = int(round(float(_fps_frames) / _fps_time))
		_fps_frames = 0
		_fps_time = 0.0
		if _fps_label:
			_fps_label.text = "%d fps" % _fps_value

# ================================================================ 输入

var _press_pos := Vector2.ZERO
var _pressing := false
var _orbiting := false
var _panning := false
var _press_hit := ""
var _press_loose: Dictionary = {}
var _demo_carry_locked := false
var _guide_ring_mat: StandardMaterial3D

func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		match (event as InputEventKey).keycode:
			KEY_R:
				_rotate_carry(90)
			KEY_ESCAPE:
				_hide_menu()
				_stop_cinema()
				_cancel_carry()
			KEY_DELETE, KEY_BACKSPACE:
				if _selected != "":
					_remove_category(_selected)
		return
	if _carry.is_empty():
		return
	if event is InputEventMouseMotion:
		_update_carry()
	elif event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_LEFT and not mb.pressed:
			_finish_carry()

func _on_viewport_gui_input(event: InputEvent) -> void:
	if not _carry.is_empty():
		return
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		match mb.button_index:
			MOUSE_BUTTON_LEFT:
				if mb.pressed:
					_hide_menu()
					if _cinema:
						_stop_cinema()
						return
					_pressing = true
					_press_pos = mb.position
					var hit := _pick_at(mb.position)
					_press_hit = String(hit.get("category", ""))
					_press_loose = hit.get("loose", {})
					_orbiting = _press_hit == ""
					_panning = false
				else:
					_pressing = false
					_orbiting = false
					_panning = false
			MOUSE_BUTTON_MIDDLE:
				_panning = mb.pressed
			MOUSE_BUTTON_RIGHT:
				if mb.pressed:
					_stop_cinema()
					var hit := _pick_at(mb.position)
					_show_menu(hit, mb.position)
			MOUSE_BUTTON_WHEEL_UP:
				if mb.pressed:
					_stop_cinema()
					_rig.zoom_by(1.0 / 1.12)
			MOUSE_BUTTON_WHEEL_DOWN:
				if mb.pressed:
					_stop_cinema()
					_rig.zoom_by(1.12)
	elif event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		if _press_hit != "" or not _press_loose.is_empty():
			if mm.position.distance_to(_press_pos) > 4.0:
				_pressing = false
				if not _press_loose.is_empty():
					_begin_grab_loose(_press_loose)
				else:
					_begin_grab(_press_hit)
				_press_hit = ""
				_press_loose = {}
		elif _orbiting:
			_rig.rotate_by(mm.relative)
		elif _panning:
			_rig.pan_by(mm.relative)

## 鼠标在 3D 视口里的局部坐标（SubViewport 与容器同尺寸，1:1 对应）
func _viewport_local_mouse() -> Vector2:
	var rect := _sub.get_global_rect()
	return get_global_mouse_position() - rect.position

func _pick_at(local_pos: Vector2) -> Dictionary:
	var cam := _rig.camera
	if cam == null:
		return {}
	var origin := cam.project_ray_origin(local_pos)
	var dir := cam.project_ray_normal(local_pos)
	var best: Dictionary = {}
	var best_t := INF
	var case_hit: Dictionary = {}
	var case_t := INF
	for category in _installed.keys():
		var entry: Dictionary = _installed[category]
		var box := PcLayout.world_box(String(category), float(entry["degrees"]), entry["part"])
		if box.is_empty():
			continue
		var t := _ray_box(origin, dir, box)
		if t < 0.0:
			continue
		if String(category) == "case":
			if t < case_t:
				case_t = t
				case_hit = {"category": category}
		elif t < best_t:
			best_t = t
			best = {"category": category}
	for item in _loose:
		var box := _loose_box(item)
		var t := _ray_box(origin, dir, box)
		if t >= 0.0 and t < best_t:
			best_t = t
			best = {"category": "loose", "loose": item}
	if best.is_empty():
		return case_hit
	return best

func _ray_box(origin: Vector3, dir: Vector3, box: Dictionary) -> float:
	var bmin: Vector3 = box["min"]
	var bmax: Vector3 = box["max"]
	var tmin := -INF
	var tmax := INF
	for axis in 3:
		var o: float = [origin.x, origin.y, origin.z][axis]
		var d: float = [dir.x, dir.y, dir.z][axis]
		var lo: float = [bmin.x, bmin.y, bmin.z][axis]
		var hi: float = [bmax.x, bmax.y, bmax.z][axis]
		if absf(d) < 0.00001:
			if o < lo or o > hi:
				return -1.0
			continue
		var t1 := (lo - o) / d
		var t2 := (hi - o) / d
		if t1 > t2:
			var tmp := t1
			t1 = t2
			t2 = tmp
		tmin = maxf(tmin, t1)
		tmax = minf(tmax, t2)
	if tmax < maxf(tmin, 0.0):
		return -1.0
	return maxf(tmin, 0.0)

func _loose_box(item: Dictionary) -> Dictionary:
	var body: Dictionary = item["body"]
	var half := PcPhysics.half_of(body)
	var pos: Vector3 = body["position"]
	return {"min": pos - half, "max": pos + half}

# ================================================================ 拖拽

func _start_carry(part: Dictionary) -> void:
	_cancel_carry()
	var category := String(part["category"])
	var node := PcModels.make_part(part)
	node.position = PcLayout.mount_point(category)
	_organs.add_child(node)
	_carry = {
		"part": part,
		"node": node,
		"degrees": 0.0,
		"distance": INF,
		"verdict": {},
		"moved": false,
		"from_world": false,
		"on_cancel": Callable(),
		"velocity": Vector3.ZERO,
	}
	_hud_panel.visible = true
	_hud_label.text = "0° · 拖到插槽附近"
	_aim.visible = true
	_show_ghosts(category)
	_tint_ghosts(category, Color("#e0a458"), false)
	_update_carry()

func _carry_distance() -> float:
	var part: Dictionary = _carry["part"]
	var category := String(part["category"])
	var node: Node3D = _carry["node"]
	# 机箱只能放在中心，所以它永远算「对准」
	if category == "case":
		return 0.0
	var mount := PcLayout.mount_point(category)
	return Vector2(node.position.y - mount.y, node.position.z - mount.z).length()

func _drag_point(category: String) -> Vector3:
	var cam := _rig.camera
	if cam == null:
		return Vector3.INF
	var local := _viewport_local_mouse()
	var origin := cam.project_ray_origin(local)
	var dir := cam.project_ray_normal(local)
	if category == "case":
		var floor_plane := Plane(Vector3.UP, 0.0)
		var hit = floor_plane.intersects_ray(origin, dir)
		return Vector3.ZERO if hit == null else Vector3(hit.x, 0.0, hit.z)
	# 主板类部件贴着主板那一层，太厚的部件按包围盒让出安全距离
	var box := PcLayout.part_box(category, {})
	var mount_x := PcLayout.mount_point(category).x
	var limit_offset := (float(PcLayout.CASE["x_left"]) + 0.6) - float((box["min"] as Vector3).x) - mount_x
	var offset := maxf(-0.8, limit_offset)
	var plane := Plane(Vector3(1, 0, 0), -(mount_x + offset))
	var hit = plane.intersects_ray(origin, dir)
	if hit == null:
		return Vector3.INF
	return hit

func _update_carry() -> void:
	if _carry.is_empty() or _demo_carry_locked:
		return
	var part: Dictionary = _carry["part"]
	var category := String(part["category"])
	var point := _drag_point(category)
	if point == Vector3.INF:
		return
	var node: Node3D = _carry["node"]
	_carry["moved"] = true
	if category == "case":
		node.position = Vector3.ZERO
	else:
		node.position = point
	_carry["distance"] = _carry_distance()
	var verdict := _seat(category, float(_carry["degrees"]), float(_carry["distance"]), part)
	_carry["verdict"] = verdict
	var info := PcAssembly.orientation_info(category, float(_carry["degrees"]))
	var aim_text := String(verdict.get("reason", ""))
	if bool(verdict.get("ok", false)):
		aim_text = "已对准，松手装入"
	elif String(verdict.get("kind", "")) == "far":
		aim_text = "还差 %.1fcm" % float(_carry["distance"])
	if category == "case":
		aim_text = "机箱固定在桌面中心，松手放好"
	_hud_label.text = "%d° · %s · %s" % [int(_carry["degrees"]), info["label"], aim_text]
	_hud_label.add_theme_color_override("font_color", Color("#9fe0b6") if bool(verdict.get("ok", false)) else Color("#f0d79a"))

	var aim_local := _viewport_local_mouse()
	_aim.position = aim_local - Vector2(6, 6)
	_aim.visible = true
	var sb: StyleBoxFlat = _aim.get_theme_stylebox("panel")
	sb.border_color = _verdict_color(verdict)
	_tint_ghosts(category, _verdict_color(verdict), bool(verdict.get("ok", false)))
	_update_guide(category, _verdict_color(verdict))

func _seat(category: String, degrees: float, distance: float, part: Dictionary) -> Dictionary:
	return PcAssembly.seat_attempt({
		"category": category,
		"degrees": degrees,
		"distance": distance,
		"installed": _installed_record(),
		"part": part,
	})

func _rotate_carry(step: float) -> void:
	if _carry.is_empty():
		_toast("先按住一个部件再旋转")
		return
	var part: Dictionary = _carry["part"]
	var category := String(part["category"])
	if category == "case":
		_toast("机箱不用旋转")
		return
	var degrees := float(PcAssembly.norm_deg(float(_carry["degrees"]) + step))
	_carry["degrees"] = degrees
	var node: Node3D = _carry["node"]
	node.rotation = Vector3(deg_to_rad(degrees), 0, 0)
	var verdict := _seat(category, degrees, float(_carry["distance"]), part)
	_carry["verdict"] = verdict
	var info := PcAssembly.orientation_info(category, degrees)
	var aim_text := "已对准，松手装入" if bool(verdict.get("ok", false)) else String(verdict.get("reason", ""))
	_hud_label.text = "%d° · %s · %s" % [int(degrees), info["label"], aim_text]
	_hud_label.add_theme_color_override("font_color", Color("#9fe0b6") if bool(verdict.get("ok", false)) else Color("#f0d79a"))
	_tint_ghosts(category, _verdict_color(verdict), bool(verdict.get("ok", false)))
	_update_guide(category, _verdict_color(verdict))

func _cancel_carry() -> void:
	if _carry.is_empty():
		return
	var on_cancel: Callable = _carry.get("on_cancel", Callable())
	if on_cancel.is_valid():
		on_cancel.call()
	else:
		_free_node(_carry["node"])
	_clear_carry_ui()
	_refresh()

func _finish_carry() -> void:
	if _carry.is_empty():
		return
	if not bool(_carry["moved"]):
		var on_cancel: Callable = _carry.get("on_cancel", Callable())
		if on_cancel.is_valid():
			on_cancel.call()
		else:
			_free_node(_carry["node"])
		_clear_carry_ui()
		_toast("按住部件拖到机箱里再松手")
		_refresh()
		return

	var verdict: Dictionary = _carry.get("verdict", {})
	var part: Dictionary = _carry["part"]
	if bool(verdict.get("ok", false)):
		var node: Node3D = _carry["node"]
		var from := node.position
		_commit_install(part, node, float(_carry["degrees"]), from)
		_clear_carry_ui()
		var blocked := _prerequisite_of(String(part["category"]))
		_toast("%s 放好了，但%s" % [part["name"], blocked] if blocked != "" else "已装入 %s" % part["name"])
		_refresh()
	elif bool(_carry.get("from_world", false)):
		# 从机箱里 / 桌面上拿起来的：放歪就是「放回部件库」
		_free_node(_carry["node"])
		_clear_carry_ui()
		_selected = ""
		_toast("已放回部件库")
		_refresh()
	else:
		_toast("%s——先放在这里，等下再拖一次" % String(verdict.get("reason", "没对准")))
		_drop_loose(_carry)
		_clear_carry_ui()
		_refresh()

func _clear_carry_ui() -> void:
	_carry = {}
	_hud_panel.visible = false
	_aim.visible = false
	_show_ghosts("")
	_hide_guide()

# ---------------------------------------------------------------- 幽灵框 / 引导线

func _show_ghosts(category: String) -> void:
	for id in _ghosts.keys():
		for ghost in _ghosts[id]:
			(ghost as Node3D).visible = String(id) == category

## 判定 → 颜色：绿=可装，金=还没对准，红=装不进去
func _verdict_color(verdict: Dictionary) -> Color:
	if bool(verdict.get("ok", false)):
		return Color("#4ade80")
	if String(verdict.get("kind", "")) == "far":
		return Color("#e0a458")
	return Color("#e2615c")

func _tint_ghosts(category: String, color: Color, active: bool) -> void:
	for ghost in _ghosts.get(category, []):
		PcModels.tint_ghost(ghost, color, active)

func _update_guide(category: String, color: Color) -> void:
	if _carry.is_empty():
		_hide_guide()
		return
	var node: Node3D = _carry["node"]
	var box: Dictionary = PcLayout.PART_BOXES.get(category, {})
	var center := Vector3.ZERO
	if not box.is_empty():
		center = ((box["min"] as Vector3) + (box["max"] as Vector3)) * 0.5
	var rot := Basis(Vector3.RIGHT, deg_to_rad(float(_carry["degrees"])))
	var from: Vector3 = node.position + rot * center
	var to := PcLayout.mount_point(category)
	_guide_mat.albedo_color = color
	if _guide_ring_mat:
		_guide_ring_mat.albedo_color = color
	var im := _guide.mesh as ImmediateMesh
	im.clear_surfaces()
	im.surface_begin(Mesh.PRIMITIVE_LINES, _guide_mat)
	im.surface_add_vertex(from)
	im.surface_add_vertex(to)
	im.surface_end()
	_guide.visible = true
	_guide_ring.position = to
	_guide_ring.rotation = Vector3.ZERO if category == "case" else Vector3(0, 0, PI / 2.0)
	_guide_ring.visible = true

func _hide_guide() -> void:
	if _guide:
		_guide.visible = false
	if _guide_ring:
		_guide_ring.visible = false

# ================================================================ 装配

func _commit_install(part: Dictionary, node: Node3D, degrees: float, from: Vector3 = Vector3.INF) -> void:
	var category := String(part["category"])
	var existing: Dictionary = _installed.get(category, {})
	if not existing.is_empty():
		_free_node(existing["node"])
	if node.get_parent() != _organs:
		_organs.add_child(node)
	var target := PcLayout.mount_point(category)
	node.rotation = Vector3(deg_to_rad(degrees), 0, 0)
	node.position = target
	_installed[category] = {"part": part, "node": node, "degrees": degrees}
	_selected = category
	if category == "cooler":
		_press_paste()
	elif category == "cpu":
		_paste = {}
	_mount_paste_mesh()
	# 滑进插槽的那一下：机箱例外（整台滑过去很怪），其余 0.3 秒缓出
	if from != Vector3.INF and category != "case" and from.distance_to(target) > 0.05:
		node.position = from
		_anim = {"node": node, "from": from, "to": target, "t": 0.0}

func _dependents_of(category: String) -> Array:
	if category == "case":
		var out: Array = []
		for c in ["motherboard", "cpu", "cooler", "ram", "gpu", "storage", "psu"]:
			if _installed.has(c):
				out.append(c)
		return out
	if category == "motherboard":
		var out2: Array = []
		for c in ["cpu", "cooler", "ram", "gpu", "storage"]:
			if _installed.has(c):
				out2.append(c)
		return out2
	if category == "cpu" and _installed.has("cooler"):
		return ["cooler"]
	return []

func _detach_to_loose(category: String) -> void:
	var entry: Dictionary = _installed.get(category, {})
	if entry.is_empty():
		return
	_installed.erase(category)
	var node: Node3D = entry["node"]
	var degrees := float(entry["degrees"])
	var box: Dictionary = PcLayout.PART_BOXES.get(category, {})
	var center := ((box["min"] as Vector3) + (box["max"] as Vector3)) * 0.5
	var rot := Basis(Vector3.RIGHT, deg_to_rad(degrees))
	var position: Vector3 = node.position + rot * center
	var half := ((box["max"] as Vector3) - (box["min"] as Vector3)) * 0.5
	# 没有机箱了就只能落到桌面上，有机箱就落到内腔底板
	var on_table := not _installed.has("case") and category != "case"
	var bounds := _table_bounds() if on_table else PcScene.case_bounds()
	var body := PcPhysics.create_body({
		"half": half, "position": position, "rotation": degrees,
		"velocity": Vector3(0, -12, 0), "spin": Vector3(40, 0, 18)})
	_loose.append({"body": body, "node": node, "center": center, "bounds": bounds})

func _remove_category(category: String) -> void:
	if not _installed.has(category):
		if _selected == category:
			_selected = ""
		_refresh()
		return
	if category == "cpu":
		_paste = {}
	if category == "cooler" and not _paste.is_empty():
		var pressed := _paste.duplicate()
		pressed["pressed"] = true
		_paste = pressed

	# 先把它压着的部件变成掉落物（顺序：依赖它的先掉，再删它自己）
	var falling := _dependents_of(category)
	for key in falling:
		_detach_to_loose(String(key))

	var entry: Dictionary = _installed[category]
	_free_node(entry["node"])
	_installed.erase(category)
	if _selected == category:
		_selected = ""

	if category == "case":
		_hint_panel.visible = true
		for item in _loose:
			item["bounds"] = _table_bounds()
		_toast("机箱放回去了，里面的部件掉了一地" if not falling.is_empty() else "机箱放回部件库了")
	elif not falling.is_empty():
		_toast("支撑它的部件没了，上面的东西掉下来了")
	_mount_paste_mesh()
	_refresh()

func _clear_all() -> void:
	_cancel_carry()
	for entry in _installed.values():
		_free_node((entry as Dictionary)["node"])
	_installed.clear()
	for item in _loose:
		_free_node((item as Dictionary)["node"])
	_loose.clear()
	_paste = {}
	_boot = {}
	_selected = ""
	_anim = {}
	_hint_panel.visible = true
	_mount_paste_mesh()
	_refresh()

## 示例装机：按真机顺序走一遍（含涂硅脂）
func _auto_fill() -> void:
	_clear_all()
	var demo := PcCatalog.demo_build()
	var order := ["case", "motherboard", "cpu", "ram", "paste", "cooler", "gpu", "storage", "psu"]
	for category in order:
		if String(category) == "paste":
			_apply_paste_now("dot", PcPaste.IDEAL_ML)
			continue
		if not demo.has(category):
			continue
		var part: Dictionary = demo[category]
		_commit_install(part, PcModels.make_part(part), 0.0)
	_selected = "gpu"
	_refresh()

func _begin_grab(category: String) -> void:
	_cancel_carry()
	var entry: Dictionary = _installed.get(category, {})
	if entry.is_empty():
		return
	var part: Dictionary = entry["part"]
	var node: Node3D = entry["node"]
	var degrees := float(entry["degrees"])
	_installed.erase(category)
	if category == "cooler" and not _paste.is_empty():
		var pressed := _paste.duplicate()
		pressed["pressed"] = true
		_paste = pressed
	if _selected == category:
		_selected = ""
	_carry = {
		"part": part,
		"node": node,
		"degrees": degrees,
		"distance": INF,
		"verdict": {},
		"moved": true,
		"from_world": true,
		"on_cancel": func() -> void:
			_commit_install(part, node, degrees)
			_selected = category,
		"velocity": Vector3.ZERO,
	}
	_hud_panel.visible = true
	_hud_label.text = "%d°" % int(degrees)
	_aim.visible = true
	_show_ghosts(category)
	_tint_ghosts(category, Color("#e0a458"), false)
	_update_carry()
	_refresh()

func _begin_grab_loose(item: Dictionary) -> void:
	_cancel_carry()
	var index := _loose.find(item)
	if index < 0:
		return
	_loose.remove_at(index)
	var body: Dictionary = item["body"]
	var node: Node3D = item["node"]
	var part_id := String(node.get_meta("part_id", ""))
	var part := PcCatalog.part_by_id(part_id)
	if part.is_empty():
		return
	var degrees := float(PcAssembly.norm_deg(float(body["rotation"])))
	var saved := {
		"position": body["position"],
		"rotation": float(body["rotation"]),
		"node_position": node.position,
		"node_rotation": node.rotation,
	}
	node.rotation = Vector3(deg_to_rad(degrees), 0, 0)
	_carry = {
		"part": part,
		"node": node,
		"degrees": degrees,
		"distance": INF,
		"verdict": {},
		"moved": true,
		"from_world": true,
		"on_cancel": func() -> void:
			var b: Dictionary = item["body"]
			b["position"] = saved["position"]
			b["rotation"] = saved["rotation"]
			b["velocity"] = Vector3.ZERO
			b["spin"] = Vector3.ZERO
			b["resting"] = true
			node.position = saved["node_position"]
			node.rotation = saved["node_rotation"]
			_loose.append(item),
		"velocity": Vector3.ZERO,
	}
	_hud_panel.visible = true
	_hud_label.text = "%d°" % int(degrees)
	_aim.visible = true
	_show_ghosts(String(part["category"]))
	_tint_ghosts(String(part["category"]), Color("#e0a458"), false)
	_update_carry()
	_refresh()

# ---------------------------------------------------------------- 掉落与物理

func _table_bounds() -> Dictionary:
	return {"min": Vector3(-200, 0, -200), "max": Vector3(200, 120, 200)}

func _drop_loose(carry: Dictionary) -> void:
	var part: Dictionary = carry["part"]
	var category := String(part["category"])
	var node: Node3D = carry["node"]
	var box: Dictionary = PcLayout.PART_BOXES.get(category, {})
	var center := ((box["min"] as Vector3) + (box["max"] as Vector3)) * 0.5
	var degrees := float(carry["degrees"])
	var rot := Basis(Vector3.RIGHT, deg_to_rad(degrees))
	var position: Vector3 = node.position + rot * center
	var half := ((box["max"] as Vector3) - (box["min"] as Vector3)) * 0.5
	# 落点决定它落在哪：在机箱投影范围内就掉进机箱，否则落在桌面上
	var dropped := node.position
	var over_case := _installed.has("case") \
		and absf(dropped.x) < float(PcLayout.CASE["width"]) / 2.0 \
		and absf(dropped.z) < float(PcLayout.CASE["depth"]) / 2.0
	var bounds := PcScene.case_bounds() if over_case else _table_bounds()
	var velocity: Vector3 = carry.get("velocity", Vector3.ZERO)
	var body := PcPhysics.create_body({
		"half": half,
		"position": position,
		"rotation": degrees,
		"velocity": Vector3(velocity.x * 0.4, minf(0.0, velocity.y) * 0.3 - 6.0, velocity.z * 0.4),
		"spin": Vector3(40, 0, 0),
	})
	node.rotation = Vector3(deg_to_rad(degrees), 0, 0)
	_loose.append({"body": body, "node": node, "center": center, "bounds": bounds})

func _step_loose(delta: float) -> void:
	for item in _loose:
		var body: Dictionary = item["body"]
		if bool(body["resting"]):
			continue
		PcPhysics.step_body(body, delta, item["bounds"])
		_apply_body(item)

func _apply_body(item: Dictionary) -> void:
	var body: Dictionary = item["body"]
	var node: Node3D = item["node"]
	var center: Vector3 = item["center"]
	var degrees := float(body["rotation"])
	var rot := Basis(Vector3.RIGHT, deg_to_rad(degrees))
	var offset := rot * center
	var pos: Vector3 = body["position"]
	node.position = pos - offset
	node.rotation = Vector3(deg_to_rad(degrees), 0, 0)

func _step_anim(delta: float) -> void:
	if _anim.is_empty():
		return
	var t := minf(1.0, float(_anim["t"]) + delta * 3.4)
	_anim["t"] = t
	var k := 1.0 - pow(1.0 - t, 3.0)
	var node: Node3D = _anim["node"]
	var from: Vector3 = _anim["from"]
	var to: Vector3 = _anim["to"]
	node.position = from.lerp(to, k)
	if t >= 1.0:
		node.position = to
		_anim = {}

# ================================================================ 硅脂

func _apply_paste_now(pattern_id: String, amount: float) -> void:
	if not _installed.has("cpu"):
		_toast("先装 CPU 再涂硅脂")
		return
	var paste := PcPaste.evaluate_paste({"pattern_id": pattern_id, "amount": amount})
	paste["pressed"] = false
	paste["patternId"] = pattern_id
	paste["amount"] = amount
	_paste = paste
	_mount_paste_mesh()
	_refresh()

func _press_paste() -> void:
	if _paste.is_empty() or bool(_paste.get("pressed", false)):
		return
	var pressed := PcPaste.evaluate_paste({
		"pattern_id": String(_paste["patternId"]),
		"amount": float(_paste["amount"]),
		"offset": float(_paste.get("offset", 0.0)),
	})
	pressed["pressed"] = true
	pressed["patternId"] = _paste["patternId"]
	pressed["amount"] = _paste["amount"]
	_paste = pressed
	_mount_paste_mesh()

func _wipe_paste() -> void:
	_paste = {}
	_mount_paste_mesh()
	_refresh()

func _mount_paste_mesh() -> void:
	var entry: Dictionary = _installed.get("cpu", {})
	if entry.is_empty():
		return
	var node: Node3D = entry["node"]
	for child in node.get_children():
		if child.has_meta("is_paste"):
			node.remove_child(child)
			child.queue_free()
	if _paste.is_empty():
		return
	var mesh := PcModels.make_paste_mesh(_paste)
	mesh.position = Vector3(-0.4, 0, 0)
	node.add_child(mesh)

# ================================================================ 开机自检

func _run_boot() -> void:
	var parts := _effective_parts()
	var result := PcAssembly.post_check({
		"parts": parts,
		"installed": _installed_record(),
		"paste": _paste,
		"orientations": _orientations(),
	})
	# 开机自检除了「缺件 / 没硅脂 / 风道装反」，也要把兼容性错误一起报出来
	var errors: Array = (result["errors"] as Array).duplicate()
	var warnings: Array = (result["warnings"] as Array).duplicate()
	for issue in PcCompat.check_compatibility(parts):
		var entry := {"code": String(issue["code"]), "text": String(issue["text"])}
		if String(issue["level"]) == "error":
			errors.append(entry)
		elif String(issue["level"]) == "warn":
			warnings.append(entry)
	_boot = {"ok": errors.is_empty(), "errors": errors, "warnings": warnings}
	_boot["thermal"] = PcAssembly.thermal_report({"parts": parts, "paste": _paste, "orientations": _orientations()})
	_refresh()
	var message := "自检通过，可以开机"
	if not bool(_boot["ok"]):
		var texts: Array = []
		for e in errors:
			texts.append(String(e["text"]))
		message = "自检没过：" + "；".join(texts)
	_toast(message, Color("#9fe0b6") if bool(result["ok"]) else Color("#f0a49f"))

# ================================================================ 部件菜单

func _show_menu(hit: Dictionary, local_pos: Vector2) -> void:
	var category := String(hit.get("category", ""))
	var loose_item: Dictionary = hit.get("loose", {})
	var part: Dictionary = {}
	if not loose_item.is_empty():
		part = PcCatalog.part_by_id(String((loose_item["node"] as Node3D).get_meta("part_id", "")))
	elif category != "" and _installed.has(category):
		part = (_installed[category] as Dictionary)["part"]
	if part.is_empty():
		_hide_menu()
		return
	_menu_category = category
	_menu_panel.set_meta("loose", loose_item)
	_menu_title.text = String(part["name"]) + ("（放在外面）" if not loose_item.is_empty() else "")
	_menu_panel.position = Vector2(
		clampf(local_pos.x + 10.0, 8.0, maxf(8.0, _sub.size.x - 176.0)),
		clampf(local_pos.y + 10.0, 8.0, maxf(8.0, _sub.size.y - 130.0)))
	_menu_panel.visible = true
	if category != "" and category != "loose":
		_selected = category
		_refresh()

func _hide_menu() -> void:
	if _menu_panel:
		_menu_panel.visible = false
	_menu_category = ""

func _menu_action(action: String) -> void:
	var category := _menu_category
	var loose_item: Dictionary = _menu_panel.get_meta("loose", {}) if _menu_panel else {}
	_hide_menu()
	match action:
		"remove":
			if not loose_item.is_empty():
				var index := _loose.find(loose_item)
				if index >= 0:
					_loose.remove_at(index)
				_free_node((loose_item as Dictionary)["node"])
				_toast("已把外面的部件收走")
				_refresh()
			elif category != "":
				_remove_category(category)
				_toast("已拆下")
		"grab":
			if not loose_item.is_empty():
				_begin_grab_loose(loose_item)
			elif category != "":
				_begin_grab(category)

# ================================================================ 选中框

func _update_selection_box() -> void:
	if _selection_box:
		_selection_box.queue_free()
		_selection_box = null
	var entry: Dictionary = _installed.get(_selected, {})
	if entry.is_empty():
		return
	var category := _selected
	var box := PcLayout.world_box(category, float(entry["degrees"]), entry["part"])
	if box.is_empty():
		return
	var bmin: Vector3 = box["min"]
	var bmax: Vector3 = box["max"]
	var size := bmax - bmin
	_selection_box = MeshKit.group(_organs, "Selection")
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color("#e0a458")
	mat.no_depth_test = true
	PcModels.wire_box(_selection_box, size, mat, (bmin + bmax) * 0.5, 0.16)

# ================================================================ 电影镜头

func _start_cinema() -> void:
	_cancel_carry()
	_hide_menu()
	_cinema = true
	_cinema_index = 0
	_cinema_clock = 0.0
	_apply_cinema_shot(0)

func _stop_cinema() -> void:
	if not _cinema:
		return
	_cinema = false

func _apply_cinema_shot(index: int) -> void:
	var shot: Dictionary = PcScene.CINEMA_SHOTS[index % PcScene.CINEMA_SHOTS.size()]
	_rig.fly_to(float(shot["yaw"]), float(shot["pitch"]), float(shot["dist"]), 0.9, shot["target"])

func _step_cinema(delta: float) -> void:
	if not _cinema:
		return
	_cinema_clock += delta
	if _cinema_clock >= 4.0:
		_cinema_clock = 0.0
		_cinema_index = (_cinema_index + 1) % PcScene.CINEMA_SHOTS.size()
		_apply_cinema_shot(_cinema_index)

func _toggle_cinema() -> void:
	if _cinema:
		_stop_cinema()
	else:
		_start_cinema()

func _reset_view() -> void:
	_stop_cinema()
	_rig.reset_view()
	_rig.snap()

# ================================================================ 硅脂教程

func _tutorial_facts() -> Dictionary:
	return {
		"hasCpu": _installed.has("cpu"),
		"pastePattern": _paste_pattern,
		"patternChosen": _tutorial.pattern_chosen,
		"pasteAmount": _paste_amount,
		"amountChosen": _tutorial.amount_chosen,
		"pasteApplied": not _paste.is_empty(),
		"pastePressed": bool(_paste.get("pressed", false)),
		"coolerMounted": _installed.has("cooler"),
		"coverage": float(_paste.get("coverage", 0.0)),
		"spill": float(_paste.get("spill", 0.0)),
	}

func _tutorial_seen() -> bool:
	return bool(Store.load_json(TUTORIAL_KEY, false))

func _mark_tutorial_seen() -> void:
	Store.save_json(TUTORIAL_KEY, true)

func _open_tutorial(step_index: int = -1) -> void:
	_tutorial.open_at(PcTutorial.PASTE_TUTORIAL, _tutorial_facts(), step_index)
	_render_tutorial()

func _close_tutorial(finished: bool = false) -> void:
	_tutorial.close()
	_tutorial_panel.visible = false
	if finished:
		_mark_tutorial_seen()
	_render_tutorial()

func _goto_step(step_index: int) -> void:
	_tutorial.goto(step_index, PcTutorial.PASTE_TUTORIAL.size())
	_render_tutorial()

func _tutorial_next_step() -> void:
	if _tutorial.index >= PcTutorial.PASTE_TUTORIAL.size() - 1:
		_close_tutorial(true)
		_toast("教程看完了，按上面的步骤涂就行")
		return
	_goto_step(_tutorial.index + 1)

func _toggle_tutorial() -> void:
	if _tutorial.open:
		_close_tutorial(false)
	else:
		_open_tutorial()

func _render_tutorial() -> void:
	if _tutorial_panel == null:
		return
	if not _tutorial.open:
		_tutorial_panel.visible = false
		if _left_card:
			_left_card.add_theme_stylebox_override("panel", UIKit.box(CARD_BG, 12, CARD_LINE, 1, 8))
		return
	_tutorial_panel.visible = true
	var steps: Array = PcTutorial.PASTE_TUTORIAL
	var step: Dictionary = steps[clampi(_tutorial.index, 0, steps.size() - 1)]
	var facts := _tutorial_facts()
	var status := PcTutorial.step_status(step, facts)
	var progress := PcTutorial.tutorial_progress(steps, facts)

	_tutorial_title.text = String(step["title"]) + (" ✓" if status == "done" else "")
	_tutorial_body.text = String(step["body"])
	_tutorial_tip.text = "这一步已经完成，可以继续下一步。" if status == "done" else String(step["tip"])
	_tutorial_progress.text = "%d / %d · 完成 %d" % [_tutorial.index + 1, steps.size(), int(progress["completed"])]

	_clear(_tutorial_dots)
	var done: Array = progress["done"]
	for i in steps.size():
		var dot := Panel.new()
		dot.custom_minimum_size = Vector2(8, 8)
		dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		var color := Color("#4a5058")
		if i == _tutorial.index:
			color = Color("#e8ab38")
		elif bool(done[i]):
			color = Color("#57c98a")
		dot.add_theme_stylebox_override("panel", UIKit.box(color, 4, Color(0, 0, 0, 0), 0, 0))
		_tutorial_dots.add_child(dot)

	_tutorial_prev.disabled = _tutorial.index == 0
	_tutorial_next.text = "完成教程" if _tutorial.index == steps.size() - 1 else "下一步"

	# 高亮目标：左栏（第 ①、⑤ 步）用金色边框，其余步骤在硅脂卡上（刷新时会重建）
	if _left_card:
		if String(step["target"]) == "parts":
			_left_card.add_theme_stylebox_override("panel", UIKit.box(Color("#fffdf4"), 12, ACCENT, 2, 8))
		else:
			_left_card.add_theme_stylebox_override("panel", UIKit.box(CARD_BG, 12, CARD_LINE, 1, 8))

