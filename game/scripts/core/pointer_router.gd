class_name PointerRouter
extends RefCounted
## 统一鼠标/触摸输入，避免 emulate_mouse_from_touch 造成的双触发。

signal pointer_down(position: Vector2, index: int)
signal pointer_up(position: Vector2, index: int)
signal pointer_move(position: Vector2, relative: Vector2, index: int)

const MOUSE_RESUME_DELAY := 0.1

var _using_touch: bool = false
var _touches: Dictionary = {}
var _mouse_block_until: float = 0.0


## now: 单调时间（秒），便于无头测试注入。
func handle_event(event: InputEvent, now: float = -1.0) -> bool:
	if now < 0.0:
		now = Time.get_ticks_msec() / 1000.0
	if event is InputEventScreenTouch:
		_using_touch = true
		if event.pressed:
			_touches[event.index] = event.position
			pointer_down.emit(event.position, event.index)
		else:
			_touches.erase(event.index)
			pointer_up.emit(event.position, event.index)
			if _touches.is_empty():
				_mouse_block_until = now + MOUSE_RESUME_DELAY
		return true
	if event is InputEventScreenDrag:
		_using_touch = true
		_touches[event.index] = event.position
		pointer_move.emit(event.position, event.relative, event.index)
		return true
	if event is InputEventMouseButton or event is InputEventMouseMotion:
		if _is_mouse_blocked(now):
			return false
		if event is InputEventMouseButton:
			if event.button_index != MOUSE_BUTTON_LEFT:
				return false
			if event.pressed:
				pointer_down.emit(event.position, 0)
			else:
				pointer_up.emit(event.position, 0)
		else:
			pointer_move.emit(event.position, event.relative, 0)
		return true
	return false


func _is_mouse_blocked(now: float) -> bool:
	if not _using_touch:
		return false
	if _touches.is_empty() and now >= _mouse_block_until:
		_using_touch = false
		return false
	return true


func is_using_touch() -> bool:
	return _using_touch