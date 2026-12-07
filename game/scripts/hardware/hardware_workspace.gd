extends Control
## 硬 · Hardware Workbench (plan §2.2.4).
## Clean airy page: floating pill mode bar, quick actions, toon-lit 3D chassis with real
## click-to-select slots, projected 2D name labels, smooth 0<->PI case flip, exploded view,
## a sleek ErrorPanel toast and a duck-typed `bind_shell(shell)` hook for WorkspaceShell.
##
## Optional shell contract (every piece is checked with has_method/has_signal):
##   shell.set_rail_items(items: Array)   items = [{id, key, label, active}]
##   shell.set_tray_items(items: Array)   items = [{id, label, installed, armed}]
##   shell.set_progress(ratio: float)
##   signals: rail_item_pressed(id: String), tray_item_pressed(id: String)

signal progress_changed(ratio: float)
signal part_installed(part_id: String)
signal error_raised(code: String, message: String)
signal ai_explain_requested(message: String)

const UI := preload("res://scripts/core/ui_kit.gd")
const ThemeScript := preload("res://scripts/core/theme_manager.gd")
const ContractScript := preload("res://scripts/core/module_contract.gd")
const LESSON_ID := "hw-basic-build"

const MODES := [
	{"id": "basic", "label": "基础 4 课"},
	{"id": "free", "label": "自由练习"},
	{"id": "advanced", "label": "进阶工坊"},
]

const RAIL_ITEMS := [
	{"id": "explain", "key": "1", "label": "讲解"},
	{"id": "free", "key": "2", "label": "自由练习"},
	{"id": "labels", "key": "3", "label": "标签开关"},
	{"id": "learn", "key": "4", "label": "学习模式"},
	{"id": "overview", "key": "5", "label": "整机总览"},
	{"id": "errors", "key": "6", "label": "报错面板"},
	{"id": "explode", "key": "7", "label": "爆炸图"},
]

# Tray order follows the plan: CPU, 主板, 内存, 显卡, 散热器, 电源, 固态, 机箱
const TRAY_ORDER := ["cpu", "mobo", "ram", "gpu", "cooler", "psu", "ssd", "case"]

const DEPENDS := {
	"mobo": "case", "psu": "case", "cpu": "mobo", "ram": "mobo", "gpu": "mobo",
	"ssd": "mobo", "cooler": "cpu",
}

var _slots: Array = []
var _rear: Array = []

var _mode: String = "basic"
var _flipped: bool = false
var _labels_on: bool = true
var _explode_on: bool = false
var _explode: float = 0.0
var _installed: Array = []
var _armed: String = ""
var _selected: String = ""
var _errors: Array = []
var _error_pinned: bool = false
var _error_serial: int = 0
var _completed: bool = false
var _explain_on: bool = true
var _shell: Node = null
var _contract: RefCounted = null

var _slot_nodes: Dictionary = {}
var _rear_nodes: Dictionary = {}
var _frame_mat: StandardMaterial3D
var _floor_mat: StandardMaterial3D
var _back_mat: StandardMaterial3D
var _frame_nodes: Array = []

var _back_layer: Control
var _container: SubViewportContainer
var _viewport: SubViewport
var _stage: Node3D
var _orbit: Node3D
var _cam: Camera3D
var _pivot: Node3D
var _env: Environment
var _labels_overlay: Control
var _ui_layer: Control
var _labels: Dictionary = {}

var _flip_tween: Tween
var _explode_tween: Tween
var _pressing: bool = false
var _dragging: bool = false
var _drag_start: Vector2 = Vector2.ZERO

# UI refs (rebuilt on theme change)
var _mode_buttons: Dictionary = {}
var _btn_flip: Button
var _btn_labels: Button
var _btn_undo: Button
var _btn_reset: Button
var _error_panel: PanelContainer
var _error_list: VBoxContainer
var _info_title: Label
var _info_body: Label
var _info_card: PanelContainer
var _tray: PanelContainer
var _tray_buttons: Dictionary = {}
var _progress: ProgressBar
var _progress_label: Label


func _ready() -> void:
	name = "HardwareWorkspace"
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_PASS
	_define_data()
	_contract = ContractScript.new("hardware", LESSON_ID, {"installed": []},
		func(s: Dictionary) -> bool: return (s.get("installed", []) as Array).size() >= TRAY_ORDER.size())
	_contract.lesson_completed.connect(_on_lesson_completed)

	_back_layer = Control.new()
	_back_layer.name = "BackLayer"
	_back_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_back_layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_back_layer)
	_build_stage_container()
	_labels_overlay = Control.new()
	_labels_overlay.name = "LabelsOverlay"
	_labels_overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_labels_overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_labels_overlay)
	_ui_layer = Control.new()
	_ui_layer.name = "UiLayer"
	_ui_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ui_layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_ui_layer)

	_build_scene3d()
	_rebuild_ui()
	var tm: Node = _tm()
	if tm != null and tm.has_signal("theme_changed"):
		tm.connect("theme_changed", _on_theme_changed)
	_refresh_all()


# ------------------------------------------------------------------ theme helpers
func _tm() -> Node:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		return (loop as SceneTree).root.get_node_or_null("ThemeManager")
	return null


func _tk() -> Dictionary:
	var tm: Node = _tm()
	if tm != null:
		var d: Dictionary = tm.call("tokens")
		return d
	return (ThemeScript.TOKENS["day"] as Dictionary)


func _col(key: String) -> Color:
	var tk := _tk()
	if tk.has(key):
		return tk[key] as Color
	return Color(0.5, 0.5, 0.5)


func _dur(sec: float) -> float:
	var tm: Node = _tm()
	if tm != null:
		return float(tm.call("motion_duration", sec))
	return sec


func _on_theme_changed(_id: String) -> void:
	_rebuild_ui()
	_refresh_all()


