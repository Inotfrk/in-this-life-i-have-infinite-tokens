extends HBoxContainer
## 底部 6 格配件托盘（UI-14 / OP-11）：固定 6 槽位，超过 6 件自动分页。

signal slot_selected(slot_index: int, item_data: Dictionary)

const PAGE_SIZE := 6
const TraySlotScene := preload("res://scenes/ui/tray_slot.tscn")

@onready var _prev_btn: Button = $PrevPageBtn
@onready var _slots_row: HBoxContainer = $SlotsRow
@onready var _next_btn: Button = $NextPageBtn

var _items: Array[Dictionary] = []
var _selected_id: String = ""
var _page: int = 0
var _slots: Array[Button] = []
var _icon_cache: Dictionary = {}


func _ready() -> void:
	_ensure_slots()
	_setup_nav_btn(_prev_btn, "chevron_left", "上一页")
	_setup_nav_btn(_next_btn, "chevron_right", "下一页")
	if _prev_btn != null:
		_prev_btn.pressed.connect(prev_page)
	if _next_btn != null:
		_next_btn.pressed.connect(next_page)
	ThemeManager.theme_changed.connect(_on_theme_changed)
	apply_theme()
	_render_page()


func _setup_nav_btn(btn: Button, icon_name: String, tip: String) -> void:
	if btn == null:
		return
	btn.custom_minimum_size = Vector2(48, 72)
	btn.focus_mode = Control.FOCUS_ALL
	btn.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	btn.tooltip_text = tip
	btn.text = ""
	if btn.get_node_or_null("NavIcon") == null:
		var ic := UIKit.make_icon(icon_name, ThemeManager.color("ink"), 18.0)
		ic.name = "NavIcon"
		ic.set_anchors_preset(Control.PRESET_CENTER)
		ic.position = Vector2(15, 27)
		btn.add_child(ic)


func _ensure_slots() -> void:
	if _slots_row == null:
		return
	_slots.clear()
	for ch in _slots_row.get_children():
		if ch is Button:
			_slots.append(ch as Button)
	while _slots.size() < PAGE_SIZE:
		var slot: Button = TraySlotScene.instantiate() as Button
		var idx: int = _slots.size()
		slot.name = "Slot%d" % idx
		_slots_row.add_child(slot)
		_slots.append(slot)
	for i in _slots.size():
		var s: Button = _slots[i]
		s.custom_minimum_size = Vector2(96, 76)
		s.focus_mode = Control.FOCUS_ALL
		s.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		if not s.pressed.is_connected(_on_slot_pressed):
			s.pressed.connect(_on_slot_pressed.bind(i))


func _on_theme_changed(_id: String) -> void:
	_icon_cache.clear()
	apply_theme()
	_render_page()


func apply_theme() -> void:
	var tk: Dictionary = ThemeManager.tokens()
	if _prev_btn != null:
		UIKit.style_button(_prev_btn, "secondary", tk)
		var ic := _prev_btn.get_node_or_null("NavIcon")
		if ic != null:
			ic.set("icon_color", tk["ink"])
			ic.queue_redraw()
	if _next_btn != null:
		UIKit.style_button(_next_btn, "secondary", tk)
		var ic := _next_btn.get_node_or_null("NavIcon")
		if ic != null:
			ic.set("icon_color", tk["ink"])
			ic.queue_redraw()


func set_items(items: Array[Dictionary], selected_id: String = "") -> void:
	_items = []
	for it in items:
		_items.append(it.duplicate(true))
	_selected_id = selected_id
	var max_page: int = maxi(0, get_page_count() - 1)
	_page = clampi(_page, 0, max_page)
	_render_page()


func get_page_count() -> int:
	if _items.is_empty():
		return 1
	return ceili(float(_items.size()) / float(PAGE_SIZE))


func get_page() -> int:
	return _page


func get_visible_slot_count() -> int:
	var count := 0
	for s in _slots:
		if s.visible:
			count += 1
	return count


func prev_page() -> void:
	if _page <= 0:
		return
	AudioManager.play_click()
	_page -= 1
	_render_page()


func next_page() -> void:
	if _page >= get_page_count() - 1:
		return
	AudioManager.play_click()
	_page += 1
	_render_page()


