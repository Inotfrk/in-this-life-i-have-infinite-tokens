extends Control
## 原点工坊首页：浅灰绿侧栏、引文与纵向课程列表。

const WORKSPACE_SCENE := "res://scenes/app/workspace_shell.tscn"
const CONTENT := "SafeAreaRoot/Layout/ContentScroll/ContentMargin/ContentColumn/"
const SIDE := "SafeAreaRoot/Layout/Sidebar/SidebarContent/"

@onready var _bg: ColorRect = $Background
@onready var _layout: BoxContainer = $SafeAreaRoot/Layout
@onready var _sidebar: PanelContainer = $SafeAreaRoot/Layout/Sidebar
@onready var _brand: HBoxContainer = get_node(SIDE + "Brand")
@onready var _brand_badge: PanelContainer = get_node(SIDE + "Brand/BrandBadge")
@onready var _quote: PanelContainer = get_node(SIDE + "Quote")
@onready var _footer: BoxContainer = get_node(SIDE + "Footer")
@onready var _settings_btn: Button = get_node(SIDE + "Footer/SettingsBtn")
@onready var _about_btn: Button = get_node(SIDE + "Footer/AboutBtn")
@onready var _content_margin: MarginContainer = $SafeAreaRoot/Layout/ContentScroll/ContentMargin
@onready var _content_column: VBoxContainer = get_node(CONTENT)
@onready var _ai_chip: Button = get_node(CONTENT + "Header/AiStatusChip")
@onready var _course_panel: PanelContainer = get_node(CONTENT + "CoursePanel")
@onready var _card_soft: Button = get_node(CONTENT + "CoursePanel/Courses/CardSoft")
@onready var _card_hard: Button = get_node(CONTENT + "CoursePanel/Courses/CardHard")
@onready var _card_code: Button = get_node(CONTENT + "CoursePanel/Courses/CardCode")
@onready var _settings_modal: Control = $SettingsModal
@onready var _about_modal: Control = $DisclaimerModal

var _transitioning: bool = false
var _heading_font: SystemFont
var _verse_font: SystemFont


class HomeIcon extends Control:
	var kind: String = "software"
	var ink: Color = Color.WHITE

	func _draw() -> void:
		var c := size * 0.5
		match kind:
			"brand":
				draw_line(c + Vector2(-12, 0), c + Vector2(12, 0), ink, 1.0, true)
				draw_line(c + Vector2(0, -12), c + Vector2(0, 12), ink, 1.0, true)
				draw_circle(c, 2.5, ink)
			"software":
				_outline(Rect2(c + Vector2(-12, -10), Vector2(20, 14)), 2)
				var front := StyleBoxFlat.new()
				front.bg_color = ThemeManager.color("home_icon_bg")
				front.border_color = ink
				front.set_border_width_all(1)
				front.set_corner_radius_all(2)
				draw_style_box(front, Rect2(c + Vector2(-7, -5), Vector2(22, 16)))
				draw_line(c + Vector2(-7, 0), c + Vector2(15, 0), ink, 1.0, true)
			"hardware":
				_outline(Rect2(c - Vector2(8, 8), Vector2(16, 16)), 2)
				for x in [-5, -1, 3]:
					draw_line(c + Vector2(x, -10), c + Vector2(x, -13), ink, 1.0, true)
					draw_line(c + Vector2(x, 10), c + Vector2(x, 13), ink, 1.0, true)
			"pseudocode":
				draw_polyline(PackedVector2Array([c + Vector2(-8, -5), c + Vector2(-13, 0), c + Vector2(-8, 5)]), ink, 1.0, true)
				draw_polyline(PackedVector2Array([c + Vector2(8, -5), c + Vector2(13, 0), c + Vector2(8, 5)]), ink, 1.0, true)
				draw_line(c + Vector2(2, -8), c + Vector2(-2, 8), ink, 1.5, true)
			"settings":
				for i in range(3):
					var y: float = -5.0 + i * 5.0
					draw_line(c + Vector2(-7, y), c + Vector2(7, y), ink, 1.0, true)
					draw_circle(c + Vector2(3 if i == 1 else -3, y), 2.0, ink)
			"about":
				draw_arc(c, 7.5, 0, TAU, 32, ink, 1.0, true)
				draw_circle(c + Vector2(0, -3.5), 0.8, ink)
				draw_line(c + Vector2(0, -1), c + Vector2(0, 5), ink, 1.2, true)
			"dot":
				draw_circle(c, 3.0, ink)

	func _outline(rect: Rect2, radius: int) -> void:
		var box := StyleBoxFlat.new()
		box.bg_color = Color.TRANSPARENT
		box.border_color = ink
		box.set_border_width_all(1)
		box.set_corner_radius_all(radius)
		draw_style_box(box, rect)


