extends Control
## 全局设置弹窗（UI-30..34 + VS-08）：系统皮肤、深浅色、语言、AI 开关/模式/预算、声音与减少动效。

signal closed()

@onready var _scrim: ColorRect = $Scrim
@onready var _card: PanelContainer = $Center/ModalCard
@onready var _title_lbl: Label = $Center/ModalCard/CardVBox/Header/TitleLabel
@onready var _close_btn: Button = $Center/ModalCard/CardVBox/Header/CloseBtn
@onready var _top_div: ColorRect = $Center/ModalCard/CardVBox/TopDivider
@onready var _bottom_div: ColorRect = $Center/ModalCard/CardVBox/BottomDivider
@onready var _done_btn: Button = $Center/ModalCard/CardVBox/Footer/DoneBtn

@onready var _os_win: Button = $Center/ModalCard/CardVBox/Scroll/Sections/OsRow/OsWinBtn
@onready var _os_ios: Button = $Center/ModalCard/CardVBox/Scroll/Sections/OsRow/OsIosBtn
@onready var _os_android: Button = $Center/ModalCard/CardVBox/Scroll/Sections/OsRow/OsAndroidBtn
@onready var _day_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/ThemeRow/DayBtn
@onready var _night_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/ThemeRow/NightBtn
@onready var _zh_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/LocaleRow/ZhBtn
@onready var _en_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/LocaleRow/EnBtn
@onready var _motion_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/MotionRow/ReduceMotionBtn
@onready var _mute_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/AudioRow/MuteBtn
@onready var _alarm_mute_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/AudioRow/AlarmMuteBtn
@onready var _ai_enable_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/AiToggleRow/AiEnableBtn
@onready var _ai_offline_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/AiToggleRow/AiOfflineBtn
@onready var _ai_online_btn: Button = $Center/ModalCard/CardVBox/Scroll/Sections/AiToggleRow/AiOnlineBtn
@onready var _quota_lbl: Label = $Center/ModalCard/CardVBox/Scroll/Sections/AiQuotaLabel


func _ready() -> void:
	_setup_buttons()
	if _scrim != null:
		_scrim.gui_input.connect(_on_scrim_input)
	ThemeManager.theme_changed.connect(_on_theme_changed)
	ThemeManager.reduce_motion_changed.connect(_on_any_changed)
	ThemeManager.locale_changed.connect(_on_any_locale_changed)
	AppStore.state_changed.connect(_on_store_changed)
	apply_theme()
	sync_from_store()
	visible = false


func _setup_buttons() -> void:
	if _close_btn != null:
		_close_btn.text = ""
		if _close_btn.get_node_or_null("CloseIcon") == null:
			var ic := UIKit.make_icon("cross", ThemeManager.color("ink_muted"), 16.0)
			ic.name = "CloseIcon"
			ic.position = Vector2(14, 14)
			_close_btn.add_child(ic)
		_close_btn.pressed.connect(close_modal)
	if _done_btn != null:
		_done_btn.pressed.connect(close_modal)
	if _os_win != null:
		_os_win.pressed.connect(_set_os.bind("windows"))
	if _os_ios != null:
		_os_ios.pressed.connect(_set_os.bind("ios"))
	if _os_android != null:
		_os_android.pressed.connect(_set_os.bind("android"))
	if _day_btn != null:
		_day_btn.pressed.connect(_set_theme.bind(ThemeManager.THEME_DAY))
	if _night_btn != null:
		_night_btn.pressed.connect(_set_theme.bind(ThemeManager.THEME_NIGHT))
	if _zh_btn != null:
		_zh_btn.pressed.connect(_set_locale.bind("zh"))
	if _en_btn != null:
		_en_btn.pressed.connect(_set_locale.bind("en"))
	if _motion_btn != null:
		_motion_btn.pressed.connect(_toggle_reduce_motion)
	if _mute_btn != null:
		_mute_btn.pressed.connect(_toggle_mute)
	if _alarm_mute_btn != null:
		_alarm_mute_btn.pressed.connect(_toggle_alarm_mute)
	if _ai_enable_btn != null:
		_ai_enable_btn.pressed.connect(_toggle_ai_enabled)
	if _ai_offline_btn != null:
		_ai_offline_btn.pressed.connect(_set_ai_mode.bind("offline_only"))
	if _ai_online_btn != null:
		_ai_online_btn.pressed.connect(_set_ai_mode.bind("online"))


func open_modal() -> void:
	sync_from_store()
	apply_theme()
	visible = true


func close_modal() -> void:
	if not visible:
		return
	AudioManager.play_click()
	visible = false
	closed.emit()


