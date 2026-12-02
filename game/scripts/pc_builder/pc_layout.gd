class_name PcLayout
extends RefCounted
## 真实布局：把机箱、主板、各个接口的位置集中到一张表里（单位：厘米，1 = 10mm）。
## 与 .migrate-src/pc/layout.js 一一对应。
##
## 坐标约定：
##   +X 朝右（主板托盘 / 电源仓那一侧），-X 朝左（玻璃侧板）
##   +Y 朝上，+Z 朝前（前面板），-Z 朝后（后置 I/O / 背板）
##
## 所有部件的模型都按「装好以后的世界朝向」编写，局部原点 = 安装基准点，
## 于是安装 = 把 group 摆到 mount 上，再绕 X 轴转 orientation 度即可。

## 外壳尺寸 285 × 465 × 459 mm；glass/panel 是板厚；x*/y*/z* 是内腔与关键平面
const CASE := {
	"width": 28.5,
	"height": 46.5,
	"depth": 45.9,
	"glass": 0.35,
	"panel": 0.25,
	"x_left": -14.0,        # 左侧玻璃内表面
	"x_tray": 5.2,          # 主板托盘正面（主板铜柱装在这上面）
	"x_rear_chamber": 5.4,  # 托盘背面 = 右侧电源仓起点
	"x_right": 14.0,        # 右侧板内表面
	"y_floor": 0.8,         # 机箱内底面
	"y_ceil": 45.0,         # 顶盖内表面
	"z_back": -22.5,        # 背板内表面
	"z_front": 22.5,        # 前面板内表面
	"standoff": 0.55,       # 主板铜柱高度
}

## 主板：ATX 305 × 244，PCB 正面（装零件那一面）朝玻璃侧板
const BOARD := {
	"height": 30.5,
	"width": 24.4,
	"pcb": 0.16,
	"y0": 7.6,          # 板子下边缘
	"z0": -18.4,        # 板子后边缘
	"y1": 38.1,         # y0 + height
	"z1": 6.0,          # z0 + width
	"x": 4.49,          # CASE.xTray - standoff - pcb
}

## 板上各接口的位置（y/z 是接口中心；模型里再换算成相对板心的局部坐标）
const BOARD_FEATURES := {
	"socket": {"y": 29.5, "z": -9.2, "size": 4.0},
	# 四条 DDR5 插槽，从插座往前排，节距 7.8mm
	"dimm": {"centers": [-6.8, -6.02, -5.24, -4.46], "pitch": 0.78, "length": 13.3},
	"pcie": [
		{"y": 20.3, "z": -17.4, "length": 8.9},   # 第一条 x16
		{"y": 13.9, "z": -17.4, "length": 8.9},   # 第二条 x16
	],
	"m2": {"y": 22.6, "z": -12.4, "length": 8.0},
	"chipset": {"y": 10.5, "z": -5.9},
	"io": {"y": 35.9, "z": -10.5, "height": 4.4, "width": 15.8},
	"atx24": {"y": 30.1, "z": 4.6},
	"eps8": {"y": 37.6, "z": -6.4},
}

## 板外接口的插槽定义：拖拽时用来判定「放对位置没有」
## keyed 为空 = 没有防呆（能转，但转错了有后果）
const MOUNTS := {
	"case": {
		"axis": "y",
		"point": Vector3(0, 0, 0),
		"tolerance": 16.0,
		"keyed": [],
		"size": Vector3(28.5, 46.5, 45.9),
	},
	"motherboard": {
		"axis": "x",
		"point": Vector3(4.571, 7.6, -18.4),   # PCB 的左下后角
		"origin_offset": Vector3(0, 15.25, 12.2),
		"tolerance": 1.6,
		"keyed": [0],
		"size": Vector3(0.16, 30.5, 24.4),
	},
	"cpu": {
		"axis": "x",
		"point": Vector3(4.49, 29.5, -9.2),
		"tolerance": 0.75,
		"keyed": [0],
		"size": Vector3(1.2, 4.0, 4.0),
	},
	"cooler": {
		"axis": "x",
		"point": Vector3(3.49, 29.5, -9.2),    # CPU 顶盖上方
		"tolerance": 1.3,
		"keyed": [],
		"size": Vector3(16.5, 15.0, 16.2),
	},
	"ram": {
		"axis": "x",
		"point": Vector3(4.49, 0.0, 0.0),      # y/z 由具体插槽给
		"slots": [-6.02, -4.46],
		"tolerance": 0.8,
		"keyed": [0],
		"size": Vector3(3.3, 13.3, 0.85),
	},
	"gpu": {
		"axis": "x",
		"point": Vector3(4.49, 20.3, -17.4),
		"tolerance": 1.0,
		"keyed": [0],
		"size": Vector3(13.2, 5.4, 33.6),
	},
	"storage": {
		"axis": "x",
		"point": Vector3(4.49, 22.6, -8.4),
		"tolerance": 0.6,
		"keyed": [0],
		"size": Vector3(0.6, 2.2, 8.0),
	},
	"psu": {
		"axis": "x",
		"point": Vector3(9.7, 12.5, -6.0),
		"tolerance": 1.8,
		"keyed": [],
		"size": Vector3(8.6, 15.0, 16.0),
	},
}

