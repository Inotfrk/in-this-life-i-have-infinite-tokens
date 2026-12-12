extends VBoxContainer
## RAM 与寻址实验：可编辑操作数和存储单元，预测后查看实际访问路径。

signal completed

const UI := preload("res://scripts/core/ui_kit.gd")
const MODES := ["immediate", "direct", "indirect"]
const MODE_NAMES := {"immediate": "立即寻址", "direct": "直接寻址", "indirect": "间接寻址"}
const INITIAL_RAM := {10: 20, 11: 42, 20: 73, 30: 9}
const ANSWERS := [10, 20, 42, 73]

var _ram: Dictionary = {}
var _mode: String = "immediate"
var _operand: LineEdit
var _ram_inputs: Dictionary = {}
var _question: Label
var _options: HBoxContainer
var _feedback: Label
var _trace: Label
var _register_state: Label
var _write_address: LineEdit
var _write_value: LineEdit
var _pending_registers: Dictionary = {}
var _completed_modes: Array[String] = []
var _pending_value: int = -1
var _pending_trace: String = ""
var _prediction_open: bool = false
var _finished: bool = false


func _ready() -> void:
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	size_flags_vertical = Control.SIZE_EXPAND_FILL
	reset_lab()
	_build()
	_render_ram()
	var tm := _theme_manager()
	if tm != null and tm.has_signal("theme_changed"):
		tm.connect("theme_changed", _on_theme_changed)


func initial_memory() -> Dictionary:
	return INITIAL_RAM.duplicate(true)


func get_memory() -> Dictionary:
	return _ram.duplicate(true)


func get_trace() -> String:
	return _pending_trace if _prediction_open else _trace.text


func reset_lab() -> void:
	_ram = initial_memory()
	_mode = "immediate"
	_completed_modes.clear()
	_pending_value = -1
	_pending_trace = ""
	_prediction_open = false
	_finished = false
	_pending_registers = {}
	if _operand != null:
		_operand.text = "10"
	if _write_address != null:
		_write_address.text = "30"
	if _write_value != null:
		_write_value.text = "99"


func set_mode(mode: String) -> bool:
	if not MODES.has(mode):
		return false
	_mode = mode
	_prediction_open = false
	_pending_value = -1
	_feedback.text = "已选择：%s。检查操作数与 RAM 内容，再开始预测。" % MODE_NAMES[mode]
	_trace.text = ""
	return true


func set_operand(value: int) -> void:
	_operand.text = str(value)
	_prediction_open = false


func set_ram_cell(address: int, value: int) -> bool:
	if not _ram.has(address) or value < 0 or value > 255:
		return false
	_ram[address] = value
	if _ram_inputs.has(address):
		(_ram_inputs[address] as LineEdit).text = str(value)
	_prediction_open = false
	return true


func write_back(address: int, value: int) -> bool:
	if not _sync_memory_from_inputs():
		_feedback.text = "写入失败：RAM 单元需填写 0 到 255 的非负整数。"
		return false
	if not _ram.has(address) or value < 0 or value > 255:
		_feedback.text = "写入失败：请选用现有 RAM 地址（10、11、20、30）和 0 到 255 的数据。"
		return false
	_ram[address] = value
	if _ram_inputs.has(address):
		(_ram_inputs[address] as LineEdit).text = str(value)
	_register_state.text = "MAR=%d（目标地址） · MDR=%d（写入数据）" % [address, value]
	_trace.text = "控制线：WRITE；数据线：MDR(%d) → RAM[%d]。写回成功。" % [value, address]
	_feedback.text = "存储器内容已更新。"
	return true


func simulate_addressing(mode: String, operand: int, memory: Dictionary) -> Dictionary:
	if mode == "immediate":
		return {"ok": true, "value": operand, "trace": "操作数 %d 本身就是值；不读取 RAM。" % operand, "reads": 0, "registers": {"MAR": "—", "MDR": operand}}
	if mode == "direct":
		if not memory.has(operand):
			return {"ok": false, "error": "地址 %d 不在本实验 RAM 中。可用地址：10、11、20、30。" % operand}
		return {"ok": true, "value": int(memory[operand]), "trace": "地址线：操作数 %d → MAR；控制线：READ；数据线：RAM[%d]=%d → MDR。" % [operand, operand, int(memory[operand])], "reads": 1, "registers": {"MAR": operand, "MDR": int(memory[operand])}}
	if mode == "indirect":
		if not memory.has(operand):
			return {"ok": false, "error": "指针地址 %d 不在本实验 RAM 中。可用地址：10、11、20、30。" % operand}
		var target := int(memory[operand])
		if not memory.has(target):
			return {"ok": false, "error": "RAM[%d]=%d 指向本实验 RAM 之外；修改单元值后重试。" % [operand, target]}
		return {"ok": true, "value": int(memory[target]), "trace": "第一次 READ：RAM[%d]=%d 得到有效地址；第二次 READ：RAM[%d]=%d 得到数据。" % [operand, target, target, int(memory[target])], "reads": 2, "registers": {"MAR": target, "MDR": int(memory[target])}}
	return {"ok": false, "error": "未知寻址方式。"}


