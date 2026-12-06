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
	_check_touch_targets(pi, "PseudoIde")

	var out_view := pi.find_child("OutputView", true, false) as RichTextLabel
	_check(out_view != null and not out_view.bbcode_enabled, "PseudoIde OutputView.bbcode_enabled == false")

	var sym_bar := pi.find_child("SymbolBar", true, false)
	_check(sym_bar != null and sym_bar.get_child_count() == 8, "PseudoIde SymbolBar has 8 keys")
	for sk in sym_bar.get_children():
		var sb := sk as Button
		_check(sb.custom_minimum_size.x >= 48.0 and sb.custom_minimum_size.y >= 44.0,
			"Symbol key %s >= 48x44" % sb.name)

	var file_loop := pi.find_child("File_02_loop_psc", true, false) as Button
	_check(file_loop != null, "PseudoIde has 02_loop.psc")
	if file_loop != null:
		file_loop.pressed.emit()
	var run_btn := pi.find_child("RunBtn", true, false) as Button
	if run_btn != null:
		run_btn.pressed.emit()
	_check(out_view != null and out_view.text.contains("15"), "PseudoIde runs 02_loop.psc safely -> 15")

	# Test SymbolBar insertion + syntax error jump button
	var ed := pi.find_child("CodeEditor", true, false) as CodeEdit
	var jump_btn := pi.find_child("ErrorJumpBtn", true, false) as Button
	if ed != null and run_btn != null and jump_btn != null:
		var sym_arrow := pi.find_child("Sym_<-", true, false) as Button
		if sym_arrow != null:
			var before_len := ed.text.length()
			sym_arrow.pressed.emit()
			_check(ed.text.length() > before_len, "SymbolBar inserts <- into CodeEditor")
		ed.text = "x <- 1\nBADLINE ???\n"
		run_btn.pressed.emit()
		_check(not jump_btn.disabled, "ErrorJumpBtn enabled on syntax error")
		jump_btn.pressed.emit()
		_check(ed.get_caret_line() == 1, "ErrorJumpBtn jumps caret to error line 1")
		var reset_btn := pi.find_child("ResetBtn", true, false) as Button
		if reset_btn != null:
			reset_btn.pressed.emit()

	var mode_btn := pi.find_child("ModeTabBtn", true, false) as Button
	var pslot := pi.find_child("PrincipleSlot", true, false) as Control
	_check(pslot != null and not pslot.visible, "PrincipleSlot starts hidden")
	if mode_btn != null and pslot != null:
		mode_btn.pressed.emit()
		_check(pslot.visible, "PrincipleSlot toggles visible")
		mode_btn.pressed.emit()

	var mock_pi := MockShell.new()
	root.add_child(mock_pi)
	pi.call("bind_shell", mock_pi)
	_check(mock_pi.rail_items.size() == 4, "PseudoIde bind_shell populates 4 rail items")
	_check(absf(mock_pi.progress_val - 1.0) < 0.001, "PseudoIde reports progress 1.0 after valid run")
	pi.call("bind_shell", null)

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
