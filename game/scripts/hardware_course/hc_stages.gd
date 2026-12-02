class_name HcStages
extends RefCounted
## 四个舞台的具体布景（对应 world.js 的 buildIntro / buildConnect / buildCare / buildBuild）。
##
## make() 只搭静态几何 + 注册可点热区；update() 按 visual_state() 的纯数据摆位置、换颜色。
## 所有坐标沿用原作的舞台单位：桌面 y = 14，后墙 z = -56，原点在舞台中心地面上。

const P := preload("res://scripts/hardware_course/hc_props.gd")
const HcCourse := preload("res://scripts/hardware_course/hc_course.gd")

const DESK_Y := 14.0

const DEVICE_IDS := ["monitor", "host", "keyboard", "mouse", "laptop"]
const DEVICE_NAMES := {
	"host": "主机", "monitor": "显示器", "keyboard": "键盘", "mouse": "鼠标",
	"laptop": "笔记本", "console": "游戏主机",
}

# 桌面落位 / 零件盘位（原作 buildIntro 的 deskSpots / traySpots）
const TRAY_SPOTS := {
	"host": Vector3(-56, DESK_Y + 1.2, 39),
	"monitor": Vector3(-26, DESK_Y + 1.2, 39),
	"keyboard": Vector3(2, DESK_Y + 1.2, 39),
	"mouse": Vector3(26, DESK_Y + 1.2, 39),
	"laptop": Vector3(54, DESK_Y + 1.2, 39),
}
const DESK_SPOTS := {
	"host": Vector3(-54, DESK_Y, -8),
	"monitor": Vector3(-8, DESK_Y, -10),
	"keyboard": Vector3(-8, DESK_Y, 12),
	"mouse": Vector3(22, DESK_Y, 13),
}

const ZONE_Y := {"top": 28.8, "mid": 22.5, "bottom": 16.2}

# ---------------------------------------------------------------- 入口

static func make(stage_id: String, parent: Node3D, register: Callable) -> Dictionary:
	match stage_id:
		"intro":
			return _make_intro(parent, register)
		"connect":
			return _make_connect(parent, register)
		"care":
			return _make_care(parent, register)
		"build":
			return _make_build(parent, register)
	return {}

static func update(stage_id: String, refs: Dictionary, visual: Dictionary, instant: bool) -> void:
	if refs.is_empty():
		return
	match stage_id:
		"intro":
			_update_intro(refs, visual, instant)
		"connect":
			_update_connect(refs, visual, instant)
		"care":
			_update_care(refs, visual, instant)
		"build":
			_update_build(refs, visual, instant)

# ---------------------------------------------------------------- 认识电脑

