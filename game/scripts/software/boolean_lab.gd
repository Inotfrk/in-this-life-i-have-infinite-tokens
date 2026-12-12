extends VBoxContainer
## Interactive Boolean logic lab for Cambridge 0478 / 9618.

signal completed

const UI := preload("res://scripts/core/ui_kit.gd")
const THEME_SCRIPT := preload("res://scripts/core/theme_manager.gd")

const GATES := ["AND", "OR", "XOR", "NAND"]
const ROWS := [[0, 0], [0, 1], [1, 0], [1, 1]]

var input_a: int = 0
var input_b: int = 0
var selected_gate: String = "AND"
var _completed_once := false
var _answers: Array[int] = [-1, -1, -1, -1]
var _row_locked: Array[bool] = [false, false, false, false]
var _tk: Dictionary
var _gate_buttons: Dictionary = {}
var _input_buttons: Dictionary = {}
var _table_feedback: Array[Label] = []

var _root_content: VBoxContainer
var _diagram: FlowDiagram
var _result_label: Label
var _explanation_label: Label
var _progress_label: Label
var _table_rows: VBoxContainer


func _ready() -> void:
	name = "BooleanLogicLab"
	custom_minimum_size = Vector2(0, 480)
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	size_flags_vertical = Control.SIZE_EXPAND_FILL
	_tk = _tokens()
	_build_ui()
	var tm := _theme_manager()
	if tm != null and tm.has_signal("theme_changed"):
		tm.connect("theme_changed", _on_theme_changed)
	_refresh()


func _tokens() -> Dictionary:
	var tm := _theme_manager()
	if tm != null:
		return tm.call("tokens") as Dictionary
	return (THEME_SCRIPT.TOKENS["day"] as Dictionary).duplicate()


func _theme_manager() -> Node:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		return (loop as SceneTree).root.get_node_or_null("ThemeManager")
	return null


func _on_theme_changed(_theme_id: String) -> void:
	_tk = _tokens()
	_refresh_styles()


