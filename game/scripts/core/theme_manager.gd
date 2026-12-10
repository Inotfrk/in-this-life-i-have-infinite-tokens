extends Node
## ThemeManager (autoload, NO class_name). Warm Paper (day) / Soft Graphite (night).
## Design language: airy, editorial, low-contrast hairline borders, soft tinted fills,
## one accent per screen. Pages must read colors via color(token) / tokens(), never hardcode.

signal theme_changed(theme_id: String)
signal reduce_motion_changed(enabled: bool)
signal locale_changed(locale: String)

const THEME_DAY := "day"
const THEME_NIGHT := "night"

const TOKENS := {
	"day": {
		# 首页独立色板：匹配原点工坊参考图，不改变课程工作区色彩。
		"home_bg": Color("#F7F9F6"),
		"home_sidebar": Color("#EDF1E9"),
		"home_surface": Color("#FFFFFF"),
		"home_border": Color("#DEE5DA"),
		"home_ink": Color("#19271F"),
		"home_muted": Color("#59685E"),
		"home_accent": Color("#1D5540"),
		"home_mark": Color("#E0EDE3"),
		"home_quote": Color("#3E594A"),
		"home_quote_rule": Color("#ADC1AC"),
		"home_icon_bg": Color("#E8F0E9"),
		"home_hover": Color("#F0F4ED"),
		"home_status": Color("#3C875C"),
		# --- required §3.1 keys ---
		"bg": Color("#FAF5E8"),
		"surface": Color("#FFFDF7"),
		"surface_alt": Color("#F2EAD6"),
		"ink": Color("#2A2721"),
		"ink_muted": Color("#665E52"),
		"outline_3d": Color("#2A2721"),
		"accent": Color("#2F6FE4"),
		"accent_hover": Color("#2459BD"),
		"success": Color("#2E9E5B"),
		"warning": Color("#D9822B"),
		"danger": Color("#D94141"),
		"select_ring": Color("#2F6FE4"),
		"disabled_bg": Color("#E6DEC8"),
		"disabled_ink": Color("#9B917F"),
		"shadow_hard": Color(0.1647, 0.1529, 0.1294, 0.22),
		# --- refined supporting tokens ---
		"border_subtle": Color(0.1647, 0.1529, 0.1294, 0.14),
		"border_strong": Color(0.1647, 0.1529, 0.1294, 0.40),
		"accent_soft": Color(0.1843, 0.4353, 0.8941, 0.12),
		"accent_ink": Color("#FFFFFF"),
		"success_soft": Color(0.1804, 0.6196, 0.3569, 0.14),
		"warning_soft": Color(0.851, 0.5098, 0.1686, 0.16),
		"danger_soft": Color(0.851, 0.2549, 0.2549, 0.14),
		"glass_surface": Color(1.0, 0.992, 0.969, 0.78),
		"shadow_soft": Color(0.1647, 0.1529, 0.1294, 0.10),
		"overlay_scrim": Color(0.1647, 0.1529, 0.1294, 0.38),
	},
	"night": {
		"home_bg": Color("#1D2521"),
		"home_sidebar": Color("#232E27"),
		"home_surface": Color("#29342D"),
		"home_border": Color("#3C4B40"),
		"home_ink": Color("#E1E9E0"),
		"home_muted": Color("#AAB9AC"),
		"home_accent": Color("#275E46"),
		"home_mark": Color("#E0EDE3"),
		"home_quote": Color("#C0D3C0"),
		"home_quote_rule": Color("#617E65"),
		"home_icon_bg": Color("#33473A"),
		"home_hover": Color("#2F3E33"),
		"home_status": Color("#80BA90"),
		"bg": Color("#1C1F26"),
		"surface": Color("#252A34"),
		"surface_alt": Color("#2E3440"),
		"ink": Color("#DCE1EA"),
		"ink_muted": Color("#9AA4B5"),
		"outline_3d": Color("#0E1117"),
		"accent": Color("#5B96F7"),
		"accent_hover": Color("#74A8FA"),
		"success": Color("#48C77C"),
		"warning": Color("#F0A44B"),
		"danger": Color("#F06464"),
		"select_ring": Color("#6EA8FE"),
		"disabled_bg": Color("#353C4A"),
		"disabled_ink": Color("#697386"),
		"shadow_hard": Color(0.0549, 0.0667, 0.0902, 0.45),
		"border_subtle": Color(0.8627, 0.8824, 0.9176, 0.12),
		"border_strong": Color(0.8627, 0.8824, 0.9176, 0.38),
		"accent_soft": Color(0.3569, 0.5882, 0.9686, 0.18),
		"accent_ink": Color("#0E1117"),
		"success_soft": Color(0.2824, 0.7804, 0.4863, 0.18),
		"warning_soft": Color(0.9412, 0.6431, 0.2941, 0.18),
		"danger_soft": Color(0.9412, 0.3922, 0.3922, 0.18),
		"glass_surface": Color(0.1451, 0.1647, 0.2039, 0.78),
		"shadow_soft": Color(0.0549, 0.0667, 0.0902, 0.35),
		"overlay_scrim": Color(0.0549, 0.0667, 0.0902, 0.55),
	},
}

