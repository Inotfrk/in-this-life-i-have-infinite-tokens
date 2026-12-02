class_name UIKit
extends RefCounted
## 统一 UI 工具箱：颜色、字体、卡片、按钮、进度条。
## 两个迁移过来的应用（装机工坊 / 硬件课）都用它，保证观感一致。
## 用法：直接 UIKit.panel(parent, {...}) 建节点，不要手写 .tscn 里的大段样式。

# ---------------------------------------------------------------- 深色（装机工坊）
const DARK_BG := Color("#0b0d10")
const DARK_PANEL := Color("#101317")
const DARK_CARD := Color("#171b21")
const DARK_CARD_HI := Color("#1f242c")
const DARK_LINE := Color("#272d36")
const TEXT := Color("#e7ebf2")
const TEXT_SOFT := Color("#9aa4b2")
const TEXT_DIM := Color("#6b7482")
const GOLD := Color("#e8ab38")
const TEAL := Color("#2ec4b6")
const SKY := Color("#6fd4ff")
const DANGER := Color("#e2615c")
const OK := Color("#57c98a")

# ---------------------------------------------------------------- 纸质（硬件课）
const PAPER := Color("#f3e7cd")
const PAPER_DEEP := Color("#d9c6a1")
const INK := Color("#22333b")
const INK_SOFT := Color("#4b5d63")
const BOARD := Color("#1c6b5b")
const BOARD_DEEP := Color("#0f3d3e")

static var _font: Font = null
static var _theme: Theme = null

## 中文字体：优先 Windows / iPad / Linux 上都有的系统字体，不往仓库塞字体文件。
static func font() -> Font:
	if _font == null:
		var sys := SystemFont.new()
		sys.font_names = PackedStringArray([
			"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC",
			"Source Han Sans CN", "Noto Sans SC", "Droid Sans Fallback", "sans-serif",
		])
		sys.allow_system_fallback = true
		_font = sys
	return _font

## 全局 Theme：字号 + 默认字体，挂到根节点即可。
static func theme() -> Theme:
	if _theme == null:
		var t := Theme.new()
		t.default_font = font()
		t.default_font_size = 15
		_theme = t
	return _theme

static func apply_theme(root: Control) -> void:
	root.theme = theme()

# ---------------------------------------------------------------- 基础样式
static func box(bg: Color, radius: int = 14, border: Color = Color(0, 0, 0, 0), border_w: int = 1,
		pad: int = 12) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.corner_radius_top_left = radius
	sb.corner_radius_top_right = radius
	sb.corner_radius_bottom_left = radius
	sb.corner_radius_bottom_right = radius
	sb.border_color = border
	sb.set_border_width_all(border_w if border.a > 0.0 else 0)
	sb.content_margin_left = pad
	sb.content_margin_right = pad
	sb.content_margin_top = pad
	sb.content_margin_bottom = pad
	sb.anti_aliasing = true
	return sb

static func panel(parent: Node, bg: Color = DARK_CARD, radius: int = 14,
		border: Color = Color(0, 0, 0, 0), pad: int = 12) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", box(bg, radius, border, 1, pad))
	if parent:
		parent.add_child(p)
	return p

static func vbox(parent: Node, sep: int = 10) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", sep)
	if parent:
		parent.add_child(v)
	return v

static func hbox(parent: Node, sep: int = 10) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", sep)
	if parent:
		parent.add_child(h)
	return h

