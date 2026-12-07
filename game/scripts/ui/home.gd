extends Control
## 首页（UI-01..03 / PR-11）：暖纸/石墨编辑风着陆页，三卡等宽入口 + 主题/AI/设置/免责声明。

const WORKSPACE_SCENE := "res://scenes/app/workspace_shell.tscn"

@onready var _bg: ColorRect = $Background
@onready var _window_card: PanelContainer = $SafeAreaRoot/WindowCard
@onready var _brand_badge: PanelContainer = $SafeAreaRoot/WindowCard/Column/WindowHeader/BrandBadge
@onready var _brand_title: Label = $SafeAreaRoot/WindowCard/Column/WindowHeader/BrandCol/BrandTitle
@onready var _brand_sub: Label = $SafeAreaRoot/WindowCard/Column/WindowHeader/BrandCol/BrandSubtitle
@onready var _ai_chip: Button = $SafeAreaRoot/WindowCard/Column/WindowHeader/AiStatusChip
@onready var _theme_btn: Button = $SafeAreaRoot/WindowCard/Column/WindowHeader/ThemeBtn
@onready var _settings_btn: Button = $SafeAreaRoot/WindowCard/Column/WindowHeader/SettingsBtn
@onready var _top_div: ColorRect = $SafeAreaRoot/WindowCard/Column/HeaderDivider
@onready var _cards_row: HBoxContainer = $SafeAreaRoot/WindowCard/Column/CardsCenter/CardsRow
@onready var _card_soft: Button = $SafeAreaRoot/WindowCard/Column/CardsCenter/CardsRow/CardSoft
@onready var _card_hard: Button = $SafeAreaRoot/WindowCard/Column/CardsCenter/CardsRow/CardHard
@onready var _card_code: Button = $SafeAreaRoot/WindowCard/Column/CardsCenter/CardsRow/CardCode
@onready var _bottom_div: ColorRect = $SafeAreaRoot/WindowCard/Column/FooterDivider
@onready var _disclaimer_lbl: Label = $SafeAreaRoot/WindowCard/Column/DisclaimerBar/DisclaimerText
@onready var _about_btn: Button = $SafeAreaRoot/WindowCard/Column/DisclaimerBar/AboutBtn
@onready var _settings_modal: Control = $SettingsModal
@onready var _about_modal: Control = $DisclaimerModal

var _transitioning: bool = false


class CardArtwork extends Control:
	var module_id: String = "software"
	var glyph: String = "软"
	var accent_color: Color = Color(0.18, 0.44, 0.89)
	var soft_color: Color = Color(0.18, 0.44, 0.89, 0.12)
	var ink_color: Color = Color(0.16, 0.15, 0.13)

	func _draw() -> void:
		var w: float = size.x
		var h: float = size.y
		if w <= 0.0 or h <= 0.0:
			return
		# soft tinted canvas with hairline edge
		var bg := StyleBoxFlat.new()
		bg.bg_color = Color(soft_color, soft_color.a * 0.8)
		bg.set_corner_radius_all(18)
		bg.anti_aliasing = true
		draw_style_box(bg, Rect2(0, 0, w, h))
		# concentric hairline rings (decor, bottom-right)
		var rc := Vector2(w - 18.0, h + 6.0)
		for i in range(3):
			draw_arc(rc, 46.0 + 26.0 * i, PI, PI * 1.5, 48, Color(accent_color, 0.20 - 0.05 * i), 1.0, true)
		# emblem: accent tile + glyph, left
		var ts: float = minf(h - 32.0, 64.0)
		var tr := Rect2(18, (h - ts) * 0.5, ts, ts)
		var tile := StyleBoxFlat.new()
		tile.bg_color = accent_color
		tile.set_corner_radius_all(int(ts * 0.3))
		tile.anti_aliasing = true
		tile.shadow_color = Color(accent_color, 0.30)
		tile.shadow_size = 10
		tile.shadow_offset = Vector2(0, 4)
		draw_style_box(tile, tr)
		var f: Font = ThemeManager.font_ui()
		var fs: int = int(ts * 0.5)
		var sz: Vector2 = f.get_string_size(glyph, HORIZONTAL_ALIGNMENT_CENTER, -1, fs)
		draw_string(f, Vector2(tr.position.x + (ts - sz.x) * 0.5, tr.position.y + ts * 0.5 + fs * 0.35), glyph, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, ThemeManager.color("accent_ink"))
		# line-art motif, right
		var cx: float = w - 54.0
		var cy: float = h * 0.5
		var lc := Color(accent_color, 0.85)
		match module_id:
			"software":
				draw_rect(Rect2(cx - 26, cy - 19, 52, 38), Color(accent_color, 0.10), true)
				draw_rect(Rect2(cx - 26, cy - 19, 52, 38), lc, false, 1.5)
				draw_line(Vector2(cx - 26, cy - 9), Vector2(cx + 26, cy - 9), lc, 1.0, true)
				for i in range(3):
					draw_circle(Vector2(cx - 20 + i * 6, cy - 14), 1.6, lc)
				draw_line(Vector2(cx - 17, cy + 1), Vector2(cx + 8, cy + 1), Color(accent_color, 0.5), 1.5, true)
				draw_line(Vector2(cx - 17, cy + 9), Vector2(cx + 16, cy + 9), Color(accent_color, 0.5), 1.5, true)
			"hardware":
				draw_rect(Rect2(cx - 18, cy - 18, 36, 36), Color(accent_color, 0.10), true)
				draw_rect(Rect2(cx - 18, cy - 18, 36, 36), lc, false, 1.5)
				draw_rect(Rect2(cx - 8, cy - 8, 16, 16), lc, false, 1.5)
				for i in range(3):
					var o: float = -10.0 + i * 10.0
					draw_line(Vector2(cx + o, cy - 18), Vector2(cx + o, cy - 25), lc, 1.5, true)
					draw_line(Vector2(cx + o, cy + 18), Vector2(cx + o, cy + 25), lc, 1.5, true)
			"pseudocode":
				draw_rect(Rect2(cx - 26, cy - 19, 52, 38), Color(accent_color, 0.10), true)
				draw_rect(Rect2(cx - 26, cy - 19, 52, 38), lc, false, 1.5)
				draw_polyline(PackedVector2Array([Vector2(cx - 15, cy - 7), Vector2(cx - 6, cy), Vector2(cx - 15, cy + 7)]), lc, 1.8, true)
				draw_line(Vector2(cx - 1, cy + 8), Vector2(cx + 15, cy + 8), lc, 1.8, true)