func _render_page() -> void:
	_ensure_slots()
	var tk: Dictionary = ThemeManager.tokens()
	var start: int = _page * PAGE_SIZE
	for i in PAGE_SIZE:
		var slot: Button = _slots[i]
		slot.visible = true
		var idx: int = start + i
		var icon_rect: TextureRect = slot.get_node_or_null("SlotPad/SlotVBox/IconRect") as TextureRect
		var lbl: Label = slot.get_node_or_null("SlotPad/SlotVBox/NameLabel") as Label
		if idx < _items.size():
			var item: Dictionary = _items[idx]
			var item_id: String = String(item.get("id", ""))
			var item_name: String = String(item.get("name", item.get("label", item_id)))
			var is_selected: bool = (_selected_id != "" and item_id == _selected_id)
			slot.disabled = false
			slot.tooltip_text = item_name
			if lbl != null:
				lbl.text = item_name
				lbl.add_theme_color_override("font_color", tk["accent"] if is_selected else tk["ink"])
			if icon_rect != null:
				var tex: Texture2D = item.get("icon", null) as Texture2D
				icon_rect.texture = tex if tex != null else _fallback_icon(item_id, is_selected, tk)
				icon_rect.modulate = Color.WHITE
			_style_slot(slot, is_selected, false, tk)
		else:
			slot.disabled = true
			slot.tooltip_text = ""
			if lbl != null:
				lbl.text = ""
			if icon_rect != null:
				icon_rect.texture = null
			_style_slot(slot, false, true, tk)
	var pages: int = get_page_count()
	if _prev_btn != null:
		_prev_btn.disabled = (_page <= 0)
	if _next_btn != null:
		_next_btn.disabled = (_page >= pages - 1)


func _style_slot(slot: Button, selected: bool, empty_slot: bool, tk: Dictionary) -> void:
	UIKit.style_button(slot, "secondary", tk)
	if selected:
		var sel := StyleBoxFlat.new()
		sel.bg_color = tk["accent_soft"] as Color
		sel.set_corner_radius_all(UIKit.RADIUS_BUTTON)
		sel.set_border_width_all(3)
		sel.border_color = tk["accent"] as Color
		sel.anti_aliasing = true
		slot.add_theme_stylebox_override("normal", sel)
		slot.add_theme_stylebox_override("hover", sel)
		slot.add_theme_stylebox_override("pressed", sel)
	elif empty_slot:
		var emp := StyleBoxFlat.new()
		emp.bg_color = Color((tk["surface_alt"] as Color), 0.45)
		emp.set_corner_radius_all(UIKit.RADIUS_BUTTON)
		emp.set_border_width_all(1)
		emp.border_color = tk["border_subtle"] as Color
		emp.anti_aliasing = true
		slot.add_theme_stylebox_override("disabled", emp)


func _on_slot_pressed(slot_index: int) -> void:
	var idx: int = _page * PAGE_SIZE + slot_index
	if idx < 0 or idx >= _items.size():
		return
	var item: Dictionary = _items[idx]
	_selected_id = String(item.get("id", ""))
	AudioManager.play_click()
	if slot_index >= 0 and slot_index < _slots.size():
		UIKit.animate_press(_slots[slot_index])
	_render_page()
	slot_selected.emit(idx, item.duplicate(true))


func _fallback_icon(item_id: String, selected: bool, tk: Dictionary) -> Texture2D:
	var key := "%s_%s_%s" % [item_id, str(selected), ThemeManager.get_theme_id()]
	if _icon_cache.has(key):
		return _icon_cache[key] as Texture2D
	var sz := 38
	var img := Image.create(sz, sz, false, Image.FORMAT_RGBA8)
	var bg: Color = (tk["accent"] if selected else tk["surface_alt"]) as Color
	var fg: Color = (tk["accent_ink"] if selected else tk["accent"]) as Color
	var border: Color = tk["border_strong"] as Color
	img.fill(Color(0, 0, 0, 0))
	for y in sz:
		for x in sz:
			var dx: int = mini(x, sz - 1 - x)
			var dy: int = mini(y, sz - 1 - y)
			var corner: bool = (dx + dy) < 5
			if corner:
				continue
			if dx == 0 or dy == 0 or (dx + dy == 5):
				img.set_pixel(x, y, border)
			elif x >= 11 and x <= 26 and y >= 11 and y <= 26:
				if x == 11 or x == 26 or y == 11 or y == 26 or (x >= 16 and x <= 21 and y >= 16 and y <= 21):
					img.set_pixel(x, y, fg)
				else:
					img.set_pixel(x, y, bg)
			else:
				img.set_pixel(x, y, bg)
	var tex := ImageTexture.create_from_image(img)
	_icon_cache[key] = tex
	return tex
