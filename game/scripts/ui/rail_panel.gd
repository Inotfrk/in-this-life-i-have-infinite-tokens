extends PanelContainer
## 右缘可折叠编号列表（UI-12 / UI-13）：展开 76px，折叠 48px；底部灯泡仅发提示信号。

signal item_selected(item_id: String)
signal hint_requested()

const WIDTH_EXPANDED := 76.0
const WIDTH_COLLAPSED := 48.0
const RailItemScene := preload("res://scenes/ui/rail_item.tscn")

@onready var _items_box: VBoxContainer = $RailVBox/RailItems
@onready var _hint_btn: Button = $RailVBox/HintBulbBtn

var _items: Array[Dictionary] = []
var _active_id: String = ""
var _collapsed: bool = false
var _tween: Tween = null


class BulbIcon extends Control:
	var icon_color: Color = Color(0.85, 0.51, 0.17)

	func _draw() -> void:
		var c: Vector2 = size * 0.5 + Vector2(0, -2)
		draw_arc(c, 8.0, deg_to_rad(135), deg_to_rad(405), 20, icon_color, 2.0, true)
		draw_line(c + Vector2(-4.5, 6.5), c + Vector2(4.5, 6.5), icon_color, 2.0, true)
		draw_line(c + Vector2(-3.0, 9.5), c + Vector2(3.0, 9.5), icon_color, 2.0, true)
		draw_line(c + Vector2(0, -13), c + Vector2(0, -11), icon_color, 1.8, true)
		draw_line(c + Vector2(-11, -6), c + Vector2(-9, -5), icon_color, 1.8, true)
		draw_line(c + Vector2(11, -6), c + Vector2(9, -5), icon_color, 1.8, true)


func _ready() -> void:
	_setup_hint_button()
	if _hint_btn != null:
		_hint_btn.pressed.connect(_on_hint_pressed)
	ThemeManager.theme_changed.connect(_on_theme_changed)
	apply_theme()


func _setup_hint_button() -> void:
	if _hint_btn == null:
		return
	_hint_btn.custom_minimum_size = Vector2(44, 52)
	_hint_btn.focus_mode = Control.FOCUS_ALL
	_hint_btn.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_hint_btn.tooltip_text = "步骤提示（不替你完成）"
	_hint_btn.text = ""
	if _hint_btn.get_node_or_null("BulbIcon") == null:
		var icon := BulbIcon.new()
		icon.name = "BulbIcon"
		icon.set_anchors_preset(Control.PRESET_FULL_RECT)
		icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_hint_btn.add_child(icon)


func _on_theme_changed(_id: String) -> void:
	apply_theme()


func apply_theme() -> void:
	var tk: Dictionary = ThemeManager.tokens()
	var sb: StyleBoxFlat = UIKit.make_style("panel", tk) as StyleBoxFlat
	sb.bg_color = tk["glass_surface"] as Color
	sb.set_corner_radius_all(22)
	sb.shadow_color = tk["shadow_soft"] as Color
	sb.shadow_size = 14
	sb.shadow_offset = Vector2(0, 4)
	sb.content_margin_left = 2
	sb.content_margin_right = 2
	sb.content_margin_top = 8
	sb.content_margin_bottom = 8
	add_theme_stylebox_override("panel", sb)
	if _hint_btn != null:
		UIKit.style_button(_hint_btn, "secondary", tk)
		var icon := _hint_btn.get_node_or_null("BulbIcon") as BulbIcon
		if icon != null:
			icon.icon_color = tk["warning"] as Color
			icon.queue_redraw()
	_rebuild_items()


func set_items(items: Array[Dictionary], active_id: String = "") -> void:
	_items = []
	for it in items:
		_items.append(it.duplicate(true))
	_active_id = active_id
	_rebuild_items()


func set_collapsed(collapsed: bool, animate: bool = true) -> void:
	_collapsed = collapsed
	AppStore.set_setting("rail_collapsed", collapsed)
	var target_w: float = WIDTH_COLLAPSED if collapsed else WIDTH_EXPANDED
	var dur: float = ThemeManager.motion_duration(0.18) if (animate and is_inside_tree()) else 0.0
	if _tween != null and _tween.is_valid() and _tween.is_running():
		_tween.kill()
	if dur <= 0.0:
		custom_minimum_size.x = target_w
	else:
		_tween = create_tween()
		_tween.tween_property(self, "custom_minimum_size:x", target_w, dur).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	_rebuild_items()


func is_collapsed() -> bool:
	return _collapsed


func get_visible_item_count() -> int:
	return _items_box.get_child_count() if _items_box != null else 0


func _rebuild_items() -> void:
	if _items_box == null:
		return
	for ch in _items_box.get_children():
		_items_box.remove_child(ch)
		ch.queue_free()
	var tk: Dictionary = ThemeManager.tokens()
	var has_important := false
	for it in _items:
		if bool(it.get("important", false)):
			has_important = true
			break
	for it in _items:
		if _collapsed and has_important and not bool(it.get("important", false)):
			continue
		var btn: Button = RailItemScene.instantiate() as Button
		var id: String = String(it.get("id", ""))
		var num: String = String(it.get("num", ""))
		var label: String = String(it.get("label", ""))
		var is_toggle: bool = bool(it.get("toggle", false))
		var is_on: bool = bool(it.get("on", false))
		btn.custom_minimum_size = Vector2(44, 48)
		btn.focus_mode = Control.FOCUS_ALL
		btn.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		btn.tooltip_text = label if label != "" else num
		if _collapsed:
			btn.text = num if num != "" else label.left(2)
		else:
			btn.text = ("%s\n%s" % [num, label.left(4)]) if (num != "" and label != "") else (num if num != "" else label)
		btn.add_theme_font_size_override("font_size", 13 if not _collapsed else 15)
		var is_selected: bool = (id == _active_id) or (is_toggle and is_on)
		UIKit.style_button(btn, "primary" if is_selected else "ghost", tk)
		var sb_n: StyleBoxFlat = btn.get_theme_stylebox("normal").duplicate() as StyleBoxFlat
		sb_n.content_margin_left = 4
		sb_n.content_margin_right = 4
		sb_n.content_margin_top = 4
		sb_n.content_margin_bottom = 4
		btn.add_theme_stylebox_override("normal", sb_n)
		for state in ["hover", "pressed"]:
			var sb_s: StyleBoxFlat = btn.get_theme_stylebox(state).duplicate() as StyleBoxFlat
			sb_s.content_margin_left = 4
			sb_s.content_margin_right = 4
			sb_s.content_margin_top = 4
			sb_s.content_margin_bottom = 4
			btn.add_theme_stylebox_override(state, sb_s)
		btn.pressed.connect(_on_item_pressed.bind(id, btn))
		_items_box.add_child(btn)


func _on_item_pressed(item_id: String, btn: Button) -> void:
	AudioManager.play_click()
	UIKit.animate_press(btn)
	item_selected.emit(item_id)


func _on_hint_pressed() -> void:
	AudioManager.play_click()
	UIKit.animate_press(_hint_btn)
	hint_requested.emit()
