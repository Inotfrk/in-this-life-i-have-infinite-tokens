class_name HcCourse
extends RefCounted
## 硬件课 · 状态机（对应 .migrate-src/course/course.js）。
##
## 纯数据 + 纯函数，不依赖场景、不依赖 UI：无头自测脚本可以直接调用。
## 约定（与网页版一致）：
## - 状态全部在内存里，重置即重建；每件部件都有稳定 id、中文名称、用途与示意参数；
## - 动作 = { type, ... }，apply() 返回新的 state、一条反馈 { kind, text } 与本次奖励；
## - 完成判定只看模拟状态，不看反馈文本、不看是否点过说明；
## - 奖励只发一次：拆掉重装不会重复加 XP，只有「全部重置」把练习进度一起清空。
##
## 「空」一律用空字符串（""）/ 空字典（{}）表示，不用 null —— 存档走 JSON，空串更稳。

# ---------------------------------------------------------------- 课程数据

const XP_PER_QUEST := 100

const LESSONS := [
	{"id": "intro", "title": "认识电脑", "icon": "🖥"},
	{"id": "connect", "title": "虚拟连线", "icon": "🔌"},
	{"id": "care", "title": "保养判断", "icon": "🧽"},
	{"id": "build", "title": "虚拟装机", "icon": "🧩"},
]

const STEP_ROMAN := {
	"intro": "Ⅰ", "connect": "Ⅱ", "care": "Ⅲ", "build": "Ⅳ",
}

const QUESTS := {
	"intro": {
		"id": "intro", "code": "环节 Ⅰ", "title": "识器之眼",
		"brief": "把桌面上的设备认全，把内部件分进正确的箱子。", "xp": 100,
	},
	"connect": {
		"id": "connect", "code": "环节 Ⅱ", "title": "接线之手",
		"brief": "把电脑和游戏主机分别接到显示器上。", "xp": 100,
	},
	"care": {
		"id": "care", "code": "环节 Ⅲ", "title": "护屏之心",
		"brief": "关机断电，用正确的工具和力度把屏幕擦干净。", "xp": 100,
	},
	"build": {
		"id": "build", "code": "环节 Ⅳ", "title": "装机之魂",
		"brief": "把 CPU、内存、显卡放进各自该去的槽位。", "xp": 100,
	},
}

const RANKS := [
	{"id": "novice", "name": "见习学员", "minXp": 0, "title": "刚在门口报到的学员"},
	{"id": "tinker", "name": "装机技师", "minXp": 100, "title": "第一台机器已经能独立装好"},
	{"id": "artisan", "name": "硬件工匠", "minXp": 200, "title": "每一条线都知道该去哪"},
	{"id": "master", "name": "课程导师", "minXp": 300, "title": "硬件知识随手可取"},
	{"id": "legend", "name": "硬件大师", "minXp": 400, "title": "四个环节都完成了"},
]

const DESK_DEVICES := ["monitor", "host", "keyboard", "mouse"]

const DEVICES := {
	"host": {"name": "主机", "use": "运算和输出都在里面，屏幕只是显示。"},
	"monitor": {"name": "显示器", "use": "负责显示画面，本身不做运算。"},
	"keyboard": {"name": "键盘", "use": "用来输入文字和快捷键。"},
	"mouse": {"name": "鼠标", "use": "用来移动指针、点按操作。"},
	"laptop": {"name": "笔记本", "use": "把主机、屏幕和键盘做在一起，不用外接也能用。"},
}

## 桌面上的落位（每件设备一个位置，放错位置给原因）
const DESK_SLOTS := [
	{"id": "monitor", "label": "屏幕位", "accept": "monitor"},
	{"id": "host", "label": "主机位", "accept": "host"},
	{"id": "keyboard", "label": "键盘位", "accept": "keyboard"},
	{"id": "mouse", "label": "鼠标位", "accept": "mouse"},
]

const CARDS := ["cpu", "ram", "gpu", "storage"]

const BINS := [
	{"id": "compute", "label": "运算（做计算）"},
	{"id": "memory", "label": "暂存（运行时数据）"},
	{"id": "graphics", "label": "图形（显存相关）"},
	{"id": "longterm", "label": "长期存储（断电还在）"},
]

const CARD_INFO := {
	"cpu": {"name": "CPU", "bin": "compute", "use": "负责运算，程序跑得快不快主要看它。"},
	"ram": {"name": "内存", "bin": "memory", "use": "给正在运行的程序临时存放数据，断电就清空。"},
	"gpu": {"name": "显卡", "bin": "graphics", "use": "负责图形计算，它自己的显存专门放画面数据。"},
	"storage": {"name": "硬盘", "bin": "longterm", "use": "长期存放系统、文件和游戏，断电也在。"},
}

const CABLES := {
	"hdmi": {"name": "HDMI 线", "note": "既能传画面也能传声音。"},
	"dp": {"name": "DP 线", "note": "常见于显示器，长得和 HDMI 不一样。"},
}

## 两个场景各自独立的端口状态
const SCENES := {
	"pc": {
		"label": "电脑 → 显示器",
		"devices": {
			"pc": {"name": "电脑主机", "ports": {"hdmi": "HDMI", "dp": "DP"}},
			"monitor": {"name": "显示器", "ports": {"hdmi": "HDMI", "dp": "DP"}},
		},
	},
	"console": {
		"label": "游戏主机 → 显示器",
		"devices": {
			"console": {"name": "游戏主机", "ports": {"hdmi": "HDMI"}},
			"monitor": {"name": "显示器", "ports": {"hdmi": "HDMI"}},
		},
	},
}

const TOOLS := {
	"microfiber": {"name": "超细纤维布", "safe": true, "note": ""},
	"spray": {"name": "屏幕清洁喷雾", "safe": true, "note": "按说明喷在布上，不要直接喷屏幕。"},
	"paper": {"name": "纸巾", "safe": false, "note": "纸巾可能留纤维，长期擦会磨花涂层。"},
	"corrosive": {"name": "腐蚀性清洁剂", "safe": false, "note": "会腐蚀屏幕涂层，绝对不要用。"},
}

const ZONES := [
	{"id": "top", "label": "上区"},
	{"id": "mid", "label": "中区"},
	{"id": "bottom", "label": "下区"},
]

const BUILD_PARTS := ["cpu", "ram", "gpu"]

