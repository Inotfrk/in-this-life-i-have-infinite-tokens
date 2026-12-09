extends SceneTree
## Comprehensive headless test suite for the Cambridge 0478 / 9618 Pseudocode IDE,
## Interpreter, Dual-Root VFS, Split Learn/Code UX, CD-07 anti-bypass, and Static Safety.
## Run:
##   godot --headless --path game --import
##   godot --headless --path game -s res://tests/test_pseudocode.gd

const InterpScript := preload("res://scripts/pseudocode/pseudo_interpreter.gd")
const LexerScript := preload("res://scripts/pseudocode/pseudo_lexer.gd")
const ParserScript := preload("res://scripts/pseudocode/pseudo_parser.gd")
const ErrorsScript := preload("res://scripts/pseudocode/pseudo_errors.gd")
const VfsScript := preload("res://scripts/pseudocode/pseudo_vfs.gd")
const PseudoScene := preload("res://scenes/pseudocode/pseudo_ide.tscn")

var _passed: int = 0
var _fails: int = 0


class MockIdeShell extends Node:
	signal rail_item_selected(item_id: String)
	signal rail_item_pressed(item_id: String)
	signal hint_requested()

	var rail_items: Array = []
	var tray_items: Array = []
	var progress_val: float = -1.0
	var narrator_targets: Array[String] = []
	var updated_targets: Array[String] = []

	func set_rail_items(items: Array, _active_id: String = "") -> void:
		rail_items = items

	func set_tray_items(items: Array, _selected_id: String = "") -> void:
		tray_items = items

	func set_tray_visible(_v: bool) -> void:
		pass

	func set_progress(ratio: float, _hint: String = "", _chapter: String = "", _scrub: bool = false) -> void:
		progress_val = ratio

	func open_narrator_for_target(target_id: String) -> void:
		narrator_targets.append(target_id)

	func update_narrator_target(target_id: String) -> void:
		updated_targets.append(target_id)


func _check(cond: bool, msg: String) -> void:
	if cond:
		_passed += 1
	else:
		_fails += 1
		printerr("  FAIL ", msg)


func _run_src(src: String, opts: Dictionary = {}) -> Dictionary:
	var interp: PseudoInterpreter = InterpScript.new()
	return interp.run_sync(src, opts)


func _collect_buttons(node: Node, out: Array) -> void:
	if node is Button:
		out.append(node)
	for c in node.get_children():
		_collect_buttons(c, out)


func _find_tree_item_by_meta(item: TreeItem, root_id: String, path: String) -> TreeItem:
	if item == null:
		return null
	var meta: Variant = item.get_metadata(0)
	if meta is Dictionary:
		var md := meta as Dictionary
		if String(md.get("root", "")) == root_id and String(md.get("path", "")) == path:
			return item
	var child := item.get_first_child()
	while child != null:
		var found := _find_tree_item_by_meta(child, root_id, path)
		if found != null:
			return found
		child = child.get_next()
	return null


func _await_ide_idle(pi: Node, max_frames: int = 30) -> void:
	for _i in range(max_frames):
		if not bool(pi.get("_running")):
			return
		await process_frame


func _initialize() -> void:
	call_deferred(&"_run_all")


func _run_all() -> void:
	var store := root.get_node_or_null("AppStore")
	if store != null and store.has_method("use_memory_backend"):
		store.call("use_memory_backend", true)
		store.call("reset_all")

	var tm := root.get_node_or_null("ThemeManager")
	if tm != null and tm.has_method("set_theme_id"):
		tm.call("set_reduce_motion", true)
		tm.call("set_theme_id", "day")
		if tm.has_method("set_locale"):
			tm.call("set_locale", "zh")

	_test_audit_scenarios()
	_test_keyboard_and_unicode_compat()
	_test_cambridge_language_coverage()
	_test_trace_arrays_and_limits()
	_test_manual_execution()
	_test_two_root_vfs()
	await _test_pseudo_ide_ux()
	await _test_ide_run_session()
	await _test_ide_file_transactions()
	await _test_workspace_shell_integration()
	_test_static_safety_scan()

	if _fails > 0:
		printerr("FAIL test_pseudocode (passed=%d, failures=%d)" % [_passed, _fails])
		quit(1)
		return
	print("PASS test_pseudocode (passed=%d, failures=0)" % _passed)
	quit(0)