static func _make_intro(parent: Node3D, register: Callable) -> Dictionary:
	var root := MeshKit.group(parent, "IntroStage")
	var refs := {
		"devices": {}, "tags": {}, "rings": {}, "tiles": {}, "bins": {}, "tokens": {},
	}

	root.add_child(P.desk(null, 148, 76, DESK_Y, 13))
	# 桌面前缘内嵌浅色零件托盘
	P.box(root, Vector3(144, 0.9, 21), P.PAPER_DEEP, Vector3(0, DESK_Y + 0.45, 39))
	P.box(root, Vector3(140, 0.45, 18.4), P.PAPER, Vector3(0, DESK_Y + 0.95, 39))

	for id in DEVICE_IDS:
		var mesh: Node3D
		match id:
			"monitor":
				mesh = P.monitor(root, "off")
			"host":
				mesh = P.host(root)
			"keyboard":
				mesh = P.keyboard(root)
			"mouse":
				mesh = P.mouse(root)
			_:
				mesh = P.laptop(root)
		mesh.position = TRAY_SPOTS[id]
		mesh.name = "Device_" + String(id)
		refs["devices"][id] = mesh
		var size := Vector3(24, 42, 24)
		var center := Vector3(0, 20, 0)
		match String(id):
			"monitor":
				size = Vector3(44, 38, 18)
				center = Vector3(0, 18, 0)
			"keyboard":
				size = Vector3(42, 9, 16)
				center = Vector3(0, 3, 0)
			"mouse":
				size = Vector3(12, 8, 16)
				center = Vector3(0, 3, 0)
			"laptop":
				size = Vector3(38, 28, 28)
				center = Vector3(0, 12, 0)
		# 点桌面上的设备 = 贴标签；点零件盘里的设备 = 拿起（具体语义由主控按当前状态解析）
		_hot(register, mesh, {"type": "intro-device", "device": id},
			String(DEVICE_NAMES[id]), size, center)

		var tag := P.plate(root, String(DEVICE_NAMES[id]), Vector3.ZERO, Vector2(13, 4.2), 2.2)
		tag.visible = false
		refs["tags"][id] = tag

	# 桌面四个落位：金色圆环 + 透明点击区
	for slot_id in ["monitor", "host", "keyboard", "mouse"]:
		var spot: Vector3 = DESK_SPOTS[slot_id]
		var ring := P.disc(root, 11.0 if slot_id == "monitor" else 9.0, 0.3, P.GOLD,
			Vector3(spot.x, DESK_Y + 0.25, spot.z), 0.7)
		ring.visible = false
		refs["rings"][slot_id] = ring
		var pad_w := 22.0 if slot_id == "mouse" else 30.0
		var pad := MeshKit.group(root, "SlotPad_" + slot_id, Vector3(spot.x, DESK_Y + 2.4, spot.z))
		_hot(register, pad, {"type": "intro-slot", "slot": slot_id},
			String(DEVICE_NAMES[slot_id]) + "位", Vector3(pad_w, 8, 32), Vector3.ZERO)

	# 后墙标签轨道 + 四个名称标签
	P.box(root, Vector3(108, 1.8, 2.2), P.WOOD, Vector3(0, 56, -53.2))
	for i in 4:
		var device_id: String = ["monitor", "host", "keyboard", "mouse"][i]
		var x := -39.0 + float(i) * 26.0
		var sign_node := P.plate(root, String(DEVICE_NAMES[device_id]), Vector3(x, 61.8, -52.2),
			Vector2(20, 6.4), 3.0, P.PAPER, P.TEAL_DEEP, P.INK)
		_hot(register, sign_node, {"type": "intro-label", "label": device_id},
			"贴标签：" + String(DEVICE_NAMES[device_id]), Vector3(22, 8, 5), Vector3.ZERO)

	# 左侧木质部件卡展架
	var rack := MeshKit.group(root, "CardRack", Vector3(-93, 0.55, 4), Vector3(0, 16, 0))
	P.box(rack, Vector3(22, 70, 2.4), P.WOOD_DEEP, Vector3(0, 35, -3))
	P.box(rack, Vector3(24, 2.2, 12), P.WOOD, Vector3(0, 1.1, 1))
	for i in 4:
		P.box(rack, Vector3(18, 1.4, 5.5), P.WOOD, Vector3(0, 10 + i * 15, 0.4))
	var card_info := {
		"cpu": ["CPU", Color("#f3d8a2"), "▣"],
		"ram": ["内存", Color("#cde4f2"), "▤"],
		"gpu": ["显卡", Color("#e2d3ec"), "▦"],
		"storage": ["硬盘", Color("#d8e8d1"), "▥"],
	}
	var card_index := 0
	for card_id in ["cpu", "ram", "gpu", "storage"]:
		var info: Array = card_info[card_id]
		var tile := P.card_tile(rack, info[1], String(info[2]), String(info[0]))
		tile.position = Vector3(0, 16.5 + card_index * 15.0, 1.6)
		refs["tiles"][card_id] = tile
		_hot(register, tile, {"type": "intro-pick-card", "id": card_id},
			String(info[0]) + "卡片", Vector3(16, 12, 6), Vector3.ZERO)
		card_index += 1

	# 右侧抬高式分类箱边桌
	P.box(root, Vector3(50, 2.0, 52), P.WOOD, Vector3(97, 7.0, 4))
	for sx in [76.0, 118.0]:
		for sz in [-18.0, 26.0]:
			P.box(root, Vector3(3.0, 6.2, 3.0), P.WOOD_DEEP, Vector3(sx, 3.6, sz))
	var bin_index := 0
	for bin in HcCourse.BINS:
		var bid := String(bin["id"])
		var label := String(bin["label"]).split("（")[0]
		var bucket := P.bin(root, label)
		bucket.position = Vector3(86 + float(bin_index % 2) * 23.0, 8.0,
			-8.0 + floorf(float(bin_index) / 2.0) * 24.0)
		refs["bins"][bid] = bucket
		_hot(register, bucket, {"type": "intro-drop-card", "bin": bid}, label + "箱",
			Vector3(21, 20, 20), Vector3(0, 8, 0))
		bin_index += 1

	return refs