static func label(parent: Node, text: String, size: int = 15, color: Color = TEXT,
		wrap: bool = false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if parent:
		parent.add_child(l)
	return l

static func rich(parent: Node, bbcode: String = "", size: int = 15) -> RichTextLabel:
	var r := RichTextLabel.new()
	r.bbcode_enabled = true
	r.fit_content = true
	r.add_theme_font_size_override("normal_font_size", size)
	r.add_theme_font_size_override("bold_font_size", size)
	r.add_theme_font_size_override("italics_font_size", size)
	r.text = bbcode
	r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if parent:
		parent.add_child(r)
	return r

static func button(parent: Node, text: String, kind: String = "ghost", size: int = -1) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", size if size > 0 else 15)
	match kind:
		"solid":
			b.add_theme_stylebox_override("normal", box(DARK_CARD_HI, 10, DARK_LINE, 1, 8))
			b.add_theme_stylebox_override("hover", box(Color("#2a3139"), 10, GOLD, 1, 8))
			b.add_theme_stylebox_override("pressed", box(Color("#0e1116"), 10, GOLD, 1, 8))
			b.add_theme_color_override("font_color", TEXT)
		"gold":
			b.add_theme_stylebox_override("normal", box(GOLD, 10, Color(0, 0, 0, 0), 0, 8))
			b.add_theme_stylebox_override("hover", box(Color("#f2bd57"), 10, Color(0, 0, 0, 0), 0, 8))
			b.add_theme_stylebox_override("pressed", box(Color("#c9902b"), 10, Color(0, 0, 0, 0), 0, 8))
			b.add_theme_color_override("font_color", Color("#1b1408"))
		"danger":
			b.add_theme_stylebox_override("normal", box(Color("#2a1518"), 10, DANGER, 1, 8))
			b.add_theme_stylebox_override("hover", box(Color("#3a1c20"), 10, DANGER, 1, 8))
			b.add_theme_color_override("font_color", Color("#f4b7b4"))
		"paper":
			b.add_theme_stylebox_override("normal", box(PAPER, 10, PAPER_DEEP, 1, 8))
			b.add_theme_stylebox_override("hover", box(Color("#fbf1de"), 10, GOLD, 2, 8))
			b.add_theme_color_override("font_color", INK)
		_:
			b.add_theme_stylebox_override("normal", box(Color(0, 0, 0, 0), 10, DARK_LINE, 1, 8))
			b.add_theme_stylebox_override("hover", box(Color("#1c222a"), 10, GOLD, 1, 8))
			b.add_theme_stylebox_override("pressed", box(Color("#0e1116"), 10, GOLD, 1, 8))
			b.add_theme_color_override("font_color", TEXT)
			b.add_theme_color_override("font_hover_color", GOLD)
	if parent:
		parent.add_child(b)
	return b

static func chip(parent: Node, text: String, color: Color = TEXT_SOFT, bg: Color = Color("#1b2027")) -> PanelContainer:
	var p := panel(parent, bg, 999, Color(0, 0, 0, 0), 6)
	var l := label(p, text, 12, color)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return p

static func progress(parent: Node, fill: Color = GOLD, height: int = 8) -> ProgressBar:
	var pb := ProgressBar.new()
	pb.show_percentage = false
	pb.custom_minimum_size = Vector2(0, height)
	var bg := box(Color("#20262e"), height / 2, Color(0, 0, 0, 0), 0, 0)
	var fg := box(fill, height / 2, Color(0, 0, 0, 0), 0, 0)
	pb.add_theme_stylebox_override("background", bg)
	pb.add_theme_stylebox_override("fill", fg)
	if parent:
		parent.add_child(pb)
	return pb

## 占位空白：竖向/横向撑开或固定高度
static func spacer(parent: Node, h: float = 8.0, expand: bool = false) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(0, h)
	if expand:
		c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if parent:
		parent.add_child(c)
	return c

static func hline(parent: Node, color: Color = DARK_LINE) -> Panel:
	var p := Panel.new()
	p.custom_minimum_size = Vector2(0, 1)
	p.add_theme_stylebox_override("panel", box(color, 0, Color(0, 0, 0, 0), 0, 0))
	if parent:
		parent.add_child(p)
	return p

## 带标题的小节：返回内容容器，调用方往里塞东西
static func section(parent: Node, title: String, hint: String = "") -> VBoxContainer:
	var wrap := vbox(parent, 6)
	var head := hbox(wrap, 8)
	label(head, title, 14, TEXT)
	if hint != "":
		var h := label(head, hint, 11, TEXT_DIM)
		h.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var body := vbox(wrap, 8)
	return body

## 悬浮提示（3 秒后消失）
static func toast(parent: Node, text: String, color: Color = GOLD) -> Control:
	var p := panel(parent, Color(0.08, 0.09, 0.11, 0.94), 12, color, 10)
	p.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label(p, text, 14, TEXT)
	p.set_meta("life", 3.0)
	var killer := p.create_tween()
	killer.tween_interval(2.4)
	killer.tween_property(p, "modulate:a", 0.0, 0.5)
	killer.tween_callback(p.queue_free)
	return p
