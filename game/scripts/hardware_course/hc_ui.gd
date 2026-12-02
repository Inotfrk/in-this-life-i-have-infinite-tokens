class_name HcUI
extends RefCounted
## 硬件课的 UI 层（对应 app.js 的 HUD：顶部 / 左侧四张环节卡 / 左下环节说明 / 底部进度 /
## 右下操作面板 / toast / 奖励弹窗）。
##
## 只渲染 state，不判定；所有按钮都通过 dispatch.call(action) 交给主控走 course.apply()。
## 目标视口 4:3（1024×768）：左侧卡片 196 宽、右侧面板 326 宽，中间留给 3D 舞台。

const HcCourse := preload("res://scripts/hardware_course/hc_course.gd")

const LEFT_W := 196.0
const DRAWER_W := 326.0
const TOP_H := 68.0
const BOTTOM_H := 52.0
const CARD_MIN_H := 74.0

var dispatch: Callable
var get_state: Callable

var layer: Control
var topbar: PanelContainer
var left_col: VBoxContainer
var brief_card: PanelContainer
var bottom_bar: PanelContainer
var hud_panel: PanelContainer
var drawer: PanelContainer
var drawer_scroll: ScrollContainer
var drawer_body: VBoxContainer
var drawer_header_title: Label
var drawer_header_progress: Label

var rank_name: Label
var rank_xp: Label
var rank_title: Label
var xp_bar: ProgressBar
var lesson_chips: Dictionary = {}
var nav_cards: Dictionary = {}
var brief_labels: Dictionary = {}
var feedback_label: Label
var hand_label: Label
var hover_label: Label
var progress_label: Label
var progress_bar: ProgressBar
var reset_btn: Button
var drawer_toggle: Button

var reward_overlay: Control
var reward_title: Label
var reward_detail: RichTextLabel
var reward_rank: Label
var toast: PanelContainer

var _drawer_open := false
var drawer_callback: Callable
var camera_callback: Callable
var _last_lesson := ""
var _scroll_token := 0

# ---------------------------------------------------------------- 搭建

func build(root: Control) -> void:
	layer = Control.new()
	layer.name = "HcUI"
	layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(layer)

	_build_topbar()
	_build_left_column()
	_build_hud()
	_build_bottom_bar()
	_build_drawer()
	_build_reward()

func _build_topbar() -> void:
	topbar = UIKit.panel(layer, Color(0.06, 0.075, 0.09, 0.94), 14, UIKit.DARK_LINE, 10)
	topbar.anchor_left = 0.0
	topbar.anchor_right = 1.0
	topbar.anchor_top = 0.0
	topbar.anchor_bottom = 0.0
	topbar.offset_left = 10.0
	topbar.offset_right = -10.0
	topbar.offset_top = 8.0
	topbar.offset_bottom = TOP_H

	var row := UIKit.hbox(topbar, 10)

	var logo := UIKit.panel(row, UIKit.GOLD, 10, Color(0, 0, 0, 0), 4)
	logo.custom_minimum_size = Vector2(40, 40)
	var logo_text := UIKit.label(logo, "◈", 20, Color("#1b1408"))
	logo_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	logo_text.vertical_alignment = VERTICAL_ALIGNMENT_CENTER

	var titles := UIKit.vbox(row, 1)
	titles.custom_minimum_size = Vector2(152, 0)
	var title := UIKit.label(titles, "HARDWARE COURSE", 13, UIKit.PAPER)
	title.clip_text = true
	var sub := UIKit.label(titles, "硬件认知与装机练习 · 仅模拟", 9, UIKit.TEXT_DIM)
	sub.clip_text = true

	var rank_box := UIKit.vbox(row, 1)
	rank_box.custom_minimum_size = Vector2(134, 0)
	var rank_row := UIKit.hbox(rank_box, 6)
	rank_name = UIKit.label(rank_row, "见习学员", 13, UIKit.GOLD)
	rank_xp = UIKit.label(rank_row, "0 / 100 XP", 10, UIKit.TEXT_DIM)
	xp_bar = UIKit.progress(rank_box, UIKit.GOLD, 6)
	rank_title = UIKit.label(rank_box, "刚在门口报到的学员", 9, UIKit.TEXT_DIM)
	rank_title.clip_text = true

	_push(row)

	for lesson in HcCourse.LESSONS:
		var lid := String(lesson["id"])
		var chip := UIKit.button(row, "○ " + String(lesson["title"]), "ghost", 11)
		chip.custom_minimum_size = Vector2(0, 28)
		chip.tooltip_text = String(HcCourse.QUESTS[lid]["code"]) + " " + String(lesson["title"])
		chip.pressed.connect(func() -> void: _send({"type": "lesson", "id": lid}))
		lesson_chips[lid] = chip

	var reset_all := UIKit.button(row, "全部重置", "danger", 12)
	reset_all.custom_minimum_size = Vector2(0, 28)
	reset_all.pressed.connect(func() -> void: _send({"type": "reset", "lesson": "all"}))
	reset_all.tooltip_text = "四个环节与段位一起回到初始状态"

	var home := UIKit.button(row, "← 返回首页", "ghost", 12)
	home.custom_minimum_size = Vector2(0, 28)
	home.pressed.connect(func() -> void: Router.home())