static func _update_intro(refs: Dictionary, visual: Dictionary, instant: bool) -> void:
	var intro: Dictionary = visual["intro"]
	var desk: Dictionary = intro["desk"]
	var labels: Dictionary = intro["labels"]
	var picked := String(intro["picked"])
	var picked_card := String(intro["pickedCard"])

	for id in DEVICE_IDS:
		var mesh: Node3D = refs["devices"][id]
		var placed := false
		for slot_id in desk.keys():
			if String(desk[slot_id]) == id:
				placed = true
		var spot: Vector3 = DESK_SPOTS[id] if placed else TRAY_SPOTS[id]
		_move(mesh, spot, 0.5, instant)
		if id == "monitor":
			P.set_screen(mesh, "desktop" if labels.has("monitor") else ("nosignal" if placed else "off"))
		var tag: Node3D = refs["tags"][id]
		tag.visible = labels.has(id)
		if tag.visible:
			var top := 24.0
			match String(id):
				"monitor":
					top = 36.0
				"host":
					top = 40.0
			tag.position = Vector3(spot.x, spot.y + top + 7.0, spot.z)
		_scale(mesh, 1.09 if picked == id else 1.0, instant)
		var ring: Node3D = refs["rings"].get(id, null)
		if ring != null:
			ring.visible = picked == id

	for card_id in refs["tiles"].keys():
		var tile: Node3D = refs["tiles"][card_id]
		var dropped: bool = intro["cards"].has(card_id)
		tile.visible = not dropped
		if dropped:
			if not refs["tokens"].has(card_id):
				var bin_id := String(intro["cards"][card_id])
				var bucket: Node3D = refs["bins"].get(bin_id, null)
				if bucket == null:
					continue
				var fresh_token := P.box(bucket, Vector3(5.2, 5.2, 5.2), Color("#f2d7a1"))
				refs["tokens"][card_id] = fresh_token
			var token: Node3D = refs["tokens"][card_id]
			var count: int = refs["tokens"].keys().size()
			_move(token, Vector3(-4.0 + float(count) * 2.4, 11.5, -2.5 + float(count % 2) * 4.5), 0.4, instant)
		_scale(tile, 1.12 if picked_card == card_id else 1.0, instant)

	for bin_id in refs["bins"].keys():
		_scale(refs["bins"][bin_id], 1.04 if picked_card != "" else 1.0, instant)

# ---------------------------------------------------------------- 虚拟连线