const BUILD_SLOTS := [
	{"id": "cpu", "label": "CPU 槽", "accept": "cpu"},
	{"id": "ram", "label": "内存槽", "accept": "ram"},
	{"id": "gpu", "label": "显卡槽", "accept": "gpu"},
]

const BUILD_INFO := {
	"cpu": {"name": "CPU", "use": "负责运算。", "specs": "示意参数：8 核 / 4.2–5.0 GHz", "price": "示意价格：未设定"},
	"ram": {"name": "内存", "use": "给运行中的程序暂存数据。", "specs": "示意参数：32 GB / 6000 MT/s", "price": "示意价格：未设定"},
	"gpu": {"name": "显卡", "use": "负责图形计算，自带显存。", "specs": "示意参数：16 GB 显存 / 三风扇", "price": "示意价格：未设定"},
}

const MAX_CARE_HISTORY := 20

## 环节说明（原 app.js 的 LESSON_TEXT，逐字照抄）
const LESSON_TEXT := {
	"intro": {
		"body": [
			"桌上这台电脑由几件设备组成：主机负责运算，显示器只负责显示，键盘和鼠标用来操作。",
			"先把零件盘里的设备摆到桌面上，再给每件设备贴名字标签；最后把机箱里的部件卡投进对应的分类箱。",
		],
		"hints": [
			"点一下部件把它拿起来，再点它该去的位置——不用拖。",
			"放错地方会说明原因，部件自动回到零件盘，可以重来。",
			"标签要贴对才会点亮设备；内存是运行时暂存，硬盘是长期存储，显存是显卡自己的图形数据。",
		],
	},
	"connect": {
		"body": [
			"真实设备和线缆接口长什么样，就按示意图去连：先从线盒拿一根线，再点两端的端口。",
			"电脑和游戏主机是两个独立场景，各自记录自己的连线状态。",
		],
		"hints": [
			"DP 接不进只标 HDMI 的端口——外形不同，功能也不同。",
			"点已经插好的端口可以把线拔掉，端口回到「空」。",
			"真实设备请按说明书断电后再操作，本课不指示拔插真实线缆。",
		],
	},
	"care": {
		"body": [
			"清洁屏幕的顺序是：关机 → 拔掉电源 → 拿超细纤维布 → 选「轻擦」→ 逐个分区擦干净 → 收起工具。",
			"力度用屏幕上的档位按钮表达，不靠手指按压；直接用喷雾、纸巾或腐蚀性清洁剂都会留下痕迹。",
		],
		"hints": [
			"没关机就动工具会先被拦下；带电擦拭会出现警示痕迹。",
			"选「重压」会留下划痕，切回「轻擦」再擦一遍可以补救。",
			"具体清洁方法以设备说明书为准；出现进液、异味或发热异常就停下来找专业人员。",
		],
	},
	"build": {
		"body": [
			"这是示意用的简化主板：只有 CPU、内存、显卡三个槽，用来练习「拿起 → 放进」和纠错。",
			"槽位、尺寸和顺序都是教学简化，不代表真实接口或兼容性，不能照此装实体机。",
		],
		"hints": [
			"点部件拿起，再点对应的空槽放入；放错槽、放到已占的槽或空白处都会说明原因。",
			"点已安装的部件可以取下来；「撤销」只退最近一次成功放置。",
			"下方显示的是示意参数与「示意价格：未设定」，不是实时价格或选购建议。",
		],
	},
}

## 环节完成横幅（原 app.js render() 里的 done-banner 文案）
const DONE_BANNER := {
	"intro": "✅ 设备就位、标签正确、部件卡都投对箱：本环节完成。",
	"connect": "✅ 两个模拟场景都接通了：信号已接通（仅模拟，不指示拔插真实线缆）。",
	"care": "✅ 关机、断电、轻擦三个分区：屏幕已清洁（具体方法仍以设备说明书为准）。",
	"build": "✅ 三件部件都在正确槽位：模拟装机练习完成（仅模拟，不代表真实机器能开机或组合兼容）。",
}

const DONE_ALL_BANNER := "🏁 四个环节的模拟操作都完成了：这台「模拟电脑」可以收工（仅模拟练习，不代表真实机器可用）。"

const SAFETY_STRIP := "所有操作都发生在模拟界面里：不要照此拆装真实设备，遇到异常请停止并咨询厂商或专业人士。"

# ---------------------------------------------------------------- 初始状态

static func create_state() -> Dictionary:
	return {
		"lesson": "intro",
		"intro": {
			"picked": "",
			"desk": {},           # slotId -> deviceId
			"pickedDevice": "",   # 贴标签时先选中的设备
			"labels": {},         # deviceId -> labelId
			"pickedCard": "",
			"cards": {},          # cardId -> binId（投对才算）
			"counts": {"compute": 0, "memory": 0, "graphics": 0, "longterm": 0},
		},
		"connect": {
			"scene": "pc",
			"cable": "",
			"pending": {},        # { device, port }
			"linksByScene": {"pc": [], "console": []},
		},
		"care": {
			"powered": true,
			"plugged": true,
			"tool": "",
			"strength": "",
			"zones": {"top": "dirty", "mid": "dirty", "bottom": "dirty"},
			"stowed": false,
			"history": [],
		},
		"build": {
			"selected": "",
			"installed": {},
			"undo": [],
		},
		"guild": {
			"xp": 0,
			"awarded": {},        # lessonId -> true，奖励只发一次
		},
		"lastReward": null,
		"feedback": {"kind": "info", "text": "先拿起一件部件，再点它该去的位置。"},
	}

# ---------------------------------------------------------------- 只读查询

static func lesson_ids() -> Array:
	var out: Array = []
	for lesson in LESSONS:
		out.append(String(lesson["id"]))
	return out

static func has_lesson(id: String) -> bool:
	return QUESTS.has(id)

static func quest_of(id: String) -> Dictionary:
	return QUESTS.get(id, QUESTS["intro"])

static func lesson_title(id: String) -> String:
	return String(quest_of(id)["title"])

static func scene_links(state: Dictionary, scene: String = "") -> Array:
	var sc := scene
	if sc.is_empty():
		sc = String(state["connect"]["scene"])
	var by_scene: Dictionary = state["connect"]["linksByScene"]
	var links: Variant = by_scene.get(sc, [])
	if typeof(links) != TYPE_ARRAY:
		return []
	return links

