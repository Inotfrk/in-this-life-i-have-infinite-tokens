extends SceneTree

var _fails: int = 0


func _check(cond: bool, msg: String) -> void:
	if not cond:
		_fails += 1
		printerr("FAIL " + msg)


func _initialize() -> void:
	_test_store()
	_test_router()
	_test_contract()
	_test_pointer()
	_test_safe_area()
	if _fails == 0:
		print("PASS test_core (all assertions passed)")
		quit(0)
	else:
		printerr("test_core failures: %d" % _fails)
		quit(1)


func _test_store() -> void:
	var s: Node = load("res://scripts/core/app_store.gd").new()
	s.use_memory_backend(true)
	_check(s.get_setting("theme") == "day", "default theme")
	_check(s.get_setting("nope", 7) == 7, "setting fallback")
	_check(s.set_setting("theme", "night") and s.get_setting("theme") == "night", "set_setting")
	_check(not s.is_completed("hardware", "HW-B1"), "not completed initially")
	_check(s.record_completion("hardware", "HW-B1", {"k": 1}) and s.is_completed("hardware", "HW-B1"), "record_completion")
	_check(s.reset_module_progress("hardware") and not s.is_completed("hardware", "HW-B1"), "reset module")
	_check(not s.reset_module_progress("bogus"), "reset unknown module false")
	_check(s.set_section("custom", {"a": 1}) and s.get_section("custom").get("a") == 1, "section roundtrip")
	_check(s.get_section("missing", {"z": 2}).get("z") == 2, "section fallback")
	s.record_completion("software", "SW-01", {})
	s.reset_all()
	_check(not s.is_completed("software", "SW-01") and s.get_setting("theme") == "day", "reset_all")
	var m: Dictionary = s._migrate({"settings": {"theme": "night"}})
	_check(m["schema_version"] == 1 and m["settings"]["theme"] == "night" and m["settings"].has("locale"), "migrate missing version")
	s.free()


func _test_router() -> void:
	var r: Node = load("res://scripts/core/app_router.gd").new()
	_check(not r.back(), "back at home false")
	_check(not r.open_module("bogus"), "invalid module")
	_check(r.open_module("hardware") and r.current_module() == "hardware", "open_module")
	r.push_subpage("learn", "学")
	_check(r.current_subpage() == "learn", "push_subpage")
	var bc: Array[Dictionary] = r.get_breadcrumbs()
	_check(bc.size() == 2 and bc[0]["label"] == "硬" and bc[1]["label"] == "学" and bc[1]["depth"] == 1, "breadcrumbs")
	r.push_subpage("step", "步")
	r.pop_to_depth(1)
	_check(r.current_subpage() == "learn" and r.get_breadcrumbs().size() == 2, "pop_to_depth")
	_check(r.back() and r.current_subpage() == "", "back to module root")
	_check(r.back() and r.current_module() == "", "back to home")
	r.open_module("software", "x")
	r.go_home()
	_check(r.current_module() == "" and r.get_breadcrumbs().is_empty(), "go_home")
	r.free()


func _test_contract() -> void:
	var pred := func(st: Dictionary) -> bool: return st.get("done", false)
	var c := ModuleContract.new("hardware", "HW-B1", {"done": false}, pred)
	for a in [&"hint", &"next", &"ai_ask", &"quiz_answer", &"view_animation", &"open_help"]:
		var res: Dictionary = c.record_simulated_action(a, {"done": false}, {"done": true})
		_check(res["code"] == "NON_SIM_ACTION" and not res["accepted"], "non-sim " + str(a))
	_check(not c.try_complete({"done": true}), "try_complete false w/o action")
	var res2: Dictionary = c.record_simulated_action(&"install", {"done": true}, {"done": true})
	_check(res2["code"] == "NO_STATE_CHANGE", "no state change rejected")
	_check(not c.try_complete({"done": true}) and not c.is_completed(), "still incomplete")
	var res3: Dictionary = c.record_simulated_action(&"install", {"done": false}, {"done": false, "x": 1})
	_check(res3["accepted"] and not res3["completed"], "valid action but predicate false")
	var res4: Dictionary = c.record_simulated_action(&"install", {"done": false}, {"done": true})
	_check(res4["completed"] and c.is_completed() and c.try_complete({"done": true}), "completes")
	var snap: Dictionary = c.reset()
	_check(snap == {"done": false} and not c.is_completed() and not c.try_complete({"done": true}), "reset")
	for m in c.get_method_list():
		var n: String = m["name"]
		_check(n != "skip" and n != "force_complete" and n != "auto_pass", "no bypass method " + n)


func _test_pointer() -> void:
	var p := PointerRouter.new()
	var downs: Array = []
	p.pointer_down.connect(func(pos: Vector2, i: int) -> void: downs.append(pos))
	var t := InputEventScreenTouch.new()
	t.pressed = true
	t.position = Vector2(5, 5)
	_check(p.handle_event(t, 1.0), "touch handled")
	var mb := InputEventMouseButton.new()
	mb.button_index = MOUSE_BUTTON_LEFT
	mb.pressed = true
	_check(not p.handle_event(mb, 1.01), "mouse ignored while touching")
	t = InputEventScreenTouch.new()
	t.pressed = false
	t.position = Vector2(5, 5)
	p.handle_event(t, 1.05)
	_check(not p.handle_event(mb, 1.1), "mouse ignored within 0.1s after release")
	_check(p.handle_event(mb, 1.3) and downs.size() == 2, "mouse resumes after delay")
	var p2 := PointerRouter.new()
	_check(p2.handle_event(mb, 0.0), "mouse works without touch")


func _test_safe_area() -> void:
	var m: Dictionary = SafeAreaUtil.compute_margins(Rect2i(44, 0, 1192, 734), Vector2i(1280, 768), Vector2(1280, 768))
	_check(m["left"] >= 38 and m["top"] == 12 and m["bottom"] == 34 and m["right"] == 44, "notch margins")
	_check(m["left"] == 44, "left 44")
	var d: Dictionary = SafeAreaUtil.compute_margins(Rect2i(), Vector2i(0, 0), Vector2(1024, 768))
	_check(d["left"] == 16 and d["top"] == 12, "degenerate fallback")
	_check(SafeAreaUtil.compute_keyboard_inset(300, 768, 768.0) == 300, "kb inset")
	_check(SafeAreaUtil.compute_keyboard_inset(300, 1536, 768.0) == 150, "kb inset scaled")
	_check(SafeAreaUtil.compute_keyboard_inset(0, 768, 768.0) == 0, "kb zero")