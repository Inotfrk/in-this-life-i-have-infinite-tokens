# 03｜交互学习平台与运行框架 — Godot 4.6 Agent 直接执行方案

> **启动状态**：**Phase 1 基石（Day 1 最优先冻结 `res://core/contracts/` 与 `project.godot`）**。  
> **前置阅读**：必须先读同目录 [00-总控架构与技术路线总纲.md](00-总控架构与技术路线总纲.md) 第 3、4、5 节。  
> **职责边界**：本 Agent 负责初始化 Godot 4.6 工程、落地 8 个核心契约文件、6 个全局 `Autoload` 服务、原生 iPadOS 安全区与软键盘避让组件、防旁路守门人 `ModuleContainer`、双轨 `PluginRegistry`、9.13 四套原创主题皮肤、本地学习看板、`AIService` 大模型客户端以及平台主壳 `AppShell`；**不负责编写 01/02/04 课程内部业务逻辑**，Phase 1 先以 `mock_course_page` 与 `negative_static_test_page` 独立跑通全部契约验收，再联调 `01` 与 `04`。

---

## 1. Agent 任务卡与文件所有权边界

| 属性 | 约定 |
| --- | --- |
| **引擎与语言** | Godot 4.6，纯 GDScript 2.0（严格静态类型，`class_name`、`Array[T]`、`Dictionary[K,V]`、typed signals） |
| **独占可写目录** | `project.godot`、`.gitignore`、`res://core/`、`res://app/`、`res://plugins/themes/`、`res://plugins/pages/`、`res://tests/unit/core/`、`res://plugins/courses/software_sim/plugin_manifest.json`（Phase 1 占位） |
| **只读参考目录** | `res://plugins/courses/hardware_sim/`、`res://plugins/courses/pseudocode_wizard/`（只读其 `plugin_manifest.json` 注册，严禁修改其内部源码） |
| **关键安全边界** | 外部 `.pck` 挂载硬锁 `replace_files = false` 且仅扫描 `res://plugins_ext/`；严禁加载或覆盖 `res://core/` 与 `res://app/`；严禁硬编码 API Key；S4 看板数据零联网上报 |

---

## 2. 可直接落盘的 `project.godot` 与 `.gitignore`

### 2.1 `project.godot`

```ini
; Engine configuration file.
; It's best edited using the editor UI and not directly,
; since the parameters that go here are not all obvious.
;
; Format:
;   [section] ; section goes between []
;   param=value ; assign values to parameters

config_version=5

[application]

config/name="装机学堂 (暂定名)"
config/version="0.1.0"
run/main_scene="res://app/app_shell.tscn"
config/features=PackedStringArray("4.6", "Mobile")
config/icon="res://plugins/themes/theme_mascot_default/icon_placeholder.svg"

[autoload]

I18nManager="*res://core/services/i18n_manager.gd"
AudioService="*res://core/services/audio_service.gd"
ThemeManager="*res://core/services/theme_manager.gd"
LearningStore="*res://core/services/learning_store.gd"
AIService="*res://core/services/ai_service.gd"
PluginRegistry="*res://core/services/plugin_registry.gd"

[display]

window/size/viewport_width=1366
window/size/viewport_height=1024
window/size/resizable=true
window/handheld/orientation=6
window/stretch/mode="canvas_items"
window/stretch/aspect="expand"

[gui]

common/drop_mouse_on_gui_input_disabled=true

[input]

ui_confirm_action={
"deadzone": 0.5,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":0,"physical_keycode":4194309,"key_label":0,"unicode":0,"location":0,"echo":false,"script":null)
, Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":0,"physical_keycode":32,"key_label":0,"unicode":32,"location":0,"echo":false,"script":null)
]
}

[input_devices]

pointing/emulate_touch_from_mouse=true

[rendering]

renderer/rendering_method="mobile"
renderer/rendering_method.mobile="mobile"
textures/vram_compression/import_etc2_astc=true
```

> **配置说明**：
> - `window/handheld/orientation=6`（Sensor）允许 iPadOS 动态横竖屏旋转。
> - `viewport_width=1366`、`viewport_height=1024` 对应标准 iPad 4:3 基准逻辑像素；配合 `canvas_items` + `expand` 与 `SafeAreaContainer`，在 16:9 电脑桌面与各类 iPad 屏幕均不变形不黑边，且保证 `64x64` 逻辑控件在物理屏上 `>= 44x44 pt`。
> - `emulate_touch_from_mouse=true` 让 Windows 调试时鼠标左键等效单指点按。

### 2.2 `.gitignore`

```gitignore
.godot/
build/
*.ipa
*.mobileprovision
*.key
ai_config.json
user_local/
docs/qa/latest_docker_report.md
```

### 2.3 极简占位图标 `res://plugins/themes/theme_mascot_default/icon_placeholder.svg`（防止 `--headless --quit` 报资源缺失）

```xml
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <rect x="8" y="8" width="112" height="112" rx="20" fill="#1D4ED8" stroke="#0F172A" stroke-width="6"/>
  <path d="M24 36 H44 M84 36 H104 M24 92 H44 M84 92 H104" stroke="#93C5FD" stroke-width="4" stroke-linecap="round"/>
  <circle cx="48" cy="54" r="8" fill="#FFFFFF"/>
  <circle cx="80" cy="54" r="8" fill="#FFFFFF"/>
  <path d="M42 76 Q64 96 86 76" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>
</svg>
```

---

## 3. 冻结的核心契约完整代码（`res://core/contracts/*.gd`）

> 所有文件均使用严格静态类型 GDScript 2.0，可直接写入磁盘并通过 `godot --headless --quit` 校验。

### 3.1 `res://core/contracts/action_payload.gd`

```gdscript
class_name ActionPayload
extends RefCounted

const SOURCE_TOUCH: StringName = &"touch"
const SOURCE_MOUSE: StringName = &"mouse"
const SOURCE_KEYBOARD: StringName = &"keyboard"

var action_id: StringName = &""
var target_id: StringName = &""
var slot_id: StringName = &""
var params: Dictionary = {}
var input_source: StringName = SOURCE_TOUCH

func _init(
	p_action: StringName = &"",
	p_target: StringName = &"",
	p_slot: StringName = &"",
	p_params: Dictionary = {},
	p_source: StringName = SOURCE_TOUCH
) -> void:
	action_id = p_action
	target_id = p_target
	slot_id = p_slot
	params = p_params.duplicate(true)
	if p_source == SOURCE_TOUCH or p_source == SOURCE_MOUSE or p_source == SOURCE_KEYBOARD:
		input_source = p_source
	else:
		input_source = SOURCE_TOUCH

func to_dict() -> Dictionary:
	return {
		"action_id": String(action_id),
		"target_id": String(target_id),
		"slot_id": String(slot_id),
		"params": params.duplicate(true),
		"input_source": String(input_source)
	}
```

### 3.2 `res://core/contracts/action_result.gd`

```gdscript
class_name ActionResult
extends RefCounted

var ok: bool = false
var error_code: StringName = &""
var message_key: String = ""
var message_fallback: String = ""
var state_mutated: bool = false
var next_step_hint_key: String = ""

static func success(
	msg_key: String,
	msg_fallback: String,
	mutated: bool = true,
	next_hint_key: String = ""
) -> ActionResult:
	var r := ActionResult.new()
	r.ok = true
	r.error_code = &""
	r.message_key = msg_key
	r.message_fallback = msg_fallback
	r.state_mutated = mutated
	r.next_step_hint_key = next_hint_key
	return r

static func fail(code: StringName, msg_key: String, msg_fallback: String) -> ActionResult:
	var r := ActionResult.new()
	r.ok = false
	r.error_code = code
	r.message_key = msg_key
	r.message_fallback = msg_fallback
	r.state_mutated = false
	r.next_step_hint_key = ""
	return r
```

### 3.3 `res://core/contracts/completion_snapshot.gd`

```gdscript
class_name CompletionSnapshot
extends RefCounted

var is_completed: bool = false
var completed_steps: Array[StringName] = []
var total_required_steps: int = 0
var verified_by_sim_state: bool = true
var bypass_blocked_count: int = 0

func to_dict() -> Dictionary:
	var step_strs: Array[String] = []
	for s: StringName in completed_steps:
		step_strs.append(String(s))
	return {
		"is_completed": is_completed,
		"completed_steps": step_strs,
		"total_required_steps": total_required_steps,
		"verified_by_sim_state": verified_by_sim_state,
		"bypass_blocked_count": bypass_blocked_count
	}
```

### 3.4 `res://core/contracts/feedback_event.gd`

```gdscript
class_name FeedbackEvent
extends RefCounted

enum Severity { INFO, SUCCESS, WARNING, ERROR }

var severity: Severity = Severity.INFO
var icon_id: StringName = &"info"
var message_key: String = ""
var message_fallback: String = ""
var mascot_expression: StringName = &"neutral" # &"neutral" | &"happy" | &"confused" | &"alarm" | &"thinking"
var sfx_id: StringName = &""

static func make(
	p_sev: Severity,
	p_icon: StringName,
	p_key: String,
	p_fallback: String,
	p_expr: StringName = &"neutral",
	p_sfx: StringName = &""
) -> FeedbackEvent:
	var evt := FeedbackEvent.new()
	evt.severity = p_sev
	evt.icon_id = p_icon
	evt.message_key = p_key
	evt.message_fallback = p_fallback
	evt.mascot_expression = p_expr
	evt.sfx_id = p_sfx
	return evt
```

### 3.5 `res://core/contracts/interaction_step_decl.gd`

```gdscript
class_name InteractionStepDecl
extends RefCounted

var step_id: StringName = &""
var stage: StringName = &""
var title_key: String = ""
var action_type: StringName = &""
var mutates_state: bool = false

static func from_dict(d: Dictionary) -> InteractionStepDecl:
	var decl := InteractionStepDecl.new()
	decl.step_id = StringName(str(d.get("step_id", "")))
	decl.stage = StringName(str(d.get("stage", "")))
	decl.title_key = str(d.get("title_key", ""))
	decl.action_type = StringName(str(d.get("action_type", "")))
	decl.mutates_state = bool(d.get("mutates_state", false))
	return decl

func is_valid_interactive_step() -> bool:
	return step_id != &"" and action_type != &"" and mutates_state

func to_dict() -> Dictionary:
	return {
		"step_id": String(step_id),
		"stage": String(stage),
		"title_key": title_key,
		"action_type": String(action_type),
		"mutates_state": mutates_state
	}
```

### 3.6 `res://core/contracts/plugin_manifest.gd`

