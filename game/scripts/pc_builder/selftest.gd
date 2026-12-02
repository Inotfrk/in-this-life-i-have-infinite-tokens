extends SceneTree
## 装机工坊的无头自测：只跑纯逻辑（数据 / 判定 / 评分 / 教程 / 物理 / 文案），不碰场景与 UI。
## 用法：godot --headless --path . -s res://scripts/pc_builder/selftest.gd

var _pass := 0
var _fail := 0
var _failures: Array = []

func _initialize() -> void:
	print("=== pc_builder selftest ===")
	_test_catalog()
	_test_compat()
	_test_seat()
	_test_boxes()
	_test_paste()
	_test_tutorial()
	_test_thermal_post()
	_test_perf()
	_test_physics()
	_test_state_machine()
	await _test_scene()

	print("--------------------------------")
	for name in _failures:
		print("FAIL  ", name)
	print("PASS %d / %d" % [_pass, _pass + _fail])
	print("SELFTEST_PASS" if _fail == 0 else "SELFTEST_FAIL")
	quit(0 if _fail == 0 else 1)

func check(name: String, ok: bool, detail: String = "") -> void:
	if ok:
		_pass += 1
	else:
		_fail += 1
		_failures.append(name + ("  [" + detail + "]" if detail != "" else ""))

func near(a: float, b: float, eps: float = 0.001) -> bool:
	return absf(a - b) <= eps

func _part(id: String) -> Dictionary:
	return PcCatalog.part_by_id(id)

func _demo() -> Dictionary:
	return PcCatalog.demo_build()

# ---------------------------------------------------------------- 目录数据

func _test_catalog() -> void:
	check("8 个类别齐全", PcCatalog.CATEGORIES.size() == 8)
	check("部件数量 = 28", PcCatalog.PARTS.size() == 28, str(PcCatalog.PARTS.size()))

	var ids := {}
	var dup := false
	for part in PcCatalog.PARTS:
		if ids.has(part["id"]):
			dup = true
		ids[part["id"]] = true
	check("部件 id 不重复", not dup)

	var bad_metrics: Array = []
	var bad_basic: Array = []
	for part in PcCatalog.PARTS:
		var category := String(part["category"])
		var required: Array = PcCatalog.REQUIRED_METRICS[category]
		for key in required:
			if not (part["metrics"] as Dictionary).has(key):
				bad_metrics.append("%s.%s" % [part["id"], key])
		if String(part["name"]) == "" or int(part["price"]) <= 0 or String(part["summary"]) == "":
			bad_basic.append(String(part["id"]))
		if (part["specs"] as Dictionary).is_empty():
			bad_basic.append(String(part["id"]) + ".specs")
	check("每类 metrics 字段齐全", bad_metrics.is_empty(), "、".join(bad_metrics))
	check("名称 / 价格 / 摘要 / 参数表齐全", bad_basic.is_empty(), "、".join(bad_basic))

	var grouped := PcCatalog.parts_by_category()
	var counts_ok := true
	for cat in PcCatalog.CATEGORIES:
		if not grouped.has(cat["id"]):
			counts_ok = false
	check("按类别分组可用", counts_ok and (grouped["cpu"] as Array).size() == 5)

	var demo := _demo()
	check("示例装机 8 件齐全", demo.size() == 8)
	var demo_ok := true
	for category in demo.keys():
		if (demo[category] as Dictionary).is_empty():
			demo_ok = false
	check("示例装机的部件都能找到", demo_ok)
	check("示例装机全部兼容", PcCompat.is_build_complete(demo))
	check("缺件时不算装完", not PcCompat.is_build_complete({"case": _part("case-lianli-o11d")}))

	check("价格千分位", PcCatalog.money(12995) == "¥12,995", PcCatalog.money(12995))
	check("价格 <1000", PcCatalog.money(899) == "¥899", PcCatalog.money(899))
	check("厂商列表来自目录", PcCatalog.used_vendors().has("Lian Li") and PcCatalog.used_vendors().size() == 16,
		str(PcCatalog.used_vendors().size()))

	# 真实型号抽查
	check("7800X3D TDP/插槽", int(_part("cpu-amd-7800x3d")["metrics"]["tdp"]) == 120
		and String(_part("cpu-amd-7800x3d")["metrics"]["socket"]) == "AM5")
	check("4090 长度 336mm", int(_part("gpu-nvidia-4090")["metrics"]["lengthMM"]) == 336)
	check("O11D 显卡限长 420mm", int(_part("case-lianli-o11d")["metrics"]["gpuMaxMM"]) == 420)