static func find_link(state: Dictionary, scene: String, device: String, port: String) -> Dictionary:
	for link in scene_links(state, scene):
		if typeof(link) != TYPE_DICTIONARY:
			continue
		var from: Dictionary = link.get("from", {})
		var to: Dictionary = link.get("to", {})
		if (String(from.get("device", "")) == device and String(from.get("port", "")) == port) \
				or (String(to.get("device", "")) == device and String(to.get("port", "")) == port):
			return link
	return {}

## 只读：某端口当前插着什么线（"" = 空）
static func port_state(state: Dictionary, scene: String, device: String, port: String) -> String:
	var link := find_link(state, scene, device, port)
	if link.is_empty():
		return ""
	return String(link.get("cable", ""))

## 只读：完成情况（唯一的完成判定来源）
static func completion(state: Dictionary) -> Dictionary:
	var intro: Dictionary = state["intro"]
	var care: Dictionary = state["care"]
	var build: Dictionary = state["build"]

	var desk_done := true
	for slot in DESK_SLOTS:
		if String(intro["desk"].get(slot["id"], "")) != String(slot["accept"]):
			desk_done = false
	var labels_done := true
	for device in DESK_DEVICES:
		if String(intro["labels"].get(device, "")) != String(device):
			labels_done = false
	var cards_done := true
	for card in CARDS:
		if String(intro["cards"].get(card, "")).is_empty():
			cards_done = false

	var connect_done := _has_link(state, "pc", "hdmi", "pc", "hdmi", "monitor", "hdmi") \
		and _has_link(state, "console", "hdmi", "console", "hdmi", "monitor", "hdmi")

	var care_done := (not bool(care["powered"])) and (not bool(care["plugged"])) \
		and String(care["strength"]) == "light"
	for zone in ZONES:
		if String(care["zones"].get(zone["id"], "")) != "clean":
			care_done = false

	var build_done := true
	for part in BUILD_PARTS:
		if not bool(build["installed"].get(part, false)):
			build_done = false

	return {
		"intro": desk_done and labels_done and cards_done,
		"connect": connect_done,
		"care": care_done,
		"build": build_done,
		"all": desk_done and labels_done and cards_done and connect_done and care_done and build_done,
	}

static func _has_link(state: Dictionary, scene: String, cable: String, a_device: String,
		a_port: String, b_device: String, b_port: String) -> bool:
	for link in scene_links(state, scene):
		if typeof(link) != TYPE_DICTIONARY:
			continue
		if String(link.get("cable", "")) != cable:
			continue
		var from: Dictionary = link.get("from", {})
		var to: Dictionary = link.get("to", {})
		var fd := String(from.get("device", ""))
		var fp := String(from.get("port", ""))
		var td := String(to.get("device", ""))
		var tp := String(to.get("port", ""))
		if (fd == a_device and fp == a_port and td == b_device and tp == b_port) \
				or (fd == b_device and fp == b_port and td == a_device and tp == a_port):
			return true
	return false

## 只读：给界面用的进度文案
static func progress_of(state: Dictionary) -> Dictionary:
	var done := completion(state)
	var intro: Dictionary = state["intro"]
	var care: Dictionary = state["care"]

	var intro_done := 0
	for slot in DESK_SLOTS:
		if String(intro["desk"].get(slot["id"], "")) == String(slot["accept"]):
			intro_done += 1
	for device in DESK_DEVICES:
		if String(intro["labels"].get(device, "")) == String(device):
			intro_done += 1
	for card in CARDS:
		if not String(intro["cards"].get(card, "")).is_empty():
			intro_done += 1

	var connect_done := 0
	if _has_link(state, "pc", "hdmi", "pc", "hdmi", "monitor", "hdmi"):
		connect_done += 1
	if _has_link(state, "console", "hdmi", "console", "hdmi", "monitor", "hdmi"):
		connect_done += 1

	var care_done := 0
	for zone in ZONES:
		if String(care["zones"].get(zone["id"], "")) == "clean":
			care_done += 1
	if not bool(care["powered"]):
		care_done += 1
	if not bool(care["plugged"]):
		care_done += 1

	var build_done := 0
	for part in BUILD_PARTS:
		if bool(state["build"]["installed"].get(part, false)):
			build_done += 1

	return {
		"done": done,
		"counts": {
			"intro": [intro_done, DESK_SLOTS.size() + DESK_DEVICES.size() + CARDS.size()],
			"connect": [connect_done, 2],
			"care": [care_done, ZONES.size() + 2],
			"build": [build_done, BUILD_PARTS.size()],
		},
	}

## 由 XP 取当前等级与下一级（纯函数，界面与自检共用）
static func rank_of(xp: int = 0) -> Dictionary:
	var safe_xp: int = maxi(0, xp)
	var index := 0
	for i in RANKS.size():
		if safe_xp >= int(RANKS[i]["minXp"]):
			index = i
	var rank: Dictionary = RANKS[index].duplicate(true)
	rank["index"] = index
	rank["xp"] = safe_xp
	if index + 1 < RANKS.size():
		var next_rank: Dictionary = RANKS[index + 1]
		var span: float = float(int(next_rank["minXp"]) - int(rank["minXp"]))
		rank["next"] = next_rank
		rank["progress"] = minf(1.0, maxf(0.0, float(safe_xp - int(rank["minXp"])) / maxf(1.0, span)))
		rank["toNext"] = maxi(0, int(next_rank["minXp"]) - safe_xp)
	else:
		rank["next"] = null
		rank["progress"] = 1.0
		rank["toNext"] = 0
	return rank

# ---------------------------------------------------------------- 动作

static func _say(kind: String, text: String) -> Dictionary:
	return {"kind": kind, "text": text}