```gdscript
class_name PluginManifest
extends RefCounted

enum PluginType { COURSE, PAGE, THEME }
enum BoardSection { NONE, SOFTWARE, HARDWARE, CODING }

const SUPPORTED_SCHEMA_MAJOR: String = "1"
const MIN_ALLOWED_TOUCH_PT: int = 44

var schema_version: String = "1.0.0"
var plugin_id: StringName = &""
var plugin_type: PluginType = PluginType.COURSE
var status: StringName = &"active" # &"active" | &"phase2_planned" | &"disabled"
var version: String = "1.0.0"
var board_section: BoardSection = BoardSection.NONE
var level: StringName = &"basic" # &"basic" | &"advanced" | &"all"
var entry_scene: String = ""
var theme_pack_path: String = ""
var title_key: String = ""
var summary_key: String = ""
var title_fallback: String = ""
var summary_fallback: String = ""
var supports_touch: bool = true
var supports_keyboard: bool = true
var supports_portrait: bool = true
var supports_landscape: bool = true
var min_touch_target_pt: int = 44
var render_modes: Array[String] = []
var interaction_steps: Array[InteractionStepDecl] = []
var map_pos: Vector2 = Vector2.ZERO
var is_external: bool = false
var source_dir: String = ""
var validation_errors: Array[String] = []

static func from_json_dict(raw: Dictionary, p_source_dir: String, p_is_external: bool = false) -> PluginManifest:
	var m := PluginManifest.new()
	m.source_dir = p_source_dir
	m.is_external = p_is_external
	m.schema_version = str(raw.get("schema_version", ""))
	m.plugin_id = StringName(str(raw.get("plugin_id", "")))
	m.status = StringName(str(raw.get("status", "active")))
	m.version = str(raw.get("version", ""))
	m.level = StringName(str(raw.get("level", "basic")))
	m.entry_scene = str(raw.get("entry_scene", ""))
	m.theme_pack_path = str(raw.get("theme_pack_path", ""))
	m.title_key = str(raw.get("title_key", ""))
	m.summary_key = str(raw.get("summary_key", ""))
	m.title_fallback = str(raw.get("title_fallback", ""))
	m.summary_fallback = str(raw.get("summary_fallback", ""))
	m.supports_touch = bool(raw.get("supports_touch", true))
	m.supports_keyboard = bool(raw.get("supports_keyboard", true))
	m.supports_portrait = bool(raw.get("supports_portrait", true))
	m.supports_landscape = bool(raw.get("supports_landscape", true))
	m.min_touch_target_pt = int(raw.get("min_touch_target_pt", 44))

	var type_str: String = str(raw.get("plugin_type", ""))
	match type_str:
		"course":
			m.plugin_type = PluginType.COURSE
		"page":
			m.plugin_type = PluginType.PAGE
		"theme":
			m.plugin_type = PluginType.THEME
		_:
			m.validation_errors.append("Invalid plugin_type: " + type_str)

	var sec_str: String = str(raw.get("board_section", "none"))
	match sec_str:
		"software":
			m.board_section = BoardSection.SOFTWARE
		"hardware":
			m.board_section = BoardSection.HARDWARE
		"coding":
			m.board_section = BoardSection.CODING
		"none", "":
			m.board_section = BoardSection.NONE
		_:
			m.validation_errors.append("Invalid board_section: " + sec_str)

	var raw_modes: Variant = raw.get("render_modes", [])
	if raw_modes is Array:
		for rm: Variant in raw_modes:
			m.render_modes.append(str(rm))

	var raw_steps: Variant = raw.get("interaction_steps", [])
	if raw_steps is Array:
		for item: Variant in raw_steps:
			if item is Dictionary:
				m.interaction_steps.append(InteractionStepDecl.from_dict(item))
			else:
				m.validation_errors.append("interaction_steps element must be Dictionary")

	var raw_pos: Variant = raw.get("map_pos", null)
	if raw_pos is Dictionary:
		m.map_pos = Vector2(float(raw_pos.get("x", 0.0)), float(raw_pos.get("y", 0.0)))

	m._validate_fields()
	return m

func _validate_fields() -> void:
	var parts: PackedStringArray = schema_version.split(".")
	if parts.size() < 1 or parts[0] != SUPPORTED_SCHEMA_MAJOR:
		validation_errors.append("Unsupported schema_version: " + schema_version)

	var id_str: String = String(plugin_id)
	if id_str.is_empty() or id_str.contains("..") or id_str.contains("/") or id_str.contains("\\"):
		validation_errors.append("Invalid plugin_id: " + id_str)

	if version.is_empty():
		validation_errors.append("Missing version")

	if status != &"active" and status != &"phase2_planned" and status != &"disabled":
		validation_errors.append("Invalid status: " + String(status))

	if level != &"basic" and level != &"advanced" and level != &"all":
		validation_errors.append("Invalid level: " + String(level))

	if plugin_type == PluginType.THEME:
		if not _is_safe_plugin_res_path(theme_pack_path, ".tres"):
			validation_errors.append("Unsafe or missing theme_pack_path: " + theme_pack_path)
	else:
		if not _is_safe_plugin_res_path(entry_scene, ".tscn"):
			validation_errors.append("Unsafe or missing entry_scene: " + entry_scene)

	if plugin_type == PluginType.COURSE:
		if board_section == BoardSection.NONE:
			validation_errors.append("Course plugin must declare board_section")
		if min_touch_target_pt < MIN_ALLOWED_TOUCH_PT:
			validation_errors.append("min_touch_target_pt must be >= 44")
		if not supports_touch or not supports_keyboard:
			validation_errors.append("Course plugin must support both touch and keyboard")

func _is_safe_plugin_res_path(p: String, required_ext: String) -> bool:
	if p.is_empty() or p.contains(".."):
		return false
	if p.begins_with("res://core/") or p.begins_with("res://app/"):
		return false
	var allowed_prefix: bool = p.begins_with("res://plugins_ext/") if is_external else (p.begins_with("res://plugins/") or p.begins_with("res://plugins_ext/"))
	return allowed_prefix and p.ends_with(required_ext)

func is_valid() -> bool:
	return validation_errors.is_empty()

func has_valid_strong_interaction() -> bool:
	if interaction_steps.is_empty():
		return false
	for decl: InteractionStepDecl in interaction_steps:
		if decl.is_valid_interactive_step():
			return true
	return false

func is_playable_course() -> bool:
	return is_valid() and plugin_type == PluginType.COURSE and status == &"active" and has_valid_strong_interaction()
```

### 3.7 `res://core/contracts/course_module_base.gd`

```gdscript
class_name CourseModuleBase
extends Control

signal state_changed(snapshot: Dictionary)
signal feedback_emitted(event: FeedbackEvent)
signal completion_updated(snapshot: CompletionSnapshot)
signal navigation_requested(route: String)

var module_context: Dictionary = {}
var bypass_blocked_count: int = 0

func get_interaction_steps() -> Array[Dictionary]:
	push_error("CourseModuleBase.get_interaction_steps() must be overridden")
	return []

func mount_module(context: Dictionary) -> void:
	module_context = context.duplicate(true)

func dispatch_action(_payload: ActionPayload) -> ActionResult:
	return ActionResult.fail(&"NOT_IMPLEMENTED", "core.err.not_implemented", "未实现动作分发")

func reset_module() -> void:
	pass

func unmount_module() -> void:
	pass

func get_completion_snapshot() -> CompletionSnapshot:
	return CompletionSnapshot.new()

func get_state_snapshot() -> Dictionary:
	return {}

func restore_state_snapshot(_snapshot: Dictionary) -> void:
	pass
```

### 3.8 `res://core/contracts/theme_pack_resource.gd`

```gdscript
class_name ThemePackResource
extends Resource

@export var theme_id: StringName = &"theme_mascot_default"
@export var display_name_key: String = ""
@export var display_name_fallback: String = ""
@export var is_high_contrast: bool = false
@export var godot_theme: Theme
@export var tokens: Dictionary = {}
@export var mascot_textures: Dictionary = {}
@export var logo_texture: Texture2D

func get_token_color(token_name: StringName, fallback: Color = Color.WHITE) -> Color:
	var key_str: String = String(token_name)
	if tokens.has(token_name):
		var v: Variant = tokens[token_name]
		if v is Color:
			return v
		if v is String:
			return Color.html(v)
	if tokens.has(key_str):
		var v2: Variant = tokens[key_str]
		if v2 is Color:
			return v2
		if v2 is String:
			return Color.html(v2)
	return fallback
```

---

## 4. 强交互防旁路守门人 `ModuleContainer.gd` 与核心 UI 组件

### 4.1 `res://core/ui_components/touch_target_button.gd`（`>= 64x64` 逻辑热区 + 全键盘焦点框）

```gdscript
class_name TouchTargetButton
extends Button

@export var min_logical_size: Vector2 = Vector2(64.0, 64.0)

func _ready() -> void:
	custom_minimum_size = Vector2(
		maxf(custom_minimum_size.x, min_logical_size.x),
		maxf(custom_minimum_size.y, min_logical_size.y)
	)
	focus_mode = Control.FOCUS_ALL
	mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	var tm: Node = get_node_or_null("/root/ThemeManager")
	if tm != null and tm.has_signal(&"theme_changed"):
		tm.connect(&"theme_changed", _on_theme_updated)
	_apply_focus_style()

func _on_theme_updated(_theme_id: StringName) -> void:
	_apply_focus_style()

func _apply_focus_style() -> void:
	var focus_sb := StyleBoxFlat.new()
	focus_sb.draw_center = false
	focus_sb.border_width_left = 4
	focus_sb.border_width_top = 4
	focus_sb.border_width_right = 4
	focus_sb.border_width_bottom = 4
	var tm: Node = get_node_or_null("/root/ThemeManager")
	var ring_col: Color = Color("#005FCC")
	if tm != null and tm.has_method(&"get_token_color"):
		ring_col = tm.call(&"get_token_color", &"focus_ring", Color("#005FCC")) as Color
	focus_sb.border_color = ring_col
	focus_sb.set_corner_radius_all(16)
	add_theme_stylebox_override("focus", focus_sb)
```

### 4.2 `res://core/ui_components/dual_channel_banner.gd`（图标 + 文字双通道反馈）

```gdscript
class_name DualChannelBanner
extends PanelContainer

const ICON_MAP: Dictionary = {
	&"info": "[i]",
	&"success": "[OK]",
	&"warning": "[!]",
	&"error": "[X]"
}

var _icon_label: Label
var _text_label: Label

func _init() -> void:
	custom_minimum_size = Vector2(0.0, 56.0)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	add_child(row)

	_icon_label = Label.new()
	_icon_label.custom_minimum_size = Vector2(44.0, 44.0)
	_icon_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_icon_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(_icon_label)

	_text_label = Label.new()
	_text_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_text_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_text_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(_text_label)

func show_feedback(evt: FeedbackEvent) -> void:
	var icon_glyph: String = str(ICON_MAP.get(evt.icon_id, "[*]"))
	_icon_label.text = icon_glyph
	var i18n: Node = get_node_or_null("/root/I18nManager")
	if i18n != null and i18n.has_method(&"tr_key"):
		_text_label.text = str(i18n.call(&"tr_key", evt.message_key, evt.message_fallback))
	else:
		_text_label.text = evt.message_fallback if not evt.message_fallback.is_empty() else evt.message_key

	var bg_token: StringName = &"bg_surface"
	match evt.severity:
		FeedbackEvent.Severity.SUCCESS:
			bg_token = &"state_success"
		FeedbackEvent.Severity.WARNING:
			bg_token = &"state_warning"
		FeedbackEvent.Severity.ERROR:
			bg_token = &"state_error"
		_:
			bg_token = &"bg_surface"

	var tm: Node = get_node_or_null("/root/ThemeManager")
	var bg_col: Color = Color("#EEF3FA")
	var border_col: Color = Color("#1E293B")
	if tm != null and tm.has_method(&"get_token_color"):
		bg_col = tm.call(&"get_token_color", bg_token, bg_col) as Color
		border_col = tm.call(&"get_token_color", &"border_strong", border_col) as Color

	var sb := StyleBoxFlat.new()
	sb.bg_color = bg_col
	sb.border_color = border_col
	sb.set_border_width_all(3)
	sb.set_corner_radius_all(14)
	sb.set_content_margin_all(10)
	add_theme_stylebox_override("panel", sb)
```

### 4.3 `res://app/module_container.gd`（强交互守门人 + 旋转状态保真 + J2 陪练观察）

