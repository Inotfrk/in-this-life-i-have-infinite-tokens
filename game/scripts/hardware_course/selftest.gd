extends SceneTree
## 硬件课 · 无头自检（纯逻辑，不建 3D）。
##   godot --headless --path . -s res://scripts/hardware_course/selftest.gd
## 覆盖：初始进度、逐个 action 推进、答错不计、四环节全通后升段、全部重置清零、
##       存档往返、段位边界、文案数据完整性。

const HcCourse := preload("res://scripts/hardware_course/hc_course.gd")

var _results: Array = []
var _state: Dictionary = {}

func _initialize() -> void:
	var t0 := Time.get_ticks_msec()
	_state = HcCourse.create_state()

	# ------------------------------------------------------------ 初始结构
	_check("初始状态：lesson=intro、XP=0、无奖励", _state["lesson"] == "intro"
		and int(_state["guild"]["xp"]) == 0 and (_state["guild"]["awarded"] as Dictionary).is_empty())
	var done0 := HcCourse.completion(_state)
	_check("初始进度：四环节都未完成", not bool(done0["intro"]) and not bool(done0["connect"])
		and not bool(done0["care"]) and not bool(done0["build"]) and not bool(done0["all"]))
	var p0 := HcCourse.progress_of(_state)
	_check("初始计数：0/12 · 0/2 · 0/5 · 0/3",
		int(p0["counts"]["intro"][0]) == 0 and int(p0["counts"]["intro"][1]) == 12
		and int(p0["counts"]["connect"][0]) == 0 and int(p0["counts"]["connect"][1]) == 2
		and int(p0["counts"]["care"][0]) == 0 and int(p0["counts"]["care"][1]) == 5
		and int(p0["counts"]["build"][0]) == 0 and int(p0["counts"]["build"][1]) == 3)
	_check("初始反馈文案", String(_state["feedback"]["text"]) == "先拿起一件部件，再点它该去的位置。")

	# ------------------------------------------------------------ 环节 Ⅰ 识器之眼
	_send({"type": "intro-pick", "id": "host"})
	var wrong_place := _send({"type": "intro-place", "slot": "monitor"})
	_check("Ⅰ 放错位置给原因且不落位", String(wrong_place["kind"]) == "error"
		and (_state["intro"]["desk"] as Dictionary).is_empty())
	_check("Ⅰ 答错不推进进度", int(HcCourse.progress_of(_state)["counts"]["intro"][0]) == 0)

	var place_pairs := [["monitor", "monitor"], ["host", "host"], ["keyboard", "keyboard"], ["mouse", "mouse"]]
	for pair in place_pairs:
		_send({"type": "intro-pick", "id": String(pair[0])})
		var fb := _send({"type": "intro-place", "slot": String(pair[1])})
		_check("Ⅰ 摆放「%s」推进进度" % String(pair[0]), String(fb["kind"]) == "ok")
	_check("Ⅰ 四件设备落位", int(HcCourse.progress_of(_state)["counts"]["intro"][0]) == 4)
	_check("Ⅰ 笔记本不能摆桌面", String(_send({"type": "intro-pick", "id": "laptop"})["kind"]) == "info"
		and String(_send({"type": "intro-place", "slot": "host"})["kind"]) == "error")

	_send({"type": "intro-pick-label", "device": "host"})
	var wrong_label := _send({"type": "intro-label", "label": "monitor"})
	_check("Ⅰ 贴错标签给原因、不点亮", String(wrong_label["kind"]) == "error"
		and not (_state["intro"]["labels"] as Dictionary).has("host"))
	for device in HcCourse.DESK_DEVICES:
		_send({"type": "intro-pick-label", "device": String(device)})
		_send({"type": "intro-label", "label": String(device)})
	_check("Ⅰ 标签全部正确（4/4 → 8/12）", int(HcCourse.progress_of(_state)["counts"]["intro"][0]) == 8)

	var card_pairs := [["cpu", "compute"], ["ram", "memory"], ["gpu", "graphics"], ["storage", "longterm"]]
	_send({"type": "intro-pick-card", "id": "cpu"})
	var wrong_bin := _send({"type": "intro-drop-card", "bin": "memory"})
	_check("Ⅰ 投错箱给原因、不计入", String(wrong_bin["kind"]) == "error"
		and (_state["intro"]["cards"] as Dictionary).is_empty())
	for pair in card_pairs:
		_send({"type": "intro-pick-card", "id": String(pair[0])})
		_send({"type": "intro-drop-card", "bin": String(pair[1])})
	_check("Ⅰ 四张卡片都投对箱（12/12）", int(HcCourse.progress_of(_state)["counts"]["intro"][0]) == 12
		and bool(HcCourse.completion(_state)["intro"]))
	_check("Ⅰ 分类箱计数正确", int(_state["intro"]["counts"]["compute"]) == 1
		and int(_state["intro"]["counts"]["longterm"]) == 1)

	# ------------------------------------------------------------ 奖励结算（只发一次）
	_check("G1 环节完成结算 XP（+100）", int(_state["guild"]["xp"]) == 100
		and bool(_state["guild"]["awarded"]["intro"]))
	_check("G1 完成反馈带 XP 与环节名", String(_state["feedback"]["text"]).contains("+100 XP")
		and String(_state["feedback"]["text"]).contains("识器之眼"))
	_send({"type": "intro-label", "label": "host"})
	_check("G1 重复动作不重复加 XP", int(_state["guild"]["xp"]) == 100)

	# ------------------------------------------------------------ 环节 Ⅱ 接线之手
	_send({"type": "lesson", "id": "connect"})
	_check("Ⅱ 切环节生效", _state["lesson"] == "connect")
	_send({"type": "connect-cable", "cable": "dp"})
	var wrong_port := _send({"type": "connect-port", "device": "console", "port": "hdmi"})
	_check("Ⅱ DP 接 HDMI 口被拒且状态不变", String(wrong_port["kind"]) == "error"
		and HcCourse.port_state(_state, "pc", "console", "hdmi") == "")
	_send({"type": "connect-cable", "cable": "hdmi"})
	_send({"type": "connect-port", "device": "pc", "port": "hdmi"})
	_send({"type": "connect-port", "device": "monitor", "port": "hdmi"})
	_check("Ⅱ 电脑 → 显示器 HDMI 接通（1/2）",
		HcCourse.port_state(_state, "pc", "pc", "hdmi") == "hdmi"
		and HcCourse.port_state(_state, "pc", "monitor", "hdmi") == "hdmi"
		and int(HcCourse.progress_of(_state)["counts"]["connect"][0]) == 1)
	_send({"type": "connect-scene", "scene": "console"})
	_check("Ⅱ 切场景后原场景状态保留", HcCourse.port_state(_state, "pc", "pc", "hdmi") == "hdmi")
	_send({"type": "connect-cable", "cable": "hdmi"})
	_send({"type": "connect-port", "device": "console", "port": "hdmi"})
	_send({"type": "connect-port", "device": "monitor", "port": "hdmi"})
	_check("Ⅱ 两个场景都接通", bool(HcCourse.completion(_state)["connect"]))
	_check("G1 环节 Ⅱ 结算 XP（200）", int(_state["guild"]["xp"]) == 200)
	var unplug := _send({"type": "connect-port", "device": "monitor", "port": "hdmi"})
	_check("Ⅱ 点已接端口可拔出", String(unplug["kind"]) == "info"
		and HcCourse.port_state(_state, "console", "monitor", "hdmi") == "")
	_send({"type": "connect-cable", "cable": "hdmi"})
	_send({"type": "connect-port", "device": "console", "port": "hdmi"})
	_send({"type": "connect-port", "device": "monitor", "port": "hdmi"})
	_check("Ⅱ 拔出后能重新接通（不重复加 XP）", bool(HcCourse.completion(_state)["connect"])
		and int(_state["guild"]["xp"]) == 200)
	_send({"type": "connect-reset"})
	_check("Ⅱ 清空当前场景连线", (HcCourse.scene_links(_state, "console") as Array).is_empty())
	_send({"type": "connect-cable", "cable": "hdmi"})
	_send({"type": "connect-port", "device": "console", "port": "hdmi"})
	_send({"type": "connect-port", "device": "monitor", "port": "hdmi"})

	# ------------------------------------------------------------ 环节 Ⅲ 护屏之心
	_send({"type": "lesson", "id": "care"})
	var early := _send({"type": "care-tool", "tool": "microfiber"})
	_check("Ⅲ 没关机就取工具被拦", String(early["kind"]) == "error" and String(_state["care"]["tool"]) == "")
	_send({"type": "care-power"})
	var unplug_too_early := _send({"type": "care-unplug"})
	_check("Ⅲ 已关机可以拔电", String(unplug_too_early["kind"]) == "ok"
		and not bool(_state["care"]["plugged"]))
	_send({"type": "care-tool", "tool": "microfiber"})
	_send({"type": "care-strength", "strength": "heavy"})
	var heavy := _send({"type": "care-wipe", "zone": "top"})
	_check("Ⅲ 重压留划痕", String(heavy["kind"]) == "error"
		and String(_state["care"]["zones"]["top"]) == "mark")
	_send({"type": "care-undo"})
	_check("Ⅲ 撤销把痕迹退回去", String(_state["care"]["zones"]["top"]) == "dirty")
	_send({"type": "care-tool", "tool": "spray"})
	var spray := _send({"type": "care-wipe", "zone": "mid"})
	_check("Ⅲ 直接喷液留水痕", String(spray["kind"]) == "error"
		and String(_state["care"]["zones"]["mid"]) == "water")
	_send({"type": "care-undo"})
	_send({"type": "care-tool", "tool": "paper"})
	var paper := _send({"type": "care-wipe", "zone": "bottom"})
	_check("Ⅲ 纸巾留下划痕", String(paper["kind"]) == "error"
		and String(_state["care"]["zones"]["bottom"]) == "mark")
	_send({"type": "care-undo"})
	_send({"type": "care-tool", "tool": "corrosive"})
	var corrosive := _send({"type": "care-wipe", "zone": "top"})
	_check("Ⅲ 腐蚀性清洁剂损伤涂层", String(corrosive["kind"]) == "error"
		and String(_state["care"]["zones"]["top"]) == "hazard")
	_send({"type": "care-undo"})
	_send({"type": "care-tool", "tool": "microfiber"})
	_send({"type": "care-strength", "strength": "light"})
	for zone in HcCourse.ZONES:
		_send({"type": "care-wipe", "zone": String(zone["id"])})
	_check("Ⅲ 三区擦干净（5/5）", int(HcCourse.progress_of(_state)["counts"]["care"][0]) == 5)
	_send({"type": "care-stow"})
	_check("Ⅲ 正确顺序 + 轻擦三区完成", bool(HcCourse.completion(_state)["care"]))
	_check("G1 环节 Ⅲ 结算 XP（300）", int(_state["guild"]["xp"]) == 300)

	# ------------------------------------------------------------ 环节 Ⅳ 装机之魂
	_send({"type": "lesson", "id": "build"})
	_send({"type": "build-select", "part": "ram"})
	var wrong_slot := _send({"type": "build-place", "slot": "cpu"})
	_check("Ⅳ 错槽给原因且状态不变", String(wrong_slot["kind"]) == "error"
		and (_state["build"]["installed"] as Dictionary).is_empty())
	for part in HcCourse.BUILD_PARTS:
		_send({"type": "build-select", "part": String(part)})
		var fb := _send({"type": "build-place", "slot": String(part)})
		_check("Ⅳ 装入「%s」推进进度" % String(part), String(fb["kind"]) == "ok")
	_check("Ⅳ 三件到位（3/3）", bool(HcCourse.completion(_state)["build"])
		and int(HcCourse.progress_of(_state)["counts"]["build"][0]) == 3)
	var duplicate := _send({"type": "build-select", "part": "cpu"})
	_check("Ⅳ 已装部件不能重复拿", String(duplicate["kind"]) == "error"
		and String(_state["build"]["selected"]) == "")
	_send({"type": "build-undo"})
	_check("Ⅳ 撤销只退最近一次", not bool(_state["build"]["installed"].get("gpu", false))
		and bool(_state["build"]["installed"].get("cpu", false)))

	# ------------------------------------------------------------ 全通 / 通关 / 旁路
	_check("全通前未通关", not bool(HcCourse.completion(_state)["all"]))
	_check("I15 没有「跳过」动作", String(_send({"type": "skip"})["kind"]) == "error")
	_check("I15 没有「答题」动作", String(_send({"type": "answer", "correct": true})["kind"]) == "error")
	_send({"type": "build-select", "part": "gpu"})
	var xp_before := int(_state["guild"]["xp"])
	_send({"type": "build-place", "slot": "gpu"})
	_check("全通后 all=true", bool(HcCourse.completion(_state)["all"]))
	_check("G2 拆装重装不重复结算 XP", int(_state["guild"]["xp"]) == xp_before
		and int(_state["guild"]["xp"]) == 400)
	_check("G2 四个环节都已结算", (_state["guild"]["awarded"] as Dictionary).size() == 4)
	_check("G2 满 XP 是「硬件大师」", String(HcCourse.rank_of(400)["name"]) == "硬件大师"
		and String(HcCourse.rank_of(0)["name"]) == "见习学员")

	# ------------------------------------------------------------ 段位边界
	_check("rank 99 仍在见习学员且 toNext=1", String(HcCourse.rank_of(99)["id"]) == "novice"
		and int(HcCourse.rank_of(99)["toNext"]) == 1)
	_check("rank 100 升装机技师、进度 0", String(HcCourse.rank_of(100)["id"]) == "tinker"
		and is_equal_approx(float(HcCourse.rank_of(100)["progress"]), 0.0))
	_check("rank 150 进度 0.5", is_equal_approx(float(HcCourse.rank_of(150)["progress"]), 0.5))
	_check("满级（400）进度固定 1、无下一级", is_equal_approx(float(HcCourse.rank_of(400)["progress"]), 1.0)
		and HcCourse.rank_of(400)["next"] == null)
	_check("负 XP 归零", int(HcCourse.rank_of(-50)["xp"]) == 0)

	# ------------------------------------------------------------ 奖励结构与升段
	var r := HcCourse.apply(HcCourse.create_state(), {"type": "lesson", "id": "build"})
	_check("lastReward 默认 null", r["reward"] == null)
	var s2 := HcCourse.create_state()
	s2["guild"]["xp"] = 100
	var r2 := HcCourse.apply(s2, {"type": "build-select", "part": "cpu"})
	_check("未完成时不发奖励", r2["reward"] == null and int(r2["state"]["guild"]["xp"]) == 100)

	# ------------------------------------------------------------ 重置
	var before_reset_xp := int(_state["guild"]["xp"])
	_send({"type": "reset", "lesson": "intro"})
	_check("重置本环节：完成标记清空、XP 保留",
		not bool(HcCourse.completion(_state)["intro"]) and int(_state["guild"]["xp"]) == before_reset_xp
		and bool(_state["guild"]["awarded"]["intro"]))
	_check("重置本环节不清其它环节", bool(HcCourse.completion(_state)["build"]))
	var bad_reset := _send({"type": "reset", "lesson": "nope"})
	_check("重置未知环节报错", String(bad_reset["kind"]) == "error")

	_send({"type": "reset", "lesson": "all"})
	var after_all := HcCourse.completion(_state)
	_check("I9 全部重置后清空完成标记", not bool(after_all["all"])
		and bool(_state["care"]["powered"]) and _state["lesson"] == "intro")
	_check("G4 全部重置会清空练习进度与 XP", int(_state["guild"]["xp"]) == 0
		and (_state["guild"]["awarded"] as Dictionary).is_empty())

	# ------------------------------------------------------------ 存档往返
	var s3 := HcCourse.create_state()
	for action in [
		{"type": "intro-pick", "id": "monitor"}, {"type": "intro-place", "slot": "monitor"},
		{"type": "intro-pick-label", "device": "monitor"}, {"type": "intro-label", "label": "monitor"},
		{"type": "care-power"}, {"type": "care-unplug"},
		{"type": "build-select", "part": "cpu"}, {"type": "build-place", "slot": "cpu"},
		{"type": "connect-cable", "cable": "hdmi"},
		{"type": "connect-port", "device": "pc", "port": "hdmi"},
		{"type": "connect-port", "device": "monitor", "port": "hdmi"},
	]:
		s3 = HcCourse.apply(s3, action)["state"]
	s3 = HcCourse.apply(s3, {"type": "build-select", "part": "gpu"})["state"]
	var json_text := JSON.stringify(s3)
	var back: Dictionary = HcCourse.restore(JSON.parse_string(json_text))
	_check("存档往返：桌面/标签/连线/装机/清洁都还原",
		String(back["intro"]["desk"]["monitor"]) == "monitor"
		and String(back["intro"]["pickedDevice"]) == ""
		and String(back["intro"]["pickedCard"]) == ""
		and HcCourse.port_state(back, "pc", "monitor", "hdmi") == "hdmi"
		and bool(back["build"]["installed"]["cpu"])
		and String(back["build"]["selected"]) == "gpu"
		and not bool(back["care"]["powered"]) and not bool(back["care"]["plugged"]))
	_check("存档往返：完成判定一致",
		HcCourse.completion(back)["connect"] == HcCourse.completion(s3)["connect"])
	_check("存档往返：非法数据回落到初始状态",
		HcCourse.restore("nonsense")["lesson"] == "intro"
		and (HcCourse.restore(null)["intro"]["desk"] as Dictionary).is_empty())
	var dirty := {
		"lesson": "hacker", "guild": {"xp": -5, "awarded": {"intro": true, "nope": true}},
		"intro": {"desk": {"monitor": "toaster"}, "cards": {"cpu": "nowhere"}},
		"connect": {"linksByScene": {"pc": [{"cable": "usb", "from": {}, "to": {}}], "console": []}},
		"care": {"zones": {"top": "clean", "mid": "glitter"}},
	}
	var cleaned := HcCourse.restore(dirty)
	_check("存档容错：未知枚举被丢弃",
		(int(cleaned["guild"]["xp"]) == 0)
		and (cleaned["intro"]["desk"] as Dictionary).is_empty()
		and (cleaned["intro"]["cards"] as Dictionary).is_empty()
		and (HcCourse.scene_links(cleaned, "pc") as Array).is_empty()
		and String(cleaned["care"]["zones"]["mid"]) == "dirty"
		and String(cleaned["care"]["zones"]["top"]) == "clean")

	# ------------------------------------------------------------ 文案 / 展示数据
	_check("四个环节的代号与标题", String(HcCourse.QUESTS["intro"]["code"]) == "环节 Ⅰ"
		and String(HcCourse.QUESTS["intro"]["title"]) == "识器之眼"
		and String(HcCourse.QUESTS["connect"]["title"]) == "接线之手"
		and String(HcCourse.QUESTS["care"]["title"]) == "护屏之心"
		and String(HcCourse.QUESTS["build"]["title"]) == "装机之魂")
	_check("环节说明都有两段正文 + 三条提示",
		(HcCourse.LESSON_TEXT["care"]["body"] as Array).size() == 2
		and (HcCourse.LESSON_TEXT["build"]["hints"] as Array).size() == 3)
	_check("完成横幅与安全提示在位", String(HcCourse.DONE_BANNER["build"]).contains("模拟装机练习完成")
		and String(HcCourse.SAFETY_STRIP).contains("模拟界面"))
	_check("手持状态：四环节都有非空提示",
		not String(HcCourse.hand_status(HcCourse.create_state())["text"]).is_empty()
		and not String(HcCourse.hand_status(_state)["text"]).is_empty())
	var vs := HcCourse.visual_state(_state)
	_check("visual_state 结构完整", vs.has("lesson") and vs.has("done") and vs.has("guild")
		and (vs["quests"] as Array).size() == 4 and int(vs["guild"]["xp"]) == 0)

	# ------------------------------------------------------------ 汇总
	var failed: Array = []
	for item in _results:
		if not bool(item["ok"]):
			failed.append(item["name"])
	var passed := _results.size() - failed.size()
	print("")
	if failed.is_empty():
		print("HARDWARE_COURSE_PASS (%d/%d) in %d ms" % [passed, _results.size(), Time.get_ticks_msec() - t0])
		quit(0)
	else:
		print("HARDWARE_COURSE_FAIL (%d/%d)" % [passed, _results.size()])
		for name in failed:
			print("  FAIL · " + String(name))
		quit(1)

func _send(action: Dictionary) -> Dictionary:
	var result := HcCourse.apply(_state, action)
	_state = result["state"]
	return result["feedback"]

func _check(name: String, ok: bool, detail: String = "") -> void:
	_results.append({"name": name, "ok": ok})
	print("[selftest] %s %s%s" % ["ok  " if ok else "FAIL", name, (" :: " + detail) if detail != "" else ""])