func _on_scrim_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and (event as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		close_modal()


func _on_theme_changed(_id: String) -> void:
	apply_theme()
	sync_from_store()


func _on_any_changed(_v: bool) -> void:
	sync_from_store()


func _on_any_locale_changed(_l: String) -> void:
	sync_from_store()


func _on_store_changed(_section: String, _value: Variant) -> void:
	sync_from_store()


func _set_os(os_id: String) -> void:
	AudioManager.play_click()
	AppStore.set_setting("os_skin", os_id)
	sync_from_store()


func _set_theme(tid: String) -> void:
	AudioManager.play_click()
	ThemeManager.set_theme_id(tid)


func _set_locale(loc: String) -> void:
	AudioManager.play_click()
	ThemeManager.set_locale(loc)


func _toggle_reduce_motion() -> void:
	AudioManager.play_click()
	ThemeManager.set_reduce_motion(not ThemeManager.is_reduce_motion())


func _toggle_mute() -> void:
	AudioManager.set_muted(not AudioManager.is_muted())
	if not AudioManager.is_muted():
		AudioManager.play_click()
	sync_from_store()


func _toggle_alarm_mute() -> void:
	AudioManager.play_click()
	AudioManager.set_alarm_muted(not AudioManager.is_alarm_muted())
	sync_from_store()


func _toggle_ai_enabled() -> void:
	AudioManager.play_click()
	var cur: bool = bool(AppStore.get_setting("ai_enabled", true))
	AppStore.set_setting("ai_enabled", not cur)
	sync_from_store()


func _set_ai_mode(mode_id: String) -> void:
	AudioManager.play_click()
	AppStore.set_setting("ai_mode", mode_id)
	sync_from_store()


func apply_theme() -> void:
	var tk: Dictionary = ThemeManager.tokens()
	if _scrim != null:
		_scrim.color = tk["overlay_scrim"] as Color
	if _card != null:
		_card.add_theme_stylebox_override("panel", UIKit.make_style("card", tk))
	if _title_lbl != null:
		_title_lbl.add_theme_color_override("font_color", tk["ink"] as Color)
	if _top_div != null:
		_top_div.color = tk["border_subtle"] as Color
	if _bottom_div != null:
		_bottom_div.color = tk["border_subtle"] as Color
	if _close_btn != null:
		UIKit.style_button(_close_btn, "ghost", tk)
		var ic := _close_btn.get_node_or_null("CloseIcon")
		if ic != null:
			ic.set("icon_color", tk["ink_muted"])
			ic.queue_redraw()
	if _done_btn != null:
		UIKit.style_button(_done_btn, "primary", tk)
	if _quota_lbl != null:
		_quota_lbl.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	var sections := get_node_or_null("Center/ModalCard/CardVBox/Scroll/Sections")
	if sections != null:
		for row in sections.get_children():
			if row is HBoxContainer:
				for child in row.get_children():
					if child is Label:
						(child as Label).add_theme_color_override("font_color", tk["ink"] as Color)


func sync_from_store() -> void:
	var tk: Dictionary = ThemeManager.tokens()
	var os_skin: String = String(AppStore.get_setting("os_skin", ""))
	if _os_win != null:
		UIKit.style_button(_os_win, "primary" if os_skin == "windows" else "secondary", tk)
	if _os_ios != null:
		UIKit.style_button(_os_ios, "primary" if os_skin == "ios" else "secondary", tk)
	if _os_android != null:
		UIKit.style_button(_os_android, "primary" if os_skin == "android" else "secondary", tk)

	var tid: String = ThemeManager.get_theme_id()
	if _day_btn != null:
		UIKit.style_button(_day_btn, "primary" if tid == ThemeManager.THEME_DAY else "secondary", tk)
	if _night_btn != null:
		UIKit.style_button(_night_btn, "primary" if tid == ThemeManager.THEME_NIGHT else "secondary", tk)

	var loc: String = ThemeManager.get_locale()
	if _zh_btn != null:
		UIKit.style_button(_zh_btn, "primary" if loc == "zh" else "secondary", tk)
	if _en_btn != null:
		UIKit.style_button(_en_btn, "primary" if loc == "en" else "secondary", tk)

	var rm: bool = ThemeManager.is_reduce_motion()
	if _motion_btn != null:
		_motion_btn.text = "已开启" if rm else "已关闭"
		UIKit.style_button(_motion_btn, "primary" if rm else "secondary", tk)

	var muted: bool = AudioManager.is_muted()
	var alarm_muted: bool = AudioManager.is_alarm_muted()
	if _mute_btn != null:
		_mute_btn.text = "总声音：关" if muted else "总声音：开"
		UIKit.style_button(_mute_btn, "danger" if muted else "secondary", tk)
	if _alarm_mute_btn != null:
		_alarm_mute_btn.text = "警报音：关" if alarm_muted else "警报音：开"
		UIKit.style_button(_alarm_mute_btn, "danger" if alarm_muted else "secondary", tk)

	var ai_on: bool = bool(AppStore.get_setting("ai_enabled", true))
	var ai_mode: String = String(AppStore.get_setting("ai_mode", "offline_only"))
	if _ai_enable_btn != null:
		_ai_enable_btn.text = "已开启" if ai_on else "已关闭"
		UIKit.style_button(_ai_enable_btn, "primary" if ai_on else "secondary", tk)
	if _ai_offline_btn != null:
		_ai_offline_btn.disabled = not ai_on
		UIKit.style_button(_ai_offline_btn, "primary" if (ai_on and ai_mode == "offline_only") else "secondary", tk)
	if _ai_online_btn != null:
		_ai_online_btn.disabled = not ai_on
		UIKit.style_button(_ai_online_btn, "primary" if (ai_on and ai_mode == "online") else "secondary", tk)

	var limit: int = int(AppStore.get_setting("ai_daily_limit", 40))
	var usage: Dictionary = AppStore.get_section("ai_usage", {})
	var used: int = int(usage.get("daily_count", 0))
	var left: int = maxi(0, limit - used)
	var ds: Node = get_node_or_null("/root/DeepSeekClient")
	if ds != null and ds.has_method("get_quota_status"):
		var q: Dictionary = ds.call("get_quota_status") as Dictionary
		left = int(q.get("daily_left", left))
	if _quota_lbl != null:
		_quota_lbl.text = "今日 AI 在线余量：%d / %d 次（断网自动走离线讲解）" % [left, limit]