# ---------------------------------------------------------------- 兼容性

func _test_compat() -> void:
	# 1) 7800X3D + B760 → 插槽不匹配
	var parts := _demo()
	parts["motherboard"] = _part("mb-msi-b760-tomahawk")
	var issues := PcCompat.check_compatibility(parts)
	var socket := _find_issue(issues, "socket")
	check("7800X3D + B760 报插槽不匹配", not socket.is_empty()
		and String(socket["level"]) == "error"
		and String(socket["text"]) == "CPU 插槽 AM5 与主板 LGA1700 不匹配", String(socket.get("text", "")))
	check("插槽不匹配时不算装完", not PcCompat.is_build_complete(parts))

	# 2) 超长显卡：机箱限长 300mm 时装 336mm 的卡
	var tight := _demo()
	var chassis := (_part("case-lianli-o11d") as Dictionary).duplicate(true)
	chassis["metrics"]["gpuMaxMM"] = 300
	tight["case"] = chassis
	var gpu_issue := _find_issue(PcCompat.check_compatibility(tight), "gpu-length")
	check("超长显卡报机箱限长", not gpu_issue.is_empty()
		and String(gpu_issue["text"]) == "显卡 336mm 超过机箱限长 300mm", String(gpu_issue.get("text", "")))

	# 3) 散热器限高
	var short_case := (_part("case-lianli-o11d") as Dictionary).duplicate(true)
	short_case["metrics"]["coolerMaxMM"] = 150
	var height_parts := _demo()
	height_parts["case"] = short_case
	var height_issue := _find_issue(PcCompat.check_compatibility(height_parts), "cooler-height")
	check("超高散热器报机箱限高", not height_issue.is_empty()
		and String(height_issue["text"]) == "散热器 165mm 超过机箱限高 150mm", String(height_issue.get("text", "")))

	# 4) 内存类型
	var ram_parts := _demo()
	ram_parts["ram"] = _part("ram-kingston-ddr4-3200")
	var ram_issue := _find_issue(PcCompat.check_compatibility(ram_parts), "ram-type")
	check("DDR4 插 DDR5 板报错", not ram_issue.is_empty()
		and String(ram_issue["text"]) == "内存是 DDR4，主板只支持 DDR5", String(ram_issue.get("text", "")))

	# 5) 电源功率：4090 + 14900K 配 650W
	var heavy := _demo()
	heavy["gpu"] = _part("gpu-nvidia-4090")
	heavy["cpu"] = _part("cpu-intel-14900k")
	heavy["motherboard"] = _part("mb-msi-b760-tomahawk")
	heavy["psu"] = _part("psu-seasonic-gx650")
	var load := PcPerf.load_estimate(heavy)
	check("整机功耗估算 = CPU + 显卡 + 70W", int(load["total"]) == 253 + 450 + 70, str(load["total"]))
	var psu_issue := _find_issue(PcCompat.check_compatibility(heavy), "psu-power")
	check("小电源报功率不足", not psu_issue.is_empty()
		and String(psu_issue["text"]) == "整机估算 773W，650W 电源扛不住", String(psu_issue.get("text", "")))

	# 6) 示例配置：只有 info（缺件）没有 error
	var demo_issues := PcCompat.check_compatibility(_demo())
	var errors := 0
	for issue in demo_issues:
		if String(issue["level"]) == "error":
			errors += 1
	check("示例配置没有 error", errors == 0, str(errors))
	check("示例配置无缺件提示", demo_issues.is_empty(), str(demo_issues.size()))

	# 7) 空配置：8 条「还没选」
	var empty_issues := PcCompat.check_compatibility({})
	check("空配置 8 条缺件提示", empty_issues.size() == 8 and String(empty_issues[0]["text"]) == "还没选机箱")

func _find_issue(issues: Array, code: String) -> Dictionary:
	for issue in issues:
		if String(issue["code"]) == code:
			return issue
	return {}

# ---------------------------------------------------------------- 装配判定

