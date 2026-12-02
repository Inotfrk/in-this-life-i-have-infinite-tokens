class_name PcAssembly
extends RefCounted
## 装配判定（对应 .migrate-src/pc/assembly.js）：把「拖到哪、转成什么样、会不会撞」拆成纯函数。
##
## 规则来自真机：
## - CPU / 内存 / 显卡 / M.2 都有防呆（缺口、三角标记、金手指缺口），方向不对**塞不进去**；
## - 散热器没有防呆，怎么转都能扣上，但风道方向会变，压到内存或顶盖就直接装不下；
## - 电源同理：风扇朝托盘也能塞进去，但进不了风。

## 防呆装不进去时给用户的原因
const KEYED_REASON := {
	"cpu": "CPU 的防呆三角没对上：真实机器上这样压下去会直接弯针",
	"ram": "内存条的防呆缺口反了，插槽里根本按不下去",
	"gpu": "显卡金手指的缺口对不上 PCIe 插槽，插不进去",
	"storage": "M.2 的 M key 缺口反了，SSD 插不进插槽",
	"motherboard": "主板孔位和铜柱对不上，只能按这个方向装",
}

## 各个朝向的后果：能装上，但这样会热一些
const ORIENTATIONS := {
	"cooler": {
		0: {"label": "风道 前 → 后", "penaltyC": 0, "tone": "good", "note": ""},
		90: {"label": "风道 下 → 上", "penaltyC": 4, "tone": "warn", "note": "竖着装：热风往顶上走，和机箱的前后风道对不上"},
		180: {"label": "风道 后 → 前", "penaltyC": 8, "tone": "bad", "note": "装反了：风扇把热风往前面板吹，机箱里自己循环"},
		270: {"label": "风道 上 → 下", "penaltyC": 6, "tone": "bad", "note": "竖着装还朝下：热风顶在显卡上"},
	},
	"psu": {
		0: {"label": "风扇朝侧板进风", "penaltyC": 0, "tone": "good", "note": ""},
		180: {"label": "风扇朝托盘", "penaltyC": 9, "tone": "bad", "note": "风扇贴着托盘，吸不到风，电源会闷到过热"},
	},
	"gpu": {
		0: {"label": "风扇朝下", "penaltyC": 0, "tone": "good", "note": ""},
	},
	"ram": {
		0: {"label": "防呆缺口对正", "penaltyC": 0, "tone": "good", "note": ""},
	},
}

## 归一化到 0 / 90 / 180 / 270
static func norm_deg(d: float) -> int:
	return posmod(int(round(d / 90.0)) * 90, 360)

## 装好的部件在机箱里的世界 AABB（内存是一根一个盒子）。
## 传了 part 就按它的真实长度 / 高度算，不传就用该类别的基础盒子。
static func installed_boxes(category: String, degrees: float = 0.0, part: Dictionary = {}) -> Array:
	var deg := norm_deg(degrees)
	if category == "ram":
		var out: Array = []
		for z in PcLayout.MOUNTS["ram"]["slots"]:
			out.append(PcLayout.translate_box(
				PcLayout.rotate_box(PcLayout.PART_BOXES["ram"], deg),
				Vector3(PcLayout.BOARD["x"], PcLayout.BOARD["y1"] - PcLayout.BOARD_FEATURES["dimm"]["length"], z)))
		return out
	if category == "cooler":
		return cooler_boxes(deg, part)
	var box := PcLayout.part_box(category, part)
	if box.is_empty():
		return []
	return [PcLayout.translate_box(PcLayout.rotate_box(box, deg), PcLayout.mount_point(category))]

## 散热器的子盒：矮一点的型号，塔身按比例缩，风扇也跟着挪进来
static func cooler_boxes(degrees: float = 0.0, part: Dictionary = {}) -> Array:
	var deg := norm_deg(degrees)
	var at := PcLayout.mount_point("cooler")
	var height := 165.0
	if not part.is_empty():
		height = float((part.get("metrics", {}) as Dictionary).get("heightMM", 165))
	var scale := height / 165.0
	var out: Array = []
	for sub in PcLayout.COOLER_SUBBOXES:
		var smin: Vector3 = sub["min"]
		var smax: Vector3 = sub["max"]
		var scaled := {
			"min": Vector3(smin.x * scale if smin.x < 0.0 else smin.x, smin.y, smin.z),
			"max": Vector3(smax.x * scale if smax.x < 0.0 else smax.x, smax.y, smax.z),
		}
		out.append(PcLayout.translate_box(PcLayout.rotate_box(scaled, deg), at))
	return out