# ------------------------------------------------------------------ 1. Previously Failing Audit Scenarios
func _test_audit_scenarios() -> void:
	# // inside string literals preserved, trailing // comment stripped
	var r_url := _run_src("OUTPUT \"https://example.com\" // inline comment\nOUTPUT \"a // b\"")
	_check(r_url["status"] == "success", "audit: // inside string literal succeeds")
	_check(r_url["output"] == ["https://example.com", "a // b"], "audit: // inside string literal intact")

	# Parenthesized expressions and unary minus
	var r_expr := _run_src("DECLARE x : INTEGER\nx <- 5\nOUTPUT (1 + 2) * 3\nOUTPUT -x\nOUTPUT -(1 + 2)\nOUTPUT ((2 + 3) * (4 - 1))")
	_check(r_expr["status"] == "success", "audit: parenthesized & unary minus succeeds")
	_check(r_expr["output"] == ["9", "-5", "-3", "15"], "audit: parenthesized & unary minus values")

	# Unmatched ENDIF & stray ELSE with line/col diagnostics
	var r_endif := _run_src("DECLARE a : INTEGER\na <- 1\nENDIF")
	_check(r_endif["status"] == "error", "audit: unmatched ENDIF fails")
	_check(r_endif["error"].get("code", "") == "UNMATCHED_ENDIF", "audit: UNMATCHED_ENDIF code")
	_check(int(r_endif["error"].get("line", 0)) == 3 and int(r_endif["error"].get("column", 0)) >= 1,
		"audit: UNMATCHED_ENDIF reports line 3 & col")

	var r_else := _run_src("DECLARE a : INTEGER\n  ELSE\nOUTPUT a")
	_check(r_else["status"] == "error", "audit: stray ELSE fails")
	_check(r_else["error"].get("code", "") == "STRAY_ELSE", "audit: STRAY_ELSE code")
	_check(int(r_else["error"].get("line", 0)) == 2 and int(r_else["error"].get("column", 0)) >= 1,
		"audit: STRAY_ELSE reports line 2 & col")

	# Lexicographical string comparisons
	var r_cmp := _run_src("OUTPUT \"abc\" < \"def\"\nOUTPUT \"zebra\" < \"apple\"\nOUTPUT \"abc\" <= \"abc\"\nOUTPUT \"abc\" <> \"def\"")
	_check(r_cmp["status"] == "success", "audit: lexicographical string comparison succeeds")
	_check(r_cmp["output"] == ["TRUE", "FALSE", "TRUE", "TRUE"], "audit: lexicographical comparison results")

	# String & concatenation works cleanly, while + on strings emits STRING_PLUS_HINT
	var r_amp := _run_src("OUTPUT \"hi \" & \"there\"")
	_check(r_amp["status"] == "success" and r_amp["output"] == ["hi there"], "audit: & concatenates strings")

	var r_plus := _run_src("OUTPUT \"a\" + \"b\"", {"locale": "en"})
	_check(r_plus["status"] == "error", "audit: string + string fails")
	_check(r_plus["error"].get("code", "") == "STRING_PLUS_HINT", "audit: string + emits STRING_PLUS_HINT")
	_check(String(r_plus["error"].get("hint", "")).contains("&"), "audit: STRING_PLUS_HINT hint suggests &")

	# Assign '=' hint & lowercase keyword diagnostic
	var r_eq_assign := _run_src("DECLARE k : INTEGER\nk = 5")
	_check(r_eq_assign["status"] == "error" and r_eq_assign["error"].get("code", "") == "ASSIGN_HINT",
		"audit: '=' assignment emits ASSIGN_HINT")
	var r_lower := _run_src("declare k : INTEGER")
	_check(r_lower["status"] == "error" and r_lower["error"].get("code", "") == "LOWERCASE_KEYWORD",
		"audit: lowercase keyword emits LOWERCASE_KEYWORD")


# ------------------------------------------------------------------ 2. Keyboard Input & Cambridge Compatibility
func _test_keyboard_and_unicode_compat() -> void:
	var ascii_prog := """
DECLARE a : INTEGER
DECLARE b : INTEGER
a <- 10
b <- 20
IF a <> b AND a <= 10 AND b >= 20 THEN
    OUTPUT a + b
ENDIF
"""
	var unicode_prog := """
DECLARE a : INTEGER
DECLARE b : INTEGER
a ← 10
b ← 20
IF a <> b AND a <= 10 AND b >= 20 THEN
    OUTPUT a + b
ENDIF
"""
	var r1 := _run_src(ascii_prog)
	var r2 := _run_src(unicode_prog)
	_check(r1["status"] == "success" and r2["status"] == "success", "compat: ASCII <- and Unicode ← both succeed")
	_check(r1["output"] == r2["output"] and r1["output"] == ["30"], "compat: identical output for <- and ←")
	_check(r1["variables"] == r2["variables"], "compat: identical variables for <- and ←")