func _ready() -> void:
	_heading_font = ThemeManager.font_ui().duplicate() as SystemFont
	_heading_font.set("font_weight", 700)
	_verse_font = SystemFont.new()
	_verse_font.font_names = PackedStringArray(["Songti SC", "STSong", "SimSun", "Noto Serif CJK SC", "serif"])
	_build_course_rows()
	_add_icon(_brand_badge, "brand", 40)
	_build_nav_button(_settings_btn, "settings", "设置")
	_build_nav_button(_about_btn, "about", "关于")
	_build_status_chip()
	_setup_about_modal()
	_settings_btn.pressed.connect(_open_settings)
	_about_btn.pressed.connect(_open_about_modal)
	_ai_chip.pressed.connect(_open_settings)
	_card_soft.pressed.connect(_on_card_pressed.bind("software", _card_soft))
	_card_hard.pressed.connect(_on_card_pressed.bind("hardware", _card_hard))
	_card_code.pressed.connect(_on_card_pressed.bind("pseudocode", _card_code))
	resized.connect(_update_responsive_layout)
	ThemeManager.theme_changed.connect(_on_theme_changed)
	AppStore.state_changed.connect(_on_store_changed)
	ThemeManager.apply_to_control(self)
	for path in [SIDE + "Brand/BrandCol/BrandTitle", CONTENT + "Header/PageTitle"]:
		(get_node(path) as Label).add_theme_font_override("font", _heading_font)
	(get_node(SIDE + "Quote/QuoteColumn/Verse") as Label).add_theme_font_override("font", _verse_font)
	apply_theme()
	_update_responsive_layout()


func _add_icon(parent: Control, kind: String, px: float) -> HomeIcon:
	var icon := HomeIcon.new()
	icon.name = "Icon"
	icon.kind = kind
	icon.custom_minimum_size = Vector2(px, px)
	icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(icon)
	return icon


func _passive(node: Control) -> void:
	node.mouse_filter = Control.MOUSE_FILTER_IGNORE


func _button_row(btn: Button, inset: int, gap: int) -> HBoxContainer:
	var pad := MarginContainer.new()
	pad.name = "Pad"
	pad.set_anchors_preset(Control.PRESET_FULL_RECT)
	_passive(pad)
	pad.add_theme_constant_override("margin_left", inset)
	pad.add_theme_constant_override("margin_right", inset)
	btn.add_child(pad)
	var row := HBoxContainer.new()
	row.name = "Row"
	row.add_theme_constant_override("separation", gap)
	_passive(row)
	pad.add_child(row)
	return row


func _build_course_rows() -> void:
	var specs := [
		[_card_soft, "software", "软件", "计算机科学实验"],
		[_card_hard, "hardware", "硬件", "认识配件与装机"],
		[_card_code, "pseudocode", "编程", "伪代码练习"],
	]
	for spec in specs:
		var btn: Button = spec[0]
		btn.tooltip_text = "进入" + String(spec[2]) + "课程"
		var row := _button_row(btn, 26, 18)
		row.alignment = BoxContainer.ALIGNMENT_CENTER
		var tile := PanelContainer.new()
		tile.name = "Tile"
		tile.custom_minimum_size = Vector2(50, 50)
		tile.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		_passive(tile)
		row.add_child(tile)
		_add_icon(tile, String(spec[1]), 50)
		var text_col := VBoxContainer.new()
		text_col.name = "Text"
		text_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		text_col.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		text_col.add_theme_constant_override("separation", 4)
		_passive(text_col)
		row.add_child(text_col)
		var title := UIKit.make_label(String(spec[2]), "section")
		title.name = "Title"
		title.add_theme_font_override("font", _heading_font)
		title.add_theme_font_size_override("font_size", 21)
		_passive(title)
		text_col.add_child(title)
		var description := UIKit.make_label(String(spec[3]), "caption")
		description.name = "Description"
		description.add_theme_font_size_override("font_size", 15)
		_passive(description)
		text_col.add_child(description)
		var arrow := UIKit.make_icon("chevron_right", ThemeManager.color("home_muted"), 18)
		arrow.name = "Arrow"
		arrow.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(arrow)


