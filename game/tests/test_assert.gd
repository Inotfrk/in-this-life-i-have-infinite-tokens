class_name TestAssert
extends SceneTree

static var failures: int = 0


func _initialize() -> void:
	print("PASS test_assert")
	quit(0)


static func eq(actual: Variant, expected: Variant, msg: String = "") -> void:
	if typeof(actual) != typeof(expected) or actual != expected:
		fail("%s expected=%s actual=%s" % [msg, str(expected), str(actual)])


static func is_true(cond: bool, msg: String = "") -> void:
	if not cond:
		fail("expected true: " + msg)


static func is_false(cond: bool, msg: String = "") -> void:
	if cond:
		fail("expected false: " + msg)


static func fail(msg: String) -> void:
	failures += 1
	printerr("FAIL " + msg)