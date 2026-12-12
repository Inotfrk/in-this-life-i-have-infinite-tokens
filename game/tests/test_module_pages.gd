extends SceneTree
## Smoke + functional test for hardware, software lessons and pseudocode.
## Run:
##   godot --headless --path game --import
##   godot --headless --path game -s res://tests/test_module_pages.gd

const HardwareScene := preload("res://scenes/hardware/hardware_workspace.tscn")
const SoftwareScene := preload("res://scenes/software/software_workspace.tscn")
const PseudoScene := preload("res://scenes/pseudocode/pseudo_ide.tscn")

var _fails: int = 0
var _software_completion_counts: Dictionary = {}


class MockShell extends Node:
	signal rail_item_pressed(id: String)
	signal tray_item_pressed(id: String)

	var rail_items: Array = []
	var tray_items: Array = []
	var progress_val: float = -1.0

	func set_rail_items(items: Array, _active_id: String = "") -> void:
		rail_items = items

	func set_tray_items(items: Array, _selected_id: String = "") -> void:
		tray_items = items

	func set_progress(ratio: float, _hint: String = "", _chapter: String = "", _scrubbable: bool = false) -> void:
		progress_val = ratio


func _check(cond: bool, msg: String) -> void:
	if cond:
		print("  ok   ", msg)
	else:
		_fails += 1
		printerr("  FAIL ", msg)


func _track_software_completion(lesson_id: String) -> void:
	_software_completion_counts[lesson_id] = int(_software_completion_counts.get(lesson_id, 0)) + 1


func _collect_buttons(node: Node, out: Array) -> void:
	if node is Button:
		out.append(node)
	for c in node.get_children():
		_collect_buttons(c, out)


func _check_touch_targets(page: Node, label: String) -> void:
	var btns: Array = []
	_collect_buttons(page, btns)
	_check(btns.size() > 0, "%s has buttons (%d)" % [label, btns.size()])
	var bad: Array = []
	for b in btns:
		var btn := b as Button
		if btn.custom_minimum_size.x < 44.0 or btn.custom_minimum_size.y < 44.0:
			bad.append("%s(%s)" % [btn.name, str(btn.custom_minimum_size)])
	_check(bad.is_empty(), "%s all buttons >= 44x44 (%s)" % [label, ", ".join(bad)])


func _initialize() -> void:
	call_deferred(&"_run_tests")


