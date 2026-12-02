class_name PcPerf
extends RefCounted
## 综合性能评估（对应 .migrate-src/pc/perf.js）。
## 分数只是 demo 用的经验模型：把各部件参数归一化到 0~100，再按不同用途加权。

## 整机功耗估算：CPU + 显卡 + 主板/内存/硬盘/风扇的固定开销。
static func load_estimate(parts: Dictionary) -> Dictionary:
	var cpu_tdp := 0.0
	var gpu_tdp := 0.0
	if parts.has("cpu"):
		cpu_tdp = float(parts["cpu"]["metrics"].get("tdp", 0))
	if parts.has("gpu"):
		gpu_tdp = float(parts["gpu"]["metrics"].get("tdp", 0))
	var rest := 70.0
	var total := cpu_tdp + gpu_tdp + rest
	# 电源通常留 30%~40% 余量，向上取到 50W 的整数倍
	var recommended_psu := int(ceil((total * 1.4) / 50.0) * 50.0)
	return {
		"cpuTdp": int(cpu_tdp),
		"gpuTdp": int(gpu_tdp),
		"rest": int(rest),
		"total": int(total),
		"recommendedPsu": recommended_psu,
	}

static func memory_score(ram: Dictionary) -> float:
	if ram.is_empty():
		return 0.0
	var metrics: Dictionary = ram["metrics"]
	var capacity := float(metrics.get("capacityGB", 0))
	var speed := float(metrics.get("speedMTs", 0))
	return clampf((capacity / 64.0) * 55.0 + (speed / 8000.0) * 45.0, 0.0, 100.0)

static func storage_score(ssd: Dictionary) -> float:
	if ssd.is_empty():
		return 0.0
	var metrics: Dictionary = ssd["metrics"]
	var read_mbs := float(metrics.get("readMBs", 0))
	var write_mbs := float(metrics.get("writeMBs", 0))
	return clampf((read_mbs / 7450.0) * 70.0 + (write_mbs / 6900.0) * 30.0, 0.0, 100.0)

static func cooling_score(parts: Dictionary) -> float:
	if not parts.has("cpu") or not parts.has("cooler"):
		return 0.0
	var headroom := float(parts["cooler"]["metrics"].get("tdpCapacity", 0)) - float(parts["cpu"]["metrics"].get("tdp", 0))
	return clampf(55.0 + (headroom / 250.0) * 45.0, 0.0, 100.0)

static func tier_of(score: int) -> String:
	if score >= 88:
		return "旗舰"
	if score >= 75:
		return "高端"
	if score >= 60:
		return "主流偏高"
	if score >= 40:
		return "主流"
	return "入门"

static func score_build(parts: Dictionary) -> Dictionary:
	var cpu := 0.0
	var gpu := 0.0
	if parts.has("cpu"):
		cpu = float(parts["cpu"]["metrics"].get("score", 0))
	if parts.has("gpu"):
		gpu = float(parts["gpu"]["metrics"].get("score", 0))
	var memory := memory_score(parts.get("ram", {}))
	var storage := storage_score(parts.get("storage", {}))
	var cooling := cooling_score(parts)
	var load := load_estimate(parts)

	var gaming := cpu * 0.25 + gpu * 0.5 + memory * 0.1 + storage * 0.1 + cooling * 0.05
	var productivity := cpu * 0.5 + gpu * 0.2 + memory * 0.15 + storage * 0.15
	var total := int(round(gaming * 0.6 + productivity * 0.4))

	# 帧数只是比例估算：显卡决定上限，CPU 决定能不能喂饱它
	var cpu_factor := clampf(0.55 + cpu / 200.0, 0.55, 1.05)
	var fhd := int(round(gpu * 2.2 * cpu_factor))
	var qhd := int(round(fhd * 0.62))
	var uhd := int(round(fhd * 0.33))

	var wattage := 0.0
	if parts.has("psu"):
		wattage = float(parts["psu"]["metrics"].get("wattage", 0))
	var psu_headroom := wattage - float(load["total"])

	var bottlenecks: Array = []
	if parts.has("gpu") and parts.has("cpu") and gpu - cpu > 15.0:
		bottlenecks.append("显卡强于 CPU：1080p 下 CPU 可能先到顶，显卡吃不满。")
	if parts.has("cpu") and parts.has("gpu") and cpu - gpu > 15.0:
		bottlenecks.append("CPU 强于显卡：瓶颈在显卡，升级显卡收益更大。")
	if parts.has("cooler") and parts.has("cpu") \
			and float(parts["cooler"]["metrics"].get("tdpCapacity", 0)) < float(parts["cpu"]["metrics"].get("tdp", 0)) * 0.9:
		bottlenecks.append("散热解热能力低于 CPU TDP，长时间高负载会降频。")
	if parts.has("psu") and psu_headroom < float(load["total"]) * 0.2:
		bottlenecks.append("电源余量偏小（不足 20%），建议换更大瓦数。")

	var missing: Array = []
	for cat in PcCatalog.CATEGORIES:
		if not parts.has(String(cat["id"])):
			missing.append(String(cat["label"]))

	return {
		"total": total,
		"gaming": int(round(gaming)),
		"productivity": int(round(productivity)),
		"cpu": int(cpu),
		"gpu": int(gpu),
		"memory": int(round(memory)),
		"storage": int(round(storage)),
		"cooling": int(round(cooling)),
		"load": load,
		"psuHeadroom": int(round(psu_headroom)),
		"fps": {"fhd": fhd, "qhd": qhd, "uhd": uhd},
		"tier": tier_of(total),
		"bottlenecks": bottlenecks,
		"missing": missing,
	}