```gdscript
class_name ModuleContainer
extends Control

signal module_exited(plugin_id: StringName)
signal gatekeeper_rejected(plugin_id: StringName, reason_code: StringName)

const FORBIDDEN_BYPASS_ACTIONS: Array[StringName] = [
	&"skip",
	&"force_complete",
	&"auto_solve",
	&"finish_by_quiz"
]

var _current_manifest: PluginManifest
var _active_module: CourseModuleBase
var _banner: DualChannelBanner
var _breadcrumb_label: Label
var _back_btn: TouchTargetButton
var _stage_host: Control
var _coach_hint_panel: PanelContainer
var _coach_hint_label: Label

var _step_entered_unix: float = 0.0
var _consecutive_error_count: int = 0
var _last_error_target: StringName = &""
var _bypass_blocked_total: int = 0
var _cached_state_snapshot: Dictionary = {}
var _chrome_ready: bool = false

func _ready() -> void:
	_ensure_chrome_ready()
	var tm: Node = get_node_or_null("/root/ThemeManager")
	if tm != null and tm.has_signal(&"theme_changed"):
		tm.connect(&"theme_changed", _on_theme_changed)
	var i18n: Node = get_node_or_null("/root/I18nManager")
	if i18n != null and i18n.has_signal(&"language_changed"):
		i18n.connect(&"language_changed", _on_language_changed)

func _ensure_chrome_ready() -> void:
	if _chrome_ready and _banner != null:
		return
	_build_shell_chrome()
	_chrome_ready = true

func _tr_safe(key: String, fallback: String) -> String:
	var i18n: Node = get_node_or_null("/root/I18nManager")
	if i18n != null and i18n.has_method(&"tr_key"):
		return str(i18n.call(&"tr_key", key, fallback))
	return fallback if not fallback.is_empty() else key

func _build_shell_chrome() -> void:
	var root_vbox := VBoxContainer.new()
	root_vbox.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root_vbox.add_theme_constant_override("separation", 8)
	add_child(root_vbox)

	var top_bar := HBoxContainer.new()
	top_bar.custom_minimum_size = Vector2(0.0, 64.0)
	top_bar.add_theme_constant_override("separation", 12)
	root_vbox.add_child(top_bar)

	_back_btn = TouchTargetButton.new()
	_back_btn.text = "Back"
	_back_btn.pressed.connect(close_module)
	top_bar.add_child(_back_btn)

	_breadcrumb_label = Label.new()
	_breadcrumb_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_breadcrumb_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	top_bar.add_child(_breadcrumb_label)

	_banner = DualChannelBanner.new()
	root_vbox.add_child(_banner)

	_stage_host = Control.new()
	_stage_host.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_stage_host.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	root_vbox.add_child(_stage_host)

	_coach_hint_panel = PanelContainer.new()
	_coach_hint_panel.visible = false
	_coach_hint_label = Label.new()
	_coach_hint_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_coach_hint_panel.add_child(_coach_hint_label)
	root_vbox.add_child(_coach_hint_panel)

func mount_plugin(manifest: PluginManifest) -> ActionResult:
	_ensure_chrome_ready()
	close_module()
	if manifest == null or not manifest.is_valid():
		var err_code: StringName = &"MANIFEST_INVALID"
		_show_rejection_screen(err_code, "core.err.manifest_invalid", "插件清单无效，已隔离。")
		gatekeeper_rejected.emit(&"", err_code)
		return ActionResult.fail(err_code, "core.err.manifest_invalid", "插件清单无效，已隔离。")

	_current_manifest = manifest
	_breadcrumb_label.text = _tr_safe(manifest.title_key, manifest.title_fallback)

	if manifest.status == &"phase2_planned":
		_show_rejection_screen(
			&"PHASE2_PLANNED",
			"core.msg.phase2_planned",
			"该课程处于第二阶段建设规划中，Phase 1 暂未开放游玩。"
		)
		gatekeeper_rejected.emit(manifest.plugin_id, &"PHASE2_PLANNED")
		return ActionResult.fail(&"PHASE2_PLANNED", "core.msg.phase2_planned", "第二阶段建设中")

	if not manifest.has_valid_strong_interaction():
		_show_rejection_screen(
			&"STATIC_MODULE_REJECTED",
			"core.err.static_module_rejected",
			"该模块仅展示且无模拟状态变更，不满足强交互门槛，已被平台拒绝挂载为课程。"
		)
		gatekeeper_rejected.emit(manifest.plugin_id, &"STATIC_MODULE_REJECTED")
		return ActionResult.fail(&"STATIC_MODULE_REJECTED", "core.err.static_module_rejected", "不满足强交互门槛")

	var packed: Resource = ResourceLoader.load(manifest.entry_scene)
	if packed == null or not (packed is PackedScene):
		_show_rejection_screen(&"SCENE_LOAD_FAILED", "core.err.scene_load_failed", "课程场景加载失败。")
		return ActionResult.fail(&"SCENE_LOAD_FAILED", "core.err.scene_load_failed", "课程场景加载失败")

	var instance: Node = (packed as PackedScene).instantiate()
	if not (instance is CourseModuleBase):
		if instance != null:
			instance.queue_free()
		_show_rejection_screen(&"INVALID_BASE_CLASS", "core.err.invalid_base", "课程根节点未继承 CourseModuleBase。")
		return ActionResult.fail(&"INVALID_BASE_CLASS", "core.err.invalid_base", "未继承 CourseModuleBase")

	_active_module = instance as CourseModuleBase
	var declared_steps: Array[Dictionary] = _active_module.get_interaction_steps()
	var has_runtime_mutator: bool = false
	for raw_step: Dictionary in declared_steps:
		var decl: InteractionStepDecl = InteractionStepDecl.from_dict(raw_step)
		if decl.is_valid_interactive_step():
			has_runtime_mutator = true
			break
	if not has_runtime_mutator:
		_active_module.queue_free()
		_active_module = null
		_show_rejection_screen(
			&"STATIC_MODULE_REJECTED",
			"core.err.static_module_rejected",
			"运行时交互步骤声明为空或无状态变化动作，拒绝作为可通关课程挂载。"
		)
		gatekeeper_rejected.emit(manifest.plugin_id, &"STATIC_MODULE_REJECTED")
		return ActionResult.fail(&"STATIC_MODULE_REJECTED", "core.err.static_module_rejected", "运行时强交互校验未通过")

	_active_module.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_stage_host.add_child(_active_module)
	_active_module.feedback_emitted.connect(_on_module_feedback)
	_active_module.completion_updated.connect(_on_module_completion)
	_active_module.navigation_requested.connect(_on_module_navigation)

	_step_entered_unix = Time.get_unix_time_from_system()
	_consecutive_error_count = 0
	_last_error_target = &""
	_bypass_blocked_total = 0

	var i18n_node: Node = get_node_or_null("/root/I18nManager")
	var tm_node: Node = get_node_or_null("/root/ThemeManager")
	var active_lang: String = str(i18n_node.call(&"get_language")) if (i18n_node != null and i18n_node.has_method(&"get_language")) else "zh"
	var reduce_mot: bool = bool(tm_node.get(&"reduce_motion")) if tm_node != null else false

	_active_module.mount_module({
		"plugin_id": String(manifest.plugin_id),
		"lang": active_lang,
		"reduce_motion": reduce_mot
	})
	return ActionResult.success("core.msg.module_mounted", "课程已就绪", false)

func can_mount_as_course(raw_manifest: Dictionary) -> bool:
	var manifest := PluginManifest.from_json_dict(raw_manifest, "res://plugins/", false)
	return manifest.is_playable_course()

func dispatch_action_to_module(payload: ActionPayload) -> ActionResult:
	return dispatch_to_module(payload)

func dispatch_to_module(payload: ActionPayload) -> ActionResult:
	_ensure_chrome_ready()
	if payload == null:
		return ActionResult.fail(&"INVALID_ACTION", "core.err.invalid_action", "无效动作载荷")

	# 内核级防旁路硬拦截
	if FORBIDDEN_BYPASS_ACTIONS.has(payload.action_id):
		_bypass_blocked_total += 1
		if _active_module != null:
			_active_module.bypass_blocked_count += 1
		var block_evt := FeedbackEvent.make(
			FeedbackEvent.Severity.WARNING,
			&"warning",
			"core.err.bypass_forbidden",
			"禁止跳过或自动通关，请亲手完成模拟操作！",
			&"alarm",
			&"sfx_error"
		)
		_banner.show_feedback(block_evt)
		return ActionResult.fail(&"BYPASS_FORBIDDEN", "core.err.bypass_forbidden", "禁止跳过或自动通关")

	if _active_module == null:
		return ActionResult.fail(&"NO_ACTIVE_MODULE", "core.err.no_module", "当前未挂载任何课程模块")

	var now_sec: float = Time.get_unix_time_from_system()
	var dwell_sec: float = maxf(0.0, now_sec - _step_entered_unix)
	_step_entered_unix = now_sec

	var result: ActionResult = _active_module.dispatch_action(payload)
	var mid: StringName = _current_manifest.plugin_id if _current_manifest != null else &"unknown"
	var ls: Node = get_node_or_null("/root/LearningStore")
	if ls != null and ls.has_method(&"record_step_attempt"):
		ls.call(&"record_step_attempt", mid, payload.action_id, result.ok and result.state_mutated, dwell_sec)

	# J2 AI 陪练只读观察：同一错误连错 2 次主动出线索提示（绝不替用户操作）
	if not result.ok:
		if _last_error_target == payload.target_id:
			_consecutive_error_count += 1
		else:
			_last_error_target = payload.target_id
			_consecutive_error_count = 1
		if _consecutive_error_count >= 2:
			_trigger_coach_hint(mid, payload, result)
	else:
		_consecutive_error_count = 0
		_last_error_target = &""
		_coach_hint_panel.visible = false

	return result

func _trigger_coach_hint(mid: StringName, payload: ActionPayload, result: ActionResult) -> void:
	var fallback_hint: String = _tr_safe(
		"core.coach.retry_hint",
		"提示：请对照部件或步骤说明再试一次，平台不会代你操作。"
	)
	_coach_hint_label.text = fallback_hint
	_coach_hint_panel.visible = true
	var ai: Node = get_node_or_null("/root/AIService")
	if ai == null or not ai.has_method(&"ask_assistant"):
		return
	ai.call(
		&"ask_assistant",
		&"coach_hint",
		"学习者在模块 %s 对 %s 执行 %s 连续失败，错误码 %s。给一句简短启发线索，不要直接给答案。" % [
			String(mid), String(payload.target_id), String(payload.action_id), String(result.error_code)
		],
		{"module_id": String(mid), "error_code": String(result.error_code)},
		fallback_hint,
		func(resp: String, _from_online: bool, _suggested_id: String) -> void:
			if is_instance_valid(_coach_hint_label):
				_coach_hint_label.text = resp
	)

func get_current_completion() -> CompletionSnapshot:
	if _active_module == null:
		var empty := CompletionSnapshot.new()
		empty.bypass_blocked_count = _bypass_blocked_total
		return empty
	var snap: CompletionSnapshot = _active_module.get_completion_snapshot()
	snap.bypass_blocked_count = maxi(snap.bypass_blocked_count, _bypass_blocked_total)
	return snap

func close_module() -> void:
	_ensure_chrome_ready()
	for child: Node in _stage_host.get_children():
		if child is CourseModuleBase:
			var cm := child as CourseModuleBase
			if cm.feedback_emitted.is_connected(_on_module_feedback):
				cm.feedback_emitted.disconnect(_on_module_feedback)
			if cm.completion_updated.is_connected(_on_module_completion):
				cm.completion_updated.disconnect(_on_module_completion)
			if cm.navigation_requested.is_connected(_on_module_navigation):
				cm.navigation_requested.disconnect(_on_module_navigation)
			cm.unmount_module()
		_stage_host.remove_child(child)
		child.queue_free()
	_active_module = null
	_coach_hint_panel.visible = false
	if _current_manifest != null:
		var closed_id: StringName = _current_manifest.plugin_id
		_current_manifest = null
		module_exited.emit(closed_id)

func _show_rejection_screen(code: StringName, msg_key: String, msg_fallback: String) -> void:
	var evt := FeedbackEvent.make(FeedbackEvent.Severity.WARNING, &"warning", msg_key, msg_fallback, &"confused")
	_banner.show_feedback(evt)
	var box := CenterContainer.new()
	box.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var card := VBoxContainer.new()
	card.add_theme_constant_override("separation", 16)
	var lbl := Label.new()
	lbl.text = "[%s] %s" % [String(code), _tr_safe(msg_key, msg_fallback)]
	lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	lbl.custom_minimum_size = Vector2(480.0, 0.0)
	var ret := TouchTargetButton.new()
	ret.text = _tr_safe("core.btn.back_home", "返回主页")
	ret.pressed.connect(close_module)
	card.add_child(lbl)
	card.add_child(ret)
	box.add_child(card)
	_stage_host.add_child(box)

func _on_module_feedback(evt: FeedbackEvent) -> void:
	_ensure_chrome_ready()
	_banner.show_feedback(evt)
	if evt.sfx_id != &"":
		var audio: Node = get_node_or_null("/root/AudioService")
		if audio != null and audio.has_method(&"play_sfx"):
			audio.call(&"play_sfx", evt.sfx_id)

func _on_module_completion(snap: CompletionSnapshot) -> void:
	if snap.is_completed and snap.verified_by_sim_state and _current_manifest != null:
		var ls: Node = get_node_or_null("/root/LearningStore")
		if ls != null and ls.has_method(&"record_module_completed"):
			ls.call(&"record_module_completed", _current_manifest.plugin_id)

func _on_module_navigation(route: String) -> void:
	if route == "back" or route == "home":
		close_module()

func _on_theme_changed(_theme_id: StringName) -> void:
	if _active_module != null:
		_cached_state_snapshot = _active_module.get_state_snapshot()
		_active_module.restore_state_snapshot(_cached_state_snapshot)

func _on_language_changed(_lang: String) -> void:
	if _current_manifest != null:
		_breadcrumb_label.text = _tr_safe(_current_manifest.title_key, _current_manifest.title_fallback)
```

---

## 5. 双轨插件系统（`PluginRegistry.gd`）完整实现与占位规范

### 5.1 `res://core/services/plugin_registry.gd`