func _build_left_column() -> void:
	left_col = UIKit.vbox(layer, 8)
	left_col.anchor_left = 0.0
	left_col.anchor_right = 0.0
	left_col.anchor_top = 0.0
	left_col.anchor_bottom = 1.0
	left_col.offset_left = 10.0
	left_col.offset_right = LEFT_W
	left_col.offset_top = TOP_H + 10.0
	left_col.offset_bottom = -70.0

	for lesson in HcCourse.LESSONS:
		var lid := String(lesson["id"])
		var card := _rich_card(left_col, CARD_MIN_H, UIKit.DARK_CARD, UIKit.DARK_LINE, 8)
		var v: VBoxContainer = card["content"]
		var head := UIKit.hbox(v, 4)
		var code := UIKit.label(head, String(HcCourse.QUESTS[lid]["code"]), 10, UIKit.GOLD)
		var spacer := UIKit.spacer(head, 0, true)
		spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var status := UIKit.label(head, "进行中", 10, UIKit.TEXT_DIM)
		var name_label := UIKit.label(v, String(HcCourse.QUESTS[lid]["title"]), 17, UIKit.TEXT)
		var count := UIKit.label(v, "0/0", 10, UIKit.TEXT_SOFT)
		(card["button"] as Button).pressed.connect(func() -> void: _send({"type": "lesson", "id": lid}))
		_mute(card["content"])
		nav_cards[lid] = {
			"button": card["button"], "panel": card["panel"], "status": status,
			"name": name_label, "count": count, "code": code,
		}

	UIKit.spacer(left_col, 0, true)

	brief_card = UIKit.panel(left_col, Color(0.06, 0.075, 0.09, 0.9), 12, UIKit.DARK_LINE, 10)
	var brief := UIKit.vbox(brief_card, 3)
	brief_labels["code"] = UIKit.label(brief, "环节 Ⅰ", 10, UIKit.GOLD)
	brief_labels["title"] = UIKit.label(brief, "识器之眼", 15, UIKit.TEXT)
	brief_labels["brief"] = UIKit.label(brief, "", 10, UIKit.TEXT_SOFT, true)
	brief_labels["progress"] = UIKit.label(brief, "进行中 · 0/12", 10, UIKit.GOLD)

func _build_hud() -> void:
	hud_panel = UIKit.panel(layer, Color(0.06, 0.075, 0.09, 0.9), 12, UIKit.DARK_LINE, 8)
	hud_panel.anchor_left = 0.0
	hud_panel.anchor_right = 1.0
	hud_panel.anchor_top = 1.0
	hud_panel.anchor_bottom = 1.0
	hud_panel.offset_left = LEFT_W + 16.0
	hud_panel.offset_right = -(DRAWER_W + 16.0)
	hud_panel.offset_top = -142.0
	hud_panel.offset_bottom = -62.0

	var v := UIKit.vbox(hud_panel, 2)
	hand_label = UIKit.label(v, "空手 · 点零件盘拿起设备摆上桌面", 11, UIKit.GOLD)
	hand_label.clip_text = true
	feedback_label = UIKit.label(v, "先拿起一件部件，再点它该去的位置。", 11, UIKit.TEXT_SOFT, true)
	hover_label = UIKit.label(v, "", 10, UIKit.SKY)
	hover_label.clip_text = true

func _build_bottom_bar() -> void:
	bottom_bar = UIKit.panel(layer, Color(0.06, 0.075, 0.09, 0.94), 12, UIKit.DARK_LINE, 8)
	bottom_bar.anchor_left = 0.0
	bottom_bar.anchor_right = 1.0
	bottom_bar.anchor_top = 1.0
	bottom_bar.anchor_bottom = 1.0
	bottom_bar.offset_left = 10.0
	bottom_bar.offset_right = -10.0
	bottom_bar.offset_top = -BOTTOM_H + 8.0
	bottom_bar.offset_bottom = -8.0

	var row := UIKit.hbox(bottom_bar, 8)
	progress_label = UIKit.label(row, "本环节进度 0/12 · 只统计模拟状态，答题与看说明不计入",
		11, UIKit.TEXT_SOFT)
	progress_label.clip_text = true
	progress_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	progress_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	progress_bar = UIKit.progress(row, UIKit.TEAL, 6)
	progress_bar.custom_minimum_size = Vector2(110, 6)
	progress_bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var cam_btn := UIKit.button(row, "⟳ 复位视角", "ghost", 11)
	cam_btn.custom_minimum_size = Vector2(0, 30)
	cam_btn.tooltip_text = "把相机拉回本环节的默认构图（拖动画面可以自己转）"
	cam_btn.pressed.connect(func() -> void:
		if camera_callback.is_valid():
			camera_callback.call())
	reset_btn = UIKit.button(row, "↺ 重置本环节", "ghost", 12)
	reset_btn.custom_minimum_size = Vector2(0, 30)
	reset_btn.pressed.connect(func() -> void:
		_send({"type": "reset", "lesson": String(get_state.call()["lesson"])}))
	reset_btn.tooltip_text = "重置当前环节的练习进度（段位与已结算奖励保留）"

