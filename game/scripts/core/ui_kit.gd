class_name UIKit
extends RefCounted
## Refined UI factory. Hairline borders, soft layered depth, 12-16px radii, >=44px targets.
## All colors come from the `tokens` dictionary (ThemeManager.tokens()); never hardcode in pages.
##
## Style kinds for make_style(kind, tokens):
##   card, panel, surface, glass, flat, input, input_focus, tooltip, progress_bg, progress_fill,
##   button_normal/hover/pressed/disabled/focus (secondary),
##   primary_normal/hover/pressed/disabled (filled accent),
##   ghost_normal/hover/pressed (borderless),
##   danger_normal/hover/pressed,
##   pill_neutral/pill_accent/pill_success/pill_warning/pill_danger, badge, divider

const MIN_TOUCH := 44.0
const RADIUS_CARD := 16
const RADIUS_BUTTON := 12
const RADIUS_PILL := 999
const FOCUS_RING_WIDTH := 3
const SPACE := 8  # base spacing unit; neighbours >= 8

const _ThemeScript := preload("res://scripts/core/theme_manager.gd")

static var _tweens: Dictionary = {}


# ------------------------------------------------------------------ tokens
static func _default_tokens() -> Dictionary:
	var tm: Node = _theme_manager()
	if tm != null:
		return tm.call("tokens") as Dictionary
	return (_ThemeScript.TOKENS["day"] as Dictionary).duplicate()


static func _theme_manager() -> Node:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		return (loop as SceneTree).root.get_node_or_null("ThemeManager")
	return null


static func _c(tk: Dictionary, key: String, fallback: Color = Color(0.5, 0.5, 0.5)) -> Color:
	if tk.has(key):
		return tk[key] as Color
	return fallback


static func _reduce_motion() -> bool:
	var tm: Node = _theme_manager()
	return tm != null and bool(tm.call("is_reduce_motion"))


# ------------------------------------------------------------------ styles
static func _box(fill: Color, radius: int, border: Color, border_w: int, margin: int) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = fill
	sb.set_corner_radius_all(radius)
	sb.set_border_width_all(border_w)
	sb.border_color = border
	sb.set_content_margin_all(margin)
	sb.anti_aliasing = true
	sb.anti_aliasing_size = 1.0
	return sb


static func _shadow(sb: StyleBoxFlat, color: Color, size: int, offset: Vector2) -> StyleBoxFlat:
	sb.shadow_color = color
	sb.shadow_size = size
	sb.shadow_offset = offset
	return sb


static func _btn_margins(sb: StyleBoxFlat) -> StyleBoxFlat:
	sb.content_margin_left = 18
	sb.content_margin_right = 18
	sb.content_margin_top = 10
	sb.content_margin_bottom = 10
	return sb