# ------------------------------------------------------------------ data
func _define_data() -> void:
	_slots = [
		{"id": "case", "name": "机箱", "key": "ink_muted", "pos": Vector3(0, 0, 0.7), "dir": Vector3(0, 0, 1.9),
			"anchor": Vector3(0.72, 1.25, 0.1), "alpha": 0.14,
			"shapes": [[Vector3.ZERO, Vector3(2.0, 3.0, 0.04), 0.0]],
			"desc": "机箱是整机骨架：固定主板、电源，提供风道与防尘。玻璃侧板让你直接观察内部。"},
		{"id": "mobo", "name": "主板", "key": "success", "pos": Vector3(-0.15, 0.3, -0.5), "dir": Vector3(0, 0, 0.45),
			"anchor": Vector3(-0.45, 0.55, 0.1),
			"shapes": [[Vector3.ZERO, Vector3(1.3, 1.5, 0.06), 0.0]],
			"desc": "主板是所有部件的连接平台，CPU、内存、显卡都插在它上面，需先固定到机箱。"},
		{"id": "cpu", "name": "CPU", "key": "warning", "pos": Vector3(-0.3, 0.7, -0.44), "dir": Vector3(0, 0, 0.75),
			"anchor": Vector3(-0.1, 0.3, 0.1),
			"shapes": [[Vector3.ZERO, Vector3(0.4, 0.4, 0.08), 0.0]],
			"desc": "CPU 是运算核心。对准三角标记放入插座，再压下固定扣。"},
		{"id": "cooler", "name": "散热器", "key": "ink_muted", "pos": Vector3(-0.3, 0.7, -0.30), "dir": Vector3(0, 0, 1.2),
			"anchor": Vector3(-0.1, 0.38, 0.1),
			"shapes": [[Vector3.ZERO, Vector3(0.55, 0.55, 0.2), 0.0], [Vector3(0, 0, 0.12), Vector3(0.4, 0.4, 0.04), -0.4]],
			"desc": "散热器压在 CPU 上带走热量，需涂导热硅脂，且必须在 CPU 之后安装。"},
		{"id": "ram", "name": "内存", "key": "accent", "pos": Vector3(0.28, 0.7, -0.44), "dir": Vector3(0, 0, 0.75),
			"anchor": Vector3(0.12, 0.55, 0.1),
			"shapes": [[Vector3(-0.08, 0, 0), Vector3(0.1, 0.85, 0.06), 0.0], [Vector3(0.08, 0, 0), Vector3(0.1, 0.85, 0.06), 0.0]],
			"desc": "内存是 CPU 的临时工作区。缺口对齐，两端卡扣“咔”一声压到位。"},
		{"id": "gpu", "name": "显卡", "key": "danger", "pos": Vector3(-0.1, -0.05, -0.2), "dir": Vector3(0, 0, 1.0),
			"anchor": Vector3(0.0, -0.3, 0.3),
			"shapes": [[Vector3.ZERO, Vector3(1.2, 0.28, 0.45), 0.0], [Vector3(-0.3, 0, 0.24), Vector3(0.36, 0.2, 0.02), -0.45], [Vector3(0.3, 0, 0.24), Vector3(0.36, 0.2, 0.02), -0.45]],
			"desc": "显卡负责图形渲染，插入主板最长的 PCIe 插槽，并需要独立供电线。"},
		{"id": "ssd", "name": "固态", "key": "accent", "pos": Vector3(0.55, -0.85, -0.3), "dir": Vector3(0.5, 0, 0.5),
			"anchor": Vector3(0.0, 0.25, 0.1),
			"shapes": [[Vector3.ZERO, Vector3(0.5, 0.1, 0.35), 0.0]],
			"desc": "固态硬盘存放系统与数据，速度远快于机械硬盘。"},
		{"id": "psu", "name": "电源", "key": "ink", "pos": Vector3(0, -1.2, -0.2), "dir": Vector3(0, -0.7, 0.4),
			"anchor": Vector3(-0.6, 0.3, 0.45),
			"shapes": [[Vector3.ZERO, Vector3(1.8, 0.4, 0.9), 0.0]],
			"desc": "电源把市电转换为各部件所需的直流电，功率要留足余量。"},
	]
	_rear = [
		{"id": "rear_io", "name": "主板 I/O", "pos": Vector3(0.45, 0.8, -0.74),
			"desc": "主板后置接口：USB、网口、音频、显示输出（核显）。"},
		{"id": "rear_gpu", "name": "独显接口", "pos": Vector3(0.45, -0.05, -0.74),
			"desc": "装了独立显卡时，显示器线要接这里，而不是主板接口。"},
		{"id": "rear_ac", "name": "AC 电源口", "pos": Vector3(-0.35, -1.2, -0.74),
			"desc": "电源线插口，旁边的总开关拨到 I 才有电。"},
		{"id": "rear_switch", "name": "总开关", "pos": Vector3(0.35, -1.2, -0.74),
			"desc": "电源总开关：I 为开，O 为关。开机没反应先检查它。"},
	]


func _slot_def(id: String) -> Dictionary:
	for s in _slots:
		if s["id"] == id:
			return s
	return {}


func _display_name(id: String) -> String:
	var s := _slot_def(id)
	if not s.is_empty():
		return s["name"]
	for r in _rear:
		if r["id"] == id:
			return r["name"]
	return id


# ------------------------------------------------------------------ 3D stage
func _build_stage_container() -> void:
	_container = SubViewportContainer.new()
	_container.name = "StageViewportContainer"
	_container.stretch = true
	_container.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_container.mouse_filter = Control.MOUSE_FILTER_STOP
	_container.gui_input.connect(_on_stage_input)
	add_child(_container)
	_viewport = SubViewport.new()
	_viewport.name = "StageViewport"
	_viewport.own_world_3d = true
	_viewport.msaa_3d = Viewport.MSAA_2X
	_viewport.transparent_bg = true
	_viewport.handle_input_locally = false
	_viewport.size = Vector2i(1024, 768)
	_container.add_child(_viewport)