func _build_drawer() -> void:
	drawer = UIKit.panel(layer, Color(0.055, 0.07, 0.085, 0.96), 14, UIKit.DARK_LINE, 10)
	drawer.anchor_left = 1.0
	drawer.anchor_right = 1.0
	drawer.anchor_top = 0.0
	drawer.anchor_bottom = 1.0
	drawer.offset_left = -DRAWER_W
	drawer.offset_right = -10.0
	drawer.offset_top = TOP_H + 10.0
	drawer.offset_bottom = -70.0

	var v := UIKit.vbox(drawer, 6)
	var head := UIKit.hbox(v, 6)
	drawer_header_title = UIKit.label(head, "Ⅰ · 识器之眼", 16, UIKit.TEXT)
	drawer_header_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	drawer_header_progress = UIKit.label(head, "0/12", 11, UIKit.GOLD)
	UIKit.hline(v, UIKit.DARK_LINE)

	drawer_scroll = ScrollContainer.new()
	drawer_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	drawer_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	drawer_scroll.mouse_filter = Control.MOUSE_FILTER_STOP
	drawer_scroll.custom_minimum_size = Vector2(0, 0)
	v.add_child(drawer_scroll)

	drawer_body = UIKit.vbox(drawer_scroll, 8)
	drawer_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL

	drawer_toggle = UIKit.button(layer, "✕ 收起面板", "gold", 12)
	drawer_toggle.anchor_left = 1.0
	drawer_toggle.anchor_right = 1.0
	drawer_toggle.anchor_top = 1.0
	drawer_toggle.anchor_bottom = 1.0
	drawer_toggle.offset_left = -DRAWER_W + 4.0
	drawer_toggle.offset_right = -14.0
	drawer_toggle.offset_top = -110.0
	drawer_toggle.offset_bottom = -74.0
	drawer_toggle.pressed.connect(_toggle_drawer)

func _build_reward() -> void:
	reward_overlay = Control.new()
	reward_overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	reward_overlay.mouse_filter = Control.MOUSE_FILTER_STOP
	reward_overlay.visible = false
	layer.add_child(reward_overlay)

	var dim := ColorRect.new()
	dim.color = Color(0.03, 0.04, 0.05, 0.55)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_STOP
	reward_overlay.add_child(dim)

	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	reward_overlay.add_child(center)

	var card := UIKit.panel(center, Color(0.07, 0.085, 0.1, 0.98), 16, UIKit.GOLD, 18)
	card.custom_minimum_size = Vector2(360, 0)
	var v := UIKit.vbox(card, 8)
	reward_title = UIKit.label(v, "环节完成", 22, UIKit.GOLD)
	reward_detail = UIKit.rich(v, "", 13)
	reward_rank = UIKit.label(v, "", 13, UIKit.TEAL)
	var go := UIKit.button(v, "继续上课", "gold", 14)
	go.custom_minimum_size = Vector2(0, 38)
	go.pressed.connect(func() -> void: reward_overlay.visible = false)

# ---------------------------------------------------------------- 渲染