# ------------------------------------------------------------------ 3. Full Cambridge 0478 & 9618 Language Coverage
func _test_cambridge_language_coverage() -> void:
	# 1D/2D arrays + bounds check
	var arr_prog := """
DECLARE a : ARRAY[1:4] OF INTEGER
DECLARE grid : ARRAY[0:1, 1:2] OF STRING
a[1] <- 10
a[4] <- 40
grid[0, 1] <- "TL"
grid[1, 2] <- "BR"
OUTPUT a[1] + a[4], ",", grid[0, 1], "-", grid[1, 2]
"""
	var r_arr := _run_src(arr_prog)
	_check(r_arr["status"] == "success" and r_arr["output"] == ["50,TL-BR"], "lang: 1D/2D ARRAY read/write")

	var r_oob := _run_src("DECLARE a : ARRAY[1:3] OF INTEGER\na[4] <- 9")
	_check(r_oob["status"] == "error" and r_oob["error"].get("code", "") == "ARRAY_BOUNDS",
		"lang: ARRAY out-of-bounds triggers ARRAY_BOUNDS")

	# CONSTANT syntax per syllabus (0478 <- vs 9618 =)
	var r_c0478 := _run_src("CONSTANT MAX <- 7\nOUTPUT MAX", {"syllabus": "igcse_0478"})
	_check(r_c0478["status"] == "success" and r_c0478["output"] == ["7"], "lang: 0478 CONSTANT <- works")
	var r_c9618 := _run_src("CONSTANT MAX = 7\nOUTPUT MAX", {"syllabus": "alevel_9618"})
	_check(r_c9618["status"] == "success" and r_c9618["output"] == ["7"], "lang: 9618 CONSTANT = works")
	var r_c_bad := _run_src("CONSTANT MAX = 7", {"syllabus": "igcse_0478"})
	_check(r_c_bad["status"] == "error" and r_c_bad["error"].get("code", "") == "SYLLABUS_CONSTANT_OP",
		"lang: syllabus CONSTANT operator mismatch rejected")

	# IF..THEN..ELSE..ENDIF + CASE OF (discrete, TO range in 9618, OTHERWISE)
	var case_prog := """
DECLARE mark : INTEGER
mark <- 85
IF mark >= 50 THEN
    OUTPUT "PASS"
ELSE
    OUTPUT "FAIL"
ENDIF
CASE OF mark
    90 TO 100 : OUTPUT "A*"
    70 TO 89 : OUTPUT "A"
    OTHERWISE : OUTPUT "B"
ENDCASE
"""
	var r_case := _run_src(case_prog, {"syllabus": "alevel_9618"})
	_check(r_case["status"] == "success" and r_case["output"] == ["PASS", "A"],
		"lang: IF..ELSE..ENDIF & 9618 CASE OF range")

	var case_ow := """
DECLARE ch : CHAR
ch <- 'Z'
CASE OF ch
    'A' : OUTPUT "Alpha"
    'B', 'C' : OUTPUT "Beta"
    OTHERWISE : OUTPUT "Other"
ENDCASE
"""
	var r_ow := _run_src(case_ow)
	_check(r_ow["status"] == "success" and r_ow["output"] == ["Other"], "lang: CHAR literal & CASE OTHERWISE")

	# FOR positive & negative STEP, WHILE..DO..ENDWHILE, REPEAT..UNTIL
	var loops_prog := """
DECLARE i : INTEGER
DECLARE s : INTEGER
s <- 0
FOR i <- 1 TO 5 STEP 2
    s <- s + i
NEXT i
OUTPUT s
FOR i <- 6 TO 2 STEP -2
    OUTPUT i
NEXT i
DECLARE w : INTEGER
w <- 1
WHILE w < 4 DO
    w <- w + 1
ENDWHILE
OUTPUT w
DECLARE u : INTEGER
u <- 0
REPEAT
    u <- u + 1
UNTIL u = 3
OUTPUT u
"""
	var r_loops := _run_src(loops_prog)
	_check(r_loops["status"] == "success" and r_loops["output"] == ["9", "6", "4", "2", "4", "3"],
		"lang: FOR(+/- STEP), WHILE, REPEAT..UNTIL")

	# PROCEDURE (BYVAL vs BYREF) + CALL + recursive FUNCTION
	var sub_prog := """
DECLARE a : INTEGER
DECLARE b : INTEGER
PROCEDURE SwapDemo(BYVAL x : INTEGER, BYREF y : INTEGER)
    x <- 999
    y <- 888
ENDPROCEDURE
FUNCTION Fact(n : INTEGER) RETURNS INTEGER
    IF n <= 1 THEN
        RETURN 1
    ELSE
        RETURN n * Fact(n - 1)
    ENDIF
ENDFUNCTION
a <- 1
b <- 2
CALL SwapDemo(a, b)
OUTPUT a, ",", b, ",", Fact(5)
"""
	var r_sub := _run_src(sub_prog, {"syllabus": "alevel_9618"})
	_check(r_sub["status"] == "success" and r_sub["output"] == ["1,888,120"],
		"lang: PROCEDURE BYVAL/BYREF, CALL, and recursive FUNCTION")

	# Arithmetic & Logic: DIV, MOD, /, AND, OR, NOT, TRUE/FALSE
	var logic_prog := """
OUTPUT 17 DIV 5, ",", 17 MOD 5, ",", 5 / 2
OUTPUT (TRUE AND FALSE) OR (NOT FALSE)
"""
	var r_logic := _run_src(logic_prog)
	_check(r_logic["status"] == "success", "lang: arithmetic & logic succeeds")
	_check(r_logic["output"].size() == 2 and r_logic["output"][0].begins_with("3,2,2.5") and r_logic["output"][1] == "TRUE",
		"lang: DIV, MOD, /, AND, OR, NOT")

	# All Built-ins
	var bi_0478 := """
OUTPUT LENGTH("Hello")
OUTPUT SUBSTRING("Cambridge", 1, 4)
OUTPUT LCASE("AbC"), "-", UCASE("AbC")
OUTPUT ROUND(3.14159, 2)
OUTPUT NUM_TO_STRING(42), "|", STRING_TO_NUM("42") + 8
DECLARE rnd0 : REAL
rnd0 <- RANDOM()
OUTPUT rnd0 >= 0.0 AND rnd0 < 1.0
"""
	var r_bi0478 := _run_src(bi_0478, {"syllabus": "igcse_0478"})
	_check(r_bi0478["status"] == "success", "lang: 0478 built-ins succeed")
	_check(r_bi0478["output"].size() == 6 and r_bi0478["output"][0] == "5" and r_bi0478["output"][1] == "Camb" and r_bi0478["output"][2] == "abc-ABC" and r_bi0478["output"][4] == "42|50" and r_bi0478["output"][5] == "TRUE",
		"lang: 0478 built-ins exact outputs")

	var bi_9618 := """
OUTPUT MID("Pseudocode", 2, 4)
OUTPUT RIGHT("Pseudocode", 4)
OUTPUT INT(7.9)
OUTPUT IS_NUM("123.5"), ",", IS_NUM("abc")
DECLARE r9 : REAL
r9 <- RAND(10)
OUTPUT r9 >= 0.0 AND r9 < 10.0
"""
	var r_bi9618 := _run_src(bi_9618, {"syllabus": "alevel_9618"})
	_check(r_bi9618["status"] == "success", "lang: 9618 built-ins succeed")
	_check(r_bi9618["output"] == ["seud", "code", "7", "TRUE,FALSE", "TRUE"],
		"lang: 9618 MID, RIGHT, INT, IS_NUM, RAND exact outputs")

	# Sequential File I/O (WRITE, APPEND, READ, EOF, CLOSEFILE)
	var io_prog := """
DECLARE lineTxt : STRING
OPENFILE "log.txt" FOR WRITE
WRITEFILE "log.txt", "first"
CLOSEFILE "log.txt"
OPENFILE "log.txt" FOR APPEND
WRITEFILE "log.txt", "second"
CLOSEFILE "log.txt"
OPENFILE "log.txt" FOR READ
WHILE NOT EOF("log.txt") DO
    READFILE "log.txt", lineTxt
    OUTPUT lineTxt
ENDWHILE
CLOSEFILE "log.txt"
"""
	var r_io := _run_src(io_prog, {"syllabus": "alevel_9618"})
	_check(r_io["status"] == "success", "lang: sequential file I/O succeeds")
	_check(r_io["output"] == ["first", "second"], "lang: sequential file WRITE/APPEND/READ/EOF")
	_check(String(r_io["vfs_files"].get("log.txt", "")) == "first\nsecond", "lang: file I/O updates vfs_files")

	# Interactive stepped INPUT suspend & resume
	var in_prog := """
DECLARE name : STRING
DECLARE age : INTEGER
INPUT name
INPUT age
OUTPUT name, ":", age + 1
"""
	var interp: PseudoInterpreter = InterpScript.new()
	var st0 := interp.start_stepped(in_prog)
	_check(st0["status"] == "running", "input: stepped starts running")
	var st1 := interp.tick_budget(20)
	_check(st1["status"] == "waiting_input" and st1["input_prompt"] == "name",
		"input: suspends at first INPUT with waiting_input")
	var st2 := interp.provide_input("Ada")
	_check(st2["status"] == "waiting_input" and st2["input_prompt"] == "age",
		"input: suspends at second INPUT")
	var st3 := interp.provide_input("17")
	_check(st3["status"] == "success" and st3["output"] == ["Ada:18"],
		"input: resumes and finishes after provide_input")