func _build_scene3d() -> void:
	_stage = Node3D.new()
	_stage.name = "PcStage"
	_viewport.add_child(_stage)

	_orbit = Node3D.new()
	_orbit.name = "OrbitRig"
	_stage.add_child(_orbit)
	_cam = Camera3D.new()
	_cam.name = "Camera3D"
	_cam.fov = 38.0
	_cam.near = 0.5
	_cam.far = 500.0
	_orbit.add_child(_cam)
	_cam.position = Vector3(0, 0.15, 8.4)
	_cam.current = true

	var key := DirectionalLight3D.new()
	key.name = "KeyLight"
	key.rotation_degrees = Vector3(-42, -32, 0)
	key.light_energy = 1.25
	key.light_color = Color(1.0, 0.97, 0.92)
	key.shadow_enabled = true
	key.shadow_blur = 2.5
	key.shadow_opacity = 0.55
	_stage.add_child(key)
	var fill := DirectionalLight3D.new()
	fill.name = "FillLight"
	fill.rotation_degrees = Vector3(-18, 135, 0)
	fill.light_energy = 0.42
	fill.light_color = Color(0.86, 0.92, 1.0)
	_stage.add_child(fill)
	var rim := DirectionalLight3D.new()
	rim.name = "RimLight"
	rim.rotation_degrees = Vector3(-8, 200, 0)
	rim.light_energy = 0.5
	rim.shadow_enabled = false
	_stage.add_child(rim)
	var we := WorldEnvironment.new()
	we.name = "WorldEnv"
	_env = Environment.new()
	_env.background_mode = Environment.BG_CLEAR_COLOR
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	_env.ambient_light_color = Color(0.85, 0.85, 0.9)
	_env.ambient_light_energy = 0.55
	_env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	we.environment = _env
	_stage.add_child(we)

	_pivot = Node3D.new()
	_pivot.name = "CasePivot"
	_pivot.rotation.y = 0.0
	_stage.add_child(_pivot)
	var chassis := Node3D.new()
	chassis.name = "ChassisRoot"
	_pivot.add_child(chassis)
	var parts_root := Node3D.new()
	parts_root.name = "PartsRoot"
	_pivot.add_child(parts_root)
	var rear_root := Node3D.new()
	rear_root.name = "RearHotspotsRoot"
	_pivot.add_child(rear_root)

	var floor_mi := MeshInstance3D.new()
	floor_mi.name = "StudioFloor"
	var floor_mesh := CylinderMesh.new()
	floor_mesh.top_radius = 3.4
	floor_mesh.bottom_radius = 3.4
	floor_mesh.height = 0.04
	floor_mi.mesh = floor_mesh
	_floor_mat = StandardMaterial3D.new()
	_floor_mat.roughness = 0.9
	_floor_mat.metallic_specular = 0.1
	floor_mi.material_override = _floor_mat
	floor_mi.position = Vector3(0, -1.62, 0)
	_stage.add_child(floor_mi)

	_frame_mat = _make_mat(Color.WHITE, 1.0, 0.0)
	_back_mat = _make_mat(Color.WHITE, 1.0, 0.0)
	_build_frame(chassis)
	var back := _box_mesh(Vector3(2.0, 3.0, 0.04), _back_mat)
	back.name = "BackPanel"
	back.position = Vector3(0, 0, -0.7)
	chassis.add_child(back)

	for s in _slots:
		_build_slot(parts_root, s)
	for r in _rear:
		_build_rear(rear_root, r)
	_apply_stage_theme()
	_cam.rotation = Vector3.ZERO
	_cam.position = Vector3(0, 0.05, 8.4)
	_orbit.rotation = Vector3(-0.12, 0.38, 0.0)


