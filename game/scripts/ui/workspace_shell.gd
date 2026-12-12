extends Control
## 通用工作区外壳（UI-10..18）：承载软/硬/编三模块页面，提供面包屑、右缘折叠列表、6 格托盘、斜纹进度条、讲解层与 AI 抽屉。

signal rail_item_selected(item_id: String)
signal tray_slot_selected(slot_index: int, item_data: Dictionary)
signal hint_requested()
signal progress_scrubbed(new_value: float)
signal ai_chat_requested(prompt_text: String)

const HOME_SCENE := "res://scenes/app/home.tscn"
const MODULE_SCENES := {
	"hardware": "res://scenes/hardware/hardware_workspace.tscn",
	"software": "res://scenes/software/software_workspace.tscn",
	"pseudocode": "res://scenes/pseudocode/pseudo_ide.tscn",
}

@onready var _bg: ColorRect = $Background
@onready var _content_host: Control = $SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/ContentHost
@onready var _breadcrumb_bar: HBoxContainer = $SafeAreaRoot/RootColumn/TopBar/BreadcrumbBar
@onready var _ai_btn: Button = $SafeAreaRoot/RootColumn/TopBar/AiDrawerBtn
@onready var _settings_btn: Button = $SafeAreaRoot/RootColumn/TopBar/SettingsBtn
@onready var _rail_toggle_btn: Button = $SafeAreaRoot/RootColumn/TopBar/RailToggleBtn
@onready var _narrator: Control = $SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/NarratorLayer
@onready var _hint_toast: PanelContainer = $SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/HintToast
@onready var _hint_toast_lbl: Label = $SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/HintToast/HintText
@onready var _chapter_badge: PanelContainer = $SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/BottomOverlay/ChapterRow/ChapterBadge
@onready var _chapter_lbl: Label = $SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/BottomOverlay/ChapterRow/ChapterBadge/ChapterText
@onready var _progress_hint: Label = $SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/BottomOverlay/ChapterRow/ProgressHint
@onready var _progress: Control = $SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/BottomOverlay/HatchedProgress
@onready var _rail_panel: PanelContainer = $SafeAreaRoot/RootColumn/MiddleRow/RailPanel
@onready var _tray_bar: PanelContainer = $SafeAreaRoot/RootColumn/TrayBar
@onready var _parts_tray: HBoxContainer = $SafeAreaRoot/RootColumn/TrayBar/PartsTray
@onready var _ai_drawer: Control = $AiChatDrawer
@onready var _settings_modal: Control = $SettingsModal

var _mounted_node: Node = null
var _leaving_to_home: bool = false
var _hint_timer: Timer = null


func _ready() -> void:
	_hint_timer = Timer.new()
	_hint_timer.one_shot = true
	_hint_timer.wait_time = 3.2
	_hint_timer.timeout.connect(_hide_hint_toast)
	add_child(_hint_timer)
	_connect_signals()
	ThemeManager.apply_to_control(self)
	apply_theme()
	var saved_collapsed: bool = bool(AppStore.get_setting("rail_collapsed", false))
	set_rail_collapsed(saved_collapsed, false)
	_sync_from_router()
	_mount_current_module()


func _connect_signals() -> void:
	ThemeManager.theme_changed.connect(_on_theme_changed)
	AppRouter.route_changed.connect(_on_route_changed)
	if _breadcrumb_bar != null:
		_breadcrumb_bar.connect("breadcrumb_clicked", _on_breadcrumb_clicked)
		_breadcrumb_bar.connect("back_pressed", _on_back_pressed)
	if _ai_btn != null:
		_ai_btn.pressed.connect(_on_ai_btn_pressed)
	if _settings_btn != null:
		_settings_btn.pressed.connect(_on_settings_pressed)
	if _rail_toggle_btn != null:
		_rail_toggle_btn.pressed.connect(_on_rail_toggle_pressed)
	if _rail_panel != null:
		_rail_panel.connect("item_selected", _on_rail_item_selected)
		_rail_panel.connect("hint_requested", _on_hint_requested)
	if _parts_tray != null:
		_parts_tray.connect("slot_selected", _on_tray_slot_selected)
	if _progress != null:
		_progress.connect("progress_scrubbed", _on_progress_scrubbed)
	if _ai_drawer != null:
		_ai_drawer.connect("message_submitted", _on_ai_message_submitted)


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_back"):
		_on_back_pressed()
		get_viewport().set_input_as_handled()