const FONT_UI := ["PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Noto Sans CJK SC", "sans-serif"]
const FONT_MONO := ["SF Mono", "Cascadia Mono", "Consolas", "Noto Sans Mono CJK SC", "monospace"]

## Type scale (px)
const SIZE_CARD_MAIN := 36
const SIZE_PAGE_TITLE := 26
const SIZE_SECTION := 20
const SIZE_BODY := 16
const SIZE_CODE := 16

var _theme_id: String = THEME_DAY
var _reduce_motion: bool = false
var _locale: String = "zh"
var _font_ui: SystemFont = null
var _font_mono: SystemFont = null


func _ready() -> void:
	var store: Node = _store()
	if store != null:
		var t: String = String(store.get_setting("theme", THEME_DAY))
		_theme_id = t if TOKENS.has(t) else THEME_DAY
		_reduce_motion = bool(store.get_setting("reduce_motion", false))
		var l: String = String(store.get_setting("locale", "zh"))
		_locale = l if l == "zh" or l == "en" else "zh"
	_refresh_clear_color()


func _store() -> Node:
	if not is_inside_tree():
		return null
	return get_node_or_null("/root/AppStore")


func _persist(key: String, value: Variant) -> void:
	var store: Node = _store()
	if store != null:
		store.set_setting(key, value)


func _refresh_clear_color() -> void:
	if DisplayServer.get_name() == "headless":
		return
	RenderingServer.set_default_clear_color(color("bg"))


# ---------------------------------------------------------------- theme id
func get_theme_id() -> String:
	return _theme_id


func set_theme_id(theme_id: String) -> void:
	if not TOKENS.has(theme_id):
		push_error("ThemeManager: unknown theme '%s'" % theme_id)
		return
	if theme_id == _theme_id:
		return
	_theme_id = theme_id
	_persist("theme", theme_id)
	_refresh_clear_color()
	theme_changed.emit(theme_id)


func toggle_theme() -> void:
	set_theme_id(THEME_NIGHT if _theme_id == THEME_DAY else THEME_DAY)


# ---------------------------------------------------------------- tokens
func color(token: String) -> Color:
	var table: Dictionary = TOKENS[_theme_id]
	if table.has(token):
		return table[token] as Color
	push_error("ThemeManager: missing token '%s'" % token)
	return table["ink"] as Color


## Full token dictionary for the active theme (pass to UIKit.make_style).
func tokens() -> Dictionary:
	return (TOKENS[_theme_id] as Dictionary).duplicate()


func tokens_for(theme_id: String) -> Dictionary:
	if TOKENS.has(theme_id):
		return (TOKENS[theme_id] as Dictionary).duplicate()
	return tokens()


func font_ui() -> SystemFont:
	if _font_ui == null:
		_font_ui = SystemFont.new()
		_font_ui.font_names = PackedStringArray(FONT_UI)
		_font_ui.subpixel_positioning = TextServer.SUBPIXEL_POSITIONING_AUTO
	return _font_ui


func font_mono() -> SystemFont:
	if _font_mono == null:
		_font_mono = SystemFont.new()
		_font_mono.font_names = PackedStringArray(FONT_MONO)
		_font_mono.subpixel_positioning = TextServer.SUBPIXEL_POSITIONING_AUTO
	return _font_mono