func _make_mat(color: Color, alpha: float, glow: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.diffuse_mode = BaseMaterial3D.DIFFUSE_BURLEY
	m.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	m.roughness = 0.34
	m.metallic = 0.12
	m.metallic_specular = 0.6
	m.albedo_color = Color(color, alpha)
	if alpha < 0.999:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
	if glow > 0.0:
		m.emission_enabled = true
		m.emission = color
		m.emission_energy_multiplier = glow
	return m


func _box_mesh(size: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	return mi


func _build_frame(parent: Node3D) -> void:
	var t := 0.06
	var hx := 1.0
	var hy := 1.5
	var hz := 0.7
	for sy in [-1, 1]:
		for sz in [-1, 1]:
			var e := _box_mesh(Vector3(2.0 + t, t, t), _frame_mat)
			e.position = Vector3(0, sy * hy, sz * hz)
			parent.add_child(e)
			_frame_nodes.append(e)
	for sx in [-1, 1]:
		for sz in [-1, 1]:
			var e2 := _box_mesh(Vector3(t, 3.0 + t, t), _frame_mat)
			e2.position = Vector3(sx * hx, 0, sz * hz)
			parent.add_child(e2)
	for sx in [-1, 1]:
		for sy in [-1, 1]:
			var e3 := _box_mesh(Vector3(t, t, 1.4 + t), _frame_mat)
			e3.position = Vector3(sx * hx, sy * hy, 0)
			parent.add_child(e3)


func _build_slot(parent: Node3D, s: Dictionary) -> void:
	var root := Node3D.new()
	root.name = "Slot_" + String(s["id"])
	root.position = s["pos"]
	parent.add_child(root)
	var ghost := Node3D.new()
	ghost.name = "Ghost"
	root.add_child(ghost)
	var part := Node3D.new()
	part.name = "Part"
	part.visible = false
	root.add_child(part)
	var ghost_mats: Array = []
	var part_mats: Array = []
	for sh in s["shapes"]:
		var size: Vector3 = sh[1]
		var gm := _make_mat(Color.WHITE, 0.2, 0.0)
		gm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		var g := _box_mesh(size * 1.02, gm)
		g.position = sh[0]
		ghost.add_child(g)
		ghost_mats.append(gm)
		var alpha: float = float(s.get("alpha", 1.0))
		var pm := _make_mat(Color.WHITE, alpha, 0.0 if alpha < 1.0 else 0.35)
		pm.set_meta("shade", float(sh[2]))
		pm.set_meta("alpha", alpha)
		var p := _box_mesh(size, pm)
		p.position = sh[0]
		part.add_child(p)
		part_mats.append(pm)
	_slot_nodes[s["id"]] = {"root": root, "ghost": ghost, "part": part,
		"ghost_mats": ghost_mats, "part_mats": part_mats}


func _build_rear(parent: Node3D, r: Dictionary) -> void:
	var mat := _make_mat(Color.WHITE, 1.0, 0.8)
	var mi := _box_mesh(Vector3(0.34, 0.2, 0.06), mat)
	mi.name = "Rear_" + String(r["id"])
	mi.position = r["pos"]
	parent.add_child(mi)
	_rear_nodes[r["id"]] = {"node": mi, "mat": mat}


func _apply_stage_theme() -> void:
	var tk := _tk()
	_frame_mat.albedo_color = (tk["ink_muted"] as Color).lerp(tk["surface"] as Color, 0.2)
	_back_mat.albedo_color = (tk["surface_alt"] as Color).lerp(tk["ink"] as Color, 0.12)
	_floor_mat.albedo_color = (tk["surface"] as Color).lerp(tk["surface_alt"] as Color, 0.55)
	_env.ambient_light_color = (tk["surface"] as Color).lerp(Color(0.7, 0.75, 0.85), 0.4)
	for s in _slots:
		var n: Dictionary = _slot_nodes[s["id"]]
		var col: Color = tk[s["key"]] as Color
		for m in n["part_mats"]:
			var mm: StandardMaterial3D = m
			var shade: float = float(mm.get_meta("shade", 0.0))
			var c: Color = col
			if shade < 0.0:
				c = col.lerp(Color.BLACK, -shade)
			elif shade > 0.0:
				c = col.lerp(Color.WHITE, shade)
			var a: float = float(mm.get_meta("alpha", 1.0))
			if a < 1.0:
				mm.albedo_color = Color((tk["accent"] as Color).lerp(Color.WHITE, 0.5), a)
			else:
				mm.albedo_color = c
				mm.emission = c
	for r in _rear:
		var rm: StandardMaterial3D = _rear_nodes[r["id"]]["mat"]
		rm.albedo_color = tk["accent"] as Color
		rm.emission = tk["accent"] as Color
	_refresh_ghosts()


func _refresh_ghosts() -> void:
	var tk := _tk()
	var armed_target := _armed
	for s in _slots:
		var id: String = s["id"]
		var n: Dictionary = _slot_nodes[id]
		var inst := _installed.has(id)
		(n["ghost"] as Node3D).visible = not inst
		(n["part"] as Node3D).visible = inst
		var col: Color = tk[s["key"]] as Color
		var a := 0.16
		if id == armed_target:
			col = tk["success"] as Color
			a = 0.6
		elif id == _selected:
			col = tk["select_ring"] as Color
			a = 0.55
		for gm in n["ghost_mats"]:
			(gm as StandardMaterial3D).albedo_color = Color(col, a)
		# selected installed parts glow stronger
		for pm in n["part_mats"]:
			var mm: StandardMaterial3D = pm
			if mm.emission_enabled:
				mm.emission_energy_multiplier = 0.9 if id == _selected else 0.35
	for r in _rear:
		var rn: Dictionary = _rear_nodes[r["id"]]
		(rn["node"] as Node3D).scale = Vector3.ONE * (1.35 if r["id"] == _selected else 1.0)
		(rn["mat"] as StandardMaterial3D).emission_energy_multiplier = 1.6 if r["id"] == _selected else 0.8
	# glass hides ghost frame hint of chassis when installed
	for e in _frame_nodes:
		(e as Node3D).visible = true


func _apply_explode() -> void:
	for s in _slots:
		var root: Node3D = _slot_nodes[s["id"]]["root"]
		root.position = (s["pos"] as Vector3) + (s["dir"] as Vector3) * _explode


# ------------------------------------------------------------------ input
func _on_stage_input(ev: InputEvent) -> void:
	if ev is InputEventMouseButton:
		var mb := ev as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_LEFT:
			if mb.pressed:
				_pressing = true
				_dragging = false
				_drag_start = mb.position
			else:
				if _pressing and not _dragging:
					_on_stage_click(mb.position)
				_pressing = false
		elif mb.pressed and mb.button_index == MOUSE_BUTTON_WHEEL_UP:
			_cam.position.z = clampf(_cam.position.z - 0.4, 5.5, 11.0)
		elif mb.pressed and mb.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			_cam.position.z = clampf(_cam.position.z + 0.4, 5.5, 11.0)
	elif ev is InputEventMouseMotion and _pressing:
		var mm := ev as InputEventMouseMotion
		if not _dragging and (mm.position - _drag_start).length() > 8.0:
			_dragging = true
		if _dragging:
			_orbit.rotation.y = clampf(_orbit.rotation.y + mm.relative.x * 0.006, -0.9, 0.9)
			_orbit.rotation.x = clampf(_orbit.rotation.x + mm.relative.y * 0.004, -0.5, 0.3)


func _on_stage_click(p: Vector2) -> void:
	var id := pick_at(p)
	if id == "":
		if _selected != "":
			_selected = ""
			_refresh_all()
		return
	click_slot(id)


## Nearest projected anchor within 64px; front slots when facing front, rear hotspots when flipped.
func pick_at(p: Vector2) -> String:
	var best := ""
	var best_d := 64.0
	if _cam == null or not _cam.is_inside_tree():
		return best
	if _flipped:
		for r in _rear:
			var wp: Vector3 = (_rear_nodes[r["id"]]["node"] as Node3D).global_position
			if _cam.is_position_behind(wp):
				continue
			var d := _cam.unproject_position(wp).distance_to(p)
			if d < best_d:
				best_d = d
				best = r["id"]
	else:
		for s in _slots:
			var root: Node3D = _slot_nodes[s["id"]]["root"]
			var wp2: Vector3 = root.to_global(s["anchor"])
			if _cam.is_position_behind(wp2):
				continue
			var d2 := _cam.unproject_position(wp2).distance_to(p)
			if d2 < best_d:
				best_d = d2
				best = s["id"]
	return best


## Public: simulate a click on a slot or rear hotspot (used by the stage picker and tests).
func click_slot(id: String) -> Dictionary:
	if id.begins_with("rear_"):
		_selected = id
		_refresh_all()
		return {"accepted": true, "code": "SELECT"}
	if _armed != "":
		var armed := _armed
		if id == armed:
			return install_part(armed)
		var msg := "「%s」不能装进「%s」位置：每个部件都有专属的插槽。" % [_display_name(armed), _display_name(id)]
		_raise_error("WRONG_SLOT", msg)
		return {"accepted": false, "code": "WRONG_SLOT"}
	_selected = id
	_refresh_all()
	return {"accepted": true, "code": "SELECT"}


# ------------------------------------------------------------------ simulation
func install_part(id: String) -> Dictionary:
	if _slot_def(id).is_empty():
		return {"accepted": false, "code": "UNKNOWN_PART"}
	if _installed.has(id):
		return {"accepted": false, "code": "ALREADY"}
	if _flipped:
		_raise_error("FLIPPED", "机箱当前在背面，翻转回正面再安装部件。")
		return {"accepted": false, "code": "FLIPPED"}
	if DEPENDS.has(id) and not _installed.has(DEPENDS[id]):
		var need: String = DEPENDS[id]
		_raise_error("NEED_" + need.to_upper(), "请先安装「%s」，再安装「%s」。" % [_display_name(need), _display_name(id)])
		return {"accepted": false, "code": "MISSING_DEPENDENCY"}
	var before := {"installed": _installed.duplicate()}
	_installed.append(id)
	var after := {"installed": _installed.duplicate()}
	_armed = ""
	_selected = id
	var res: Dictionary = _contract.record_simulated_action(&"install_part", before, after)
	_animate_install(id)
	part_installed.emit(id)
	_refresh_all()
	progress_changed.emit(progress())
	return res


func undo_last() -> bool:
	if _installed.is_empty():
		return false
	var last: String = _installed.pop_back()
	# cascade: remove anything that depends on the removed part
	var changed := true
	while changed:
		changed = false
		for k in DEPENDS.keys():
			if _installed.has(k) and not _installed.has(DEPENDS[k]):
				_installed.erase(k)
				changed = true
	_selected = ""
	_armed = ""
	_completed = false
	_refresh_all()
	progress_changed.emit(progress())
	return last != ""


func reset_all() -> void:
	_installed.clear()
	_armed = ""
	_selected = ""
	_errors.clear()
	_completed = false
	_contract.reset()
	_set_explode(false)
	if _flipped:
		flip_case()
	_refresh_all()
	progress_changed.emit(progress())


func arm_part(id: String) -> void:
	if _installed.has(id) or _slot_def(id).is_empty():
		return
	if _armed == id:
		install_part(id)
		return
	_armed = id
	_selected = ""
	_refresh_all()


func progress() -> float:
	return float(_installed.size()) / float(TRAY_ORDER.size())


func installed_parts() -> Array:
	return _installed.duplicate()


func _on_lesson_completed(lesson_id: String, evidence: Dictionary) -> void:
	_completed = true
	var store: Node = _autoload("AppStore")
	if store != null and store.has_method("record_completion"):
		store.call("record_completion", "hardware", lesson_id, evidence)


func _autoload(n: String) -> Node:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		return (loop as SceneTree).root.get_node_or_null(n)
	return null


func _animate_install(id: String) -> void:
	var part: Node3D = _slot_nodes[id]["part"]
	part.scale = Vector3.ONE * 0.6
	var d := _dur(0.38)
	if d <= 0.0 or not is_inside_tree():
		part.scale = Vector3.ONE
		return
	var tw := create_tween()
	tw.tween_property(part, "scale", Vector3.ONE, d).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


# ------------------------------------------------------------------ flip / labels / explode
func is_flipped() -> bool:
	return _flipped


func flip_case() -> void:
	_flipped = not _flipped
	_selected = ""
	var target: float = PI if _flipped else 0.0
	if _flip_tween != null and _flip_tween.is_valid():
		_flip_tween.kill()
	var d := _dur(0.7)
	if d <= 0.0 or not is_inside_tree():
		_pivot.rotation.y = target
	else:
		_flip_tween = create_tween()
		_flip_tween.tween_property(_pivot, "rotation:y", target, d).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN_OUT)
	_refresh_all()


func labels_visible() -> bool:
	return _labels_on


func set_labels_visible(on: bool) -> void:
	_labels_on = on
	_refresh_all()


func is_exploded() -> bool:
	return _explode_on


func _set_explode(on: bool) -> void:
	_explode_on = on
	if _explode_tween != null and _explode_tween.is_valid():
		_explode_tween.kill()
	var target := 1.0 if on else 0.0
	var d := _dur(0.6)
	if d <= 0.0 or not is_inside_tree():
		_explode = target
		_apply_explode()
		return
	_explode_tween = create_tween()
	_explode_tween.tween_method(func(v: float) -> void:
		_explode = v
		_apply_explode(), _explode, target, d).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN_OUT)