static func make_style(kind: String, tokens: Dictionary = {}) -> StyleBox:
	var tk: Dictionary = tokens if not tokens.is_empty() else _default_tokens()
	var surface := _c(tk, "surface")
	var surface_alt := _c(tk, "surface_alt")
	var subtle := _c(tk, "border_subtle")
	var strong := _c(tk, "border_strong")
	var accent := _c(tk, "accent")
	var accent_hover := _c(tk, "accent_hover")
	var soft_shadow := _c(tk, "shadow_soft")
	var hard_shadow := _c(tk, "shadow_hard")
	var sb: StyleBoxFlat
	match kind:
		"card":
			sb = _box(surface, RADIUS_CARD, subtle, 1, 18)
			_shadow(sb, soft_shadow, 14, Vector2(0, 4))
		"panel":
			sb = _box(surface, RADIUS_CARD, subtle, 1, 14)
		"surface":
			sb = _box(surface_alt, RADIUS_BUTTON, Color(0, 0, 0, 0), 0, 12)
		"glass":
			sb = _box(_c(tk, "glass_surface"), RADIUS_CARD, subtle, 1, 14)
			_shadow(sb, soft_shadow, 18, Vector2(0, 6))
		"flat":
			sb = _box(Color(0, 0, 0, 0), 0, Color(0, 0, 0, 0), 0, 0)
		"tooltip":
			sb = _box(surface, 10, strong, 1, 10)
			_shadow(sb, soft_shadow, 8, Vector2(0, 2))
		"input":
			sb = _box(surface, RADIUS_BUTTON, strong, 1, 12)
			sb.content_margin_left = 14
			sb.content_margin_right = 14
		"input_focus":
			sb = _box(surface, RADIUS_BUTTON, accent, 2, 12)
			sb.content_margin_left = 14
			sb.content_margin_right = 14
		"progress_bg":
			sb = _box(surface_alt, RADIUS_PILL, Color(0, 0, 0, 0), 0, 0)
		"progress_fill":
			sb = _box(accent, RADIUS_PILL, Color(0, 0, 0, 0), 0, 0)
		"button_normal":
			sb = _btn_margins(_box(surface, RADIUS_BUTTON, strong, 1, 10))
			_shadow(sb, hard_shadow, 0, Vector2(0, 2))  # crisp 2px under-edge
		"button_hover":
			sb = _btn_margins(_box(surface_alt, RADIUS_BUTTON, strong, 1, 10))
			_shadow(sb, hard_shadow, 0, Vector2(0, 2))
		"button_pressed":
			sb = _btn_margins(_box(surface_alt, RADIUS_BUTTON, strong, 1, 10))
			sb.content_margin_top = 11
			sb.content_margin_bottom = 9
		"button_disabled":
			sb = _btn_margins(_box(_c(tk, "disabled_bg"), RADIUS_BUTTON, Color(0, 0, 0, 0), 0, 10))
		"button_focus":
			sb = StyleBoxFlat.new()
			sb.draw_center = false
			sb.set_corner_radius_all(RADIUS_BUTTON + 3)
			sb.set_border_width_all(FOCUS_RING_WIDTH)
			sb.border_color = accent
			sb.set_expand_margin_all(3)
		"primary_normal":
			sb = _btn_margins(_box(accent, RADIUS_BUTTON, Color(0, 0, 0, 0), 0, 10))
			_shadow(sb, hard_shadow, 0, Vector2(0, 2))
		"primary_hover":
			sb = _btn_margins(_box(accent_hover, RADIUS_BUTTON, Color(0, 0, 0, 0), 0, 10))
			_shadow(sb, hard_shadow, 0, Vector2(0, 2))
		"primary_pressed":
			sb = _btn_margins(_box(accent_hover, RADIUS_BUTTON, Color(0, 0, 0, 0), 0, 10))
			sb.content_margin_top = 11
			sb.content_margin_bottom = 9
		"primary_disabled":
			sb = _btn_margins(_box(_c(tk, "disabled_bg"), RADIUS_BUTTON, Color(0, 0, 0, 0), 0, 10))
		"ghost_normal":
			sb = _btn_margins(_box(Color(0, 0, 0, 0), RADIUS_BUTTON, Color(0, 0, 0, 0), 0, 10))
		"ghost_hover":
			sb = _btn_margins(_box(_c(tk, "accent_soft"), RADIUS_BUTTON, Color(0, 0, 0, 0), 0, 10))
		"ghost_pressed":
			sb = _btn_margins(_box(_c(tk, "accent_soft"), RADIUS_BUTTON, accent, 1, 10))
		"danger_normal":
			sb = _btn_margins(_box(_c(tk, "danger_soft"), RADIUS_BUTTON, _c(tk, "danger"), 1, 10))
		"danger_hover":
			sb = _btn_margins(_box(_c(tk, "danger_soft").lightened(0.1), RADIUS_BUTTON, _c(tk, "danger"), 1, 10))
		"danger_pressed":
			sb = _btn_margins(_box(_c(tk, "danger_soft").darkened(0.1), RADIUS_BUTTON, _c(tk, "danger"), 2, 10))
		"pill_neutral":
			sb = _box(surface_alt, RADIUS_PILL, Color(0, 0, 0, 0), 0, 6)
		"pill_accent":
			sb = _box(_c(tk, "accent_soft"), RADIUS_PILL, Color(0, 0, 0, 0), 0, 6)
		"pill_success":
			sb = _box(_c(tk, "success_soft"), RADIUS_PILL, Color(0, 0, 0, 0), 0, 6)
		"pill_warning":
			sb = _box(_c(tk, "warning_soft"), RADIUS_PILL, Color(0, 0, 0, 0), 0, 6)
		"pill_danger":
			sb = _box(_c(tk, "danger_soft"), RADIUS_PILL, Color(0, 0, 0, 0), 0, 6)
		"badge":
			sb = _box(_c(tk, "accent_soft"), RADIUS_BUTTON, Color(0, 0, 0, 0), 0, 0)
		"divider":
			sb = StyleBoxFlat.new()
			sb.bg_color = subtle
			sb.content_margin_top = 0
			sb.content_margin_bottom = 0
		_:
			push_error("UIKit.make_style: unknown kind '%s'" % kind)
			sb = _box(surface, RADIUS_BUTTON, subtle, 1, 12)
	if kind.begins_with("pill_"):
		sb.content_margin_left = 12
		sb.content_margin_right = 12
	return sb