# ------------------------------------------------------------------ 4. Trace Table, Arrays & Resource Limits
func _test_trace_arrays_and_limits() -> void:
	var tr_prog := """
DECLARE x : INTEGER
DECLARE arr2d : ARRAY[1:2, 1:2] OF INTEGER
x <- 10
x <- x + 5
arr2d[2, 1] <- 77
OUTPUT x, ",", arr2d[2, 1]
"""
	var r := _run_src(tr_prog)
	_check(r["status"] == "success", "trace/arrays: program succeeds")
	var trace: Array = r.get("trace", []) as Array
	_check(trace.size() >= 4, "trace: records multiple trace rows")
	var saw_x_15 := false
	for row_v in trace:
		var row := row_v as Dictionary
		var ch := row.get("changed", {}) as Dictionary
		if String(ch.get("x", "")) == "15":
			saw_x_15 = true
	_check(saw_x_15, "trace: captured variable update x=15")

	var arrs := r.get("arrays", {}) as Dictionary
	_check(arrs.has("arr2d"), "arrays: snapshot contains arr2d")
	var a2 := arrs.get("arr2d", {}) as Dictionary
	_check(int(a2.get("dims", 0)) == 2 and a2.get("bounds", []) == [[1, 2], [1, 2]],
		"arrays: 2D bounds captured")
	_check(a2.get("last_written", []) == [2, 1], "arrays: last_written [2, 1] captured")

	# MAX_STEPS (10000)
	var r_steps := _run_src("DECLARE x : INTEGER\nWHILE TRUE DO\n    x <- 1\nENDWHILE")
	_check(r_steps["status"] == "error" and r_steps["error"].get("code", "") == "STEP_LIMIT",
		"limits: infinite loop hits STEP_LIMIT (MAX_STEPS)")
	_check(int(r_steps.get("steps_used", 0)) > InterpScript.MAX_STEPS, "limits: steps_used exceeded MAX_STEPS")

	# OUTPUT_LIMIT
	var r_out := _run_src("DECLARE i : INTEGER\nFOR i <- 1 TO 1050\n    OUTPUT i\nNEXT i")
	_check(r_out["status"] == "error" and r_out["error"].get("code", "") == "OUTPUT_LIMIT",
		"limits: >1000 lines hits OUTPUT_LIMIT")

	# ARRAY_LIMIT
	var r_alim := _run_src("DECLARE big : ARRAY[1:5000] OF INTEGER")
	_check(r_alim["status"] == "error" and r_alim["error"].get("code", "") == "ARRAY_LIMIT",
		"limits: >4096 elements hits ARRAY_LIMIT")

	# cancel()
	var interp: PseudoInterpreter = InterpScript.new()
	interp.start_stepped("DECLARE x : INTEGER\nWHILE TRUE DO\n    x <- 1\nENDWHILE")
	interp.tick_budget(50)
	var r_cancel := interp.cancel()
	_check(r_cancel["status"] == "cancelled", "limits: cancel() returns status == cancelled")


func _test_manual_execution() -> void:
	var interp: PseudoInterpreter = InterpScript.new()
	interp.start_stepped("DECLARE points : INTEGER\npoints <- 2\nINPUT points\nOUTPUT points")
	var running := interp.tick_budget(1, false)
	_check(running["status"] == "running" and running["last_line"] == 1 and not running.has("trace"),
		"debug: continuous execution offers a light running snapshot")

	var paused := interp.pause()
	_check(paused["status"] == "paused" and interp.tick_budget(50)["steps_used"] == 1,
		"debug: a budget tick does not advance a paused program")
	var assigned := interp.step_once()
	_check(assigned["status"] == "paused" and assigned["last_line"] == 2 and assigned["variables"].get("points") == 2,
		"debug: single step executes exactly the next statement and snapshots its value")
	var waiting := interp.step_once()
	_check(waiting["status"] == "waiting_input" and waiting["last_line"] == 3,
		"debug: stepping INPUT requests a value")
	var given := interp.provide_input("17")
	_check(given["status"] == "paused" and given["steps_used"] == waiting["steps_used"] and given["output"].is_empty(),
		"debug: submitting input returns to pause without executing OUTPUT")
	var finished := interp.step_once()
	_check(finished["status"] == "success" and finished["last_line"] == 4 and finished["output"] == ["17"],
		"debug: the final statement finishes without a spare step")