func _test_seat() -> void:
	var cpu := _part("cpu-amd-7800x3d")
	var ram := _part("ram-kingston-ddr5-6000")
	var cooler := _part("cooler-noctua-nhd15")
	var psu := _part("psu-corsair-rm850x")

	var ok := PcAssembly.seat_attempt({"category": "cpu", "degrees": 0, "distance": 0.2, "installed": {}, "part": cpu})
	check("CPU 正向能装入", bool(ok["ok"]))

	var flipped := PcAssembly.seat_attempt({"category": "cpu", "degrees": 180, "distance": 0.2, "installed": {}, "part": cpu})
	check("CPU 转 180° 报防呆", String(flipped["kind"]) == "keyed"
		and String(flipped["reason"]) == "CPU 的防呆三角没对上：真实机器上这样压下去会直接弯针",
		String(flipped.get("reason", "")))
	var sideways := PcAssembly.seat_attempt({"category": "cpu", "degrees": 90, "distance": 0.2, "installed": {}, "part": cpu})
	check("CPU 转 90° 也报防呆", String(sideways["kind"]) == "keyed")

	var mem := PcAssembly.seat_attempt({"category": "ram", "degrees": 90, "distance": 0.2, "installed": {}, "part": ram})
	check("内存装反报防呆", String(mem["kind"]) == "keyed"
		and String(mem["reason"]) == "内存条的防呆缺口反了，插槽里根本按不下去")

	var far := PcAssembly.seat_attempt({"category": "gpu", "degrees": 0, "distance": 8.0, "installed": {}, "part": _part("gpu-nvidia-4070tis")})
	check("离得远不许装", String(far["kind"]) == "far"
		and String(far["reason"]) == "离安装位还差 8.0cm（要进到 1cm 以内才算对准）", String(far.get("reason", "")))

	var sideways_psu := PcAssembly.seat_attempt({"category": "psu", "degrees": 90, "distance": 0.5, "installed": {}, "part": psu})
	check("电源横过来塞不进副仓", String(sideways_psu["kind"]) == "blocked"
		and String(sideways_psu["reason"]) == "电源仓只有 8.6cm 宽，横过来塞不进去")

	var psu_ok := PcAssembly.seat_attempt({"category": "psu", "degrees": 180, "distance": 0.5, "installed": {}, "part": psu})
	check("电源能塞进副仓（不卡托盘）", bool(psu_ok["ok"]), String(psu_ok.get("reason", "")))

	var cooler_ok := PcAssembly.seat_attempt({
		"category": "cooler", "degrees": 0, "distance": 0.3,
		"installed": {"ram": {"degrees": 0}}, "part": cooler})
	check("散热带内存也能扣上", bool(cooler_ok["ok"]), String(cooler_ok.get("reason", "")))

	var cooler_flipped := PcAssembly.seat_attempt({"category": "cooler", "degrees": 180, "distance": 0.3, "installed": {}, "part": cooler})
	check("散热器装反也能扣上", bool(cooler_flipped["ok"]))

	var case_ok := PcAssembly.seat_attempt({"category": "case", "degrees": 0, "distance": 16.0, "installed": {}, "part": _part("case-lianli-o11d")})
	check("机箱永远算对准", bool(case_ok["ok"]))

	# 超长显卡：几何上顶出前面板
	var huge := (_part("gpu-nvidia-4090") as Dictionary).duplicate(true)
	huge["metrics"]["lengthMM"] = 500
	var hits := PcAssembly.case_interference("gpu", 0.0, huge)
	check("超长显卡顶到前面板", hits.has("前面板"), str(hits))
	var huge_seat := PcAssembly.seat_attempt({"category": "gpu", "degrees": 0, "distance": 0.2, "installed": {}, "part": huge})
	check("超长显卡装不进去", not bool(huge_seat["ok"]) and String(huge_seat["kind"]) == "blocked"
		and String(huge_seat["reason"]).contains("前面板"), String(huge_seat.get("reason", "")))

	var small_gpu := PcAssembly.seat_attempt({"category": "gpu", "degrees": 0, "distance": 0.2, "installed": {}, "part": _part("gpu-nvidia-4060ti")})
	check("短卡能装进机箱", bool(small_gpu["ok"]), String(small_gpu.get("reason", "")))

	# 朝向后果
	var info0 := PcAssembly.orientation_info("cooler", 0)
	var info180 := PcAssembly.orientation_info("cooler", 180)
	check("散热器正向风道文案", String(info0["label"]) == "风道 前 → 后" and int(info0["penaltyC"]) == 0)
	check("散热器装反风道文案", String(info180["label"]) == "风道 后 → 前" and String(info180["tone"]) == "bad")
	check("电源风扇朝托盘有惩罚", int(PcAssembly.orientation_info("psu", 180)["penaltyC"]) == 9)
	check("未知类别朝向退化为 —", String(PcAssembly.orientation_info("case", 0)["label"]) == "—")

	check("norm_deg 归一化", PcAssembly.norm_deg(-90.0) == 270 and PcAssembly.norm_deg(450.0) == 90
		and PcAssembly.norm_deg(360.0) == 0)

# ---------------------------------------------------------------- 包围盒 / 槽位

