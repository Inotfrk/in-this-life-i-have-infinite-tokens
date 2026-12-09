extends Control
## 斜线填充进度条：圆角轨道 + 45° 间距 10px 的斜纹填充。scrubbable 时可横向拖动。

signal progress_scrubbed(new_value: float)

const STRIPE_GAP := 10.0

@export var value: float = 0.0:
	set(v):
		value = clampf(v, 0.0, 1.0)
		queue_redraw()
@export var scrubbable: bool = false:
	set(v):
		scrubbable = v
		mouse_filter = Control.MOUSE_FILTER_STOP if v else Control.MOUSE_FILTER_IGNORE
		if not v:
			_dragging = false
		queue_redraw()

var _dragging: bool = false


func _ready() -> void:
	custom_minimum_size.y = maxf(custom_minimum_size.y, 26.0)
	mouse_filter = Control.MOUSE_FILTER_STOP if scrubbable else Control.MOUSE_FILTER_IGNORE
	ThemeManager.theme_changed.connect(_on_theme_changed)


func _on_theme_changed(_id: String) -> void:
	queue_redraw()


func _draw() -> void:
	var tk: Dictionary = ThemeManager.tokens()
	var h: float = size.y
	var w: float = size.x
	if w <= 0.0 or h <= 0.0:
		return
	draw_style_box(UIKit.make_style("progress_bg", tk), Rect2(0, 0, w, h))
	var fw: float = w * value
	var accent: Color = tk["accent"] as Color
	if fw > 1.0:
		var fill := StyleBoxFlat.new()
		fill.bg_color = tk["accent_soft"] as Color
		fill.set_corner_radius_all(int(h * 0.5))
		fill.anti_aliasing = true
		draw_style_box(fill, Rect2(0, 0, maxf(fw, h), h))
		var lo: float = 5.0
		var hi: float = maxf(fw - 5.0, lo)
		var x0: float = -h
		var inner_h: float = h - 6.0
		while x0 < fw:
			# 线段 (x0, h-3) -> (x0+inner_h, 3)；裁剪到 [lo, hi]
			var t0: float = clampf((lo - x0) / inner_h, 0.0, 1.0)
			var t1: float = clampf((hi - x0) / inner_h, 0.0, 1.0)
			if t1 > t0:
				var p0 := Vector2(x0 + t0 * inner_h, h - 3.0 - t0 * inner_h)
				var p1 := Vector2(x0 + t1 * inner_h, h - 3.0 - t1 * inner_h)
				draw_line(p0, p1, accent, 2.0, true)
			x0 += STRIPE_GAP
	var border := StyleBoxFlat.new()
	border.draw_center = false
	border.set_border_width_all(1)
	border.border_color = tk["border_strong"] as Color
	border.set_corner_radius_all(int(h * 0.5))
	border.anti_aliasing = true
	draw_style_box(border, Rect2(0, 0, w, h))
	if scrubbable:
		var cx: float = clampf(fw, h * 0.5, w - h * 0.5)
		draw_circle(Vector2(cx, h * 0.5), h * 0.5 - 2.0, tk["surface"] as Color)
		draw_arc(Vector2(cx, h * 0.5), h * 0.5 - 2.0, 0.0, TAU, 28, accent, 2.0, true)


func _gui_input(event: InputEvent) -> void:
	if not scrubbable:
		return
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_LEFT:
			_dragging = mb.pressed
			if mb.pressed:
				scrub_to(mb.position.x)
			accept_event()
	elif event is InputEventMouseMotion and _dragging:
		scrub_to((event as InputEventMouseMotion).position.x)
		accept_event()


## 按局部 x 坐标设置进度并发信号（仅 scrubbable 时有效）。
func scrub_to(x: float) -> void:
	if not scrubbable:
		return
	var v: float = clampf(x / maxf(size.x, 1.0), 0.0, 1.0)
	value = v
	progress_scrubbed.emit(v)