```gdscript
extends Node

signal registry_reloaded()

const TRACK_A_ROOTS: Array[String] = [
	"res://plugins/courses",
	"res://plugins/pages",
	"res://plugins/themes"
]
const TRACK_B_PCK_DIR: String = "user://plugins"
const TRACK_B_RES_MOUNT_ROOT: String = "res://plugins_ext"

var _manifests: Dictionary = {} # StringName -> PluginManifest
var _diagnostics: Array[Dictionary] = []

func _ready() -> void:
	rescan_all()

func rescan_all() -> void:
	_manifests.clear()
	_diagnostics.clear()

	# 轨道 A：源码内置插件扫描
	for root_dir: String in TRACK_A_ROOTS:
		_scan_manifest_dir(root_dir, false)

	# 轨道 B：user://plugins/*.pck 热挂载（安全硬锁 replace_files = false）
	_scan_external_pck_folder(TRACK_B_PCK_DIR)
	registry_reloaded.emit()

func load_external_pck(pck_path: String) -> Dictionary:
	if pck_path.is_empty() or pck_path.contains(".."):
		return _record_pck_error(&"PCK_PATH_INVALID", pck_path, "非法插件包路径")
	if not FileAccess.file_exists(pck_path):
		return _record_pck_error(&"PCK_NOT_FOUND", pck_path, "找不到插件包文件")

	# 安全铁律：replace_files 必须为 false，严禁覆盖 res://core/ 与 res://app/
	var ok: bool = ProjectSettings.load_resource_pack(pck_path, false)
	if not ok:
		return _record_pck_error(&"PCK_MOUNT_FAILED", pck_path, "Resource pack 挂载失败")

	var before_count: int = _manifests.size()
	_scan_manifest_dir(TRACK_B_RES_MOUNT_ROOT, true)
	registry_reloaded.emit()
	return {
		"ok": true,
		"code": &"PCK_LOADED",
		"added_count": maxi(0, _manifests.size() - before_count)
	}

func _scan_external_pck_folder(dir_path: String) -> void:
	var dir := DirAccess.open(dir_path)
	if dir == null:
		return
	dir.list_dir_begin()
	var fname: String = dir.get_next()
	while fname != "":
		if not dir.current_is_dir() and fname.ends_with(".pck"):
			load_external_pck(dir_path.path_join(fname))
		fname = dir.get_next()
	dir.list_dir_end()

func _scan_manifest_dir(base_dir: String, is_ext: bool) -> void:
	var dir := DirAccess.open(base_dir)
	if dir == null:
		return
	dir.list_dir_begin()
	var entry: String = dir.get_next()
	while entry != "":
		if dir.current_is_dir() and not entry.begins_with("."):
			var sub_dir: String = base_dir.path_join(entry)
			var manifest_path: String = sub_dir.path_join("plugin_manifest.json")
			if FileAccess.file_exists(manifest_path):
				_register_manifest_file(manifest_path, sub_dir, is_ext)
		entry = dir.get_next()
	dir.list_dir_end()

func _register_manifest_file(manifest_path: String, source_dir: String, is_ext: bool) -> void:
	var text: String = FileAccess.get_file_as_string(manifest_path)
	var parsed: Variant = JSON.parse_string(text)
	if not (parsed is Dictionary):
		_diagnostics.append({
			"path": manifest_path,
			"code": &"MANIFEST_JSON_CORRUPT",
			"detail": "JSON 解析失败，已隔离"
		})
		return

	var manifest := PluginManifest.from_json_dict(parsed as Dictionary, source_dir, is_ext)
	if not manifest.is_valid():
		_diagnostics.append({
			"path": manifest_path,
			"plugin_id": String(manifest.plugin_id),
			"code": &"MANIFEST_INVALID",
			"detail": "; ".join(manifest.validation_errors)
		})
		return

	if _manifests.has(manifest.plugin_id):
		_diagnostics.append({
			"path": manifest_path,
			"plugin_id": String(manifest.plugin_id),
			"code": &"DUPLICATE_PLUGIN_ID",
			"detail": "重复插件 ID 已被隔离，保留先注册项"
		})
		return

	_manifests[manifest.plugin_id] = manifest

func _record_pck_error(code: StringName, path: String, detail: String) -> Dictionary:
	_diagnostics.append({
		"path": path,
		"code": code,
		"detail": detail
	})
	return { "ok": false, "code": code, "detail": detail }

func get_courses_by_section(section: PluginManifest.BoardSection, level_filter: StringName = &"all") -> Array[PluginManifest]:
	var out: Array[PluginManifest] = []
	for key: Variant in _manifests.keys():
		var m: PluginManifest = _manifests[key]
		if m.plugin_type != PluginManifest.PluginType.COURSE:
			continue
		if m.board_section != section:
			continue
		if level_filter != &"all" and m.level != &"all" and m.level != level_filter:
			continue
		out.append(m)
	return out

func get_pages() -> Array[PluginManifest]:
	var out: Array[PluginManifest] = []
	for key: Variant in _manifests.keys():
		var m: PluginManifest = _manifests[key]
		if m.plugin_type == PluginManifest.PluginType.PAGE:
			out.append(m)
	return out

func get_themes() -> Array[PluginManifest]:
	var out: Array[PluginManifest] = []
	for key: Variant in _manifests.keys():
		var m: PluginManifest = _manifests[key]
		if m.plugin_type == PluginManifest.PluginType.THEME:
			out.append(m)
	return out

func get_manifest(plugin_id: StringName) -> PluginManifest:
	if _manifests.has(plugin_id):
		return _manifests[plugin_id]
	return null

func get_diagnostics() -> Array[Dictionary]:
	return _diagnostics.duplicate(true)
```

### 5.2 Phase 1 专用插件清单样例（`software_sim` 占位与 `negative_static_test_page` 负例）

1. **软件课 Phase 1 占位清单**（`res://plugins/courses/software_sim/plugin_manifest.json`）：
   - `status` 严格标 `"phase2_planned"`；平台首页 `软` 入口可见卡片并标注「第二阶段建设中」，点击进入后由 `ModuleContainer` 给出明确提示与返回按钮，**绝不伪装成已通关课程**。
2. **PI9 纯展示负例测试插件**（`res://plugins/pages/negative_static_test_page/plugin_manifest.json`）：
   ```json
   {
     "schema_version": "1.0.0",
     "plugin_id": "negative_static_test_page",
     "plugin_type": "course",
     "status": "active",
     "version": "1.0.0",
     "board_section": "hardware",
     "level": "basic",
     "entry_scene": "res://plugins/pages/negative_static_test_page/negative_static_test.tscn",
     "title_key": "neg.title",
     "summary_key": "neg.summary",
     "title_fallback": "测试数据：纯展示负例页面",
     "summary_fallback": "仅含翻页按钮且无模拟状态变更，专供 PI9 守门人拦截验收。",
     "supports_touch": true,
     "supports_keyboard": true,
     "supports_portrait": true,
     "supports_landscape": true,
     "min_touch_target_pt": 44,
     "interaction_steps": [
       {
         "step_id": "neg_only_next_page",
         "stage": "view",
         "title_key": "neg.step.next",
         "action_type": "next_page",
         "mutates_state": false
       }
     ]
   }
   ```

---

## 6. 9.13 主题皮肤系统、`ThemeManager.gd` 与 WCAG 2.2 AA 对比度校检

### 6.1 4 套内置原创主题完整语义色板 Token 表（零未授权第三方商标）

| 语义 Token 名 | `theme_mascot_default`（R4 默认吉祥物卡通风） | `theme_tech_dark`（深色科技夜间主题） | `theme_high_contrast`（P1 色弱友好高对比主题） | `theme_demo_showcase`（3 分钟演示霓虹电路风） |
| --- | --- | --- | --- | --- |
| `bg_canvas` | `#F4F7FC` | `#0F172A` | `#000000` | `#0B1021` |
| `bg_surface` | `#FFFFFF` | `#1E293B` | `#141414` | `#151E38` |
| `bg_elevated` | `#E8F0FE` | `#334155` | `#1F1F1F` | `#1E2B4D` |
| `accent_primary` | `#1D4ED8` | `#38BDF8` | `#FFD400` | `#00E5FF` |
| `accent_secondary` | `#EA580C` | `#FB923C` | `#56B4E9` | `#FF4ECD` |
| `state_success` | `#15803D` | `#22C55E` | `#009E73` | `#10B981` |
| `state_warning` | `#B45309` | `#FACC15` | `#E69F00` | `#F59E0B` |
| `state_error` | `#B91C1C` | `#F87171` | `#D55E00` | `#FF4D6D` |
| `text_primary` | `#0F172A` | `#F8FAFC` | `#FFFFFF` | `#F1F5F9` |
| `text_secondary` | `#334155` | `#CBD5E1` | `#E5E5E5` | `#94A3B8` |
| `border_strong` | `#1E293B` | `#94A3B8` | `#FFFFFF` | `#00E5FF` |
| `focus_ring` | `#005FCC` | `#FACC15` | `#FFFF00` | `#FF4ECD` |

> **版权与合规声明**：4 套主题全部采用原创几何色板、程序化电路纹理与 R1–R4 原创「方脑袋机箱小人 + 电路板笑脸」矢量绘制；严禁预置 DeepSeek / ROG / Apple / Microsoft 等未授权商标。

### 6.2 `res://core/services/theme_manager.gd`（热切换 + WCAG 2.2 AA 校检公式 + P1 开关）

```gdscript
extends Node

signal theme_changed(theme_id: StringName)
signal accessibility_changed(prefs: Dictionary)

const DEFAULT_THEME_ID: StringName = &"theme_mascot_default"
const HIGH_CONTRAST_THEME_ID: StringName = &"theme_high_contrast"
const WCAG_AA_NORMAL_TEXT_RATIO: float = 4.5
const WCAG_AA_UI_RATIO: float = 3.0

var active_theme_id: StringName = DEFAULT_THEME_ID
var reduce_motion: bool = false
var font_scale: float = 1.0 # 1.0 | 1.25 | 1.5
var high_contrast_enabled: bool = false

var _packs: Dictionary = {} # StringName -> ThemePackResource
var _last_saved_non_hc_theme_id: StringName = DEFAULT_THEME_ID

func _ready() -> void:
	_register_builtin_themes()
	apply_theme(DEFAULT_THEME_ID)

func _register_builtin_themes() -> void:
	_packs[&"theme_mascot_default"] = _make_pack(
		&"theme_mascot_default", "theme.mascot_default", "机箱小人默认主题", false,
		{
			"bg_canvas": "#F4F7FC", "bg_surface": "#FFFFFF", "bg_elevated": "#E8F0FE",
			"accent_primary": "#1D4ED8", "accent_secondary": "#EA580C",
			"state_success": "#15803D", "state_warning": "#B45309", "state_error": "#B91C1C",
			"text_primary": "#0F172A", "text_secondary": "#334155",
			"border_strong": "#1E293B", "focus_ring": "#005FCC"
		}
	)
	_packs[&"theme_tech_dark"] = _make_pack(
		&"theme_tech_dark", "theme.tech_dark", "深色科技主题", false,
		{
			"bg_canvas": "#0F172A", "bg_surface": "#1E293B", "bg_elevated": "#334155",
			"accent_primary": "#38BDF8", "accent_secondary": "#FB923C",
			"state_success": "#22C55E", "state_warning": "#FACC15", "state_error": "#F87171",
			"text_primary": "#F8FAFC", "text_secondary": "#CBD5E1",
			"border_strong": "#94A3B8", "focus_ring": "#FACC15"
		}
	)
	_packs[&"theme_high_contrast"] = _make_pack(
		&"theme_high_contrast", "theme.high_contrast", "高对比无障碍主题", true,
		{
			"bg_canvas": "#000000", "bg_surface": "#141414", "bg_elevated": "#1F1F1F",
			"accent_primary": "#FFD400", "accent_secondary": "#56B4E9",
			"state_success": "#009E73", "state_warning": "#E69F00", "state_error": "#D55E00",
			"text_primary": "#FFFFFF", "text_secondary": "#E5E5E5",
			"border_strong": "#FFFFFF", "focus_ring": "#FFFF00"
		}
	)
	_packs[&"theme_demo_showcase"] = _make_pack(
		&"theme_demo_showcase", "theme.demo_showcase", "霓虹电路演示主题", false,
		{
			"bg_canvas": "#0B1021", "bg_surface": "#151E38", "bg_elevated": "#1E2B4D",
			"accent_primary": "#00E5FF", "accent_secondary": "#FF4ECD",
			"state_success": "#10B981", "state_warning": "#F59E0B", "state_error": "#FF4D6D",
			"text_primary": "#F1F5F9", "text_secondary": "#94A3B8",
			"border_strong": "#00E5FF", "focus_ring": "#FF4ECD"
		}
	)

func _make_pack(
	p_id: StringName,
	p_key: String,
	p_fallback: String,
	p_hc: bool,
	p_tokens: Dictionary
) -> ThemePackResource:
	var pack := ThemePackResource.new()
	pack.theme_id = p_id
	pack.display_name_key = p_key
	pack.display_name_fallback = p_fallback
	pack.is_high_contrast = p_hc
	pack.tokens = p_tokens
	pack.godot_theme = _build_godot_theme(p_tokens)
	return pack

func _build_godot_theme(tokens: Dictionary) -> Theme:
	var t := Theme.new()
	t.default_font_size = int(round(20.0 * font_scale))
	var panel_sb := StyleBoxFlat.new()
	panel_sb.bg_color = Color.html(str(tokens["bg_surface"]))
	panel_sb.border_color = Color.html(str(tokens["border_strong"]))
	panel_sb.set_border_width_all(3)
	panel_sb.set_corner_radius_all(16)
	panel_sb.set_content_margin_all(12)
	t.set_stylebox("panel", "PanelContainer", panel_sb)

	var btn_normal := StyleBoxFlat.new()
	btn_normal.bg_color = Color.html(str(tokens["bg_elevated"]))
	btn_normal.border_color = Color.html(str(tokens["border_strong"]))
	btn_normal.set_border_width_all(3)
	btn_normal.set_corner_radius_all(16)
	btn_normal.set_content_margin_all(10)
	t.set_stylebox("normal", "Button", btn_normal)
	t.set_color("font_color", "Button", Color.html(str(tokens["text_primary"])))
	t.set_color("font_color", "Label", Color.html(str(tokens["text_primary"])))
	return t

func apply_theme(theme_id: StringName) -> bool:
	var target: ThemePackResource = _packs.get(theme_id, null)
	if target == null or not validate_wcag_aa(target):
		target = _packs[DEFAULT_THEME_ID]
		active_theme_id = DEFAULT_THEME_ID
	else:
		active_theme_id = theme_id
		if not target.is_high_contrast:
			_last_saved_non_hc_theme_id = theme_id

	target.godot_theme = _build_godot_theme(target.tokens)
	var tree: SceneTree = get_tree()
	if tree != null and tree.root != null:
		tree.root.theme = target.godot_theme
	theme_changed.emit(active_theme_id)
	return active_theme_id == theme_id

func get_token_color(token_name: StringName, fallback: Color = Color.WHITE) -> Color:
	var pack: ThemePackResource = _packs.get(active_theme_id, _packs.get(DEFAULT_THEME_ID, null))
	if pack == null:
		return fallback
	return pack.get_token_color(token_name, fallback)

func set_font_scale(scale: float) -> void:
	font_scale = clampf(scale, 1.0, 1.5)
	apply_theme(active_theme_id)
	_emit_a11y()

func set_reduce_motion(enabled: bool) -> void:
	reduce_motion = enabled
	_emit_a11y()

func set_high_contrast(enabled: bool) -> void:
	high_contrast_enabled = enabled
	if enabled:
		apply_theme(HIGH_CONTRAST_THEME_ID)
	else:
		apply_theme(_last_saved_non_hc_theme_id)
	_emit_a11y()

func _emit_a11y() -> void:
	accessibility_changed.emit({
		"font_scale": font_scale,
		"reduce_motion": reduce_motion,
		"high_contrast": high_contrast_enabled
	})

# --- WCAG 2.2 AA 相对亮度与对比度校检公式 ---
static func _linearize_channel(c: float) -> float:
	if c <= 0.04045:
		return c / 12.92
	return pow((c + 0.055) / 1.055, 2.4)

static func relative_luminance(col: Color) -> float:
	var r: float = _linearize_channel(col.r)
	var g: float = _linearize_channel(col.g)
	var b: float = _linearize_channel(col.b)
	return 0.2126 * r + 0.7152 * g + 0.0722 * b

static func compute_contrast_ratio(fg: Color, bg: Color) -> float:
	var l1: float = relative_luminance(fg)
	var l2: float = relative_luminance(bg)
	var lighter: float = maxf(l1, l2)
	var darker: float = minf(l1, l2)
	return (lighter + 0.05) / (darker + 0.05)

static func validate_wcag_aa(pack: ThemePackResource) -> bool:
	var bg_canvas: Color = pack.get_token_color(&"bg_canvas")
	var bg_surface: Color = pack.get_token_color(&"bg_surface")
	var text_primary: Color = pack.get_token_color(&"text_primary")
	var text_secondary: Color = pack.get_token_color(&"text_secondary")
	var border_strong: Color = pack.get_token_color(&"border_strong")

	if compute_contrast_ratio(text_primary, bg_canvas) < WCAG_AA_NORMAL_TEXT_RATIO:
		return false
	if compute_contrast_ratio(text_primary, bg_surface) < WCAG_AA_NORMAL_TEXT_RATIO:
		return false
	if compute_contrast_ratio(text_secondary, bg_surface) < WCAG_AA_NORMAL_TEXT_RATIO:
		return false
	if compute_contrast_ratio(border_strong, bg_surface) < WCAG_AA_UI_RATIO:
		return false
	return true
```