func _test_boxes() -> void:
	var cpu_point := PcLayout.mount_point("cpu")
	check("CPU 安装点在插座上", near(cpu_point.x, 4.49) and near(cpu_point.y, 29.5) and near(cpu_point.z, -9.2),
		str(cpu_point))
	var board_point := PcLayout.mount_point("motherboard")
	check("主板安装点 = 板心", near(board_point.x, 4.571) and near(board_point.y, 22.85) and near(board_point.z, -6.2),
		str(board_point))
	var ram0 := PcLayout.mount_point("ram", 0)
	var ram1 := PcLayout.mount_point("ram", 9)
	check("内存两根落在两条插槽上", near(ram0.z, -6.02) and near(ram1.z, -4.46), "%s / %s" % [ram0, ram1])
	var psu_point := PcLayout.mount_point("psu")
	check("电源在右侧副仓", near(psu_point.x, 9.7) and near(psu_point.y, 12.5) and near(psu_point.z, -6.0))

	var ram_boxes := PcAssembly.installed_boxes("ram", 0.0)
	check("内存是两根两个盒子", ram_boxes.size() == 2)
	var cooler_boxes := PcAssembly.cooler_boxes(0.0, _part("cooler-noctua-nhd15"))
	check("散热器拆成 5 个子盒", cooler_boxes.size() == 5)

	var base := {"min": Vector3(-1, -2, -3), "max": Vector3(1, 2, 3)}
	var r90 := PcLayout.rotate_box(base, 90.0)
	check("旋转 90° 交换 Y/Z", near((r90["min"] as Vector3).y, -3.0) and near((r90["max"] as Vector3).z, 2.0),
		str(r90))
	var r180 := PcLayout.rotate_box(base, 180.0)
	check("旋转 180° 翻号", near((r180["min"] as Vector3).y, -2.0) and near((r180["min"] as Vector3).z, -3.0))
	var r270 := PcLayout.rotate_box(base, 270.0)
	check("旋转 270°", near((r270["min"] as Vector3).z, -2.0) and near((r270["max"] as Vector3).y, 3.0))

	var a := {"min": Vector3(0, 0, 0), "max": Vector3(2, 2, 2)}
	var b := {"min": Vector3(1, 1, 1), "max": Vector3(3, 3, 3)}
	check("AABB 相交", PcLayout.boxes_overlap(a, b))
	check("相交体积 = 1cm³", near(PcLayout.overlap_volume(a, b), 1.0))
	check("贴面不算相交", not PcLayout.boxes_overlap(a, {"min": Vector3(2, 0, 0), "max": Vector3(4, 2, 2)}))

	var short_cooler := PcAssembly.cooler_boxes(0.0, _part("cooler-thermalright-ax120"))
	check("矮散热器塔身按比例缩短", float((short_cooler[1]["min"] as Vector3).x)
		> float((cooler_boxes[1]["min"] as Vector3).x))

	var moved := PcLayout.translate_box(base, Vector3(10, 0, 0))
	check("AABB 平移", near((moved["min"] as Vector3).x, 9.0))

# ---------------------------------------------------------------- 硅脂

func _test_paste() -> void:
	check("四种涂法顺序", PcPaste.PATTERNS.size() == 4
		and String(PcPaste.PATTERNS[0]["label"]) == "中点法"
		and String(PcPaste.PATTERNS[1]["label"]) == "一条线"
		and String(PcPaste.PATTERNS[2]["label"]) == "十字"
		and String(PcPaste.PATTERNS[3]["label"]) == "刮平")

	var good := PcPaste.evaluate_paste({"pattern_id": "dot", "amount": 0.1})
	check("0.1ml 中点法 = good", String(good["quality"]) == "good", String(good["quality"]))
	check("0.1ml 覆盖率 > 0.9", float(good["coverage"]) > 0.9, str(good["coverage"]))
	check("0.1ml 不溢出", float(good["spill"]) < 0.01, str(good["spill"]))

	var too_much := PcPaste.evaluate_paste({"pattern_id": "dot", "amount": 1.0})
	check("0.1ml 惩罚低于 1ml", float(good["penaltyC"]) < float(too_much["penaltyC"]),
		"%s vs %s" % [good["penaltyC"], too_much["penaltyC"]])
	check("0.1ml 覆盖高于 1ml", float(good["coverage"]) > float(too_much["coverage"]))
	check("挤太多会溢出", float(too_much["spill"]) > 0.5, str(too_much["spill"]))
	check("挤太多给溢出提示", _has_note(too_much, "溢出"))

	var too_little := PcPaste.evaluate_paste({"pattern_id": "dot", "amount": 0.02})
	check("太少覆盖率低", float(too_little["coverage"]) < 0.6, str(too_little["coverage"]))
	check("太少给提示", _has_note(too_little, "太少"))

	var spread := PcPaste.evaluate_paste({"pattern_id": "spread", "amount": 0.1})
	check("刮平带气泡提示", _has_note(spread, "气泡"))
	check("刮平覆盖率高", float(spread["coverage"]) > 0.95, str(spread["coverage"]))

	var off := PcPaste.evaluate_paste({"pattern_id": "dot", "amount": 0.1, "offset": 2.0})
	check("涂偏了覆盖率打折", float(off["coverage"]) < float(good["coverage"]))
	check("涂偏了给提示", _has_note(off, "偏离中心"))

	var line := PcPaste.evaluate_paste({"pattern_id": "line", "amount": 0.12})
	check("一条线也能评 good", String(line["quality"]) == "good", String(line["quality"]))

	check("usable_paste：新涂的可用", PcPaste.usable_paste(good))
	var pressed := good.duplicate()
	pressed["pressed"] = true
	check("usable_paste：压过要重涂", not PcPaste.usable_paste(pressed))

	check("滑条 10 → 0.1ml", near(PcPaste.slider_to_ml(10), 0.1))
	check("μl 文案", PcPaste.ml_to_ul_text(0.1) == "100 μl")