## 执行一个动作，并在状态真正达标时结算课程环节。
## @returns {{state, feedback, reward}}
static func apply(state: Dictionary, action: Dictionary = {}) -> Dictionary:
	var next: Dictionary = state.duplicate(true)
	var feedback: Dictionary = reduce(next, action)
	var before: Dictionary = rank_of(int(next["guild"]["xp"]))

	var done: Dictionary = completion(next)
	var gained: Array = []
	for lesson in LESSONS:
		var lid := String(lesson["id"])
		if not bool(done.get(lid, false)):
			continue
		if bool(next["guild"]["awarded"].get(lid, false)):
			continue
		var quest: Dictionary = QUESTS[lid]
		next["guild"]["awarded"][lid] = true
		next["guild"]["xp"] = int(next["guild"]["xp"]) + int(quest["xp"])
		gained.append(quest)

	var reward: Variant = null
	if not gained.is_empty():
		var after: Dictionary = rank_of(int(next["guild"]["xp"]))
		var xp := 0
		var names := PackedStringArray()
		for quest in gained:
			xp += int(quest["xp"])
			names.append("「%s」" % String(quest["title"]))
		var text := String(feedback["text"]) + " 课程记下了环节" + "、".join(names) \
			+ "，+" + str(xp) + " XP。"
		if int(after["index"]) > int(before["index"]):
			text += " 晋升为「%s」。" % String(after["name"])
		next["feedback"] = _say("ok", text)
		reward = {
			"quests": _quest_titles(gained),
			"xp": xp,
			"rankBefore": before,
			"rankAfter": after,
			"rankedUp": int(after["index"]) > int(before["index"]),
		}
	else:
		next["feedback"] = feedback
	next["lastReward"] = reward
	return {"state": next, "feedback": next["feedback"], "reward": reward}

static func _quest_titles(quests: Array) -> Array:
	var out: Array = []
	for quest in quests:
		out.append(String(quest["title"]))
	return out

