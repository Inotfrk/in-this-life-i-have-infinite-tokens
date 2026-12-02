extends Control
## 世界模拟骨架（原 scenes/main.tscn，T-032 的占位界面）。
## 只验证：工程能加载、UI 能渲染、4:3 视口生效、headless 冒烟能自动退出。

const TITLE := "AI 历史模拟沙盘"
const STACK := "Godot 4.6-stable · GDScript · 4:3 视口（iPad 模拟）"

var log_view: RichTextLabel

func _ready() -> void:
	UIKit.apply_theme(self)
	_build_ui()
	_append("工程骨架已加载。")

func _build_ui() -> void:
	var bg := ColorRect.new()
	bg.color = UIKit.DARK_BG
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(bg)

	var margin := MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for side in ["left", "right", "top", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 32)
	add_child(margin)

	var column := UIKit.vbox(margin, 12)
	UIKit.label(column, TITLE, 32, UIKit.TEXT)
	UIKit.label(column, STACK, 13, UIKit.TEXT_SOFT)
	UIKit.hline(column)

	log_view = UIKit.rich(column, "", 14)
	log_view.size_flags_vertical = Control.SIZE_EXPAND_FILL

	var actions := UIKit.hbox(column, 12)
	var ping := UIKit.button(actions, "写一行日志", "solid")
	ping.pressed.connect(_on_ping_pressed)
	var back := UIKit.button(actions, "← 返回首页", "ghost")
	back.pressed.connect(func() -> void: Router.home())
	UIKit.label(actions, "视口 %d×%d" % [get_viewport_rect().size.x, get_viewport_rect().size.y], 12, UIKit.TEXT_DIM)

func _on_ping_pressed() -> void:
	_append("按钮事件 %s" % Time.get_datetime_string_from_system())

func _append(text: String) -> void:
	if log_view == null:
		return
	log_view.append_text("[color=#7fd1ff]•[/color] %s\n" % text)