## 散热器会不会压到内存 / 顶到玻璃、顶盖、背板
static func cooler_interference(degrees: float, installed: Dictionary = {}, part: Dictionary = {}) -> Array:
	var boxes := cooler_boxes(degrees, part)
	var hits: Array = []
	if installed.has("ram"):
		var ram_degrees := float((installed["ram"] as Dictionary).get("degrees", 0))
		var ram := installed_boxes("ram", ram_degrees)
		for cb in boxes:
			for rb in ram:
				# 盒子是方框近似圆风扇，边缘 2~3mm 的「擦到」不算真干涉
				if PcLayout.overlap_volume(cb, rb) > 1.5:
					if not hits.has("内存条"):
						hits.append("内存条")
	for cb in boxes:
		if float((cb["max"] as Vector3).y) > float(PcLayout.CASE["y_ceil"]) - 0.3:
			if not hits.has("机箱顶盖"):
				hits.append("机箱顶盖")
		if float((cb["min"] as Vector3).x) < float(PcLayout.CASE["x_left"]) + 0.2:
			if not hits.has("玻璃侧板"):
				hits.append("玻璃侧板")
		if float((cb["min"] as Vector3).z) < float(PcLayout.CASE["z_back"]) + 0.2:
			if not hits.has("背板"):
				hits.append("背板")
		if float((cb["max"] as Vector3).z) > float(PcLayout.CASE["z_front"]) - 0.2:
			if not hits.has("前面板"):
				hits.append("前面板")
	return hits

## 除了散热器以外的部件：检查是否撞到机箱内壁。
##
## 两个特例不能按「主仓的墙」算：
## - 机箱自己就是容器，它的包围盒本来就比内腔大，不能拿内腔去卡它；
## - 电源在右侧副仓（托盘后面），卡它的是副仓的墙，不是主板托盘。
static func case_interference(category: String, degrees: float = 0.0, part: Dictionary = {}) -> Array:
	if category == "case":
		return []
	var hits: Array = []
	var rear := category == "psu"
	var x_min := float(PcLayout.CASE["x_rear_chamber"]) if rear else float(PcLayout.CASE["x_left"]) + 0.15
	var x_max := float(PcLayout.CASE["x_right"]) if rear else float(PcLayout.CASE["x_tray"])
	# 0.02cm 的浮点容差：贴着墙面不算撞
	for box in installed_boxes(category, degrees, part):
		var bmin: Vector3 = box["min"]
		var bmax: Vector3 = box["max"]
		if bmin.x < x_min - 0.02:
			hits.append("副仓隔板" if rear else "玻璃侧板")
		if bmax.x > x_max + 0.02:
			hits.append("右侧板" if rear else "主板托盘")
		if bmin.y < float(PcLayout.CASE["y_floor"]) - 0.02:
			hits.append("机箱底板")
		if bmax.y > float(PcLayout.CASE["y_ceil"]) + 0.02:
			hits.append("机箱顶盖")
		if bmin.z < float(PcLayout.CASE["z_back"]) - 0.02:
			hits.append("背板")
		if bmax.z > float(PcLayout.CASE["z_front"]) + 0.02:
			hits.append("前面板")
	var unique: Array = []
	for hit in hits:
		if not unique.has(hit):
			unique.append(hit)
	return unique

## 尝试装入一次。
## input: {category, degrees, distance, installed:{category:{degrees}}, part}
static func seat_attempt(input: Dictionary) -> Dictionary:
	var category := String(input.get("category", ""))
	var degrees := float(input.get("degrees", 0.0))
	var distance := float(input.get("distance", 0.0))
	var installed: Dictionary = input.get("installed", {})
	var part: Dictionary = input.get("part", {})
	if not PcLayout.MOUNTS.has(category):
		return {"ok": false, "kind": "unknown", "reason": "不认识的部件类别", "degrees": 0}
	var mount: Dictionary = PcLayout.MOUNTS[category]
	var deg := norm_deg(degrees)

	if distance > float(mount["tolerance"]):
		return {
			"ok": false,
			"kind": "far",
			"reason": "离安装位还差 %.1fcm（要进到 %.0fcm 以内才算对准）" % [distance, float(mount["tolerance"])],
			"degrees": deg,
		}

	var keyed: Array = mount["keyed"]
	if not keyed.is_empty() and not keyed.has(deg):
		return {
			"ok": false,
			"kind": "keyed",
			"reason": String(KEYED_REASON.get(category, "方向不对，装不进去")),
			"degrees": deg,
		}

	if category == "psu" and deg % 180 != 0:
		return {"ok": false, "kind": "blocked", "reason": "电源仓只有 8.6cm 宽，横过来塞不进去", "degrees": deg}

	var hits := cooler_interference(deg, installed, part) if category == "cooler" else case_interference(category, deg, part)
	if not hits.is_empty():
		var joined := ""
		for i in hits.size():
			joined += ("、" if i > 0 else "") + String(hits[i])
		return {"ok": false, "kind": "blocked", "reason": "装不进去：%s 挡住了" % joined, "degrees": deg, "hits": hits}

	return {"ok": true, "kind": "ok", "degrees": deg, "reason": ""}