func set_mode(mode_id: String) -> void:
	for m in MODES:
		if m["id"] == mode_id:
			_mode = mode_id
			_refresh_all()
			return


func get_mode() -> String:
	return _mode


# ------------------------------------------------------------------ errors
func _raise_error(code: String, message: String) -> void:
	_errors.append(message)
	if _errors.size() > 4:
		_errors.pop_front()
	_error_serial += 1
	var serial := _error_serial
	_populate_errors()
	_error_panel.visible = true
	error_raised.emit(code, message)
	if is_inside_tree() and not _error_pinned:
		var tw := create_tween()
		tw.tween_interval(6.0)
		tw.tween_callback(func() -> void:
			if serial == _error_serial and not _error_pinned and _error_panel != null:
				_error_panel.visible = false)


func error_panel_visible() -> bool:
	return _error_panel != null and _error_panel.visible


func _toggle_error_panel() -> void:
	_error_pinned = not _error_panel.visible
	_error_panel.visible = not _error_panel.visible
	_populate_errors()


func _populate_errors() -> void:
	if _error_list == null:
		return
	for c in _error_list.get_children():
		_error_list.remove_child(c)
		c.queue_free()
	var tk := _tk()
	if _errors.is_empty():
		var l0 := UI.make_label("暂无报错，装配一切正常。", "caption", tk)
		_error_list.add_child(l0)
		return
	for e in _errors:
		var l := UI.make_label(String(e), "body", tk)
		l.custom_minimum_size = Vector2(260, 0)
		_error_list.add_child(l)


# ------------------------------------------------------------------ UI build
func _clear(node: Node) -> void:
	for c in node.get_children():
		node.remove_child(c)
		c.queue_free()


func _pill_style(kind: String = "glass") -> StyleBoxFlat:
	var sb := UI.make_style(kind, _tk()) as StyleBoxFlat
	sb.set_corner_radius_all(999)
	sb.set_content_margin_all(6)
	sb.shadow_size = 14
	sb.shadow_color = _tk()["shadow_soft"] as Color
	sb.shadow_offset = Vector2(0, 4)
	return sb