# ------------------------------------------------------------------ 5a. Two-Root PseudoVfs
func _test_two_root_vfs() -> void:
	var vfs: PseudoVfs = VfsScript.new()
	vfs.use_memory_only(true)
	vfs.load_all()

	# Default workspace files intact
	var pg := vfs.read_file("workspace", "playground.psc")
	_check(bool(pg["ok"]) and String(pg["content"]).strip_edges().length() > 0, "vfs: playground.psc non-empty")

	# Workspace folder + file CRUD
	_check(bool(vfs.create_folder("workspace", "", "proj")["ok"]), "vfs: create workspace folder")
	_check(bool(vfs.create_file("workspace", "proj", "main.psc", "OUTPUT 42")["ok"]), "vfs: create file in folder")
	_check(bool(vfs.write_file("workspace", "proj/main.psc", "OUTPUT 99")["ok"]), "vfs: write workspace file")
	_check(String(vfs.read_file("workspace", "proj/main.psc")["content"]) == "OUTPUT 99", "vfs: read updated content")
	_check(bool(vfs.rename_node("workspace", "proj/main.psc", "app.psc")["ok"]), "vfs: rename workspace file")
	_check(bool(vfs.rename_node("workspace", "proj", "src")["ok"]), "vfs: rename workspace folder")
	_check(bool(vfs.read_file("workspace", "src/app.psc")["ok"]), "vfs: child file moved with renamed folder")
	_check(bool(vfs.delete_node("workspace", "src")["ok"]), "vfs: delete workspace folder")
	_check(not bool(vfs.read_file("workspace", "src/app.psc")["ok"]), "vfs: deleted folder child gone")

	# Creating/editing/renaming/deleting user .psc files inside learn chapter folders beside .lesson
	var chap := "01-基础与变量"
	_check(bool(vfs.create_file("learn", chap, "my_note.psc", "OUTPUT \"hi\"")["ok"]),
		"vfs: create user .psc inside learn chapter")
	_check(bool(vfs.write_file("learn", chap + "/my_note.psc", "OUTPUT \"edited\"")["ok"]),
		"vfs: edit user .psc inside learn chapter")
	_check(bool(vfs.rename_node("learn", chap + "/my_note.psc", "my_note2.psc")["ok"]),
		"vfs: rename user .psc inside learn chapter")
	_check(String(vfs.read_file("learn", chap + "/my_note2.psc")["content"]) == "OUTPUT \"edited\"",
		"vfs: read renamed learn user .psc")
	_check(bool(vfs.delete_node("learn", chap + "/my_note2.psc")["ok"]),
		"vfs: delete user .psc inside learn chapter")

	# Read-only protection on .lesson and .example.psc + path traversal rejection
	_check(not bool(vfs.write_file("learn", chap + "/01_variables.lesson", "hack")["ok"]),
		"vfs: .lesson write rejected")
	_check(not bool(vfs.delete_node("learn", chap + "/01_variables.lesson")["ok"]),
		"vfs: .lesson delete rejected")
	_check(not bool(vfs.rename_node("learn", chap + "/01_variables.lesson", "x.lesson")["ok"]),
		"vfs: .lesson rename rejected")
	_check(not bool(vfs.write_file("learn", chap + "/01_vars.example.psc", "hack")["ok"]),
		"vfs: .example.psc write rejected")
	_check(not bool(vfs.delete_node("learn", chap + "/01_vars.example.psc")["ok"]),
		"vfs: .example.psc delete rejected")
	_check(not bool(vfs.create_file("learn", chap, "hack.example.psc", "OUTPUT 1")["ok"]),
		"vfs: creating .example.psc in learn rejected")

	for bad_path in ["../secret.psc", "..\\secret.psc", "/abs.psc", "res://x.psc", "user://x.psc", "bad:name.psc"]:
		_check(not bool(vfs.read_file("workspace", bad_path)["ok"]), "vfs: rejects traversal/illegal read '%s'" % bad_path)
		_check(not bool(vfs.create_file("workspace", "", bad_path, "x")["ok"]), "vfs: rejects traversal/illegal create '%s'" % bad_path)

	# CD-07 anti-bypass check_lesson_completion
	var lpath := "01-基础与变量/01_variables.lesson"
	var ldata := vfs.get_lesson(lpath)
	var starter := String(ldata.get("starter_code", ""))
	var fake_ok := {"status": "success", "output": ["Pass Mark: 60", "Total: 95"], "vfs_files": {}}
	var c_unmod := vfs.check_lesson_completion(lpath, starter, fake_ok)
	_check(not bool(c_unmod["completed"]) and not bool(c_unmod["modified"]),
		"vfs CD-07: unmodified starter rejected")
	var solved := starter + "\nDECLARE bonus : INTEGER\nbonus <- 20\ntotalScore <- baseScore + bonus\nOUTPUT \"Total: \", totalScore\n"
	var run_solved := _run_src(solved)
	var c_solved := vfs.check_lesson_completion(lpath, solved, run_solved)
	_check(bool(c_solved["completed"]) and bool(c_solved["modified"]),
		"vfs CD-07: modified task-compliant solution passes")
	var cosmetic := starter.replace("<-", "←") + "\n// A comment and extra spacing only.\n"
	_check(not bool(vfs.check_lesson_completion(lpath, cosmetic, fake_ok)["modified"]),
		"vfs CD-07: comments, spacing and equivalent assignment symbols are not a solution")
	var wrong_total := solved.replace("bonus <- 20", "bonus <- 120")
	_check(not bool(vfs.check_lesson_completion(lpath, wrong_total, _run_src(wrong_total))["completed"]),
		"vfs CD-07: output 195 does not satisfy the required value 95")
	var imitation := "OUTPUT \"DECLARE Pass Mark: 60\"\nOUTPUT \"Total: 95\""
	_check(not bool(vfs.check_lesson_completion(lpath, imitation, _run_src(imitation))["completed"]),
		"vfs CD-07: a required keyword inside a string does not satisfy the exercise")


