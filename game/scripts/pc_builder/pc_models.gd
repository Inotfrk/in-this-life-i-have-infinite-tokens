class_name PcModels
extends RefCounted
## 程序化几何（对应 .migrate-src/pc/models.js）：按真实比例把每个部件搭出来（单位：厘米）。
##
## 三条约定：
## 1. 局部原点 = 安装基准点（见 pc_layout.gd 的 MOUNTS / mount_point），摆到机箱里只需要定位 + 绕 X 轴转；
## 2. 模型直接按「装好以后的世界朝向」写：-X 朝玻璃侧板、+Y 朝上、+Z 朝前面板；
## 3. 想换成真模型（GLB）时，保持 make_part 返回 Node3D、原点在同一位置即可，其余代码不用动。

const CASE := PcLayout.CASE
const BOARD := PcLayout.BOARD
const BF := PcLayout.BOARD_FEATURES

# ---------------------------------------------------------------- 材质

static func hex_color(hex: int) -> Color:
	return Color(
		float((hex >> 16) & 0xFF) / 255.0,
		float((hex >> 8) & 0xFF) / 255.0,
		float(hex & 0xFF) / 255.0)

## 材质工厂：原型用的是 three.js 的 MeshStandardMaterial（金属 / 塑料 / 玻璃 / 自发光），
## 这里用等价的 StandardMaterial3D；按颜色缓存，减少状态切换。
## TODO: 想走项目统一的卡通分色时，把这两个函数换成 Toon.material（headless 下该 shader 编译会报错，
##       所以迁移版先用 PBR 材质，观感也更接近原型的 PBR 渲染）。
static var _mat_cache: Dictionary = {}

static func metal(color: Color) -> Material:
	var key := "metal|" + color.to_html()
	if _mat_cache.has(key):
		return _mat_cache[key]
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.metallic = 0.35
	m.roughness = 0.58
	m.metallic_specular = 0.3
	_mat_cache[key] = m
	return m

static func plastic(color: Color, rough: float = 0.62) -> Material:
	var key := "plastic|%.2f|" % rough + color.to_html()
	if _mat_cache.has(key):
		return _mat_cache[key]
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.metallic = 0.05
	m.roughness = rough
	_mat_cache[key] = m
	return m

static func glow(color: Color, energy: float = 1.4) -> Material:
	return Toon.glow(color, energy)

## 玻璃：薄薄一层 + 一点点高光。边缘光（rim）会把整块玻璃糊亮，这里自己配。
static func glass(color: Color = Color("#9fb4c7"), alpha: float = 0.06) -> Material:
	var key := "glass|%.3f|" % alpha + color.to_html()
	if _mat_cache.has(key):
		return _mat_cache[key]
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(color.r, color.g, color.b, alpha)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_PER_PIXEL
	m.cull_mode = BaseMaterial3D.CULL_BACK
	m.metallic = 0.0
	m.roughness = 0.18
	m.metallic_specular = 0.12
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	_mat_cache[key] = m
	return m

# ---------------------------------------------------------------- 通用件