func _build_ui() -> void:
	add_theme_constant_override("separation", 10)
	var scroll := ScrollContainer.new()
	scroll.name = "LabScroll"
	scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(scroll)
	_root_content = VBoxContainer.new()
	_root_content.name = "LabContent"
	_root_content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_root_content.add_theme_constant_override("separation", 12)
	scroll.add_child(_root_content)

	var heading := UI.make_label("布尔逻辑实验室", "title", _tk)
	heading.name = "LabTitle"
	_root_content.add_child(heading)
	var intro := UI.make_label("切换输入，观察逻辑门如何计算；再预测完整真值表并逐行验证。", "caption", _tk)
	_root_content.add_child(intro)

	var gate_panel := _panel("GateSelectorPanel")
	var gate_box := VBoxContainer.new()
	gate_box.add_theme_constant_override("separation", 8)
	gate_panel.add_child(gate_box)
	gate_box.add_child(UI.make_label("选择逻辑门 / Gate", "section", _tk))
	var gate_scroll := ScrollContainer.new()
	gate_scroll.name = "GateScroll"
	gate_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	gate_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	gate_scroll.custom_minimum_size.y = 48
	gate_box.add_child(gate_scroll)
	var gate_row := HBoxContainer.new()
	gate_row.add_theme_constant_override("separation", 8)
	gate_scroll.add_child(gate_row)
	for gate in GATES:
		var btn := UI.make_button(gate + "  ·  " + _gate_cn(gate), Vector2(116, 44), "ghost", _tk)
		btn.name = "Gate" + gate
		btn.pressed.connect(select_gate.bind(gate))
		gate_row.add_child(btn)
		_gate_buttons[gate] = btn
	_root_content.add_child(gate_panel)

	var sim_panel := _panel("SimulatorPanel")
	var sim_box := VBoxContainer.new()
	sim_box.add_theme_constant_override("separation", 8)
	sim_panel.add_child(sim_box)
	sim_box.add_child(UI.make_label("实时电路 · Live circuit", "section", _tk))
	var controls := HBoxContainer.new()
	controls.name = "InputControls"
	controls.add_theme_constant_override("separation", 8)
	controls.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sim_box.add_child(controls)
	_add_input_control(controls, "A")
	_add_input_control(controls, "B")
	_result_label = UI.make_label("输出 Output：0", "section", _tk)
	_result_label.name = "OutputValue"
	_result_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_result_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_diagram = FlowDiagram.new()
	_diagram.name = "SignalFlow"
	_diagram.custom_minimum_size = Vector2(0, 88)
	_diagram.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sim_box.add_child(_diagram)
	sim_box.add_child(_result_label)
	_explanation_label = UI.make_label("", "body", _tk)
	_explanation_label.name = "GateExplanation"
	sim_box.add_child(_explanation_label)
	_root_content.add_child(sim_panel)

	var challenge_panel := _panel("TruthTableChallenge")
	var challenge_box := VBoxContainer.new()
	challenge_box.add_theme_constant_override("separation", 8)
	challenge_panel.add_child(challenge_box)
	var challenge_head := HBoxContainer.new()
	challenge_head.add_child(UI.make_label("挑战：补全真值表", "section", _tk))
	_progress_label = UI.make_label("0 / 4 行正确", "caption", _tk)
	_progress_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_progress_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	challenge_head.add_child(_progress_label)
	challenge_box.add_child(challenge_head)
	challenge_box.add_child(UI.make_label("先选 0 或 1 并提交锁定；提交后才会显示核对结果。切换逻辑门会重开本轮。", "caption", _tk))
	var table_scroll := ScrollContainer.new()
	table_scroll.name = "TruthTableScroll"
	table_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	table_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	table_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	challenge_box.add_child(table_scroll)
	var table_content := VBoxContainer.new()
	table_content.custom_minimum_size.x = 500
	table_content.add_theme_constant_override("separation", 5)
	table_scroll.add_child(table_content)
	var table_header := HBoxContainer.new()
	for title in ["A", "B", "预测输出", "操作 / 结果"]:
		var cell := UI.make_label(title, "caption", _tk)
		cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		table_header.add_child(cell)
	table_content.add_child(table_header)
	_table_rows = VBoxContainer.new()
	_table_rows.add_theme_constant_override("separation", 5)
	table_content.add_child(_table_rows)
	for index in range(ROWS.size()):
		_build_challenge_row(index)
	var reset := UI.make_button("重置实验", Vector2(120, 44), "secondary", _tk)
	reset.name = "ResetLab"
	reset.pressed.connect(reset_lab)
	challenge_box.add_child(reset)
	_root_content.add_child(challenge_panel)


func _panel(node_name: String) -> PanelContainer:
	var p := PanelContainer.new()
	p.name = node_name
	p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return p


func _add_input_control(parent: HBoxContainer, input_name: String) -> void:
	var group := VBoxContainer.new()
	group.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	group.add_child(UI.make_label("输入 " + input_name, "caption", _tk))
	var pair := HBoxContainer.new()
	pair.add_theme_constant_override("separation", 4)
	group.add_child(pair)
	for bit in [0, 1]:
		var btn := UI.make_button(str(bit), Vector2(44, 44), "secondary", _tk)
		btn.name = "Input" + input_name + str(bit)
		btn.pressed.connect(set_input.bind(input_name, bit))
		pair.add_child(btn)
		_input_buttons[input_name + str(bit)] = btn
	parent.add_child(group)