static func _make_connect(parent: Node3D, register: Callable) -> Dictionary:
	var root := MeshKit.group(parent, "ConnectStage")
	var refs := {
		"devices": {}, "ports": {}, "anchors": {}, "spools": {}, "scene_tags": {},
		"cable_root": null, "cable_sig": "",
	}

	root.add_child(P.desk(null, 166, 70, DESK_Y, 8))

	var monitor := P.monitor(root, "nosignal")
	monitor.position = Vector3(8, DESK_Y, -12)
	monitor.name = "ConnectMonitor"

	var pc := P.host(root)
	pc.position = Vector3(-52, DESK_Y, 10)
	pc.name = "ConnectHost"

	var console_box := P.console_box(root)
	console_box.position = Vector3(56, DESK_Y, 14)
	console_box.name = "ConnectConsole"

	refs["devices"] = {"monitor": monitor, "pc": pc, "console": console_box}

	var port_specs := [
		["monitor", "hdmi", "HDMI", Vector3(-7, 7.6, 2.2)],
		["monitor", "dp", "DP", Vector3(7, 7.6, 2.2)],
		["pc", "hdmi", "HDMI", Vector3(-5, 9.6, 11.4)],
		["pc", "dp", "DP", Vector3(5, 9.6, 11.4)],
		["console", "hdmi", "HDMI", Vector3(0, 5.6, 14.4)],
	]
	for spec in port_specs:
		var device := String(spec[0])
		var port := String(spec[1])
		var label := String(spec[2])
		var local: Vector3 = spec[3]
		var accent := Color("#5ce0c4") if port == "hdmi" else Color("#6cb8ff")
		var block := P.port_block(refs["devices"][device], label, accent)
		block.position = local
		refs["ports"][device] = refs["ports"].get(device, {})
		refs["ports"][device][port] = block
		refs["anchors"][device] = refs["anchors"].get(device, {})
		refs["anchors"][device][port] = local + Vector3(0, 0, 1.4)
		_hot(register, block, {"type": "connect-port", "device": device, "port": port},
			label + " 端口", Vector3(9, 6, 5), Vector3.ZERO)

	# 左侧独立理线边台 + 两个线轴
	P.box(root, Vector3(24, 2.2, 76), P.PAPER_DEEP, Vector3(-99, DESK_Y - 1.1, 3))
	for sx in [-108.0, -90.0]:
		for sz in [-31.0, 37.0]:
			P.box(root, Vector3(2.8, DESK_Y - 2.6, 2.8), P.WOOD_DEEP,
				Vector3(sx, 0.55 + (DESK_Y - 2.6) * 0.5, sz))
	var spool_index := 0
	for cable_id in ["hdmi", "dp"]:
		var color := P.TEAL if cable_id == "hdmi" else P.BLUE
		var spool := P.cable_spool(root, color, String(HcCourse.CABLES[cable_id]["name"]))
		spool.position = Vector3(-99, DESK_Y, -14.0 + float(spool_index) * 34.0)
		refs["spools"][cable_id] = spool
		_hot(register, spool, {"type": "connect-cable", "cable": cable_id},
			String(HcCourse.CABLES[cable_id]["name"]), Vector3(15, 14, 15), Vector3(0, 6, 0))
		spool_index += 1

	# 场景提示牌（后墙匾额下方）
	for scene_id in ["pc", "console"]:
		var text := "当前场景：" + String(HcCourse.SCENES[scene_id]["label"])
		var tag := P.plate(root, text, Vector3(0, 62, -46), Vector2(70, 6.6), 3.0,
			Color("#182532"), P.PAPER, P.GOLD)
		tag.visible = false
		refs["scene_tags"][scene_id] = tag

	refs["cable_root"] = MeshKit.group(root, "Cables")
	return refs

static func _anchor_of(refs: Dictionary, device: String, port: String) -> Vector3:
	var device_node: Node3D = refs["devices"].get(device, null)
	if device_node == null:
		return Vector3.ZERO
	var local: Vector3 = refs["anchors"].get(device, {}).get(port, Vector3.ZERO)
	return device_node.position + local

static func _update_connect(refs: Dictionary, visual: Dictionary, instant: bool) -> void:
	var connect: Dictionary = visual["connect"]
	var scene := String(connect["scene"])
	var cable := String(connect["cable"])
	var pending: Dictionary = connect["pending"]

	for scene_id in refs["scene_tags"].keys():
		(refs["scene_tags"][scene_id] as Node3D).visible = String(scene_id) == scene

	var spool_index := 0
	for cable_id in refs["spools"].keys():
		var spool: Node3D = refs["spools"][cable_id]
		var base := Vector3(-99, DESK_Y, -14.0 + float(spool_index) * 34.0)
		_move(spool, base + Vector3(0, 5.5 if cable == cable_id else 0.0, 0), 0.3, instant)
		_scale(spool, 1.12 if cable == cable_id else 1.0, instant)
		spool_index += 1

	# 端口指示灯
	var connected := {}
	for link in connect["links"]:
		connected["%s:%s" % [String(link["from"]["device"]), String(link["from"]["port"])]] = true
		connected["%s:%s" % [String(link["to"]["device"]), String(link["to"]["port"])]] = true
	for device_id in refs["ports"].keys():
		for port_id in refs["ports"][device_id].keys():
			var block: Node3D = refs["ports"][device_id][port_id]
			var key := "%s:%s" % [String(device_id), String(port_id)]
			var is_connected: bool = connected.has(key)
			var is_pending := not pending.is_empty() \
				and String(pending.get("device", "")) == String(device_id) \
				and String(pending.get("port", "")) == String(port_id)
			var color := Color("#5ce0c4") if String(port_id) == "hdmi" else Color("#6cb8ff")
			if is_connected:
				color = Color("#55f0b8")
			elif is_pending:
				color = Color("#ffc857")
			P.set_glow(block.get_meta("led", null), color, 1.65 if (is_connected or is_pending) else 1.35)

	# 线缆：签名变了才重建
	var wanted := ""
	for link in connect["links"]:
		wanted += "%s|%s:%s|%s:%s;" % [String(link["cable"]), String(link["from"]["device"]),
			String(link["from"]["port"]), String(link["to"]["device"]), String(link["to"]["port"])]
	if wanted != String(refs["cable_sig"]):
		refs["cable_sig"] = wanted
		var holder: Node3D = refs["cable_root"]
		for child in holder.get_children():
			child.queue_free()
		for link in connect["links"]:
			var a := _anchor_of(refs, String(link["from"]["device"]), String(link["from"]["port"]))
			var b := _anchor_of(refs, String(link["to"]["device"]), String(link["to"]["port"]))
			var p1 := Vector3(a.x, maxf(DESK_Y + 4.5, a.y + 1.5), a.z + 7.0)
			var p3 := Vector3(b.x, maxf(DESK_Y + 4.5, b.y + 1.5), b.z + 7.0)
			var mid := Vector3((a.x + b.x) * 0.5, maxf(maxf(a.y, b.y), DESK_Y + 7.0) + 6.5,
				minf(maxf(a.z, b.z) + 12.0, 39.0))
			var color := Color("#22a390") if String(link["cable"]) == "hdmi" else Color("#3b86d6")
			P.cable_assembly(holder, [a, p1, mid, p3, b], color, 0.58)

	var has_link: bool = not (connect["links"] as Array).is_empty()
	P.set_screen(refs["devices"]["monitor"],
		("console" if scene == "console" else "desktop") if has_link else "nosignal")

	var active := ["pc", "monitor"] if scene == "pc" else ["console", "monitor"]
	for id in refs["devices"].keys():
		_scale(refs["devices"][id], 1.0 if active.has(id) else 0.94, instant)