# ------------------------------------------------------------------ fonts
static func _font_ui() -> Font:
	var tm: Node = _theme_manager()
	if tm != null:
		return tm.call("font_ui") as Font
	var f := SystemFont.new()
	f.font_names = PackedStringArray(_ThemeScript.FONT_UI)
	return f


static func _font_mono() -> Font:
	var tm: Node = _theme_manager()
	if tm != null:
		return tm.call("font_mono") as Font
	var f := SystemFont.new()
	f.font_names = PackedStringArray(_ThemeScript.FONT_MONO)
	return f


## Typography roles: "display"(36) "title"(26) "section"(20) "body"(16) "caption"(16 muted) "code"(16 mono)
static func make_label(text: String, role: String = "body", tokens: Dictionary = {}) -> Label:
	var tk: Dictionary = tokens if not tokens.is_empty() else _default_tokens()
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var size := 16
	var col := _c(tk, "ink")
	match role:
		"display":
			size = 36
		"title":
			size = 26
		"section":
			size = 20
		"caption":
			col = _c(tk, "ink_muted")
		"code":
			l.add_theme_font_override("font", _font_mono())
	l.add_theme_font_override("font", _font_mono() if role == "code" else _font_ui())
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	return l


# ------------------------------------------------------------------ buttons
## variant: "secondary" | "primary" | "ghost" | "danger"
static func make_button(text: String, min_size: Vector2 = Vector2(0, 0), variant: String = "secondary", tokens: Dictionary = {}) -> Button:
	var tk: Dictionary = tokens if not tokens.is_empty() else _default_tokens()
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(maxf(min_size.x, MIN_TOUCH), maxf(min_size.y, MIN_TOUCH))
	b.focus_mode = Control.FOCUS_ALL
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.add_theme_font_override("font", _font_ui())
	b.add_theme_font_size_override("font_size", 16)
	style_button(b, variant, tk)
	b.button_down.connect(animate_press.bind(b))
	return b


## Re-skin an existing Button (also used after theme switches).
static func style_button(b: Button, variant: String, tokens: Dictionary) -> void:
	var prefix := "button"
	var ink := _c(tokens, "ink")
	match variant:
		"primary":
			prefix = "primary"
			ink = _c(tokens, "accent_ink", Color("#FFFFFF"))
		"ghost":
			prefix = "ghost"
			ink = _c(tokens, "accent")
		"danger":
			prefix = "danger"
			ink = _c(tokens, "danger")
	b.add_theme_stylebox_override("normal", make_style(prefix + "_normal", tokens))
	b.add_theme_stylebox_override("hover", make_style(prefix + "_hover", tokens))
	b.add_theme_stylebox_override("pressed", make_style(prefix + "_pressed", tokens))
	var dis_prefix := prefix if prefix == "primary" else "button"
	b.add_theme_stylebox_override("disabled", make_style(dis_prefix + "_disabled", tokens))
	b.add_theme_stylebox_override("focus", make_style("button_focus", tokens))
	for k in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(k, ink)
	b.add_theme_color_override("font_disabled_color", _c(tokens, "disabled_ink"))