func start_prediction() -> bool:
	if not _sync_memory_from_inputs():
		_feedback.text = "RAM 单元需填写 0 到 255 的非负整数。"
		_prediction_open = false
		_render_options(false)
		return false
	var operand_text := _operand.text.strip_edges()
	if operand_text.is_empty() or not operand_text.is_valid_int():
		_feedback.text = "操作数需填写 0 到 255 的非负整数。"
		return false
	var operand_value := operand_text.to_int()
	if operand_value < 0 or operand_value > 255:
		_feedback.text = "操作数需为 0 到 255 的非负整数。"
		return false
	var result := simulate_addressing(_mode, operand_value, _ram)
	if not bool(result.get("ok", false)):
		_feedback.text = String(result.get("error", "无法读取 RAM。"))
		_trace.text = "未发出访存控制信号。"
		_prediction_open = false
		_render_options(false)
		return false
	_pending_value = int(result["value"])
	_pending_trace = String(result["trace"])
	_pending_registers = result.get("registers", {})
	_prediction_open = true
	_question.text = "%s：最后读出的值是多少？" % MODE_NAMES[_mode]
	_feedback.text = "先选一个预测值；答错后可修改选择并重试。"
	_trace.text = ""
	_render_options(true)
	return true


func submit_prediction(option_index: int) -> bool:
	if not _prediction_open or _finished or option_index < 0 or option_index >= ANSWERS.size():
		return false
	if ANSWERS[option_index] != _pending_value:
		_feedback.text = "还不对，暂不执行读取。想一想：操作数是值、地址，还是指向地址的指针？"
		return false
	if not _completed_modes.has(_mode):
		_completed_modes.append(_mode)
	_prediction_open = false
	_feedback.text = "正确。%s" % MODE_NAMES[_mode]
	_trace.text = _pending_trace
	_register_state.text = "MAR=%s · MDR=%s" % [str(_pending_registers.get("MAR", "—")), str(_pending_registers.get("MDR", "—"))]
	if _completed_modes.size() == MODES.size():
		_finished = true
		feedback_append(" 三种寻址方式都已验证。")
		completed.emit()
	_render_options(false)
	return true


func _build() -> void:
	add_theme_constant_override("separation", 9)
	var intro := _label("相同操作数在三种方式下代表不同内容。先选方式，再编辑操作数或 RAM，预测后查看真实路径。", 15, "ink_muted")
	intro.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(intro)
	var mode_row := HBoxContainer.new()
	mode_row.add_theme_constant_override("separation", 6)
	for mode in MODES:
		var b := _button(String(MODE_NAMES[mode]), "Mode_" + mode, "secondary")
		b.pressed.connect(set_mode.bind(mode))
		mode_row.add_child(b)
	add_child(mode_row)
	var operand_row := HBoxContainer.new()
	operand_row.add_theme_constant_override("separation", 8)
	operand_row.add_child(_label("操作数", 15, "ink"))
	_operand = LineEdit.new()
	_operand.name = "OperandInput"
	_operand.text = "10"
	_operand.custom_minimum_size = Vector2(100, 44)
	_operand.add_theme_stylebox_override("normal", UI.make_style("input", _tk()))
	operand_row.add_child(_operand)
	var run := _button("开始预测", "PredictBtn")
	run.pressed.connect(start_prediction)
	operand_row.add_child(run)
	add_child(operand_row)
	var ram_title := _label("RAM（可改单元内容）", 16, "ink")
	add_child(ram_title)
	var ram_row := HBoxContainer.new()
	ram_row.name = "RAMCells"
	ram_row.add_theme_constant_override("separation", 8)
	for address in [10, 11, 20, 30]:
		var cell := VBoxContainer.new()
		cell.add_child(_label("地址 %d" % address, 13, "ink_muted"))
		var edit := LineEdit.new()
		edit.name = "RAMValue_%d" % address
		edit.text = str(_ram[address])
		edit.custom_minimum_size = Vector2(64, 44)
		edit.add_theme_stylebox_override("normal", UI.make_style("input", _tk()))
		_ram_inputs[address] = edit
		edit.text_changed.connect(_on_ram_text_changed.bind(address))
		cell.add_child(edit)
		ram_row.add_child(cell)
	var ram_scroll := ScrollContainer.new()
	ram_scroll.name = "RAMCellsScroll"
	ram_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	ram_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	ram_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	ram_scroll.add_child(ram_row)
	add_child(ram_scroll)
	_register_state = _label("MAR=— · MDR=—", 14, "accent")
	_register_state.name = "MemoryRegisters"
	add_child(_register_state)
	_question = _label("" , 17, "ink")
	_question.name = "PredictionQuestion"
	add_child(_question)
	_options = HBoxContainer.new()
	_options.name = "PredictionOptions"
	_options.add_theme_constant_override("separation", 6)
	add_child(_options)
	_feedback = _label("选择寻址方式开始。", 14, "ink_muted")
	_feedback.name = "Feedback"
	_feedback.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(_feedback)
	_trace = _label("", 14, "ink")
	_trace.name = "AccessTrace"
	_trace.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(_trace)
	var write_row := HBoxContainer.new()
	write_row.add_theme_constant_override("separation", 6)
	write_row.add_child(_label("写回地址", 14, "ink"))
	_write_address = LineEdit.new()
	_write_address.name = "WriteAddressInput"
	_write_address.text = "30"
	_write_address.custom_minimum_size = Vector2(64, 44)
	_write_address.add_theme_stylebox_override("normal", UI.make_style("input", _tk()))
	write_row.add_child(_write_address)
	write_row.add_child(_label("数据", 14, "ink"))
	_write_value = LineEdit.new()
	_write_value.name = "WriteValueInput"
	_write_value.text = "99"
	_write_value.custom_minimum_size = Vector2(64, 44)
	_write_value.add_theme_stylebox_override("normal", UI.make_style("input", _tk()))
	write_row.add_child(_write_value)
	var write_btn := _button("WRITE 写回", "WriteBackBtn", "secondary")
	write_btn.pressed.connect(_on_write_back)
	write_row.add_child(write_btn)
	var write_scroll := ScrollContainer.new()
	write_scroll.name = "WriteBackScroll"
	write_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	write_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	write_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	write_scroll.add_child(write_row)
	add_child(write_scroll)
	var footer := HBoxContainer.new()
	var reset := _button("重置实验", "ResetLab", "secondary")
	reset.pressed.connect(_on_reset)
	footer.add_child(reset)
	add_child(footer)
	_render_options(false)


