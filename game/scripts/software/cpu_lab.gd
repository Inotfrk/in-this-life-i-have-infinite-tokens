extends VBoxContainer
## 可复位的微步 CPU：每一步先预测，答对后才执行状态转移。

signal completed

const UI := preload("res://scripts/core/ui_kit.gd")
const PROGRAM := ["LOAD 10", "ADD 11", "STORE 12", "HALT"]
const INITIAL_RAM := {10: 7, 11: 5, 12: 0}
const MICROSTEPS := [
	{"question": "取指开始：PC 中的 0 应送入哪个寄存器？", "options": ["MAR", "MDR", "CIR", "ACC"], "answer": 0, "action": "pc_to_mar", "path": "地址线：PC → MAR；控制线：选择取指地址。"},
	{"question": "MAR=0 后，READ 会把 RAM[0] 的什么送到 MDR？", "options": ["LOAD 10", "7", "ADD 11", "0"], "answer": 0, "action": "read_instruction", "path": "控制线：READ；数据线：RAM[0] → MDR。"},
	{"question": "取指完成：下一条顺序指令地址与当前指令应分别进入哪里？", "options": ["PC=1，CIR=LOAD 10", "PC=0，CIR=7", "MAR=1，ACC=LOAD 10", "MDR=1，CIR=0"], "answer": 0, "action": "decode_load", "path": "数据线：MDR → CIR；CU 译码 LOAD，PC 指向下一条指令。"},
	{"question": "LOAD 10 的操作数 10 是地址，应送到哪里去访存？", "options": ["MAR", "ACC", "CIR", "PC"], "answer": 0, "action": "operand_to_mar", "path": "CU 发出地址传送控制信号：CIR 操作数 → MAR。"},
	{"question": "RAM[10] 中存放的数据是多少？", "options": ["7", "10", "LOAD 10", "0"], "answer": 0, "action": "read_data", "path": "控制线：READ；数据线：RAM[10] → MDR。地址 10 与内容 7 不同。"},
	{"question": "LOAD 的执行结果应把 MDR 中的数据送入哪个寄存器？", "options": ["ACC", "PC", "MAR", "CIR"], "answer": 0, "action": "load_acc", "path": "数据线：MDR → ACC；CU 完成 LOAD。"},
	{"question": "LOAD 后 PC=1；取到下一条指令后，PC 与 CIR 应是什么？", "options": ["PC=2，CIR=ADD 11", "PC=1，CIR=7", "PC=10，CIR=ADD", "PC=2，CIR=5"], "answer": 0, "action": "fetch_add", "path": "取指微序列：PC → MAR；READ：RAM[1] → MDR；MDR → CIR；PC 加 1。"},
	{"question": "ADD 11 的操作数地址 11 应送到哪里？", "options": ["MAR", "ACC", "CIR", "PC"], "answer": 0, "action": "add_operand_to_mar", "path": "地址线：CIR 操作数 11 → MAR。"},
	{"question": "读取 RAM[11] 后，MDR 中的数据是多少？", "options": ["5", "11", "ADD 11", "12"], "answer": 0, "action": "read_add_data", "path": "控制线：READ；数据线：RAM[11] → MDR。"},
	{"question": "ACC=7、MDR=5；ALU 应算出多少？", "options": ["12", "5", "11", "7"], "answer": 0, "action": "add_acc", "path": "ALU：ACC(7) + MDR(5) → ACC(12)。控制单元 CU 调度加法。"},
	{"question": "ADD 后 PC=2；取指后 CIR 应保存哪条指令，PC 又前进到哪里？", "options": ["CIR=STORE 12，PC=3", "CIR=12，PC=2", "CIR=ADD 11，PC=11", "CIR=HALT，PC=4"], "answer": 0, "action": "fetch_store", "path": "取指微序列：PC → MAR；READ：RAM[2] → MDR；MDR → CIR；PC 加 1。"},
	{"question": "STORE 12 要写回 RAM 的目标地址是哪一个？", "options": ["12", "3", "17", "0"], "answer": 0, "action": "store_acc", "path": "MAR ← 12；控制线：WRITE；数据线：ACC(12) → RAM[12]。"},
	{"question": "STORE 后 PC=3；完整取指后，CIR 应是什么？", "options": ["HALT，PC=4", "STORE 12，PC=3", "12，PC=4", "ACC，PC=0"], "answer": 0, "action": "fetch_halt", "path": "取指微序列：PC → MAR；READ：RAM[3] → MDR；MDR → CIR；PC 加 1。"},
	{"question": "CIR 变为 HALT 后，CU 应如何控制程序？", "options": ["停止执行", "把 12 当新地址读", "把 ACC 清零", "自动回到 PC=0"], "answer": 0, "action": "halt", "path": "CU 译码 HALT 并停止；不会再发出下一轮取指信号。"},
]