## 线框盒：12 根细条，用来画机箱轮廓与插槽幽灵框（Godot 没有 EdgesGeometry）
static func wire_box(parent: Node3D, size: Vector3, mat: Material, pos: Vector3 = Vector3.ZERO,
		thickness: float = 0.18) -> Node3D:
	var g := MeshKit.group(parent, "Wire", pos)
	var hx := size.x * 0.5
	var hy := size.y * 0.5
	var hz := size.z * 0.5
	var t := thickness
	for sy in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			MeshKit.box(g, Vector3(size.x, t, t), mat, Vector3(0, sy * hy, sz * hz))
		for sx in [-1.0, 1.0]:
			MeshKit.box(g, Vector3(t, size.y, t), mat, Vector3(sx * hx, 0, sy * hz))
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			MeshKit.box(g, Vector3(t, t, size.z), mat, Vector3(sx * hx, sz * hz, 0))
	# 12 根细条烘成一张网格：轮廓线只占一次 draw call，也不参与投影
	MeshKit.merge_static(g)
	for child in g.get_children():
		(child as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return g

## 一把风扇：外框 + 轮毂 + 七片扇叶。axis 是扇叶的转轴方向：'x' 风沿 X 吹，'y' 朝上，'z' 朝前。
static func fan(parent: Node3D, radius: float, thickness: float = 2.5, axis: String = "z",
		frame: Color = Color("#1b1b1f"), blade: Color = Color("#2a2a30"),
		hub: Color = Color("#3f3f46")) -> Node3D:
	# 先在「转轴 = +Z」的局部坐标里搭好，最后整体转到目标朝向
	var g := MeshKit.group(parent, "Fan")
	var frame_mat := plastic(frame, 0.75)
	var blade_mat := plastic(blade, 0.5)
	var hub_mat := plastic(hub, 0.4)
	var side := radius * 2.0 + 0.5

	# 方形外框（四根窄条）
	MeshKit.box(g, Vector3(side, 0.5, thickness), frame_mat, Vector3(0, radius, 0))
	MeshKit.box(g, Vector3(side, 0.5, thickness), frame_mat, Vector3(0, -radius, 0))
	MeshKit.box(g, Vector3(0.5, side, thickness), frame_mat, Vector3(radius, 0, 0))
	MeshKit.box(g, Vector3(0.5, side, thickness), frame_mat, Vector3(-radius, 0, 0))
	# 外圈 + 轮毂
	MeshKit.ring(g, radius * 0.96, 0.12, frame_mat, Vector3.ZERO, Vector3(90, 0, 0), 14)
	MeshKit.cylinder(g, radius * 0.27, thickness * 1.02, hub_mat, Vector3.ZERO, Vector3(90, 0, 0), 16)

	# 七片扇叶：绕轴均分，各自带迎风角
	for i in 7:
		var pivot := MeshKit.group(g, "Blade%d" % i, Vector3.ZERO, Vector3(0, 0, 360.0 * float(i) / 7.0))
		MeshKit.box(pivot, Vector3(radius * 0.62, radius * 0.5, 0.045), blade_mat,
			Vector3(radius * 0.58, 0, 0), Vector3(24.0, 0, 0))

	if axis == "x":
		g.rotation_degrees.y = 90.0
	elif axis == "y":
		g.rotation_degrees.x = 90.0
	return g

# ---------------------------------------------------------------- 机箱

static func make_case(part: Dictionary = {}) -> Node3D:
	var g := MeshKit.group(null, "case")
	var w := float(CASE["width"])
	var h := float(CASE["height"])
	var d := float(CASE["depth"])
	var shell := plastic(Color("#22262c"), 0.55)
	var frame_mat := metal(Color("#4c535c"))
	var glass_mat := glass(Color("#9fb4c7"), 0.09)
	var mesh_mat := plastic(Color("#15181c"), 0.9)

	# 底板 / 顶盖
	MeshKit.box(g, Vector3(w, 0.8, d), shell, Vector3(0, 0.4, 0))
	MeshKit.box(g, Vector3(w, 0.5, d), mesh_mat, Vector3(0, h - 0.25, 0))   # 顶盖防尘网
	# 左侧玻璃 + 前面玻璃（海景房）
	MeshKit.box(g, Vector3(0.35, h - 1.4, d - 1.2), glass_mat, Vector3(-w / 2.0 + 0.175, h / 2.0, 0))
	MeshKit.box(g, Vector3(w - 1.2, h - 1.4, 0.35), glass_mat, Vector3(0, h / 2.0, d / 2.0 - 0.175))
	# 右侧钢板（电源仓外面）与背板
	MeshKit.box(g, Vector3(0.25, h - 1.4, d - 1.2), shell, Vector3(w / 2.0 - 0.125, h / 2.0, 0))
	MeshKit.box(g, Vector3(w, h - 1.4, 0.4), shell, Vector3(0, h / 2.0, -d / 2.0 + 0.2))

	# 玻璃四周的金属边框，暗场里能看出轮廓
	var frames := [
		[-w / 2.0 + 0.175, h / 2.0, -d / 2.0 + 0.9, 0.5, h - 1.0, 1.8],
		[-w / 2.0 + 0.175, h / 2.0, d / 2.0 - 0.9, 0.5, h - 1.0, 1.8],
		[-w / 2.0 + 0.175, h - 0.9, 0.0, 0.5, 1.8, d - 2.0],
		[-w / 2.0 + 0.175, 0.9, 0.0, 0.5, 1.8, d - 2.0],
	]
	for f in frames:
		MeshKit.box(g, Vector3(f[3], f[4], f[5]), frame_mat, Vector3(f[0], f[1], f[2]))

	# 主板托盘：半透明（X 光视角），否则双仓机箱根本看不到右边的电源
	var tray_mat := glass(Color("#1a1f25"), 0.3)
	MeshKit.box(g, Vector3(0.2, h - 6.0, d - 6.0), tray_mat,
		Vector3(float(CASE["x_tray"]) + 0.1, h / 2.0 - 0.5, -2.0))
	# 托盘上的走线孔
	var grommet := plastic(Color("#0e1013"), 0.9)
	for z in [-16.0, -3.0, 8.0]:
		MeshKit.box(g, Vector3(0.6, 5.0, 3.0), grommet,
			Vector3(float(CASE["x_tray"]) + 0.1, h / 2.0 - 3.0, z))
	# 主板铜柱
	var standoff_mat := metal(Color("#b08d57"))
	var standoffs := [
		[float(BOARD["y0"]) + 1.2, float(BOARD["z0"]) + 1.2],
		[float(BOARD["y0"]) + 1.2, float(BOARD["z1"]) - 1.4],
		[float(BOARD["y1"]) - 3.0, float(BOARD["z0"]) + 1.2],
		[float(BOARD["y1"]) - 3.0, float(BOARD["z1"]) - 1.4],
		[float(BOARD["y0"]) + 14.0, float(BOARD["z0"]) + 1.2],
	]
	for s in standoffs:
		MeshKit.cylinder(g, 0.3, float(CASE["standoff"]), standoff_mat,
			Vector3(float(CASE["x_tray"]) - float(CASE["standoff"]) / 2.0, s[0], s[1]),
			Vector3(0, 0, 90), 10)

	# 背板开孔：后置 I/O、PCIe 挡板
	var cover := metal(Color("#353a41"))
	var io: Dictionary = BF["io"]
	MeshKit.box(g, Vector3(0.3, float(io["height"]) + 0.6, float(io["width"]) + 0.6),
		plastic(Color("#0b0d10"), 0.8), Vector3(float(CASE["x_tray"]) + 0.15, io["y"], io["z"]))
	# 七条 PCIe 挡板（第一条装显卡的位置留空由显卡自己带）
	var pcie0: Dictionary = BF["pcie"][0]
	for i in 7:
		var y := float(pcie0["y"]) - float(i) * 2.03
		MeshKit.box(g, Vector3(0.35, 1.7, 12.0), cover, Vector3(float(CASE["x_tray"]) + 0.2, y, -14.0))
	# 后置 120mm 排风扇 + 顶部三把、底部三把
	var rear := fan(g, 5.4, 2.2, "z")
	rear.position = Vector3(-5.0, 41.0, -21.4)
	for z in [-13.0, 0.0, 13.0]:
		var top := fan(g, 5.6, 2.4, "y")
		top.position = Vector3(-3.0, 44.0, z)
		var bottom := fan(g, 5.6, 2.4, "y")
		bottom.position = Vector3(-3.0, 2.0, z)

	# 脚垫
	for x in [-w / 2.0 + 1.6, w / 2.0 - 1.6]:
		for z in [-d / 2.0 + 1.6, d / 2.0 - 1.6]:
			MeshKit.cylinder(g, 0.85, 0.8, plastic(Color("#0a0b0d"), 0.9), Vector3(x, -0.4, z), Vector3.ZERO, 12)

	# 外壳轮廓线
	wire_box(g, Vector3(w, h, d), Toon.flat(Color(0.5, 0.55, 0.6, 0.5), true, true), Vector3(0, h / 2.0, 0), 0.12)

	# 电源仓（右侧）的通风网
	MeshKit.box(g, Vector3(0.15, 20.0, 26.0), plastic(Color("#0f1115"), 0.9),
		Vector3(w / 2.0 - 0.3, 12.0, -2.0))
	return g

# ---------------------------------------------------------------- 主板

static func _board_ly(y: float) -> float:
	return y - float(BOARD["y0"]) - float(BOARD["height"]) / 2.0

static func _board_lz(z: float) -> float:
	return z - float(BOARD["z0"]) - float(BOARD["width"]) / 2.0

static func make_motherboard(part: Dictionary = {}) -> Node3D:
	var g := MeshKit.group(null, "motherboard")
	var pcb_mat := plastic(Color("#1d3a2a"), 0.82)
	var slot_mat := plastic(Color("#22282f"), 0.72)
	var metal_mat := metal(Color("#a8afb8"))
	var silk_mat := plastic(Color("#cfd6cf"), 0.8)

	# PCB + 边缘丝印
	MeshKit.box(g, Vector3(0.16, float(BOARD["height"]), float(BOARD["width"])), pcb_mat, Vector3(-0.08, 0, 0))
	# 丝印框线
	for spec in [[12.0, 8.0, 14.0], [-11.0, 6.0, 10.0], [4.0, -9.0, 6.0]]:
		MeshKit.box(g, Vector3(0.02, 0.08, spec[2]), silk_mat, Vector3(-0.17, spec[0], spec[1]))
		MeshKit.box(g, Vector3(0.02, spec[2], 0.08), silk_mat, Vector3(-0.17, spec[0], spec[1]))

	var socket: Dictionary = BF["socket"]
	# 供电相位的固态电容（插座旁边一排）
	for i in 8:
		var y := _board_ly(float(socket["y"])) - 5.4
		var z := _board_lz(float(socket["z"])) - 4.0 + floorf(float(i) / 2.0) * 2.4
		MeshKit.cylinder(g, 0.32, 1.0, metal(Color("#9aa3ad")), Vector3(-0.7, y, z), Vector3(0, 0, 90), 10)
	# 插座底座 + 压扣
	MeshKit.box(g, Vector3(0.5, 5.2, 5.2), plastic(Color("#1f2937"), 0.7),
		Vector3(-0.4, _board_ly(float(socket["y"])), _board_lz(float(socket["z"]))))
	MeshKit.box(g, Vector3(0.12, 4.4, 4.4), metal(Color("#c8ccd2")),
		Vector3(-0.68, _board_ly(float(socket["y"])), _board_lz(float(socket["z"]))))
	MeshKit.box(g, Vector3(0.4, 0.5, 3.6), metal_mat,
		Vector3(-0.75, _board_ly(float(socket["y"])) + 2.6, _board_lz(float(socket["z"]))))

	# 四条内存插槽（含卡扣），只给两条装内存，但四条都画出来
	for z in BF["dimm"]["centers"]:
		var lz := _board_lz(float(z))
		MeshKit.box(g, Vector3(0.55, 13.3, 0.5), slot_mat,
			Vector3(-0.45, _board_ly(float(BOARD["y1"]) - 13.3 / 2.0), lz))
		MeshKit.box(g, Vector3(0.6, 0.5, 0.55), metal_mat,
			Vector3(-0.5, _board_ly(float(BOARD["y1"]) - 13.3) + 0.1, lz))
		MeshKit.box(g, Vector3(0.6, 0.5, 0.55), metal_mat, Vector3(-0.5, _board_ly(float(BOARD["y1"])) - 0.1, lz))

	# PCIe 插槽（第一条带金属加固）
	var pcie_list: Array = BF["pcie"]
	for i in pcie_list.size():
		var slot: Dictionary = pcie_list[i]
		var mat := metal(Color("#9aa3ad")) if i == 0 else slot_mat
		var y := _board_ly(float(slot["y"]))
		var z := _board_lz(float(slot["z"]) + float(slot["length"]) / 2.0)
		MeshKit.box(g, Vector3(0.7, 1.0, float(slot["length"])), mat, Vector3(-0.5, y, z))
		MeshKit.box(g, Vector3(0.9, 1.2, 1.4), slot_mat,
			Vector3(-0.55, y, _board_lz(float(slot["z"]) + float(slot["length"]) + 0.4)))

	# M.2 插槽 + 散热马甲
	var m2: Dictionary = BF["m2"]
	MeshKit.box(g, Vector3(0.55, 2.4, 1.0), slot_mat, Vector3(-0.45, _board_ly(float(m2["y"])), _board_lz(float(m2["z"]))))
	MeshKit.box(g, Vector3(0.9, 2.2, float(m2["length"])), metal(Color("#6b7280")),
		Vector3(-0.7, _board_ly(float(m2["y"])), _board_lz(float(m2["z"]) + float(m2["length"]) / 2.0 + 0.6)))

	# 芯片组散热片
	var chip: Dictionary = BF["chipset"]
	MeshKit.box(g, Vector3(1.6, 5.6, 6.0), metal(Color("#3a4250")),
		Vector3(-1.0, _board_ly(float(chip["y"])), _board_lz(float(chip["z"]))))
	MeshKit.box(g, Vector3(0.4, 4.0, 4.4), metal(Color("#596273")),
		Vector3(-1.7, _board_ly(float(chip["y"])), _board_lz(float(chip["z"]))))

	# VRM 散热片：插座上方和后方
	MeshKit.box(g, Vector3(1.1, 2.2, 9.0), metal(Color("#2f3742")),
		Vector3(-0.8, _board_ly(float(socket["y"])) + 3.6, _board_lz(float(socket["z"]))))
	MeshKit.box(g, Vector3(1.1, 6.0, 2.2), metal(Color("#2f3742")),
		Vector3(-0.8, _board_ly(float(socket["y"])) + 0.2, _board_lz(float(socket["z"])) - 3.6))

	# 后置 I/O 罩与接口
	var io: Dictionary = BF["io"]
	MeshKit.box(g, Vector3(0.9, float(io["height"]), float(io["width"])), metal(Color("#22282f")),
		Vector3(-0.55, _board_ly(float(io["y"])), _board_lz(float(io["z"]))))
	for i in 6:
		MeshKit.box(g, Vector3(0.5, 1.2, 1.4), metal(Color("#b08d57")),
			Vector3(-0.95, _board_ly(float(io["y"])) - 1.0 + float(i % 3) * 1.1,
				_board_lz(float(io["z"])) - 6.0 + floorf(float(i) / 3.0) * 2.0))

	# 24-pin / 8-pin 供电接口
	var atx: Dictionary = BF["atx24"]
	MeshKit.box(g, Vector3(1.2, 5.4, 2.2), plastic(Color("#0d1013"), 0.8),
		Vector3(-0.7, _board_ly(float(atx["y"])), _board_lz(float(atx["z"]))))
	var eps: Dictionary = BF["eps8"]
	MeshKit.box(g, Vector3(1.2, 2.4, 4.4), plastic(Color("#0d1013"), 0.8),
		Vector3(-0.7, _board_ly(float(eps["y"])), _board_lz(float(eps["z"]))))

	# 各种小接口：SATA、风扇针脚、前面板跳线
	for i in 4:
		MeshKit.box(g, Vector3(0.8, 1.2, 1.6), plastic(Color("#11151a"), 0.8),
			Vector3(-0.6, _board_ly(float(BOARD["y0"]) + 4.0), _board_lz(float(BOARD["z1"]) - 2.0 - float(i) * 2.0)))
	for spec in [[float(BOARD["y1"]) - 4.0, float(BOARD["z0"]) + 3.0], [float(BOARD["y0"]) + 2.0, float(BOARD["z1"]) - 6.0]]:
		MeshKit.box(g, Vector3(0.5, 0.5, 1.2), plastic(Color("#1a1f26"), 0.8),
			Vector3(-0.4, _board_ly(spec[0]), _board_lz(spec[1])))
	return g

# ---------------------------------------------------------------- CPU

static func make_cpu(part: Dictionary = {}) -> Node3D:
	var g := MeshKit.group(null, "cpu")
	# 基板：AM5 是 40 × 40 的正方形，边角有防呆缺口
	MeshKit.box(g, Vector3(0.12, 4.0, 4.0), plastic(Color("#0d2a10"), 0.8), Vector3(-0.06, 0, 0))
	# 顶盖（IHS）：略小于基板，四周留出黑边
	MeshKit.box(g, Vector3(0.26, 3.2, 3.2), metal(Color("#cbd5e1")), Vector3(-0.24, 0, 0))
	# 防呆三角：真实 CPU 上印在基板一角，装反了根本压不下去
	MeshKit.box(g, Vector3(0.02, 0.5, 0.5), glow(Color("#f59e0b"), 1.2), Vector3(-0.13, -1.6, -1.6))
	# 顶盖上的型号丝印
	MeshKit.box(g, Vector3(0.02, 0.3, 1.8), plastic(Color("#94a3b8"), 0.5), Vector3(-0.38, 0.9, 0))
	return g

# ---------------------------------------------------------------- 内存

static func make_ram(part: Dictionary = {}) -> Node3D:
	var g := MeshKit.group(null, "ram")
	var length := 13.3
	var color := hex_color(int(part.get("color", 0x4b5563)))
	for dz in [-0.42, 0.42]:
		var stick := MeshKit.group(g, "Stick")
		# PCB
		MeshKit.box(stick, Vector3(0.12, length, 0.15), plastic(Color("#0b3d2e"), 0.7), Vector3(-0.06, length / 2.0, dz))
		# 金属马甲
		MeshKit.box(stick, Vector3(2.7, length - 0.6, 0.62), metal(color), Vector3(-1.75, length / 2.0, dz))
		# 顶部 RGB 导光条
		MeshKit.box(stick, Vector3(0.55, 0.55, 0.58), glow(Color("#22d3ee"), 1.6), Vector3(-3.1, length - 0.25, dz))
		# 防呆缺口
		MeshKit.box(stick, Vector3(0.02, 0.12, 0.16), metal(Color("#d4af37")), Vector3(-0.02, 0.6, dz))
		MeshKit.box(stick, Vector3(0.02, 0.12, 0.16), plastic(Color("#111827"), 0.8), Vector3(-0.02, 4.4, dz))
	return g

# ---------------------------------------------------------------- 散热器

static func make_cooler(part: Dictionary = {}) -> Node3D:
	var g := MeshKit.group(null, "cooler")
	# 高度读真实规格（165 / 158 / 155 / 145mm），塔身高度跟着变
	var height := float((part.get("metrics", {}) as Dictionary).get("heightMM", 165)) / 10.0
	var tower_top := -(height - 1.0)
	var fin_top := tower_top + 0.4
	var fan_radius := clampf(height * 0.43, 5.0, 7.0)
	var copper := metal(Color("#c98a52"))
	var noctua := plastic(Color("#8c6b4f"), 0.55)
	var noctua_dark := plastic(Color("#5d4632"), 0.6)

	# 底座 + 压板（贴着 CPU 顶盖，x=0 就是 CPU 顶面）
	MeshKit.box(g, Vector3(0.7, 4.6, 4.6), copper, Vector3(-0.35, 0, 0))
	MeshKit.box(g, Vector3(0.35, 8.0, 8.0), metal(Color("#3f3f46")), Vector3(-0.85, 0, 0))

	# 六根热管：从底座沿 -X 穿过两个塔（每塔三根）
	var pipe_length := absf(tower_top) - 1.4
	for tower_z in [-4.5, 4.5]:
		for dy in [-1.1, 0.0, 1.1]:
			MeshKit.cylinder(g, 0.32, pipe_length, copper,
				Vector3(-(1.0 + pipe_length / 2.0), dy, tower_z), Vector3(0, 0, 90), 12)
		# 热管在塔顶弯回去，做成 U 形收尾
		MeshKit.ring(g, 0.9, 0.32, copper, Vector3(tower_top + 0.3, 0, tower_z), Vector3(0, 0, 90), 12)

	# 双塔：鳍片沿 X 叠（塔身朝玻璃侧板延伸），两组塔在 Z 方向前后排开
	var fin_count := maxi(20, int(round((absf(fin_top) - 3.4) / 0.3)))
	var fin_mesh := BoxMesh.new()
	fin_mesh.size = Vector3(0.08, 14.6, 4.6)
	var fin_mat := metal(Color("#c7ccd2"))
	for tower_z in [-4.5, 4.5]:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.instance_count = fin_count
		mm.mesh = fin_mesh
		for i in fin_count:
			mm.set_instance_transform(i, Transform3D(Basis(), Vector3(-3.4 - float(i) * 0.3, 0.0, tower_z)))
		var mmi := MultiMeshInstance3D.new()
		mmi.name = "Fins"
		mmi.multimesh = mm
		mmi.material_override = fin_mat
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		g.add_child(mmi)
		# 塔顶装饰条（Noctua 的减震垫位置）
		var span := absf(fin_top) - 3.4
		MeshKit.box(g, Vector3(span, 0.22, 4.2), noctua, Vector3(-(3.4 + span / 2.0), 7.35, tower_z))
		MeshKit.box(g, Vector3(span, 0.22, 4.2), noctua_dark, Vector3(-(3.4 + span / 2.0), -7.35, tower_z))

	# 两把 140mm 风扇：一把在最前（推），一把夹在两塔之间（接力），风朝后置 I/O 吹
	var fan_x := -(height * 0.55)
	for spec in [[7.8, 1.0], [1.0, 0.0]]:
		var f := fan(g, fan_radius, 2.4, "z",
			Color("#8c6b4f") if float(spec[1]) > 0.5 else Color("#5d4632"),
			Color("#6b5138"), Color("#2c2620"))
		f.position = Vector3(fan_x, 0, float(spec[0]))
		# 风扇线
		MeshKit.box(g, Vector3(0.06, 3.2, 0.06), plastic(Color("#111111"), 0.8),
			Vector3(fan_x, -fan_radius + 0.6, float(spec[0])))

	# 顶盖装饰
	MeshKit.box(g, Vector3(0.3, 3.2, 10.0), noctua, Vector3(tower_top - 0.1, 5.6, 0))
	return g

# ---------------------------------------------------------------- 显卡

static func make_gpu(part: Dictionary = {}) -> Node3D:
	var g := MeshKit.group(null, "gpu")
	# 长度读真实规格（245 / 267 / 310 / 336mm…）
	var length := float((part.get("metrics", {}) as Dictionary).get("lengthMM", 336)) / 10.0
	var th := 5.4      # 三槽厚
	var hh := 13.2     # 从 PCB 到挡板顶边
	var shroud := plastic(hex_color(int(part.get("color", 0x111827))), 0.5)
	var backplate := plastic(Color("#1a1e24"), 0.72)

	# 卡身：X 方向是「从主板往玻璃伸出 13.2cm」，Y 是厚度。
	# PCB 贴着插槽那一层（y≈0），散热器和风扇整块挂在下面。
	var body_y := -th / 2.0 + 0.35
	MeshKit.box(g, Vector3(hh, th, length), shroud, Vector3(-hh / 2.0, body_y, length / 2.0))
	# 背板（朝上，正好压在插槽上方一点点）
	MeshKit.box(g, Vector3(hh, 0.25, length), backplate, Vector3(-hh / 2.0, body_y + th / 2.0 + 0.12, length / 2.0))
	# 三把 100mm 风扇朝下
	for z in [length * 0.22, length * 0.5, length * 0.78]:
		var f := fan(g, 5.0, 0.8, "y", Color("#0b0d10"), Color("#15171b"), Color("#2a2d33"))
		f.position = Vector3(-hh / 2.0, body_y - th / 2.0 - 0.1, z)
	# 侧面（朝玻璃）的导光条，模拟 GEFORCE RTX 灯条
	MeshKit.box(g, Vector3(0.15, 0.9, length * 0.55), glow(Color("#8b9bff"), 1.1),
		Vector3(-hh - 0.02, body_y + 0.9, length * 0.45))
	# 银灰色腰线，让卡身侧面不至于一条黑
	MeshKit.box(g, Vector3(0.12, 1.1, length * 0.92), metal(Color("#7c8592")),
		Vector3(-hh - 0.01, body_y - 1.7, length * 0.5))
	# 金手指（插进 PCIe 插槽）+ PCB：贴着槽那一层
	MeshKit.box(g, Vector3(3.0, 0.35, 8.6), plastic(Color("#0e1a12"), 0.8), Vector3(-1.5, 0.1, 4.4))
	MeshKit.box(g, Vector3(2.8, 0.05, 8.4), metal(Color("#d4af37")), Vector3(-1.5, -0.08, 4.4))
	# 后置挡板（贴机箱背板）+ 三个 DP + 一个 HDMI
	MeshKit.box(g, Vector3(0.35, th + 0.6, 1.2), metal(Color("#9aa3ad")),
		Vector3(-th / 2.0 + 1.0, body_y, -0.4))
	for i in 3:
		MeshKit.box(g, Vector3(0.5, 0.9, 0.5), plastic(Color("#11151a"), 0.8),
			Vector3(-th / 2.0 + 1.0, body_y - 1.2 + float(i) * 1.0, -0.9))
	# 16-pin 供电口（在背板这一侧）
	MeshKit.box(g, Vector3(0.9, 1.1, 2.0), plastic(Color("#0b0d10"), 0.8),
		Vector3(-hh + 0.6, body_y + th / 2.0 + 0.15, length * 0.62))
	# 支撑条
	MeshKit.box(g, Vector3(0.4, 0.4, length * 0.8), metal(Color("#4b5563")),
		Vector3(-hh * 0.55, body_y + th / 2.0 + 0.3, length * 0.5))
	return g

# ---------------------------------------------------------------- 固态硬盘

static func make_ssd(part: Dictionary = {}) -> Node3D:
	var g := MeshKit.group(null, "storage")
	var length := 8.0
	# 2280：8cm 长、2.2cm 宽、PCB 0.3cm 厚，M key 金手指在最前（-Z 端）
	MeshKit.box(g, Vector3(0.28, 2.2, length), plastic(Color("#11161c"), 0.7), Vector3(-0.14, 0, length / 2.0))
	# 贴纸 / 颗粒
	MeshKit.box(g, Vector3(0.06, 1.6, 4.0), metal(hex_color(int(part.get("color", 0x374151)))),
		Vector3(-0.3, 0, length * 0.55))
	# 金手指与防呆缺口
	MeshKit.box(g, Vector3(0.06, 2.0, 0.9), metal(Color("#d4af37")), Vector3(-0.3, 0, 0.5))
	MeshKit.box(g, Vector3(0.08, 0.5, 0.22), plastic(Color("#0a0d10"), 0.8), Vector3(-0.31, 0.55, 0.5))
	# 尾部固定螺丝
	MeshKit.cylinder(g, 0.22, 0.3, metal(Color("#b08d57")), Vector3(-0.2, 0, length - 0.3), Vector3(0, 0, 90), 10)
	return g

# ---------------------------------------------------------------- 电源

static func make_psu(part: Dictionary = {}) -> Node3D:
	var g := MeshKit.group(null, "psu")
	var shell_mat := metal(hex_color(int(part.get("color", 0x1e3a5f))))
	# 15 × 8.6 × 16 cm，风扇朝右侧板（+X，机箱通风面）
	MeshKit.box(g, Vector3(8.6, 15.0, 16.0), shell_mat, Vector3.ZERO)
	var f := fan(g, 6.8, 1.0, "x", Color("#0b0d10"), Color("#17191d"), Color("#2b2f36"))
	f.position = Vector3(4.4, 0, 0)
	MeshKit.ring(g, 6.9, 0.12, metal(Color("#9aa3ad")), Vector3(4.5, 0, 0), Vector3(0, 0, 90), 16)
	# 模组接口（朝前面板那一侧）
	for i in 4:
		MeshKit.box(g, Vector3(0.5, 2.2, 1.6), plastic(Color("#11161c"), 0.8),
			Vector3(0, -4.5 + float(i) * 3.0, 8.1))
	# 电源线插座 + 开关（朝后）
	MeshKit.box(g, Vector3(3.0, 3.6, 0.5), plastic(Color("#0b0d10"), 0.8), Vector3(-1.2, 3.6, -8.1))
	MeshKit.box(g, Vector3(1.2, 1.0, 0.5), plastic(Color("#2b2f36"), 0.8), Vector3(2.4, 3.6, -8.1))

	# 模组线：从接口出来往上、往前甩一段，走线才像真的（用短折线近似曲线）
	var cable_mat := plastic(Color("#15181d"), 0.92)
	for i in 3:
		var y0 := -4.5 + float(i) * 3.0
		var points := [
			Vector3(0.0, y0, 8.2),
			Vector3(0.4, y0 + 0.6, 10.5),
			Vector3(-0.6, y0 + 2.4, 12.4),
			Vector3(-1.4, y0 + 4.2, 13.2),
		]
		for k in points.size() - 1:
			var a: Vector3 = points[k]
			var b: Vector3 = points[k + 1]
			var mid := (a + b) * 0.5
			var seg := b - a
			var box := MeshKit.box(g, Vector3(0.8, 0.8, seg.length()), cable_mat, mid, Vector3.ZERO)
			# 节点还没进树，不能 look_at：直接用 Basis.looking_at 算朝向
			box.basis = Basis.IDENTITY.looking_at(seg, Vector3.UP)
	# 铭牌
	MeshKit.box(g, Vector3(4.4, 5.0, 0.06), metal(Color("#d6d3cd")), Vector3(-2.6, -4.4, -8.06))
	return g

# ---------------------------------------------------------------- 组装

## 把一个部件数据变成 Node3D（局部原点 = 安装基准点）。
static func make_part(part: Dictionary) -> Node3D:
	var category := String(part.get("category", ""))
	var group: Node3D
	match category:
		"case": group = make_case(part)
		"motherboard": group = make_motherboard(part)
		"cpu": group = make_cpu(part)
		"cooler": group = make_cooler(part)
		"ram": group = make_ram(part)
		"gpu": group = make_gpu(part)
		"storage": group = make_ssd(part)
		"psu": group = make_psu(part)
		_:
			push_error("没有 %s 的模型" % category)
			group = MeshKit.group(null, "unknown")
	group.name = String(part.get("id", category))
	# 整件模型是静态的（拖动时整块平移/旋转），按材质烘成几张 ArrayMesh：
	# 一台整机从 500+ 个 MeshInstance3D 掉到几十个，draw call 跟着降一个数量级。
	MeshKit.merge_static(group)
	group.set_meta("part_id", String(part.get("id", "")))
	group.set_meta("category", category)
	return group

## 顶盖上那团硅脂：扣具压下去以后按覆盖率摊开，溢出的部分在顶盖外面留一圈。
static func make_paste_mesh(paste: Dictionary) -> Node3D:
	var g := MeshKit.group(null, "Paste")
	g.set_meta("is_paste", true)
	var mat := plastic(Color("#b9b6ae"), 0.85)
	var pressed := bool(paste.get("pressed", false))
	var spread := float(paste.get("coverage", 0.28)) if pressed else 0.28
	var radius := 1.9 * sqrt(clampf(spread, 0.05, 1.0))
	MeshKit.cylinder(g, radius, 0.06, mat, Vector3(-0.02, 0, 0), Vector3(0, 0, 90), 28)
	var spill := float(paste.get("spill", 0.0))
	if spill > 0.05:
		MeshKit.ring(g, radius + 0.16 + spill * 0.3, 0.1, mat, Vector3(-0.03, 0, 0), Vector3(0, 0, 90), 28)
	return g

## 插槽幽灵框：半透明盒子 + 线框，拖拽时预演落点。
static func make_ghost(size: Vector3, color: Color = Color("#c9d2da")) -> Node3D:
	var g := MeshKit.group(null, "Ghost")
	var fill := StandardMaterial3D.new()
	fill.albedo_color = Color(color.r, color.g, color.b, 0.06)
	fill.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	fill.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	fill.cull_mode = BaseMaterial3D.CULL_DISABLED
	fill.no_depth_test = false
	var bm := BoxMesh.new()
	bm.size = size
	var fill_mesh := MeshInstance3D.new()
	fill_mesh.mesh = bm
	fill_mesh.material_override = fill
	fill_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	g.add_child(fill_mesh)

	var edge_mat := StandardMaterial3D.new()
	edge_mat.albedo_color = Color(color.r, color.g, color.b, 0.55)
	edge_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	edge_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var wire := wire_box(g, size, edge_mat, Vector3.ZERO, 0.14)
	wire.set_meta("edge_mat", edge_mat)
	g.set_meta("fill_mat", fill)
	g.set_meta("edge", wire)
	return g

## 给幽灵框上色：绿 = 可以装，金 = 还没对准，红 = 装不进去（防呆 / 干涉）
static func tint_ghost(ghost: Node3D, color: Color, active: bool) -> void:
	if not is_instance_valid(ghost):
		return
	var fill: StandardMaterial3D = ghost.get_meta("fill_mat")
	var edge_node: Node3D = ghost.get_meta("edge")
	var edge_mat: StandardMaterial3D = edge_node.get_meta("edge_mat") if edge_node else null
	if fill:
		fill.albedo_color = Color(color.r, color.g, color.b, 0.12 if active else 0.05)
	if edge_mat:
		edge_mat.albedo_color = Color(color.r, color.g, color.b, 0.95 if active else 0.6)