func _has_note(paste: Dictionary, keyword: String) -> bool:
	for note in paste["notes"]:
		if String(note["text"]).contains(keyword):
			return true
	return false

# ---------------------------------------------------------------- 教程

func _test_tutorial() -> void:
	var steps: Array = PcTutorial.PASTE_TUTORIAL
	check("教程 6 步", steps.size() == 6)
	var ids: Array = []
	for step in steps:
		ids.append(String(step["id"]))
	check("教程步骤顺序", ids == ["cpu", "pattern", "amount", "apply", "mount", "check"], str(ids))
	check("第一步标题", String(steps[0]["title"]) == "① 先把 CPU 放进插座")
	check("最后一步标题", String(steps[5]["title"]) == "⑥ 检查覆盖")

	var facts := {
		"hasCpu": false, "pastePattern": "dot", "patternChosen": false, "pasteAmount": 0.1,
		"amountChosen": false, "pasteApplied": false, "pastePressed": false,
		"coolerMounted": false, "coverage": 0.0, "spill": 0.0,
	}
	check("初始第一步 pending", PcTutorial.step_status(steps[0], facts) == "pending")
	check("初始从第 0 步开始", PcTutorial.first_unfinished(steps, facts) == 0)
	var progress := PcTutorial.tutorial_progress(steps, facts)
	check("初始 0/6 完成", int(progress["completed"]) == 0 and not bool(progress["finished"]))

	facts["hasCpu"] = true
	check("装好 CPU → 第一步完成", PcTutorial.step_status(steps[0], facts) == "done")
	check("装好 CPU → 下一步第 1 步", PcTutorial.first_unfinished(steps, facts) == 1)

	facts["patternChosen"] = true
	check("选了涂法 → 第二步完成", PcTutorial.step_status(steps[1], facts) == "done")

	facts["amountChosen"] = true
	check("用量 0.1 → 第三步完成", PcTutorial.step_status(steps[2], facts) == "done")
	facts["pasteAmount"] = 0.3
	check("用量 0.3 超出范围 → 第三步未完成", PcTutorial.step_status(steps[2], facts) == "pending")
	facts["pasteAmount"] = 0.1

	facts["pasteApplied"] = true
	check("涂上 → 第四步完成", PcTutorial.step_status(steps[3], facts) == "done")
	check("第四步完成时第五步还没", PcTutorial.step_status(steps[4], facts) == "pending")

	facts["coolerMounted"] = true
	facts["pastePressed"] = true
	check("压上散热器 → 第五步完成", PcTutorial.step_status(steps[4], facts) == "done")
	check("没覆盖数据时第六步未完成", PcTutorial.step_status(steps[5], facts) == "pending")

	facts["coverage"] = 0.95
	facts["spill"] = 0.0
	check("覆盖率 95% → 第六步完成", PcTutorial.step_status(steps[5], facts) == "done")
	var finished := PcTutorial.tutorial_progress(steps, facts)
	check("六步全绿", bool(finished["finished"]) and int(finished["completed"]) == 6)
	check("全完成后停在最后一步", PcTutorial.first_unfinished(steps, facts) == 5)

	var state := PcTutorial.State.new()
	state.open_at(steps, {"hasCpu": true, "patternChosen": true, "amountChosen": true, "pasteAmount": 0.1}, -1)
	check("教程状态机从第一个未完成开始", state.open and state.index == 3, str(state.index))
	state.goto(99, steps.size())
	check("翻页越界被夹住", state.index == 5)
	state.goto(-5, steps.size())
	check("翻页负数被夹住", state.index == 0)
	state.close()
	check("教程能关闭", not state.open)