## Press feedback 1.0 -> 0.95 -> 1.0, 0.16s, TRANS_BACK / EASE_OUT. Zero duration under reduce-motion.
static func animate_press(ctrl: Control) -> void:
	if ctrl == null or not ctrl.is_inside_tree():
		return
	var id := ctrl.get_instance_id()
	var old: Tween = _tweens.get(id) as Tween
	if old != null and old.is_valid() and old.is_running():
		old.kill()
	if _reduce_motion():
		ctrl.scale = Vector2.ONE
		return
	ctrl.pivot_offset = ctrl.size * 0.5
	var tw := ctrl.create_tween()
	_tweens[id] = tw
	tw.tween_property(ctrl, "scale", Vector2(0.95, 0.95), 0.08).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(ctrl, "scale", Vector2.ONE, 0.08).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


# ------------------------------------------------------------------ containers
static func make_surface_panel(kind: String = "panel", tokens: Dictionary = {}) -> PanelContainer:
	var tk: Dictionary = tokens if not tokens.is_empty() else _default_tokens()
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", make_style(kind, tk))
	return p


## Card: PanelContainer > VBox "Content" > [Title, Subtitle]. Add page widgets via card.get_node("Content").
static func make_card(title: String = "", subtitle: String = "", tokens: Dictionary = {}) -> PanelContainer:
	var tk: Dictionary = tokens if not tokens.is_empty() else _default_tokens()
	var card := make_surface_panel("card", tk)
	var box := VBoxContainer.new()
	box.name = "Content"
	box.add_theme_constant_override("separation", 8)
	card.add_child(box)
	if title != "":
		var t := make_label(title, "section", tk)
		t.name = "Title"
		box.add_child(t)
	if subtitle != "":
		var s := make_label(subtitle, "caption", tk)
		s.name = "Subtitle"
		box.add_child(s)
	return card


static func make_pill(text: String, tone: String = "neutral", tokens: Dictionary = {}) -> PanelContainer:
	var tk: Dictionary = tokens if not tokens.is_empty() else _default_tokens()
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", make_style("pill_" + tone, tk))
	var tone_key := "ink_muted"
	match tone:
		"accent":
			tone_key = "accent"
		"success":
			tone_key = "success"
		"warning":
			tone_key = "warning"
		"danger":
			tone_key = "danger"
		"neutral":
			tone_key = "ink_muted"
	var l := make_label(text, "body", tk)
	l.autowrap_mode = TextServer.AUTOWRAP_OFF
	l.add_theme_font_size_override("font_size", 16)
	l.add_theme_color_override("font_color", _c(tk, tone_key))
	p.add_child(l)
	return p


static func make_divider(tokens: Dictionary = {}, vertical: bool = false) -> Control:
	var tk: Dictionary = tokens if not tokens.is_empty() else _default_tokens()
	var r := ColorRect.new()
	r.color = _c(tk, "border_subtle")
	r.custom_minimum_size = Vector2(1, 0) if vertical else Vector2(0, 1)
	if vertical:
		r.size_flags_vertical = Control.SIZE_EXPAND_FILL
	else:
		r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return r