func render(state: Dictionary) -> void:
	var done: Dictionary = HcCourse.completion(state)
	var progress: Dictionary = HcCourse.progress_of(state)
	var counts: Dictionary = progress["counts"]
	var lesson := String(state["lesson"])
	var rank: Dictionary = HcCourse.rank_of(int(state["guild"].get("xp", 0)))

	# 段位 / XP
	rank_name.text = String(rank["name"]) + (" · 通关" if bool(done["all"]) else "")
	if rank["next"] == null:
		rank_xp.text = "%d XP · 满级" % int(rank["xp"])
	else:
		rank_xp.text = "%d / %d XP" % [int(rank["xp"]), int(rank["next"]["minXp"])]
	rank_title.text = String(rank["title"])
	xp_bar.max_value = 1.0
	xp_bar.value = float(rank["progress"])

	# 顶部环节 chip
	for lid in lesson_chips.keys():
		var chip: Button = lesson_chips[lid]
		var cleared := bool(done[lid])
		var active: bool = String(lid) == lesson
		var mark := "● " if active else ("✓ " if cleared else "○ ")
		chip.text = mark + String(HcCourse.QUESTS[lid]["title"])
		var color := UIKit.GOLD if active else (UIKit.OK if cleared else UIKit.TEXT_SOFT)
		chip.add_theme_color_override("font_color", color)
		chip.add_theme_color_override("font_hover_color", UIKit.GOLD)

	# 左侧四张环节卡
	for lid in nav_cards.keys():
		var nodes: Dictionary = nav_cards[lid]
		var active: bool = String(lid) == lesson
		var cleared := bool(done[lid])
		var pair: Array = counts[lid]
		(nodes["count"] as Label).text = "%d/%d" % [int(pair[0]), int(pair[1])]
		var status := nodes["status"] as Label
		status.text = "✓ 已完成" if cleared else "进行中"
		status.add_theme_color_override("font_color", UIKit.OK if cleared else UIKit.GOLD)
		(nodes["name"] as Label).add_theme_color_override("font_color",
			UIKit.GOLD if active else UIKit.TEXT)
		var bg := UIKit.DARK_CARD_HI if active else UIKit.DARK_CARD
		var border := UIKit.GOLD if active else (UIKit.OK if cleared else UIKit.DARK_LINE)
		var button := nodes["button"] as Button
		button.add_theme_stylebox_override("normal", UIKit.box(bg, 12, border, 1, 9))
		button.add_theme_stylebox_override("hover", UIKit.box(bg.lightened(0.06), 12, UIKit.GOLD, 1, 9))
		button.add_theme_stylebox_override("pressed", UIKit.box(bg.darkened(0.1), 12, UIKit.GOLD, 1, 9))

	# 左下环节说明
	var quest: Dictionary = HcCourse.QUESTS[lesson]
	(brief_labels["code"] as Label).text = String(quest["code"])
	(brief_labels["title"] as Label).text = String(quest["title"])
	(brief_labels["brief"] as Label).text = String(quest["brief"])
	var pair_cur: Array = counts[lesson]
	(brief_labels["progress"] as Label).text = ("✓ 已完成 · " if bool(done[lesson]) else "进行中 · ") \
		+ "%d/%d" % [int(pair_cur[0]), int(pair_cur[1])]
	(brief_labels["progress"] as Label).add_theme_color_override("font_color",
		UIKit.OK if bool(done[lesson]) else UIKit.GOLD)

	# 手持状态 + 反馈
	var hand: Dictionary = HcCourse.hand_status(state)
	hand_label.text = String(hand["text"])
	var hand_color := UIKit.TEXT_SOFT
	match String(hand["tone"]):
		"holding":
			hand_color = UIKit.GOLD
		"warn":
			hand_color = UIKit.DANGER
		"done":
			hand_color = UIKit.OK
		_:
			hand_color = UIKit.TEXT_SOFT
	hand_label.add_theme_color_override("font_color", hand_color)

	var feedback: Dictionary = state["feedback"]
	var kind := String(feedback["kind"])
	feedback_label.text = String(feedback["text"])
	feedback_label.add_theme_color_override("font_color",
		UIKit.OK if kind == "ok" else (UIKit.DANGER if kind == "error" else UIKit.TEXT_SOFT))

	# 底部进度 + 重置
	var lesson_total: Array = counts[lesson]
	progress_label.text = "本环节进度 %d/%d · 只统计模拟状态，答题与看说明不计入" % [
		int(lesson_total[0]), int(lesson_total[1])]
	progress_bar.max_value = maxf(1.0, float(lesson_total[1]))
	progress_bar.value = float(lesson_total[0])
	reset_btn.text = "↺ 重置本环节"
	reset_btn.tooltip_text = "重置「%s」环节" % String(quest["title"])

	# 操作面板
	drawer_header_title.text = "%s · %s" % [String(quest["code"]).replace("环节 ", ""), String(quest["title"])]
	drawer_header_progress.text = ("✓ " if bool(done[lesson]) else "") \
		+ "%d/%d" % [int(lesson_total[0]), int(lesson_total[1])]
	_render_drawer(state, lesson)

func _render_drawer(state: Dictionary, lesson: String) -> void:
	var scroll_pos := drawer_scroll.scroll_vertical
	for child in drawer_body.get_children():
		child.queue_free()
	_last_lesson = lesson
	var quest: Dictionary = HcCourse.QUESTS[lesson]
	var text: Dictionary = HcCourse.LESSON_TEXT[lesson]
	var body := UIKit.vbox(drawer_body, 6)
	var brief := UIKit.label(body, String(quest["brief"]) + " 完成奖励：+%d XP。" % int(quest["xp"]),
		11, UIKit.GOLD, true)
	brief.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART

	# 先放操作区：面板是主要操作入口，翻说明不该挡住点击
	match lesson:
		"intro":
			_render_intro(body, state)
		"connect":
			_render_connect(body, state)
		"care":
			_render_care(body, state)
		_:
			_render_build(body, state)

	UIKit.hline(body, UIKit.DARK_LINE)
	UIKit.label(body, "环节说明", 11, UIKit.TEXT)
	for paragraph in text["body"]:
		UIKit.label(body, String(paragraph), 10, UIKit.TEXT_SOFT, true)
	UIKit.label(body, "操作提示", 11, UIKit.TEXT)
	for hint in text["hints"]:
		UIKit.label(body, "· " + String(hint), 10, UIKit.TEXT_DIM, true)
	UIKit.label(body, HcCourse.SAFETY_STRIP, 9, UIKit.TEXT_DIM, true)
	_restore_scroll(scroll_pos)