class BrandMark extends Control:
	var accent_color: Color = Color(0.18, 0.44, 0.89)
	var ink_color: Color = Color.WHITE

	func _draw() -> void:
		var c: Vector2 = size * 0.5
		draw_rect(Rect2(c - Vector2(9, 7), Vector2(18, 13)), ink_color, false, 2.0)
		draw_line(c + Vector2(-5, 9), c + Vector2(5, 9), ink_color, 2.0, true)


func _ready() -> void:
	_build_card_contents()
	_setup_brand_mark()
	_setup_about_modal()
	_connect_signals()
	ThemeManager.apply_to_control(self)
	apply_theme()
	_update_responsive_layout()


func _connect_signals() -> void:
	resized.connect(_update_responsive_layout)
	ThemeManager.theme_changed.connect(_on_theme_changed)
	AppStore.state_changed.connect(_on_store_changed)
	if _theme_btn != null:
		_theme_btn.pressed.connect(_on_theme_pressed)
	if _settings_btn != null:
		_settings_btn.pressed.connect(_open_settings)
	if _ai_chip != null:
		_ai_chip.pressed.connect(_open_settings)
	if _about_btn != null:
		_about_btn.pressed.connect(_open_about_modal)
	if _card_soft != null:
		_card_soft.pressed.connect(_on_card_pressed.bind("software", _card_soft))
	if _card_hard != null:
		_card_hard.pressed.connect(_on_card_pressed.bind("hardware", _card_hard))
	if _card_code != null:
		_card_code.pressed.connect(_on_card_pressed.bind("pseudocode", _card_code))


func _setup_brand_mark() -> void:
	if _brand_badge == null:
		return
	if _brand_badge.get_node_or_null("Mark") == null:
		var m := BrandMark.new()
		m.name = "Mark"
		m.set_anchors_preset(Control.PRESET_FULL_RECT)
		m.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_brand_badge.add_child(m)