static func reduce(state: Dictionary, action: Dictionary = {}) -> Dictionary:
	var type := String(action.get("type", ""))
	match type:
		# ------------------------------------------------------------ 认识电脑
		"lesson":
			var id := String(action.get("id", ""))
			if not has_lesson(id):
				return _say("error", "没有这个环节")
			state["lesson"] = id
			return _say("info", "已切到「%s」。" % lesson_title(id))
		"intro-pick":
			var id := String(action.get("id", ""))
			if not DEVICES.has(id):
				return _say("error", "没有这件部件")
			state["intro"]["picked"] = id
			return _say("info", "拿起了%s：%s" % [String(DEVICES[id]["name"]), String(DEVICES[id]["use"])])
		"intro-place":
			var picked := String(state["intro"]["picked"])
			var slot := _find_slot(DESK_SLOTS, String(action.get("slot", "")))
			if picked.is_empty():
				return _say("error", "先拿起一件部件，再点位置")
			if slot.is_empty():
				return _say("error", "这里不是桌面上的位置")
			if picked == "laptop":
				state["intro"]["picked"] = ""
				return _say("error", "%s不需要摆在这张桌面上：%s" % [
					String(DEVICES["laptop"]["name"]), String(DEVICES["laptop"]["use"])])
			if String(slot["accept"]) != picked:
				state["intro"]["picked"] = ""
				return _say("error", "这里是%s，放不下%s（%s）" % [
					String(slot["label"]), String(DEVICES[picked]["name"]), String(DEVICES[picked]["use"])])
			var occupied := false
			for key in state["intro"]["desk"].keys():
				if String(state["intro"]["desk"][key]) == picked:
					occupied = true
			if occupied:
				return _say("error", "%s已经放好了" % String(DEVICES[picked]["name"]))
			state["intro"]["desk"][String(slot["id"])] = picked
			state["intro"]["picked"] = ""
			return _say("ok", "%s放好了，点它旁边的标签给它贴上名字。" % String(DEVICES[picked]["name"]))
		"intro-pick-label":
			var device := String(action.get("device", ""))
			if not bool(state["intro"]["desk"].has(device)) and not DEVICES.has(device):
				return _say("error", "先把它放到桌面上")
			if not bool(state["intro"]["desk"].has(device)):
				return _say("error", "先把%s放到桌面上，再贴标签" % String(DEVICES[device]["name"]))
			state["intro"]["pickedDevice"] = device
			return _say("info", "要给%s贴哪个标签？点下面的名称标签。" % String(DEVICES[device]["name"]))
		"intro-label":
			var device := String(state["intro"]["pickedDevice"])
			var label := String(action.get("label", ""))
			if device.is_empty():
				return _say("error", "先点一件设备，再点名称标签")
			if not DEVICES.has(label) or label == "laptop":
				return _say("error", "这不是桌面设备的标签")
			if label != device:
				state["intro"]["pickedDevice"] = ""
				return _say("error", "标签贴错了：%s是%s，和这件不一样。" % [
					String(DEVICES[label]["name"]), String(DEVICES[label]["use"])])
			state["intro"]["labels"][device] = device
			state["intro"]["pickedDevice"] = ""
			return _say("ok", "标签正确，%s点亮了。" % String(DEVICES[device]["name"]))
		"intro-pick-card":
			var id := String(action.get("id", ""))
			if not CARD_INFO.has(id):
				return _say("error", "没有这张卡片")
			state["intro"]["pickedCard"] = id
			return _say("info", "拿起%s卡片：%s" % [
				String(CARD_INFO[id]["name"]), String(CARD_INFO[id]["use"])])
		"intro-drop-card":
			var card := String(state["intro"]["pickedCard"])
			var bin := _find_slot(BINS, String(action.get("bin", "")))
			if card.is_empty():
				return _say("error", "先拿起一张部件卡")
			if bin.is_empty():
				return _say("error", "这不是分类箱")
			if not String(state["intro"]["cards"].get(card, "")).is_empty():
				return _say("error", "%s已经投过箱了" % String(CARD_INFO[card]["name"]))
			if String(CARD_INFO[card]["bin"]) != String(bin["id"]):
				state["intro"]["pickedCard"] = ""
				return _say("error", "投错箱了：%s是%s找找更合适的箱子。" % [
					String(CARD_INFO[card]["name"]), String(CARD_INFO[card]["use"])])
			state["intro"]["cards"][card] = String(bin["id"])
			state["intro"]["counts"][String(bin["id"])] = int(state["intro"]["counts"].get(String(bin["id"]), 0)) + 1
			state["intro"]["pickedCard"] = ""
			return _say("ok", "%s投进了「%s」，计数 +1。" % [
				String(CARD_INFO[card]["name"]), String(bin["label"])])

		# ------------------------------------------------------------ 虚拟连线
		"connect-scene":
			var scene_id := String(action.get("scene", ""))
			if not SCENES.has(scene_id):
				return _say("error", "没有这个场景")
			state["connect"]["scene"] = scene_id
			state["connect"]["cable"] = ""
			state["connect"]["pending"] = {}
			return _say("info", "切到「%s」，这个场景的连线单独记录。" % String(SCENES[scene_id]["label"]))
		"connect-cable":
			var cable := String(action.get("cable", ""))
			if not CABLES.has(cable):
				return _say("error", "线盒里没有这根线")
			state["connect"]["cable"] = cable
			state["connect"]["pending"] = {}
			return _say("info", "拿起%s：%s" % [String(CABLES[cable]["name"]), String(CABLES[cable]["note"])])
		"connect-port":
			var scene_key := String(state["connect"]["scene"])
			var scene: Dictionary = SCENES[scene_key]
			var devices: Dictionary = scene["devices"]
			var device_id := String(action.get("device", ""))
			var port := String(action.get("port", ""))
			if not devices.has(device_id):
				return _say("error", "这个场景里没有这台设备")
			var device: Dictionary = devices[device_id]
			var ports: Dictionary = device["ports"]
			if not ports.has(port):
				return _say("error", "这个设备没有这个端口")
			var port_label := String(ports[port])

			# 已经插着线 → 拔出
			var existing := find_link(state, scene_key, device_id, port)
			if not existing.is_empty():
				var kept: Array = []
				for link in scene_links(state, scene_key):
					if typeof(link) == TYPE_DICTIONARY and link != existing:
						kept.append(link)
				state["connect"]["linksByScene"][scene_key] = kept
				return _say("info", "线已拔出，端口恢复为空。")

			var cable := String(state["connect"]["cable"])
			if cable.is_empty():
				return _say("error", "先从线盒里拿一根线")
			if cable != port:
				return _say("error", "这个端口标的是 %s，%s插不进去——换一根线试试。" % [
					port_label, String(CABLES[cable]["name"])])
			var pending: Dictionary = state["connect"]["pending"]
			if pending.is_empty():
				state["connect"]["pending"] = {"device": device_id, "port": port}
				return _say("info", "%s的 %s 接好一端了，再点另一台设备的端口。" % [
					String(device["name"]), port_label])
			if String(pending.get("device", "")) == device_id and String(pending.get("port", "")) == port:
				state["connect"]["pending"] = {}
				return _say("info", "取消这一端，重新点。")
			var link := {
				"cable": cable,
				"from": {"device": String(pending.get("device", "")), "port": String(pending.get("port", ""))},
				"to": {"device": device_id, "port": port},
			}
			var links: Array = scene_links(state, scene_key).duplicate(true)
			links.append(link)
			state["connect"]["linksByScene"][scene_key] = links
			state["connect"]["pending"] = {}
			var from_device: Dictionary = devices[String(link["from"]["device"])]
			return _say("ok", "信号已接通：%s → %s（%s）。" % [
				String(from_device["name"]), String(device["name"]), cable.to_upper()])
		"connect-reset":
			var scene_key := String(state["connect"]["scene"])
			state["connect"]["linksByScene"][scene_key] = []
			state["connect"]["cable"] = ""
			state["connect"]["pending"] = {}
			return _say("info", "这个场景的连线清空了。")

		# ------------------------------------------------------------ 保养判断
		"care-power":
			if not bool(state["care"]["powered"]):
				return _say("info", "已经关机了。")
			state["care"]["powered"] = false
			var history: Array = state["care"]["history"]
			history.append({"powered": true})
			if history.size() > MAX_CARE_HISTORY:
				history = history.slice(history.size() - MAX_CARE_HISTORY, history.size())
			state["care"]["history"] = history
			return _say("ok", "电源灯熄灭了。下一步：把插头拔掉。")
		"care-unplug":
			if bool(state["care"]["powered"]):
				return _say("error", "先关机再拔电——带电操作不安全。")
			if not bool(state["care"]["plugged"]):
				return _say("info", "已经拔掉了。")
			state["care"]["plugged"] = false
			state["care"]["history"].append({"plugged": true})
			return _say("ok", "插头离开了插座。现在可以从工具架上拿工具。")
		"care-tool":
			if bool(state["care"]["powered"]):
				return _say("error", "先关机：屏幕亮着时别动清洁工具。")
			var tool := String(action.get("tool", ""))
			if not TOOLS.has(tool):
				return _say("error", "工具架上没有这个工具")
			state["care"]["tool"] = tool
			if not bool(TOOLS[tool]["safe"]):
				return _say("error", "%s：%s（可以放回工具架换一个）" % [
					String(TOOLS[tool]["name"]), String(TOOLS[tool]["note"])])
			return _say("info", "拿起了%s。%s" % [String(TOOLS[tool]["name"]), String(TOOLS[tool]["note"])])
		"care-strength":
			if String(state["care"]["tool"]).is_empty():
				return _say("error", "先拿工具，再选力度")
			var strength := String(action.get("strength", ""))
			if strength != "light" and strength != "heavy":
				return _say("error", "力度只有「轻擦」和「重压」两档")
			state["care"]["strength"] = strength
			return _say("info", "选了「轻擦」。" if strength == "light" else "选了「重压」——屏幕上会留划痕，确认要这么做吗？")
		"care-wipe":
			var zone := _find_slot(ZONES, String(action.get("zone", "")))
			if zone.is_empty():
				return _say("error", "没有这个屏幕分区")
			if String(state["care"]["tool"]).is_empty():
				return _say("error", "先从工具架上拿起清洁工具")
			if String(state["care"]["strength"]).is_empty():
				return _say("error", "先选力度档位（轻擦 / 重压）")
			var zone_id := String(zone["id"])
			var zone_label := String(zone["label"])
			state["care"]["stowed"] = false
			var before: Dictionary = state["care"]["zones"].duplicate(true)
			var tool := String(state["care"]["tool"])

			if bool(state["care"]["powered"]):
				state["care"]["zones"][zone_id] = "hazard"
				state["care"]["history"].append({"zones": before})
				return _say("error", "带电擦拭太危险：%s出现了警示痕迹。先关机断电再来。" % zone_label)
			if (not bool(state["care"]["plugged"])) and tool == "corrosive":
				state["care"]["zones"][zone_id] = "hazard"
				state["care"]["history"].append({"zones": before})
				return _say("error", "%s被腐蚀性清洁剂损伤了，涂层会花——换超细纤维布重来。" % zone_label)
			if tool == "spray":
				state["care"]["zones"][zone_id] = "water"
				state["care"]["history"].append({"zones": before})
				return _say("error", "直接把清洁喷雾喷到%s上会进液：出现水痕。应该喷在布上再擦。" % zone_label)
			if tool == "paper":
				state["care"]["zones"][zone_id] = "mark"
				state["care"]["history"].append({"zones": before})
				return _say("error", "纸巾在%s上留下纤维和细划痕，别用纸巾擦屏幕。" % zone_label)
			if String(state["care"]["strength"]) == "heavy":
				state["care"]["zones"][zone_id] = "mark"
				state["care"]["history"].append({"zones": before})
				return _say("error", "「重压」把%s压出了划痕。切回「轻擦」再擦一次可以补救。" % zone_label)
			state["care"]["zones"][zone_id] = "clean"
			state["care"]["history"].append({"zones": before})
			return _say("ok", "%s擦干净了（超细纤维布 + 轻擦）。" % zone_label)
		"care-stow":
			if String(state["care"]["tool"]).is_empty():
				return _say("error", "手里还没有工具")
			state["care"]["tool"] = ""
			state["care"]["stowed"] = true
			var all_clean := true
			for zone in ZONES:
				if String(state["care"]["zones"].get(zone["id"], "")) != "clean":
					all_clean = false
			return _say("ok" if all_clean else "info",
				"工具收起。三个分区都干净了。" if all_clean else "工具收起，但还有分区没擦干净。")
		"care-undo":
			var history: Array = state["care"]["history"]
			if history.is_empty():
				return _say("info", "没有可撤销的步骤")
			var last: Dictionary = history.pop_back()
			if last.has("zones"):
				state["care"]["zones"] = last["zones"]
			if last.has("powered"):
				state["care"]["powered"] = true
			if last.has("plugged"):
				state["care"]["plugged"] = true
			return _say("info", "撤销了上一步。")
		"care-reset":
			state["care"] = {
				"powered": true, "plugged": true, "tool": "", "strength": "",
				"zones": {"top": "dirty", "mid": "dirty", "bottom": "dirty"},
				"stowed": false, "history": [],
			}
			return _say("info", "清洁操作台已重置。")

		# ------------------------------------------------------------ 虚拟装机
		"build-select":
			var part := String(action.get("part", ""))
			if not BUILD_INFO.has(part):
				return _say("error", "零件盘里没有这件部件")
			if bool(state["build"]["installed"].get(part, false)):
				return _say("error", "%s已经装进主板了，点槽位可以取下" % String(BUILD_INFO[part]["name"]))
			state["build"]["selected"] = part
			return _say("info", "拿起了%s：%s" % [String(BUILD_INFO[part]["name"]), String(BUILD_INFO[part]["use"])])
		"build-place":
			var slot := _find_slot(BUILD_SLOTS, String(action.get("slot", "")))
			var part := String(state["build"]["selected"])
			if part.is_empty():
				return _say("error", "先从零件盘拿起一件部件")
			if slot.is_empty():
				return _say("error", "这里不是插槽")
			if bool(state["build"]["installed"].get(part, false)):
				return _say("error", "%s已经放进去了" % String(BUILD_INFO[part]["name"]))
			if String(slot["accept"]) != part:
				state["build"]["selected"] = ""
				return _say("error", "%s只能放进它自己的槽，这里是%s。" % [
					String(BUILD_INFO[part]["name"]), String(slot["label"])])
			state["build"]["installed"][part] = true
			state["build"]["undo"].append(part)
			state["build"]["selected"] = ""
			var count := 0
			for id in BUILD_PARTS:
				if bool(state["build"]["installed"].get(id, false)):
					count += 1
			return _say("ok", "%s到位了（%d/%d）。" % [
				String(BUILD_INFO[part]["name"]), count, BUILD_PARTS.size()])
		"build-remove":
			var part := String(action.get("part", ""))
			if not bool(state["build"]["installed"].get(part, false)):
				return _say("error", "这个槽是空的")
			state["build"]["installed"].erase(part)
			var undo: Array = []
			for id in state["build"]["undo"]:
				if String(id) != part:
					undo.append(id)
			state["build"]["undo"] = undo
			return _say("info", "%s取下来了，槽位回空。" % String(BUILD_INFO[part]["name"]))
		"build-undo":
			var undo: Array = state["build"]["undo"]
			if undo.is_empty():
				return _say("info", "没有可撤销的放置")
			var part := String(undo.pop_back())
			state["build"]["installed"].erase(part)
			return _say("info", "撤销了最近一次放置：%s回到零件盘。" % String(BUILD_INFO[part]["name"]))
		"build-reset":
			state["build"] = {"selected": "", "installed": {}, "undo": []}
			return _say("info", "装机练习已重置。")

		# ------------------------------------------------------------ 全局
		"reset":
			var lesson := String(action.get("lesson", ""))
			var fresh := create_state()
			if lesson == "all":
				state.clear()
				state.merge(fresh, true)
				return _say("info", "已全部重置：四个环节都回到初始状态。")
			if has_lesson(lesson):
				state[lesson] = fresh[lesson]
				return _say("info", "「%s」已重置。" % lesson_title(lesson))
			return _say("error", "没有这个环节")
		_:
			return _say("error", "没有这个动作")