func _on_theme_changed(_id: String) -> void:
	ThemeManager.apply_to_control(self)
	apply_theme()


func apply_theme() -> void:
	var tk: Dictionary = ThemeManager.tokens()
	if _bg != null:
		_bg.color = tk["bg"] as Color
	if _ai_btn != null:
		UIKit.style_button(_ai_btn, "ghost", tk)
	if _settings_btn != null:
		UIKit.style_button(_settings_btn, "ghost", tk)
	if _rail_toggle_btn != null:
		UIKit.style_button(_rail_toggle_btn, "ghost", tk)
	if _tray_bar != null:
		var tb := UIKit.make_style("panel", tk) as StyleBoxFlat
		tb.bg_color = tk["glass_surface"] as Color
		tb.set_corner_radius_all(20)
		tb.shadow_color = tk["shadow_soft"] as Color
		tb.shadow_size = 16
		tb.shadow_offset = Vector2(0, 4)
		tb.content_margin_left = 14
		tb.content_margin_right = 12
		tb.content_margin_top = 8
		tb.content_margin_bottom = 8
		_tray_bar.add_theme_stylebox_override("panel", tb)
	if _chapter_badge != null:
		_chapter_badge.add_theme_stylebox_override("panel", UIKit.make_style("pill_accent", tk))
	if _chapter_lbl != null:
		_chapter_lbl.add_theme_color_override("font_color", tk["accent"] as Color)
	if _progress_hint != null:
		_progress_hint.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	if _hint_toast != null:
		_hint_toast.add_theme_stylebox_override("panel", UIKit.make_style("tooltip", tk))
	if _hint_toast_lbl != null:
		_hint_toast_lbl.add_theme_color_override("font_color", tk["ink"] as Color)


func mount_content(scene_path: String) -> Node:
	if _content_host == null:
		return null
	if _mounted_node != null and is_instance_valid(_mounted_node):
		if _mounted_node.has_method("unbind_shell"):
			_mounted_node.call("unbind_shell")
		_content_host.remove_child(_mounted_node)
		_mounted_node.queue_free()
		_mounted_node = null
	if not ResourceLoader.exists(scene_path):
		return null
	var packed := load(scene_path) as PackedScene
	if packed == null:
		return null
	var inst: Node = packed.instantiate()
	if inst != null:
		_content_host.add_child(inst)
		_mounted_node = inst
	return _mounted_node


func set_breadcrumbs(items: Array[Dictionary]) -> void:
	if _breadcrumb_bar != null and _breadcrumb_bar.has_method("set_breadcrumbs"):
		_breadcrumb_bar.call("set_breadcrumbs", items)


func set_rail_items(items: Array[Dictionary], active_id: String = "") -> void:
	if _rail_panel != null and _rail_panel.has_method("set_items"):
		_rail_panel.call("set_items", items, active_id)


func set_rail_collapsed(collapsed: bool, animate: bool = true) -> void:
	if _rail_panel != null and _rail_panel.has_method("set_collapsed"):
		_rail_panel.call("set_collapsed", collapsed, animate)
	if _rail_toggle_btn != null:
		_rail_toggle_btn.text = "←" if collapsed else "→"
		_rail_toggle_btn.tooltip_text = "展开列表" if collapsed else "折叠列表"


func set_tray_items(items: Array[Dictionary], selected_id: String = "") -> void:
	if _parts_tray != null and _parts_tray.has_method("set_items"):
		_parts_tray.call("set_items", items, selected_id)
	set_tray_visible(not items.is_empty())


func set_tray_visible(visible_flag: bool) -> void:
	if _tray_bar != null:
		_tray_bar.visible = visible_flag


func set_progress(value: float, hint_text: String, chapter_text: String, scrubbable: bool = false) -> void:
	if _progress != null:
		_progress.set("scrubbable", scrubbable)
		_progress.set("value", clampf(value, 0.0, 1.0))
	if _progress_hint != null:
		_progress_hint.text = hint_text
	if _chapter_lbl != null:
		_chapter_lbl.text = chapter_text


func show_narrator(persona_data: Dictionary, text: String, is_offline: bool) -> void:
	if _narrator != null and _narrator.has_method("show_content"):
		_narrator.call("show_content", persona_data, text, is_offline)


