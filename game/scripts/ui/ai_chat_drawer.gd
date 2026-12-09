extends Control
## 右侧滑出 AI 对话抽屉（UI-18）：与讲解分离，打开不暂停底层模拟，支持软键盘避让。

signal message_submitted(prompt_text: String)
signal closed()

@onready var _panel: PanelContainer = $DrawerSafeArea/DrawerPanel
@onready var _title_lbl: Label = $DrawerSafeArea/DrawerPanel/DrawerVBox/Header/TitleLabel
@onready var _mode_badge: PanelContainer = $DrawerSafeArea/DrawerPanel/DrawerVBox/Header/ModeBadge
@onready var _mode_text: Label = $DrawerSafeArea/DrawerPanel/DrawerVBox/Header/ModeBadge/ModeText
@onready var _close_btn: Button = $DrawerSafeArea/DrawerPanel/DrawerVBox/Header/CloseBtn
@onready var _divider: ColorRect = $DrawerSafeArea/DrawerPanel/DrawerVBox/HeaderDivider
@onready var _log: RichTextLabel = $DrawerSafeArea/DrawerPanel/DrawerVBox/MessageLog
@onready var _notice: Label = $DrawerSafeArea/DrawerPanel/DrawerVBox/DrawerNotice
@onready var _input: LineEdit = $DrawerSafeArea/DrawerPanel/DrawerVBox/InputRow/PromptInput
@onready var _send_btn: Button = $DrawerSafeArea/DrawerPanel/DrawerVBox/InputRow/SendBtn

var _open: bool = false
var _pending_id: String = ""
var _tween: Tween = null


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	if _log != null:
		_log.bbcode_enabled = false
	_setup_close_btn()
	if _send_btn != null:
		_send_btn.custom_minimum_size = Vector2(72, 44)
		_send_btn.focus_mode = Control.FOCUS_ALL
		_send_btn.pressed.connect(_on_send_pressed)
	if _input != null:
		_input.custom_minimum_size.y = 44
		_input.text_submitted.connect(_on_text_submitted)
	_connect_deepseek()
	AppStore.state_changed.connect(_on_store_changed)
	ThemeManager.theme_changed.connect(_on_theme_changed)
	apply_theme()
	refresh_status()
	visible = false


func _setup_close_btn() -> void:
	if _close_btn == null:
		return
	_close_btn.custom_minimum_size = Vector2(44, 44)
	_close_btn.focus_mode = Control.FOCUS_ALL
	_close_btn.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_close_btn.text = ""
	if _close_btn.get_node_or_null("CloseIcon") == null:
		var ic := UIKit.make_icon("cross", ThemeManager.color("ink_muted"), 16.0)
		ic.name = "CloseIcon"
		ic.position = Vector2(14, 14)
		_close_btn.add_child(ic)
	_close_btn.pressed.connect(close_drawer)


func _connect_deepseek() -> void:
	var ds: Node = get_node_or_null("/root/DeepSeekClient")
	if ds != null and ds.has_signal("response_ready"):
		if not ds.is_connected("response_ready", _on_deepseek_response):
			ds.connect("response_ready", _on_deepseek_response)


func _on_store_changed(_section: String, _value: Variant) -> void:
	refresh_status()


func _on_theme_changed(_id: String) -> void:
	apply_theme()


func apply_theme() -> void:
	var tk: Dictionary = ThemeManager.tokens()
	if _panel != null:
		_panel.add_theme_stylebox_override("panel", UIKit.make_style("card", tk))
	if _title_lbl != null:
		_title_lbl.add_theme_color_override("font_color", tk["ink"] as Color)
	if _divider != null:
		_divider.color = tk["border_subtle"] as Color
	if _close_btn != null:
		UIKit.style_button(_close_btn, "ghost", tk)
		var ic := _close_btn.get_node_or_null("CloseIcon")
		if ic != null:
			ic.set("icon_color", tk["ink_muted"])
			ic.queue_redraw()
	if _log != null:
		_log.add_theme_color_override("default_color", tk["ink"] as Color)
		_log.add_theme_font_size_override("normal_font_size", 15)
	if _notice != null:
		_notice.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	if _input != null:
		_input.add_theme_stylebox_override("normal", UIKit.make_style("input", tk))
		_input.add_theme_stylebox_override("focus", UIKit.make_style("input_focus", tk))
		_input.add_theme_color_override("font_color", tk["ink"] as Color)
		_input.add_theme_color_override("font_placeholder_color", tk["ink_muted"] as Color)
	if _send_btn != null:
		UIKit.style_button(_send_btn, "primary", tk)
	refresh_status()