var _step: int = 0
var _state: Dictionary = {}
var _busy: bool = false
var _finished: bool = false
var _feedback: String = ""
var _feedback_tone: String = "neutral"
var _header: Label
var _registers: GridContainer
var _ram_label: Label
var _question: Label
var _options: VBoxContainer
var _feedback_label: Label
var _path_label: Label
var _step_label: Label


func _ready() -> void:
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	size_flags_vertical = Control.SIZE_EXPAND_FILL
	reset_program()
	_build()
	_render()
	var tm := _theme_manager()
	if tm != null and tm.has_signal("theme_changed"):
		tm.connect("theme_changed", _on_theme_changed)


func initial_state() -> Dictionary:
	return {"PC": 0, "MAR": "—", "MDR": "—", "CIR": "—", "ACC": 0, "RAM": INITIAL_RAM.duplicate(true), "halted": false}


func get_machine_state() -> Dictionary:
	return _state.duplicate(true)


func get_step_index() -> int:
	return _step


func reset_program() -> void:
	_state = initial_state()
	_step = 0
	_busy = false
	_finished = false
	_feedback = ""
	_feedback_tone = "neutral"


func submit_prediction(option_index: int) -> bool:
	if _busy or _finished or _step >= MICROSTEPS.size():
		return false
	if option_index != int(MICROSTEPS[_step]["answer"]):
		_feedback = "還不對，再看一眼題目與目前寄存器。地址、数据、控制信号承担不同角色。"
		_feedback_tone = "warning"
		_render_feedback()
		return false
	_busy = true
	_feedback = "预测正确。"
	_feedback_tone = "success"
	var current: Dictionary = MICROSTEPS[_step]
	_apply_action(String(current["action"]))
	_path_label.text = String(current["path"])
	_step += 1
	if _step >= MICROSTEPS.size():
		_finished = true
		_feedback += " 程序结束：ACC=12，RAM[12]=12。"
		completed.emit()
		_busy = false
		_render()
		return true
	_busy = false
	_render()
	return true


func _apply_action(action: String) -> void:
	match action:
		"pc_to_mar": _state["MAR"] = int(_state["PC"])
		"read_instruction": _state["MDR"] = PROGRAM[int(_state["MAR"])]
		"decode_load":
			_state["CIR"] = _state["MDR"]
			_state["PC"] = 1
		"operand_to_mar": _state["MAR"] = 10
		"read_data": _state["MDR"] = int((_state["RAM"] as Dictionary)[10])
		"load_acc":
			_state["ACC"] = int(_state["MDR"])
		"fetch_add":
			_state["MAR"] = 1
			_state["MDR"] = PROGRAM[1]
			_state["CIR"] = PROGRAM[1]
			_state["PC"] = 2
		"add_operand_to_mar": _state["MAR"] = 11
		"read_add_data": _state["MDR"] = int((_state["RAM"] as Dictionary)[11])
		"add_acc":
			_state["ACC"] = int(_state["ACC"]) + int(_state["MDR"])
		"fetch_store":
			_state["MAR"] = 2
			_state["MDR"] = PROGRAM[2]
			_state["CIR"] = PROGRAM[2]
			_state["PC"] = 3
		"store_acc":
			(_state["RAM"] as Dictionary)[12] = int(_state["ACC"])
		"fetch_halt":
			_state["MAR"] = 3
			_state["MDR"] = PROGRAM[3]
			_state["CIR"] = PROGRAM[3]
			_state["PC"] = 4
		"halt": _state["halted"] = true


