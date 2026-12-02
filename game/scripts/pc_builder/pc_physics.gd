class_name PcPhysics
extends RefCounted
## 极简刚体（对应 .migrate-src/pc/physics.js）：够用来表现「零件没对准掉进机箱里」——
## 重力、落地反弹、摩擦、翻滚、静止。机箱内壁当成六个平面，物体用旋转后的 AABB 近似。

const GRAVITY := -980.0      # cm/s²（真实重力）
const RESTITUTION := 0.32    # 落地反弹系数
const FRICTION := 0.72       # 落地后的切向速度保留比例
const SLEEP_SPEED := 6.0     # cm/s，低于这个速度且贴着地面就判定静止
const MAX_SPEED := 900.0

## 任意角度下的世界 AABB 半长（只绕 X 轴转）。
## 以前这里把角度取整到 90° 的倍数，斜着躺的部件会「陷进」地板——现在按真实投影算。
static func oriented_half_extents(half: Vector3, degrees: float) -> Vector3:
	var rad := deg_to_rad(degrees)
	var c := absf(cos(rad))
	var s := absf(sin(rad))
	return Vector3(half.x, half.y * c + half.z * s, half.y * s + half.z * c)

## spec: {half, position, rotation, mass, velocity, spin}
static func create_body(spec: Dictionary) -> Dictionary:
	return {
		"half": spec.get("half", Vector3.ONE),
		"position": spec.get("position", Vector3.ZERO),
		"velocity": spec.get("velocity", Vector3.ZERO),
		"rotation": float(spec.get("rotation", 0.0)),
		"spin": spec.get("spin", Vector3.ZERO),
		"mass": float(spec.get("mass", 1.0)),
		"resting": false,
		"age": 0.0,
	}

static func half_of(body: Dictionary) -> Vector3:
	return oriented_half_extents(body["half"], float(body["rotation"]))

## 推进一步（原地修改并返回 body）。
## bounds: {"min": Vector3, "max": Vector3} 机箱内腔
static func step_body(body: Dictionary, dt: float, bounds: Dictionary) -> Dictionary:
	if bool(body["resting"]):
		return body
	var step := minf(dt, 1.0 / 60.0)
	body["age"] = float(body["age"]) + step
	var velocity: Vector3 = body["velocity"]
	var position: Vector3 = body["position"]
	velocity.y += GRAVITY * step
	velocity = Vector3(
		clampf(velocity.x, -MAX_SPEED, MAX_SPEED),
		clampf(velocity.y, -MAX_SPEED, MAX_SPEED),
		clampf(velocity.z, -MAX_SPEED, MAX_SPEED))
	position += velocity * step
	body["rotation"] = float(body["rotation"]) + float((body["spin"] as Vector3).x) * step
	var spin: Vector3 = body["spin"] * 0.985
	body["spin"] = spin

	var half := half_of(body)
	var bmin: Vector3 = bounds["min"]
	var bmax: Vector3 = bounds["max"]
	# 六面墙：只处理穿透后的推开与反弹
	for axis in 3:
		var lo: float = [bmin.x, bmin.y, bmin.z][axis] + [half.x, half.y, half.z][axis]
		var hi: float = [bmax.x, bmax.y, bmax.z][axis] - [half.x, half.y, half.z][axis]
		var value: float = [position.x, position.y, position.z][axis]
		if value < lo:
			value = lo
			var v: float = [velocity.x, velocity.y, velocity.z][axis]
			if v < 0.0:
				v = -v * RESTITUTION
			velocity = _set_axis(velocity, axis, v)
			velocity = _scale_axis(velocity, (axis + 1) % 3, FRICTION)
			body["spin"] = (body["spin"] as Vector3) * 0.6
		elif value > hi:
			value = hi
			var v2: float = [velocity.x, velocity.y, velocity.z][axis]
			if v2 > 0.0:
				v2 = -v2 * RESTITUTION
			velocity = _set_axis(velocity, axis, v2)
			velocity = _scale_axis(velocity, (axis + 1) % 3, FRICTION)
			body["spin"] = (body["spin"] as Vector3) * 0.6
		position = _set_axis(position, axis, value)

	# 贴地静止判定
	var floor_y := bmin.y + half.y
	var on_floor := absf(position.y - floor_y) < 0.02
	# 贴着地面就吃摩擦力（以前只在撞墙时衰减，部件会在底板上一直滑）
	if on_floor:
		velocity.x *= 0.86
		velocity.z *= 0.86
		body["spin"] = (body["spin"] as Vector3) * 0.86
	body["velocity"] = velocity
	body["position"] = position

	var speed := velocity.length()
	if on_floor and speed < SLEEP_SPEED:
		body["velocity"] = Vector3.ZERO
		# 角速度慢慢停，姿态保留
		body["spin"] = (body["spin"] as Vector3) * 0.7
		if (body["spin"] as Vector3).length() < 6.0:
			body["spin"] = Vector3.ZERO
			body["position"] = Vector3(position.x, floor_y, position.z)
			body["resting"] = true
	return body

static func _set_axis(v: Vector3, axis: int, value: float) -> Vector3:
	match axis:
		0: return Vector3(value, v.y, v.z)
		1: return Vector3(v.x, value, v.z)
		_: return Vector3(v.x, v.y, value)

static func _scale_axis(v: Vector3, axis: int, factor: float) -> Vector3:
	match axis:
		0: return Vector3(v.x * factor, v.y, v.z)
		1: return Vector3(v.x, v.y * factor, v.z)
		_: return Vector3(v.x, v.y, v.z * factor)

## 一次性把一堆刚体算到静止（测试和无动画环境用）
static func settle_all(bodies: Array, bounds: Dictionary, max_seconds: float = 6.0) -> Array:
	var dt := 1.0 / 60.0
	var t := 0.0
	while t < max_seconds:
		var all_resting := true
		for body in bodies:
			if not bool((body as Dictionary)["resting"]):
				all_resting = false
				break
		if all_resting:
			break
		for body in bodies:
			step_body(body, dt, bounds)
		t += dt
	return bodies