# ------------------------------------------------------------------ 5b. PseudoIde Split Learn/Code & UI UX
func _test_pseudo_ide_ux() -> void:
	var pi := PseudoScene.instantiate() as Control
	root.add_child(pi)
	pi.call("use_vfs_memory_only", true)
	await process_frame

	var mock := MockIdeShell.new()
	root.add_child(mock)
	pi.call("bind_shell", mock)

	# No permanent SymbolBar
	_check(pi.find_child("SymbolBar", true, false) == null, "ui: no permanent SymbolBar")

	# All buttons >= 44x44
	var btns: Array = []
	_collect_buttons(pi, btns)
	var small_btns: Array[String] = []
	for b in btns:
		var btn := b as Button
		if btn.custom_minimum_size.x < 44.0 or btn.custom_minimum_size.y < 44.0:
			small_btns.append("%s(%s)" % [btn.name, str(btn.custom_minimum_size)])
	_check(small_btns.is_empty(), "ui: all PseudoIde buttons >= 44x44 (%s)" % ", ".join(small_btns))

	# Fresh startup preserves non-empty playground.psc and runs cleanly
	var ed := pi.find_child("CodeEditor", true, false) as CodeEdit
	var out_view := pi.find_child("OutputView", true, false) as RichTextLabel
	var run_btn := pi.find_child("RunBtn", true, false) as Button
	var stop_btn := pi.find_child("StopBtn", true, false) as Button
	_check(ed != null and ed.text.strip_edges().length() > 0, "ui: startup playground.psc preserved non-empty")
	_check(out_view != null and not out_view.bbcode_enabled, "ui: OutputView.bbcode_enabled == false")

	run_btn.pressed.emit()
	await _await_ide_idle(pi)
	_check(out_view.text.contains("15"), "ui: startup playground.psc outputs valid result")

	# OutputView renders BBCode tags literally (no injection)
	ed.text = "OUTPUT \"[color=red]SAFE[/color]\""
	run_btn.pressed.emit()
	await _await_ide_idle(pi)
	_check(out_view.text == "[color=red]SAFE[/color]", "ui: OutputView renders BBCode literally")

	# Clicking .lesson in ExplorerTree switches to Split Learn/Code & opens companion .psc
	var tree := pi.find_child("ExplorerTree", true, false) as Tree
	var left_aux := pi.find_child("LeftAuxPane", true, false) as Control
	var lesson_pane := pi.find_child("LessonPane", true, false) as Control
	var ed_console := pi.find_child("EditorAndConsole", true, false) as Control
	var l_item := _find_tree_item_by_meta(tree.get_root(), "learn", "01-基础与变量/01_variables.lesson")
	_check(l_item != null, "ui: ExplorerTree contains 01_variables.lesson")
	if l_item != null:
		tree.set_selected(l_item, 0)
		tree.item_selected.emit()
		await process_frame
	_check(left_aux.visible and lesson_pane.visible and ed_console.visible,
		"ui: selecting .lesson enables Split Learn/Code without hiding editor")
	_check(String(pi.get("_active_tab_key")) == "learn:01-基础与变量/01_practice.psc",
		"ui: selecting .lesson opens companion 01_practice.psc")

	# CD-07 anti-bypass via PseudoIde: running unmodified template does NOT complete
	run_btn.pressed.emit()
	await _await_ide_idle(pi)
	var comp_before: Dictionary = pi.call("get_lesson_completion", "01-基础与变量/01_variables.lesson")
	_check(not bool(comp_before.get("completed", true)), "ui CD-07: unmodified template -> completed == false")

	# Modified task-compliant solution -> completed == true
	ed.text = ed.text + "\nDECLARE bonus : INTEGER\nbonus <- 20\ntotalScore <- baseScore + bonus\nOUTPUT \"Total: \", totalScore\n"
	run_btn.pressed.emit()
	await _await_ide_idle(pi)
	var comp_after: Dictionary = pi.call("get_lesson_completion", "01-基础与变量/01_variables.lesson")
	_check(bool(comp_after.get("completed", false)), "ui CD-07: modified compliant solution -> completed == true")

	# Clicking workspace file in ExplorerTree switches to Single-Pane mode
	var ws_item := _find_tree_item_by_meta(tree.get_root(), "workspace", "playground.psc")
	_check(ws_item != null, "ui: ExplorerTree contains playground.psc")
	if ws_item != null:
		tree.set_selected(ws_item, 0)
		tree.item_selected.emit()
		await process_frame
	_check(not left_aux.visible, "ui: selecting workspace file opens Single-Pane mode")

	# Stepped execution + StopBtn cancels
	ed.text = "DECLARE k : INTEGER\nWHILE TRUE DO\n    k <- 1\nENDWHILE\n"
	run_btn.pressed.emit()
	_check(bool(pi.get("_running")) and not stop_btn.disabled, "ui: infinite loop starts running & enables StopBtn")
	await process_frame
	stop_btn.pressed.emit()
	_check(not bool(pi.get("_running")) and stop_btn.disabled, "ui: StopBtn stops execution")
	var interp_obj: Variant = pi.get("_interpreter")
	_check(interp_obj != null and String(interp_obj.call("get_state").get("status", "")) == "cancelled",
		"ui: StopBtn cancels interpreter with status == cancelled")

	# Problems click jumps caret to exact line/col & Explain triggers cd.* narrator
	ed.text = "DECLARE x : INTEGER\nx <- 1 + )\n"
	run_btn.pressed.emit()
	await _await_ide_idle(pi)
	var probs: Array = pi.get("_last_problems")
	_check(probs.size() >= 1, "ui: error populates _last_problems")
	var exp_line := maxi(1, int((probs[0] as Dictionary).get("line", 1)))
	var exp_col := maxi(1, int((probs[0] as Dictionary).get("column", 1)))
	var prob_item := pi.find_child("ProblemItem_0", true, false) as Button
	_check(prob_item != null, "ui: ProblemsPane creates ProblemItem_0")
	if prob_item != null:
		ed.set_caret_line(0)
		ed.set_caret_column(0)
		prob_item.pressed.emit()
		_check(ed.get_caret_line() == exp_line - 1 and ed.get_caret_column() == exp_col - 1,
			"ui: ProblemItem_0 click jumps caret to exact line/col")
	var prob_explain := pi.find_child("ProblemExplain_0", true, false) as Button
	_check(prob_explain != null, "ui: ProblemExplain_0 button present")
	if prob_explain != null:
		prob_explain.pressed.emit()
	_check(not mock.narrator_targets.is_empty() and mock.narrator_targets[mock.narrator_targets.size() - 1].begins_with("cd.error."),
		"ui: ProblemExplain_0 triggers cd.error.* narrator")

	# Bilingual zh/en toggle
	var lang_btn := pi.find_child("LangBtn", true, false) as Button
	var status_lang := pi.find_child("StatusLangBadge", true, false) as Label
	_check(status_lang.text == "中文", "ui: starts in zh locale")
	lang_btn.pressed.emit()
	_check(status_lang.text == "EN" and run_btn.text.contains("Run"), "ui: LangBtn toggles to EN")
	lang_btn.pressed.emit()
	_check(status_lang.text == "中文" and run_btn.text.contains("运行"), "ui: LangBtn toggles back to zh")

	# Day/Night theme switch
	var tm := root.get_node_or_null("ThemeManager")
	if tm != null:
		tm.call("set_theme_id", "night")
		_check(String(tm.call("get_theme_id")) == "night", "ui: Day -> Night theme switch")
		tm.call("set_theme_id", "day")
		_check(String(tm.call("get_theme_id")) == "day", "ui: Night -> Day theme switch")

	pi.call("bind_shell", null)
	mock.queue_free()
	pi.queue_free()
	await process_frame