func _build_nav_button(btn: Button, kind: String, caption: String) -> void:
	var row := _button_row(btn, 7, 12)
	var icon := _add_icon(row, kind, 16)
	icon.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var label := UIKit.make_label(caption)
	label.name = "Caption"
	label.autowrap_mode = TextServer.AUTOWRAP_OFF
	label.add_theme_font_size_override("font_size", 15)
	label.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_passive(label)
	row.add_child(label)


func _build_status_chip() -> void:
	var row := _button_row(_ai_chip, 9, 4)
	var dot := _add_icon(row, "dot", 10)
	dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var label := UIKit.make_label("离线就绪")
	label.name = "Caption"
	label.autowrap_mode = TextServer.AUTOWRAP_OFF
	label.add_theme_font_size_override("font_size", 12)
	label.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_passive(label)
	row.add_child(label)
	_ai_chip.tooltip_text = "助教状态 · 点击打开设置"


func _box(fill: Color, radius: int = 0) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = fill
	box.set_corner_radius_all(radius)
	box.set_content_margin_all(0)
	return box


func _style_row(btn: Button, radius: int = 0, top: bool = false, bottom: bool = false) -> void:
	var normal := _box(Color.TRANSPARENT, radius)
	if top:
		normal.corner_radius_bottom_left = 0
		normal.corner_radius_bottom_right = 0
	if bottom:
		normal.corner_radius_top_left = 0
		normal.corner_radius_top_right = 0
	btn.add_theme_stylebox_override("normal", normal)
	var hover := normal.duplicate() as StyleBoxFlat
	hover.bg_color = ThemeManager.color("home_hover")
	btn.add_theme_stylebox_override("hover", hover)
	var pressed := hover.duplicate() as StyleBoxFlat
	pressed.bg_color = ThemeManager.color("home_icon_bg")
	btn.add_theme_stylebox_override("pressed", pressed)
	var focus := normal.duplicate() as StyleBoxFlat
	focus.border_color = ThemeManager.color("home_accent")
	focus.set_border_width_all(2)
	btn.add_theme_stylebox_override("focus", focus)


func apply_theme() -> void:
	var tk: Dictionary = ThemeManager.tokens()
	_bg.color = tk["home_bg"]
	var sidebar_box := _box(tk["home_sidebar"])
	sidebar_box.border_color = tk["home_border"]
	if _layout.vertical:
		sidebar_box.border_width_bottom = 1
	else:
		sidebar_box.border_width_right = 1
	_sidebar.add_theme_stylebox_override("panel", sidebar_box)
	_brand_badge.add_theme_stylebox_override("panel", _box(tk["home_accent"], 10))
	var quote_box := _box(Color.TRANSPARENT)
	quote_box.border_width_left = 2
	quote_box.border_color = tk["home_quote_rule"]
	quote_box.content_margin_left = 13
	_quote.add_theme_stylebox_override("panel", quote_box)
	var panel_box := _box(tk["home_surface"], 12)
	panel_box.border_color = tk["home_border"]
	panel_box.set_border_width_all(1)
	_course_panel.add_theme_stylebox_override("panel", panel_box)
	for path in ["CoursePanel/Courses/SoftwareDivider", "CoursePanel/Courses/HardwareDivider"]:
		(get_node(CONTENT + path) as ColorRect).color = tk["home_border"]
	(_footer.get_node("Divider") as ColorRect).color = tk["home_border"]
	for path in [SIDE + "Brand/BrandCol/BrandTitle", CONTENT + "Header/PageTitle"]:
		(get_node(path) as Label).add_theme_color_override("font_color", tk["home_ink"])
	for path in ["Brand/BrandCol/BrandSubtitle", "Quote/QuoteColumn/Attribution"]:
		(get_node(SIDE + path) as Label).add_theme_color_override("font_color", tk["home_muted"])
	(get_node(SIDE + "Quote/QuoteColumn/Verse") as Label).add_theme_color_override("font_color", tk["home_quote"])
	for btn in [_settings_btn, _about_btn]:
		_style_row(btn, 6)
		(btn.get_node("Pad/Row/Caption") as Label).add_theme_color_override("font_color", tk["home_quote"])
		var icon := btn.get_node("Pad/Row/Icon") as HomeIcon
		icon.ink = tk["home_quote"]
		icon.queue_redraw()
	var mark := _brand_badge.get_node("Icon") as HomeIcon
	mark.ink = tk["home_mark"]
	mark.queue_redraw()
	for btn in [_card_soft, _card_hard, _card_code]:
		_style_row(btn, 11 if btn != _card_hard else 0, btn == _card_soft, btn == _card_code)
		(btn.get_node("Pad/Row/Tile") as PanelContainer).add_theme_stylebox_override("panel", _box(tk["home_icon_bg"], 10))
		var icon := btn.get_node("Pad/Row/Tile/Icon") as HomeIcon
		icon.ink = tk["home_quote"]
		icon.queue_redraw()
		(btn.get_node("Pad/Row/Text/Title") as Label).add_theme_color_override("font_color", tk["home_ink"])
		(btn.get_node("Pad/Row/Text/Description") as Label).add_theme_color_override("font_color", tk["home_muted"])
		var arrow: Control = btn.get_node("Pad/Row/Arrow")
		arrow.set("icon_color", tk["home_muted"])
		arrow.queue_redraw()
	_refresh_ai_chip()
	_style_about_modal(tk)


