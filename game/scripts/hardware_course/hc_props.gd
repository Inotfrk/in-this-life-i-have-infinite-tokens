class_name HcProps
extends RefCounted
## 硬件课 · 道具工厂（对应 .migrate-src/course/props.js）。
##
## 网页版是 three.js 的圆角盒 + Canvas 程序化贴图；这里换成 MeshKit 的盒 / 柱 / 盘 + Toon 材质
## + 少量 Label3D 代替「牌子 / 蓝图 / 屏幕面」。尺寸沿用原作的「舞台单位」（桌面 y = 14）。
## 所有函数把新节点挂到 parent 下并返回该节点（组函数返回 Node3D 组）。
##
## TODO（纯美化）：网页版的 Canvas 程序化贴图（屏幕/清洁分区/匾额/蓝图/PCB/CPU 丝印）这里
## 统一退化成「纯色块 + Label3D」，观感到位但少了细节；要做的话用 Image 画完转 ImageTexture。

# ---------------------------------------------------------------- 配色（props.js 的 PALETTE）

const INK := Color("#1b2633")
const PAPER := Color("#f7f1e3")
const PAPER_DEEP := Color("#e6dac2")
const GOLD := Color("#e8ab38")
const GOLD_DEEP := Color("#bf8224")
const TEAL := Color("#1f8072")
const TEAL_DEEP := Color("#165a52")
const SKY := Color("#3b89b8")
const WOOD := Color("#b68150")
const WOOD_DEEP := Color("#845834")
const BODY := Color("#3c4957")
const BODY_LIGHT := Color("#627282")
const BODY_DARK := Color("#26313c")
const SCREEN_OFF := Color("#1a2530")
const SCREEN_ON := Color("#a6e3cf")
const RED := Color("#c9523d")
const BLUE := Color("#3b7ec2")
const GREEN := Color("#3e9162")
const WHITE := Color("#faf7ef")
const BOARD := Color("#246148")
const BOARD_DEEP := Color("#174232")
const CHIP := Color("#aab7c2")
const COPPER := Color("#c98945")
const SILVER := Color("#c8d3dc")
const WALL := Color("#f1e8d8")
const WALL_DEEP := Color("#e4d7c1")
const SAND := Color("#bab09d")
const CARPET := Color("#29565e")
const CARPET_HI := Color("#336972")
const STONE := Color("#3a6470")

# ---------------------------------------------------------------- 基础几何

## 赛璐璐材质：统一走共享的 Toon.material（res://shaders/toon_ramp.gdshader）。
## 参数默认值是按教室那套纸/青/金配色调过的；band 数、描边宽度等仍可逐件覆盖。
## opts: bands / ambient / rim / spec / metallic / roughness / shade
const MAT_DEFAULTS := {
	"bands": 3.0,
	"ambient": 0.06,
	"rim": 0.22,
	"spec": 0.16,
	"metallic": 0.0,
	"roughness": 0.7,
	"shade": Color(0.40, 0.45, 0.55),
}

static func mat(color: Color, opts: Dictionary = {}) -> Material:
	var merged := MAT_DEFAULTS.duplicate()
	merged.merge(opts, true)
	return Toon.material(color, merged)

static func flat(color: Color, transparent: bool = false) -> StandardMaterial3D:
	return Toon.flat(color, true, transparent)

static func glow_mat(color: Color, energy: float = 1.6) -> StandardMaterial3D:
	return Toon.glow(color, energy)

## 盒子（舞台单位，pos 是父节点局部坐标）
static func box(parent: Node3D, size: Vector3, color: Color, pos: Vector3 = Vector3.ZERO,
		rot: Vector3 = Vector3.ZERO, mat_override: Material = null) -> MeshInstance3D:
	var m: Material = mat_override if mat_override != null else mat(color)
	return MeshKit.box(parent, size, m, pos, rot)

## 圆柱（默认轴线沿 Y）
static func cyl(parent: Node3D, radius: float, height: float, color: Color,
		pos: Vector3 = Vector3.ZERO, rot: Vector3 = Vector3.ZERO, segments: int = 20,
		mat_override: Material = null) -> MeshInstance3D:
	var m: Material = mat_override if mat_override != null else mat(color)
	return MeshKit.cylinder(parent, radius, height, m, pos, rot, segments)