func _rebuild_ui() -> void:
	var tk := _tk()
	_clear(_back_layer)
	var bd := ColorRect.new()
	bd.name = "Backdrop"
	bd.color = tk["bg"] as Color
	bd.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bd.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_back_layer.add_child(bd)
	var glow := TextureRect.new()
	glow.name = "BackdropGlow"
	glow.mouse_filter = Control.MOUSE_FILTER_IGNORE
	glow.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	glow.stretch_mode = TextureRect.STRETCH_SCALE
	var gr := Gradient.new()
	gr.set_color(0, Color(tk["surface"] as Color, 0.85))
	gr.set_color(1, Color(tk["bg"] as Color, 0.0))
	var gt := GradientTexture2D.new()
	gt.gradient = gr
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.52)
	gt.fill_to = Vector2(1.0, 0.52)
	gt.width = 256
	gt.height = 256
	glow.texture = gt
	_back_layer.add_child(glow)
	_clear(_ui_layer)
	_mode_buttons.clear()
	_tray_buttons.clear()

	# --- floating pill mode bar
	var bar := PanelContainer.new()
	bar.name = "ModeBar"
	bar.add_theme_stylebox_override("panel", _pill_style())
	bar.anchor_left = 0.5
	bar.anchor_right = 0.5
	bar.offset_top = 14
	bar.grow_horizontal = Control.GROW_DIRECTION_BOTH
	var bh := HBoxContainer.new()
	bh.add_theme_constant_override("separation", 4)
	bar.add_child(bh)
	for m in MODES:
		var b := UI.make_button(m["label"], Vector2(116, 44), "primary" if m["id"] == _mode else "ghost", tk)
		b.name = "Mode_" + String(m["id"])
		b.add_theme_stylebox_override("normal", _pill_variant(b, "normal", m["id"] == _mode))
		b.pressed.connect(set_mode.bind(m["id"]))
		bh.add_child(b)
		_mode_buttons[m["id"]] = b
	_ui_layer.add_child(bar)

	# --- quick actions
	var qa := VBoxContainer.new()
	qa.name = "QuickActions"
	qa.anchor_left = 0.0
	qa.anchor_right = 0.0
	qa.anchor_top = 0.15
	qa.anchor_bottom = 0.15
	qa.offset_left = 16
	qa.add_theme_constant_override("separation", 10)
	_btn_flip = UI.make_button("翻转机箱", Vector2(148, 48), "secondary", tk)
	_btn_flip.name = "FlipCaseBtn"
	_btn_flip.pressed.connect(flip_case)
	_btn_labels = UI.make_button("配件标签：开", Vector2(148, 48), "secondary", tk)
	_btn_labels.name = "LabelsToggleBtn"
	_btn_labels.pressed.connect(func() -> void: set_labels_visible(not _labels_on))
	_btn_undo = UI.make_button("撤销", Vector2(148, 48), "secondary", tk)
	_btn_undo.name = "UndoBtn"
	_btn_undo.pressed.connect(undo_last)
	_btn_reset = UI.make_button("重置", Vector2(148, 48), "ghost", tk)
	_btn_reset.name = "ResetBtn"
	_btn_reset.pressed.connect(reset_all)
	for b2 in [_btn_flip, _btn_labels, _btn_undo, _btn_reset]:
		qa.add_child(b2)
	_ui_layer.add_child(qa)

	# --- info card (right)
	_info_card = PanelContainer.new()
	_info_card.name = "InfoCard"
	_info_card.add_theme_stylebox_override("panel", UI.make_style("glass", tk))
	_info_card.anchor_left = 1.0
	_info_card.anchor_right = 1.0
	_info_card.anchor_top = 0.0
	_info_card.anchor_bottom = 0.0
	_info_card.offset_top = 84
	_info_card.offset_right = -16
	_info_card.offset_left = -16 - 260
	_info_card.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	var iv := VBoxContainer.new()
	iv.add_theme_constant_override("separation", 6)
	_info_title = UI.make_label("", "section", tk)
	_info_body = UI.make_label("", "body", tk)
	_info_body.custom_minimum_size = Vector2(250, 0)
	iv.add_child(_info_title)
	iv.add_child(_info_body)
	_info_card.add_child(iv)
	_ui_layer.add_child(_info_card)

	# --- error panel (toast card, hidden by default)
	_error_panel = PanelContainer.new()
	_error_panel.name = "ErrorPanel"
	var esb := UI.make_style("card", tk) as StyleBoxFlat
	esb.border_color = tk["danger"] as Color
	esb.set_border_width_all(1)
	esb.border_color = Color(tk["danger"] as Color, 0.55)
	esb.set_corner_radius_all(18)
	esb.shadow_size = 18
	esb.shadow_color = tk["shadow_soft"] as Color
	esb.shadow_offset = Vector2(0, 6)
	_error_panel.add_theme_stylebox_override("panel", esb)
	_error_panel.anchor_left = 0.0
	_error_panel.anchor_right = 0.0
	_error_panel.anchor_top = 0.62
	_error_panel.anchor_bottom = 0.62
	_error_panel.offset_left = 16
	_error_panel.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_error_panel.visible = false
	var ev := VBoxContainer.new()
	ev.name = "ErrorVBox"
	ev.add_theme_constant_override("separation", 8)
	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 8)
	head.add_child(UI.make_icon_badge("cross", "danger", tk, 44))
	var ht := UI.make_label("装配报错", "section", tk)
	ht.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	ht.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	head.add_child(ht)
	var close := UI.make_button("收起", Vector2(64, 44), "ghost", tk)
	close.name = "ErrorCloseBtn"
	close.pressed.connect(func() -> void:
		_error_pinned = false
		_error_panel.visible = false)
	head.add_child(close)
	ev.add_child(head)
	_error_list = VBoxContainer.new()
	_error_list.add_theme_constant_override("separation", 6)
	ev.add_child(_error_list)
	var ai := UI.make_button("AI 解释", Vector2(112, 44), "secondary", tk)
	ai.name = "AiExplainBtn"
	ai.pressed.connect(func() -> void:
		ai_explain_requested.emit(String(_errors.back()) if not _errors.is_empty() else ""))
	ev.add_child(ai)
	_error_panel.add_child(ev)
	_ui_layer.add_child(_error_panel)
	_populate_errors()

	# --- standalone bottom tray (hidden when a shell provides its own)
	_tray = PanelContainer.new()
	_tray.name = "BottomTray"
	_tray.add_theme_stylebox_override("panel", _pill_style())
	_tray.anchor_left = 0.5
	_tray.anchor_right = 0.5
	_tray.anchor_top = 1.0
	_tray.anchor_bottom = 1.0
	_tray.offset_bottom = -14
	_tray.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_tray.grow_vertical = Control.GROW_DIRECTION_BEGIN
	var tv := VBoxContainer.new()
	tv.add_theme_constant_override("separation", 6)
	var th := HBoxContainer.new()
	th.name = "TrayRow"
	th.add_theme_constant_override("separation", 4)
	for id in TRAY_ORDER:
		var tb := UI.make_button(_display_name(id), Vector2(84, 48), "ghost", tk)
		tb.name = "Tray_" + String(id)
		tb.pressed.connect(arm_part.bind(id))
		th.add_child(tb)
		_tray_buttons[id] = tb
	tv.add_child(th)
	var pr := HBoxContainer.new()
	pr.add_theme_constant_override("separation", 10)
	_progress = ProgressBar.new()
	_progress.name = "Progress"
	_progress.show_percentage = false
	_progress.custom_minimum_size = Vector2(0, 8)
	_progress.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_progress.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_progress.add_theme_stylebox_override("background", UI.make_style("progress_bg", tk))
	_progress.add_theme_stylebox_override("fill", UI.make_style("progress_fill", tk))
	_progress_label = UI.make_label("0 / 8", "caption", tk)
	pr.add_child(_progress)
	pr.add_child(_progress_label)
	tv.add_child(pr)
	_tray.add_child(tv)
	_ui_layer.add_child(_tray)
	_tray.visible = not _shell_provides_tray()

	_rebuild_labels()


