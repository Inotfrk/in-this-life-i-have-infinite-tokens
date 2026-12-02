extends Control
## 客户端骨架主场景。
## 只验证：工程能加载、UI 能渲染、4:3 视口生效、headless 冒烟能自动退出。
## 真正的世界模拟界面在 T-036 定完协议后接入，这里不实现业务。

const TITLE := "AI 历史模拟沙盘"
const STACK := "Godot 4.6-stable · GDScript · 4:3 视口（iPad 模拟）"

var log_view: RichTextLabel
var status_label: Label

func _ready() -> void:
	_build_ui()
	_append("工程骨架已加载。")
	if DisplayServer.get_name() == "headless":
		print("worldsim: headless smoke ok")
		get_tree().quit(0)

func _build_ui() -> void:
	var margin := MarginContainer.new()
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	margin.add_theme_constant_override("margin_left", 32)
	margin.add_theme_constant_override("margin_top", 32)
	margin.add_theme_constant_override("margin_right", 32)
	margin.add_theme_constant_override("margin_bottom", 32)
	add_child(margin)

	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 12)
	margin.add_child(column)

	var title := Label.new()
	title.text = TITLE
	title.add_theme_font_size_override("font_size", 32)
	column.add_child(title)

	var subtitle := Label.new()
	subtitle.text = STACK
	subtitle.modulate = Color(0.7, 0.75, 0.8)
	column.add_child(subtitle)

	column.add_child(HSeparator.new())

	log_view = RichTextLabel.new()
	log_view.bbcode_enabled = true
	log_view.size_flags_vertical = Control.SIZE_EXPAND_FILL
	column.add_child(log_view)

	var actions := HBoxContainer.new()
	actions.add_theme_constant_override("separation", 12)
	column.add_child(actions)

	var ping := Button.new()
	ping.text = "写一行日志"
	ping.pressed.connect(_on_ping_pressed)
	actions.add_child(ping)

	status_label = Label.new()
	status_label.modulate = Color(0.7, 0.75, 0.8)
	actions.add_child(status_label)

	status_label.text = "视口 %d×%d" % [get_viewport_rect().size.x, get_viewport_rect().size.y]

func _on_ping_pressed() -> void:
	_append("按钮事件 %s" % Time.get_datetime_string_from_system())

func _append(text: String) -> void:
	if log_view == null:
		return
	log_view.append_text("[color=#7fd1ff]•[/color] %s\n" % text)
