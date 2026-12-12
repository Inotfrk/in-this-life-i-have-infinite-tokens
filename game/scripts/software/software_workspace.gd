extends Control
## 软件课程入口：CPU、RAM/寻址与布尔逻辑三个独立实验。

signal lesson_selected(lesson_id: String)
signal lesson_completed(lesson_id: String)
signal progress_changed(ratio: float)

const UI := preload("res://scripts/core/ui_kit.gd")
const CPUSceneScript := preload("res://scripts/software/cpu_lab.gd")
const RAMSceneScript := preload("res://scripts/software/ram_addressing_lab.gd")
const BooleanSceneScript := preload("res://scripts/software/boolean_lab.gd")
const LESSONS := [
	{"id": "cpu", "progress_id": "SW-CPU-01", "title": "CPU 取指与执行", "tag": "Cambridge 0478 / 9618", "description": "逐步追踪 PC、MAR、MDR、CIR 与 ACC，观察控制单元如何调度 ALU。", "first": "先预测下一步：PC 中的地址会送到哪里？"},
	{"id": "ram", "progress_id": "SW-RAM-01", "title": "RAM 与寻址", "tag": "立即 · 直接 · 间接", "description": "修改操作数和 RAM 单元，比较地址、数据与真正发生的访存路径。", "first": "先选一种寻址方式，再预测最后读出的值。"},
	{"id": "boolean", "progress_id": "SW-BOOL-01", "title": "布尔逻辑", "tag": "Boolean logic", "description": "操作输入、门电路与真值表，自己验证每一行输出。", "first": "从切换 A / B 输入并选择逻辑门开始。"},
]

var _shell: Node
var _active_lab: String = ""
var _completed_ids: Array[String] = []
var _outer: VBoxContainer
var _title: Label
var _subtitle: Label
var _menu: VBoxContainer
var _lab_host: VBoxContainer
var _back_btn: Button


func _ready() -> void:
	name = "SoftwareWorkspace"
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_build_shell()
	_restore_completions()
	_show_catalog()
	_sync_shell()
	var tm := _autoload("ThemeManager")
	if tm != null and tm.has_signal("theme_changed"):
		tm.connect("theme_changed", _on_theme_changed)


func _autoload(node_name: String) -> Node:
	var loop := Engine.get_main_loop()
	return (loop as SceneTree).root.get_node_or_null(node_name) if loop is SceneTree else null


func _tokens() -> Dictionary:
	var tm := _autoload("ThemeManager")
	return tm.call("tokens") if tm != null else UI._default_tokens()


func _on_theme_changed(_theme_id: String) -> void:
	if _active_lab == "":
		_show_catalog()
	else:
		_style_chrome()


func _build_shell() -> void:
	var margin := MarginContainer.new()
	margin.name = "CourseMargin"
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for edge in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + edge, 14)
	add_child(margin)
	var scroll := ScrollContainer.new()
	scroll.name = "CourseScroll"
	scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	margin.add_child(scroll)
	_outer = VBoxContainer.new()
	_outer.name = "CourseContent"
	_outer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_outer.add_theme_constant_override("separation", 12)
	scroll.add_child(_outer)
	_outer.add_child(_make_label("软件与计算机系统", 28, "ink", "CourseTitle"))
	_subtitle = _make_label("课程按 Cambridge 0478 / 9618 的处理器与存储概念组织。美国高中进阶内容作为延伸，不代表 AP 课程考纲。", 15, "ink_muted", "CourseSubtitle")
	_subtitle.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_outer.add_child(_subtitle)
	_back_btn = _make_button("← 返回课程目录", "CourseBackBtn", "secondary")
	_back_btn.visible = false
	_back_btn.pressed.connect(return_to_catalog)
	_outer.add_child(_back_btn)
	_title = _make_label("", 22, "ink", "LessonTitle")
	_outer.add_child(_title)
	_menu = VBoxContainer.new()
	_menu.name = "LessonMenu"
	_menu.add_theme_constant_override("separation", 10)
	_outer.add_child(_menu)
	_lab_host = VBoxContainer.new()
	_lab_host.name = "LabHost"
	_lab_host.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_lab_host.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_lab_host.visible = false
	_outer.add_child(_lab_host)
	_style_chrome()


func _style_chrome() -> void:
	var tk := _tokens()
	for c in [_title, _subtitle]:
		if c is Label:
			(c as Label).add_theme_color_override("font_color", tk["ink"] if c == _title else tk["ink_muted"])
	if _back_btn != null:
		UI.style_button(_back_btn, "secondary", tk)


func _make_label(text_value: String, font_size: int, token: String, node_name: String) -> Label:
	var label := Label.new()
	label.name = node_name
	label.text = text_value
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_color_override("font_color", _tokens()[token] as Color)
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return label


func _make_button(text_value: String, node_name: String, style: String = "primary") -> Button:
	var button := Button.new()
	button.name = node_name
	button.text = text_value
	button.custom_minimum_size = Vector2(64, 48)
	button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	UI.style_button(button, style, _tokens())
	return button