func _build_challenge_row(index: int) -> void:
	var row := HBoxContainer.new()
	row.name = "TruthRow" + str(index)
	row.add_theme_constant_override("separation", 4)
	_table_rows.add_child(row)
	for bit in ROWS[index]:
		var fixed := UI.make_label(str(bit), "code", _tk)
		fixed.custom_minimum_size.x = 50
		fixed.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(fixed)
	var pick := OptionButton.new()
	pick.name = "Prediction" + str(index)
	pick.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	pick.custom_minimum_size = Vector2(128, 44)
	pick.add_item("选择…", -1)
	pick.add_item("0", 0)
	pick.add_item("1", 1)
	row.add_child(pick)
	var check := UI.make_button("提交", Vector2(76, 44), "primary", _tk)
	check.name = "SubmitRow" + str(index)
	check.pressed.connect(submit_row.bind(index, pick))
	row.add_child(check)
	var feedback := UI.make_label("待填写", "caption", _tk)
	feedback.name = "RowFeedback" + str(index)
	feedback.custom_minimum_size.x = 180
	feedback.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(feedback)
	_table_feedback.append(feedback)


## Change either binary input. Public for parent-driven interaction and tests.
func set_input(which: String, bit: int) -> void:
	if bit not in [0, 1] or which not in ["A", "B"]:
		return
	if which == "A":
		input_a = bit
	else:
		input_b = bit
	_animate_flow()
	_refresh()


func set_inputs(a: int, b: int) -> void:
	set_input("A", a)
	set_input("B", b)


## Select AND, OR, XOR or NAND. A new gate starts a fresh truth-table challenge.
func select_gate(gate: String) -> void:
	var normalized := gate.to_upper()
	if normalized not in GATES:
		return
	if normalized != selected_gate:
		selected_gate = normalized
		_completed_once = false
		_clear_challenge()
		_animate_flow()
	_refresh()


func evaluate() -> int:
	return gate_value(selected_gate, input_a, input_b)


static func gate_value(gate: String, a: int, b: int) -> int:
	var result: bool
	match gate.to_upper():
		"AND": result = a == 1 and b == 1
		"OR": result = a == 1 or b == 1
		"XOR": result = (a == 1) != (b == 1)
		"NAND": result = not (a == 1 and b == 1)
		_: return 0
	return 1 if result else 0


## Lock a prediction, then reveal whether it matches the gate's actual output.
func submit_row(index: int, picker: OptionButton = null) -> void:
	if index < 0 or index >= ROWS.size() or _row_locked[index]:
		return
	var row := _table_rows.get_node("TruthRow" + str(index)) as HBoxContainer
	var choice := picker
	if choice == null:
		choice = row.get_node("Prediction" + str(index)) as OptionButton
	var prediction := choice.get_selected_id()
	if prediction not in [0, 1]:
		_table_feedback[index].text = "先选 0 或 1"
		return
	_answers[index] = prediction
	var submit := row.get_node("SubmitRow" + str(index)) as Button
	var inputs: Array = ROWS[index]
	var actual := gate_value(selected_gate, int(inputs[0]), int(inputs[1]))
	if prediction == actual:
		_row_locked[index] = true
		choice.disabled = true
		submit.disabled = true
		_table_feedback[index].text = "✓ 正确：" + str(actual)
		_table_feedback[index].add_theme_color_override("font_color", _tk["success"] as Color)
	else:
		_answers[index] = -1
		choice.select(0)
		_table_feedback[index].text = "答案是 " + str(actual) + "：" + _misconception_hint()
		_table_feedback[index].add_theme_color_override("font_color", _tk["warning"] as Color)
	if _all_rows_correct() and not _completed_once:
		_completed_once = true
		completed.emit()
	_update_progress()


func _all_rows_correct() -> bool:
	for i in range(ROWS.size()):
		if not _row_locked[i] or _answers[i] != gate_value(selected_gate, int(ROWS[i][0]), int(ROWS[i][1])):
			return false
	return true


func _misconception_hint() -> String:
	match selected_gate:
		"XOR": return "XOR 只在两个输入不同（恰有一个为 1）时输出 1。"
		"NAND": return "NAND 只在 A、B 都为 1 时输出 0；其余输出 1。"
		"AND": return "AND 要求两个输入同时为 1。"
		"OR": return "OR 只要至少一个输入为 1 就输出 1。"
	return "再沿输入、门和输出检查一次。"