func _pill_variant(_b: Button, _which: String, active: bool) -> StyleBox:
	var sb := UI.make_style("primary_normal" if active else "ghost_normal", _tk()) as StyleBoxFlat
	sb.set_corner_radius_all(999)
	return sb


func _rebuild_labels() -> void:
	_clear(_labels_overlay)
	_labels.clear()
	var tk := _tk()
	var all: Array = []
	for s in _slots:
		all.append(s["id"])
	for r in _rear:
		all.append(r["id"])
	for id in all:
		var l := Label.new()
		l.name = "Label_" + String(id)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		l.add_theme_font_size_override("font_size", 14)
		l.add_theme_color_override("font_color", tk["ink"] as Color)
		var sb := UI.make_style("tooltip", tk) as StyleBoxFlat
		sb.set_corner_radius_all(999)
		sb.content_margin_left = 10
		sb.content_margin_right = 10
		sb.content_margin_top = 3
		sb.content_margin_bottom = 3
		l.add_theme_stylebox_override("normal", sb)
		_labels_overlay.add_child(l)
		_labels[id] = l


# ------------------------------------------------------------------ refresh
func _refresh_all() -> void:
	if _btn_labels == null:
		return
	_btn_labels.text = "配件标签：" + ("开" if _labels_on else "关")
	_btn_flip.text = "翻转机箱（背面）" if not _flipped else "翻转机箱（正面）"
	_btn_undo.disabled = _installed.is_empty()
	var tk := _tk()
	for id in _mode_buttons.keys():
		var b: Button = _mode_buttons[id]
		UI.style_button(b, "primary" if id == _mode else "ghost", tk)
		b.add_theme_stylebox_override("normal", _pill_variant(b, "normal", id == _mode))
	for id in _tray_buttons.keys():
		var tb: Button = _tray_buttons[id]
		var done := _installed.has(id)
		tb.text = ("✓ " if done else "") + _display_name(id)
		tb.disabled = done
		if not done:
			UI.style_button(tb, "primary" if id == _armed else "ghost", tk)
			tb.add_theme_stylebox_override("normal", _pill_variant(tb, "normal", id == _armed))
	_progress.value = progress() * 100.0
	_progress_label.text = "%d / %d" % [_installed.size(), TRAY_ORDER.size()]
	_update_info()
	_refresh_ghosts()
	_push_shell()


func _update_info() -> void:
	if _info_title == null:
		return
	_info_card.visible = _explain_on
	if _completed:
		_info_title.text = "整机装配完成"
		_info_body.text = "全部 8 类部件已按正确顺序安装，进度已记录。可以试试爆炸图或翻转查看背面接口。"
		return
	if _armed != "":
		_info_title.text = "放置：" + _display_name(_armed)
		_info_body.text = "点击发光的目标槽位完成安装，或再点一次该部件快速安装。"
		return
	var id := _selected
	if id != "":
		_info_title.text = _display_name(id)
		var d := _slot_def(id)
		if not d.is_empty():
			_info_body.text = String(d["desc"]) + ("\n\n状态：已安装" if _installed.has(id) else "\n\n状态：未安装")
		else:
			for r in _rear:
				if r["id"] == id:
					_info_body.text = String(r["desc"])
		return
	match _mode:
		"basic":
			_info_title.text = "基础 4 课"
			_info_body.text = "按顺序装机：机箱 → 主板 → CPU → 散热器 → 内存 → 显卡 → 固态 → 电源。选择底部部件，再点发光槽位。"
		"free":
			_info_title.text = "自由练习"
			_info_body.text = "任意顺序尝试，装错或缺少前置部件时会弹出报错卡片，不影响进度。"
		_:
			_info_title.text = "进阶工坊"
			_info_body.text = "拖拽旋转、滚轮缩放。打开爆炸图查看各部件层级，翻转机箱认识背面接口。"


func _process(_delta: float) -> void:
	if _cam == null or _labels.is_empty():
		return
	for id in _labels.keys():
		var l: Label = _labels[id]
		var show := _labels_on
		var wp := Vector3.ZERO
		var is_rear: bool = String(id).begins_with("rear_")
		if is_rear:
			show = show and _flipped
			wp = (_rear_nodes[id]["node"] as Node3D).global_position + Vector3(0, 0.22, 0)
		else:
			show = show and not _flipped
			var root: Node3D = _slot_nodes[id]["root"]
			wp = root.to_global(_slot_def(id)["anchor"])
		if show and _cam.is_position_behind(wp):
			show = false
		l.visible = show
		if show:
			l.text = ("✓ " if _installed.has(id) else "") + _display_name(id)
			var sz := l.get_combined_minimum_size()
			l.size = sz
			l.position = _cam.unproject_position(wp) - Vector2(sz.x * 0.5, sz.y + 6)


# ------------------------------------------------------------------ shell binding
func _shell_provides_tray() -> bool:
	return _shell != null and is_instance_valid(_shell) and _shell.has_method("set_tray_items")


func rail_items() -> Array:
	var out: Array = []
	for r in RAIL_ITEMS:
		var d: Dictionary = (r as Dictionary).duplicate()
		var rid := String(r["id"])
		var act := _rail_active(rid)
		d["num"] = String(r["key"])
		d["active"] = act
		d["toggle"] = rid in ["explain", "labels", "errors", "explode"]
		d["on"] = act
		d["important"] = rid in ["explain", "labels", "explode"]
		out.append(d)
	return out


func tray_items() -> Array:
	var out: Array = []
	for id in TRAY_ORDER:
		var inst := _installed.has(id)
		out.append({
			"id": id,
			"label": _display_name(id),
			"name": ("✓ " if inst else "") + _display_name(id),
			"installed": inst,
			"armed": id == _armed,
		})
	return out


func _rail_active(id: String) -> bool:
	match id:
		"explain":
			return _explain_on
		"free":
			return _mode == "free"
		"labels":
			return _labels_on
		"learn":
			return _mode == "basic"
		"explode":
			return _explode_on
		"errors":
			return error_panel_visible()
	return false