func refresh_status() -> void:
	if _mode_badge == null or _mode_text == null:
		return
	var tk: Dictionary = ThemeManager.tokens()
	var ai_on: bool = bool(AppStore.get_setting("ai_enabled", true))
	var ai_mode: String = String(AppStore.get_setting("ai_mode", "offline_only"))
	if not ai_on:
		_mode_text.text = "AI 已关闭"
		_mode_badge.add_theme_stylebox_override("panel", UIKit.make_style("pill_neutral", tk))
		_mode_text.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	elif ai_mode == "online":
		_mode_text.text = "在线可用"
		_mode_badge.add_theme_stylebox_override("panel", UIKit.make_style("pill_success", tk))
		_mode_text.add_theme_color_override("font_color", tk["success"] as Color)
	else:
		_mode_text.text = "仅离线"
		_mode_badge.add_theme_stylebox_override("panel", UIKit.make_style("pill_accent", tk))
		_mode_text.add_theme_color_override("font_color", tk["accent"] as Color)


func open_drawer(prefill: String = "") -> void:
	_open = true
	visible = true
	refresh_status()
	if _input != null:
		if prefill != "":
			_input.text = prefill
		if is_inside_tree():
			_input.grab_focus()
	if _log != null and _log.text == "":
		append_message("助教", "你好！可以问我硬件概念、系统操作或伪代码思路。我不会直接帮你完成关卡哦。")
	if _panel != null and is_inside_tree():
		var dur: float = ThemeManager.motion_duration(0.2)
		if _tween != null and _tween.is_valid() and _tween.is_running():
			_tween.kill()
		if dur <= 0.0:
			_panel.modulate.a = 1.0
		else:
			_panel.modulate.a = 0.0
			_tween = create_tween()
			_tween.tween_property(_panel, "modulate:a", 1.0, dur).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)


func close_drawer() -> void:
	if not _open:
		return
	_open = false
	visible = false
	closed.emit()


func is_open() -> bool:
	return _open


func append_message(sender: String, text: String) -> void:
	if _log == null:
		return
	if _log.text != "":
		_log.append_text("\n\n")
	_log.append_text("[%s] %s" % [sender, text])


func _on_text_submitted(_txt: String) -> void:
	_on_send_pressed()


func _on_send_pressed() -> void:
	if _input == null:
		return
	var q: String = _input.text.strip_edges()
	if q == "":
		return
	AudioManager.play_click()
	UIKit.animate_press(_send_btn)
	_input.text = ""
	append_message("我", q)
	message_submitted.emit(q)
	var ds: Node = get_node_or_null("/root/DeepSeekClient")
	if ds != null and ds.has_method("request_general_chat"):
		var tag: String = AppRouter.current_module()
		_pending_id = String(ds.call("request_general_chat", q, tag if tag != "" else "general"))
		return
	append_message("助教（离线）", _offline_reply(q))


func _on_deepseek_response(request_id: String, result: Dictionary) -> void:
	if request_id != _pending_id or request_id == "":
		return
	_pending_id = ""
	var text: String = String(result.get("text", ""))
	if text != "":
		var tag: String = "助教" if String(result.get("source", "")) == "online" else "助教（离线）"
		append_message(tag, text)


func _offline_reply(prompt: String) -> String:
	var p: String = prompt.to_lower()
	if p.contains("跳过") or p.contains("代做") or p.contains("通关"):
		return "不能直接代做或跳过关卡哦，你可以先点击舞台上的组件或右侧提示灯泡获取步骤线索。"
	if p.contains("cpu") or p.contains("显卡") or p.contains("主板") or p.contains("内存"):
		return "离线建议：先确认配件名称与插槽形状，按右侧步骤提示逐步核对供电线与视频输出口。"
	if p.contains("while") or p.contains("if") or p.contains("伪代码"):
		return "离线建议：注意 <- 赋值、IF/ENDIF 与 WHILE/ENDWHILE 成对闭合，循环内别忘记更新计数变量。"
	return "离线提示：请先观察当前工作区提示与面包屑路径，点击可疑部件可弹出「全部讲解」查看原理。"
