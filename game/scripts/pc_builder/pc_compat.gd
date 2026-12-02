class_name PcCompat
extends RefCounted
## 兼容性检查（对应 .migrate-src/pc/compat.js）：
## 装机 demo 里最容易翻车的地方——插槽、内存类型、电源功率、显卡长度、散热器高度、板型。

## parts 以类别为键的已装部件；返回 [{level, code, text}, ...]
static func check_compatibility(parts: Dictionary) -> Array:
	var issues: Array = []
	var add := func(level: String, code: String, text: String) -> void:
		issues.append({"level": level, "code": code, "text": text})

	for cat in PcCatalog.CATEGORIES:
		var id := String(cat["id"])
		if not parts.has(id):
			add.call("info", "missing-" + id, "还没选" + String(cat["label"]))

	var cpu: Dictionary = parts.get("cpu", {})
	var mb: Dictionary = parts.get("motherboard", {})
	var ram: Dictionary = parts.get("ram", {})
	var gpu: Dictionary = parts.get("gpu", {})
	var psu: Dictionary = parts.get("psu", {})
	var cooler: Dictionary = parts.get("cooler", {})
	var chassis: Dictionary = parts.get("case", {})

	if not cpu.is_empty() and not mb.is_empty() \
			and String(cpu["metrics"].get("socket", "")) != String(mb["metrics"].get("socket", "")):
		add.call("error", "socket", "CPU 插槽 %s 与主板 %s 不匹配" % [cpu["metrics"].get("socket", ""), mb["metrics"].get("socket", "")])

	if not ram.is_empty() and not mb.is_empty() \
			and String(ram["metrics"].get("type", "")) != String(mb["metrics"].get("memType", "")):
		add.call("error", "ram-type", "内存是 %s，主板只支持 %s" % [ram["metrics"].get("type", ""), mb["metrics"].get("memType", "")])

	if not gpu.is_empty() and not chassis.is_empty() \
			and float(gpu["metrics"].get("lengthMM", 0)) > float(chassis["metrics"].get("gpuMaxMM", 0)):
		add.call("error", "gpu-length", "显卡 %dmm 超过机箱限长 %dmm" % [
			int(gpu["metrics"].get("lengthMM", 0)), int(chassis["metrics"].get("gpuMaxMM", 0))])

	if not cooler.is_empty() and not chassis.is_empty() \
			and float(cooler["metrics"].get("heightMM", 0)) > float(chassis["metrics"].get("coolerMaxMM", 0)):
		add.call("error", "cooler-height", "散热器 %dmm 超过机箱限高 %dmm" % [
			int(cooler["metrics"].get("heightMM", 0)), int(chassis["metrics"].get("coolerMaxMM", 0))])

	if not psu.is_empty():
		var load := PcPerf.load_estimate(parts)
		var wattage := float(psu["metrics"].get("wattage", 0))
		if wattage < float(load["total"]) * 1.1:
			add.call("error", "psu-power", "整机估算 %dW，%dW 电源扛不住" % [int(load["total"]), int(wattage)])
		elif wattage < float(load["total"]) * 1.35:
			add.call("warn", "psu-headroom", "%dW 对 %dW 的负载余量偏紧" % [int(wattage), int(load["total"])])

	if not cooler.is_empty() and not cpu.is_empty() \
			and float(cooler["metrics"].get("tdpCapacity", 0)) < float(cpu["metrics"].get("tdp", 0)):
		add.call("warn", "cooler-tdp", "散热器解热 %dW 低于 CPU TDP %dW" % [
			int(cooler["metrics"].get("tdpCapacity", 0)), int(cpu["metrics"].get("tdp", 0))])

	if not mb.is_empty() and not chassis.is_empty() \
			and String(mb["metrics"].get("formFactor", "")) != String(chassis["metrics"].get("formFactor", "")):
		add.call("warn", "form-factor", "主板板型 %s 与机箱 %s 不一致" % [
			mb["metrics"].get("formFactor", ""), chassis["metrics"].get("formFactor", "")])

	return issues

## 没有 error 且每个类别都装了东西，才算装完。
static func is_build_complete(parts: Dictionary) -> bool:
	for cat in PcCatalog.CATEGORIES:
		if not parts.has(String(cat["id"])):
			return false
	for issue in check_compatibility(parts):
		if String(issue["level"]) == "error":
			return false
	return true