func _run_tests() -> void:
	var store := root.get_node_or_null("AppStore")
	if store != null and store.has_method("use_memory_backend"):
		store.call("use_memory_backend", true)
		store.call("record_completion", "software", "SW-01", {"legacy_virtual_desktop": true})

	var tm := root.get_node_or_null("ThemeManager")
	_check(tm != null, "ThemeManager autoload present")

	# 1. HardwareWorkspace
	var hw := HardwareScene.instantiate() as Control
	root.add_child(hw)
	_check(hw != null, "hardware_workspace instantiated")
	_check_touch_targets(hw, "HardwareWorkspace")

	var flip_btn := hw.find_child("FlipCaseBtn", true, false) as Button
	_check(flip_btn != null, "Hardware FlipCaseBtn exists")
	_check(not bool(hw.call("is_flipped")), "Hardware starts facing front")
	flip_btn.pressed.emit()
	_check(bool(hw.call("is_flipped")), "Hardware FlipCaseBtn flips CasePivot")
	flip_btn.pressed.emit()
	_check(not bool(hw.call("is_flipped")), "Hardware flips back to front")

	var lbl_btn := hw.find_child("LabelsToggleBtn", true, false) as Button
	_check(bool(hw.call("labels_visible")), "Hardware labels start on")
	lbl_btn.pressed.emit()
	_check(not bool(hw.call("labels_visible")), "Hardware labels toggle off")
	lbl_btn.pressed.emit()

	# Dependency check: installing CPU before case/mobo triggers ErrorPanel
	var bad_res: Dictionary = hw.call("install_part", "cpu")
	_check(not bool(bad_res.get("accepted", true)), "Hardware rejects CPU without mobo")
	_check(bool(hw.call("error_panel_visible")), "Hardware ErrorPanel shown on error")

	# Full valid build
	for part_id in ["case", "mobo", "cpu", "cooler", "ram", "gpu", "ssd", "psu"]:
		var r: Dictionary = hw.call("install_part", part_id)
		_check(bool(r.get("accepted", false)), "Hardware install %s accepted" % part_id)
	_check(absf(float(hw.call("progress")) - 1.0) < 0.001, "Hardware progress reaches 1.0")
	_check(bool(hw.call("undo_last")), "Hardware undo_last works")
	_check(float(hw.call("progress")) < 1.0, "Hardware undo reduces progress")

	var mock_hw := MockShell.new()
	root.add_child(mock_hw)
	hw.call("bind_shell", mock_hw)
	_check(mock_hw.rail_items.size() == 7, "Hardware bind_shell populates 7 rail items")
	_check(mock_hw.tray_items.size() == 8, "Hardware bind_shell populates 8 tray items")
	mock_hw.rail_item_pressed.emit("explode")
	_check(bool(hw.call("is_exploded")), "Hardware rail_item_pressed toggles explode")
	hw.call("bind_shell", null)
	var bare_node := Node.new()
	root.add_child(bare_node)
	hw.call("bind_shell", bare_node)

	# 2. Existing module route enters the new software course page.
	var router := root.get_node_or_null("AppRouter")
	if router != null:
		router.call("open_module", "software")
	_check(router != null and String(router.call("current_module")) == "software", "AppRouter opens software module")
	var sw := SoftwareScene.instantiate() as Control
	root.add_child(sw)
	_check(sw != null and String(router.call("current_module")) == "software",
		"software course scene instantiates from the original module route")
	_check_touch_targets(sw, "SoftwareWorkspace")
	_check(sw.find_child("StartLesson_cpu", true, false) != null, "Software catalog has CPU lesson")
	_check(sw.find_child("StartLesson_ram", true, false) != null, "Software catalog has RAM/addressing lesson")
	_check(sw.find_child("StartLesson_boolean", true, false) != null, "Software catalog has Boolean lesson")
	_check(sw.find_child("VirtualDesktop", true, false) == null, "Software entry no longer mounts virtual desktop")
	_check(sw.call("progress") == 0.0 and bool(store.call("is_completed", "software", "SW-01"))
		and not bool(store.call("is_completed", "software", "SW-CPU-01")),
		"Legacy desktop completion remains readable but does not complete new software lessons")

	# CPU: wrong prediction retries; correct microsteps run through fetch, data read, ALU and write-back.
	(sw.find_child("StartLesson_cpu", true, false) as Button).pressed.emit()
	var cpu := sw.find_child("ActiveLab_cpu", true, false)
	_check(cpu != null, "CPU lesson opens from its course button")
	_check_touch_targets(cpu, "CPULab")
	var wrong_cpu := cpu.find_child("Option_1", true, false) as Button
	wrong_cpu.pressed.emit()
	_check(int(cpu.call("get_step_index")) == 0, "CPU wrong prediction can be retried")
	(cpu.find_child("Option_0", true, false) as Button).pressed.emit()
	var course_theme: String = tm.call("get_theme_id")
	tm.call("set_theme_id", "night")
	_check(int(cpu.call("get_step_index")) == 1 and int((cpu.call("get_machine_state") as Dictionary)["MAR"]) == 0,
		"CPU theme refresh preserves its active microstep and machine state")
	tm.call("set_theme_id", course_theme)
	for _step in 20:
		var answer := cpu.find_child("Option_0", true, false) as Button
		if answer == null:
			break
		answer.pressed.emit()
	var cpu_state: Dictionary = cpu.call("get_machine_state")
	_check(bool(cpu_state["halted"]), "CPU program reaches HALT after predicted microsteps")
	_check(int(cpu_state["ACC"]) == 12 and int(cpu_state["PC"]) == 4
		and String(cpu_state["CIR"]) == "HALT" and int((cpu_state["RAM"] as Dictionary)[12]) == 12,
		"CPU fetches all four instructions and writes LOAD 7 + ADD 5 result to RAM[12]")
	_check(store != null and bool(store.call("is_completed", "software", "SW-CPU-01")), "CPU completion stored under its independent progress id")
	var cpu_reset := cpu.find_child("ResetProgramBtn", true, false) as Button
	cpu_reset.pressed.emit()
	cpu_state = cpu.call("get_machine_state")
	_check(int(cpu.call("get_step_index")) == 0 and int(cpu_state["ACC"]) == 0 and int(cpu_state["PC"]) == 0,
		"CPU reset restores the initial program and registers")
	(sw.find_child("CourseBackBtn", true, false) as Button).pressed.emit()

	# RAM addressing: edits affect outcomes; direct and indirect paths report real reads.
	(sw.find_child("StartLesson_ram", true, false) as Button).pressed.emit()
	var ram := sw.find_child("ActiveLab_ram", true, false)
	_check(ram != null, "RAM/addressing lesson opens from its course button")
	_check_touch_targets(ram, "RAMAddressingLab")
	(ram.find_child("Mode_direct", true, false) as Button).pressed.emit()
	(ram.find_child("RAMValue_10", true, false) as LineEdit).text = "42"
	(ram.find_child("PredictBtn", true, false) as Button).pressed.emit()
	(ram.find_child("Option_0", true, false) as Button).pressed.emit()
	_check(not bool(ram.get("_finished")), "RAM wrong answer does not mark the exercise complete")
	(ram.find_child("Option_2", true, false) as Button).pressed.emit()
	_check(String((ram.find_child("AccessTrace", true, false) as Label).text).contains("RAM[10]=42"),
		"Direct addressing reads edited RAM cell and shows its path")
	tm.call("set_theme_id", "night")
	_check(int((ram.call("get_memory") as Dictionary)[10]) == 42
		and (ram.get("_completed_modes") as Array).has("direct"),
		"RAM theme refresh preserves edited memory and completed mode state")
	tm.call("set_theme_id", course_theme)
	for _repeat in 2:
		(ram.find_child("Mode_direct", true, false) as Button).pressed.emit()
		(ram.find_child("PredictBtn", true, false) as Button).pressed.emit()
		(ram.find_child("Option_2", true, false) as Button).pressed.emit()
	_check(not bool(store.call("is_completed", "software", "SW-RAM-01")),
		"Repeating one addressing mode cannot satisfy the three-mode completion condition")
	(ram.find_child("Mode_indirect", true, false) as Button).pressed.emit()
	(ram.find_child("RAMValue_10", true, false) as LineEdit).text = "20"
	(ram.find_child("RAMValue_20", true, false) as LineEdit).text = "73"
	(ram.find_child("PredictBtn", true, false) as Button).pressed.emit()
	(ram.find_child("Option_3", true, false) as Button).pressed.emit()
	_check(String((ram.find_child("AccessTrace", true, false) as Label).text).contains("第一次 READ")
		and String((ram.find_child("AccessTrace", true, false) as Label).text).contains("第二次 READ"),
		"Indirect addressing exposes pointer and data reads")
	(ram.find_child("Mode_immediate", true, false) as Button).pressed.emit()
	(ram.find_child("OperandInput", true, false) as LineEdit).text = ""
	(ram.find_child("PredictBtn", true, false) as Button).pressed.emit()
	_check(ram.find_child("Option_0", true, false) == null, "RAM rejects an empty operand rather than coercing it to zero")
	(ram.find_child("OperandInput", true, false) as LineEdit).text = "10"
	(ram.find_child("PredictBtn", true, false) as Button).pressed.emit()
	(ram.find_child("Option_0", true, false) as Button).pressed.emit()
	_check(bool(store.call("is_completed", "software", "SW-RAM-01")), "RAM lesson completes after all three modes")
	_check(bool(store.call("is_completed", "software", "SW-01")), "legacy virtual-desktop progress remains preserved")
	(ram.find_child("WriteAddressInput", true, false) as LineEdit).text = "30"
	(ram.find_child("WriteValueInput", true, false) as LineEdit).text = "88"
	(ram.find_child("WriteBackBtn", true, false) as Button).pressed.emit()
	_check(int((ram.call("get_memory") as Dictionary)[30]) == 88
		and String((ram.find_child("AccessTrace", true, false) as Label).text).contains("WRITE"),
		"RAM write-back updates memory and shows address/data/control feedback")
	(ram.find_child("ResetLab", true, false) as Button).pressed.emit()
	_check(int((ram.call("get_memory") as Dictionary)[10]) == 20 and int((ram.call("get_memory") as Dictionary)[20]) == 73
		and int((ram.call("get_memory") as Dictionary)[30]) == 9
		and String((ram.find_child("OperandInput", true, false) as LineEdit).text) == "10",
		"RAM reset restores memory and operand")
	(sw.find_child("CourseBackBtn", true, false) as Button).pressed.emit()
	(sw.find_child("StartLesson_boolean", true, false) as Button).pressed.emit()
	var boolean_lab := sw.find_child("ActiveLab_boolean", true, false)
	_check(boolean_lab != null, "Boolean lesson opens from its course button")
	_check_touch_targets(boolean_lab, "BooleanLab")
	_check(bool(boolean_lab.call("gate_value", "AND", 1, 1)), "Boolean AND produces the expected output")
	_check(not bool(store.call("is_completed", "software", "SW-BOOL-01")), "Boolean lesson waits for the student interaction")
	sw.connect("lesson_completed", _track_software_completion)
	var boolean_row0 := boolean_lab.find_child("TruthRow0", true, false) as HBoxContainer
	var boolean_prediction0 := boolean_row0.find_child("Prediction0", true, false) as OptionButton
	var boolean_submit0 := boolean_row0.find_child("SubmitRow0", true, false) as Button
	boolean_prediction0.select(2)
	boolean_submit0.pressed.emit()
	_check(not boolean_prediction0.disabled and not bool(store.call("is_completed", "software", "SW-BOOL-01")),
		"Boolean wrong row remains retryable and does not complete the lab")
	boolean_prediction0.select(1)
	boolean_submit0.pressed.emit()
	_check(boolean_prediction0.disabled, "Boolean correct row locks after real submission")
	var and_outputs := [0, 0, 0, 1]
	for row_index in range(1, 4):
		var row := boolean_lab.find_child("TruthRow%d" % row_index, true, false) as HBoxContainer
		var picker := row.find_child("Prediction%d" % row_index, true, false) as OptionButton
		picker.select(2 if int(and_outputs[row_index]) == 1 else 1)
		(row.find_child("SubmitRow%d" % row_index, true, false) as Button).pressed.emit()
	_check(bool(store.call("is_completed", "software", "SW-BOOL-01"))
		and int(_software_completion_counts.get("boolean", 0)) == 1,
		"Boolean truth-table challenge records one completion")
	(boolean_lab.find_child("GateOR", true, false) as Button).pressed.emit()
	var boolean_progress := boolean_lab.get("_progress_label") as Label
	_check(boolean_progress != null and String(boolean_progress.text).begins_with("0 / 4"),
		"Changing Boolean gate starts a fresh truth-table challenge")
	var or_outputs := [0, 1, 1, 1]
	for row_index in range(4):
		var row := boolean_lab.find_child("TruthRow%d" % row_index, true, false) as HBoxContainer
		var picker := row.find_child("Prediction%d" % row_index, true, false) as OptionButton
		picker.select(2 if int(or_outputs[row_index]) == 1 else 1)
		(row.find_child("SubmitRow%d" % row_index, true, false) as Button).pressed.emit()
	_check(int(_software_completion_counts.get("boolean", 0)) == 1,
		"Repeating Boolean completion after a gate change does not duplicate saved progress")
	(sw.find_child("CourseBackBtn", true, false) as Button).pressed.emit()

	var mock_sw := MockShell.new()
	root.add_child(mock_sw)
	sw.call("bind_shell", mock_sw)
	_check(mock_sw.rail_items.size() == 3, "Software bind_shell populates the three current lessons")
	var tray_icons_safe := true
	for tray_item in mock_sw.tray_items:
		if tray_item.has("icon") and tray_item["icon"] != null and not (tray_item["icon"] is Texture2D):
			tray_icons_safe = false
	_check(tray_icons_safe, "Software tray data omits non-Texture2D icons")
	_check(absf(float(mock_sw.progress_val) - 1.0) < 0.001, "Software progress counts only the three current lesson ids")
	sw.call("unbind_shell")

	# 4. PseudoIde
	var pi := PseudoScene.instantiate() as Control
	root.add_child(pi)
	_check(pi != null, "pseudo_ide instantiated")
	if pi != null and pi.has_method("use_vfs_memory_only"):
		pi.call("use_vfs_memory_only", true)
	_check_touch_targets(pi, "PseudoIde")

	var out_view := pi.find_child("OutputView", true, false) as RichTextLabel
	_check(out_view != null and not out_view.bbcode_enabled, "PseudoIde OutputView.bbcode_enabled == false")

	var sym_bar := pi.find_child("SymbolBar", true, false)
	_check(sym_bar == null, "PseudoIde has no permanent SymbolBar (keyboard-first)")

	var ed := pi.find_child("CodeEditor", true, false) as CodeEdit
	_check(ed != null and ed.text.strip_edges().length() > 0 and ed.text.contains("DECLARE"),
		"PseudoIde starts with non-empty playground.psc")

	var run_btn := pi.find_child("RunBtn", true, false) as Button
	if run_btn != null:
		run_btn.pressed.emit()
		for _f in range(20):
			if not bool(pi.get("_running")):
				break
			await process_frame
	_check(out_view != null and out_view.text.contains("15"), "PseudoIde runs default playground.psc -> 15")

	_check(bool(pi.call("open_file", "workspace", "examples/hello.psc")), "PseudoIde opens workspace examples/hello.psc")
	if run_btn != null:
		run_btn.pressed.emit()
		for _f in range(20):
			if not bool(pi.get("_running")):
				break
			await process_frame
	_check(out_view != null and out_view.text.contains("15"), "PseudoIde runs examples/hello.psc -> 15")

	# Split Learn/Code & PrincipleLab
	var left_aux := pi.find_child("LeftAuxPane", true, false) as Control
	var lesson_pane := pi.find_child("LessonPane", true, false) as Control
	var ed_console := pi.find_child("EditorAndConsole", true, false) as Control
	var split_btn := pi.find_child("SplitToggleBtn", true, false) as Button
	_check(left_aux != null and not left_aux.visible, "LeftAuxPane starts hidden in workspace mode")
	if split_btn != null:
		var original_locale: String = tm.call("get_locale")
		tm.call("set_locale", "zh")
		_check(split_btn.text == "左学右写", "SplitToggleBtn offers splitting in Chinese")
		split_btn.pressed.emit()
		_check(split_btn.text == "仅代码", "SplitToggleBtn offers returning to code-only mode in Chinese")
		tm.call("set_locale", "en")
		_check(split_btn.text == "Code Only", "SplitToggleBtn translates the active split state")
		split_btn.pressed.emit()
		_check(split_btn.text == "Split Learn", "SplitToggleBtn restores the split action when closed in English")
		tm.call("set_locale", original_locale)
		split_btn.pressed.emit()
		await process_frame
		await process_frame
		_check(root.get_visible_rect().encloses(split_btn.get_global_rect()),
			"SplitToggleBtn remains fully visible with the console tabs in split mode")
	_check(left_aux != null and left_aux.visible, "SplitToggleBtn opens LeftAuxPane")
	_check(lesson_pane != null and lesson_pane.visible, "LessonPane visible in split learn mode")
	_check(ed_console != null and ed_console.visible, "EditorAndConsole remains visible in split mode")

	var pslot := pi.find_child("PrincipleSlot", true, false) as Control
	var act_principle := pi.find_child("ActPrinciplesBtn", true, false) as Button
	_check(pslot != null and not pslot.visible, "PrincipleSlot starts hidden")
	if act_principle != null and pslot != null:
		act_principle.pressed.emit()
		_check(pslot.visible, "PrincipleSlot toggles visible via ActPrinciplesBtn")
		act_principle.pressed.emit()
		_check(not pslot.visible, "PrincipleSlot toggles hidden via ActPrinciplesBtn")

	# Syntax error jump button + ProblemsPane item
	var jump_btn := pi.find_child("ErrorJumpBtn", true, false) as Button
	if ed != null and run_btn != null and jump_btn != null:
		ed.text = "x <- 1\nBADLINE ???\n"
		run_btn.pressed.emit()
		for _f in range(10):
			if not bool(pi.get("_running")):
				break
			await process_frame
		_check(not jump_btn.disabled, "ErrorJumpBtn enabled on syntax error")
		jump_btn.pressed.emit()
		_check(ed.get_caret_line() == 1, "ErrorJumpBtn jumps caret to error line 1")
		var prob_btn := pi.find_child("ProblemItem_0", true, false) as Button
		_check(prob_btn != null, "ProblemsPane lists ProblemItem_0")
		if prob_btn != null:
			ed.set_caret_line(0)
			prob_btn.pressed.emit()
			_check(ed.get_caret_line() == 1, "ProblemItem_0 jumps caret to error line 1")
		var reset_btn := pi.find_child("ResetBtn", true, false) as Button
		if reset_btn != null:
			var before_reset := ed.text
			reset_btn.pressed.emit()
			var confirmation := pi.find_child("WorkspaceConfirm", true, false) as ConfirmationDialog
			_check(confirmation.visible and ed.text == before_reset, "PseudoIde requests confirmation before replacing a lesson buffer")
			confirmation.get_cancel_button().pressed.emit()
			_check(ed.text == before_reset, "Canceling lesson restore preserves the buffer")

	var mock_pi := MockShell.new()
	root.add_child(mock_pi)
	pi.call("bind_shell", mock_pi)
	_check(mock_pi.rail_items.size() == 4, "PseudoIde bind_shell populates 4 rail items")
	pi.call("open_lesson", "01-基础与变量/01_variables.lesson")
	if ed != null and run_btn != null:
		ed.text = "// lesson 1 solved\nCONSTANT PASS_MARK <- 60\nDECLARE baseScore : INTEGER\nDECLARE bonus : INTEGER\nDECLARE totalScore : INTEGER\nbaseScore <- 75\nbonus <- 20\ntotalScore <- baseScore + bonus\nOUTPUT \"Pass Mark: \", PASS_MARK\nOUTPUT \"Total: \", totalScore\n"
		run_btn.pressed.emit()
		for _f in range(20):
			if not bool(pi.get("_running")):
				break
			await process_frame
	_check(absf(mock_pi.progress_val - 1.0) < 0.001, "PseudoIde reports progress 1.0 after valid lesson completion")
	pi.call("bind_shell", null)

	var sidebar := pi.find_child("FileSidebar", true, false) as Control
	var explorer_button := pi.find_child("ActExplorerBtn", true, false) as Button
	var tree := pi.find_child("ExplorerTree", true, false) as Tree
	_check(not sidebar.visible, "opening a lesson collapses the file list")
	var lesson_buffer := ed.text
	explorer_button.pressed.emit()
	_check(sidebar.visible and lesson_pane.visible, "left button reopens the file list without closing the lesson")
	explorer_button.pressed.emit()
	_check(not sidebar.visible and lesson_pane.visible and ed.text == lesson_buffer,
		"collapsing the file list preserves the lesson split and editor buffer")

	pi.call("create_workspace_file", "", "highlight_demo.psc", "OUTPUT \"open\nDECLARE value : INTEGER")
	var syntax := ed.syntax_highlighter as CodeHighlighter
	_check(syntax != null and syntax.get_line_syntax_highlighting(1).get(0, {}).get("color") == syntax.get_keyword_color("DECLARE"),
		"an unfinished string does not hide the next line's keyword highlighting")
	pi.call("create_workspace_file", "", "highlight_demo.txt", "DECLARE plain text")
	_check(ed.syntax_highlighter == null, "text files do not use pseudocode syntax highlighting")
	var code_tab := pi.find_child("Tab_highlight_demo_psc", true, false) as Button
	code_tab.pressed.emit()
	var selected_meta: Dictionary = tree.get_selected().get_metadata(0) if tree.get_selected() != null else {}
	_check(selected_meta.get("path") == "highlight_demo.psc" and ed.syntax_highlighter is CodeHighlighter,
		"switching tabs restores the selected explorer file and pseudocode highlighting")

	var compact_frame := Control.new()
	compact_frame.size = Vector2(800, 700)
	root.add_child(compact_frame)
	pi.reparent(compact_frame, false)
	pi.call("open_lesson", "01-基础与变量/01_variables.lesson")
	explorer_button.pressed.emit()
	var original_ide_locale: String = tm.call("get_locale")
	for locale in ["zh", "en"]:
		tm.call("set_locale", locale)
		await process_frame
		await process_frame
		var frame := compact_frame.get_global_rect()
		var step := pi.find_child("StepBtn", true, false) as Button
		var stop := pi.find_child("StopBtn", true, false) as Button
		_check(frame.encloses(run_btn.get_global_rect()) and frame.encloses(step.get_global_rect())
			and frame.encloses(stop.get_global_rect()) and frame.encloses(split_btn.get_global_rect()),
			"PseudoIde keeps execution and split controls in 800px %s layout" % locale)
		_check(sidebar.visible and lesson_pane.visible and ed.size.x >= 180 and frame.encloses(ed.get_global_rect()),
			"PseudoIde keeps the %spx editor inside the compact %s layout" % [ed.size.x, locale])
	tm.call("set_locale", original_ide_locale)

	# 5. Theme switching resilience across all 4 scenes
	if tm != null:
		tm.call("set_theme_id", "night")
		_check(String(tm.call("get_theme_id")) == "night", "Theme switched to night across all 4 scenes")
		tm.call("set_theme_id", "day")
		_check(String(tm.call("get_theme_id")) == "day", "Theme switched back to day across all 4 scenes")

	if _fails > 0:
		printerr("FAIL test_module_pages (%d failures)" % _fails)
		quit(1)
		return
	print("PASS test_module_pages")
	quit(0)