func _show_catalog() -> void:
	_active_lab = ""
	_back_btn.visible = false
	_title.text = "先选一个实验"
	_title.visible = true
	_subtitle.visible = true
	_subtitle.text = "推荐从 CPU 取指开始：按提示预测、提交答案，再逐步观察真实的寄存器与总线变化。"
	_menu.visible = true
	_lab_host.visible = false
	for child in _menu.get_children():
		_menu.remove_child(child)
		child.queue_free()
	for lesson in LESSONS:
		var card := PanelContainer.new()
		card.name = "LessonCard_" + String(lesson["id"])
		card.add_theme_stylebox_override("panel", UI.make_style("card", _tokens()))
		var body := VBoxContainer.new()
		body.add_theme_constant_override("separation", 5)
		card.add_child(body)
		var title := _make_label(String(lesson["title"]), 19, "ink", "CardTitle_" + String(lesson["id"]))
		body.add_child(title)
		var tag := _make_label(String(lesson["tag"]), 13, "accent", "CardTag_" + String(lesson["id"]))
		body.add_child(tag)
		var description := _make_label(String(lesson["description"]), 15, "ink_muted", "CardDescription_" + String(lesson["id"]))
		body.add_child(description)
		var first_step := _make_label("第一步：" + String(lesson["first"]), 14, "ink_muted", "FirstStep_" + String(lesson["id"]))
		body.add_child(first_step)
		var action := _make_button("开始实验", "StartLesson_" + String(lesson["id"]))
		action.pressed.connect(select_lesson.bind(String(lesson["id"])))
		body.add_child(action)
		var progress := _make_label("已完成" if _is_lesson_completed(String(lesson["progress_id"])) else "尚未完成", 13, "success" if _is_lesson_completed(String(lesson["progress_id"])) else "ink_muted", "LessonStatus_" + String(lesson["id"]))
		body.add_child(progress)
		_menu.add_child(card)


func select_lesson(lesson_id: String) -> bool:
	if _active_lab == lesson_id:
		return true
	var lesson: Dictionary = _find_lesson(lesson_id)
	if lesson.is_empty():
		return false
	_clear_lab()
	_active_lab = lesson_id
	_back_btn.visible = true
	_title.text = String(lesson["title"])
	_title.visible = true
	_subtitle.visible = false
	_menu.visible = false
	_lab_host.visible = true
	var component: Control
	match lesson_id:
		"cpu":
			component = CPUSceneScript.new()
		"ram":
			component = RAMSceneScript.new()
		"boolean":
			component = BooleanSceneScript.new()
	component.name = "ActiveLab_" + lesson_id
	component.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	component.size_flags_vertical = Control.SIZE_EXPAND_FILL
	if component.has_signal("completed"):
		component.connect("completed", _on_lab_completed.bind(lesson_id))
	_lab_host.add_child(component)
	component.name = "ActiveLab_" + lesson_id
	lesson_selected.emit(lesson_id)
	_sync_shell()
	return true


func return_to_catalog() -> void:
	_clear_lab()
	_show_catalog()
	_sync_shell()


func _clear_lab() -> void:
	if _lab_host == null:
		return
	for child in _lab_host.get_children():
		_lab_host.remove_child(child)
		child.queue_free()


func _find_lesson(lesson_id: String) -> Dictionary:
	for lesson in LESSONS:
		if String(lesson["id"]) == lesson_id:
			return lesson
	return {}


func _on_lab_completed(lesson_id: String) -> void:
	var lesson := _find_lesson(lesson_id)
	if lesson.is_empty():
		return
	var progress_id := String(lesson["progress_id"])
	if _is_lesson_completed(progress_id):
		return
	var store := _autoload("AppStore")
	if store != null and store.has_method("record_completion"):
		store.call("record_completion", "software", progress_id, {"lab": lesson_id, "completed": true})
	if not _completed_ids.has(progress_id):
		_completed_ids.append(progress_id)
	lesson_completed.emit(lesson_id)
	progress_changed.emit(progress())
	_sync_shell()


func _restore_completions() -> void:
	for lesson in LESSONS:
		if _is_lesson_completed(String(lesson["progress_id"])):
			_completed_ids.append(String(lesson["progress_id"]))


func _is_lesson_completed(progress_id: String) -> bool:
	if _completed_ids.has(progress_id):
		return true
	var store := _autoload("AppStore")
	return store != null and store.has_method("is_completed") and bool(store.call("is_completed", "software", progress_id))


func progress() -> float:
	var count := 0
	for lesson in LESSONS:
		if _is_lesson_completed(String(lesson["progress_id"])):
			count += 1
	return float(count) / float(LESSONS.size())


func _sync_shell() -> void:
	if _shell == null or not is_instance_valid(_shell):
		return
	var items: Array[Dictionary] = []
	for lesson in LESSONS:
		var prefix := "✓ " if _is_lesson_completed(String(lesson["progress_id"])) else ""
		items.append({"id": String(lesson["id"]), "label": prefix + String(lesson["title"])})
	if _shell.has_method("set_rail_items"):
		_shell.call("set_rail_items", items, _active_lab)
	if _shell.has_method("set_tray_items"):
		_shell.call("set_tray_items", items)
	if _shell.has_method("set_progress"):
		_shell.call("set_progress", progress(), "完成三个软件实验以掌握处理器与存储基础", "软件 · 计算机系统", false)


func bind_shell(shell: Node) -> void:
	_shell = shell
	if _shell != null and _shell.has_signal("rail_item_selected"):
		if not _shell.is_connected("rail_item_selected", _on_rail_item_selected):
			_shell.connect("rail_item_selected", _on_rail_item_selected)
	elif _shell != null and _shell.has_signal("rail_item_pressed"):
		if not _shell.is_connected("rail_item_pressed", _on_rail_item_selected):
			_shell.connect("rail_item_pressed", _on_rail_item_selected)
	_sync_shell()


func unbind_shell() -> void:
	if _shell != null and is_instance_valid(_shell):
		for signal_name in ["rail_item_selected", "rail_item_pressed"]:
			if _shell.has_signal(signal_name) and _shell.is_connected(signal_name, _on_rail_item_selected):
				_shell.disconnect(signal_name, _on_rail_item_selected)
	_shell = null


func _on_rail_item_selected(item_id: String) -> void:
	if _find_lesson(item_id).is_empty():
		return
	if _active_lab == item_id:
		return_to_catalog()
	else:
		select_lesson(item_id)