# ---------------------------------------------------------------- 四个环节的操作面板

func _render_intro(parent: VBoxContainer, state: Dictionary) -> void:
	var intro: Dictionary = state["intro"]
	_heading(parent, "① 零件盘：点一下拿起")
	var tray := _grid(parent, 2)
	for id in ["host", "monitor", "keyboard", "mouse", "laptop"]:
		var placed := false
		for slot_id in intro["desk"].keys():
			if String(intro["desk"][slot_id]) == String(id):
				placed = true
		var picked := String(intro["picked"]) == String(id)
		var suffix := "已在桌面上" if placed else ("已拿起" if picked else "点一下拿起")
		var b := _item(tray, "%s · %s" % [String(HcCourse.DEVICES[id]["name"]), suffix],
			picked, placed, String(HcCourse.DEVICES[id]["use"]))
		b.pressed.connect(func() -> void: _send({"type": "intro-pick", "id": String(id)}))

	_heading(parent, "② 桌面位置：点一下放下")
	var desk_row := _grid(parent, 2)
	for slot in HcCourse.DESK_SLOTS:
		var slot_id := String(slot["id"])
		var device := String(intro["desk"].get(slot_id, ""))
		var labelled := not device.is_empty() and String(intro["labels"].get(device, "")) == device
		var selected := not device.is_empty() and String(intro["pickedDevice"]) == device
		var text := String(slot["label"]) + " · "
		if device.is_empty():
			text += "（空位）"
		else:
			text += String(HcCourse.DEVICES[device]["name"]) + ("· 标签正确" if labelled else "· 未贴标签")
		var b := _item(desk_row, text, selected, false,
			"点这里放下拿起的部件" if device.is_empty() else "点它再点下方名称标签")
		if device.is_empty():
			b.pressed.connect(func() -> void: _send({"type": "intro-place", "slot": slot_id}))
		else:
			b.pressed.connect(func() -> void: _send({"type": "intro-pick-label", "device": device}))

	_heading(parent, "③ 给已摆好的设备贴名称标签")
	var label_row := _grid(parent, 2)
	for device in HcCourse.DESK_DEVICES:
		var can := not String(intro["pickedDevice"]).is_empty()
		var b := _item(label_row, String(HcCourse.DEVICES[device]["name"]), false, not can,
			"先点桌面上的一件设备，再点它的名称标签")
		b.pressed.connect(func() -> void: _send({"type": "intro-label", "label": String(device)}))

	_heading(parent, "④ 机箱内部件卡 → 对应分类箱")
	var card_row := _grid(parent, 2)
	for card in HcCourse.CARDS:
		var dropped := String(intro["cards"].get(card, "")) != ""
		var picked := String(intro["pickedCard"]) == String(card)
		var b := _item(card_row, "%s · %s" % [String(HcCourse.CARD_INFO[card]["name"]),
			"已投箱" if dropped else ("已拿起" if picked else "点一下拿起")],
			picked, dropped, String(HcCourse.CARD_INFO[card]["use"]))
		b.pressed.connect(func() -> void: _send({"type": "intro-pick-card", "id": String(card)}))
	var bin_row := _grid(parent, 2)
	for bin in HcCourse.BINS:
		var bid := String(bin["id"])
		var can := not String(intro["pickedCard"]).is_empty()
		var b := _item(bin_row, "%s · 已投 %d 张" % [
			String(bin["label"]).split("（")[0], int(intro["counts"].get(bid, 0))], false, not can,
			String(bin["label"]))
		b.pressed.connect(func() -> void: _send({"type": "intro-drop-card", "bin": bid}))

