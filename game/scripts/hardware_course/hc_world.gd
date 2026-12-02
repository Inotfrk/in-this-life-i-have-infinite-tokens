class_name HcWorld
extends Node3D
## 硬件课的三渲二教室世界（对应 world.js 的 createWorld）。
##
## 四舞台沿 X 轴 0 / 210 / 420 / 630 排开，同一时刻只显示当前环节那一座讲台；
## 相机用共享的 OrbitRig，按环节 PRESETS 飞过去；可点物件用 Area3D 热区 + 射线拾取，
## 点中后把 action 交给主控，走同一条 apply(state, action) 通道。
##
## 渲染：Toon 材质 + WorldEnvironment 的 glow（代替网页版的 UnrealBloom）+ 一盏暖阳平行光。
##
## TODO（纯美化，逻辑不受影响）：
## - 程序化贴图（屏幕画面 / 清洁分区 / 匾额 / 蓝图 / PCB / CPU 顶盖）现在用纯色 + Label3D 代替，
##   想要网页版那种细节可以把 props.js 的 canvas 绘制搬到 ImageTexture；
## - 网页版的「studio / ink」两种渲染色调与礼花（celebrate）还没做，目前固定 studio；
## - 没有 SSAO / 接触阴影，靠工作台底下的一圈贴地暗盘暗示落地。

const HcCourse := preload("res://scripts/hardware_course/hc_course.gd")
const HcStages := preload("res://scripts/hardware_course/hc_stages.gd")
const HcProps := preload("res://scripts/hardware_course/hc_props.gd")

const STAGE_X := {"intro": 0.0, "connect": 210.0, "care": 420.0, "build": 630.0}
const STAGE_RISE := 8.0
const STAGE_ORDER := ["intro", "connect", "care", "build"]

## 每个工位的插画级机位（world.js 的 PRESETS：相机位置 + 目标点）
const PRESETS := {
	"intro": {"pos": Vector3(-48, 124, 256), "target": Vector3(0, 44, 6)},
	"connect": {"pos": Vector3(-18, 118, 250), "target": Vector3(0, 44, 6)},
	"care": {"pos": Vector3(-24, 116, 246), "target": Vector3(0, 42, 4)},
	"build": {"pos": Vector3(-22, 120, 246), "target": Vector3(0, 46, 4)},
}

const STAGE_META := {
	"intro": {"quest": "识器之眼", "subtitle": "01 · 认识电脑与桌面设备"},
	"connect": {"quest": "接线之手", "subtitle": "02 · 视频接口与虚拟连线"},
	"care": {"quest": "护屏之心", "subtitle": "03 · 断电顺序与屏幕清洁"},
	"build": {"quest": "装机之魂", "subtitle": "04 · 主板核心部件安装"},
}

## 右侧抽出操作面板时，把画面主角往左挪一点，避免被卡片 / 面板压住
const COMPOSE_X := 36.0

var rig: OrbitRig
var active_lesson := "intro"

## 右下操作面板展开时：镜头退开一点、画面主角往左让位
var _drawer_open := false
var _compose_dirty := false

var _stages: Dictionary = {}
var _hotspots: Dictionary = {}
var _halo: Node3D

func _ready() -> void:
	_build_environment()
	_build_hall()
	_build_stages()
	_build_rig()
	_build_halo()
	focus(active_lesson, true)

# ---------------------------------------------------------------- 环境 / 灯光