### 6.3 R1–R4 程序化吉祥物与电路板笑脸组件（零外部图片依赖即可启动）

- `res://core/ui_components/mascot_avatar.gd`（`MascotAvatar extends Control`）：使用 `_draw()` 绘制方脑袋机箱小人（带散热栅格线条、大眼睛、随 `expression: StringName` 切换 `neutral / happy / confused / alarm / thinking` 嘴型与眼睑），所有色彩从 `ThemeManager.get_token_color()` 读取，实现 9.13 R4「换皮即换色换表情」。
- `res://core/ui_components/circuit_smiley_logo.gd`（`CircuitSmileyLogo extends Control`）：使用 `_draw()` 绘制圆角电路板底板、铜箔走线节点与笑脸弧线，服务 F1 启动页、顶栏与 Q1 第 2:50–3:00 定格画面。

---

## 7. 原生 iPadOS 适配、`AudioService` 与 `AppShell.tscn` 完整布局

### 7.1 `res://core/ui_components/safe_area_container.gd`

```gdscript
class_name SafeAreaContainer
extends MarginContainer

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_apply_safe_area()
	if get_viewport() != null:
		get_viewport().size_changed.connect(_apply_safe_area)

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_SIZE_CHANGED or what == NOTIFICATION_RESIZED:
		_apply_safe_area()

func _apply_safe_area() -> void:
	var screen_size: Vector2i = DisplayServer.screen_get_size()
	var safe_rect: Rect2i = DisplayServer.get_display_safe_area()
	var win_size_i: Vector2i = DisplayServer.window_get_size()
	var vp_size: Vector2 = get_viewport_rect().size
	if win_size_i.x <= 0 or win_size_i.y <= 0 or screen_size.x <= 0:
		return

	# 将 iPadOS 原生安全区物理像素折算为 Godot canvas_items 逻辑像素
	var scale_x: float = vp_size.x / float(win_size_i.x)
	var scale_y: float = vp_size.y / float(win_size_i.y)

	var left_px: int = maxi(0, safe_rect.position.x)
	var top_px: int = maxi(0, safe_rect.position.y)
	var right_px: int = maxi(0, win_size_i.x - safe_rect.end.x)
	var bottom_px: int = maxi(0, win_size_i.y - safe_rect.end.y)

	add_theme_constant_override("margin_left", int(round(float(left_px) * scale_x)))
	add_theme_constant_override("margin_top", int(round(float(top_px) * scale_y)))
	add_theme_constant_override("margin_right", int(round(float(right_px) * scale_x)))
	add_theme_constant_override("margin_bottom", int(round(float(bottom_px) * scale_y)))
```

### 7.2 `res://core/ui_components/virtual_keyboard_avoidance.gd`

```gdscript
class_name VirtualKeyboardAvoidance
extends Control

@export var target_scroll_or_panel: Control
@export var extra_padding_vp: float = 16.0

var _base_offset_bottom: float = 0.0
var _captured_base: bool = false

func _ready() -> void:
	if target_scroll_or_panel != null:
		_base_offset_bottom = target_scroll_or_panel.offset_bottom
		_captured_base = true

func _process(_delta: float) -> void:
	if target_scroll_or_panel == null:
		return
	if not _captured_base:
		_base_offset_bottom = target_scroll_or_panel.offset_bottom
		_captured_base = true

	var kb_height_px: int = DisplayServer.virtual_keyboard_get_height()
	var win_size_i: Vector2i = DisplayServer.window_get_size()
	var vp_size: Vector2 = get_viewport_rect().size
	if win_size_i.y <= 0:
		return

	if kb_height_px <= 0:
		target_scroll_or_panel.offset_bottom = _base_offset_bottom
		return

	var kb_vp: float = float(kb_height_px) * (vp_size.y / float(win_size_i.y)) + extra_padding_vp
	target_scroll_or_panel.offset_bottom = _base_offset_bottom - kb_vp

	# 若当前焦点是 CodeEdit 或 LineEdit，确保光标行滚动进可视区
	var focused: Control = get_viewport().gui_get_focus_owner()
	if focused is CodeEdit:
		(focused as CodeEdit).center_viewport_to_caret()
```

### 7.3 `res://core/services/audio_service.gd`

```gdscript
extends Node

signal mute_changed(is_muted: bool)

var _muted: bool = false
var _sfx_player: AudioStreamPlayer
var _bgm_player: AudioStreamPlayer
var _sfx_streams: Dictionary = {} # StringName -> AudioStream
var _bgm_streams: Dictionary = {} # StringName -> AudioStream

func _ready() -> void:
	_sfx_player = AudioStreamPlayer.new()
	_bgm_player = AudioStreamPlayer.new()
	add_child(_sfx_player)
	add_child(_bgm_player)

func register_sfx(sfx_id: StringName, stream: AudioStream) -> void:
	_sfx_streams[sfx_id] = stream

func register_bgm(bgm_id: StringName, stream: AudioStream) -> void:
	_bgm_streams[bgm_id] = stream

func play_sfx(sfx_id: StringName) -> void:
	if _muted or not _sfx_streams.has(sfx_id):
		return
	var st: AudioStream = _sfx_streams[sfx_id]
	if st != null:
		_sfx_player.stream = st
		_sfx_player.play()

func play_bgm(bgm_id: StringName) -> void:
	if _muted or not _bgm_streams.has(bgm_id):
		return
	var st: AudioStream = _bgm_streams[bgm_id]
	if st != null:
		_bgm_player.stream = st
		_bgm_player.play()

func stop_bgm() -> void:
	if _bgm_player.playing:
		_bgm_player.stop()

func set_muted(muted: bool) -> void:
	_muted = muted
	if _muted:
		stop_bgm()
		if _sfx_player.playing:
			_sfx_player.stop()
	mute_changed.emit(_muted)

func is_muted() -> bool:
	return _muted
```

### 7.4 `res://app/app_shell.tscn` 完整控件属性树（对齐白板 `界面设计01-01.jpg`）

```text
AppShell (Control, script: res://app/app_shell.gd)
│  anchors_preset = PRESET_FULL_RECT (15), size_flags = EXPAND_FILL
├── SafeAreaMargin (SafeAreaContainer)
│   │  anchors_preset = PRESET_FULL_RECT
│   ├── HomeLayer (VBoxContainer)
│   │   │  separation = 16
│   │   ├── TopUtilityBar (HBoxContainer, custom_minimum_size = Vector2(0, 68), separation = 12)
│   │   │   ├── BrandRow (HBoxContainer, separation = 8)
│   │   │   │   ├── BrandLogoWidget (CircuitSmileyLogo, custom_minimum_size = Vector2(48, 48))
│   │   │   │   └── AppTitleLabel (Label: tr("core.app.title") -> "装机学堂 (暂定名)")
│   │   │   ├── LevelFilterBar (HBoxContainer, separation = 8)
│   │   │   │   ├── FilterAllBtn (TouchTargetButton, min=Vector2(76,64), toggle_mode=true, button_pressed=true)
│   │   │   │   ├── FilterBasicBtn (TouchTargetButton, min=Vector2(76,64), toggle_mode=true)
│   │   │   │   └── FilterAdvBtn (TouchTargetButton, min=Vector2(76,64), toggle_mode=true)
│   │   │   ├── Spacer (Control, size_flags_horizontal = EXPAND_FILL)
│   │   │   ├── ThemePickerBtn (TouchTargetButton, min=Vector2(110,64): "皮肤")
│   │   │   ├── LangToggleBtn (TouchTargetButton, min=Vector2(88,64): "中/EN")
│   │   │   ├── AnalyticsBtn (TouchTargetButton, min=Vector2(100,64): "看板")
│   │   │   ├── AIQABtn (TouchTargetButton, min=Vector2(100,64): "问AI")
│   │   │   └── SettingsBtn (TouchTargetButton, min=Vector2(100,64): "设置")
│   │   ├── ThreeBoardCardsRow (BoxContainer, alignment = CENTER, separation = 24)
│   │   │   │  # 横屏 vertical=false 并排三卡片；竖屏自动切换为 vertical=true 或压缩高宽
│   │   │   ├── CardSoftware (TouchTargetButton, min=Vector2(240,160), size_flags_horizontal=EXPAND_FILL)
│   │   │   │   └── 主标 "软" (font_size=48) + 副标 "软件与系统修复 (二期规划)" + 状态角标
│   │   │   ├── CardHardware (TouchTargetButton, min=Vector2(240,160), size_flags_horizontal=EXPAND_FILL)
│   │   │   │   └── 主标 "硬" (font_size=48) + 副标 "硬件认知与装机模拟" + "Phase 1 推荐"
│   │   │   └── CardCoding (TouchTargetButton, min=Vector2(240,160), size_flags_horizontal=EXPAND_FILL)
│   │   │       └── 主标 "编" (font_size=48) + 副标 "伪代码魔法师" + "Phase 1 可玩"
│   │   ├── CatalogScroll (ScrollContainer, size_flags_vertical = EXPAND_FILL)
│   │   │   └── PluginCatalogGrid (HFlowContainer, h_separation = 16, v_separation = 16)
│   │   │       └── 动态生成 PluginCard (TouchTargetButton >= 280x132, 显示标题/简介/支持触控与键盘标识/启动按钮)
│   │   └── MascotFooterStrip (PanelContainer, custom_minimum_size = Vector2(0, 88))
│   │       └── FooterHBox (HBoxContainer, separation = 16)
│   │           ├── FooterMascot (MascotAvatar, custom_minimum_size = Vector2(64, 64))
│   │           ├── MascotGreetingLabel (Label, size_flags_horizontal = EXPAND_FILL)
│   │           └── SafetyNoticeBtn (TouchTargetButton, min=Vector2(140,64): "安全与隐私声明")
│   └── ActiveModuleHost (ModuleContainer, visible = false, anchors_preset = PRESET_FULL_RECT)
├── IntroSplashOverlay (Control -> intro_splash.tscn, visible = true on cold boot unless reduce_motion)
│   ├── SplashDemoViewport (展示 01 三渲二爆炸图预览/占位动画，耗时 <= 30s)
│   └── SkipIntroBtn (TouchTargetButton, top-right, min=Vector2(132,64), text="跳过开场")
└── ModalOverlayHost (Control, visible = false, mouse_filter = STOP)
    ├── AIQAOverlay (ai_qa_overlay.tscn)
    ├── AnalyticsBoard (analytics_board.tscn)
    ├── SettingsDrawer (settings_drawer.tscn)
    └── ThemeGallery (theme_gallery.tscn)
```