func _render_connect(parent: VBoxContainer, state: Dictionary) -> void:
	var connect: Dictionary = state["connect"]
	var scene_id := String(connect["scene"])
	var scene: Dictionary = HcCourse.SCENES[scene_id]

	_heading(parent, "① 选择连线场景")
	var scene_row := _grid(parent, 2)
	for key in HcCourse.SCENES.keys():
		var active: bool = String(key) == scene_id
		var b := _item(scene_row, ("● " if active else "") + String(HcCourse.SCENES[key]["label"]),
			active, false, "这个场景的连线单独记录")
		b.pressed.connect(func() -> void: _send({"type": "connect-scene", "scene": String(key)}))

	_heading(parent, "② 线盒：点一下拿起线缆")
	for cable_id in HcCourse.CABLES.keys():
		var cable: Dictionary = HcCourse.CABLES[cable_id]
		var active := String(connect["cable"]) == String(cable_id)
		var b := _item(parent, "%s · %s" % [String(cable["name"]),
			"已拿" if active else String(cable["note"])], active, false, String(cable["note"]))
		b.pressed.connect(func() -> void: _send({"type": "connect-cable", "cable": String(cable_id)}))

	_heading(parent, "③ 点两端端口接线（点已接端口可拔出）")
	for device_id in scene["devices"].keys():
		var device: Dictionary = scene["devices"][device_id]
		UIKit.label(parent, String(device["name"]), 11, UIKit.TEXT)
		var row := _grid(parent, 2)
		for port_id in device["ports"].keys():
			var cable := HcCourse.port_state(state, scene_id, String(device_id), String(port_id))
			var pending: Dictionary = connect["pending"]
			var is_pending := not pending.is_empty() \
				and String(pending.get("device", "")) == String(device_id) \
				and String(pending.get("port", "")) == String(port_id)
			var text := String(device["ports"][port_id]) + " · "
			if cable != "":
				text += "已连 " + cable.to_upper()
			elif is_pending:
				text += "已接一端"
			else:
				text += "空"
			var b := _item(row, text, cable != "", false, "点一下接线；已插着线时点一下拔出")
			b.pressed.connect(func() -> void: _send({"type": "connect-port",
				"device": String(device_id), "port": String(port_id)}))
	if not (connect["pending"] as Dictionary).is_empty():
		var pending_info: Dictionary = connect["pending"]
		var dev: Dictionary = scene["devices"][String(pending_info["device"])]
		var p := UIKit.label(parent, "一端已接好：%s 的 %s，再点另一台设备的对应端口。" % [
			String(dev["name"]), String(dev["ports"][String(pending_info["port"])])], 10, UIKit.GOLD, true)
		p.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART

	var reset := UIKit.button(parent, "↺ 清空当前场景连线", "ghost", 12)
	reset.custom_minimum_size = Vector2(0, 32)
	reset.pressed.connect(func() -> void: _send({"type": "connect-reset"}))

func _render_care(parent: VBoxContainer, state: Dictionary) -> void:
	var care: Dictionary = state["care"]

	_heading(parent, "① 先关机 → ② 再拔电")
	var power_row := _grid(parent, 2)
	var power := _item(power_row, "电源键 · " + ("亮着，点它关机" if bool(care["powered"]) else "已关机"),
		not bool(care["powered"]), false, "关机之后再动清洁工具")
	power.pressed.connect(func() -> void: _send({"type": "care-power"}))
	var plug := _item(power_row, "电源插头 · " + ("还插在插座上" if bool(care["plugged"]) else "已离开插座"),
		not bool(care["plugged"]), false, "关机之后再拔电")
	plug.pressed.connect(func() -> void: _send({"type": "care-unplug"}))

	_heading(parent, "③ 工具架（点一下拿起）")
	for tool_id in HcCourse.TOOLS.keys():
		var tool: Dictionary = HcCourse.TOOLS[tool_id]
		var active := String(care["tool"]) == String(tool_id)
		var note := String(tool["note"])
		if note.is_empty():
			note = "安全，适合轻擦屏幕"
		var b := _item(parent, "%s · %s" % [String(tool["name"]), note], active, false, note)
		if not bool(tool["safe"]):
			b.add_theme_color_override("font_color", UIKit.DANGER)
		b.pressed.connect(func() -> void: _send({"type": "care-tool", "tool": String(tool_id)}))

	_heading(parent, "④ 选择擦拭力度档位")
	var strength_row := _grid(parent, 2)
	for spec in [["light", "轻擦"], ["heavy", "重压"]]:
		var sid := String(spec[0])
		var active := String(care["strength"]) == sid
		var b := _item(strength_row, String(spec[1]) + (" · 当前" if active else ""), active, false,
			"轻擦安全；重压会留下划痕")
		b.pressed.connect(func() -> void: _send({"type": "care-strength", "strength": sid}))

	_heading(parent, "⑤ 逐个分区擦拭屏幕")
	var zone_row := _grid(parent, 3)
	for zone in HcCourse.ZONES:
		var zid := String(zone["id"])
		var status := String(care["zones"].get(zid, "dirty"))
		var zone_text: String = String({"dirty": "还没擦", "clean": "已清洁", "mark": "有划痕",
			"water": "进水痕", "hazard": "危险痕迹"}.get(status, status))
		var b := _item(zone_row, "%s · %s" % [String(zone["label"]), zone_text],
			status == "clean", false, "点一下擦拭这个分区")
		match status:
			"mark", "hazard":
				b.add_theme_color_override("font_color", UIKit.DANGER)
			"water":
				b.add_theme_color_override("font_color", UIKit.SKY)
			"clean":
				b.add_theme_color_override("font_color", UIKit.OK)
		b.pressed.connect(func() -> void: _send({"type": "care-wipe", "zone": zid}))

	var actions := UIKit.hbox(parent, 6)
	var stow := UIKit.button(actions, "收起工具", "ghost", 11)
	stow.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	stow.pressed.connect(func() -> void: _send({"type": "care-stow"}))
	var undo := UIKit.button(actions, "↩ 撤销", "ghost", 11)
	undo.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	undo.pressed.connect(func() -> void: _send({"type": "care-undo"}))
	var freset := UIKit.button(actions, "↺ 重置操作台", "ghost", 11)
	freset.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	freset.pressed.connect(func() -> void: _send({"type": "care-reset"}))

