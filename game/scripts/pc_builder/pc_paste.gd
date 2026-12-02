class_name PcPaste
extends RefCounted
## 硅脂（对应 .migrate-src/pc/paste.js）。
##
## 模型取自装机常识：
## - AM5 顶盖 40 × 40mm，理想用量大约 0.08~0.15ml，一颗黄豆大小（中点法）最稳；
## - 太少 → 压开后盖不满，边角有空隙，温度明显偏高；
## - 太多 → 溢出到顶盖外、糊到插座边；
## - 抹平（刮刀）覆盖率高，但容易裹进气泡，长期会「泵出」失效。
## 拆下散热器以后硅脂已经被压过一次，再次安装必须擦掉重涂（pressed 标记）。

## 顶盖面积（cm²），AM5 是 40 × 40mm
const IHS_AREA := 16.0
## 理想用量（ml）
const IDEAL_ML := 0.1

const PATTERNS := [
	{"id": "dot", "label": "中点法", "hint": "挤一颗黄豆大小在正中，靠扣具压力自己摊开", "spread": 1.0, "bubble": 0.02},
	{"id": "line", "label": "一条线", "hint": "沿长边挤一条，适合顶盖偏长的平台", "spread": 0.95, "bubble": 0.04},
	{"id": "cross", "label": "十字", "hint": "横竖各一条，覆盖快但容易挤多", "spread": 0.92, "bubble": 0.05},
	{"id": "spread", "label": "刮平", "hint": "用刮刀抹匀，覆盖率高但容易裹气泡", "spread": 1.06, "bubble": 0.12},
]

static func pattern_by_id(id: String) -> Dictionary:
	for p in PATTERNS:
		if String(p["id"]) == id:
			return p
	return PATTERNS[0]

static func pattern_label(id: String) -> String:
	return String(pattern_by_id(id)["label"])

## input: {pattern_id, amount(ml), offset(cm)}
static func evaluate_paste(input: Dictionary) -> Dictionary:
	var pattern_id := String(input.get("pattern_id", "dot"))
	var amount := float(input.get("amount", IDEAL_ML))
	var offset := float(input.get("offset", 0.0))
	var pattern := pattern_by_id(pattern_id)
	var ml := clampf(amount, 0.0, 0.5)
	var ratio := ml / IDEAL_ML

	var notes: Array = []
	# 覆盖：用量到 1.0 倍基本铺满，刮平/十字略快，超出后不再提升
	var coverage := clampf(0.28 + ratio * 0.78 * float(pattern["spread"]), 0.0, 1.0)
	# 涂偏了：中间厚、边角空，覆盖率打折
	var off_factor := clampf(1.0 - offset / 3.2, 0.0, 1.0)
	coverage = clampf(coverage * (0.55 + 0.45 * off_factor), 0.0, 1.0)
	# 气泡：成片的小空腔，按覆盖面积折算
	var bubble := float(pattern["bubble"]) * (1.0 + maxf(0.0, ratio - 1.0))
	coverage = clampf(coverage - bubble * 0.35, 0.0, 1.0)

	# 溢出：超过 1.25 倍理想用量就开始往外糊
	var spill := clampf((ratio - 1.25) / 0.75, 0.0, 1.0)

	# 平均厚度（cm）：体积 / 覆盖面积
	var thickness := (ml / (IHS_AREA * coverage)) if coverage > 0.05 else 0.0

	if ml < 0.04:
		notes.append({"level": "warn", "text": "硅脂太少了，压开后边角肯定盖不满"})
	if ratio > 1.5:
		notes.append({"level": "warn", "text": "挤太多了，会溢出到顶盖外面，弄脏主板"})
	if offset > 1.0:
		notes.append({"level": "warn", "text": "涂抹点偏离中心，压开后中间厚、四角空"})
	if String(pattern["id"]) == "spread":
		notes.append({"level": "info", "text": "刮平容易裹气泡，长期高低温循环会泵出"})

	# 热阻惩罚（°C）：覆盖不足是主因，气泡与溢出是小头
	var uncovered := clampf(1.0 - coverage, 0.0, 1.0)
	var penalty := uncovered * 22.0 + bubble * 14.0 + spill * 3.0

	var quality := "poor"
	if coverage > 0.92 and spill < 0.15:
		quality = "good"
	elif coverage > 0.75:
		quality = "ok"

	return {
		"patternId": String(pattern["id"]),
		"patternLabel": String(pattern["label"]),
		"amount": ml,
		"coverage": snappedf(coverage, 0.001),
		"spill": snappedf(spill, 0.001),
		"thickness": snappedf(thickness, 0.0001),
		"bubble": snappedf(bubble, 0.001),
		"offset": offset,
		"penaltyC": snappedf(penalty, 0.1),
		"quality": quality,
		"notes": notes,
	}

## 已涂好的硅脂能不能直接用：拆过散热器就得重涂
static func usable_paste(paste: Dictionary) -> bool:
	return not paste.is_empty() and not bool(paste.get("pressed", false))

## 面板滑条（2~30，步长 1）→ 毫升
static func slider_to_ml(value: int) -> float:
	return float(value) / 100.0

## 毫升 → μl 文案
static func ml_to_ul_text(ml: float) -> String:
	return "%d μl" % int(round(ml * 1000.0))