func _refresh_ai_chip() -> void:
	var caption := _ai_chip.get_node("Pad/Row/Caption") as Label
	if not bool(AppStore.get_setting("ai_enabled", true)):
		caption.text = "助教已关闭"
	elif String(AppStore.get_setting("ai_mode", "offline_only")) == "online":
		caption.text = "在线可用"
	else:
		caption.text = "离线就绪"
	caption.add_theme_color_override("font_color", ThemeManager.color("home_quote"))
	var dot := _ai_chip.get_node("Pad/Row/Icon") as HomeIcon
	dot.ink = ThemeManager.color("home_muted") if not bool(AppStore.get_setting("ai_enabled", true)) else ThemeManager.color("home_status")
	dot.queue_redraw()
	var box := _box(ThemeManager.color("home_hover"), 6)
	# 视觉高度 31px，仍保留按钮的 44px 触控区域。
	box.expand_margin_top = -7
	box.expand_margin_bottom = -6
	box.set_border_width_all(1)
	box.border_color = ThemeManager.color("home_border")
	_ai_chip.add_theme_stylebox_override("normal", box)
	var hover := box.duplicate() as StyleBoxFlat
	hover.bg_color = ThemeManager.color("home_icon_bg")
	_ai_chip.add_theme_stylebox_override("hover", hover)
	_ai_chip.add_theme_stylebox_override("pressed", hover)
	var focus := box.duplicate() as StyleBoxFlat
	focus.border_color = ThemeManager.color("home_accent")
	focus.set_border_width_all(2)
	_ai_chip.add_theme_stylebox_override("focus", focus)


func _on_theme_changed(_id: String) -> void:
	ThemeManager.apply_to_control(self)
	apply_theme()


func _on_store_changed(_section: String, _value: Variant) -> void:
	_refresh_ai_chip()


func _update_responsive_layout() -> void:
	if not is_node_ready():
		return
	var compact: bool = size.x < 760.0
	_layout.vertical = compact
	var sidebar_width: float = clampf(size.x * 0.2383, 224.0, 300.0)
	_sidebar.custom_minimum_size = Vector2(0, 140) if compact else Vector2(sidebar_width, 0)
	_brand.position = Vector2(23, 24 if compact else 31)
	_quote.visible = not compact and size.y >= 620
	_quote.position.y = size.y * 0.417
	_footer.offset_top = -52 if compact else -123
	_footer.offset_bottom = -8 if compact else -22
	_footer.offset_right = size.x - 23 if compact else sidebar_width - 24
	_footer.vertical = not compact
	(_footer.get_node("Divider") as Control).visible = not compact
	(_footer.get_node("FooterGap") as Control).visible = not compact
	_footer.offset_left = 23
	var inset: int = 24 if compact else int(clampf(size.x * 0.0547, 28, 72))
	_content_margin.add_theme_constant_override("margin_left", inset)
	_content_margin.add_theme_constant_override("margin_right", inset)
	_content_margin.add_theme_constant_override("margin_top", 24 if compact else int(size.y * 0.1172))
	_content_column.add_theme_constant_override("separation", 24 if compact else 26)
	for btn in [_card_soft, _card_hard, _card_code]:
		btn.custom_minimum_size = Vector2(120, clampf(size.y * 0.1615, 104, 150))
		var pad := btn.get_node("Pad") as MarginContainer
		pad.add_theme_constant_override("margin_left", 18 if compact else 26)
		pad.add_theme_constant_override("margin_right", 18 if compact else 26)
	var about_card := _about_modal.get_node("Center/AboutCard") as PanelContainer
	about_card.custom_minimum_size.x = minf(540, maxf(280, size.x - 48))
	apply_theme()