static func orientation_info(category: String, degrees: float = 0.0) -> Dictionary:
	if not ORIENTATIONS.has(category):
		return {"label": "—", "penaltyC": 0, "tone": "good", "note": ""}
	var table: Dictionary = ORIENTATIONS[category]
	var deg := norm_deg(degrees)
	if table.has(deg):
		return table[deg]
	# 表里没有的朝向退回第一项（和 JS 的 Object.values(table)[0] 一致）
	var first_key: int = int(table.keys()[0])
	return table[first_key]

## 温度估算：只用来表达「硅脂、风道、散热能力」的相对影响，不是散热仿真。
static func thermal_report(input: Dictionary = {}) -> Dictionary:
	var parts: Dictionary = input.get("parts", {})
	var paste: Dictionary = input.get("paste", {})
	var orientations: Dictionary = input.get("orientations", {})
	var issues: Array = []
	var cpu_temp := -1
	var gpu_temp := -1

	var cpu: Dictionary = parts.get("cpu", {})
	var cooler: Dictionary = parts.get("cooler", {})
	var gpu: Dictionary = parts.get("gpu", {})
	var psu: Dictionary = parts.get("psu", {})

	if not cpu.is_empty():
		var capacity := 0.0
		if not cooler.is_empty():
			capacity = float(cooler["metrics"].get("tdpCapacity", 0))
		var temp := 0.0
		if cooler.is_empty():
			temp = 97.0
			issues.append({"level": "error", "text": "没装散热器，CPU 开机就会撞温度墙"})
		else:
			var load := float(cpu["metrics"].get("tdp", 0)) / maxf(capacity, 1.0)
			temp = 33.0 + 47.0 * clampf(load, 0.2, 1.7)
			if paste.is_empty():
				temp += 17.0
				issues.append({"level": "error", "text": "散热器和 CPU 之间没有硅脂：空隙里全是空气，温度直接高十几度"})
			elif not bool(paste.get("pressed", false)):
				issues.append({"level": "warn", "text": "硅脂还没被扣具压开，装上散热器才会摊匀"})
			else:
				temp += float(paste.get("penaltyC", 0.0))
				if float(paste.get("coverage", 0.0)) < 0.8:
					issues.append({"level": "warn", "text": "硅脂只盖住 %d%% 的顶盖，边角是空的" % int(round(float(paste.get("coverage", 0.0)) * 100.0))})
				if float(paste.get("spill", 0.0)) > 0.3:
					issues.append({"level": "warn", "text": "硅脂挤多了，已经糊到顶盖外面"})
			var air := orientation_info("cooler", float(orientations.get("cooler", 0)))
			temp += float(air["penaltyC"])
			if String(air.get("note", "")) != "":
				issues.append({"level": "warn", "text": String(air["note"])})
		cpu_temp = int(round(temp))

	if not gpu.is_empty():
		var air := orientation_info("gpu", float(orientations.get("gpu", 0)))
		gpu_temp = int(round(38.0 + float(gpu["metrics"].get("tdp", 0)) / 6.0 + float(air["penaltyC"])))

	if not psu.is_empty():
		var air := orientation_info("psu", float(orientations.get("psu", 0)))
		if String(air.get("note", "")) != "":
			issues.append({"level": "warn", "text": String(air["note"])})

	return {"cpuTemp": cpu_temp, "gpuTemp": gpu_temp, "issues": issues}

## 开机自检：真实机器上这一关过不了就只能看到黑屏
static func post_check(input: Dictionary = {}) -> Dictionary:
	var parts: Dictionary = input.get("parts", {})
	var installed: Dictionary = input.get("installed", {})
	var paste: Dictionary = input.get("paste", {})
	var orientations: Dictionary = input.get("orientations", {})
	var errors: Array = []
	var warnings: Array = []
	var required := ["case", "motherboard", "cpu", "cooler", "ram", "gpu", "storage", "psu"]
	for category in required:
		if not parts.has(category):
			errors.append({"code": "missing-" + category, "text": "还缺部件"})
	if not paste.is_empty() and String(paste.get("quality", "")) == "poor":
		warnings.append({"code": "paste-poor", "text": "硅脂覆盖太差，温度会明显偏高"})
	if paste.is_empty() and parts.has("cooler") and parts.has("cpu"):
		errors.append({"code": "no-paste", "text": "没涂硅脂就压散热器，真机会直接过热降频"})
	for category in installed.keys():
		var deg := float((installed[category] as Dictionary).get("degrees", 0))
		var info := orientation_info(String(category), deg)
		if String(info.get("tone", "")) == "bad":
			warnings.append({"code": "orient-" + String(category), "text": String(info.get("note", ""))})
	return {"ok": errors.is_empty(), "errors": errors, "warnings": warnings}