## 扁平圆盘（地面圆环 / 阴影 / 光斑）
static func disc(parent: Node3D, radius: float, thickness: float, color: Color,
		pos: Vector3 = Vector3.ZERO, transparent_alpha: float = -1.0) -> MeshInstance3D:
	if transparent_alpha >= 0.0:
		var m := Toon.flat(Color(color.r, color.g, color.b, transparent_alpha), true, true)
		return MeshKit.cylinder(parent, radius, thickness, m, pos, Vector3.ZERO, 40)
	return MeshKit.cylinder(parent, radius, thickness, mat(color), pos, Vector3.ZERO, 40)

## 发光块（屏幕 / 指示灯，走 glow 材质配合 WorldEnvironment 的泛光）
static func glow_block(parent: Node3D, size: Vector3, color: Color, pos: Vector3 = Vector3.ZERO,
		energy: float = 1.6) -> MeshInstance3D:
	return MeshKit.box(parent, size, glow_mat(color, energy), pos)

## 给网格挂反向外扩墨线（三渲二的轮廓）。只给「主角级」盒子上，别给每个按键都上。
static func ink(mi: MeshInstance3D, width: float = 0.55) -> MeshInstance3D:
	if mi != null:
		Toon.outline(mi, Color("#1b2633"), width)
	return mi

## 把「搭完就不动」的道具烘成一张网格：同一个材质只留一个 MeshInstance3D。
## 只对整件一起动（平移 / 缩放 / 显隐）的道具调用；挂 meta 手柄（屏幕面、指示灯）的别烘。
static func bake(g: Node3D) -> Node3D:
	MeshKit.merge_static(g)
	return g

# ---------------------------------------------------------------- 文字（Label3D 代替 canvas 文字贴图）

## world_h：一行字的近似世界高度。
static func label3d(parent: Node3D, text: String, pos: Vector3, world_h: float, color: Color,
		opts: Dictionary = {}) -> Label3D:
	var l := Label3D.new()
	l.text = text
	l.font = UIKit.font()
	l.font_size = 64
	l.pixel_size = maxf(0.001, world_h / 64.0)
	l.modulate = color
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.position = pos
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED if bool(opts.get("billboard", false)) \
		else BaseMaterial3D.BILLBOARD_DISABLED
	l.no_depth_test = bool(opts.get("no_depth", false))
	if opts.has("outline"):
		l.outline_size = int(opts["outline"])
		l.outline_modulate = Color(opts.get("outline_color", Color(0.1, 0.14, 0.18)))
	if opts.has("width"):
		l.width = float(opts["width"])
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	parent.add_child(l)
	return l

## 纸牌：浅色底 + 深色字（墙上标签 / 场景提示牌）
## 注意：不能叫 sign —— 会撞上 GDScript 内建的 sign()。
static func plate(parent: Node3D, text: String, pos: Vector3, size: Vector2, world_h: float,
		bg: Color = PAPER, fg: Color = TEAL_DEEP, border: Color = INK) -> Node3D:
	var g := MeshKit.group(parent, "Sign", pos)
	box(g, Vector3(size.x, size.y, 0.9), bg, Vector3.ZERO, Vector3.ZERO, flat(bg))
	if border.a > 0.0:
		box(g, Vector3(size.x + 1.2, 0.45, 0.5), border, Vector3(0, size.y * 0.5, 0.35), Vector3.ZERO, flat(border))
		box(g, Vector3(size.x + 1.2, 0.45, 0.5), border, Vector3(0, -size.y * 0.5, 0.35), Vector3.ZERO, flat(border))
	label3d(g, text, Vector3(0, 0, 0.62), world_h, fg)
	bake(g)
	return g

## 后墙主匾额：木框 + 珐琅板 + 标题 / 副标题
static func header_plaque(parent: Node3D, title: String, subtitle: String = "") -> Node3D:
	var g := MeshKit.group(parent, "HeaderPlaque")
	box(g, Vector3(64, 17, 1.8), WOOD_DEEP, Vector3.ZERO, Vector3.ZERO)
	box(g, Vector3(61, 14.6, 1.6), GOLD, Vector3(0, 0, 0.3), Vector3.ZERO, flat(GOLD))
	box(g, Vector3(58, 13.6, 0.4), Color("#fbf3de"), Vector3(0, 0, 1.15), Vector3.ZERO, flat(Color("#fbf3de")))
	label3d(g, title, Vector3(0, 2.4, 1.5), 6.4, TEAL_DEEP)
	label3d(g, subtitle, Vector3(0, -3.4, 1.5), 2.8, Color("#5a6b6f"))
	bake(g)
	return g