static func _find_slot(slots: Array, id: String) -> Dictionary:
	if id.is_empty():
		return {}
	for slot in slots:
		if String(slot["id"]) == id:
			return slot
	return {}

# ---------------------------------------------------------------- 表现层用的派生只读结构

## 对应网页版 visual.js：把状态映射成 3D 世界该显示什么（纯数据）。
static func visual_state(state: Dictionary) -> Dictionary:
	var rank := rank_of(int(state["guild"].get("xp", 0)))
	var done := completion(state)
	var quests: Array = []
	for lesson in LESSONS:
		var lid := String(lesson["id"])
		var quest: Dictionary = QUESTS[lid]
		quests.append({
			"id": lid,
			"code": String(quest["code"]),
			"title": String(quest["title"]),
			"brief": String(quest["brief"]),
			"xp": int(quest["xp"]),
			"done": bool(state["guild"]["awarded"].get(lid, false)),
			"cleared": bool(done.get(lid, false)),
		})
	var links: Array = []
	for link in scene_links(state):
		if typeof(link) != TYPE_DICTIONARY:
			continue
		links.append({
			"cable": String(link.get("cable", "")),
			"from": {"device": String(link["from"]["device"]), "port": String(link["from"]["port"])},
			"to": {"device": String(link["to"]["device"]), "port": String(link["to"]["port"])},
		})
	return {
		"lesson": String(state["lesson"]),
		"done": done,
		"guild": {
			"xp": int(state["guild"].get("xp", 0)),
			"rank": {
				"id": String(rank["id"]),
				"name": String(rank["name"]),
				"index": int(rank["index"]),
				"progress": float(rank["progress"]),
				"toNext": int(rank["toNext"]),
				"next": null if rank["next"] == null else {
					"name": String(rank["next"]["name"]),
					"minXp": int(rank["next"]["minXp"]),
				},
			},
			"awarded": state["guild"]["awarded"].duplicate(true),
		},
		"quests": quests,
		"intro": {
			"picked": String(state["intro"]["picked"]),
			"pickedCard": String(state["intro"]["pickedCard"]),
			"pickedDevice": String(state["intro"]["pickedDevice"]),
			"desk": state["intro"]["desk"].duplicate(true),
			"labels": state["intro"]["labels"].duplicate(true),
			"cards": state["intro"]["cards"].duplicate(true),
		},
		"connect": {
			"scene": String(state["connect"]["scene"]),
			"cable": String(state["connect"]["cable"]),
			"pending": state["connect"]["pending"].duplicate(true),
			"links": links,
		},
		"care": {
			"powered": bool(state["care"]["powered"]),
			"plugged": bool(state["care"]["plugged"]),
			"tool": String(state["care"]["tool"]),
			"strength": String(state["care"]["strength"]),
			"zones": state["care"]["zones"].duplicate(true),
		},
		"build": {
			"selected": String(state["build"]["selected"]),
			"installed": state["build"]["installed"].duplicate(true),
		},
	}