func _build_card_contents() -> void:
	var specs := [
		{"btn": _card_soft, "id": "software", "glyph": "软", "title": "软件与系统", "desc": "桌面操作 · 卸载辨真\n开机排障 · 三系统模拟", "tag": "6 项交互课"},
		{"btn": _card_hard, "id": "hardware", "glyph": "硬", "title": "硬件与装机", "desc": "认识配件 · 3D 装机\n兼容校验 · 爆炸图拆解", "tag": "推荐入门 · 4 课 + 工坊"},
		{"btn": _card_code, "id": "pseudocode", "glyph": "编", "title": "伪代码编程", "desc": "中文伪代码 · 单步追踪\n取指执行与 TLS 原理", "tag": "算法实验室"},
	]
	for spec in specs:
		var btn: Button = spec["btn"] as Button
		if btn == null:
			continue
		btn.text = ""
		btn.focus_mode = Control.FOCUS_ALL
		btn.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		if btn.get_node_or_null("CardPad") != null:
			continue
		var pad := MarginContainer.new()
		pad.name = "CardPad"
		pad.set_anchors_preset(Control.PRESET_FULL_RECT)
		pad.mouse_filter = Control.MOUSE_FILTER_IGNORE
		for side in ["left", "top", "right", "bottom"]:
			pad.add_theme_constant_override("margin_" + side, 18)
		btn.add_child(pad)

		var vb := VBoxContainer.new()
		vb.name = "CardVBox"
		vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
		vb.add_theme_constant_override("separation", 12)
		pad.add_child(vb)

		var art := CardArtwork.new()
		art.name = "Artwork"
		art.module_id = String(spec["id"])
		art.glyph = String(spec["glyph"])
		art.custom_minimum_size = Vector2(0, 96)
		art.mouse_filter = Control.MOUSE_FILTER_IGNORE
		vb.add_child(art)

		var title := UIKit.make_label(String(spec["title"]), "section")
		title.name = "CardTitle"
		title.mouse_filter = Control.MOUSE_FILTER_IGNORE
		title.add_theme_font_size_override("font_size", 22)
		vb.add_child(title)

		var desc := UIKit.make_label(String(spec["desc"]), "caption")
		desc.name = "CardDesc"
		desc.mouse_filter = Control.MOUSE_FILTER_IGNORE
		desc.size_flags_vertical = Control.SIZE_EXPAND_FILL
		desc.add_theme_font_size_override("font_size", 15)
		vb.add_child(desc)

		var footer := HBoxContainer.new()
		footer.name = "CardFooter"
		footer.mouse_filter = Control.MOUSE_FILTER_IGNORE
		vb.add_child(footer)

		var pill := UIKit.make_pill(String(spec["tag"]), "accent" if String(spec["id"]) == "hardware" else "neutral")
		pill.name = "TagPill"
		pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
		if pill.get_child_count() > 0 and pill.get_child(0) is Label:
			(pill.get_child(0) as Label).add_theme_font_size_override("font_size", 13)
		footer.add_child(pill)

		var sp := Control.new()
		sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		sp.mouse_filter = Control.MOUSE_FILTER_IGNORE
		footer.add_child(sp)

		var arrow := UIKit.make_icon("chevron_right", ThemeManager.color("ink_muted"), 16.0)
		arrow.name = "ArrowIcon"
		arrow.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		footer.add_child(arrow)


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


func _on_theme_pressed() -> void:
	AudioManager.play_click()
	ThemeManager.toggle_theme()


func _on_theme_changed(_id: String) -> void:
	ThemeManager.apply_to_control(self)
	apply_theme()


func _on_store_changed(_section: String, _value: Variant) -> void:
	_refresh_ai_chip()


func apply_theme() -> void:
	var tk: Dictionary = ThemeManager.tokens()
	if _bg != null:
		_bg.color = tk["bg"] as Color
	if _window_card != null:
		var wc := UIKit.make_style("card", tk) as StyleBoxFlat
		wc.set_corner_radius_all(28)
		wc.bg_color = Color(tk["surface"] as Color, 0.72)
		wc.shadow_size = 28
		wc.shadow_offset = Vector2(0, 10)
		wc.content_margin_left = 32
		wc.content_margin_right = 32
		wc.content_margin_top = 24
		wc.content_margin_bottom = 20
		_window_card.add_theme_stylebox_override("panel", wc)
	if _brand_badge != null:
		var bs := StyleBoxFlat.new()
		bs.bg_color = tk["accent"] as Color
		bs.set_corner_radius_all(14)
		bs.shadow_color = Color(tk["accent"] as Color, 0.28)
		bs.shadow_size = 8
		bs.shadow_offset = Vector2(0, 3)
		bs.anti_aliasing = true
		_brand_badge.add_theme_stylebox_override("panel", bs)
		var mk := _brand_badge.get_node_or_null("Mark") as BrandMark
		if mk != null:
			mk.accent_color = tk["accent"] as Color
			mk.ink_color = tk["accent_ink"] as Color
			mk.queue_redraw()
	if _brand_title != null:
		_brand_title.add_theme_color_override("font_color", tk["ink"] as Color)
	if _brand_sub != null:
		_brand_sub.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	if _top_div != null:
		_top_div.color = tk["border_subtle"] as Color
	if _bottom_div != null:
		_bottom_div.color = tk["border_subtle"] as Color
	if _theme_btn != null:
		_theme_btn.text = "夜间" if ThemeManager.get_theme_id() == ThemeManager.THEME_DAY else "日间"
		UIKit.style_button(_theme_btn, "ghost", tk)
	if _settings_btn != null:
		UIKit.style_button(_settings_btn, "ghost", tk)
	if _disclaimer_lbl != null:
		_disclaimer_lbl.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	if _about_btn != null:
		UIKit.style_button(_about_btn, "ghost", tk)
	_refresh_ai_chip()
	_style_cards(tk)
	_style_about_modal(tk)