# ---------------------------------------------------------------- Godot Theme
func build_godot_theme() -> Theme:
	var tk: Dictionary = tokens()
	var th := Theme.new()
	th.default_font = font_ui()
	th.default_font_size = SIZE_BODY

	var ui_kit: GDScript = load("res://scripts/core/ui_kit.gd") as GDScript

	# Labels
	th.set_color("font_color", "Label", tk["ink"] as Color)
	th.set_color("font_shadow_color", "Label", Color(0, 0, 0, 0))
	th.set_font_size("font_size", "Label", SIZE_BODY)

	# Buttons
	for state in ["normal", "hover", "pressed", "disabled", "focus"]:
		th.set_stylebox(state, "Button", ui_kit.call("make_style", "button_" + state, tk) as StyleBox)
	th.set_color("font_color", "Button", tk["ink"] as Color)
	th.set_color("font_hover_color", "Button", tk["ink"] as Color)
	th.set_color("font_pressed_color", "Button", tk["ink"] as Color)
	th.set_color("font_focus_color", "Button", tk["ink"] as Color)
	th.set_color("font_disabled_color", "Button", tk["disabled_ink"] as Color)
	th.set_font_size("font_size", "Button", SIZE_BODY)
	th.set_constant("h_separation", "Button", 8)

	# Panels
	th.set_stylebox("panel", "PanelContainer", ui_kit.call("make_style", "card", tk) as StyleBox)
	th.set_stylebox("panel", "Panel", ui_kit.call("make_style", "panel", tk) as StyleBox)

	# Text inputs
	for cls in ["LineEdit", "TextEdit", "CodeEdit"]:
		th.set_stylebox("normal", cls, ui_kit.call("make_style", "input", tk) as StyleBox)
		th.set_stylebox("focus", cls, ui_kit.call("make_style", "input_focus", tk) as StyleBox)
		th.set_color("font_color", cls, tk["ink"] as Color)
		th.set_color("caret_color", cls, tk["accent"] as Color)
		th.set_color("selection_color", cls, tk["accent_soft"] as Color)
		th.set_font_size("font_size", cls, SIZE_BODY)
	th.set_font("font", "CodeEdit", font_mono())
	th.set_font("font", "TextEdit", font_mono())

	# Progress
	th.set_stylebox("background", "ProgressBar", ui_kit.call("make_style", "progress_bg", tk) as StyleBox)
	th.set_stylebox("fill", "ProgressBar", ui_kit.call("make_style", "progress_fill", tk) as StyleBox)
	th.set_color("font_color", "ProgressBar", tk["ink"] as Color)

	# Containers spacing (>= 8 between neighbours)
	for cls in ["HBoxContainer", "VBoxContainer"]:
		th.set_constant("separation", cls, 12)

	# Tooltips / popups
	th.set_stylebox("panel", "TooltipPanel", ui_kit.call("make_style", "tooltip", tk) as StyleBox)
	th.set_color("font_color", "TooltipLabel", tk["ink"] as Color)
	th.set_stylebox("panel", "PopupPanel", ui_kit.call("make_style", "card", tk) as StyleBox)
	return th


func apply_to_control(root_ctrl: Control) -> void:
	if root_ctrl == null:
		return
	root_ctrl.theme = build_godot_theme()


# ---------------------------------------------------------------- motion / locale
func is_reduce_motion() -> bool:
	return _reduce_motion


func set_reduce_motion(enabled: bool) -> void:
	if enabled == _reduce_motion:
		return
	_reduce_motion = enabled
	_persist("reduce_motion", enabled)
	reduce_motion_changed.emit(enabled)


## Returns 0.0 when reduce-motion is on, else the requested duration.
func motion_duration(seconds: float) -> float:
	return 0.0 if _reduce_motion else seconds


func get_locale() -> String:
	return _locale


func set_locale(locale: String) -> void:
	if locale != "zh" and locale != "en":
		push_error("ThemeManager: unsupported locale '%s'" % locale)
		return
	if locale == _locale:
		return
	_locale = locale
	_persist("locale", locale)
	locale_changed.emit(locale)