# ---------------------------------------------------------------- 保养判断

static func _make_care(parent: Node3D, register: Callable) -> Dictionary:
	var root := MeshKit.group(parent, "CareStage")
	var refs := {
		"zones": {}, "tools": {}, "strength": {}, "monitor": null, "plug": null,
		"power_led": null,
	}

	root.add_child(P.desk(null, 172, 74, DESK_Y, 8))

	var monitor := P.monitor(root, "desktop")
	monitor.position = Vector3(-24, DESK_Y, -8)
	monitor.name = "CareMonitor"
	refs["monitor"] = monitor

	for zid in ["top", "mid", "bottom"]:
		var y: float = ZONE_Y[zid]
		var zone_mat := Toon.flat(Color(0.36, 0.42, 0.37, 0.55), true, true)
		var zone := MeshKit.quad(monitor, Vector2(34.6, 6.2), zone_mat, Vector3(0, y, 1.38))
		zone.name = "Zone_" + String(zid)
		refs["zones"][zid] = zone
		var pad := MeshKit.group(monitor, "ZonePad_" + String(zid), Vector3(0, y, 2.4))
		_hot(register, pad, {"type": "care-wipe", "zone": zid},
			"擦" + String({"top": "上区", "mid": "中区", "bottom": "下区"}[zid]),
			Vector3(36, 7.2, 5), Vector3.ZERO)

	# 电源开关座 + 电源键
	P.box(root, Vector3(14, 9, 11), P.BODY_DARK, Vector3(-68, DESK_Y + 4.5, 20))
	var power := P.power_button(root)
	power.position = Vector3(-68, DESK_Y + 9, 20)
	refs["power_led"] = power.get_meta("led", null)
	_hot(register, power, {"type": "care-power"}, "电源键", Vector3(11, 11, 5), Vector3(0, 4.6, 0))

	# 桌面插线板 + 可拔出插头
	P.box(root, Vector3(20, 6.2, 12), P.BODY_DARK, Vector3(62, DESK_Y + 3.1, 22))
	P.box(root, Vector3(4.8, 1.6, 3.0), P.COPPER, Vector3(58, DESK_Y + 6.6, 22))
	P.box(root, Vector3(4.8, 1.6, 3.0), P.COPPER, Vector3(66, DESK_Y + 6.6, 22))
	var plug := P.plug(root)
	plug.position = Vector3(62, DESK_Y + 7.4, 22)
	refs["plug"] = plug
	_hot(register, plug, {"type": "care-unplug"}, "插头", Vector3(12, 10, 8), Vector3(0, 3, 0))

	# 右后方清洁工具架
	var shelf_y := DESK_Y + 8.5
	P.box(root, Vector3(68, 1.8, 24), P.PAPER_DEEP, Vector3(36, shelf_y, -18))
	P.box(root, Vector3(2.6, 8.5, 2.6), P.WOOD_DEEP, Vector3(8, DESK_Y + 4.25, -24))
	P.box(root, Vector3(2.6, 8.5, 2.6), P.WOOD_DEEP, Vector3(64, DESK_Y + 4.25, -24))

	var tool_builders := {
		"microfiber": "cloth", "spray": "spray", "paper": "paper", "corrosive": "corrosive",
	}
	var tool_index := 0
	for tool_id in ["microfiber", "spray", "paper", "corrosive"]:
		var tool: Node3D
		match String(tool_builders[tool_id]):
			"cloth":
				tool = P.cloth(root)
			"spray":
				tool = P.spray_bottle(root)
			"paper":
				tool = P.paper_stack(root)
			_:
				tool = P.corrosive_bottle(root)
		tool.position = Vector3(12.0 + float(tool_index) * 16.0, shelf_y + 1.0, -18)
		tool.name = "Tool_" + String(tool_id)
		refs["tools"][tool_id] = tool
		_hot(register, tool, {"type": "care-tool", "tool": tool_id},
			String(HcCourse.TOOLS[tool_id]["name"]), Vector3(15, 15, 15), Vector3(0, 6, 0))
		tool_index += 1

	var stow_pad := MeshKit.group(root, "StowPad", Vector3(36, shelf_y + 5, -18))
	_hot(register, stow_pad, {"type": "care-stow"}, "收起工具", Vector3(70, 26, 26), Vector3.ZERO)

	# 桌面正前方力度切换键
	var strength_specs := [["light", "轻擦", -4.0], ["heavy", "重压", 20.0]]
	for spec in strength_specs:
		var sid := String(spec[0])
		var text := String(spec[1])
		var x: float = spec[2]
		P.box(root, Vector3(18, 4.4, 13), P.BODY, Vector3(x, DESK_Y + 2.2, 31))
		var pad_mat := Toon.flat(P.PAPER)
		var pad := MeshKit.box(root, Vector3(14, 2.0, 9.6), pad_mat, Vector3(x, DESK_Y + 4.8, 31))
		pad.name = "Strength_" + sid
		refs["strength"][sid] = pad
		P.label3d(root, text, Vector3(x, DESK_Y + 10.4, 31), 3.0, P.INK, {"billboard": true})
		_hot(register, pad, {"type": "care-strength", "strength": sid}, "力度：" + text,
			Vector3(16, 8, 12), Vector3.ZERO)

	return refs