func _setup_about_modal() -> void:
	if _about_modal == null:
		return
	_about_modal.visible = false
	var scrim := _about_modal.get_node_or_null("Scrim") as ColorRect
	if scrim != null:
		scrim.gui_input.connect(_on_about_scrim_input)
	var close_btn := _about_modal.get_node_or_null("Center/AboutCard/AboutVBox/Header/CloseBtn") as Button
	if close_btn != null:
		close_btn.text = ""
		if close_btn.get_node_or_null("CloseIcon") == null:
			var ic := UIKit.make_icon("cross", ThemeManager.color("ink_muted"), 16.0)
			ic.name = "CloseIcon"
			ic.position = Vector2(14, 14)
			close_btn.add_child(ic)
		close_btn.pressed.connect(_close_about_modal)
	var ok_btn := _about_modal.get_node_or_null("Center/AboutCard/AboutVBox/OkBtn") as Button
	if ok_btn != null:
		ok_btn.pressed.connect(_close_about_modal)


func _on_about_scrim_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and (event as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		_close_about_modal()


func _open_about_modal() -> void:
	AudioManager.play_click()
	if _about_modal != null:
		_about_modal.visible = true


func _close_about_modal() -> void:
	AudioManager.play_click()
	if _about_modal != null:
		_about_modal.visible = false


func _open_settings() -> void:
	AudioManager.play_click()
	if _settings_modal != null and _settings_modal.has_method("open_modal"):
		_settings_modal.call("open_modal")


func _style_about_modal(tk: Dictionary) -> void:
	if _about_modal == null:
		return
	var scrim := _about_modal.get_node_or_null("Scrim") as ColorRect
	if scrim != null:
		scrim.color = tk["overlay_scrim"] as Color
	var card := _about_modal.get_node_or_null("Center/AboutCard") as PanelContainer
	if card != null:
		card.add_theme_stylebox_override("panel", UIKit.make_style("card", tk))
	var title := _about_modal.get_node_or_null("Center/AboutCard/AboutVBox/Header/Title") as Label
	if title != null:
		title.add_theme_color_override("font_color", tk["ink"] as Color)
	var body := _about_modal.get_node_or_null("Center/AboutCard/AboutVBox/Body") as Label
	if body != null:
		body.add_theme_color_override("font_color", tk["ink"] as Color)
	var close_btn := _about_modal.get_node_or_null("Center/AboutCard/AboutVBox/Header/CloseBtn") as Button
	if close_btn != null:
		UIKit.style_button(close_btn, "ghost", tk)
		var ic := close_btn.get_node_or_null("CloseIcon")
		if ic != null:
			ic.set("icon_color", tk["ink_muted"])
			ic.queue_redraw()
	var ok_btn := _about_modal.get_node_or_null("Center/AboutCard/AboutVBox/OkBtn") as Button
	if ok_btn != null:
		UIKit.style_button(ok_btn, "primary", tk)


func _on_card_pressed(module_id: String, card_btn: Button) -> void:
	if _transitioning:
		return
	_transitioning = true
	AudioManager.play_click()
	UIKit.animate_press(card_btn)
	AppRouter.open_module(module_id)
	var dur: float = ThemeManager.motion_duration(0.16)
	if dur <= 0.0 or not is_inside_tree():
		_go_workspace()
	else:
		get_tree().create_timer(dur).timeout.connect(_go_workspace)


func _go_workspace() -> void:
	if is_inside_tree():
		get_tree().change_scene_to_file(WORKSPACE_SCENE)
