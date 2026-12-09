class_name ModuleContract
extends RefCounted
## 零旁路完成门控：只有真实模拟状态变化 + 谓词通过才能完成。

const NON_COMPLETING_ACTIONS := [&"next", &"hint", &"ai_ask", &"view_animation", &"quiz_answer", &"open_help"]

signal step_progressed(lesson_id: String, ratio: float)
signal lesson_completed(lesson_id: String, evidence: Dictionary)
signal action_rejected(lesson_id: String, reason_code: String)

var module_id: String
var lesson_id: String
var _initial_snapshot: Dictionary
var _predicate: Callable
var _valid_action_count: int = 0
var _completed: bool = false


func _init(p_module_id: String, p_lesson_id: String, initial_snapshot: Dictionary, completion_predicate: Callable) -> void:
	module_id = p_module_id
	lesson_id = p_lesson_id
	_initial_snapshot = initial_snapshot.duplicate(true)
	_predicate = completion_predicate


func record_simulated_action(action_type: StringName, before_state: Dictionary, after_state: Dictionary) -> Dictionary:
	if action_type in NON_COMPLETING_ACTIONS:
		action_rejected.emit(lesson_id, "NON_SIM_ACTION")
		return {"accepted": false, "completed": false, "code": "NON_SIM_ACTION"}
	if JSON.stringify(before_state) == JSON.stringify(after_state):
		action_rejected.emit(lesson_id, "NO_STATE_CHANGE")
		return {"accepted": false, "completed": false, "code": "NO_STATE_CHANGE"}
	_valid_action_count += 1
	var passed: bool = _predicate.is_valid() and bool(_predicate.call(after_state))
	step_progressed.emit(lesson_id, 1.0 if passed else 0.5)
	if _valid_action_count >= 1 and passed and not _completed:
		_completed = true
		var evidence := {"module_id": module_id, "lesson_id": lesson_id, "valid_actions": _valid_action_count, "final_state": after_state.duplicate(true)}
		lesson_completed.emit(lesson_id, evidence)
	return {"accepted": true, "completed": _completed, "code": "OK"}


func try_complete(current_state: Dictionary) -> bool:
	if _valid_action_count < 1:
		return false
	return _completed or (_predicate.is_valid() and bool(_predicate.call(current_state)))


func is_completed() -> bool:
	return _completed


func reset() -> Dictionary:
	_valid_action_count = 0
	_completed = false
	return _initial_snapshot.duplicate(true)