static func _update_care(refs: Dictionary, visual: Dictionary, instant: bool) -> void:
	var care: Dictionary = visual["care"]
	var zones: Dictionary = care["zones"]
	var tool := String(care["tool"])

	for zid in refs["zones"].keys():
		var zone: MeshInstance3D = refs["zones"][zid]
		var state := String(zones.get(zid, "dirty"))
		var m := zone.material_override as StandardMaterial3D
		if m != null:
			var color := Color(0.36, 0.42, 0.37)
			var alpha := 0.95
			match state:
				"clean":
					color = Color(0.68, 0.92, 0.84)
					alpha = 0.35
				"mark":
					color = Color(0.69, 0.38, 0.31)
				"water":
					color = Color(0.50, 0.66, 0.79)
				"hazard":
					color = Color(0.66, 0.26, 0.24)
			m.albedo_color = Color(color.r, color.g, color.b, alpha)

	var monitor: Node3D = refs["monitor"]
	P.set_screen(monitor, "desktop" if bool(care["powered"]) else "off")
	P.set_glow(refs["power_led"], Color("#6fd4ff") if bool(care["powered"]) else Color("#2b3640"),
		1.55 if bool(care["powered"]) else 1.0)
	P.set_glow(monitor.get_meta("powerLed", null),
		Color("#8be8cc") if bool(care["powered"]) else Color("#2b3640"),
		1.45 if bool(care["powered"]) else 1.0)

	var plug: Node3D = refs["plug"]
	_move(plug, Vector3(62, DESK_Y + 7.4, 22) if bool(care["plugged"]) else Vector3(76, DESK_Y + 1.2, 31),
		0.45, instant)

	var tool_index := 0
	for tool_id in refs["tools"].keys():
		var node: Node3D = refs["tools"][tool_id]
		var active := tool == String(tool_id)
		var shelf_y := DESK_Y + 8.5
		_move(node, Vector3(12.0 + float(tool_index) * 16.0, shelf_y + (5.2 if active else 1.0), -18), 0.3, instant)
		_scale(node, 1.12 if active else 1.0, instant)
		tool_index += 1

	var strength := String(care["strength"])
	for sid in refs["strength"].keys():
		var pad: MeshInstance3D = refs["strength"][sid]
		var m := pad.material_override as StandardMaterial3D
		if m != null:
			var color := P.PAPER
			if strength == String(sid):
				color = P.GREEN if String(sid) == "light" else P.RED
			m.albedo_color = color
		_scale(pad, 1.08 if strength == String(sid) else 1.0, instant)