# ------------------------------------------------------------------ vector icons
## Crisp built-in icons drawn with primitives (no font/emoji dependency).
## names: check, cross, plus, minus, chevron_right, chevron_left, chevron_down, dot, menu, moon, sun
static func draw_vector_icon(canvas: CanvasItem, icon: String, rect: Rect2, color: Color, width: float = 2.0) -> void:
	var c := rect.get_center()
	var r: float = minf(rect.size.x, rect.size.y) * 0.5
	match icon:
		"check":
			canvas.draw_polyline(PackedVector2Array([c + Vector2(-0.5, 0.05) * r, c + Vector2(-0.15, 0.4) * r, c + Vector2(0.55, -0.4) * r]), color, width, true)
		"cross":
			canvas.draw_line(c + Vector2(-0.45, -0.45) * r, c + Vector2(0.45, 0.45) * r, color, width, true)
			canvas.draw_line(c + Vector2(-0.45, 0.45) * r, c + Vector2(0.45, -0.45) * r, color, width, true)
		"plus":
			canvas.draw_line(c + Vector2(-0.5, 0) * r, c + Vector2(0.5, 0) * r, color, width, true)
			canvas.draw_line(c + Vector2(0, -0.5) * r, c + Vector2(0, 0.5) * r, color, width, true)
		"minus":
			canvas.draw_line(c + Vector2(-0.5, 0) * r, c + Vector2(0.5, 0) * r, color, width, true)
		"chevron_right":
			canvas.draw_polyline(PackedVector2Array([c + Vector2(-0.25, -0.5) * r, c + Vector2(0.25, 0) * r, c + Vector2(-0.25, 0.5) * r]), color, width, true)
		"chevron_left":
			canvas.draw_polyline(PackedVector2Array([c + Vector2(0.25, -0.5) * r, c + Vector2(-0.25, 0) * r, c + Vector2(0.25, 0.5) * r]), color, width, true)
		"chevron_down":
			canvas.draw_polyline(PackedVector2Array([c + Vector2(-0.5, -0.25) * r, c + Vector2(0, 0.25) * r, c + Vector2(0.5, -0.25) * r]), color, width, true)
		"dot":
			canvas.draw_circle(c, r * 0.28, color)
		"menu":
			for dy in [-0.4, 0.0, 0.4]:
				canvas.draw_line(c + Vector2(-0.55, dy) * r, c + Vector2(0.55, dy) * r, color, width, true)
		"sun":
			canvas.draw_arc(c, r * 0.32, 0.0, TAU, 24, color, width, true)
			for i in range(8):
				var a: float = TAU * float(i) / 8.0
				canvas.draw_line(c + Vector2(cos(a), sin(a)) * r * 0.55, c + Vector2(cos(a), sin(a)) * r * 0.8, color, width, true)
		"moon":
			canvas.draw_arc(c + Vector2(0.08, 0) * r, r * 0.55, deg_to_rad(60), deg_to_rad(300), 28, color, width, true)
			canvas.draw_arc(c + Vector2(0.3, 0) * r, r * 0.42, deg_to_rad(105), deg_to_rad(255), 20, color, width, true)
		_:
			push_error("UIKit.draw_vector_icon: unknown icon '%s'" % icon)


class VectorIcon extends Control:
	var icon_name: String = "dot"
	var icon_color: Color = Color(0.5, 0.5, 0.5)
	var line_width: float = 2.0

	func _draw() -> void:
		UIKit.draw_vector_icon(self, icon_name, Rect2(Vector2.ZERO, size), icon_color, line_width)


static func make_icon(icon: String, color: Color, px: float = 20.0) -> Control:
	var v := VectorIcon.new()
	v.icon_name = icon
	v.icon_color = color
	v.custom_minimum_size = Vector2(px, px)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return v


## Rounded soft-tinted square (default 44px) holding a vector icon.
static func make_icon_badge(icon: String, tone: String = "accent", tokens: Dictionary = {}, px: float = 44.0) -> PanelContainer:
	var tk: Dictionary = tokens if not tokens.is_empty() else _default_tokens()
	var p := PanelContainer.new()
	var sb: StyleBox = make_style("pill_" + tone if tone != "accent" else "badge", tk)
	p.add_theme_stylebox_override("panel", sb)
	p.custom_minimum_size = Vector2(maxf(px, MIN_TOUCH), maxf(px, MIN_TOUCH))
	var tone_key := "ink_muted" if tone == "neutral" else tone
	var icon_node := make_icon(icon, _c(tk, tone_key), 20.0)
	icon_node.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	icon_node.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	p.add_child(icon_node)
	return p
