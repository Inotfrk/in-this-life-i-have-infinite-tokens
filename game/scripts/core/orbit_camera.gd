class_name OrbitRig
extends Node3D
## 轻量轨道相机（对应网页版的 OrbitControls）。
## 结构：本节点 = 旋转轴心，子节点 Camera3D 挂在 +Z distance 处，永远看向轴心。
## 左键拖动旋转、滚轮缩放、中键（或 Shift+左键）平移；应用里拖部件时把 enabled 关掉。

signal zoomed(value: float)

@export var yaw_deg := -24.0
@export var pitch_deg := -16.0
@export var distance := 110.0
@export var min_distance := 18.0
@export var max_distance := 400.0
@export var min_pitch := -85.0
@export var max_pitch := 80.0
@export var rotate_speed := 0.32
@export var zoom_step := 1.12
@export var smoothing := 12.0
@export var enabled := true

var camera: Camera3D
var target := Vector3.ZERO

var _yaw := 0.0
var _pitch := 0.0
var _dist := 0.0
var _tgt := Vector3.ZERO
var _goal_yaw := 0.0
var _goal_pitch := 0.0
var _goal_dist := 0.0
var _goal_tgt := Vector3.ZERO
var _dragging := false
var _panning := false

func _ready() -> void:
	if camera == null:
		camera = Camera3D.new()
		camera.fov = 42.0
		camera.near = 0.5
		camera.far = 1200.0
		camera.position = Vector3(0, 0, distance)
		add_child(camera)
	_yaw = yaw_deg
	_pitch = pitch_deg
	_dist = distance
	_tgt = target
	_goal_yaw = _yaw
	_goal_pitch = _pitch
	_goal_dist = _dist
	_goal_tgt = _tgt
	_apply()

func _process(delta: float) -> void:
	var t := clampf(delta * smoothing, 0.0, 1.0)
	_yaw = lerpf(_yaw, _goal_yaw, t)
	_pitch = lerpf(_pitch, _goal_pitch, t)
	_dist = lerpf(_dist, _goal_dist, t)
	_tgt = _tgt.lerp(_goal_tgt, t)
	_apply()

func _apply() -> void:
	position = _tgt
	rotation = Vector3(deg_to_rad(_pitch), deg_to_rad(_yaw), 0.0)
	if camera:
		camera.position = Vector3(0, 0, _dist)

func _unhandled_input(event: InputEvent) -> void:
	if not enabled:
		return
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		match mb.button_index:
			MOUSE_BUTTON_LEFT:
				_dragging = mb.pressed and not mb.shift_pressed
				_panning = mb.pressed and mb.shift_pressed
			MOUSE_BUTTON_MIDDLE:
				_panning = mb.pressed
			MOUSE_BUTTON_WHEEL_UP:
				if mb.pressed:
					zoom_by(1.0 / zoom_step)
			MOUSE_BUTTON_WHEEL_DOWN:
				if mb.pressed:
					zoom_by(zoom_step)
	elif event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		if _dragging:
			rotate_by(mm.relative)
		elif _panning:
			pan_by(mm.relative)
	elif event is InputEventKey and event.is_pressed() and not event.is_echo():
		if event.keycode == KEY_R:
			reset_view()

# ---------------------------------------------------------------- 外部接口
func rotate_by(relative: Vector2) -> void:
	_goal_yaw -= relative.x * rotate_speed
	_goal_pitch = clampf(_goal_pitch - relative.y * rotate_speed, min_pitch, max_pitch)

func zoom_by(factor: float) -> void:
	_goal_dist = clampf(_goal_dist * factor, min_distance, max_distance)
	zoomed.emit(_goal_dist)

func pan_by(relative: Vector2, scale: float = 0.0016) -> void:
	var basis_now := Basis(Vector3.UP, deg_to_rad(_goal_yaw)) * Basis(Vector3.RIGHT, deg_to_rad(_goal_pitch))
	_goal_tgt -= (basis_now.x * relative.x + basis_now.y * -relative.y) * _goal_dist * scale

func focus_on(point: Vector3, dist: float = -1.0) -> void:
	_goal_tgt = point
	if dist > 0.0:
		_goal_dist = clampf(dist, min_distance, max_distance)

## 立刻应用当前目标（不做平滑），切换应用/开始演示时用
func snap() -> void:
	_yaw = _goal_yaw
	_pitch = _goal_pitch
	_dist = _goal_dist
	_tgt = _goal_tgt
	_apply()

## 镜头飞向某个机位
func fly_to(new_yaw: float, new_pitch: float, new_dist: float, secs: float = 1.2,
		point: Vector3 = Vector3.INF) -> void:
	_goal_yaw = new_yaw
	_goal_pitch = clampf(new_pitch, min_pitch, max_pitch)
	_goal_dist = clampf(new_dist, min_distance, max_distance)
	if point != Vector3.INF:
		_goal_tgt = point
	if secs <= 0.0:
		snap()

func reset_view() -> void:
	_goal_yaw = yaw_deg
	_goal_pitch = pitch_deg
	_goal_dist = distance
	_goal_tgt = target

func current_yaw() -> float:
	return _yaw

func current_pitch() -> float:
	return _pitch

func current_distance() -> float:
	return _dist