func _refresh_ai_chip() -> void:
	if _ai_chip == null:
		return
	var tk: Dictionary = ThemeManager.tokens()
	var ai_on: bool = bool(AppStore.get_setting("ai_enabled", true))
	var ai_mode: String = String(AppStore.get_setting("ai_mode", "offline_only"))
	if not ai_on:
		_ai_chip.text = "AI：已关闭"
		UIKit.style_button(_ai_chip, "ghost", tk)
	elif ai_mode == "online":
		_ai_chip.text = "AI：在线可用"
		UIKit.style_button(_ai_chip, "ghost", tk)
	else:
		_ai_chip.text = "AI：离线就绪"
		UIKit.style_button(_ai_chip, "ghost", tk)


func _style_cards(tk: Dictionary) -> void:
	var card_tones := [
		{"btn": _card_soft, "accent": tk["success"], "soft": tk["success_soft"], "primary": false},
		{"btn": _card_hard, "accent": tk["accent"], "soft": tk["accent_soft"], "primary": true},
		{"btn": _card_code, "accent": tk["warning"], "soft": tk["warning_soft"], "primary": false},
	]
	for item in card_tones:
		var btn: Button = item["btn"] as Button
		if btn == null:
			continue
		var is_primary: bool = bool(item["primary"])
		var sb_n := UIKit.make_style("card", tk) as StyleBoxFlat
		sb_n.set_content_margin_all(0)
		sb_n.set_corner_radius_all(24)
		sb_n.set_border_width_all(1)
		sb_n.border_color = tk["border_subtle"] as Color
		sb_n.shadow_color = tk["shadow_soft"] as Color
		sb_n.shadow_size = 14
		sb_n.shadow_offset = Vector2(0, 6)
		if is_primary:
			sb_n.border_color = Color(tk["accent"] as Color, 0.40)
		var sb_h := sb_n.duplicate() as StyleBoxFlat
		sb_h.bg_color = tk["surface"] as Color
		sb_h.border_color = Color(item["accent"] as Color, 0.75)
		sb_h.shadow_color = Color(item["accent"] as Color, 0.20)
		sb_h.shadow_size = 26
		sb_h.shadow_offset = Vector2(0, 10)
		btn.add_theme_stylebox_override("normal", sb_n)
		btn.add_theme_stylebox_override("hover", sb_h)
		btn.add_theme_stylebox_override("pressed", sb_h)
		btn.add_theme_stylebox_override("focus", UIKit.make_style("button_focus", tk))

		var art := btn.get_node_or_null("CardPad/CardVBox/Artwork") as CardArtwork
		if art != null:
			art.accent_color = item["accent"] as Color
			art.soft_color = item["soft"] as Color
			art.ink_color = tk["ink"] as Color
			art.queue_redraw()
		var t_lbl := btn.get_node_or_null("CardPad/CardVBox/CardTitle") as Label
		if t_lbl != null:
			t_lbl.add_theme_color_override("font_color", tk["ink"] as Color)
		var d_lbl := btn.get_node_or_null("CardPad/CardVBox/CardDesc") as Label
		if d_lbl != null:
			d_lbl.add_theme_color_override("font_color", tk["ink_muted"] as Color)
		var pill := btn.get_node_or_null("CardPad/CardVBox/CardFooter/TagPill") as PanelContainer
		if pill != null:
			var tone := "accent" if is_primary else "neutral"
			pill.add_theme_stylebox_override("panel", UIKit.make_style("pill_" + tone, tk))
			if pill.get_child_count() > 0 and pill.get_child(0) is Label:
				(pill.get_child(0) as Label).add_theme_color_override("font_color", tk["accent"] if is_primary else tk["ink_muted"])
		var arrow := btn.get_node_or_null("CardPad/CardVBox/CardFooter/ArrowIcon")
		if arrow != null:
			arrow.set("icon_color", item["accent"] if is_primary else tk["ink_muted"])
			arrow.queue_redraw()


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


func _update_responsive_layout() -> void:
	if _cards_row == null:
		return
	var vp: Vector2 = get_viewport_rect().size
	if vp.x <= 0.0:
		vp = Vector2(1024, 768)
	var avail_w: float = maxf(vp.x - 96.0, 480.0)
	var sep: int = 14 if vp.x < 880.0 else (20 if vp.x < 1200.0 else 24)
	_cards_row.add_theme_constant_override("separation", sep)
	var max_row_w: float = minf(avail_w, 1120.0)
	var card_w: float = clampf((max_row_w - float(sep * 2)) / 3.0, 180.0, 320.0)
	var card_h: float = 280.0 if vp.x < 880.0 else (316.0 if vp.y < 820.0 else 350.0)
	for btn in [_card_soft, _card_hard, _card_code]:
		if btn != null:
			(btn as Button).custom_minimum_size = Vector2(card_w, card_h)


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