func reset_lab() -> void:
	input_a = 0
	input_b = 0
	_completed_once = false
	_clear_challenge()
	_refresh()


func _clear_challenge() -> void:
	_answers = [-1, -1, -1, -1]
	_row_locked = [false, false, false, false]
	if _table_rows == null:
		return
	for i in range(ROWS.size()):
		var row := _table_rows.get_node_or_null("TruthRow" + str(i)) as HBoxContainer
		if row == null:
			continue
		var picker := row.get_node("Prediction" + str(i)) as OptionButton
		picker.select(0)
		picker.disabled = false
		(row.get_node("SubmitRow" + str(i)) as Button).disabled = false
		var feedback := _table_feedback[i]
		feedback.text = "待填写"
		feedback.add_theme_color_override("font_color", _tk["ink_muted"] as Color)
	_update_progress()


func _update_progress() -> void:
	var correct := 0
	for i in range(ROWS.size()):
		if _row_locked[i] and _answers[i] == gate_value(selected_gate, int(ROWS[i][0]), int(ROWS[i][1])):
			correct += 1
	if _progress_label != null:
		_progress_label.text = ("%d / 4 行正确 · 完成！" if _completed_once else "%d / 4 行正确") % correct


func _gate_cn(gate: String) -> String:
	return {"AND": "与", "OR": "或", "XOR": "异或", "NAND": "与非"}.get(gate, gate) as String


func _refresh() -> void:
	if not is_node_ready():
		return
	for gate in GATES:
		var btn := _gate_buttons[gate] as Button
		UI.style_button(btn, "primary" if gate == selected_gate else "ghost", _tk)
	for which in ["A", "B"]:
		var current := input_a if which == "A" else input_b
		for bit in [0, 1]:
			var btn := _input_buttons[which + str(bit)] as Button
			UI.style_button(btn, "primary" if current == bit else "secondary", _tk)
	var output := evaluate()
	_result_label.text = "输出 Output：%d" % output
	_explanation_label.text = _explanation(output)
	_diagram.set_flow(input_a, input_b, selected_gate, output)
	_update_progress()


func _explanation(output: int) -> String:
	match selected_gate:
		"AND": return "AND（与）：只有 A 和 B 都是 1，输出才是 1。当前 %d AND %d = %d。" % [input_a, input_b, output]
		"OR": return "OR（或）：至少一个输入是 1，输出就是 1。当前 %d OR %d = %d。" % [input_a, input_b, output]
		"XOR": return "XOR（异或）：输入恰有一个为 1 时输出 1；相同则输出 0。当前 %d XOR %d = %d。" % [input_a, input_b, output]
		"NAND": return "NAND（与非）：先做 AND 再取反；只有两个输入都为 1 时输出 0。当前 %d NAND %d = %d。" % [input_a, input_b, output]
	return ""


func _animate_flow() -> void:
	if _diagram == null:
		return
	_diagram.play_pulse()


func _refresh_styles() -> void:
	if _root_content == null:
		return
	_refresh()
	for i in range(_table_feedback.size()):
		if not _row_locked[i]:
			_table_feedback[i].add_theme_color_override("font_color", _tk["ink_muted"] as Color)