func _build() -> void:
	add_theme_constant_override("separation", 10)
	_header = _label("微步程序：LOAD 10 → ADD 11 → STORE 12 → HALT", 18, "ink")
	add_child(_header)
	var note := _label("教学机固定采用 1 个整数字的地址/数据；为聚焦取指与执行，本实验把指令和数据放在同一抽象 RAM。", 14, "ink_muted")
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(note)
	_step_label = _label("", 15, "accent")
	add_child(_step_label)
	var grid_scroll := ScrollContainer.new()
	grid_scroll.custom_minimum_size.y = 112
	grid_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(grid_scroll)
	_registers = GridContainer.new()
	_registers.name = "RegisterGrid"
	_registers.columns = 3
	_registers.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_registers.add_theme_constant_override("h_separation", 8)
	_registers.add_theme_constant_override("v_separation", 8)
	grid_scroll.add_child(_registers)
	_ram_label = _label("", 14, "ink")
	_ram_label.name = "RAMView"
	_ram_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(_ram_label)
	_question = _label("", 17, "ink")
	_question.name = "PredictionQuestion"
	_question.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(_question)
	_options = VBoxContainer.new()
	_options.name = "PredictionOptions"
	_options.add_theme_constant_override("separation", 6)
	add_child(_options)
	_feedback_label = _label("", 14, "ink_muted")
	_feedback_label.name = "Feedback"
	_feedback_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(_feedback_label)
	_path_label = _label("地址线、数据线、控制线均用文字标注；寄存器名称与寄存器内容分开显示。", 14, "ink_muted")
	_path_label.name = "BusPath"
	_path_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(_path_label)
	var controls := HBoxContainer.new()
	controls.add_theme_constant_override("separation", 8)
	var reset := _button("重置程序", "ResetProgramBtn", "secondary")
	reset.pressed.connect(_on_reset_pressed)
	controls.add_child(reset)
	add_child(controls)


func _render() -> void:
	_step_label.text = "第 %d / %d 个微步 · %s" % [mini(_step + 1, MICROSTEPS.size()), MICROSTEPS.size(), "程序已停止" if _finished else "先预测，再提交"]
	for child in _registers.get_children():
		_registers.remove_child(child)
		child.queue_free()
	for key in ["PC", "MAR", "MDR", "CIR", "ACC"]:
		var box := PanelContainer.new()
		box.add_theme_stylebox_override("panel", UI.make_style("surface", _tk()))
		var label := _label("%s\n%s" % [key, str(_state[key])], 15, "ink")
		label.name = "Register_" + key
		box.add_child(label)
		_registers.add_child(box)
	var ram: Dictionary = _state["RAM"]
	_ram_label.text = "指令 RAM：0=%s · 1=%s · 2=%s · 3=%s\n数据 RAM：10=%s · 11=%s · 12=%s" % [PROGRAM[0], PROGRAM[1], PROGRAM[2], PROGRAM[3], str(ram[10]), str(ram[11]), str(ram[12])]
	_question.text = "程序完成" if _finished else String(MICROSTEPS[_step]["question"])
	for child in _options.get_children():
		_options.remove_child(child)
		child.queue_free()
	if not _finished:
		var opts: Array = MICROSTEPS[_step]["options"]
		for i in opts.size():
			var b := _button(String(opts[i]), "Option_%d" % i)
			b.pressed.connect(submit_prediction.bind(i))
			_options.add_child(b)
	_render_feedback()


func _render_feedback() -> void:
	_feedback_label.text = _feedback
	var color_key := "warning" if _feedback_tone == "warning" else ("success" if _feedback_tone == "success" else "ink_muted")
	_feedback_label.add_theme_color_override("font_color", _tk()[color_key] as Color)


func _on_reset_pressed() -> void:
	if _busy: return
	reset_program()
	_path_label.text = "地址线、数据线、控制线均用文字标注；寄存器名称与寄存器内容分开显示。"
	_render()


func _theme_manager() -> Node:
	var loop := Engine.get_main_loop()
	return (loop as SceneTree).root.get_node_or_null("ThemeManager") if loop is SceneTree else null


func _on_theme_changed(_theme_id: String) -> void:
	if _registers == null:
		return
	for child in get_children():
		remove_child(child)
		child.queue_free()
	_build()
	_render()
	if _step > 0:
		_path_label.text = String(MICROSTEPS[_step - 1]["path"])


func _label(value: String, font_size: int, token: String) -> Label:
	var label := Label.new()
	label.text = value
	label.add_theme_font_size_override("font_size", font_size)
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