func _build_environment() -> void:
	var we := WorldEnvironment.new()
	we.name = "WorldEnvironment"
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#efe3ca")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#fff2d8")
	env.ambient_light_energy = 0.16
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.0
	env.glow_enabled = true
	env.glow_intensity = 0.38
	env.glow_strength = 0.75
	env.glow_bloom = 0.08
	env.glow_hdr_threshold = 1.15
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	env.set_glow_level(1, 0.5)
	env.set_glow_level(2, 0.7)
	env.set_glow_level(3, 0.4)
	env.fog_enabled = true
	env.fog_light_color = Color("#f2e7d2")
	env.fog_density = 0.00022
	# 轻微调色：提饱和 / 提对比，让纸质配色更接近原型的插画感
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.18
	env.adjustment_contrast = 1.1
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.light_color = Color("#fff0d2")
	sun.light_energy = 0.55
	sun.rotation_degrees = Vector3(-54, -34, 0)
	sun.shadow_enabled = false
	add_child(sun)

	var fill := DirectionalLight3D.new()
	fill.name = "Fill"
	fill.light_color = Color("#bcd8e6")
	fill.light_energy = 0.07
	fill.rotation_degrees = Vector3(-24, 150, 0)
	fill.shadow_enabled = false
	add_child(fill)

func _build_hall() -> void:
	# 制图纸地面
	var floor_mat := Toon.flat(Color("#c3b294"))
	MeshKit.quad(self, Vector2(2800, 1800), floor_mat, Vector3(315, 0, 0), Vector3(-90, 0, 0))
	# 细网格线（几道长条，够暗示制图地板）
	var line_mat := Toon.flat(Color(0.55, 0.49, 0.38, 0.45), true, true)
	for i in 9:
		var z := -240.0 + float(i) * 60.0
		MeshKit.quad(self, Vector2(2400, 0.9), line_mat, Vector3(315, 0.02, z), Vector3(-90, 0, 0))
	for i in 12:
		var x := -330.0 + float(i) * 120.0
		MeshKit.quad(self, Vector2(0.9, 1400), line_mat, Vector3(x, 0.02, 0), Vector3(-90, 0, 0))

	# 后排柱廊 + 吊灯
	for i in 8:
		var x := -90.0 + float(i) * 150.0
		var column := HcProps.pillar(self, 76.0)
		column.position = Vector3(x, 0, -138)
		var lamp := HcProps.lantern(self, HcProps.GOLD if i % 2 == 0 else Color("#7fd8be"))
		lamp.position = Vector3(x, 0, -114)

# ---------------------------------------------------------------- 舞台

func _build_stages() -> void:
	for stage_id in STAGE_ORDER:
		var g := MeshKit.group(self, "Stage_" + String(stage_id), Vector3(STAGE_X[stage_id], STAGE_RISE, 0))
		_build_stage_shell(g, String(stage_id))
		_hotspots[stage_id] = []
		var register := func(node: Node3D, action: Dictionary, label: String,
				size: Vector3, center: Vector3) -> void:
			_add_hotspot(String(stage_id), node, action, label, size, center)
		var content := HcStages.make(String(stage_id), g, register)
		_stages[stage_id] = {"group": g, "content": content}