func _sync_memory_from_inputs() -> bool:
	for address in _ram_inputs.keys():
		var edit_text := String((_ram_inputs[address] as LineEdit).text).strip_edges()
		if edit_text.is_empty() or not edit_text.is_valid_int():
			return false
		var value := edit_text.to_int()
		if value < 0 or value > 255:
			return false
		_ram[address] = value
	return true


func _render_ram() -> void:
	for address in _ram_inputs.keys():
		(_ram_inputs[address] as LineEdit).text = str(_ram[address])


func _render_options(show_options: bool) -> void:
	if _options == null:
		return
	for child in _options.get_children():
		_options.remove_child(child)
		child.queue_free()
	if not show_options:
		return
	for i in ANSWERS.size():
		var b := _button(str(ANSWERS[i]), "Option_%d" % i)
		b.pressed.connect(submit_prediction.bind(i))
		_options.add_child(b)


func _on_reset() -> void:
	reset_lab()
	_render_ram()
	_question.text = ""
	_feedback.text = "已重置。相同操作数在三种方式下会产生不同的访存路径。"
	_trace.text = ""
	_register_state.text = "MAR=— · MDR=—"
	_render_options(false)


func _on_write_back() -> void:
	var address_text := _write_address.text.strip_edges()
	var value_text := _write_value.text.strip_edges()
	if address_text.is_empty() or not address_text.is_valid_int() or value_text.is_empty() or not value_text.is_valid_int():
		_feedback.text = "写回失败：地址和数据都需填写整数。"
		return
	write_back(address_text.to_int(), value_text.to_int())


func _on_ram_text_changed(value: String, address: int) -> void:
	_prediction_open = false
	var clean := value.strip_edges()
	if not clean.is_empty() and clean.is_valid_int() and clean.to_int() >= 0 and clean.to_int() <= 255:
		_ram[address] = clean.to_int()


func _theme_manager() -> Node:
	var loop := Engine.get_main_loop()
	return (loop as SceneTree).root.get_node_or_null("ThemeManager") if loop is SceneTree else null


func _on_theme_changed(_theme_id: String) -> void:
	if _operand == null:
		return
	var saved_operand := _operand.text
	var saved_question := _question.text
	var saved_feedback := _feedback.text
	var saved_trace := _trace.text
	var saved_registers := _register_state.text
	var saved_write_address := _write_address.text
	var saved_write_value := _write_value.text
	_sync_memory_from_inputs()
	for child in get_children():
		remove_child(child)
		child.queue_free()
	_ram_inputs.clear()
	_build()
	_render_ram()
	_operand.text = saved_operand
	_question.text = saved_question
	_feedback.text = saved_feedback
	_trace.text = saved_trace
	_register_state.text = saved_registers
	_write_address.text = saved_write_address
	_write_value.text = saved_write_value
	_render_options(_prediction_open)


func feedback_append(text_value: String) -> void:
	_feedback.text += text_value


func _label(value: String, size: int, token: String) -> Label:
	var label := Label.new()
	label.text = value
	label.add_theme_font_size_override("font_size", size)
	label.add_theme_color_override("font_color", _tk()[token] as Color)
	return label


func _button(value: String, node_name: String, style: String = "primary") -> Button:
	var b := Button.new()
	b.name = node_name
	b.text = value
	b.custom_minimum_size = Vector2(64, 44)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	UI.style_button(b, style, _tk())
	return b


func _tk() -> Dictionary:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		var manager := (loop as SceneTree).root.get_node_or_null("ThemeManager")
		if manager != null: return manager.call("tokens")
	return UI._default_tokens()
