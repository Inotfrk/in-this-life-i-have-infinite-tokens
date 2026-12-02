extends Control
## 工作室首页（启动器）：从这里进「装机工坊」和「硬件课」。
## 两个应用都是原 apps/ 下的网页原型 1:1 迁到 Godot，逻辑与数据放在各自目录。
## headless 下只做冒烟：打印一行、正常退出，供 CI 校验工程能加载。

const APPS := [
	{
		"id": "builder",
		"title": "装机工坊",
		"en": "PC BUILDER",
		"desc": "把真实型号的零件拖进机箱：防呆、长短、风道、硅脂、开机自检都按真机来。",
		"tag": "REALTIME 3D",
		"accent": UIKit.GOLD,
	},
	{
		"id": "course",
		"title": "硬件课",
		"en": "HARDWARE COURSE",
		"desc": "四个环节的教室：认设备、接线路、保养判断、虚拟装机；答对攒公会经验升段位。",
		"tag": "4 STAGES",
		"accent": UIKit.TEAL,
	},
]

func _ready() -> void:
	UIKit.apply_theme(self)
	_build()
	# 无头冒烟只打印一行；退出交给命令行的 --quit（见 scripts/godot-check.sh）。
	# 这里**不要**主动 quit：-s 跑自测脚本时主场景也会被加载，主动 quit 会掐掉自测。
	if DisplayServer.get_name() == "headless":
		print("worldsim: headless smoke ok")

func _build() -> void:
	var bg := ColorRect.new()
	bg.color = UIKit.DARK_BG
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)

	var margin := MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 36)
	add_child(margin)

	var col := UIKit.vbox(margin, 18)

	var head := UIKit.hbox(col, 14)
	var logo := UIKit.panel(head, UIKit.GOLD, 12, Color(0, 0, 0, 0), 10)
	logo.custom_minimum_size = Vector2(56, 56)
	var logo_text := UIKit.label(logo, "◈", 26, Color("#1b1408"))
	logo_text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var titles := UIKit.vbox(head, 2)
	UIKit.label(titles, "装机工作室", 30, UIKit.TEXT)
	UIKit.label(titles, "Godot 4.6 · GDScript · 原 apps/ 网页原型迁移版", 13, UIKit.TEXT_DIM)
	UIKit.spacer(head, 0, false)
	UIKit.chip(head, "MIGRATED FROM apps/", UIKit.TEXT_SOFT)

	UIKit.spacer(col, 10)
	UIKit.label(col, "选一个应用开始", 14, UIKit.TEXT_SOFT)
	UIKit.spacer(col, 4)

	var grid := UIKit.hbox(col, 18)
	for app in APPS:
		grid.add_child(_app_card(app))
	UIKit.spacer(col, 0, true)

	var foot := UIKit.hbox(col, 12)
	var skeleton_btn := UIKit.button(foot, "世界模拟骨架（T-032 占位）", "ghost")
	skeleton_btn.pressed.connect(func() -> void: Router.go("skeleton"))
	UIKit.spacer(foot, 0, false)
	UIKit.label(foot, "godot --headless --path game --quit 通过后即可提交", 12, UIKit.TEXT_DIM)

func _app_card(app: Dictionary) -> Control:
	var accent: Color = app["accent"]
	var card := UIKit.panel(null, UIKit.DARK_CARD, 18, UIKit.DARK_LINE, 18)
	card.custom_minimum_size = Vector2(0, 330)
	card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	card.mouse_filter = Control.MOUSE_FILTER_STOP
	var col := UIKit.vbox(card, 10)

	var top := UIKit.hbox(col, 8)
	UIKit.chip(top, app["tag"], accent, Color("#141920"))
	UIKit.spacer(top, 0)
	UIKit.label(top, app["en"], 11, UIKit.TEXT_DIM)

	UIKit.label(col, app["title"], 26, UIKit.TEXT)
	var desc := UIKit.label(col, app["desc"], 14, UIKit.TEXT_SOFT, true)
	desc.custom_minimum_size = Vector2(0, 90)
	UIKit.spacer(col, 0, true)

	var enter := UIKit.button(col, "进入 " + String(app["title"]) + "  →", "gold")
	enter.custom_minimum_size = Vector2(0, 42)
	enter.pressed.connect(func() -> void: Router.go(String(app["id"])))
	return card