## 讲台外框：台基 / 台阶 / 凹间后墙 / 地毯 / 圆形台面 / 后墙陈列
func _build_stage_shell(parent: Node3D, stage_id: String) -> void:
	var mat_sand := HcProps.mat(HcProps.SAND, {"roughness": 0.88})
	MeshKit.cylinder(parent, 116, 6.6, mat_sand, Vector3(0, -4.7, 0), Vector3.ZERO, 48, 120)
	HcProps.box(parent, Vector3(126, 1.8, 16), Color("#c9bfa9"), Vector3(0, -6.6, 102))
	HcProps.box(parent, Vector3(126, 1.8, 10), Color("#d4cab5"), Vector3(0, -3.2, 112))

	# 后墙 + 腰板 + 线脚 + 顶梁
	HcProps.box(parent, Vector3(220, 98, 3), HcProps.WALL, Vector3(0, 49, -56))
	HcProps.box(parent, Vector3(218, 24, 0.8), HcProps.WALL_DEEP, Vector3(0, 12, -54.2))
	HcProps.box(parent, Vector3(220, 1.6, 1.8), Color("#9c6e44"), Vector3(0, 24.4, -53.8))
	HcProps.box(parent, Vector3(220, 4.2, 2.0), HcProps.WOOD_DEEP, Vector3(0, 2.1, -53.8))
	HcProps.box(parent, Vector3(3.2, 98, 36), Color("#e6dbc7"), Vector3(-110, 49, -39))
	HcProps.box(parent, Vector3(3.2, 98, 36), Color("#e6dbc7"), Vector3(110, 49, -39))
	HcProps.box(parent, Vector3(224, 3.2, 38), Color("#9c6e44"), Vector3(0, 96.5, -39))

	# 编织地毯 + 金色压边
	HcProps.box(parent, Vector3(186, 0.45, 106), HcProps.CARPET, Vector3(0, 0.22, 8))
	HcProps.box(parent, Vector3(172, 0.52, 92), HcProps.CARPET_HI, Vector3(0, 0.28, 8))
	HcProps.box(parent, Vector3(184, 0.12, 1.6), HcProps.GOLD, Vector3(0, 0.52, 59))
	HcProps.box(parent, Vector3(184, 0.12, 1.6), HcProps.GOLD, Vector3(0, 0.52, -43))

	# 圆形台面 + 金色光环
	var platform_mat := HcProps.mat(HcProps.STONE, {"roughness": 0.86})
	MeshKit.cylinder(parent, 118, 2.4, platform_mat, Vector3(0, -1.4, 0), Vector3.ZERO, 48, 112)
	HcProps.disc(parent, 119, 0.35, HcProps.GOLD, Vector3(0, 0.06, 0), 0.55)
	HcProps.disc(parent, 114, 0.5, HcProps.STONE, Vector3(0, 0.3, 0))

	# 后墙陈列：主匾额 / 对称徽章 / 蓝图 / 置物架
	var meta: Dictionary = STAGE_META[stage_id]
	var plaque := HcProps.header_plaque(parent, String(meta["quest"]), String(meta["subtitle"]))
	plaque.position = Vector3(0, 82, -53.3)
	for sx in [-43.0, 43.0]:
		var medal := HcProps.wall_medallion(parent, HcProps.TEAL)
		medal.position = Vector3(sx, 82, -53.6)
	for pair in [[-73.0, 0], [73.0, 1]]:
		var bp := HcProps.blueprint_frame(parent, int(pair[1]))
		bp.position = Vector3(float(pair[0]), 66, -53.6)
	for pair in [[-73.0, 0], [73.0, 1]]:
		var x: float = pair[0]
		var side: int = pair[1]
		HcProps.box(parent, Vector3(38, 1.5, 12), HcProps.WOOD, Vector3(x, 44, -48.5))
		HcProps.box(parent, Vector3(38, 0.5, 1.0), HcProps.GOLD, Vector3(x, 44, -42.6))
		var plant := HcProps.potted_plant(parent)
		plant.position = Vector3(x + (-11.0 if side == 0 else 11.0), 44.75, -48.2)
		var jar_colors := [HcProps.TEAL, HcProps.SKY] if side == 0 else [HcProps.RED, HcProps.GOLD]
		for j in 2:
			var jx: float = x + (1.0 + float(j) * 10.0 if side == 0 else -11.0 + float(j) * 10.0)
			MeshKit.cylinder(parent, 1.8, 4.2, HcProps.mat(jar_colors[j], {"roughness": 0.45}),
				Vector3(jx, 46.85, -48.2), Vector3.ZERO, 14)
			HcProps.box(parent, Vector3(3.0, 0.8, 3.0), HcProps.WOOD_DEEP, Vector3(jx, 49.2, -48.2))

# ---------------------------------------------------------------- 可点热区

func _add_hotspot(stage_id: String, node: Node3D, action: Dictionary, label: String,
		size: Vector3, center: Vector3) -> void:
	if node == null:
		return
	var area := Area3D.new()
	area.name = "Hotspot"
	area.collision_layer = 2
	area.collision_mask = 0
	area.monitoring = false
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = size
	shape.shape = box
	area.add_child(shape)
	area.position = center
	area.set_meta("hc_action", action)
	area.set_meta("hc_label", label)
	area.set_meta("hc_stage", stage_id)
	node.add_child(area)
	if _hotspots.has(stage_id):
		(_hotspots[stage_id] as Array).append(area)