## 后墙带框技术蓝图（无贴图，用纸色 + 线条色块 + 标题字代替）
static func blueprint_frame(parent: Node3D, variant: int = 0) -> Node3D:
	var g := MeshKit.group(parent, "Blueprint")
	box(g, Vector3(35, 23, 1.4), WOOD, Vector3.ZERO, Vector3.ZERO)
	box(g, Vector3(31.4, 19.6, 0.4), Color("#e9f2ee"), Vector3(0, 0, 0.75), Vector3.ZERO, flat(Color("#e9f2ee")))
	# 几条示意线（蓝图里的结构线）
	for i in 4:
		box(g, Vector3(20.0 - i * 3.4, 0.55, 0.3), Color("#8fb9b0"),
			Vector3(-2.0 + i * 1.2, 5.2 - i * 3.4, 1.05), Vector3.ZERO, flat(Color("#8fb9b0")))
	box(g, Vector3(9.0, 0.55, 0.3), TEAL_DEEP, Vector3(-7.0, -6.4, 1.05), Vector3.ZERO, flat(TEAL_DEEP))
	label3d(g, "装配示意 %s" % ("A" if variant == 0 else "B"), Vector3(0, 7.6, 1.1), 2.2, TEAL_DEEP)
	bake(g)
	return g

## 后墙对称圆徽章
static func wall_medallion(parent: Node3D, accent: Color = TEAL) -> Node3D:
	var g := MeshKit.group(parent, "Medallion")
	cyl(g, 5.0, 1.2, GOLD, Vector3.ZERO, Vector3(90, 0, 0), 28)
	cyl(g, 3.9, 1.4, accent, Vector3(0, 0, 0.12), Vector3(90, 0, 0), 24)
	box(g, Vector3(4.6, 1.1, 0.7), PAPER, Vector3(0, 0, 0.85), Vector3.ZERO, flat(PAPER))
	box(g, Vector3(1.1, 4.6, 0.7), PAPER, Vector3(0, 0, 0.85), Vector3.ZERO, flat(PAPER))
	bake(g)
	return g