## 对应网页版 computeHandStatus：底部那行「手上拿着什么 / 下一步做什么」。
static func hand_status(state: Dictionary) -> Dictionary:
	var done := completion(state)
	var lesson := String(state["lesson"])
	if lesson == "intro":
		var intro: Dictionary = state["intro"]
		if not String(intro["picked"]).is_empty():
			return {"tone": "holding", "text": "已拿起：%s → 点桌面对应位置放下" % String(DEVICES[String(intro["picked"])]["name"])}
		if not String(intro["pickedDevice"]).is_empty():
			return {"tone": "holding", "text": "已选设备：%s → 点下方名称标签" % String(DEVICES[String(intro["pickedDevice"])]["name"])}
		if not String(intro["pickedCard"]).is_empty():
			return {"tone": "holding", "text": "已拿起：%s卡 → 点对应分类箱" % String(CARD_INFO[String(intro["pickedCard"])]["name"])}
		if bool(done["intro"]):
			return {"tone": "done", "text": "本环节已完成 · 可切换下一环节"}
		var desk_done := true
		for slot in DESK_SLOTS:
			if String(intro["desk"].get(slot["id"], "")) != String(slot["accept"]):
				desk_done = false
		var labels_done := true
		for device in DESK_DEVICES:
			if String(intro["labels"].get(device, "")) != String(device):
				labels_done = false
		if not desk_done:
			return {"tone": "idle", "text": "空手 · 点零件盘拿起设备摆上桌面"}
		if not labels_done:
			return {"tone": "idle", "text": "空手 · 点桌上设备再贴名称标签"}
		return {"tone": "idle", "text": "空手 · 点机箱部件卡投进分类箱"}

	if lesson == "connect":
		var connect: Dictionary = state["connect"]
		var scene: Dictionary = SCENES[String(connect["scene"])]
		var pending: Dictionary = connect["pending"]
		if not pending.is_empty() and not String(connect["cable"]).is_empty():
			var device: Dictionary = scene["devices"][String(pending["device"])]
			return {"tone": "holding", "text": "已接一端：%s %s → 点另一台设备端口" % [
				String(device["name"]), String(device["ports"][String(pending["port"])])]}
		if not String(connect["cable"]).is_empty():
			return {"tone": "holding", "text": "已拿：%s → 点两端端口" % String(CABLES[String(connect["cable"])]["name"])}
		if bool(done["connect"]):
			return {"tone": "done", "text": "双场景信号已接通 · 点端口可拔线或切换环节"}
		return {"tone": "idle", "text": "%s · 先从线盒拿一根线" % String(scene["label"])}

	if lesson == "care":
		var care: Dictionary = state["care"]
		if not String(care["tool"]).is_empty():
			var tool: Dictionary = TOOLS[String(care["tool"])]
			var strength_label := "轻擦" if String(care["strength"]) == "light" else ("重压" if String(care["strength"]) == "heavy" else "未选力度")
			var next_step := " → 先选力度档位" if String(care["strength"]).is_empty() else " → 点屏幕分区擦拭"
			var risky := (not bool(tool["safe"])) or String(care["strength"]) == "heavy"
			return {"tone": "warn" if risky else "holding", "text": "工具：%s · %s%s" % [
				String(tool["name"]), strength_label, next_step]}
		if bool(done["care"]):
			return {"tone": "done", "text": "屏幕清洁完成 · 可切换下一环节"}
		if bool(care["powered"]):
			return {"tone": "idle", "text": "待准备 · 先点电源键关机"}
		if bool(care["plugged"]):
			return {"tone": "idle", "text": "已关机 · 下一步点插头拔电"}
		return {"tone": "idle", "text": "已断电 · 从工具架拿起超细纤维布"}

	if not String(state["build"]["selected"]).is_empty():
		return {"tone": "holding", "text": "已选：%s → 点对应插槽放入" % String(BUILD_INFO[String(state["build"]["selected"])]["name"])}
	if bool(done["build"]):
		return {"tone": "done", "text": "三件部件全部到位 · 点已装部件可取下"}
	return {"tone": "idle", "text": "空手 · 从零件盘点选 CPU / 内存 / 显卡"}

# ---------------------------------------------------------------- 存档还原