# ---------------------------------------------------------------- 相机

func _build_rig() -> void:
	rig = OrbitRig.new()
	rig.name = "OrbitRig"
	rig.enabled = false          # 输入由本节点的 handle_input 统一转交，避免和 UI 抢事件
	rig.min_distance = 120.0
	rig.max_distance = 420.0
	rig.min_pitch = -80.0
	rig.max_pitch = -5.0
	rig.smoothing = 8.0
	add_child(rig)
	if rig.camera != null:
		rig.camera.fov = 42.0
		rig.camera.far = 2600.0

func _preset_pose(id: String) -> Dictionary:
	var preset: Dictionary = PRESETS.get(id, PRESETS["intro"])
	var base_x: float = STAGE_X.get(id, 0.0)
	var shift := COMPOSE_X if _drawer_open else -30.0
	var scale := 1.5 if _drawer_open else 1.16
	var pos: Vector3 = preset["pos"] + Vector3(base_x, 0, 0)
	var target: Vector3 = preset["target"] + Vector3(base_x + shift, 0, 0)
	var off := pos - target
	var dist := off.length() * scale
	var pitch := rad_to_deg(-asin(clampf(off.y / maxf(0.001, dist), -1.0, 1.0)))
	var yaw := rad_to_deg(atan2(off.x, off.z))
	return {"yaw": yaw, "pitch": pitch, "dist": dist, "point": target}

func focus(lesson: String, instant: bool = false) -> void:
	if not _stages.has(lesson):
		return
	var changed := lesson != active_lesson
	active_lesson = lesson
	for id in _stages.keys():
		(_stages[id]["group"] as Node3D).visible = String(id) == lesson
	if rig == null:
		return
	var pose := _preset_pose(lesson)
	if instant:
		rig.target = pose["point"]
		rig.yaw_deg = pose["yaw"]
		rig.pitch_deg = pose["pitch"]
		rig.distance = pose["dist"]
		rig.reset_view()
		rig.snap()
	elif changed or _compose_dirty:
		_compose_dirty = false
		rig.fly_to(pose["yaw"], pose["pitch"], pose["dist"], 0.7, pose["point"])

## 操作面板开合时重新构图（面板张开 → 镜头退开 + 主角左移，避免被面板压住）
func set_drawer_open(open: bool, instant: bool = false) -> void:
	if _drawer_open == open:
		return
	_drawer_open = open
	_compose_dirty = true
	focus(active_lesson, instant)

## 自检用：把某个部件的世界坐标 / 屏幕坐标取出来（用来验证「点 3D 物件」）
func global_of_part(part: String) -> Vector3:
	if not _stages.has("build"):
		return Vector3.ZERO
	var content: Dictionary = _stages["build"]["content"]
	var parts: Dictionary = content.get("parts", {})
	var node: Node3D = parts.get(part, null)
	if node == null:
		return Vector3.ZERO
	return node.global_position

func screen_of(world_point: Vector3) -> Vector2:
	if rig == null or rig.camera == null:
		return Vector2.ZERO
	return rig.camera.unproject_position(world_point)

func snap_camera() -> void:
	if rig != null:
		rig.snap()

## 自检用：某个舞台当前是否可见（同一时刻只显示一个）
func is_stage_visible(stage_id: String) -> bool:
	if not _stages.has(stage_id):
		return false
	var only_one := 0
	for id in _stages.keys():
		if (_stages[id]["group"] as Node3D).visible:
			only_one += 1
			if String(id) != stage_id:
				return false
	return only_one == 1 and (_stages[stage_id]["group"] as Node3D).visible