# ---------------------------------------------------------------- 虚拟装机

static func _make_build(parent: Node3D, register: Callable) -> Dictionary:
	var root := MeshKit.group(parent, "BuildStage")
	var refs := {"board": null, "parts": {}, "rings": {}, "tray": null, "board_glow": null}

	root.add_child(P.desk(null, 172, 74, DESK_Y, 8))

	# 主板测试支架
	P.box(root, Vector3(64, 56, 3.6), P.BODY_DARK, Vector3(0, DESK_Y + 28, -17.5))
	P.box(root, Vector3(6, 2.2, 16), P.BODY, Vector3(-26, DESK_Y + 1.1, -13))
	P.box(root, Vector3(6, 2.2, 16), P.BODY, Vector3(26, DESK_Y + 1.1, -13))

	var glow_mat := Toon.flat(Color(0.12, 0.50, 0.45, 0.12), true, true)
	var board_glow := MeshKit.quad(root, Vector2(58, 52), glow_mat, Vector3(0, DESK_Y + 28, -15.0))
	refs["board_glow"] = board_glow

	var board_pos := Vector3(0, DESK_Y + 2, -13.5)
	var board := P.motherboard(root)
	board.position = board_pos
	refs["board"] = board

	var slot_local := {
		"cpu": Vector3(-7.5, 34.0, 2.2),
		"ram": Vector3(8.8, 34.0, 1.8),
		"gpu": Vector3(-2.0, 12.2, 4.4),
	}
	var slot_labels := {"cpu": "CPU 槽", "ram": "内存槽", "gpu": "显卡槽"}
	for part_id in ["cpu", "ram", "gpu"]:
		var local: Vector3 = slot_local[part_id]
		var ring := P.disc(board, 8.2, 0.4, P.GOLD, local + Vector3(0, 0, 0.6), 0.45)
		ring.visible = false
		refs["rings"][part_id] = ring
		var pad := MeshKit.group(board, "SlotPad_" + String(part_id), local + Vector3(0, 0, 1.8))
		_hot(register, pad, {"type": "build-place", "slot": part_id},
			String(slot_labels[part_id]), Vector3(22, 22, 8), Vector3.ZERO)

	var tray := P.part_tray(root)
	tray.position = Vector3(0, DESK_Y, 27)
	refs["tray"] = tray

	var cpu := P.cpu_chip(root)
	var ram := P.ram_stick(root)
	var gpu := P.gpu_card(root)
	refs["parts"] = {"cpu": cpu, "ram": ram, "gpu": gpu}
	var tray_spots := {
		"cpu": Vector3(-26, DESK_Y + 1.9, 27),
		"ram": Vector3(0, DESK_Y + 1.9, 27),
		"gpu": Vector3(27, DESK_Y + 1.9, 27),
	}
	refs["tray_spots"] = tray_spots
	refs["slot_world"] = {
		"cpu": board_pos + Vector3(-7.5, 34.0, 2.2),
		"ram": board_pos + Vector3(8.8, 34.0, 1.8),
		"gpu": board_pos + Vector3(-2.0, 12.2, 4.4),
	}
	var hot_sizes := {
		"cpu": [Vector3(14, 5, 14), Vector3(0, 1, 0)],
		"ram": [Vector3(33, 8, 5), Vector3(0, 3, 0)],
		"gpu": [Vector3(38, 17, 7), Vector3(0, 7, 0)],
	}
	for part_id in ["cpu", "ram", "gpu"]:
		var part: Node3D = refs["parts"][part_id]
		part.position = tray_spots[part_id]
		var info: Array = hot_sizes[part_id]
		_hot(register, part, {"type": "build-part", "part": part_id},
			String(HcCourse.BUILD_INFO[part_id]["name"]), info[0], info[1])
	return refs