## 每个类别自己的包围盒（局部坐标，原点 = 安装基准点，单位 cm）
const PART_BOXES := {
	"motherboard": {"min": Vector3(-0.08, -15.25, -12.2), "max": Vector3(0.08, 15.25, 12.2)},
	"cpu": {"min": Vector3(-0.5, -2.0, -2.0), "max": Vector3(0.02, 2.0, 2.0)},
	"cooler": {"min": Vector3(-16.5, -7.5, -8.1), "max": Vector3(0.1, 7.5, 8.1)},
	"ram": {"min": Vector3(-3.5, 0.0, -0.35), "max": Vector3(0.16, 13.3, 0.35)},
	"gpu": {"min": Vector3(-13.2, -5.4, -0.4), "max": Vector3(0.1, 0.6, 33.6)},
	"storage": {"min": Vector3(-0.6, -1.1, -4.0), "max": Vector3(0.05, 1.1, 4.0)},
	"psu": {"min": Vector3(-4.3, -7.5, -8.0), "max": Vector3(4.3, 7.5, 8.0)},
	"case": {"min": Vector3(-14.25, 0.0, -22.95), "max": Vector3(14.25, 46.5, 22.95)},
}

## 散热器的子盒：整台散热器套一个大盒子会把内存、显卡都算成干涉，
## 真机上真正会撞的是「塔身」和「正面风扇」，所以单独列出来做检查。
const COOLER_SUBBOXES := [
	{"name": "扣具底座", "min": Vector3(-1.0, -2.4, -2.4), "max": Vector3(0.2, 2.4, 2.4)},
	{"name": "塔身（前）", "min": Vector3(-15.9, -7.3, 2.2), "max": Vector3(-3.4, 7.3, 6.8)},
	{"name": "塔身（后）", "min": Vector3(-15.9, -7.3, -6.8), "max": Vector3(-3.4, 7.3, -2.2)},
	{"name": "正面风扇", "min": Vector3(-15.9, -7.25, 6.6), "max": Vector3(-2.3, 7.25, 9.0)},
	{"name": "中间风扇", "min": Vector3(-15.9, -7.25, -0.2), "max": Vector3(-2.3, 7.25, 2.2)},
]

## 每个类别参与干涉检查的子盒；没有列出来的用 PART_BOXES
const SUBBOXES := {
	"cooler": COOLER_SUBBOXES,
	"ram": [
		{"name": "内存 1", "min": Vector3(-3.5, 0.0, -0.35), "max": Vector3(0.16, 13.3, 0.35)},
		{"name": "内存 2", "min": Vector3(-3.5, 0.0, -0.35), "max": Vector3(0.16, 13.3, 0.35)},
	],
}

# ---------------------------------------------------------------- 几何工具

## 机箱内部可用空间（物理碰撞用）
static func interior_bounds() -> Dictionary:
	return {
		"min": Vector3(CASE["x_left"], CASE["y_floor"], CASE["z_back"]),
		"max": Vector3(CASE["x_right"], CASE["y_ceil"], CASE["z_front"]),
	}

## 某个轴上的「装好以后中心点」——机箱是特例（原点在底面中心）
static func mount_point(category: String, slot_index: int = 0) -> Vector3:
	var mount: Dictionary = MOUNTS.get(category, {})
	if mount.is_empty():
		return Vector3.ZERO
	if category == "ram":
		var slots: Array = mount["slots"]
		var z: float = slots[mini(slot_index, slots.size() - 1)]
		return Vector3(BOARD["x"], BOARD["y1"] - BOARD_FEATURES["dimm"]["length"], z)
	if category == "motherboard":
		var point: Vector3 = mount["point"]
		var offset: Vector3 = mount["origin_offset"]
		return point + Vector3(0.0, offset.y, offset.z)
	return mount["point"]

