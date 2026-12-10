extends SceneTree
## Smoke + functional test for all 4 module scenes:
##   hardware_workspace.tscn, software_workspace.tscn, virtual_desktop.tscn, pseudo_ide.tscn
## Run:
##   godot --headless --path game --import
##   godot --headless --path game -s res://tests/test_module_pages.gd

const HardwareScene := preload("res://scenes/hardware/hardware_workspace.tscn")
const SoftwareScene := preload("res://scenes/software/software_workspace.tscn")
const DesktopScene := preload("res://scenes/software/virtual_desktop.tscn")
const PseudoScene := preload("res://scenes/pseudocode/pseudo_ide.tscn")

var _fails: int = 0


class MockShell extends Node:
	signal rail_item_pressed(id: String)
	signal tray_item_pressed(id: String)

	var rail_items: Array = []
	var tray_items: Array = []
	var progress_val: float = -1.0

	func set_rail_items(items: Array) -> void:
		rail_items = items

	func set_tray_items(items: Array) -> void:
		tray_items = items

	func set_progress(ratio: float) -> void:
		progress_val = ratio


func _check(cond: bool, msg: String) -> void:
	if cond:
		print("  ok   ", msg)
	else:
		_fails += 1
		printerr("  FAIL ", msg)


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
		if store.has_method("set_setting"):
			store.call("set_setting", "software_os_skin", "")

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

	# 2. VirtualDesktop standalone
	var vd := DesktopScene.instantiate() as Control
	root.add_child(vd)
	_check(vd != null, "virtual_desktop instantiated")
	_check_touch_targets(vd, "VirtualDesktop")
	var grid := vd.find_child("DesktopGrid", true, false)
	_check(grid != null, "VirtualDesktop has DesktopGrid")
	for skin in ["windows", "ios", "android"]:
		vd.call("set_os_skin", skin)
		_check(String(vd.get("os_skin")) == skin, "VirtualDesktop switches to %s" % skin)
	var first_icon := vd.find_child("Icon_settings", true, false) as Button
	_check(first_icon != null and first_icon.custom_minimum_size.x >= 64.0 and first_icon.custom_minimum_size.y >= 64.0,
		"VirtualDesktop icons >= 64x64")

	# 3. SoftwareWorkspace
	var sw := SoftwareScene.instantiate() as Control
	root.add_child(sw)
	_check(sw != null, "software_workspace instantiated")
	_check_touch_targets(sw, "SoftwareWorkspace")

	var gate := sw.find_child("OsGateModal", true, false) as Control
	_check(gate != null and gate.visible, "Software OsGateModal visible when os_skin == ''")
	var pick_ios := sw.find_child("PickOs_ios", true, false) as Button
	_check(pick_ios != null, "Software PickOs_ios exists")
	pick_ios.pressed.emit()
	_check(not gate.visible, "Software OsGateModal hides after picking OS")
	_check(String(sw.get("os_skin")) == "ios", "Software os_skin set to ios")

	var safe_btn := sw.find_child("SafeHelpBtn", true, false) as Button
	_check(safe_btn != null and not safe_btn.visible, "SafeHelpBtn hidden in dark_mode")
	sw.call("select_scenario", "boot_repair")
	_check(safe_btn.visible, "SafeHelpBtn visible in boot_repair")
	safe_btn.pressed.emit()
	var inner_vd := sw.find_child("VirtualDesktop", true, false)
	_check(inner_vd != null and String(inner_vd.call("current_window")) == "help", "SafeHelpBtn opens help window")

	var mock_sw := MockShell.new()
	root.add_child(mock_sw)
	sw.call("bind_shell", mock_sw)
	_check(mock_sw.rail_items.size() >= 6, "Software bind_shell populates rail items")
	sw.call("bind_shell", bare_node)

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