static func _update_build(refs: Dictionary, visual: Dictionary, instant: bool) -> void:
	var build: Dictionary = visual["build"]
	var installed: Dictionary = build["installed"]
	var selected := String(build["selected"])
	var slot_rot := {
		"cpu": Vector3(90, 0, 0),
		"ram": Vector3(0, 90, 90),
		"gpu": Vector3.ZERO,
	}
	var tray_scale := {"cpu": 1.0, "ram": 0.66, "gpu": 0.68}
	var slot_scale := {"cpu": 0.96, "ram": 0.68, "gpu": 0.76}

	for part_id in refs["parts"].keys():
		var part: Node3D = refs["parts"][part_id]
		var is_installed: bool = bool(installed.get(part_id, false))
		var target: Vector3 = refs["slot_world"][part_id] if is_installed else refs["tray_spots"][part_id]
		_move(part, target, 0.5, instant)
		var target_rot: Vector3 = slot_rot[part_id] if is_installed else Vector3.ZERO
		var target_deg := Vector3(rad_to_deg(target_rot.x), rad_to_deg(target_rot.y), rad_to_deg(target_rot.z))
		var cur := Vector3(rad_to_deg(part.rotation.x), rad_to_deg(part.rotation.y), rad_to_deg(part.rotation.z))
		var next_rot := target_deg if instant else cur.lerp(target_deg, 0.22)
		part.rotation = Vector3(deg_to_rad(next_rot.x), deg_to_rad(next_rot.y), deg_to_rad(next_rot.z))
		var base: float = slot_scale[part_id] if is_installed else tray_scale[part_id]
		_scale(part, base * (1.12 if selected == String(part_id) else 1.0), instant)
		var ring: Node3D = refs["rings"][part_id]
		if ring != null:
			ring.visible = selected == String(part_id)

	var all_done := true
	for part_id in ["cpu", "ram", "gpu"]:
		if not bool(installed.get(part_id, false)):
			all_done = false
	var glow: MeshInstance3D = refs["board_glow"]
	if glow != null:
		var m := glow.material_override as StandardMaterial3D
		if m != null:
			var glow_color := Color(0.35, 0.72, 0.62) if all_done else Color(0.12, 0.50, 0.45)
			m.albedo_color = Color(glow_color.r, glow_color.g, glow_color.b, 0.26 if all_done else 0.12)

# ---------------------------------------------------------------- 通用：热区 / 补间

static func _hot(register: Callable, node: Node3D, action: Dictionary, label: String,
		size: Vector3, center: Vector3) -> void:
	if node == null:
		return
	register.call(node, action, label, size, center)

## 杀掉上一个补间（没有就什么也不做）。注意 get_meta 的默认值不能传 null，会当成「没有默认值」报错。
static func _kill_tween(node: Node3D, key: String) -> void:
	if not node.has_meta(key):
		return
	var running: Variant = node.get_meta(key)
	if running is Tween and (running as Tween).is_valid():
		(running as Tween).kill()
	node.remove_meta(key)

static func _move(node: Node3D, to: Vector3, secs: float, instant: bool) -> void:
	if node == null:
		return
	if instant or secs <= 0.0:
		_kill_tween(node, "hc_tween")
		node.position = to
		return
	if node.position.distance_to(to) < 0.02:
		return
	_kill_tween(node, "hc_tween")
	var tw := node.create_tween()
	tw.tween_property(node, "position", to, secs).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	node.set_meta("hc_tween", tw)

static func _scale(node: Node3D, factor: float, instant: bool) -> void:
	if node == null:
		return
	var goal := Vector3.ONE * factor
	if instant:
		_kill_tween(node, "hc_scale_tween")
		node.scale = goal
		return
	if node.scale.distance_to(goal) < 0.002:
		return
	_kill_tween(node, "hc_scale_tween")
	var tw := node.create_tween()
	tw.tween_property(node, "scale", goal, 0.22).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	node.set_meta("hc_scale_tween", tw)