func _render_build(parent: VBoxContainer, state: Dictionary) -> void:
	var build: Dictionary = state["build"]
	_heading(parent, "① 零件盘：点一下拿起部件")
	var tray := _grid(parent, 3)
	for part in HcCourse.BUILD_PARTS:
		var installed := bool(build["installed"].get(part, false))
		var selected := String(build["selected"]) == String(part)
		var suffix := "已装" if installed else ("已选中" if selected else "拿起")
		var b := _item(tray, "%s · %s" % [String(HcCourse.BUILD_INFO[part]["name"]), suffix],
			selected, installed, String(HcCourse.BUILD_INFO[part]["use"]))
		b.pressed.connect(func() -> void: _send({"type": "build-select", "part": String(part)}))

	_heading(parent, "② 简化主板插槽（点已装部件可取下）")
	var slots := _grid(parent, 3)
	for slot in HcCourse.BUILD_SLOTS:
		var part := String(slot["accept"])
		var installed := bool(build["installed"].get(part, false))
		var b := _item(slots, "%s · %s" % [String(slot["label"]),
			"已装 " + String(HcCourse.BUILD_INFO[part]["name"]) if installed else "空槽"],
			false, false, "点一下放入 / 取下")
		if installed:
			b.pressed.connect(func() -> void: _send({"type": "build-remove", "part": part}))
		else:
			b.pressed.connect(func() -> void: _send({"type": "build-place", "slot": String(slot["id"])}))

	_heading(parent, "③ 部件参数卡（教学示意）")
	var shown := String(build["selected"])
	if shown.is_empty():
		for part in HcCourse.BUILD_PARTS:
			if bool(build["installed"].get(part, false)):
				shown = String(part)
				break
	if shown.is_empty():
		UIKit.label(parent, "选中或装入任意部件后，这里会显示它的名称、用途、示意参数与「示意价格：未设定」。",
			10, UIKit.TEXT_DIM, true)
	else:
		var info: Dictionary = HcCourse.BUILD_INFO[shown]
		for pair in [["部件名称", String(info["name"])], ["主要用途", String(info["use"])],
				["示意参数", String(info["specs"])], ["价格说明", String(info["price"])]]:
			var row := UIKit.hbox(parent, 6)
			var key := UIKit.label(row, String(pair[0]), 10, UIKit.TEXT_DIM)
			key.custom_minimum_size = Vector2(58, 0)
			var value := UIKit.label(row, String(pair[1]), 10, UIKit.TEXT_SOFT, true)

	var actions := UIKit.hbox(parent, 6)
	var undo := UIKit.button(actions, "↩ 撤销放置", "ghost", 11)
	undo.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	undo.pressed.connect(func() -> void: _send({"type": "build-undo"}))
	var freset := UIKit.button(actions, "↺ 重置装机", "ghost", 11)
	freset.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	freset.pressed.connect(func() -> void: _send({"type": "build-reset"}))

# ---------------------------------------------------------------- 面板开关 / 奖励 / toast

## 重建面板后把滚动位置拉回去（等一帧布局完成再设，超范围由 ScrollContainer 自己夹住）
func _restore_scroll(value: int) -> void:
	if value <= 0:
		return
	_scroll_token += 1
	var token := _scroll_token
	var tree := layer.get_tree()
	if tree == null:
		return
	await tree.process_frame
	if token == _scroll_token and is_instance_valid(drawer_scroll):
		drawer_scroll.scroll_vertical = value

func set_hover_text(text: String) -> void:
	if hover_label != null:
		hover_label.text = text

func _toggle_drawer() -> void:
	set_drawer_open(not _drawer_open)

func set_drawer_open(open: bool) -> void:
	_drawer_open = open
	drawer.visible = open
	drawer_toggle.text = "✕ 收起面板" if open else "☰ 操作面板"
	drawer_toggle.add_theme_stylebox_override("normal",
		UIKit.box(UIKit.DARK_CARD_HI, 10, UIKit.GOLD if open else UIKit.DARK_LINE, 1, 8))
	if drawer_callback.is_valid():
		drawer_callback.call(open)

func is_drawer_open() -> bool:
	return _drawer_open