- **横竖屏自适应规则（`app_shell.gd`）**：在 `_notification(NOTIFICATION_RESIZED)` 检查 `size.x >= size.y`：横屏时 `ThreeBoardCardsRow.vertical = false`；竖屏时 `ThreeBoardCardsRow.vertical = true`（确保 3 张主卡片不挤压文字且每张热区高度 `>= 96 px`），若已进入 `ActiveModuleHost` 则不销毁任何课程节点，确保旋转零状态丢失。

---

## 8. Phase 1 内置大模型客户端 `AIService.gd` 与离线剧本样例

### 8.1 `res://core/services/ai_service.gd`

```gdscript
extends Node

enum Mode { ONLINE_OPENAI, OFFLINE_SCRIPT, CIRCUIT_OPEN }

const CONFIG_PATH: String = "user://ai_config.json"
const USAGE_PATH: String = "user://ai_usage.json"
const OFFLINE_SCRIPTS_PATH: String = "res://core/data/offline_ai_scripts.json"
const HARD_MAX_TOKENS: int = 512
const DEFAULT_DAILY_LIMIT: int = 50000
const REQUEST_TIMEOUT_SEC: float = 10.0
const COOLDOWN_SEC: float = 2.0

var _mode: Mode = Mode.OFFLINE_SCRIPT
var _base_url: String = ""
var _api_key: String = ""
var _model_name: String = "gpt-4o-mini"
var _max_tokens: int = 256
var _daily_token_limit: int = DEFAULT_DAILY_LIMIT
var _enabled: bool = false

var _usage_date: String = ""
var _daily_tokens_used: int = 0
var _last_call_unix: float = 0.0
var _offline_scripts: Dictionary = {}

func _ready() -> void:
	_load_offline_scripts()
	_load_usage()
	reload_config()

func reload_config() -> void:
	_enabled = false
	_api_key = ""
	_base_url = ""

	# 1. 优先读取 user://ai_config.json
	if FileAccess.file_exists(CONFIG_PATH):
		var raw: Variant = JSON.parse_string(FileAccess.get_file_as_string(CONFIG_PATH))
		if raw is Dictionary:
			var cfg := raw as Dictionary
			_enabled = bool(cfg.get("enabled", false))
			_base_url = str(cfg.get("base_url", "")).strip_edges()
			_api_key = str(cfg.get("api_key", "")).strip_edges()
			_model_name = str(cfg.get("model", _model_name)).strip_edges()
			_max_tokens = clampi(int(cfg.get("max_tokens", 256)), 32, HARD_MAX_TOKENS)
			_daily_token_limit = maxi(1000, int(cfg.get("daily_token_limit", DEFAULT_DAILY_LIMIT)))

	# 2. 其次回退读取环境变量（严禁硬编码 Key）
	if _api_key.is_empty():
		var env_key: String = OS.get_environment("AI_API_KEY").strip_edges()
		var env_url: String = OS.get_environment("AI_API_BASE_URL").strip_edges()
		var env_model: String = OS.get_environment("AI_MODEL_NAME").strip_edges()
		if not env_key.is_empty() and not env_url.is_empty():
			_api_key = env_key
			_base_url = env_url
			if not env_model.is_empty():
				_model_name = env_model
			_enabled = true

	_refresh_mode()

func _refresh_mode() -> void:
	_rollover_date_if_needed()
	if _daily_tokens_used >= _daily_token_limit:
		_mode = Mode.CIRCUIT_OPEN
	elif _enabled and not _api_key.is_empty() and not _base_url.is_empty():
		_mode = Mode.ONLINE_OPENAI
	else:
		_mode = Mode.OFFLINE_SCRIPT

func get_current_mode() -> Mode:
	_refresh_mode()
	return _mode

func get_daily_tokens_used() -> int:
	_rollover_date_if_needed()
	return _daily_tokens_used

func record_token_consumption_for_test(tokens: int) -> void:
	_rollover_date_if_needed()
	_daily_tokens_used += maxi(0, tokens)
	_save_usage()
	_refresh_mode()

func reset_daily_quota_for_test() -> void:
	_usage_date = Time.get_date_string_from_system(false)
	_daily_tokens_used = 0
	_save_usage()
	_refresh_mode()

func ask_assistant(
	role_id: StringName,
	user_prompt: String,
	context_summary: Dictionary,
	offline_fallback_text: String,
	callback: Callable
) -> void:
	_refresh_mode()
	var now_sec: float = Time.get_unix_time_from_system()
	if (now_sec - _last_call_unix) < COOLDOWN_SEC:
		var local_fast: Dictionary = _resolve_offline_reply(role_id, user_prompt, offline_fallback_text)
		callback.call(str(local_fast["text"]), false, str(local_fast["suggested_module_id"]))
		return
	_last_call_unix = now_sec

	if _mode != Mode.ONLINE_OPENAI:
		var local_res: Dictionary = _resolve_offline_reply(role_id, user_prompt, offline_fallback_text)
		callback.call(str(local_res["text"]), false, str(local_res["suggested_module_id"]))
		return

	var http := HTTPRequest.new()
	http.timeout = REQUEST_TIMEOUT_SEC
	add_child(http)

	var body_dict: Dictionary = {
		"model": _model_name,
		"max_tokens": mini(_max_tokens, HARD_MAX_TOKENS),
		"temperature": 0.4,
		"messages": [
			{
				"role": "system",
				"content": "You are a friendly computer literacy tutor (%s). Keep reply concise, safe, never instruct modifying real host OS files or registry." % String(role_id)
			},
			{
				"role": "user",
				"content": "%s\nContext: %s" % [user_prompt, JSON.stringify(context_summary)]
			}
		]
	}
	var headers: PackedStringArray = PackedStringArray([
		"Content-Type: application/json",
		"Authorization: Bearer " + _api_key
	])
	var endpoint: String = _base_url.rstrip("/") + "/chat/completions"

	http.request_completed.connect(func(result: int, response_code: int, _resp_headers: PackedStringArray, body: PackedByteArray) -> void:
		http.queue_free()
		if result == HTTPRequest.RESULT_SUCCESS and response_code >= 200 and response_code < 300:
			var parsed: Variant = JSON.parse_string(body.get_string_from_utf8())
			if parsed is Dictionary:
				var d := parsed as Dictionary
				var usage: Variant = d.get("usage", {})
				if usage is Dictionary:
					_daily_tokens_used += int((usage as Dictionary).get("total_tokens", 128))
					_save_usage()
				var choices: Variant = d.get("choices", [])
				if choices is Array and not (choices as Array).is_empty():
					var msg: Variant = (choices[0] as Dictionary).get("message", {})
					if msg is Dictionary:
						var reply: String = str((msg as Dictionary).get("content", "")).strip_edges()
						if not reply.is_empty():
							callback.call(reply, true, "")
							return
		# 网络不可用（含 Docker --network=none）或接口异常：无感静默降级
		var fallback_res: Dictionary = _resolve_offline_reply(role_id, user_prompt, offline_fallback_text)
		callback.call(str(fallback_res["text"]), false, str(fallback_res["suggested_module_id"]))
	)

	var err: Error = http.request(endpoint, headers, HTTPClient.METHOD_POST, JSON.stringify(body_dict))
	if err != OK:
		http.queue_free()
		var err_res: Dictionary = _resolve_offline_reply(role_id, user_prompt, offline_fallback_text)
		callback.call(str(err_res["text"]), false, str(err_res["suggested_module_id"]))

func _resolve_offline_reply(role_id: StringName, prompt: String, explicit_fallback: String) -> Dictionary:
	var lower_q: String = prompt.to_lower()
	var routes: Variant = _offline_scripts.get("keyword_routes", [])
	if routes is Array:
		for item: Variant in routes:
			if item is Dictionary:
				var rule := item as Dictionary
				var keywords: Variant = rule.get("keywords", [])
				if keywords is Array:
					for kw: Variant in keywords:
						if lower_q.contains(str(kw).to_lower()):
							return {
								"text": str(rule.get("reply", explicit_fallback)),
								"suggested_module_id": str(rule.get("suggested_module_id", ""))
							}
	var role_defaults: Variant = _offline_scripts.get("role_defaults", {})
	if role_defaults is Dictionary and (role_defaults as Dictionary).has(String(role_id)):
		return {
			"text": str((role_defaults as Dictionary)[String(role_id)]),
			"suggested_module_id": "hardware_sim"
		}
	return {
		"text": explicit_fallback if not explicit_fallback.is_empty() else "当前处于离线教学模式，你可以点击下方按钮前往对应模拟课程亲手试一试。",
		"suggested_module_id": "hardware_sim"
	}

func _load_offline_scripts() -> void:
	if FileAccess.file_exists(OFFLINE_SCRIPTS_PATH):
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(OFFLINE_SCRIPTS_PATH))
		if parsed is Dictionary:
			_offline_scripts = parsed as Dictionary

func _rollover_date_if_needed() -> void:
	var today: String = Time.get_date_string_from_system(false)
	if _usage_date != today:
		_usage_date = today
		_daily_tokens_used = 0

func _load_usage() -> void:
	_usage_date = Time.get_date_string_from_system(false)
	if FileAccess.file_exists(USAGE_PATH):
		var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(USAGE_PATH))
		if parsed is Dictionary:
			var d := parsed as Dictionary
			if str(d.get("date", "")) == _usage_date:
				_daily_tokens_used = int(d.get("tokens_used", 0))

func _save_usage() -> void:
	var f := FileAccess.open(USAGE_PATH, FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify({
			"date": _usage_date,
			"tokens_used": _daily_tokens_used
		}))
```

### 8.2 `res://core/data/offline_ai_scripts.json` 离线剧本样例与 `user://ai_config.json` 模板

```json
{
  "role_defaults": {
    "inventor_neumann": "我是冯·诺依曼：CPU 就像电脑的大脑中枢，按取指、译码、执行的节拍把数据从内存请进来算完再送回去。",
    "qa_tutor": "当前处于离线知识库模式：我可以带你查看装机接口、伪代码报错解释，或直接跳转到对应模拟实验台亲手试一试。",
    "coach_hint": "提示：连续操作遇到阻碍时，可以先看高亮提示区与双通道图标说明，再点选目标位置。",
    "wizard_plain": "小法师离线咒语书：先看看变量盒子有没有召唤出来，IF 和 WHILE 有没有把门关上。"
  },
  "keyword_routes": [
    {
      "keywords": ["ps5", "hdmi", "dp", "显示器", "接线"],
      "reply": "PS5 和显示器接通前要先核对接口形状：HDMI 接口上下对称微梯形，DP 接口一侧带斜角且有卡扣。建议前往「硬件认知与虚拟装机」翻面亲手接一次！",
      "suggested_module_id": "hardware_sim"
    },
    {
      "keywords": ["内存", "显存", "cpu", "显卡"],
      "reply": "内存是 CPU 临时放草稿的工作台，显存是显卡专门存画面纹理的画板，两者插槽物理防呆缺口也不同。点击下方前往装机台试试吧！",
      "suggested_module_id": "hardware_sim"
    },
    {
      "keywords": ["伪代码", "endif", "循环", "while", "报错", "变量"],
      "reply": "在伪代码魔法工坊里，每个变量都会变成一个小木盒；遇到报错可以点开「错误医院」查看病名与药方！",
      "suggested_module_id": "pseudocode_wizard"
    }
  ]
}
```

`user://ai_config.json` 本地样例（严禁写入 Git 仓库，密钥留空占位）：

```json
{
  "enabled": false,
  "base_url": "https://api.deepseek.com/v1",
  "api_key": "",
  "model": "deepseek-chat",
  "max_tokens": 256,
  "daily_token_limit": 50000
}
```

---

## 9. `LearningStore.gd`（S4）与 `I18nManager.gd`（F2）完整实现及 JSON 词条

### 9.1 `res://core/services/i18n_manager.gd`