## Draws a clear signal path with binary labels and a moving marker after input changes.
class FlowDiagram extends Control:
	const THEME_SCRIPT := preload("res://scripts/core/theme_manager.gd")

	var a := 0
	var b := 0
	var gate := "AND"
	var output := 0
	var pulse := 1.0:
		set(value):
			pulse = value
			queue_redraw()
	var _tween: Tween

	func _draw() -> void:
		var tk := _palette()
		var ink: Color = tk["ink_muted"]
		var accent: Color = tk["accent"]
		var gate_fill: Color = tk["accent_soft"]
		var y1 := size.y * 0.30
		var y2 := size.y * 0.70
		var left := 18.0
		var gx := size.x * 0.50
		var right := size.x - 18.0
		var gate_width := minf(104.0, maxf(54.0, size.x * 0.40))
		var gate_rect := Rect2(Vector2(gx - gate_width * 0.5, size.y * 0.20), Vector2(gate_width, size.y * 0.60))
		var gate_left := gate_rect.position.x
		var gate_right := gate_rect.end.x
		draw_line(Vector2(left + 22, y1), Vector2(gate_left, y1), ink, 3.0, true)
		draw_line(Vector2(left + 22, y2), Vector2(gate_left, y2), ink, 3.0, true)
		var gate_exit := gate_right
		if gate == "NAND":
			gate_exit += 10.0
		draw_line(Vector2(gate_exit, size.y * 0.5), Vector2(right - 22, size.y * 0.5), ink, 3.0, true)
		var style := StyleBoxFlat.new()
		style.bg_color = gate_fill
		style.border_color = accent
		style.set_border_width_all(2)
		style.set_corner_radius_all(14)
		draw_style_box(style, gate_rect)
		draw_circle(Vector2(left, y1), 18, tk["surface"])
		draw_circle(Vector2(left, y2), 18, tk["surface"])
		draw_circle(Vector2(right, size.y * 0.5), 18, tk["surface"])
		if gate == "NAND":
			draw_circle(Vector2(gate_right + 5, size.y * 0.5), 5, tk["surface"])
			draw_arc(Vector2(gate_right + 5, size.y * 0.5), 5, 0.0, TAU, 20, accent, 2.0, true)
		draw_string(ThemeDB.fallback_font, Vector2(left - 7, y1 + 6), str(a), HORIZONTAL_ALIGNMENT_LEFT, -1, 16, ink)
		draw_string(ThemeDB.fallback_font, Vector2(left - 7, y2 + 6), str(b), HORIZONTAL_ALIGNMENT_LEFT, -1, 16, ink)
		draw_string(ThemeDB.fallback_font, Vector2(gate_left, size.y * 0.53 + 6), gate, HORIZONTAL_ALIGNMENT_CENTER, gate_width, 16, tk["ink"])
		draw_string(ThemeDB.fallback_font, Vector2(right - 7, size.y * 0.5 + 6), str(output), HORIZONTAL_ALIGNMENT_LEFT, -1, 16, ink)
		draw_string(ThemeDB.fallback_font, Vector2(left - 12, 14), "A", HORIZONTAL_ALIGNMENT_LEFT, -1, 13, ink)
		draw_string(ThemeDB.fallback_font, Vector2(left - 12, size.y - 2), "B", HORIZONTAL_ALIGNMENT_LEFT, -1, 13, ink)
		var marker_x := lerpf(left + 30.0, right - 34.0, pulse)
		draw_circle(Vector2(marker_x, size.y * 0.5), 5, accent)

	func set_flow(pa: int, pb: int, pgate: String, pout: int) -> void:
		a = pa
		b = pb
		gate = pgate
		output = pout
		queue_redraw()

	func play_pulse() -> void:
		if _tween != null and _tween.is_running():
			_tween.kill()
		pulse = 0.0
		var duration := 0.42
		var loop := Engine.get_main_loop()
		if loop is SceneTree:
			var tm := (loop as SceneTree).root.get_node_or_null("ThemeManager")
			if tm != null:
				duration = float(tm.call("motion_duration", duration))
		if duration <= 0.0:
			pulse = 1.0
			return
		_tween = create_tween()
		_tween.tween_property(self, "pulse", 1.0, duration).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		_tween.finished.connect(queue_redraw)
		queue_redraw()

	func _palette() -> Dictionary:
		var loop := Engine.get_main_loop()
		if loop is SceneTree:
			var tm := (loop as SceneTree).root.get_node_or_null("ThemeManager")
			if tm != null:
				return tm.call("tokens") as Dictionary
		return (THEME_SCRIPT.TOKENS["day"] as Dictionary)
