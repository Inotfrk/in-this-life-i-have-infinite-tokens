extends HBoxContainer
## Finder 风格面包屑路径栏 + 返回按钮（UI-10）。

signal breadcrumb_clicked(depth: int)
signal back_pressed()

var _items: Array[Dictionary] = []
var _back_btn: Button = null


func _ready() -> void:
	add_theme_constant_override("separation", 6)
	_ensure_back_btn()
	ThemeManager.theme_changed.connect(_on_theme_changed)
	apply_theme()


func _ensure_back_btn() -> void:
	if _back_btn != null and is_instance_valid(_back_btn):
		return
	_back_btn = UIKit.make_button("返回", Vector2(72, 44), "secondary", ThemeManager.tokens())
	_back_btn.name = "BackBtn"
	_back_btn.pressed.connect(_on_back_pressed)
	add_child(_back_btn)


func _on_theme_changed(_id: String) -> void:
	apply_theme()
	_rebuild()


func apply_theme() -> void:
	if _back_btn != null:
		UIKit.style_button(_back_btn, "secondary", ThemeManager.tokens())


func set_breadcrumbs(items: Array[Dictionary]) -> void:
	_items = []
	for it in items:
		_items.append(it.duplicate(true))
	_rebuild()


func _rebuild() -> void:
	_ensure_back_btn()
	for ch in get_children():
		if ch != _back_btn:
			remove_child(ch)
			ch.queue_free()
	var tk: Dictionary = ThemeManager.tokens()
	_back_btn.visible = not _items.is_empty()
	for i in _items.size():
		if i > 0:
			var sep := UIKit.make_icon("chevron_right", tk["ink_muted"] as Color, 14.0)
			sep.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			add_child(sep)
		var entry: Dictionary = _items[i]
		var depth: int = int(entry.get("depth", i))
		var label: String = String(entry.get("label", ""))
		var is_last: bool = (i == _items.size() - 1)
		var btn: Button = UIKit.make_button(label, Vector2(44, 44), "ghost", tk)
		btn.name = "Crumb_%d" % depth
		if is_last:
			var pill: StyleBoxFlat = UIKit.make_style("pill_accent", tk) as StyleBoxFlat
			pill.content_margin_left = 14
			pill.content_margin_right = 14
			pill.content_margin_top = 8
			pill.content_margin_bottom = 8
			btn.add_theme_stylebox_override("normal", pill)
			btn.add_theme_color_override("font_color", tk["accent"] as Color)
		else:
			btn.add_theme_color_override("font_color", tk["ink_muted"] as Color)
		btn.pressed.connect(_on_crumb_pressed.bind(depth, btn))
		add_child(btn)


func _on_crumb_pressed(depth: int, btn: Button) -> void:
	AudioManager.play_click()
	UIKit.animate_press(btn)
	breadcrumb_clicked.emit(depth)


func _on_back_pressed() -> void:
	AudioManager.play_click()
	UIKit.animate_press(_back_btn)
	back_pressed.emit()