## 把 Store 读回来的 JSON 收敛成一份合法 state（字段缺失 / 类型错 / 版本旧都能吃下）。
static func restore(data: Variant) -> Dictionary:
	var s := create_state()
	if typeof(data) != TYPE_DICTIONARY:
		return s
	var src: Dictionary = data

	var lesson := String(src.get("lesson", "intro"))
	if has_lesson(lesson):
		s["lesson"] = lesson

	var intro: Variant = src.get("intro", null)
	if typeof(intro) == TYPE_DICTIONARY:
		var picked := String(intro.get("picked", ""))
		if DEVICES.has(picked):
			s["intro"]["picked"] = picked
		var picked_card := String(intro.get("pickedCard", ""))
		if CARD_INFO.has(picked_card):
			s["intro"]["pickedCard"] = picked_card
		var picked_device := String(intro.get("pickedDevice", ""))
		if DEVICES.has(picked_device):
			s["intro"]["pickedDevice"] = picked_device
		var desk: Variant = intro.get("desk", null)
		if typeof(desk) == TYPE_DICTIONARY:
			for slot in DESK_SLOTS:
				if desk.has(slot["id"]) and DEVICES.has(String(desk[slot["id"]])):
					s["intro"]["desk"][String(slot["id"])] = String(desk[slot["id"]])
		var labels: Variant = intro.get("labels", null)
		if typeof(labels) == TYPE_DICTIONARY:
			for device in DESK_DEVICES:
				if labels.has(device) and String(labels[device]) == String(device):
					s["intro"]["labels"][String(device)] = String(device)
		var cards: Variant = intro.get("cards", null)
		if typeof(cards) == TYPE_DICTIONARY:
			for card in CARDS:
				if cards.has(card) and _is_bin_id(String(cards[card])):
					s["intro"]["cards"][String(card)] = String(cards[card])
		var counts: Dictionary = s["intro"]["counts"]
		for bin in BINS:
			var bid := String(bin["id"])
			var n := 0
			for card in s["intro"]["cards"].keys():
				if String(s["intro"]["cards"][card]) == bid:
					n += 1
			counts[bid] = n

	var connect: Variant = src.get("connect", null)
	if typeof(connect) == TYPE_DICTIONARY:
		var scene_id := String(connect.get("scene", "pc"))
		if SCENES.has(scene_id):
			s["connect"]["scene"] = scene_id
		var cable := String(connect.get("cable", ""))
		if CABLES.has(cable):
			s["connect"]["cable"] = cable
		var pending: Variant = connect.get("pending", null)
		if typeof(pending) == TYPE_DICTIONARY and not pending.is_empty():
			var scene_devices: Dictionary = SCENES[String(s["connect"]["scene"])]["devices"]
			var pdev := String(pending.get("device", ""))
			var pport := String(pending.get("port", ""))
			if scene_devices.has(pdev) and (scene_devices[pdev]["ports"] as Dictionary).has(pport):
				s["connect"]["pending"] = {"device": pdev, "port": pport}
		var by_scene: Variant = connect.get("linksByScene", null)
		if typeof(by_scene) == TYPE_DICTIONARY:
			for scene_key in SCENES.keys():
				var links: Array = []
				var raw: Variant = by_scene.get(scene_key, [])
				if typeof(raw) == TYPE_ARRAY:
					for item in raw:
						var link := _sanitize_link(item, String(scene_key))
						if not link.is_empty():
							links.append(link)
				s["connect"]["linksByScene"][String(scene_key)] = links

	var care: Variant = src.get("care", null)
	if typeof(care) == TYPE_DICTIONARY:
		s["care"]["powered"] = bool(care.get("powered", true))
		s["care"]["plugged"] = bool(care.get("plugged", true))
		var tool := String(care.get("tool", ""))
		if TOOLS.has(tool):
			s["care"]["tool"] = tool
		var strength := String(care.get("strength", ""))
		if strength == "light" or strength == "heavy":
			s["care"]["strength"] = strength
		var zones: Variant = care.get("zones", null)
		if typeof(zones) == TYPE_DICTIONARY:
			for zone in ZONES:
				var value := String(zones.get(zone["id"], "dirty"))
				if value in ["dirty", "clean", "mark", "water", "hazard"]:
					s["care"]["zones"][String(zone["id"])] = value
		s["care"]["stowed"] = bool(care.get("stowed", false))

	var build: Variant = src.get("build", null)
	if typeof(build) == TYPE_DICTIONARY:
		var selected := String(build.get("selected", ""))
		if BUILD_INFO.has(selected):
			s["build"]["selected"] = selected
		var installed: Variant = build.get("installed", null)
		if typeof(installed) == TYPE_DICTIONARY:
			for part in BUILD_PARTS:
				if bool(installed.get(part, false)):
					s["build"]["installed"][String(part)] = true
		var undo: Array = []
		var raw_undo: Variant = build.get("undo", [])
		if typeof(raw_undo) == TYPE_ARRAY:
			for part in raw_undo:
				if BUILD_INFO.has(String(part)) and bool(s["build"]["installed"].get(String(part), false)):
					undo.append(String(part))
		s["build"]["undo"] = undo

	var guild: Variant = src.get("guild", null)
	if typeof(guild) == TYPE_DICTIONARY:
		s["guild"]["xp"] = maxi(0, int(guild.get("xp", 0)))
		var awarded: Variant = guild.get("awarded", null)
		if typeof(awarded) == TYPE_DICTIONARY:
			for lesson_id in awarded.keys():
				if has_lesson(String(lesson_id)) and bool(awarded[lesson_id]):
					s["guild"]["awarded"][String(lesson_id)] = true
	return s

static func _is_bin_id(id: String) -> bool:
	for bin in BINS:
		if String(bin["id"]) == id:
			return true
	return false

static func _sanitize_link(item: Variant, scene_key: String) -> Dictionary:
	if typeof(item) != TYPE_DICTIONARY:
		return {}
	var cable := String(item.get("cable", ""))
	if not CABLES.has(cable):
		return {}
	var devices: Dictionary = SCENES[scene_key]["devices"]
	var out := {"cable": cable, "from": {}, "to": {}}
	for key in ["from", "to"]:
		var end: Variant = item.get(key, null)
		if typeof(end) != TYPE_DICTIONARY:
			return {}
		var device := String(end.get("device", ""))
		var port := String(end.get("port", ""))
		if not devices.has(device):
			return {}
		if not (devices[device]["ports"] as Dictionary).has(port):
			return {}
		out[key] = {"device": device, "port": port}
	return out