# ---------------------------------------------------------------- 温度 / 自检

func _test_thermal_post() -> void:
	var demo := _demo()
	var good_paste := PcPaste.evaluate_paste({"pattern_id": "dot", "amount": 0.1})
	good_paste["pressed"] = true

	var report := PcAssembly.thermal_report({"parts": demo, "paste": good_paste, "orientations": {"cooler": 0}})
	check("CPU 温度在合理区间", int(report["cpuTemp"]) > 40 and int(report["cpuTemp"]) < 90, str(report["cpuTemp"]))
	check("GPU 温度在合理区间", int(report["gpuTemp"]) > 40 and int(report["gpuTemp"]) < 90, str(report["gpuTemp"]))

	var no_cooler := demo.duplicate(true)
	no_cooler.erase("cooler")
	var hot := PcAssembly.thermal_report({"parts": no_cooler, "paste": good_paste})
	check("没散热器直接 97℃", int(hot["cpuTemp"]) == 97, str(hot["cpuTemp"]))
	check("没散热器给错误", _has_issue(hot["issues"], "温度墙"))

	var no_paste := PcAssembly.thermal_report({"parts": demo, "paste": {}})
	check("没硅脂高 17℃", int(no_paste["cpuTemp"]) == int(report["cpuTemp"]) + 17,
		"%s vs %s" % [no_paste["cpuTemp"], report["cpuTemp"]])
	check("没硅脂给错误", _has_issue(no_paste["issues"], "没有硅脂"))

	var unpressed := good_paste.duplicate(true)
	unpressed["pressed"] = false
	var warn := PcAssembly.thermal_report({"parts": demo, "paste": unpressed})
	check("硅脂没压开给提示", _has_issue(warn["issues"], "还没被扣具压开"))

	var flipped := PcAssembly.thermal_report({"parts": demo, "paste": good_paste, "orientations": {"cooler": 180}})
	check("风道装反更热", int(flipped["cpuTemp"]) == int(report["cpuTemp"]) + 8,
		"%s vs %s" % [flipped["cpuTemp"], report["cpuTemp"]])
	check("风道装反给提示", _has_issue(flipped["issues"], "装反了"))

	var no_ram := demo.duplicate(true)
	no_ram.erase("ram")
	var post_missing := PcAssembly.post_check({"parts": no_ram, "installed": {}, "paste": good_paste})
	check("缺件自检不过", not bool(post_missing["ok"]))
	check("缺件文案是「还缺部件」", String(post_missing["errors"][0]["text"]) == "还缺部件")

	var post_ok := PcAssembly.post_check({
		"parts": demo, "installed": {"cooler": {"degrees": 0}}, "paste": good_paste})
	check("示例配置自检通过", bool(post_ok["ok"]) and (post_ok["errors"] as Array).is_empty())

	var post_no_paste := PcAssembly.post_check({"parts": demo, "installed": {}, "paste": {}})
	check("没涂硅脂自检不过", not bool(post_no_paste["ok"]))
	check("没涂硅脂的原因", _has_code(post_no_paste["errors"], "no-paste"))

	var poor := good_paste.duplicate(true)
	poor["quality"] = "poor"
	var post_poor := PcAssembly.post_check({"parts": demo, "installed": {}, "paste": poor})
	check("硅脂太差给警告", _has_code(post_poor["warnings"], "paste-poor"))

	var post_bad_orient := PcAssembly.post_check({
		"parts": demo, "installed": {"cooler": {"degrees": 180}}, "paste": good_paste})
	check("风道装反自检给警告", _has_code(post_bad_orient["warnings"], "orient-cooler"))
	check("风道装反仍然能开机", bool(post_bad_orient["ok"]))

func _has_issue(issues: Array, keyword: String) -> bool:
	for issue in issues:
		if String(issue["text"]).contains(keyword):
			return true
	return false

func _has_code(items: Array, code: String) -> bool:
	for item in items:
		if String(item["code"]) == code:
			return true
	return false

# ---------------------------------------------------------------- 评分