func reset_camera() -> void:
	var pose := _preset_pose(active_lesson)
	rig.fly_to(pose["yaw"], pose["pitch"], pose["dist"], 0.6, pose["point"])

# ---------------------------------------------------------------- 状态 → 画面

func update_visual(visual: Dictionary, instant: bool = false) -> void:
	var lesson := String(visual["lesson"])
	focus(lesson, instant)
	var stage: Dictionary = _stages.get(lesson, {})
	if stage.is_empty():
		return
	HcStages.update(lesson, stage["content"], visual, instant)

# ---------------------------------------------------------------- 拾取 / 悬停

func pick(viewport_pos: Vector2) -> Dictionary:
	if rig == null or rig.camera == null:
		return {}
	var cam := rig.camera
	var from := cam.project_ray_origin(viewport_pos)
	var to := from + cam.project_ray_normal(viewport_pos) * 2600.0
	var query := PhysicsRayQueryParameters3D.create(from, to)
	query.collide_with_areas = true
	query.collide_with_bodies = false
	query.collision_mask = 2
	var hit := get_world_3d().direct_space_state.intersect_ray(query)
	if hit.is_empty():
		return {}
	var area := hit.get("collider") as Area3D
	if area == null or not area.has_meta("hc_action"):
		return {}
	return {"action": area.get_meta("hc_action"), "label": String(area.get_meta("hc_label", "")),
		"position": hit.get("position", Vector3.ZERO)}

func hover(viewport_pos: Vector2) -> Dictionary:
	var hit := pick(viewport_pos)
	if hit.is_empty():
		if _halo != null:
			_halo.visible = false
		return {}
	if _halo != null:
		_halo.visible = true
		var point: Vector3 = hit["position"]
		_halo.position = Vector3(point.x, point.y + 0.8, point.z)
	return hit

## 悬停光环：贴在射线命中的那一点上，缓慢自转。
func _build_halo() -> void:
	_halo = Node3D.new()
	_halo.name = "HoverHalo"
	add_child(_halo)
	var ring_mat := Toon.flat(Color(0.98, 0.72, 0.25, 0.5), true, true)
	var disc := MeshKit.cylinder(_halo, 4.6, 0.2, ring_mat, Vector3.ZERO, Vector3.ZERO, 28)
	disc.name = "HaloDisc"
	_halo.visible = false

func _process(_delta: float) -> void:
	if _halo != null and _halo.visible:
		_halo.rotate_y(0.02)

# ---------------------------------------------------------------- 输入（主控转交）

## 返回 true 表示这次事件被 3D 世界用掉了
func handle_input(event: InputEvent) -> Dictionary:
	if rig == null:
		return {"used": false}
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		match mb.button_index:
			MOUSE_BUTTON_LEFT:
				if mb.pressed:
					_press_pos = mb.position
					_dragging = true
				else:
					_dragging = false
					if mb.position.distance_to(_press_pos) < 6.0:
						var hit := pick(mb.position)
						if not hit.is_empty():
							return {"used": true, "action": hit["action"], "label": hit["label"]}
			MOUSE_BUTTON_MIDDLE:
				_panning = mb.pressed
			MOUSE_BUTTON_WHEEL_UP:
				if mb.pressed:
					rig.zoom_by(1.0 / 1.12)
			MOUSE_BUTTON_WHEEL_DOWN:
				if mb.pressed:
					rig.zoom_by(1.12)
	elif event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		if _dragging and mm.button_mask & MOUSE_BUTTON_MASK_LEFT != 0:
			if mm.shift_pressed:
				rig.pan_by(mm.relative)
			else:
				rig.rotate_by(mm.relative)
		elif _panning:
			rig.pan_by(mm.relative)
	elif event is InputEventKey:
		var key := event as InputEventKey
		if key.pressed and not key.echo and key.keycode == KEY_R:
			reset_camera()
	return {"used": false}

var _press_pos := Vector2.ZERO
var _dragging := false
var _panning := false
