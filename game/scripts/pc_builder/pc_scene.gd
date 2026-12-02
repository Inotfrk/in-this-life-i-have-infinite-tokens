class_name PcScene
extends RefCounted
## 房间 / 灯光 / 地面（对应 .migrate-src/pc/scene.js）。
## 尺寸单位统一是厘米，跟 pc_layout.gd 里的真实尺寸一致（机箱 28.5 × 46.5 × 45.9）。
## 插槽位置不在这里写死——那是 pc_layout.gd 的 MOUNTS，主控按它生成幽灵框。

const BG := Color("#0a0b0d")

## 默认机位：正视玻璃侧板，稍微偏前一点，能同时看到主板和显卡
## （由 three.js 的 position(-62,42,68) / target(-1,21,0) 换算成 yaw/pitch/distance）
const HOME_YAW := -42.0
const HOME_PITCH := -13.0
const HOME_DIST := 132.0
const HOME_TARGET := Vector3(-1, 21, 0)

## 电影镜头：整机 → 散热器 → 显卡 → 机背 → 斜侧，循环播放
const CINEMA_SHOTS := [
	{"yaw": -42.0, "pitch": -13.7, "dist": 96.9, "target": Vector3(-1, 21, 0)},
	{"yaw": -28.4, "pitch": -6.3, "dist": 54.9, "target": Vector3(-4, 30, -8)},
	{"yaw": -32.9, "pitch": 0.0, "dist": 40.5, "target": Vector3(-2, 17, -4)},
	{"yaw": 145.5, "pitch": -8.8, "dist": 39.4, "target": Vector3(0, 24, -4)},
	{"yaw": -96.3, "pitch": -6.3, "dist": 54.6, "target": Vector3(-4, 20, -8)},
]

## 搭好房间并返回轨道相机（rig 的父节点是 parent）
static func build(parent: Node3D) -> OrbitRig:
	_add_environment(parent)
	_add_lights(parent)
	_add_floor(parent)
	var rig := OrbitRig.new()
	rig.name = "OrbitRig"
	rig.yaw_deg = HOME_YAW
	rig.pitch_deg = HOME_PITCH
	rig.distance = HOME_DIST
	rig.target = HOME_TARGET
	rig.min_distance = 26.0
	rig.max_distance = 220.0
	rig.min_pitch = -85.0
	rig.max_pitch = 4.0
	parent.add_child(rig)
	return rig

static func _add_environment(parent: Node3D) -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = BG
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#fff1dd")
	env.ambient_light_energy = 0.3
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.05
	# 高光只留一点点辉光，避免金属面糊成一片白
	env.glow_enabled = true
	env.glow_intensity = 0.12
	env.glow_bloom = 0.0
	env.glow_hdr_threshold = 1.9
	var we := WorldEnvironment.new()
	we.name = "WorldEnvironment"
	we.environment = env
	parent.add_child(we)

static func _add_lights(parent: Node3D) -> void:
	var key := DirectionalLight3D.new()
	key.name = "KeyLight"
	key.light_color = Color("#ffe6c2")
	key.light_energy = 1.5
	parent.add_child(key)
	key.look_at_from_position(Vector3(-40, 100, 80), Vector3.ZERO, Vector3.UP)

	var rim := DirectionalLight3D.new()
	rim.name = "RimLight"
	rim.light_color = Color("#bfe0d6")
	rim.light_energy = 0.9
	parent.add_child(rim)
	rim.look_at_from_position(Vector3(80, 50, -80), Vector3.ZERO, Vector3.UP)

	var fill := DirectionalLight3D.new()
	fill.name = "FillLight"
	fill.light_color = Color("#fff4e6")
	fill.light_energy = 0.45
	parent.add_child(fill)
	fill.look_at_from_position(Vector3(30, 20, -30), Vector3.ZERO, Vector3.UP)

static func _add_floor(parent: Node3D) -> void:
	var floor_mat := StandardMaterial3D.new()
	floor_mat.albedo_color = Color("#121316")
	floor_mat.metallic = 0.04
	floor_mat.roughness = 0.95
	MeshKit.cylinder(parent, 160.0, 0.4, floor_mat, Vector3(0, -0.42, 0), Vector3.ZERO, 64)

	# 网格：60 格 × 5cm，中心两条亮一点（对应 GridHelper(300, 60)）
	_add_grid(parent, 150.0, 5.0, 0.2, Color("#1e2024"))
	_add_grid(parent, 150.0, 50.0, 0.22, Color("#3a3d44"))

	# 桌面上的金色圆环（对应 RingGeometry(46, 48)：一圈很薄的环带）
	_add_annulus(parent, 46.0, 48.0, 0.02, Color(0.878, 0.643, 0.345, 0.28))

## 平躺的圆环带（Triangle 环），比用一堆小方块拼更像原型
static func _add_annulus(parent: Node3D, inner: float, outer: float, y: float, color: Color,
		segments: int = 96) -> void:
	var verts := PackedVector3Array()
	for i in segments:
		var a0 := TAU * float(i) / float(segments)
		var a1 := TAU * float(i + 1) / float(segments)
		var p0 := Vector3(cos(a0) * inner, y, sin(a0) * inner)
		var p1 := Vector3(cos(a0) * outer, y, sin(a0) * outer)
		var p2 := Vector3(cos(a1) * outer, y, sin(a1) * outer)
		var p3 := Vector3(cos(a1) * inner, y, sin(a1) * inner)
		verts.append(p0)
		verts.append(p1)
		verts.append(p2)
		verts.append(p0)
		verts.append(p2)
		verts.append(p3)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = color
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	var mi := MeshInstance3D.new()
	mi.name = "FloorRing"
	mi.mesh = mesh
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)

static func _add_grid(parent: Node3D, half: float, step: float, y: float, color: Color) -> void:
	var verts := PackedVector3Array()
	var count := int(half / step)
	for i in range(-count, count + 1):
		var v := float(i) * step
		verts.append(Vector3(-half, y, v))
		verts.append(Vector3(half, y, v))
		verts.append(Vector3(v, y, -half))
		verts.append(Vector3(v, y, half))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_LINES, arrays)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var mi := MeshInstance3D.new()
	mi.name = "Grid"
	mi.mesh = mesh
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)

## 机箱内腔（物理碰撞用）
static func case_bounds() -> Dictionary:
	return PcLayout.interior_bounds()