```gdscript
extends Node

signal language_changed(lang_code: String)

const CORE_ZH_PATH: String = "res://core/locales/core_zh.json"
const CORE_EN_PATH: String = "res://core/locales/core_en.json"

var _lang: String = "zh"
var _dicts: Dictionary = { "zh": {}, "en": {} }

func _ready() -> void:
	_load_json_into("zh", CORE_ZH_PATH)
	_load_json_into("en", CORE_EN_PATH)

func _load_json_into(lang_code: String, path: String) -> void:
	if not FileAccess.file_exists(path):
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if parsed is Dictionary:
		(_dicts[lang_code] as Dictionary).merge(parsed as Dictionary, true)

func register_domain_translations(lang_code: String, entries: Dictionary) -> void:
	if not _dicts.has(lang_code):
		_dicts[lang_code] = {}
	(_dicts[lang_code] as Dictionary).merge(entries, true)

func set_language(lang_code: String) -> void:
	var normalized: String = "en" if lang_code == "en" else "zh"
	if _lang != normalized:
		_lang = normalized
		language_changed.emit(_lang)

func get_language() -> String:
	return _lang

func tr_key(key: String, fallback: String = "", args: Dictionary = {}) -> String:
	var active_dict: Dictionary = _dicts.get(_lang, {})
	var text: String = ""
	if active_dict.has(key):
		text = str(active_dict[key])
	elif _lang != "zh" and (_dicts["zh"] as Dictionary).has(key):
		# 英文键缺失时回退中文并显式附加 [UNTRANSLATED] 标注，绝不留空串
		text = "[UNTRANSLATED] " + str((_dicts["zh"] as Dictionary)[key])
	elif not fallback.is_empty():
		text = fallback
	else:
		text = key

	if not args.is_empty():
		text = text.format(args)
	return text
```

### 9.2 `res://core/locales/core_zh.json` 与 `core_en.json` 完整词条样例

`res://core/locales/core_zh.json`：

```json
{
  "core.app.title": "装机学堂 (暂定名)",
  "core.board.software": "软",
  "core.board.software_sub": "软件与系统修复（Phase 2 规划）",
  "core.board.hardware": "硬",
  "core.board.hardware_sub": "硬件认知与虚拟装机",
  "core.board.coding": "编",
  "core.board.coding_sub": "伪代码魔法师",
  "core.filter.all": "全部",
  "core.filter.basic": "基础",
  "core.filter.advanced": "进阶",
  "core.btn.back_home": "返回主页",
  "core.btn.skip_intro": "跳过开场",
  "core.btn.clear_analytics": "一键彻底清除本地记录",
  "core.msg.module_mounted": "课程已就绪，请亲手操作。",
  "core.msg.phase2_planned": "该课程处于第二阶段建设规划中，Phase 1 暂未开放游玩。",
  "core.err.not_implemented": "动作尚未实现",
  "core.err.invalid_action": "无效动作请求",
  "core.err.no_module": "当前未挂载任何课程模块",
  "core.err.bypass_forbidden": "禁止跳过或自动通关，请亲手完成模拟操作！",
  "core.err.static_module_rejected": "该模块仅展示且无模拟状态变更，不满足强交互门槛，已被平台拒绝挂载为课程。",
  "core.err.manifest_invalid": "插件清单校验失败，已自动隔离。",
  "core.err.scene_load_failed": "课程场景加载失败。",
  "core.err.invalid_base": "课程根节点必须继承 CourseModuleBase。",
  "core.coach.retry_hint": "提示：请对照部件或步骤说明再试一次，平台不会代你操作。",
  "core.s4.privacy_notice": "隐私声明：所有学习停留时长、错步统计与通关记录仅保存在本机内存中或受控本地沙盒，绝不上传云端、不做跨用户排行。",
  "core.a11y.font_scale": "字体缩放",
  "core.a11y.high_contrast": "高对比与色弱友好",
  "core.a11y.reduce_motion": "减弱动效",
  "core.a11y.mute_all": "全局静音"
}
```

`res://core/locales/core_en.json`：

```json
{
  "core.app.title": "PC Academy (Working Title)",
  "core.board.software": "SW",
  "core.board.software_sub": "Software & System Repair (Phase 2 Planned)",
  "core.board.hardware": "HW",
  "core.board.hardware_sub": "Hardware & Virtual PC Assembly",
  "core.board.coding": "Code",
  "core.board.coding_sub": "Pseudocode Wizard",
  "core.filter.all": "All",
  "core.filter.basic": "Basic",
  "core.filter.advanced": "Advanced",
  "core.btn.back_home": "Back Home",
  "core.btn.skip_intro": "Skip Intro",
  "core.btn.clear_analytics": "Clear All Local Data",
  "core.msg.module_mounted": "Module ready. Complete each step hands-on.",
  "core.msg.phase2_planned": "This course is planned for Phase 2 and is not playable in Phase 1.",
  "core.err.not_implemented": "Action not implemented",
  "core.err.invalid_action": "Invalid action payload",
  "core.err.no_module": "No active course module mounted",
  "core.err.bypass_forbidden": "Skipping or auto-completing is forbidden. Please perform the simulation step!",
  "core.err.static_module_rejected": "Rejected: this module is display-only without simulation state mutation.",
  "core.err.manifest_invalid": "Plugin manifest validation failed and was isolated.",
  "core.err.scene_load_failed": "Failed to load module entry scene.",
  "core.err.invalid_base": "Course root must extend CourseModuleBase.",
  "core.coach.retry_hint": "Hint: Review the part or step instructions and try again manually.",
  "core.s4.privacy_notice": "Privacy Notice: All dwell-time, error counts, and completion records remain strictly local on this device and are never uploaded.",
  "core.a11y.font_scale": "Font Scale",
  "core.a11y.high_contrast": "High Contrast & Colorblind Safe",
  "core.a11y.reduce_motion": "Reduce Motion",
  "core.a11y.mute_all": "Mute All Audio"
}
```

### 9.3 `res://core/services/learning_store.gd`（S4 纯本地学习看板存储）

```gdscript
extends Node

signal analytics_updated()

const STORE_PATH: String = "user://learning_analytics.json"

var _stats_by_module: Dictionary = {} # String -> Dictionary
var _completed_modules: Array[String] = []

func _ready() -> void:
	_load_from_disk()

func record_step_attempt(module_id: StringName, step_id: StringName, ok: bool, dwell_sec: float) -> void:
	var mid: String = String(module_id)
	var sid: String = String(step_id)
	if not _stats_by_module.has(mid):
		_stats_by_module[mid] = { "steps": {}, "total_attempts": 0, "total_errors": 0 }
	var mod_entry: Dictionary = _stats_by_module[mid]
	mod_entry["total_attempts"] = int(mod_entry.get("total_attempts", 0)) + 1
	if not ok:
		mod_entry["total_errors"] = int(mod_entry.get("total_errors", 0)) + 1

	var steps_map: Dictionary = mod_entry["steps"]
	if not steps_map.has(sid):
		steps_map[sid] = { "attempts": 0, "errors": 0, "total_dwell_sec": 0.0 }
	var st: Dictionary = steps_map[sid]
	st["attempts"] = int(st.get("attempts", 0)) + 1
	if not ok:
		st["errors"] = int(st.get("errors", 0)) + 1
	st["total_dwell_sec"] = float(st.get("total_dwell_sec", 0.0)) + maxf(0.0, dwell_sec)

	_save_to_disk()
	analytics_updated.emit()

func record_module_completed(module_id: StringName) -> void:
	var mid: String = String(module_id)
	if not _completed_modules.has(mid):
		_completed_modules.append(mid)
		_save_to_disk()
		analytics_updated.emit()

func get_summary() -> Dictionary:
	return {
		"modules": _stats_by_module.duplicate(true),
		"completed_modules": _completed_modules.duplicate(),
		"privacy_key": "core.s4.privacy_notice"
	}

func clear_all_data() -> void:
	_stats_by_module.clear()
	_completed_modules.clear()
	if FileAccess.file_exists(STORE_PATH):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(STORE_PATH))
	analytics_updated.emit()

func _load_from_disk() -> void:
	if not FileAccess.file_exists(STORE_PATH):
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(STORE_PATH))
	if parsed is Dictionary:
		var d := parsed as Dictionary
		var mods: Variant = d.get("modules", {})
		if mods is Dictionary:
			_stats_by_module = mods as Dictionary
		var comp: Variant = d.get("completed_modules", [])
		if comp is Array:
			for c: Variant in comp:
				_completed_modules.append(str(c))

func _save_to_disk() -> void:
	var f := FileAccess.open(STORE_PATH, FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify({
			"modules": _stats_by_module,
			"completed_modules": _completed_modules
		}))
```

---

## 10. 29 项创意点子在平台层的全分期细节（含 N3 冲突裁决）

> 本节逐条对应整合文档 9.1–9.21 中归属 `03` 平台的 **29 项**（`9.13` + `架构` + `A3–S4` 共 23 条主条 + `R1–R4` 通用 4 条 = 29 项），绝无遗漏或篡改：

| 编号与名称 | 工程分期 | 平台层精确实现落点与边界约束 |
| --- | --- | --- |
| **9.13｜主题皮肤系统**（高优） | **Phase 1** | `ThemeManager` + 4 套原创 `ThemePackResource` + `theme_gallery.tscn`；内置 WCAG 2.2 AA 护栏；严禁预置未授权 DeepSeek/ROG 商标 |
| **架构｜一切皆插件** | **Phase 1** | `PluginRegistry` 统一注册 `COURSE` / `PAGE` / `THEME` 三类 `PluginManifest`；双轨（`res://plugins/` + `user://plugins/*.pck`）加载与诊断隔离 |
| **R1｜机箱小人吉祥物** | **Phase 1** | `MascotAvatar` 程序化绘制「方脑袋机箱 + 大眼睛」，担任 `AppShell` 引导栏与空列表/错误拦截页引导员，形象随 9.13 换皮 |
| **R2｜吉祥物表情包** | **Phase 1** | 绑定 `FeedbackEvent.mascot_expression`（`neutral/happy/confused/alarm/thinking`），表情变化必伴随可被读屏读取的双通道文本 |
| **R3｜Logo 电路板 + 笑脸** | **Phase 1** | `CircuitSmileyLogo` 用于顶栏、F1 启动页与 Q1 结尾定格；支持主题资源替换 |
| **R4｜吉祥物即默认主题** | **Phase 1** | `theme_mascot_default` 零外部授权依赖，任何未知或失败主题均安全回退至此默认主题 |
| **F1｜开场 30 秒炫技** | **Phase 1** | `intro_splash.tscn` 在启动时播 `01` 三渲二爆炸图预览；右上角常显 `>=64x64`「跳过开场」按钮，后台不阻塞主壳交互；`reduce_motion` 开启时自动跳过 |
| **F2｜中英双语切换** | **Phase 1** | `I18nManager` 全局 `zh`/`en` 实时热切换；缺英文回退中文+`[UNTRANSLATED]`；伪代码程序用户输出绝不经过翻译器 |
| **A3｜活体问答** | **Phase 1** | `ai_qa_overlay.tscn` + `AIService`；答不上或离线未命中时展示 `suggested_module_id` 跳转按钮；问答与跳转绝不触发通关 |
| **P1｜无障碍模式** | **Phase 1** | 4 个即时开关（字体 `1.0x/1.25x/1.5x`、高对比色弱友好主题、`reduce_motion`、`mute_all`）+ `TouchTargetButton` 全键盘 `Tab`/`Enter` 焦点框 |
| **S4｜学习数据看板** | **Phase 1** | `LearningStore` + `analytics_board.tscn`（统计每步停留秒数、错步热点、通关数）；常显本地隐私声明 + 一键彻底清除；绝不作为可通关课程 |
| **J2｜AI 陪练** | **Phase 1** | `ModuleContainer` 内置只读 `CoachWatcher`：同一目标连续失败 2 次主动弹线索提示（不替用户执行操作、不改状态） |
| **E2｜零件图鉴** | **Phase 2** | `res://plugins/pages/codex/` Page 插件；读取 `LearningStore` 展示已学部件卡与皮肤解锁进度，仅作展示页不计入通关 |
| **K1｜自动学习笔记** | **Phase 2** | `res://plugins/pages/notes/` Page 插件；根据会话错步与修正记录生成只读错题本与卡片 |
| **K3｜称号成长** | **Phase 2** | 按 `LearningStore` 完成数映射「装机学徒 → 装机大师」徽章展示，不改变通关条件 |
| **L1｜电脑人格养成** | **Phase 2** | 扩展 `MascotAvatar` 与 `AppShell` 引导位台词随进度成长，对话复用 `ai_qa_overlay` |
| **L2｜家庭任务卡** | **Phase 2** | 模块通关后弹出线下自报任务卡（「看看自家路由器网线」），平台不校验、不采集任何真实家庭网络数据 |
| **F3｜成就海报生成** | **Phase 2** | 在 `completion_updated` 后基于 `SubViewport.get_texture().get_image().save_png()` 本地生成卡通海报（仅含模拟数据，不含设备序列号/路径） |
| **F4｜家长视角学习报告** | **Phase 2** | 复用 `LearningStore` 渲染本地只读报告（「学了哪些模块、卡在哪里」），纯事实陈述且一键可清 |
| **O2｜配置分享卡** | **Phase 2** | 与 F3 共用本地图片导出接口，卡片必须醒目标注「纯模拟配置与跑分，非真实报价与跑分」 |
| **N1｜知识地图** | **Phase 2** | 读取 `PluginManifest.map_pos` 在主板探索图上排布课程入口；**列表视图永远保留作为无障碍与低配回退** |
| **N2｜错题重练箱** | **Phase 2** | `res://plugins/pages/retry_box/` 收集错误事件一键跳回原模块重练，重练不额外改写通关门槛 |
| **P2｜节日限定关** | **Phase 2** | 仅提供纯本地日期判定开关与主题装饰槽位，**默认关闭**、不联网拉取资源 |
| **J3｜动态故障题** | **Phase 2** | 运行期生成的题单必须先通过 `PluginManifest.from_json_dict()` 与强交互校验方可挂载；超预算或离线自动回退本地模板 |
| **N3｜小老师模式** | **Phase 2/3** | **正式冲突裁决**：与第 5 节「通关只由模拟操作触发、答题/讲述不代通关」冲突；裁决在平台上仅落位为通关后的**可选「口述复述徽章」展示层**，**绝不替代模拟操作成为前置通关门槛** |
| **E3｜班级排行榜** | **Phase 3** | 仅预留本地只读榜单结构占位，严禁接入真实用户账号或跨端上传，待隐私与服务器审批后启动 |
| **O3｜班级挑战赛** | **Phase 3** | 与 E3 共用只读结构占位，运营赛制与联网传输待 Phase 3 审批 |
| **O1｜关卡编辑器（UGC）** | **Phase 3** | 要求第三方关卡以纯 JSON 数据驱动并经 `PluginManifest` 白名单与静态安全检查（禁止脚本注入），编辑器本体延至 Phase 3 |
| **P3｜年度学习报告** | **Phase 3** | 与 F4 共用报告引擎；因涉及跨年度持久存储，需先完成跨会话存储授权与隐私条款确认后再启用 |