func handle_rail(id: String) -> void:
	match id:
		"explain":
			_explain_on = not _explain_on
		"free":
			set_mode("free")
		"labels":
			set_labels_visible(not _labels_on)
		"learn":
			set_mode("basic")
		"overview":
			_overview()
		"errors":
			if _error_panel != null:
				_toggle_error_panel()
		"explode":
			_set_explode(not _explode_on)
	_refresh_all()


func handle_tray(_slot_index: int, item_data: Dictionary) -> void:
	var id: String = String(item_data.get("id", ""))
	if id != "":
		arm_part(id)


func _on_tray_item_pressed(id: String) -> void:
	arm_part(id)


func _on_shell_hint_requested() -> void:
	if not _explain_on:
		_explain_on = true
		_update_info()
	if _shell != null and is_instance_valid(_shell) and _shell.has_method("show_hint_toast"):
		var next_id := ""
		for id in TRAY_ORDER:
			if not _installed.has(id):
				next_id = id
				break
		var msg := "全部 8 类配件已安装完成，可尝试爆炸图或翻转背面！" if next_id == "" else "提示：建议按顺序安装「%s」（底部选配件后点击高亮槽位）。" % _display_name(next_id)
		_shell.call("show_hint_toast", msg)


func _on_shell_progress_scrubbed(new_value: float) -> void:
	var v := clampf(new_value, 0.0, 1.0)
	if _explode_tween != null and _explode_tween.is_valid():
		_explode_tween.kill()
	_explode = v
	_explode_on = v > 0.05
	_apply_explode()
	_refresh_ghosts()


func _overview() -> void:
	_selected = ""
	_armed = ""
	if _flipped:
		flip_case()
	var d := _dur(0.5)
	if d <= 0.0 or not is_inside_tree():
		_orbit.rotation = Vector3(-0.12, 0.38, 0.0)
		_cam.position.z = 8.4
	else:
		var tw := create_tween().set_parallel(true)
		tw.tween_property(_orbit, "rotation", Vector3(-0.12, 0.38, 0.0), d).set_trans(Tween.TRANS_CUBIC)
		tw.tween_property(_cam, "position:z", 8.4, d).set_trans(Tween.TRANS_CUBIC)


func bind_shell(shell: Node) -> void:
	if shell == null or not is_instance_valid(shell):
		return
	_shell = shell
	if shell.has_signal("rail_item_selected") and not shell.is_connected("rail_item_selected", handle_rail):
		shell.connect("rail_item_selected", handle_rail)
	if shell.has_signal("rail_item_pressed") and not shell.is_connected("rail_item_pressed", handle_rail):
		shell.connect("rail_item_pressed", handle_rail)
	if shell.has_signal("tray_slot_selected") and not shell.is_connected("tray_slot_selected", handle_tray):
		shell.connect("tray_slot_selected", handle_tray)
	if shell.has_signal("tray_item_pressed") and not shell.is_connected("tray_item_pressed", _on_tray_item_pressed):
		shell.connect("tray_item_pressed", _on_tray_item_pressed)
	if shell.has_signal("hint_requested") and not shell.is_connected("hint_requested", _on_shell_hint_requested):
		shell.connect("hint_requested", _on_shell_hint_requested)
	if shell.has_signal("progress_scrubbed") and not shell.is_connected("progress_scrubbed", _on_shell_progress_scrubbed):
		shell.connect("progress_scrubbed", _on_shell_progress_scrubbed)
	if _tray != null:
		_tray.visible = not _shell_provides_tray()
	_push_shell()


func unbind_shell() -> void:
	if _shell != null and is_instance_valid(_shell):
		if _shell.has_signal("rail_item_selected") and _shell.is_connected("rail_item_selected", handle_rail):
			_shell.disconnect("rail_item_selected", handle_rail)
		if _shell.has_signal("rail_item_pressed") and _shell.is_connected("rail_item_pressed", handle_rail):
			_shell.disconnect("rail_item_pressed", handle_rail)
		if _shell.has_signal("tray_slot_selected") and _shell.is_connected("tray_slot_selected", handle_tray):
			_shell.disconnect("tray_slot_selected", handle_tray)
		if _shell.has_signal("tray_item_pressed") and _shell.is_connected("tray_item_pressed", _on_tray_item_pressed):
			_shell.disconnect("tray_item_pressed", _on_tray_item_pressed)
		if _shell.has_signal("hint_requested") and _shell.is_connected("hint_requested", _on_shell_hint_requested):
			_shell.disconnect("hint_requested", _on_shell_hint_requested)
		if _shell.has_signal("progress_scrubbed") and _shell.is_connected("progress_scrubbed", _on_shell_progress_scrubbed):
			_shell.disconnect("progress_scrubbed", _on_shell_progress_scrubbed)
	_shell = null
	if _tray != null:
		_tray.visible = true


func _push_shell() -> void:
	if _shell == null or not is_instance_valid(_shell):
		return
	var typed_rail: Array[Dictionary] = []
	for x in rail_items():
		typed_rail.append(x as Dictionary)
	var typed_tray: Array[Dictionary] = []
	for y in tray_items():
		typed_tray.append(y as Dictionary)
	if _shell.has_method("set_rail_items"):
		var active_id := "free" if _mode == "free" else ("learn" if _mode == "basic" else "")
		if _shell.get_method_argument_count(&"set_rail_items") >= 2:
			_shell.call("set_rail_items", typed_rail, active_id)
		else:
			_shell.call("set_rail_items", typed_rail)
	if _shell.has_method("set_tray_items"):
		if _shell.get_method_argument_count(&"set_tray_items") >= 2:
			_shell.call("set_tray_items", typed_tray, _armed)
		else:
			_shell.call("set_tray_items", typed_tray)
	if _shell.has_method("set_tray_visible"):
		_shell.call("set_tray_visible", true)
	if _shell.has_method("set_progress"):
		if _shell.get_method_argument_count(&"set_progress") >= 4:
			var scrubbable := _explode_on or _mode == "advanced"
			var hint_txt := "拖动进度条预览爆炸图" if scrubbable else "提示：选择底部配件并点击发光槽位"
			var ch_txt := "硬件 · " + ("进阶工坊" if _mode == "advanced" else ("自由练习" if _mode == "free" else "基础 4 课"))
			_shell.call("set_progress", progress(), hint_txt, ch_txt, scrubbable)
		else:
			_shell.call("set_progress", progress())