## 旋转 90° 的整数倍时，AABB 可以直接交换 Y/Z 两个半长
static func rotate_box(box: Dictionary, degrees: float) -> Dictionary:
	var steps: int = posmod(int(round(degrees / 90.0)), 4)
	var bmin: Vector3 = box["min"]
	var bmax: Vector3 = box["max"]
	if steps % 2 == 0:
		if steps == 2:
			# 绕 X 轴转 180°：只有 Y/Z 变号，X（离主板的距离）不变
			return {
				"min": Vector3(bmin.x, -bmax.y, -bmax.z),
				"max": Vector3(bmax.x, -bmin.y, -bmin.z),
			}
		return {"min": bmin, "max": bmax}
	# 绕 X 轴转 90°：y' = -z, z' = y
	var lo := Vector3(INF, INF, INF)
	var hi := Vector3(-INF, -INF, -INF)
	for xi in [bmin.x, bmax.x]:
		for yi in [bmin.y, bmax.y]:
			for zi in [bmin.z, bmax.z]:
				var ny: float = -zi if steps == 1 else zi
				var nz: float = yi if steps == 1 else -yi
				lo = Vector3(minf(lo.x, xi), minf(lo.y, ny), minf(lo.z, nz))
				hi = Vector3(maxf(hi.x, xi), maxf(hi.y, ny), maxf(hi.z, nz))
	return {"min": lo, "max": hi}

## AABB 平移
static func translate_box(box: Dictionary, offset: Vector3) -> Dictionary:
	return {"min": (box["min"] as Vector3) + offset, "max": (box["max"] as Vector3) + offset}

## 两个 AABB 是否相交（留一点公差，贴着不算撞）
static func boxes_overlap(a: Dictionary, b: Dictionary, epsilon: float = 0.05) -> bool:
	var amin: Vector3 = a["min"]
	var amax: Vector3 = a["max"]
	var bmin: Vector3 = b["min"]
	var bmax: Vector3 = b["max"]
	return (amin.x < bmax.x - epsilon and bmin.x < amax.x - epsilon
		and amin.y < bmax.y - epsilon and bmin.y < amax.y - epsilon
		and amin.z < bmax.z - epsilon and bmin.z < amax.z - epsilon)

## 相交体积（cm³），用来判断碰撞严重程度
static func overlap_volume(a: Dictionary, b: Dictionary) -> float:
	var amin: Vector3 = a["min"]
	var amax: Vector3 = a["max"]
	var bmin: Vector3 = b["min"]
	var bmax: Vector3 = b["max"]
	var volume := 1.0
	var overlaps := [
		minf(amax.x, bmax.x) - maxf(amin.x, bmin.x),
		minf(amax.y, bmax.y) - maxf(amin.y, bmin.y),
		minf(amax.z, bmax.z) - maxf(amin.z, bmin.z),
	]
	for value in overlaps:
		if value <= 0.0:
			return 0.0
		volume *= value
	return volume

## 按具体型号算包围盒：机箱内腔是固定的，但显卡长度、散热器高度各家不同。
## 没给 part 时退回该类别的基础盒子。
static func part_box(category: String, part: Dictionary = {}) -> Dictionary:
	if not PART_BOXES.has(category):
		return {}
	var base: Dictionary = PART_BOXES[category]
	if part.is_empty():
		return base
	var box := {"min": base["min"], "max": base["max"]}
	if category == "cooler":
		var height := float((part.get("metrics", {}) as Dictionary).get("heightMM", 165))
		box["min"] = Vector3(-(height / 10.0), base["min"].y, base["min"].z)
	if category == "gpu":
		var length := float((part.get("metrics", {}) as Dictionary).get("lengthMM", 336))
		box["max"] = Vector3(base["max"].x, base["max"].y, length / 10.0)
	return box

## 世界 AABB（安装位置 + 旋转），给拾取 / 选中框用
static func world_box(category: String, degrees: float, part: Dictionary = {}, slot_index: int = 0) -> Dictionary:
	var box := part_box(category, part)
	if box.is_empty():
		return {}
	return translate_box(rotate_box(box, degrees), mount_point(category, slot_index))