---

## 11. 施工里程碑、完整可运行核心单元测试与原生 iPadOS 验收

### 11.1 施工里程碑（M1–M5｜12 月 10 日前 Demo 冲刺排期）

| 里程碑 | 排期截止（Sprint 1） | 交付内容 | 门禁验证标准 |
| --- | --- | --- | --- |
| **M1（契约冻结）** | **2026-12-05 24:00 死线** | 生成 `project.godot`、`core/contracts/*`、`core/services/*`、`icon_placeholder.svg`，向 `01/04/05` 锁定唯一符号真源 | 空仓 Docker `--headless --quit` 导入零报错（Gate D0） |
| **M2（守门人与安全区）** | **2026-12-06 中午** | 实现 `ModuleContainer`、`SafeAreaContainer`、`VirtualKeyboardAvoidance`、`mock_course_page` 与 `negative_static_test_page` | 防旁路拦截、旋转状态保真单测通过 |
| **M3（双轨插件与 9.13 皮肤）** | **2026-12-06 晚** | 跑通 `PluginRegistry`（含 `.pck` `replace_files=false` 隔离测试）与 4 套主题 WCAG 校验及热切换状态保真 | `tests/unit/core/*.gd` 全绿（Gate D1） |
| **M4（主壳与 AI 服务）** | **2026-12-07 晚** | 还原白板 `软 / 硬 / 编` 三大卡片、`IntroSplash`、`AIService`（在线 + 离线剧本 + 日配额熔断）、`S4` 看板、`F2` 双语 | 桌面端完整可点通并能热切皮肤（Gate D2） |
| **M5（联调与 iPad 实机）** | **2026-12-08 联调<br>12-09 22:00 封版** | 挂载 `01` 硬件与 `04` 伪代码真实插件，Docker 全套单测与集成测试全绿，macOS 编出 iPad App 完成 PI1–PI13 实机验收 | **12-10 前交付原生 iPadOS Demo**（Gate D3/D4） |

> **Phase 2 页插件排期（2026-12-11 — 2026-12-20，Sprint 2）**：E2 图鉴、K1 笔记、K3 称号、L1 人格、F3 海报、O2 分享卡、N1 知识地图、N2 错题箱均排入 Demo 后的 Sprint 2，不挤占 12-05~12-09 冲刺。

### 11.2 完整可运行核心单元测试（`res://tests/unit/core/`，对齐 `05` `test_runner.gd`）

#### 测试 1：`res://tests/unit/core/test_plugin_registry.gd`

```gdscript
extends RefCounted

func test_manifest_rejects_path_traversal_and_core_override() -> bool:
	var bad_dict: Dictionary = {
		"schema_version": "1.0.0",
		"plugin_id": "evil_mod",
		"plugin_type": "course",
		"version": "1.0.0",
		"board_section": "hardware",
		"level": "basic",
		"entry_scene": "res://core/contracts/course_module_base.tscn",
		"supports_touch": true,
		"supports_keyboard": true,
		"min_touch_target_pt": 44,
		"interaction_steps": [
			{ "step_id": "s1", "stage": "a", "title_key": "k", "action_type": "act", "mutates_state": true }
		]
	}
	var m := PluginManifest.from_json_dict(bad_dict, "res://plugins_ext/evil_mod", true)
	if m.is_valid():
		push_error("Expected manifest targeting res://core/ to be invalid")
		return false
	return true

func test_phase2_planned_manifest_is_not_playable() -> bool:
	var sw_dict: Dictionary = {
		"schema_version": "1.0.0",
		"plugin_id": "software_sim",
		"plugin_type": "course",
		"status": "phase2_planned",
		"version": "1.0.0",
		"board_section": "software",
		"level": "basic",
		"entry_scene": "res://plugins/courses/software_sim/software_course_root.tscn",
		"supports_touch": true,
		"supports_keyboard": true,
		"min_touch_target_pt": 44,
		"interaction_steps": [
			{ "step_id": "sw_1", "stage": "case_a", "title_key": "k", "action_type": "uninstall", "mutates_state": true }
		]
	}
	var m := PluginManifest.from_json_dict(sw_dict, "res://plugins/courses/software_sim", false)
	if not m.is_valid():
		push_error("Valid phase2_planned manifest should parse cleanly")
		return false
	if m.is_playable_course():
		push_error("phase2_planned course must NOT be playable in Phase 1")
		return false
	return true
```

#### 测试 2：`res://tests/unit/core/test_module_container_gatekeeper.gd`

```gdscript
extends RefCounted

func test_static_negative_manifest_rejected_for_strong_interaction() -> bool:
	var neg_dict: Dictionary = {
		"schema_version": "1.0.0",
		"plugin_id": "negative_static_test_page",
		"plugin_type": "course",
		"status": "active",
		"version": "1.0.0",
		"board_section": "hardware",
		"level": "basic",
		"entry_scene": "res://plugins/pages/negative_static_test_page/negative_static_test.tscn",
		"supports_touch": true,
		"supports_keyboard": true,
		"min_touch_target_pt": 44,
		"interaction_steps": [
			{ "step_id": "only_next", "stage": "view", "title_key": "k", "action_type": "next_page", "mutates_state": false }
		]
	}
	var m := PluginManifest.from_json_dict(neg_dict, "res://plugins/pages/negative_static_test_page", false)
	if m.has_valid_strong_interaction():
		push_error("Display-only plugin must fail strong-interaction check")
		return false
	if m.is_playable_course():
		push_error("Display-only plugin must not be playable course")
		return false
	return true

func test_module_container_blocks_all_bypass_actions() -> bool:
	var container := ModuleContainer.new()
	container._ready()
	for bypass_id: StringName in [&"skip", &"force_complete", &"auto_solve", &"finish_by_quiz"]:
		var res: ActionResult = container.dispatch_to_module(ActionPayload.new(bypass_id, &"any", &"", {}, &"keyboard"))
		if res.ok or res.error_code != &"BYPASS_FORBIDDEN" or res.state_mutated:
			push_error("Bypass action was not blocked: " + String(bypass_id))
			container.free()
			return false
	var snap: CompletionSnapshot = container.get_current_completion()
	if snap.is_completed or snap.bypass_blocked_count != 4:
		push_error("Expected is_completed=false and bypass_blocked_count=4, got " + str(snap.bypass_blocked_count))
		container.free()
		return false
	container.free()
	return true
```

#### 测试 3：`res://tests/unit/core/test_theme_and_i18n.gd`

```gdscript
extends RefCounted

func test_all_four_builtin_themes_pass_wcag_aa() -> bool:
	var theme_script: Script = load("res://core/services/theme_manager.gd")
	var tm: Node = theme_script.new()
	tm._register_builtin_themes()
	for tid: StringName in [&"theme_mascot_default", &"theme_tech_dark", &"theme_high_contrast", &"theme_demo_showcase"]:
		var pack: ThemePackResource = tm._packs.get(tid, null)
		if pack == null or not tm.validate_wcag_aa(pack):
			push_error("Theme failed WCAG 2.2 AA contrast validation: " + String(tid))
			tm.free()
			return false
	tm.free()
	return true

func test_i18n_fallback_marks_untranslated_and_never_empty() -> bool:
	var i18n_script: Script = load("res://core/services/i18n_manager.gd")
	var mgr: Node = i18n_script.new()
	mgr.register_domain_translations("zh", { "test.only_zh": "仅中文词条" })
	mgr.set_language("en")
	var out: String = mgr.tr_key("test.only_zh", "")
	mgr.free()
	if not out.begins_with("[UNTRANSLATED]"):
		push_error("Expected [UNTRANSLATED] prefix when en key missing, got: " + out)
		return false
	return true
```

#### 测试 4：`res://tests/unit/core/test_ai_service_circuit_breaker.gd`

```gdscript
extends RefCounted

func test_offline_fallback_and_daily_quota_circuit_breaker() -> bool:
	var ai_script: Script = load("res://core/services/ai_service.gd")
	var ai: Node = ai_script.new()
	ai._load_offline_scripts()
	ai.reset_daily_quota_for_test()

	var got_reply: String = ""
	var got_online: bool = true
	var got_suggested: String = ""
	ai.ask_assistant(
		&"qa_tutor",
		"我的 PS5 怎么接显示器 HDMI？",
		{},
		"fallback",
		func(resp: String, online: bool, suggested: String) -> void:
			got_reply = resp
			got_online = online
			got_suggested = suggested
	)
	if got_online or got_reply.is_empty() or got_suggested != "hardware_sim":
		push_error("Offline route failed: online=%s suggested=%s" % [str(got_online), got_suggested])
		ai.free()
		return false

	# 触发单日 50,000 Token 熔断
	ai.record_token_consumption_for_test(50000)
	if ai.get_current_mode() != ai.Mode.CIRCUIT_OPEN:
		push_error("Expected Mode.CIRCUIT_OPEN after hitting 50000 tokens")
		ai.free()
		return false
	ai.reset_daily_quota_for_test()
	ai.free()
	return true
```

### 11.3 原生 iPadOS 实机与全键盘验收脚本（PI1–PI13）

> **铁律**：未在真实 iPad 设备上走完并留录屏/截图证据前，所有实机条目必须严格标注为「**未验证**」，严禁用 Windows/macOS 桌面窗口缩放冒充。

1. **实机触屏与安全区（PI10–PI11）**：在 iPad 实机（不连外接键鼠）先后以横屏与竖屏启动 App：跳过 F1 开场 → 点击 `硬`/`编` 进入 Mock 或真实课程 → 热切换 4 套皮肤 → 打开 S4 本地看板与 A3 问答浮层 → 退出重进。验证 Home Indicator、刘海与圆角无任何控件遮挡，所有按钮逻辑热区 `>= 64x64`（物理 `>= 44x44 pt`），旋转过程当前操作状态零丢失。
2. **双输入路径互不替代（PI8）**：在桌面/外接键盘环境全程仅使用 `Tab` / 方向键 / `Enter` / `Space` 走通入口筛选、进入模块、执行一次合法动作与一次错误动作并退出，与触屏结果分别登记。
3. **防旁路与双通道验收（PI1–PI7、PI9、PI12–PI13）**：
   - 在界面尝试挂载 `negative_static_test_page`，确认弹出明确拒绝提示与返回按钮，绝不进入可通关状态（PI1/PI9）；
   - 在 `software_sim` 卡片确认显示「第二阶段建设中」，不伪造可通关课程；
   - 测试 `skip`/`force_complete` 返回 `BYPASS_FORBIDDEN`（PI12）；
   - 开启 `mute_all` 与 `reduce_motion` 后走通一次完整操作，确认图标 + 文字双通道清晰可读且可 100% 通关（PI13）。