func _test_ide_run_session() -> void:
	var pi := PseudoScene.instantiate() as Control
	root.add_child(pi)
	pi.call("use_vfs_memory_only", true)
	var ed := pi.find_child("CodeEditor", true, false) as CodeEdit
	var step := pi.find_child("StepBtn", true, false) as Button
	var run := pi.find_child("RunBtn", true, false) as Button
	var clear := pi.find_child("ClearBtn", true, false) as Button
	var input := pi.find_child("InputLineEdit", true, false) as LineEdit
	var prompt := pi.find_child("InputPromptBar", true, false) as Control
	var interp: PseudoInterpreter = pi.get("_interpreter")
	_check(step != null, "ui debug: single-step action is present")
	if step == null:
		pi.queue_free()
		await process_frame
		return

	ed.text = "OUTPUT 2\nOUTPUT 3"
	step.pressed.emit()
	_check(interp.get_state()["status"] == "paused" and interp.get_state()["output"] == ["2"],
		"ui debug: Step starts a run and pauses after its first statement")
	run.pressed.emit()
	await _await_ide_idle(pi)
	_check(interp.get_state()["status"] == "success" and interp.get_state()["output"] == ["2", "3"],
		"ui debug: the primary action continues the paused run")

	var lesson_path := "02-选择结构/02_selection.lesson"
	pi.call("open_lesson", lesson_path)
	ed.text = """DECLARE temp : INTEGER
INPUT temp
OUTPUT "Current Temp: ", temp
IF temp >= 80 THEN
    OUTPUT "Alert: Overheat"
ELSE
    OUTPUT "Status: Normal"
ENDIF"""
	run.pressed.emit()
	await _await_ide_idle(pi)
	_check(interp.get_state()["status"] == "waiting_input", "ui session: lesson waits for its input")
	pi.call("open_file", "workspace", "playground.psc")
	pi.call("clear_output")
	pi.call("run_code")
	_check(clear.disabled and prompt.is_visible_in_tree() and interp.get_state()["status"] == "waiting_input",
		"ui session: switching tabs, Clear, and Run cannot strand or restart a waiting session")
	input.text_submitted.emit("82")
	await _await_ide_idle(pi)
	var completion: Dictionary = pi.call("get_lesson_completion", lesson_path)
	_check(bool(completion.get("completed", false)) and pi.get("_active_tab_key") == "workspace:playground.psc",
		"ui session: completion belongs to the original exercise without switching the editor")

	ed.text = "DECLARE divisor : INTEGER\nINPUT divisor\nOUTPUT 42 / divisor"
	run.pressed.emit()
	await _await_ide_idle(pi)
	pi.call("open_file", "workspace", "examples/hello.psc")
	input.text_submitted.emit("0")
	await _await_ide_idle(pi)
	pi.call("jump_to_error")
	_check(pi.get("_active_tab_key") == "workspace:playground.psc" and ed.get_caret_line() == 2,
		"ui session: a runtime error locates the file and line that actually ran")
	ed.text = "OUTPUT 42"
	pi.call("open_file", "workspace", "examples/hello.psc")
	pi.call("jump_to_error")
	_check(pi.get("_active_tab_key") == "workspace:examples/hello.psc",
		"ui session: stale diagnostics do not navigate to a changed source")

	pi.queue_free()
	await process_frame


