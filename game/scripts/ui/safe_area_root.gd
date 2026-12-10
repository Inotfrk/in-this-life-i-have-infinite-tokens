extends MarginContainer
## 安全区根容器：把刘海/圆角/Home 条换算成边距；可选避让 iPad 软键盘。

@export var avoid_virtual_keyboard: bool = false:
	set(value):
		avoid_virtual_keyboard = value
		if is_inside_tree():
			set_process(value and DisplayServer.has_feature(DisplayServer.FEATURE_VIRTUAL_KEYBOARD))
@export var min_pad: Vector4 = Vector4(16, 12, 16, 12)

var last_margins: Dictionary = {}
var keyboard_inset: int = 0
var _last_kb: int = -1
var _applying: bool = false


func _ready() -> void:
	resized.connect(_on_resized)
	set_process(avoid_virtual_keyboard and DisplayServer.has_feature(DisplayServer.FEATURE_VIRTUAL_KEYBOARD))
	refresh()


func _process(_delta: float) -> void:
	if not avoid_virtual_keyboard:
		return
	var kb: int = _read_keyboard_height()
	if kb != _last_kb:
		refresh()


func _on_resized() -> void:
	if not _applying:
		refresh()


func _read_keyboard_height() -> int:
	if not DisplayServer.has_feature(DisplayServer.FEATURE_VIRTUAL_KEYBOARD):
		return 0
	return DisplayServer.virtual_keyboard_get_height()


## 读取系统安全区并应用，返回最终四边距。
func refresh() -> Dictionary:
	var safe: Rect2i = DisplayServer.get_display_safe_area()
	var win: Vector2i = DisplayServer.window_get_size()
	# 桌面窗口的原点不等于整块屏幕原点，不能把任务栏/窗口坐标当成刘海。
	if DisplayServer.get_name() in ["Windows", "macOS", "X11", "Wayland"] and DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_WINDOWED:
		safe = Rect2i(Vector2i.ZERO, win)
	var kb: int = _read_keyboard_height() if avoid_virtual_keyboard else 0
	_last_kb = kb
	return apply_insets(safe, win, kb)


## 纯参数入口（无头测试可直接注入模拟刘海与键盘高度）。
func apply_insets(safe_rect: Rect2i, win_size: Vector2i, kb_px: int = 0) -> Dictionary:
	_applying = true
	var vp: Vector2 = get_viewport_rect().size if is_inside_tree() else Vector2(win_size)
	var m: Dictionary = SafeAreaUtil.compute_margins(safe_rect, win_size, vp, min_pad)
	var bottom: int = int(m["bottom"])
	keyboard_inset = 0
	if avoid_virtual_keyboard:
		keyboard_inset = SafeAreaUtil.compute_keyboard_inset(kb_px, win_size.y, vp.y)
		bottom = maxi(bottom, keyboard_inset)
	m["bottom"] = bottom
	add_theme_constant_override("margin_left", int(m["left"]))
	add_theme_constant_override("margin_top", int(m["top"]))
	add_theme_constant_override("margin_right", int(m["right"]))
	add_theme_constant_override("margin_bottom", bottom)
	last_margins = m
	_applying = false
	return m