func show_reward(reward: Dictionary) -> void:
	var lines := PackedStringArray()
	for title in reward["quests"]:
		lines.append("「%s」" % String(title))
	reward_title.text = "环节完成"
	reward_detail.text = "[color=#e7ebf2]%s[/color]\n[color=#e8ab38]· +%d XP[/color]" % [
		"、".join(lines), int(reward["xp"])]
	reward_rank.text = ("晋升为「%s」" % String(reward["rankAfter"]["name"])) if bool(reward["rankedUp"]) \
		else "段位：%s" % String(reward["rankAfter"]["name"])
	reward_overlay.visible = true

func show_toast(text: String, color: Color = UIKit.GOLD) -> void:
	if toast != null and is_instance_valid(toast):
		toast.queue_free()
	toast = UIKit.panel(layer, Color(0.06, 0.075, 0.09, 0.96), 12, color, 10)
	toast.anchor_left = 0.5
	toast.anchor_right = 0.5
	toast.anchor_top = 1.0
	toast.anchor_bottom = 1.0
	toast.offset_left = -170.0
	toast.offset_right = 170.0
	toast.offset_top = -214.0
	toast.offset_bottom = -178.0
	toast.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var label := UIKit.label(toast, text, 12, UIKit.TEXT)
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.clip_text = true
	var tween := toast.create_tween()
	tween.tween_interval(2.2)
	tween.tween_property(toast, "modulate:a", 0.0, 0.4)
	tween.tween_callback(toast.queue_free)

# ---------------------------------------------------------------- 小工具

## 卡片里的文字只是装饰：全部忽略鼠标，点击落在底下的 Button 上。
func _mute(node: Node) -> void:
	for child in node.get_children():
		if child is Control and not (child is Button):
			(child as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
		_mute(child)

func _send(action: Dictionary) -> void:
	if dispatch.is_valid():
		dispatch.call(action)

func _rich_card(parent: Node, min_h: float, bg: Color, border: Color, pad: int) -> Dictionary:
	var b := Button.new()
	b.custom_minimum_size = Vector2(0, min_h)
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_stylebox_override("normal", UIKit.box(bg, 12, border, 1, pad))
	b.add_theme_stylebox_override("hover", UIKit.box(bg.lightened(0.06), 12, UIKit.GOLD, 1, pad))
	b.add_theme_stylebox_override("pressed", UIKit.box(bg.darkened(0.1), 12, UIKit.GOLD, 1, pad))
	parent.add_child(b)
	var margin := MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	margin.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, pad)
	b.add_child(margin)
	var v := UIKit.vbox(margin, 1)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for label in v.get_children():
		(label as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	return {"button": b, "content": v, "panel": b}

func _item(parent: Node, text: String, active: bool, disabled: bool, tooltip: String = "") -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	# 抽屉里一行能放几个按钮决定最小宽度（clip_text 会吃掉按文字算出来的最小宽度）
	var cols := 1
	if parent is GridContainer:
		cols = (parent as GridContainer).columns
	var min_w := (DRAWER_W - 64.0) / float(maxi(1, cols)) - 6.0
	b.custom_minimum_size = Vector2(min_w, 30)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.clip_text = true
	b.add_theme_font_size_override("font_size", 11)
	b.disabled = disabled
	b.tooltip_text = tooltip
	var bg := UIKit.DARK_CARD_HI if active else Color("#131a21")
	var border := UIKit.GOLD if active else UIKit.DARK_LINE
	b.add_theme_stylebox_override("normal", UIKit.box(bg, 9, border, 1, 6))
	b.add_theme_stylebox_override("hover", UIKit.box(Color("#232c35"), 9, UIKit.GOLD, 1, 6))
	b.add_theme_stylebox_override("pressed", UIKit.box(Color("#0d1216"), 9, UIKit.GOLD, 1, 6))
	b.add_theme_stylebox_override("disabled", UIKit.box(Color("#10151b"), 9, Color(0, 0, 0, 0), 1, 6))
	b.add_theme_color_override("font_color", UIKit.GOLD if active else UIKit.TEXT)
	b.add_theme_color_override("font_disabled_color", UIKit.TEXT_DIM)
	b.add_theme_color_override("font_hover_color", UIKit.GOLD)
	parent.add_child(b)
	return b

func _heading(parent: Node, text: String) -> void:
	var label := UIKit.label(parent, text, 11, UIKit.TEXT)
	label.add_theme_color_override("font_color", Color("#9fb0c0"))

## 水平撑开的空白（HBox 里用来把后面的东西推到右边）
func _push(parent: Node) -> Control:
	var c := Control.new()
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(c)
	return c

func _grid(parent: Node, columns: int) -> GridContainer:
	var grid := GridContainer.new()
	grid.columns = columns
	grid.add_theme_constant_override("h_separation", 5)
	grid.add_theme_constant_override("v_separation", 5)
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	parent.add_child(grid)
	return grid