func open_narrator_for_target(target_id: String) -> void:
	if _narrator != null and _narrator.has_method("open_for_target"):
		_narrator.call("open_for_target", target_id)


func open_narrator_overview(module_id: String) -> void:
	if _narrator != null and _narrator.has_method("open_overview"):
		_narrator.call("open_overview", module_id)


func update_narrator_target(target_id: String) -> void:
	if _narrator != null and _narrator.has_method("set_target"):
		_narrator.call("set_target", target_id)


func hide_narrator() -> void:
	if _narrator != null and _narrator.has_method("close"):
		_narrator.call("close")


func open_ai_drawer(prefill: String = "") -> void:
	if _ai_drawer != null and _ai_drawer.has_method("open_drawer"):
		_ai_drawer.call("open_drawer", prefill)


func show_hint_toast(text: String) -> void:
	if _hint_toast == null or _hint_toast_lbl == null:
		return
	_hint_toast_lbl.text = text
	_hint_toast.visible = true
	if _hint_timer != null and is_inside_tree():
		_hint_timer.start()


func _hide_hint_toast() -> void:
	if _hint_toast != null:
		_hint_toast.visible = false


func _mount_current_module() -> void:
	var mid: String = AppRouter.current_module()
	if mid == "":
		return
	var safe_area := get_node_or_null("SafeAreaRoot")
	if safe_area != null:
		safe_area.set("avoid_virtual_keyboard", mid == "pseudocode")
		if safe_area.has_method("refresh"):
			safe_area.call("refresh")
	var scene_path: String = String(MODULE_SCENES.get(mid, ""))
	if scene_path != "" and ResourceLoader.exists(scene_path):
		var child: Node = mount_content(scene_path)
		if child != null and child.has_method("bind_shell"):
			child.call("bind_shell", self)
		return
	# 模块场景未挂载时的清爽默认占位状态
	var ch_names := {"hardware": "硬件 · 学习", "software": "软件 · 计算机系统", "pseudocode": "编程 · 实验"}
	set_progress(0.0, "提示：按右侧步骤操作推进进度", String(ch_names.get(mid, "工作区")), false)


func _sync_from_router() -> void:
	set_breadcrumbs(AppRouter.get_breadcrumbs())


func _on_route_changed(route_stack: Array[Dictionary]) -> void:
	_sync_from_router()
	if route_stack.is_empty() and not _leaving_to_home and is_inside_tree():
		_leaving_to_home = true
		call_deferred("_go_home")


func _go_home() -> void:
	if is_inside_tree():
		get_tree().change_scene_to_file(HOME_SCENE)


func _on_breadcrumb_clicked(depth: int) -> void:
	AppRouter.pop_to_depth(depth)


func _on_back_pressed() -> void:
	AppRouter.back()


func _on_ai_btn_pressed() -> void:
	AudioManager.play_click()
	UIKit.animate_press(_ai_btn)
	if _ai_drawer != null and _ai_drawer.has_method("is_open") and bool(_ai_drawer.call("is_open")):
		_ai_drawer.call("close_drawer")
	else:
		open_ai_drawer("")


func _on_settings_pressed() -> void:
	AudioManager.play_click()
	UIKit.animate_press(_settings_btn)
	if _settings_modal != null and _settings_modal.has_method("open_modal"):
		_settings_modal.call("open_modal")


func _on_rail_toggle_pressed() -> void:
	AudioManager.play_click()
	UIKit.animate_press(_rail_toggle_btn)
	var cur: bool = bool(_rail_panel.call("is_collapsed")) if (_rail_panel != null and _rail_panel.has_method("is_collapsed")) else false
	set_rail_collapsed(not cur, true)


func _on_rail_item_selected(item_id: String) -> void:
	rail_item_selected.emit(item_id)


func _on_hint_requested() -> void:
	show_hint_toast("提示：点击舞台中的高亮区域或顶部讲解查看原理，操作需亲手完成。")
	hint_requested.emit()


func _on_tray_slot_selected(slot_index: int, item_data: Dictionary) -> void:
	tray_slot_selected.emit(slot_index, item_data)


func _on_progress_scrubbed(new_value: float) -> void:
	progress_scrubbed.emit(new_value)


func _on_ai_message_submitted(prompt_text: String) -> void:
	ai_chat_requested.emit(prompt_text)