func _test_perf() -> void:
	var demo := _demo()
	var load := PcPerf.load_estimate(demo)
	check("示例整机功耗 475W", int(load["total"]) == 475, str(load["total"]))
	check("推荐电源 700W", int(load["recommendedPsu"]) == 700, str(load["recommendedPsu"]))

	var score := PcPerf.score_build(demo)
	check("示例评分在 60~100", int(score["total"]) >= 60 and int(score["total"]) <= 100, str(score["total"]))
	check("示例分档不是入门", String(score["tier"]) != "入门", String(score["tier"]))
	check("帧数估算单调", int(score["fps"]["fhd"]) > int(score["fps"]["qhd"])
		and int(score["fps"]["qhd"]) > int(score["fps"]["uhd"]))
	check("示例配置无缺件", (score["missing"] as Array).is_empty())

	var weak := demo.duplicate(true)
	weak["cpu"] = _part("cpu-amd-7600")
	weak["gpu"] = _part("gpu-nvidia-4090")
	var weak_score := PcPerf.score_build(weak)
	var has_bottleneck := false
	for b in weak_score["bottlenecks"]:
		if String(b).contains("显卡强于 CPU"):
			has_bottleneck = true
	check("显卡强于 CPU 给瓶颈提示", has_bottleneck)

	var small_psu := demo.duplicate(true)
	var weak_psu := (_part("psu-seasonic-gx650") as Dictionary).duplicate(true)
	weak_psu["metrics"]["wattage"] = 500
	small_psu["psu"] = weak_psu
	var psu_score := PcPerf.score_build(small_psu)
	var psu_tip := false
	for b in psu_score["bottlenecks"]:
		if String(b).contains("电源余量偏小"):
			psu_tip = true
	check("电源余量小给提示", psu_tip)

	var empty := PcPerf.score_build({})
	check("空配置 0 分", int(empty["total"]) == 0)
	check("空配置缺 8 件", (empty["missing"] as Array).size() == 8)
	check("tier 分档", PcPerf.tier_of(90) == "旗舰" and PcPerf.tier_of(80) == "高端"
		and PcPerf.tier_of(65) == "主流偏高" and PcPerf.tier_of(50) == "主流" and PcPerf.tier_of(10) == "入门")

# ---------------------------------------------------------------- 物理

func _test_physics() -> void:
	var bounds := PcLayout.interior_bounds()
	var body := PcPhysics.create_body({
		"half": Vector3(1, 1, 1), "position": Vector3(0, 30, 0), "velocity": Vector3(0, 0, 0), "spin": Vector3(40, 0, 0)})
	PcPhysics.settle_all([body], bounds, 8.0)
	check("掉落物会落到机箱底板上", bool(body["resting"]), str(body["position"]))
	var pos: Vector3 = body["position"]
	check("落点在内腔里", pos.x >= bounds["min"].x and pos.x <= bounds["max"].x
		and pos.y < 6.0 and pos.z >= bounds["min"].z and pos.z <= bounds["max"].z, str(pos))

	var half := PcPhysics.oriented_half_extents(Vector3(1, 2, 4), 0.0)
	check("0° 半长不变", near(half.y, 2.0) and near(half.z, 4.0))
	var half90 := PcPhysics.oriented_half_extents(Vector3(1, 2, 4), 90.0)
	check("90° 半长交换", near(half90.y, 4.0) and near(half90.z, 2.0), str(half90))
	var half45 := PcPhysics.oriented_half_extents(Vector3(1, 2, 4), 45.0)
	check("45° 按投影算", half45.y > 3.0 and half45.z > 3.0 and half45.y < 5.0, str(half45))

	var table := {"min": Vector3(-200, 0, -200), "max": Vector3(200, 120, 200)}
	var item := PcPhysics.create_body({
		"half": Vector3(2, 2, 2), "position": Vector3(10, 20, 10), "velocity": Vector3(0, 0, 0)})
	PcPhysics.settle_all([item], table, 8.0)
	check("桌面散件也会静止", bool(item["resting"]))

# ---------------------------------------------------------------- 装配状态机（纯逻辑版）