func _test_ide_file_transactions() -> void:
	var pi := PseudoScene.instantiate() as Control
	root.add_child(pi)
	pi.call("use_vfs_memory_only", true)
	var vfs: PseudoVfs = pi.call("get_vfs")
	vfs.create_file("workspace", "", "transaction.txt", "original")
	var ed := pi.find_child("CodeEditor", true, false) as CodeEdit
	var input := pi.find_child("InputLineEdit", true, false) as LineEdit
	ed.text = """OPENFILE "created.txt" FOR WRITE
WRITEFILE "created.txt", "new"
CLOSEFILE "created.txt"
OPENFILE "transaction.txt" FOR WRITE
WRITEFILE "transaction.txt", "program"
CLOSEFILE "transaction.txt"
DECLARE confirmation : STRING
INPUT confirmation"""
	pi.call("run_code")
	await _await_ide_idle(pi)
	var interp: PseudoInterpreter = pi.get("_interpreter")
	_check(interp.get_state()["status"] == "waiting_input"
		and interp.get_state()["file_writes"] == {"created.txt": "new", "transaction.txt": "program"},
		"virtual files: interpreter reports exactly the files it wrote")
	pi.call("stop_code")
	_check(vfs.export_data_files().get("transaction.txt") == "original" and not vfs.export_data_files().has("created.txt"),
		"virtual files: stopping does not publish pending writes")

	pi.call("run_code")
	await _await_ide_idle(pi)
	input.text_submitted.emit("ok")
	await _await_ide_idle(pi)
	var data := vfs.export_data_files()
	_check(data.get("transaction.txt") == "program" and data.get("created.txt") == "new",
		"virtual files: normal completion publishes the whole successful write set")

	ed.text = ed.text.replace("\"new\"", "\"revised\"").replace("\"program\"", "\"replacement\"")
	pi.call("run_code")
	await _await_ide_idle(pi)
	pi.call("open_file", "workspace", "transaction.txt")
	ed.text = "student edit"
	input.text_submitted.emit("ok")
	await _await_ide_idle(pi)
	data = vfs.export_data_files()
	_check(data.get("created.txt") == "new" and data.get("transaction.txt") == "program" and ed.text == "student edit",
		"virtual files: a conflicting open draft is preserved and no part of the write set is published")

	pi.queue_free()
	await process_frame
	_check(vfs.read_file("workspace", "transaction.txt").get("content") == "student edit",
		"ui workspace: leaving the editor flushes the retained draft")


# ------------------------------------------------------------------ 5c. WorkspaceShell + SafeArea + NarratorLayer cd.*
func _test_workspace_shell_integration() -> void:
	var router := root.get_node_or_null("AppRouter")
	if router == null:
		return
	router.call("open_module", "pseudocode")
	var shell_scene := load("res://scenes/app/workspace_shell.tscn") as PackedScene
	_check(shell_scene != null, "shell: workspace_shell.tscn loads")
	if shell_scene == null:
		return
	var shell := shell_scene.instantiate() as Control
	root.add_child(shell)
	await process_frame

	var safe_area := shell.get_node_or_null("SafeAreaRoot")
	_check(safe_area != null and bool(safe_area.get("avoid_virtual_keyboard")),
		"shell: pseudocode sets SafeAreaRoot.avoid_virtual_keyboard == true")

	shell.call("open_narrator_for_target", "cd.syntax.if")
	var narrator := shell.get_node_or_null("SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/NarratorLayer")
	_check(narrator != null and String(narrator.get("_current_target")) == "cd.syntax.if",
		"shell: open_narrator_for_target resolves cd.syntax.if")
	var bubble := narrator.get_node_or_null("NarratorBubble") as Control if narrator != null else null
	_check(bubble != null and bubble.visible, "shell: NarratorBubble visible on cd.* target")

	shell.queue_free()
	await process_frame


# ------------------------------------------------------------------ 6. Static Safety Scan
func _test_static_safety_scan() -> void:
	var dir_path := "res://scripts/pseudocode"
	var da := DirAccess.open(dir_path)
	_check(da != null, "safety: can open res://scripts/pseudocode")
	if da == null:
		return

	var expr_rx := RegEx.new()
	expr_rx.compile("\\bExpression\\b")
	var key_rx := RegEx.new()
	key_rx.compile("\\bsk" + "-[A-Za-z0-9_-]{20,}\\b")
	var hex_rx := RegEx.new()
	hex_rx.compile("(?i)#(000000|ffffff)")

	var scanned := 0
	da.list_dir_begin()
	var fname := da.get_next()
	while fname != "":
		if not da.current_is_dir() and fname.ends_with(".gd"):
			scanned += 1
			var f := FileAccess.open("%s/%s" % [dir_path, fname], FileAccess.READ)
			var src := f.get_as_text() if f != null else ""
			if f != null:
				f.close()
			var code_lines: Array[String] = []
			for raw_line in src.split("\n"):
				var trimmed := raw_line.strip_edges()
				if trimmed.begins_with("#"):
					continue
				var hash_idx := raw_line.find("#")
				code_lines.append(raw_line.substr(0, hash_idx) if hash_idx >= 0 else raw_line)
			var code_only := "\n".join(code_lines)
			_check(expr_rx.search(code_only) == null and not src.contains("Expression.new"), "safety(%s): zero Expression" % fname)
			_check(not src.contains("OS.execute"), "safety(%s): zero OS.execute" % fname)
			_check(not src.contains("skip_lesson") and not src.contains("auto_complete") and not src.contains("force_pass"),
				"safety(%s): zero bypass helpers" % fname)
			_check(not src.contains("get_tree().quit()"), "safety(%s): zero get_tree().quit()" % fname)
			_check(key_rx.search(src) == null, "safety(%s): zero sk- API keys" % fname)
			_check(hex_rx.search(src) == null, "safety(%s): zero hardcoded #000000/#FFFFFF" % fname)
		fname = da.get_next()
	da.list_dir_end()
	_check(scanned >= 7, "safety: scanned all %d .gd scripts in scripts/pseudocode/" % scanned)