## 墙面小盆栽
static func potted_plant(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Plant")
	cyl(g, 2.1, 3.2, Color("#c77d56"), Vector3(0, 1.6, 0), Vector3.ZERO, 14)
	cyl(g, 1.8, 0.5, WOOD_DEEP, Vector3(0, 3.2, 0), Vector3.ZERO, 14)
	var leaf_colors := [Color("#3b8a63"), Color("#4da377"), Color("#2f7554")]
	for i in 4:
		var a := TAU * float(i) / 4.0 + 0.35
		var leaf := box(g, Vector3(1.4, 3.2, 0.7), leaf_colors[i % leaf_colors.size()],
			Vector3(cos(a) * 0.9, 4.3, sin(a) * 0.9), Vector3(sin(a) * 20.0, 0, -cos(a) * 20.0))
		leaf.name = "Leaf%d" % i
	bake(g)
	return g

## 大厅立柱
static func pillar(parent: Node3D, height: float = 76.0) -> Node3D:
	var g := MeshKit.group(parent, "Pillar")
	box(g, Vector3(9.6, height, 9.6), PAPER, Vector3(0, height * 0.5, 0))
	box(g, Vector3(13.6, 2.4, 13.6), WOOD, Vector3(0, 1.2, 0))
	box(g, Vector3(13.6, 2.4, 13.6), WOOD, Vector3(0, height - 1.2, 0))
	bake(g)
	return g

## 吊灯（发光灯笼）
static func lantern(parent: Node3D, color: Color = GOLD) -> Node3D:
	var g := MeshKit.group(parent, "Lantern")
	cyl(g, 0.45, 9.0, BODY_DARK, Vector3(0, 4.5, 0), Vector3.ZERO, 8)
	box(g, Vector3(5.2, 7.2, 5.2), PAPER, Vector3(0, 11.8, 0))
	glow_block(g, Vector3(3.2, 4.6, 3.2), color, Vector3(0, 11.8, 0), 1.45)
	box(g, Vector3(6.2, 0.9, 6.2), GOLD_DEEP, Vector3(0, 15.8, 0))
	bake(g)
	return g

# ---------------------------------------------------------------- 工作台

## 抬高式画室工作台：桌面 y = height，桌腿落在地毯上。
static func desk(parent: Node3D, width: float, depth: float, height: float = 14.0,
		z_center: float = 6.0) -> Node3D:
	var g := MeshKit.group(parent, "Workbench")
	var top_thick := 2.6
	var apron_h := 2.4
	var leg_h := height - top_thick - 0.55
	var leg_y := 0.55 + leg_h * 0.5

	ink(box(g, Vector3(width, top_thick, depth), WOOD, Vector3(0, height - top_thick * 0.5, z_center)), 0.5)
	ink(box(g, Vector3(width - 10.0, apron_h, depth - 10.0), WOOD_DEEP,
		Vector3(0, height - top_thick - apron_h * 0.5 + 0.1, z_center)), 0.5)
	var lx := width * 0.5 - 8.0
	var lz := depth * 0.5 - 7.0
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			box(g, Vector3(4.2, leg_h, 4.2), WOOD_DEEP, Vector3(sx * lx, leg_y, z_center + sz * lz))
			box(g, Vector3(4.6, 1.4, 4.6), GOLD_DEEP, Vector3(sx * lx, 1.25, z_center + sz * lz))
		box(g, Vector3(2.4, 2.0, depth - 16.0), WOOD_DEEP, Vector3(sx * lx, 4.6, z_center))
	box(g, Vector3(width - 18.0, 2.0, 2.4), WOOD_DEEP, Vector3(0, 4.6, z_center - lz))
	# 接地软阴影（原作的 contactShadow 贴图）
	disc(g, width * 0.62, 0.12, Color(0.09, 0.13, 0.15), Vector3(0, 0.62, z_center), 0.16)
	g.set_meta("top", height)
	bake(g)
	return g

# ---------------------------------------------------------------- 桌面设备

static func monitor(parent: Node3D, screen_mode: String = "desktop", width: float = 40.0) -> Node3D:
	var g := MeshKit.group(parent, "Monitor")
	ink(box(g, Vector3(19, 1.5, 12), BODY_DARK, Vector3(0, 0.75, 0)))
	cyl(g, 1.6, 9.0, SILVER, Vector3(0, 5.6, -0.4), Vector3.ZERO, 16)
	ink(box(g, Vector3(width, 25, 2.4), BODY, Vector3(0, 22.2, 0)), 0.5)
	box(g, Vector3(width - 2.4, 1.2, 0.4), BODY_LIGHT, Vector3(0, 10.6, 1.15))
	var face := MeshKit.quad(g, Vector2(width - 3.6, 20.6), _screen_mat(screen_mode),
		Vector3(0, 22.5, 1.28))
	face.name = "ScreenFace"
	var led := glow_block(g, Vector3(1.5, 0.6, 0.4), Color("#8be8cc"),
		Vector3(width * 0.5 - 3.4, 10.6, 1.32), 1.45)
	led.name = "PowerLed"
	g.set_meta("screenFace", face)
	g.set_meta("powerLed", led)
	g.set_meta("top", 36)
	return g

static func host(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Host")
	ink(box(g, Vector3(21, 39, 22), BODY, Vector3(0, 20.2, 0)), 0.5)
	box(g, Vector3(18.2, 33.4, 0.9), BODY_DARK, Vector3(0, 19.8, 11.2))
	box(g, Vector3(14.8, 22, 0.5), Color("#263944"), Vector3(0, 18.6, 11.75))
	for i in 4:
		box(g, Vector3(12.8, 0.85, 0.5), INK, Vector3(0, 9.6 + i * 3.0, 12.05))
	box(g, Vector3(9, 1.1, 0.4), SILVER, Vector3(-2.5, 34.4, 11.8))
	glow_block(g, Vector3(1.6, 1.6, 0.5), Color("#7be8c6"), Vector3(6.8, 34.4, 11.85), 1.5)
	for sx in [-7.8, 7.8]:
		for sz in [-7.8, 7.8]:
			box(g, Vector3(2.4, 1.0, 2.4), BODY_DARK, Vector3(sx, 0.5, sz))
	g.set_meta("top", 40)
	bake(g)
	return g

static func keyboard(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Keyboard")
	ink(box(g, Vector3(40, 1.9, 13.4), BODY_DARK, Vector3(0, 0.95, 0)), 0.35)
	for row in 3:
		for col in 8:
			var accent := PAPER
			if row == 0 and col == 0:
				accent = GOLD
			elif row == 1 and col == 7:
				accent = TEAL
			box(g, Vector3(3.4, 0.65, 2.85), accent,
				Vector3(-13.2 + col * 3.9, 2.05, -3.5 + row * 3.35))
	box(g, Vector3(15.5, 0.65, 2.85), PAPER, Vector3(0, 2.05, 6.5))
	g.set_meta("top", 6)
	bake(g)
	return g

static func mouse(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Mouse")
	MeshKit.capsule(g, 4.4, 9.0, mat(PAPER), Vector3(0, 2.6, 0))
	box(g, Vector3(0.8, 0.6, 3.6), BODY_LIGHT, Vector3(0, 4.5, -2.2))
	glow_block(g, Vector3(0.6, 0.35, 0.6), GOLD, Vector3(0, 4.6, 3.8), 1.35)
	g.set_meta("top", 6)
	bake(g)
	return g

static func laptop(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Laptop")
	ink(box(g, Vector3(34, 1.7, 23.5), SILVER, Vector3(0, 0.85, 0)), 0.35)
	box(g, Vector3(28, 0.4, 11.2), BODY_DARK, Vector3(0, 1.82, -1.2))
	box(g, Vector3(10, 0.35, 6.2), BODY_LIGHT, Vector3(0, 1.8, 7.6))
	var lid := MeshKit.group(g, "Lid", Vector3(0, 1.6, -11.3), Vector3(-14, 0, 0))
	ink(box(lid, Vector3(34, 21, 1.1), BODY, Vector3(0, 10.5, 0)), 0.35)
	var face := MeshKit.quad(lid, Vector2(30.2, 17.6), _screen_mat("laptop"), Vector3(0, 10.7, 0.62))
	face.name = "ScreenFace"
	g.set_meta("screenFace", face)
	g.set_meta("top", 24)
	return g

static func console_box(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Console")
	ink(box(g, Vector3(30, 8.8, 28), BODY, Vector3(0, 4.4, 0)), 0.4)
	box(g, Vector3(26.8, 1.1, 24.8), BODY_LIGHT, Vector3(0, 9.1, 0))
	cyl(g, 7.8, 0.6, BODY_DARK, Vector3(0, 9.7, 0), Vector3.ZERO, 28)
	cyl(g, 5.4, 0.4, SILVER, Vector3(0, 10.05, 0), Vector3.ZERO, 24)
	glow_block(g, Vector3(9.2, 0.55, 0.5), Color("#6fd4ff"), Vector3(0, 4.6, 14.1), 1.5)
	g.set_meta("top", 14)
	bake(g)
	return g

# ---------------------------------------------------------------- 认识电脑的道具

static func card_tile(parent: Node3D, color: Color, glyph: String, label: String) -> Node3D:
	var g := MeshKit.group(parent, "CardTile")
	ink(box(g, Vector3(14.4, 10.2, 1.5), color, Vector3.ZERO), 0.28)
	label3d(g, glyph, Vector3(0, 2.0, 1.05), 4.0, INK)
	plate(g, label, Vector3(0, -3.1, 0.9), Vector2(11.0, 3.4), 2.0, PAPER, TEAL_DEEP, INK)
	g.set_meta("top", 5)
	bake(g)
	return g

static func bin(parent: Node3D, label: String, color: Color = PAPER_DEEP) -> Node3D:
	var g := MeshKit.group(parent, "Bin")
	ink(box(g, Vector3(19, 1.2, 17), color, Vector3(0, 0.6, 0)), 0.3)
	box(g, Vector3(19, 12.6, 1.2), color, Vector3(0, 6.9, -8))
	box(g, Vector3(19, 12.6, 1.2), color, Vector3(0, 6.9, 8))
	box(g, Vector3(1.2, 12.6, 17), color, Vector3(-9, 6.9, 0))
	box(g, Vector3(1.2, 12.6, 17), color, Vector3(9, 6.9, 0))
	box(g, Vector3(19.4, 1.1, 1.6), WOOD, Vector3(0, 13.0, 8))
	plate(g, label, Vector3(0, 18.2, 0), Vector2(17.0, 4.2), 2.4, PAPER, TEAL_DEEP, INK)
	g.set_meta("top", 20)
	bake(g)
	return g

# ---------------------------------------------------------------- 连线道具

static func cable_spool(parent: Node3D, color: Color, label: String) -> Node3D:
	var g := MeshKit.group(parent, "Spool")
	var spool := MeshKit.group(g, "Coil", Vector3(0, 4.0, 0), Vector3(90, 0, 0))
	ink(cyl(spool, 6.2, 4.0, color, Vector3.ZERO, Vector3.ZERO, 24), 0.3)
	cyl(spool, 4.4, 4.6, BODY_DARK, Vector3.ZERO, Vector3.ZERO, 20)
	plate(g, label, Vector3(0, 10.6, 0), Vector2(14.0, 3.4), 2.0, PAPER, TEAL_DEEP, INK)
	g.set_meta("top", 12)
	bake(g)
	return g

## 端口块：外壳 + 金属口 + 状态指示灯 + 标签
static func port_block(parent: Node3D, label: String, accent: Color) -> Node3D:
	var g := MeshKit.group(parent, "Port")
	ink(box(g, Vector3(7.2, 4.0, 1.6), BOARD_DEEP, Vector3.ZERO), 0.22)
	box(g, Vector3(5.4, 2.1, 0.5), SILVER, Vector3(0, 0, 0.72))
	var led := glow_block(g, Vector3(4.2, 1.0, 0.35), accent, Vector3(0, 0, 0.96), 1.45)
	led.name = "PortLed"
	label3d(g, label, Vector3(0, 4.6, 0.9), 2.2, PAPER)
	g.set_meta("led", led)
	g.set_meta("top", 6)
	return g

## 两点之间的圆管（用一段圆柱近似），返回 MeshInstance3D
static func tube_between(parent: Node3D, a: Vector3, b: Vector3, radius: float,
		color: Color) -> MeshInstance3D:
	var mid := (a + b) * 0.5
	var delta := b - a
	var length := delta.length()
	var mi := MeshKit.cylinder(parent, radius, maxf(0.05, length), mat(color), mid, Vector3.ZERO, 12)
	if length > 0.001:
		var up := Vector3.UP
		var dir := delta / length
		var axis := up.cross(dir)
		if axis.length() < 0.0001:
			axis = Vector3.RIGHT
		mi.basis = Basis(axis.normalized(), acos(clampf(up.dot(dir), -1.0, 1.0)))
	return mi

## 一整根线：多段折线 + 两端插头
static func cable_assembly(parent: Node3D, points: Array, color: Color, radius: float = 0.56) -> Node3D:
	var g := MeshKit.group(parent, "Cable")
	for i in points.size() - 1:
		tube_between(g, points[i], points[i + 1], radius, color)
	for i in [0, points.size() - 1]:
		var p: Vector3 = points[i]
		var plug := MeshKit.group(g, "Plug", p)
		box(plug, Vector3(3.2, 2.0, 3.0), BODY_DARK, Vector3.ZERO)
		box(plug, Vector3(2.2, 1.5, 1.4), color, Vector3(0, 0, 1.8))
	bake(g)
	return g

# ---------------------------------------------------------------- 保养道具

static func cloth(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Cloth")
	var colors := [Color("#8bd6c4"), Color("#71c4b2"), Color("#a7e3d4")]
	for i in 3:
		var s := 12.0 - i * 0.8
		box(g, Vector3(s, 1.1, s), colors[i], Vector3(0, 0.55 + i * 1.05, 0))
	g.set_meta("top", 5)
	bake(g)
	return g

static func spray_bottle(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Spray")
	ink(cyl(g, 3.4, 9.8, SKY, Vector3(0, 4.9, 0)), 0.22)
	cyl(g, 1.35, 3.0, PAPER, Vector3(0, 11.2, 0), Vector3.ZERO, 16)
	box(g, Vector3(2.2, 1.3, 4.4), PAPER_DEEP, Vector3(0, 12.6, 1.4))
	g.set_meta("top", 14)
	bake(g)
	return g

static func paper_stack(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "PaperStack")
	for i in 4:
		box(g, Vector3(11, 0.52, 11), Color("#faf6ec"), Vector3(0, 0.28 + i * 0.52, 0))
	g.set_meta("top", 4)
	bake(g)
	return g

static func corrosive_bottle(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Corrosive")
	ink(cyl(g, 3.3, 10.6, RED, Vector3(0, 5.3, 0), Vector3.ZERO, 18), 0.22)
	cyl(g, 1.5, 2.0, PAPER, Vector3(0, 11.6, 0), Vector3.ZERO, 14)
	box(g, Vector3(3.8, 3.8, 0.5), GOLD, Vector3(0, 5.8, 3.35))
	g.set_meta("top", 14)
	bake(g)
	return g

static func power_button(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "PowerButton")
	ink(box(g, Vector3(9.2, 9.2, 2.2), BODY, Vector3(0, 4.6, 0)), 0.25)
	var led := glow_block(g, Vector3(3.2, 3.2, 0.7), Color("#6fd4ff"), Vector3(0, 4.6, 1.25), 1.45)
	led.name = "PowerLed"
	g.set_meta("led", led)
	g.set_meta("top", 10)
	return g

static func plug(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Plug")
	ink(box(g, Vector3(8, 5.8, 4.2), PAPER, Vector3(0, 2.9, 0)), 0.22)
	box(g, Vector3(1.0, 2.2, 1.8), COPPER, Vector3(-2.2, -0.8, 0))
	box(g, Vector3(1.0, 2.2, 1.8), COPPER, Vector3(2.2, -0.8, 0))
	cyl(g, 0.65, 6.5, BODY_DARK, Vector3(0, 7.2, 0), Vector3.ZERO, 10)
	g.set_meta("top", 10)
	return g

# ---------------------------------------------------------------- 装机道具

static func motherboard(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Motherboard")
	ink(box(g, Vector3(48, 52, 1.8), BOARD, Vector3(0, 26, 0)), 0.5)
	# PCB 丝印：几道铜箔走线 + 芯片组散热片
	for i in 5:
		box(g, Vector3(30 - i * 4.0, 0.5, 0.25), Color("#2f7a5e"),
			Vector3(2.0, 8.0 + i * 6.0, 0.98), Vector3.ZERO, flat(Color("#2f7a5e")))
	box(g, Vector3(6.6, 15.5, 4.2), BODY_DARK, Vector3(-19.2, 41.5, 2.6))
	box(g, Vector3(3.4, 15.0, 3.0), SILVER, Vector3(-16.8, 34.5, 2.2))
	box(g, Vector3(14.5, 3.2, 3.0), SILVER, Vector3(-7.2, 47.6, 2.2))
	for i in 4:
		box(g, Vector3(1.8, 1.8, 1.6), BODY, Vector3(-13.2 + i * 3.2, 44.2, 1.6))
		cyl(g, 0.85, 1.6, SILVER, Vector3(-13.2 + i * 3.2, 41.8, 1.6), Vector3.ZERO, 12)
	# CPU 插座
	box(g, Vector3(13.2, 13.2, 1.2), BODY_DARK, Vector3(-7.5, 34.0, 1.35))
	box(g, Vector3(10.6, 10.6, 0.5), COPPER, Vector3(-7.5, 34.0, 1.95))
	box(g, Vector3(14.2, 1.1, 1.1), SILVER, Vector3(-7.5, 40.5, 1.9))
	box(g, Vector3(14.2, 1.1, 1.1), SILVER, Vector3(-7.5, 27.5, 1.9))
	# 四条内存槽
	for i in 4:
		var sx := 5.4 + i * 3.4
		box(g, Vector3(1.8, 22.5, 1.4), BODY_DARK if i % 2 == 0 else TEAL_DEEP, Vector3(sx, 34.0, 1.45))
		box(g, Vector3(2.1, 1.5, 1.8), PAPER, Vector3(sx, 46.0, 1.65))
		box(g, Vector3(2.1, 1.5, 1.8), PAPER, Vector3(sx, 22.0, 1.65))
	# 24-pin 供电 + PCIe x16 槽
	box(g, Vector3(2.4, 14.0, 2.0), BODY_DARK, Vector3(20.6, 33.0, 1.8))
	box(g, Vector3(28.5, 2.5, 2.2), SILVER, Vector3(-2.0, 14.5, 1.85))
	box(g, Vector3(27.0, 1.1, 0.8), INK, Vector3(-2.0, 14.5, 2.75))
	box(g, Vector3(2.4, 3.6, 2.0), GOLD, Vector3(13.4, 14.5, 2.1))
	box(g, Vector3(11.5, 9.6, 1.8), BODY, Vector3(14.2, 7.2, 1.7))
	g.set_meta("top", 60)
	return g

static func cpu_chip(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Cpu")
	box(g, Vector3(11.2, 1.1, 11.2), BOARD, Vector3(0, 0.55, 0))
	box(g, Vector3(1.5, 0.35, 1.5), GOLD, Vector3(-4.3, 1.12, 4.3))
	ink(box(g, Vector3(8.8, 0.9, 8.8), SILVER, Vector3(0, 1.5, 0)), 0.2)
	label3d(g, "CPU", Vector3(0, 2.05, 0), 2.6, Color("#26313c"))
	g.set_meta("top", 3.5)
	return g

static func ram_stick(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Ram")
	box(g, Vector3(29.5, 0.9, 0.7), GOLD, Vector3(0, 0.45, 0))
	ink(box(g, Vector3(31.5, 4.6, 1.6), TEAL, Vector3(0, 3.0, 0)), 0.22)
	box(g, Vector3(27.5, 1.4, 1.85), GOLD, Vector3(0, 3.0, 0.02))
	glow_block(g, Vector3(29.0, 0.45, 0.9), Color("#92e6ce"), Vector3(0, 5.45, 0), 1.28)
	g.set_meta("top", 6)
	return g

static func gpu_card(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "Gpu")
	box(g, Vector3(18.0, 1.1, 0.8), GOLD, Vector3(-4.0, 0.55, -0.4))
	ink(box(g, Vector3(36, 12.6, 4.4), BODY, Vector3(0, 7.2, 0)), 0.3)
	box(g, Vector3(36, 1.6, 5.2), SILVER, Vector3(0, 13.6, 0))
	box(g, Vector3(1.1, 14.5, 4.8), SILVER, Vector3(-18.2, 6.8, 0))
	for i in 3:
		var fx := -10.5 + i * 10.5
		cyl(g, 4.2, 0.8, BODY_DARK, Vector3(fx, 7.2, 2.2), Vector3(90, 0, 0), 22)
		cyl(g, 1.4, 1.1, SILVER, Vector3(fx, 7.2, 2.35), Vector3(90, 0, 0), 16)
	glow_block(g, Vector3(12.0, 0.6, 0.5), Color("#72d8ff"), Vector3(4.0, 12.6, 2.35), 1.38)
	g.set_meta("top", 15)
	return g

static func part_tray(parent: Node3D) -> Node3D:
	var g := MeshKit.group(parent, "PartTray")
	ink(box(g, Vector3(78, 1.6, 20), WOOD_DEEP, Vector3(0, 0.8, 0)), 0.4)
	box(g, Vector3(73.6, 0.5, 16.2), PAPER_DEEP, Vector3(0, 1.65, 0))
	return g

# ---------------------------------------------------------------- 屏幕面（无贴图，用纯色 + 光条代替程序化画面）

static func _screen_mat(mode: String) -> Material:
	match mode:
		"desktop":
			return Toon.flat(Color("#1d5a5e"))
		"console":
			return Toon.flat(Color("#22355c"))
		"laptop":
			return Toon.flat(Color("#274a4a"))
		"nosignal":
			return Toon.flat(Color("#213244"))
		_:
			return Toon.flat(SCREEN_OFF)

## 由调用方把「画面模式」翻译成屏幕面颜色（保持材质实例唯一，方便逐帧改色）
static func set_screen(device: Node3D, mode: String) -> void:
	if device == null or not device.has_meta("screenFace"):
		return
	var face := device.get_meta("screenFace") as MeshInstance3D
	if face == null:
		return
	var m := face.material_override as StandardMaterial3D
	if m == null:
		return
	match mode:
		"desktop":
			m.albedo_color = Color("#1d5a5e")
		"console":
			m.albedo_color = Color("#22355c")
		"laptop":
			m.albedo_color = Color("#274a4a")
		"nosignal":
			m.albedo_color = Color("#213244")
		_:
			m.albedo_color = SCREEN_OFF

## 改发光件的颜色（指示灯 / 屏幕光）
static func set_glow(node: Node3D, color: Color, energy: float = 1.5) -> void:
	if node == null:
		return
	var mi := node as GeometryInstance3D
	if mi == null:
		return
	var m := mi.material_override as StandardMaterial3D
	if m == null:
		return
	m.albedo_color = color
	m.emission = color
	m.emission_energy_multiplier = energy