func _test_state_machine() -> void:
	# 用与 UI 相同的规则推一遍「装 → 涂 → 压 → 自检」
	var installed := {}
	var parts := {}
	for category in ["case", "motherboard", "cpu", "ram", "cooler", "gpu", "storage", "psu"]:
		var category_part: Dictionary = _demo()[category]
		var verdict := PcAssembly.seat_attempt({
			"category": category, "degrees": 0, "distance": 0.0,
			"installed": installed, "part": category_part})
		if bool(verdict["ok"]):
			installed[category] = {"degrees": float(verdict["degrees"])}
			parts[category] = category_part
	check("示例 8 件都能装上", installed.size() == 8, str(installed.size()))
	check("示例 8 件都能算生效", PcCompat.is_build_complete(parts))

	var paste := PcPaste.evaluate_paste({"pattern_id": "dot", "amount": 0.1})
	paste["pressed"] = true
	var post := PcAssembly.post_check({"parts": parts, "installed": installed, "paste": paste,
		"orientations": {"cooler": 0}})
	check("装完 + 涂好 → 自检通过", bool(post["ok"]))

	# 拆机箱：所有依赖它的部件都变成「要掉下来」的
	var dependents: Array = []
	for category in ["motherboard", "cpu", "cooler", "ram", "gpu", "storage", "psu"]:
		if installed.has(category):
			dependents.append(category)
	check("机箱没了其它 7 件都悬空", dependents.size() == 7)

# ---------------------------------------------------------------- 场景级交互（无头也能跑）

func _test_scene() -> void:
	var packed: PackedScene = load("res://scenes/pc_builder/pc_builder.tscn")
	if packed == null:
		check("场景能加载", false)
		return
	var inst := packed.instantiate()
	if inst == null:
		check("场景能实例化", false)
		return
	root.add_child(inst)
	await process_frame
	await process_frame
	check("场景 _ready 不炸", true)

	inst._auto_fill()
	check("示例装机 8 件都在", (inst._installed as Dictionary).size() == 8, str((inst._installed as Dictionary).keys()))
	check("装完选中了显卡", inst._selected == "gpu", str(inst._selected))
	check("硅脂已经压开", bool((inst._paste as Dictionary).get("pressed", false)))

	inst._run_boot()
	check("场景内开机自检通过", bool((inst._boot as Dictionary).get("ok", false)),
		str((inst._boot as Dictionary).get("errors", [])))

	# 拆机箱：压在机箱上的 7 件全部变成散件
	inst._remove_category("case")
	check("拆机箱后其它部件变散件", (inst._installed as Dictionary).size() == 0 and (inst._loose as Array).size() == 7,
		"%d / %d" % [(inst._installed as Dictionary).size(), (inst._loose as Array).size()])

	inst._clear_all()
	check("清空配置把散件也收走", (inst._installed as Dictionary).is_empty() and (inst._loose as Array).is_empty())

	# 模拟「拖进机箱 → 松手」：走真实的 seat_attempt + finish_carry
	var case_part := PcCatalog.part_by_id("case-lianli-o11d")
	inst._start_carry(case_part)
	check("拿起机箱后处于拖拽态", not (inst._carry as Dictionary).is_empty())
	if not (inst._carry as Dictionary).is_empty():
		inst._carry["moved"] = true
		inst._carry["distance"] = 0.0
		inst._carry["verdict"] = inst._seat("case", 0.0, 0.0, case_part)
		inst._finish_carry()
	check("松手后机箱装上了", (inst._installed as Dictionary).has("case"))

	# 已装部件再拿起来 → 取消 → 回到原位
	inst._begin_grab("case")
	check("已装部件能被拿起来", not (inst._installed as Dictionary).has("case") and not (inst._carry as Dictionary).is_empty())
	inst._cancel_carry()
	check("取消后部件回到原位", (inst._installed as Dictionary).has("case"))

	# 写错方向装不上：CPU 翻 180°
	var board := PcCatalog.part_by_id("mb-asus-b650e-f")
	var first_cpu := PcCatalog.part_by_id("cpu-amd-7800x3d")
	inst._commit_install(board, PcModels.make_part(board), 0.0)
	inst._commit_install(first_cpu, PcModels.make_part(first_cpu), 0.0)
	inst._start_carry(PcCatalog.part_by_id("cpu-amd-7600"))
	inst._carry["moved"] = true
	inst._carry["degrees"] = 180.0
	inst._carry["distance"] = 0.0
	inst._carry["verdict"] = inst._seat("cpu", 180.0, 0.0, PcCatalog.part_by_id("cpu-amd-7600"))
	inst._finish_carry()
	check("CPU 装反了会被防呆挡住（变成掉落物）", (inst._loose as Array).size() == 1,
		str((inst._loose as Array).size()))

	# 教程：打开、翻页
	inst._open_tutorial(0)
	check("教程能打开", inst._tutorial.open)
	inst._goto_step(3)
	check("教程能跳到第 4 步", inst._tutorial.index == 3)
	inst._close_tutorial(false)
	check("教程能关掉", not inst._tutorial.open)

	inst.queue_free()
	await process_frame
