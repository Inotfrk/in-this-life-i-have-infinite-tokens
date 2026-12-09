# 01｜硬件课程与装机模拟 — Godot 4.6 Agent 直接执行方案

> **启动状态**：**Phase 1 立即开工（核心优先级，直接承载 3 分钟黄金演示视频 `0:00–1:30`）**。  
> **前置阅读**：必须先读同目录 [00-总控架构与技术路线总纲.md](00-总控架构与技术路线总纲.md) 与 [03-交互学习平台与运行框架-Agent执行方案.md](03-交互学习平台与运行框架-Agent执行方案.md) 第 3 节核心契约。  
> **独立开工承诺**：即使 `03` 尚未完成主壳 UI，本 Agent 也必须立即通过 `dev_standalone.tscn` + 本地 Mock 上下文完成全部 4 大环节与 3D 三渲二场景的开发，并在 Docker Linux Headless 环境中跑通全部单元与防旁路测试。  
> **事实验证声明**：本文档所有代码与 JSON 均为可直接落盘的工程规格；在通过 Docker Headless 测试与原生 iPadOS 实机验收前，所有实机与运行结果一律标注「未验证」。

---

## 1. Agent 任务卡、文件所有权边界与插件清单

### 1.1 任务卡与红线约束

| 属性 | 约定 |
| --- | --- |
| **引擎与语言** | Godot 4.6（`features=["4.6", "Mobile"]`），纯静态类型 GDScript 2.0（强制 `class_name`、`Array[T]`、`Dictionary` 显式类型、typed `signal`） |
| **独占可写目录** | `res://plugins/courses/hardware_sim/`、`res://tests/unit/hardware/` |
| **只读引用目录** | `res://core/contracts/`、`res://core/services/`、`res://core/ui_components/` |
| **严禁触碰** | `project.godot`、`res://app/`、`res://plugins/courses/software_sim/`、`res://plugins/courses/pseudocode_wizard/` |
| **安全红线** | 100% 纯内存模拟；严禁调用外部进程命令、`shell_open`、动态表达式求值、浏览器桥接或直接枚举磁盘目录；严禁真实硬件/网络探测；严禁预置未授权厂商商标或真实报价（价格固定显示「`示意价格：未设定`」） |
| **AI 边界** | 可通过 `AIService.ask_assistant(...)` 增强 A1 发明者天团回答，但必须自带 `inventor_scripts.json` 本地静态剧本兜底；AI 对话绝不代替用户动手或触发通关 |

### 1.2 `res://plugins/courses/hardware_sim/` 目录树（直接照此建仓）

```text
res://plugins/courses/hardware_sim/
├── plugin_manifest.json                 # 插件清单（9 个强交互步骤声明）
├── hardware_course_root.tscn / .gd      # 主入口（继承 CourseModuleBase）
├── dev_standalone.tscn / .gd            # 01 独立 Mock 调试入口（无 03 主壳也可运行）
├── shaders/
│   ├── toon_cel.gdshader                # 主体 Toon/Cel 阶梯光 + 边缘光 + 运行时高亮
│   ├── toon_outline.gdshader            # 反面法线挤出粗描边
│   └── striped_progress.gdshader        # 还原白板机箱下方斜纹进度条
├── state/
│   ├── hardware_course_state.gd         # 纯 RefCounted 状态机（零场景树依赖）
│   └── hardware_action_dispatcher.gd    # 纯 RefCounted 动作分发与规则校验器
├── scenes_3d/
│   ├── hardware_stage_3d.tscn           # SubViewport 内 3D 场景根
│   └── case_rig_3d.gd                   # .glb 优先加载 + 程序化占位 + 爆炸图/翻面/射线拾取
├── stages/
│   ├── fallback_2d_stage.tscn / .gd     # RenderMode.FALLBACK_2D 完整 2D 简化回退舞台
│   ├── error_museum_panel.tscn / .gd    # B2 错误博物馆展柜（纯卡通后果演示）
│   └── roadmap_drawer.tscn / .gd        # S2 硬件课程路线图直跳卡
├── data/
│   ├── part_catalog.json                # 部件库、槽位、端口、线材、示意参数（价格=示意价格：未设定）
│   ├── part_personas.json               # A2 部件拟人性格、口头禅与错槽吐槽
│   ├── inventor_scripts.json            # A1 发明者天团离线剧本与追问提示模板
│   ├── wiring_rules.json                # PC/PS5 双场景连线规则、DP 干扰与安全提示
│   └── cleaning_rules.json              # 3 分区、轻擦/重压显式档位、工具与风险规则
└── assets/
    ├── models/                          # 美术替换位：pc_rig.glb（缺失自动退回程序化 3D）
    └── audio/                           # G4/S3 自制音效占位（install_click, unplug_pop, error_buzz）
```

### 1.3 插件清单 `res://plugins/courses/hardware_sim/plugin_manifest.json`

```json
{
  "schema_version": "1.0.0",
  "plugin_id": "hardware_sim",
  "plugin_type": "course",
  "status": "active",
  "version": "1.0.0",
  "board_section": "hardware",
  "level": "basic",
  "entry_scene": "res://plugins/courses/hardware_sim/hardware_course_root.tscn",
  "title_key": "hw.course.title",
  "summary_key": "hw.course.summary",
  "title_fallback": "硬件认知与虚拟装机",
  "summary_fallback": "通过动手摆桌面、翻面接线、安全保养与三渲二自由装机，掌握电脑硬件常识。",
  "supports_touch": true,
  "supports_keyboard": true,
  "supports_portrait": true,
  "supports_landscape": true,
  "min_touch_target_pt": 44,
  "render_modes": ["toon_3d_subviewport", "fallback_2d"],
  "interaction_steps": [
    { "step_id": "hw_recognize_place_devices", "stage": "recognize", "title_key": "hw.step.place_devices", "action_type": "place_desktop_device", "mutates_state": true },
    { "step_id": "hw_recognize_label_devices", "stage": "recognize", "title_key": "hw.step.label_devices", "action_type": "attach_device_label", "mutates_state": true },
    { "step_id": "hw_recognize_sort_internal", "stage": "recognize", "title_key": "hw.step.sort_internal", "action_type": "sort_internal_card", "mutates_state": true },
    { "step_id": "hw_wire_pc_hdmi", "stage": "wiring", "title_key": "hw.step.wire_pc", "action_type": "connect_port", "mutates_state": true },
    { "step_id": "hw_wire_ps5_hdmi", "stage": "wiring", "title_key": "hw.step.wire_ps5", "action_type": "connect_port", "mutates_state": true },
    { "step_id": "hw_clean_power_off", "stage": "cleaning", "title_key": "hw.step.power_off", "action_type": "toggle_power", "mutates_state": true },
    { "step_id": "hw_clean_unplug", "stage": "cleaning", "title_key": "hw.step.unplug", "action_type": "unplug_power", "mutates_state": true },
    { "step_id": "hw_clean_wipe_zones", "stage": "cleaning", "title_key": "hw.step.wipe_zones", "action_type": "wipe_screen_zone", "mutates_state": true },
    { "step_id": "hw_assemble_core_parts", "stage": "assemble", "title_key": "hw.step.assemble_core", "action_type": "install_part", "mutates_state": true }
  ]
}
```

---

## 2. 白板设计稿（`界面设计01-01.jpg`）1:1 `.tscn` 节点树与横竖屏自适应

### 2.1 白板视觉要素逐项对照

对照父目录 `界面设计01-01.jpg`：
1. **左下面板（主课程容器视图）**：左上角 `硬 | Back` 面包屑返回条；中部主画布；底部带大括弧标注「`配件`」的横向方格零件托盘（至少 6 个方形槽位）；右缘窄竖条顶部有 `→` 图标并标注「`点击列表折叠`」，竖条内自上而下排布编号按钮：`3.`、`1.`、`2.`、`4.`、`6.`、`8.`，右下角独立圆标 `8` 引出连线标注「`提示`」。
2. **右下面板（由 `4.` 切入「硬 → 学」3D 装机视图）**：左上角 `硬 → 学 | Back`；中部为透明/剖面卡通机箱，内嵌 CPU、内存与带三圆风扇示意的显卡；**机箱正下方紧贴斜纹进度条（`进度条`）**；右侧窄条折叠按钮 `→` 下方排布 `5.`（AI 讲电脑整体）与 `7.`（大爆炸图），右下角保留 `8`（提示）。
3. **白板右侧功能清单（1–7）**：`1. 实物/虚拟讲`、`2. 总体讲 / 练习组装`、`3. 认各配件`、`4. 学习`、`5. AI 讲电脑整体`、`6. 实时报错`、`7. 大爆炸图`。

### 2.2 完整 `.tscn` 节点树与精确布局属性表

```text
HardwareCourseRoot (Control, script: hardware_course_root.gd, extends CourseModuleBase)
├── SafeAreaMargin (SafeAreaContainer, anchors_preset=FULL_RECT)
│   └── RootVBox (VBoxContainer, separation=10)
│       ├── TopBreadcrumbBar (HBoxContainer, min_size.y=64, separation=8)
│       │   ├── SectionBadge (PanelContainer/Label: "硬", min_size=56x56)
│       │   ├── PathBreadcrumb (Label: "硬 → 学" / "硬 → 练")
│       │   ├── BackButton (TouchTargetButton: "Back", min_size=84x64)
│       │   ├── ModeToggleSwitch (TouchTargetButton: "学习模式 / 自由练习", min_size=132x64)
│       │   ├── RenderFallbackToggle (TouchTargetButton: "3D三渲二 / 2D简化", min_size=132x64)
│       │   ├── RealtimeErrorSwitch (TouchTargetButton, toggle_mode=true: "6. 实时报错", min_size=128x64)
│       │   ├── ExplodeButton (TouchTargetButton: "7. 大爆炸图", min_size=124x64)
│       │   └── MuteToggleBtn (TouchTargetButton, toggle_mode=true: "静音", min_size=84x64)
│       ├── SimDisclaimerBar (DualChannelBanner, min_size.y=40: "仅模拟，不连接真实设备 | 示意价格：未设定")
│       ├── MainWorkArea (BoxContainer, size_flags_vertical=EXPAND_FILL, separation=12)
│       │   ├── StageCanvasPanel (PanelContainer, size_flags_horizontal=EXPAND_FILL, stretch_ratio=3.0)
│       │   │   └── StageVBox (VBoxContainer, separation=8)
│       │   │       ├── StageViewportBox (Control, size_flags_vertical=EXPAND_FILL, clip_contents=true)
│       │   │       │   ├── SubViewportContainer (anchors_preset=FULL_RECT, stretch=true)
│       │   │       │   │   └── SubViewport (own_world_3d=true, msaa_3d=2, handle_input_locally=false)
│       │   │       │   │       └── HardwareStage3D (Node3D, script: case_rig_3d.gd)
│       │   │       │   ├── Fallback2DStage (Control, anchors_preset=FULL_RECT, visible=false, script: fallback_2d_stage.gd)
│       │   │       │   ├── FloatingLabelsLayer (Control, anchors_preset=FULL_RECT, mouse_filter=IGNORE)
│       │   │       │   ├── FeedbackBannerOverlay (DualChannelBanner, anchors=TOP_WIDE, mouse_filter=IGNORE)
│       │   │       │   └── MascotInventorBubble (PanelContainer, anchors=BOTTOM_LEFT, max_size=440x168)
│       │   │       └── BottomProgressAndHintRow (HBoxContainer, min_size.y=64, separation=10)
│       │   │           ├── StripedProgressBar (ProgressBar + ShaderMaterial(striped_progress.gdshader), size_flags_horizontal=EXPAND_FILL, min_size.y=44)
│       │   │           ├── FlipCaseButton (TouchTargetButton: "翻面看接口", min_size=124x64)
│       │   │           ├── UndoStepButton (TouchTargetButton: "撤销", min_size=88x64)
│       │   │           ├── ResetStageButton (TouchTargetButton: "重置", min_size=88x64)
│       │   │           └── HintBulbButton (TouchTargetButton: "8. 提示", min_size=96x64)
│       │   └── RightInspectorAndChapterDock (HBoxContainer, separation=8)
│       │       ├── InspectorDrawer (PanelContainer, min_size.x=280, visible=true)
│       │       │   └── InspectorVBox (VBoxContainer, separation=8)
│       │       │       ├── CustomNameRow (HBoxContainer: E1起名 LineEdit + "确认起名" Button >=64x48)
│       │       │       ├── PartTitleLabel (Label: 部件名称)
│       │       │       ├── PartPurposeLabel (RichTextLabel: 通俗用途)
│       │       │       ├── PartSpecLabel (Label: 示意参数)
│       │       │       ├── PartPriceLabel (Label: "示意价格：未设定")
│       │       │       ├── StageActionContextBox (VBoxContainer: 动态挂载当前阶段专属辅助按钮如 PC/PS5切换、轻擦/重压档位)
│       │       │       └── RealtimeErrorBox (PanelContainer: 红框+错误原因列表)
│       │       └── RightEdgeChapterRail (PanelContainer, min_size.x=88)
│       │           └── RailVBox (VBoxContainer, separation=8)
│       │               ├── CollapseRailButton (TouchTargetButton: "→ 折叠", min_size=72x64)
│       │               ├── Ch3Btn (TouchTargetButton: "3.认配件", min_size=72x64)
│       │               ├── Ch1Btn (TouchTargetButton: "1.虚拟讲", min_size=72x64)
│       │               ├── Ch2Btn (TouchTargetButton: "2.装机", min_size=72x64)
│       │               ├── Ch4Btn (TouchTargetButton: "4.连线", min_size=72x64)
│       │               ├── Ch6Btn (TouchTargetButton: "6.保养", min_size=72x64)
│       │               ├── Ch5AiBtn (TouchTargetButton: "5.AI讲", min_size=72x64)
│       │               ├── ChMuseumBtn (TouchTargetButton: "错.博物馆", min_size=72x64)
│       │               └── ChBulbBtn (TouchTargetButton: "8.提示", min_size=72x64)
│       └── BottomPartsTray (PanelContainer, min_size.y=116)
│           └── TrayHBox (HBoxContainer, separation=10)
│               ├── TrayCaptionLabel (Label: "配件", min_size=56x84)
│               └── PartsScroll (ScrollContainer, size_flags_horizontal=EXPAND_FILL, vertical_scroll_mode=DISABLED)
│                   └── PartsHBox (HBoxContainer, separation=12, 每块按钮 min_size=Vector2(96, 84))
```

### 2.3 横竖屏自适应与 `CourseModuleBase` 入口实现（`hardware_course_root.gd`）

```gdscript
# res://plugins/courses/hardware_sim/hardware_course_root.gd
class_name HardwareCourseRoot
extends CourseModuleBase

enum RenderMode { TOON_3D_SUBVIEWPORT, FALLBACK_2D }
enum LearningMode { LEARN, PRACTICE }

const MANIFEST_PATH := "res://plugins/courses/hardware_sim/plugin_manifest.json"
const PART_CATALOG_PATH := "res://plugins/courses/hardware_sim/data/part_catalog.json"
const INVENTOR_SCRIPTS_PATH := "res://plugins/courses/hardware_sim/data/inventor_scripts.json"
const PERSONAS_PATH := "res://plugins/courses/hardware_sim/data/part_personas.json"
const WIRING_RULES_PATH := "res://plugins/courses/hardware_sim/data/wiring_rules.json"
const CLEANING_RULES_PATH := "res://plugins/courses/hardware_sim/data/cleaning_rules.json"

@onready var main_work_area: BoxContainer = %MainWorkArea
@onready var stage_viewport_box: Control = %StageViewportBox
@onready var subviewport_container: SubViewportContainer = %SubViewportContainer
@onready var subviewport: SubViewport = %SubViewport
@onready var stage_3d: CaseRig3D = %HardwareStage3D
@onready var fallback_2d: Fallback2DStage = %Fallback2DStage
@onready var floating_labels_layer: Control = %FloatingLabelsLayer
@onready var feedback_banner: DualChannelBanner = %FeedbackBannerOverlay
@onready var mascot_bubble: PanelContainer = %MascotInventorBubble
@onready var path_breadcrumb: Label = %PathBreadcrumb
@onready var striped_progress_bar: ProgressBar = %StripedProgressBar
@onready var inspector_drawer: PanelContainer = %InspectorDrawer
@onready var right_rail: PanelContainer = %RightEdgeChapterRail
@onready var parts_hbox: HBoxContainer = %PartsHBox
@onready var realtime_error_btn: BaseButton = %RealtimeErrorSwitch
@onready var part_title_lbl: Label = %PartTitleLabel
@onready var part_purpose_lbl: RichTextLabel = %PartPurposeLabel
@onready var part_spec_lbl: Label = %PartSpecLabel
@onready var part_price_lbl: Label = %PartPriceLabel
@onready var realtime_error_box: PanelContainer = %RealtimeErrorBox

var _state: HardwareCourseState = HardwareCourseState.new()
var _dispatcher: HardwareActionDispatcher = null
var _render_mode: RenderMode = RenderMode.TOON_3D_SUBVIEWPORT
var _learning_mode: LearningMode = LearningMode.LEARN
var _rail_collapsed: bool = false
var _interaction_steps_cache: Array[Dictionary] = []
var _catalog_data: Dictionary = {}
var _personas_data: Dictionary = {}
var _inventor_data: Dictionary = {}
var _wiring_data: Dictionary = {}
var _cleaning_data: Dictionary = {}
var _drag_active: bool = false
var _drag_start_pos: Vector2 = Vector2.ZERO
var _drag_part_id: StringName = &""
var _last_action_msec: int = -1000

func _ready() -> void:
	_ensure_initialized()
	_bind_ui_signals()
	_apply_responsive_layout()
	_detect_initial_render_mode()
	_sync_all_views()

func _ensure_initialized() -> void:
	if _dispatcher != null:
		return
	_load_static_configs()
	_dispatcher = HardwareActionDispatcher.new(
		_state, _catalog_data, _personas_data, _wiring_data, _cleaning_data
	)

func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED and is_node_ready():
		# 仅切换容器排布，绝不重建或重置 _state
		_apply_responsive_layout()

func _apply_responsive_layout() -> void:
	var is_landscape: bool = size.x >= size.y
	if main_work_area != null:
		main_work_area.vertical = not is_landscape
	if inspector_drawer != null:
		inspector_drawer.custom_minimum_size = Vector2(280.0, 0.0) if is_landscape else Vector2(0.0, 210.0)
	if right_rail != null:
		right_rail.custom_minimum_size = Vector2(88.0, 0.0) if is_landscape else Vector2(72.0, 0.0)

func _detect_initial_render_mode() -> void:
	# 无 GPU / Headless 测试或渲染驱动为 dummy 时自动回退 2D 舞台
	if DisplayServer.get_name() == "headless":
		set_render_mode(RenderMode.FALLBACK_2D)
	else:
		set_render_mode(RenderMode.TOON_3D_SUBVIEWPORT)

func set_render_mode(mode: RenderMode) -> void:
	_render_mode = mode
	var use_3d: bool = (mode == RenderMode.TOON_3D_SUBVIEWPORT)
	if subviewport_container != null:
		subviewport_container.visible = use_3d
	if fallback_2d != null:
		fallback_2d.visible = not use_3d
		if not use_3d:
			fallback_2d.sync_from_state(_state, _catalog_data)

func get_interaction_steps() -> Array[Dictionary]:
	if _interaction_steps_cache.is_empty():
		var manifest: Dictionary = _read_json_dict(MANIFEST_PATH)
		var raw_steps: Variant = manifest.get("interaction_steps", [])
		if raw_steps is Array:
			for item: Variant in raw_steps:
				if item is Dictionary:
					_interaction_steps_cache.append(item)
	return _interaction_steps_cache

func mount_module(context: Dictionary) -> void:
	_ensure_initialized()
	super.mount_module(context)
	if context.has("render_mode") and str(context["render_mode"]) == "fallback_2d":
		set_render_mode(RenderMode.FALLBACK_2D)
	_sync_all_views()

func dispatch_action(payload: ActionPayload) -> ActionResult:
	_ensure_initialized()
	# 连点防抖（60ms 内连续点击仅执行一次，防止双倍计数或动画撕裂）
	var now_msec: int = Time.get_ticks_msec()
	if payload.action_id != &"reset_stage" and payload.action_id != &"reset_module" and (now_msec - _last_action_msec) < 60:
		return ActionResult.fail(&"DEBOUNCE_IGNORED", "hw.err.debounce", "操作过快，已忽略重复点击")
	_last_action_msec = now_msec

	var out: Dictionary = _dispatcher.execute(payload)
	var result: ActionResult = out["result"]
	var evt: FeedbackEvent = out["feedback"]

	_apply_visual_feedback(payload, result, evt)
	feedback_emitted.emit(evt)

	if result.state_mutated:
		state_changed.emit(get_state_snapshot())
		completion_updated.emit(get_completion_snapshot())

	_sync_all_views()
	return result

func reset_module() -> void:
	_ensure_initialized()
	var p := ActionPayload.new(&"reset_module", &"", &"", {}, &"system")
	_dispatcher.execute(p)
	if stage_3d != null:
		stage_3d.reset_visuals()
	if fallback_2d != null:
		fallback_2d.sync_from_state(_state, _catalog_data)
	state_changed.emit(get_state_snapshot())
	completion_updated.emit(get_completion_snapshot())
	_sync_all_views()

func unmount_module() -> void:
	if stage_3d != null:
		stage_3d.cancel_active_tweens()

func get_completion_snapshot() -> CompletionSnapshot:
	return _state.to_completion_snapshot(get_interaction_steps().size())

func get_state_snapshot() -> Dictionary:
	var snap: Dictionary = _state.get_state_snapshot()
	snap["render_mode"] = _render_mode
	snap["learning_mode"] = _learning_mode
	snap["rail_collapsed"] = _rail_collapsed
	return snap

func restore_state_snapshot(snapshot: Dictionary) -> void:
	_ensure_initialized()
	_state.restore_state_snapshot(snapshot)
	if snapshot.has("render_mode"):
		set_render_mode(int(snapshot["render_mode"]) as RenderMode)
	if snapshot.has("learning_mode"):
		_learning_mode = int(snapshot["learning_mode"]) as LearningMode
	if snapshot.has("rail_collapsed"):
		_rail_collapsed = bool(snapshot["rail_collapsed"])
	_sync_all_views()

func _apply_visual_feedback(payload: ActionPayload, result: ActionResult, evt: FeedbackEvent) -> void:
	if feedback_banner != null and feedback_banner.has_method("show_feedback"):
		feedback_banner.show_feedback(evt)
	var audio_svc: Node = get_node_or_null("/root/AudioService")
	if audio_svc != null and evt.sfx_id != &"" and audio_svc.has_method("play_sfx"):
		audio_svc.play_sfx(evt.sfx_id)
	if stage_3d != null and _render_mode == RenderMode.TOON_3D_SUBVIEWPORT:
		if not result.ok and _state.realtime_error_enabled and payload.slot_id != &"":
			stage_3d.highlight_slot_error(payload.slot_id)
		elif result.ok:
			stage_3d.clear_error_highlights()

func _sync_all_views() -> void:
	var mode_tag: String = "学" if _learning_mode == LearningMode.LEARN else "练"
	if path_breadcrumb != null:
		path_breadcrumb.text = "硬 → %s | %s" % [mode_tag, _state.get_stage_display_name()]
	if part_price_lbl != null:
		part_price_lbl.text = "示意价格：未设定"
	if stage_3d != null and _render_mode == RenderMode.TOON_3D_SUBVIEWPORT:
		stage_3d.sync_from_state(_state)
	if fallback_2d != null and _render_mode == RenderMode.FALLBACK_2D:
		fallback_2d.sync_from_state(_state, _catalog_data)
	_rebuild_parts_tray()
	_refresh_inspector_panel()

func _on_3d_slot_clicked(slot_id: StringName, input_source: StringName) -> void:
	if _state.current_stage == HardwareCourseState.Stage.ASSEMBLE and _state.picked_part != &"":
		dispatch_action(ActionPayload.new(&"install_part", _state.picked_part, slot_id, {}, input_source))
	elif _state.current_stage == HardwareCourseState.Stage.WIRING and _state.picked_cable != &"":
		dispatch_action(ActionPayload.new(&"connect_port", _state.picked_cable, slot_id, {}, input_source))

func _on_inventor_explain_pressed(part_id: StringName) -> void:
	# A1 发明者天团：优先离线剧本，若 AIService 在线可用则异步增强，绝不阻塞或触发通关
	var script_entry: Dictionary = _inventor_data.get("parts", {}).get(String(part_id), {})
	var fallback_line: String = str(script_entry.get("offline_speech", "我是该部件的发明设计代表。"))
	var role_id: StringName = StringName(str(script_entry.get("inventor_role_id", "inventor_neumann")))
	var ai_svc: Node = get_node_or_null("/root/AIService")
	if ai_svc != null and ai_svc.has_method("ask_assistant"):
		ai_svc.ask_assistant(
			role_id,
			"请用通俗短句向初学者介绍 %s 的设计初衷" % String(part_id),
			{"stage": "hardware_sim", "part_id": String(part_id)},
			fallback_line,
			func(response_text: String, _from_online: bool, _suggested_id: String) -> void:
				_show_mascot_text(str(script_entry.get("inventor_name", "发明者")), response_text)
		)
	else:
		_show_mascot_text(str(script_entry.get("inventor_name", "发明者")), fallback_line)

func _show_mascot_text(speaker: String, text: String) -> void:
	if mascot_bubble != null and mascot_bubble.has_method("set_dialogue"):
		mascot_bubble.set_dialogue(speaker, text)

func _load_static_configs() -> void:
	_catalog_data = _read_json_dict(PART_CATALOG_PATH)
	_personas_data = _read_json_dict(PERSONAS_PATH)
	_inventor_data = _read_json_dict(INVENTOR_SCRIPTS_PATH)
	_wiring_data = _read_json_dict(WIRING_RULES_PATH)
	_cleaning_data = _read_json_dict(CLEANING_RULES_PATH)

func _read_json_dict(res_path: String) -> Dictionary:
	if not FileAccess.file_exists(res_path):
		return {}
	var raw: String = FileAccess.get_file_as_string(res_path)
	var parsed: Variant = JSON.parse_string(raw)
	return parsed if parsed is Dictionary else {}

func _bind_ui_signals() -> void:
	if subviewport_container != null and stage_3d != null:
		subviewport_container.gui_input.connect(func(ev: InputEvent) -> void:
			stage_3d.handle_viewport_input(ev, Vector2(subviewport.size))
		)
	if stage_3d != null:
		stage_3d.slot_or_port_activated.connect(_on_3d_slot_clicked)
		stage_3d.explode_progress_changed.connect(func(r: float) -> void:
			if striped_progress_bar != null:
				striped_progress_bar.value = r * 100.0
		)
	if fallback_2d != null:
		fallback_2d.action_requested.connect(func(p: ActionPayload) -> void: dispatch_action(p))
	if striped_progress_bar != null:
		striped_progress_bar.gui_input.connect(_on_progress_bar_gui_input)
	if realtime_error_btn != null:
		realtime_error_btn.toggled.connect(func(pressed: bool) -> void:
			_state.realtime_error_enabled = pressed
			_refresh_inspector_panel()
		)

func _on_progress_bar_gui_input(event: InputEvent) -> void:
	# 点按或拖动底部斜纹进度条，联动大爆炸图比例（纯教学辅助，不改变通关状态）
	if event is InputEventMouseButton and event.pressed:
		var ratio: float = clampf(event.position.x / maxf(1.0, striped_progress_bar.size.x), 0.0, 1.0)
		if stage_3d != null:
			stage_3d.scrub_explode(ratio)
		striped_progress_bar.value = ratio * 100.0
	elif event is InputEventMouseMotion and (event.button_mask & MOUSE_BUTTON_MASK_LEFT) != 0:
		var ratio: float = clampf(event.position.x / maxf(1.0, striped_progress_bar.size.x), 0.0, 1.0)
		if stage_3d != null:
			stage_3d.scrub_explode(ratio)
		striped_progress_bar.value = ratio * 100.0

func _rebuild_parts_tray() -> void:
	if parts_hbox == null:
		return
	for child: Node in parts_hbox.get_children():
		child.queue_free()
	var items: Array = _dispatcher.get_tray_items_for_current_stage()
	for entry: Variant in items:
		if not (entry is Dictionary):
			continue
		var d: Dictionary = entry
		var btn := Button.new()
		btn.custom_minimum_size = Vector2(96.0, 84.0)
		btn.focus_mode = Control.FOCUS_ALL
		btn.text = str(d.get("label", d.get("id", "")))
		var item_id: StringName = StringName(str(d.get("id", "")))
		var action_id: StringName = StringName(str(d.get("pick_action", "pick_part")))
		btn.pressed.connect(func() -> void:
			dispatch_action(ActionPayload.new(action_id, item_id, &"", {}, &"touch"))
		)
		parts_hbox.add_child(btn)

func _refresh_inspector_panel() -> void:
	var focus_id: StringName = _state.get_active_inspector_id()
	var part_info: Dictionary = _catalog_data.get("parts_by_id", {}).get(String(focus_id), {})
	if part_title_lbl != null:
		part_title_lbl.text = str(part_info.get("name_zh", "未选择部件（点击托盘或槽位查看）"))
	if part_purpose_lbl != null:
		part_purpose_lbl.text = str(part_info.get("purpose_zh", "请先从底部「配件」托盘点选一个部件，再点击目标槽位放下。"))
	if part_spec_lbl != null:
		part_spec_lbl.text = str(part_info.get("spec_hint", "示意参数：基础教学规格"))
	if realtime_error_box != null:
		realtime_error_box.visible = _state.last_error_message != ""
```

### 2.4 独立 Mock 调试入口 `dev_standalone.gd`（不依赖 `03` 主壳即可开发验证）

```gdscript
# res://plugins/courses/hardware_sim/dev_standalone.gd
extends Control

const COURSE_SCENE := preload("res://plugins/courses/hardware_sim/hardware_course_root.tscn")

func _ready() -> void:
	var module_instance: HardwareCourseRoot = COURSE_SCENE.instantiate() as HardwareCourseRoot
	add_child(module_instance)
	module_instance.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	module_instance.feedback_emitted.connect(func(evt: FeedbackEvent) -> void:
		print("[MockFeedback][%s] %s" % [str(evt.icon_id), evt.message_fallback])
	)
	module_instance.completion_updated.connect(func(snap: CompletionSnapshot) -> void:
		print("[MockCompletion] done=%s steps=%d/%d" % [
			str(snap.is_completed), snap.completed_steps.size(), snap.total_required_steps
		])
	)
	module_instance.mount_module({
		"standalone_mock": true,
		"render_mode": "toon_3d_subviewport"
	})
```

---

## 3. 3D「三渲二」渲染管线、Shader、`CaseRig3D` 与 `FALLBACK_2D` 回退实现

### 3.1 主体 Toon/Cel Shader（`res://plugins/courses/hardware_sim/shaders/toon_cel.gdshader`）

```glsl
shader_type spatial;
render_mode diffuse_toon, specular_toon, cull_back;

uniform vec4 albedo_color : source_color = vec4(0.92, 0.94, 0.98, 1.0);
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap;
uniform bool use_texture = false;

uniform vec4 shadow_tint : source_color = vec4(0.48, 0.56, 0.72, 1.0);
uniform float cel_threshold : hint_range(0.0, 1.0) = 0.45;
uniform float cel_smoothness : hint_range(0.001, 0.2) = 0.03;

uniform vec4 rim_color : source_color = vec4(1.0, 0.95, 0.8, 1.0);
uniform float rim_amount : hint_range(0.0, 1.0) = 0.65;
uniform float rim_power : hint_range(0.5, 8.0) = 3.0;

// 交互高亮状态：0=无, 1=选中暖黄, 2=可落位青绿, 3=实时报错闪烁红
uniform int highlight_mode = 0;
uniform float highlight_strength : hint_range(0.0, 1.0) = 0.0;

void fragment() {
    vec4 base = albedo_color;
    if (use_texture) {
        base *= texture(albedo_tex, UV);
    }
    vec3 hl_col = vec3(1.0, 0.85, 0.25);
    float pulse = highlight_strength;
    if (highlight_mode == 2) {
        hl_col = vec3(0.20, 0.88, 0.68);
    } else if (highlight_mode == 3) {
        hl_col = vec3(0.98, 0.22, 0.20);
        pulse = highlight_strength * (0.65 + 0.35 * sin(TIME * 10.0));
    }
    ALBEDO = mix(base.rgb, hl_col, pulse * 0.58);
    ROUGHNESS = 0.85;
    METALLIC = 0.05;
}

void light() {
    float ndotl = dot(NORMAL, LIGHT);
    float band = smoothstep(cel_threshold - cel_smoothness, cel_threshold + cel_smoothness, ndotl);
    vec3 lit = mix(ALBEDO * shadow_tint.rgb, ALBEDO * LIGHT_COLOR * ATTENUATION, band);

    float fresnel = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), rim_power);
    float rim = step(1.0 - rim_amount, fresnel) * max(ndotl, 0.15);
    DIFFUSE_LIGHT += lit + rim_color.rgb * rim * 0.35;
}
```

### 3.2 反面法线挤出粗描边 Shader（`res://plugins/courses/hardware_sim/shaders/toon_outline.gdshader`）

```glsl
shader_type spatial;
render_mode unshaded, cull_front, depth_draw_opaque;

uniform vec4 outline_color : source_color = vec4(0.12, 0.14, 0.20, 1.0);
uniform float outline_width : hint_range(0.0, 0.08) = 0.018;

void vertex() {
    VERTEX += NORMAL * outline_width;
}

void fragment() {
    ALBEDO = outline_color.rgb;
    ALPHA = outline_color.a;
}
```

### 3.3 白板斜纹进度条 Shader（`res://plugins/courses/hardware_sim/shaders/striped_progress.gdshader`）

```glsl
shader_type canvas_item;

uniform vec4 stripe_color_a : source_color = vec4(0.22, 0.64, 0.96, 1.0);
uniform vec4 stripe_color_b : source_color = vec4(0.14, 0.45, 0.78, 1.0);
uniform float progress_ratio : hint_range(0.0, 1.0) = 0.0;
uniform float stripe_density : hint_range(4.0, 40.0) = 18.0;

void fragment() {
    if (UV.x > progress_ratio) {
        COLOR = vec4(0.88, 0.91, 0.95, 1.0);
    } else {
        float diag = fract((UV.x + UV.y * 0.6) * stripe_density);
        COLOR = (diag < 0.5) ? stripe_color_a : stripe_color_b;
    }
}
```

### 3.4 `.glb` 节点命名与 `Marker3D` 锚点规范

美术团队导出 `res://plugins/courses/hardware_sim/assets/models/pc_rig.glb` 时**必须严格遵守以下命名**；若 `.glb` 尚未放入，`CaseRig3D` 在 `_ready()` 自动用 `BoxMesh`/`CylinderMesh`/`PrismMesh` 生成同结构卡通占位：

| 节点名 | 节点类型 | 所属父节点 | 碰撞/交互要求 | 子级 `Marker3D` 锚点 |
| --- | --- | --- | --- | --- |
| `CaseRoot` | `Node3D` | `HardwareStage3D` | 支持 Y 轴 `0.0` ↔ `PI` 翻面与单指横滑旋转 | `CameraFocusAnchor` |
| `CaseShell` | `MeshInstance3D` | `CaseRoot` | 挂 `toon_cel` + `toon_outline`，正面开口视窗 | `ExplodeTarget` |
| `MotherboardPlate` | `MeshInstance3D` | `CaseRoot` | 承载 3 个核心装机槽位 | `ExplodeTarget` |
| `Slot_CPU` | `Area3D` + `MeshInstance3D` | `MotherboardPlate` | `BoxShape3D` 热区放大至 `0.42×0.42×0.18m`（触控友好） | `ExplodeTarget`、`LabelAnchor` |
| `Slot_RAM` | `Area3D` + `MeshInstance3D` | `MotherboardPlate` | `BoxShape3D` 热区 `0.22×0.56×0.18m` | `ExplodeTarget`、`LabelAnchor` |
| `Slot_GPU` | `Area3D` + `MeshInstance3D` | `MotherboardPlate` | `BoxShape3D` 热区 `0.78×0.32×0.24m` | `ExplodeTarget`、`LabelAnchor` |
| `Part_CPU` | `MeshInstance3D` | `Slot_CPU` | 未安装时隐藏，安装到位显示且参与爆炸图 | `ExplodeTarget` |
| `Part_RAM` | `MeshInstance3D` | `Slot_RAM` | 含金手指色块条纹 | `ExplodeTarget` |
| `Part_GPU` | `MeshInstance3D` | `Slot_GPU` | 含双/三圆卡通风扇凸起（对齐白板右下草图） | `ExplodeTarget` |
| `BackIOPanel` | `Node3D` | `CaseRoot` | `CaseRoot` 翻面 `PI` 后激活射线检测 | — |
| `Port_PC_HDMI` | `Area3D` + `MeshInstance3D` | `BackIOPanel` | 梯形 HDMI 标识，`BoxShape3D >= 0.28m` | `LabelAnchor` |
| `Port_PC_DP` | `Area3D` + `MeshInstance3D` | `BackIOPanel` | 带单侧斜角 DP 标识（干扰端口） | `LabelAnchor` |
| `Port_Monitor_HDMI` | `Area3D` + `MeshInstance3D` | `MonitorProp` | 显示器侧 HDMI 端口 | `LabelAnchor` |
| `Port_PS5_HDMI` | `Area3D` + `MeshInstance3D` | `ConsoleProp` | 独立游戏主机示意模型端口 | `LabelAnchor` |

### 3.5 `CaseRig3D` 完整核心控制脚本（`res://plugins/courses/hardware_sim/scenes_3d/case_rig_3d.gd`）

```gdscript
# res://plugins/courses/hardware_sim/scenes_3d/case_rig_3d.gd
class_name CaseRig3D
extends Node3D

signal slot_or_port_activated(target_id: StringName, input_source: StringName)
signal explode_progress_changed(ratio: float)

const GLB_MODEL_PATH := "res://plugins/courses/hardware_sim/assets/models/pc_rig.glb"
const CEL_SHADER := preload("res://plugins/courses/hardware_sim/shaders/toon_cel.gdshader")
const OUTLINE_SHADER := preload("res://plugins/courses/hardware_sim/shaders/toon_outline.gdshader")

@onready var camera_3d: Camera3D = $Camera3D

var case_root: Node3D = null
var _slot_areas: Dictionary = {}        # StringName -> Area3D
var _slot_meshes: Dictionary = {}       # StringName -> MeshInstance3D
var _part_meshes: Dictionary = {}       # StringName -> MeshInstance3D
var _explode_items: Array[Dictionary] = [] # { node: Node3D, base_pos: Vector3, explode_pos: Vector3 }
var _label_anchors: Dictionary = {}     # StringName -> Marker3D

var _explode_ratio: float = 0.0
var _is_flipped: bool = false
var _active_tween: Tween = null
var _orbit_dragging: bool = false
var _last_pointer_x: float = 0.0

func _ready() -> void:
	_build_or_load_rig()

func _build_or_load_rig() -> void:
	if ResourceLoader.exists(GLB_MODEL_PATH):
		var packed: PackedScene = load(GLB_MODEL_PATH) as PackedScene
		if packed != null:
			case_root = packed.instantiate() as Node3D
			add_child(case_root)
			_index_rig_nodes(case_root)
			return
	_build_procedural_toon_rig()

func _build_procedural_toon_rig() -> void:
	case_root = Node3D.new()
	case_root.name = "CaseRoot"
	add_child(case_root)

	# 1. 卡通机箱外壳
	var shell := _make_toon_box(Vector3(1.8, 2.1, 0.9), Color(0.90, 0.93, 0.97), &"CaseShell")
	case_root.add_child(shell)
	_register_explode_node(shell, Vector3.ZERO, Vector3(-0.9, 0.35, 0.6))

	# 2. 主板底板
	var mb := _make_toon_box(Vector3(1.3, 1.5, 0.08), Color(0.24, 0.34, 0.48), &"MotherboardPlate")
	mb.position = Vector3(0.0, 0.05, 0.1)
	case_root.add_child(mb)

	# 3. 三个装机槽位 + 放大触控热区 + 对应拟真占位件
	_create_slot_and_part(mb, &"slot_cpu", Vector3(-0.18, 0.36, 0.12), Vector3(0.42, 0.42, 0.18), Color(0.95, 0.82, 0.30), Vector3(0.0, 0.55, 0.85))
	_create_slot_and_part(mb, &"slot_ram", Vector3(0.32, 0.34, 0.12), Vector3(0.22, 0.56, 0.18), Color(0.32, 0.78, 0.55), Vector3(0.65, 0.35, 0.75))
	_create_slot_and_part(mb, &"slot_gpu", Vector3(0.0, -0.28, 0.15), Vector3(0.84, 0.34, 0.26), Color(0.36, 0.62, 0.96), Vector3(0.0, -0.45, 0.95))

	# 4. 背面 I/O 端口（翻面 180° 后面向摄像机）+ 显示器/游戏主机端口占位
	_create_io_port(case_root, &"port_pc_hdmi", Vector3(-0.22, -0.15, -0.48), Color(0.20, 0.75, 0.52))
	_create_io_port(case_root, &"port_pc_dp", Vector3(0.22, -0.15, -0.48), Color(0.85, 0.55, 0.25))
	var monitor_prop := _make_toon_box(Vector3(1.1, 0.78, 0.12), Color(0.22, 0.26, 0.34), &"MonitorProp")
	monitor_prop.position = Vector3(1.9, 0.2, 0.0)
	add_child(monitor_prop)
	_create_io_port(monitor_prop, &"port_monitor_hdmi", Vector3(0.0, -0.22, 0.12), Color(0.20, 0.75, 0.52))
	var console_prop := _make_toon_box(Vector3(0.65, 1.05, 0.28), Color(0.95, 0.96, 0.99), &"ConsoleProp")
	console_prop.position = Vector3(-1.9, -0.1, 0.0)
	add_child(console_prop)
	_create_io_port(console_prop, &"port_ps5_hdmi", Vector3(0.0, -0.25, 0.18), Color(0.20, 0.75, 0.52))

func _make_toon_box(box_size: Vector3, col: Color, node_name: StringName) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = String(node_name)
	var bm := BoxMesh.new()
	bm.size = box_size
	mi.mesh = bm
	mi.material_override = _create_cel_material(col)
	return mi

func _create_cel_material(col: Color) -> ShaderMaterial:
	var mat := ShaderMaterial.new()
	mat.shader = CEL_SHADER
	mat.set_shader_parameter("albedo_color", col)
	var outline := ShaderMaterial.new()
	outline.shader = OUTLINE_SHADER
	mat.next_pass = outline
	return mat

func _create_slot_and_part(
	parent: Node3D, slot_id: StringName, pos: Vector3, hit_size: Vector3, part_col: Color, explode_offset: Vector3
) -> void:
	var area := Area3D.new()
	area.name = String(slot_id)
	area.position = pos
	area.input_ray_pickable = true
	var cs := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = hit_size
	cs.shape = shape
	area.add_child(cs)
	parent.add_child(area)

	var slot_mesh := _make_toon_box(hit_size * 0.85, Color(0.75, 0.80, 0.88), StringName(String(slot_id) + "_mesh"))
	area.add_child(slot_mesh)

	var part_mesh := _make_toon_box(hit_size * 0.78, part_col, StringName(String(slot_id) + "_part"))
	part_mesh.position = Vector3(0.0, 0.0, 0.06)
	part_mesh.visible = false
	area.add_child(part_mesh)

	var label_marker := Marker3D.new()
	label_marker.position = Vector3(0.0, hit_size.y * 0.65, 0.1)
	area.add_child(label_marker)

	_slot_areas[slot_id] = area
	_slot_meshes[slot_id] = slot_mesh
	_part_meshes[slot_id] = part_mesh
	_label_anchors[slot_id] = label_marker
	_register_explode_node(area, pos, pos + explode_offset)

func _create_io_port(parent: Node3D, port_id: StringName, pos: Vector3, col: Color) -> void:
	var area := Area3D.new()
	area.name = String(port_id)
	area.position = pos
	area.input_ray_pickable = false
	var cs := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(0.30, 0.24, 0.24)
	cs.shape = shape
	area.add_child(cs)
	parent.add_child(area)
	var mesh := _make_toon_box(Vector3(0.24, 0.16, 0.14), col, StringName(String(port_id) + "_mesh"))
	area.add_child(mesh)
	var marker := Marker3D.new()
	marker.position = Vector3(0.0, 0.22, -0.05)
	area.add_child(marker)
	_slot_areas[port_id] = area
	_slot_meshes[port_id] = mesh
	_label_anchors[port_id] = marker

func _register_explode_node(node: Node3D, base_pos: Vector3, explode_pos: Vector3) -> void:
	_explode_items.append({ "node": node, "base_pos": base_pos, "explode_pos": explode_pos })

func _index_rig_nodes(root: Node3D) -> void:
	# 当真实 .glb 存在时按规范名映射 Slot_CPU / Slot_RAM / Slot_GPU / Port_* 与 Marker3D
	for child: Node in root.find_children("*", "", true, false):
		if child is Area3D:
			var key: StringName = StringName(child.name.to_lower())
			_slot_areas[key] = child
			var anchor: Node = child.get_node_or_null("LabelAnchor")
			if anchor is Marker3D:
				_label_anchors[key] = anchor

func handle_viewport_input(event: InputEvent, viewport_size: Vector2) -> void:
	if event is InputEventMouseButton:
		var mb: InputEventMouseButton = event
		if mb.button_index == MOUSE_BUTTON_LEFT:
			if mb.pressed:
				_orbit_dragging = true
				_last_pointer_x = mb.position.x
				var hit_id: StringName = _raycast_target(mb.position)
				if hit_id != &"":
					slot_or_port_activated.emit(hit_id, &"touch")
			else:
				_orbit_dragging = false
	elif event is InputEventMouseMotion and _orbit_dragging:
		var mm: InputEventMouseMotion = event
		var dx: float = mm.position.x - _last_pointer_x
		_last_pointer_x = mm.position.x
		if case_root != null:
			var base_y: float = PI if _is_flipped else 0.0
			case_root.rotation.y = clampf(case_root.rotation.y + dx * 0.008, base_y - 0.65, base_y + 0.65)

func _raycast_target(local_pos: Vector2) -> StringName:
	if camera_3d == null or get_world_3d() == null:
		return &""
	var origin: Vector3 = camera_3d.project_ray_origin(local_pos)
	var dir: Vector3 = camera_3d.project_ray_normal(local_pos)
	var query := PhysicsRayQueryParameters3D.create(origin, origin + dir * 25.0)
	query.collide_with_areas = true
	query.collide_with_bodies = false
	var hit: Dictionary = get_world_3d().direct_space_state.intersect_ray(query)
	if hit.is_empty():
		return &""
	var collider: Object = hit.get("collider", null)
	if collider is Area3D:
		return StringName((collider as Area3D).name)
	return &""

func toggle_explode() -> void:
	var target: float = 0.0 if _explode_ratio > 0.5 else 1.0
	var dur: float = _get_motion_duration(0.6)
	cancel_active_tweens()
	if dur <= 0.001:
		scrub_explode(target)
		return
	_active_tween = create_tween()
	_active_tween.tween_method(scrub_explode, _explode_ratio, target, dur)

func scrub_explode(ratio: float) -> void:
	_explode_ratio = clampf(ratio, 0.0, 1.0)
	for item: Dictionary in _explode_items:
		var n: Node3D = item["node"]
		var b: Vector3 = item["base_pos"]
		var e: Vector3 = item["explode_pos"]
		n.position = b.lerp(e, _explode_ratio)
	explode_progress_changed.emit(_explode_ratio)

func flip_case() -> void:
	_is_flipped = not _is_flipped
	var target_yaw: float = PI if _is_flipped else 0.0
	var dur: float = _get_motion_duration(0.5)
	cancel_active_tweens()
	if case_root != null:
		if dur <= 0.001:
			case_root.rotation.y = target_yaw
		else:
			_active_tween = create_tween()
			_active_tween.tween_property(case_root, "rotation:y", target_yaw, dur)
	# 切换正反面射线热区可见性，避免误点背面端口
	for key: Variant in _slot_areas.keys():
		var k: StringName = key
		var area: Area3D = _slot_areas[k]
		var is_port: bool = String(k).begins_with("port_")
		area.input_ray_pickable = is_port if _is_flipped else (not is_port)

func sync_from_state(state: HardwareCourseState) -> void:
	for slot_key: StringName in [&"slot_cpu", &"slot_ram", &"slot_gpu"]:
		var installed: StringName = state.installed_slots.get(slot_key, &"")
		if _part_meshes.has(slot_key):
			(_part_meshes[slot_key] as MeshInstance3D).visible = (installed != &"")
		if _slot_meshes.has(slot_key):
			var mat: ShaderMaterial = (_slot_meshes[slot_key] as MeshInstance3D).material_override as ShaderMaterial
			if mat != null:
				var expect: StringName = StringName(String(slot_key).trim_prefix("slot_"))
				var is_target_hint: bool = (state.picked_part == expect and installed == &"")
				mat.set_shader_parameter("highlight_mode", 2 if is_target_hint else 0)
				mat.set_shader_parameter("highlight_strength", 0.85 if is_target_hint else 0.0)

func highlight_slot_error(slot_id: StringName) -> void:
	if _slot_meshes.has(slot_id):
		var mat: ShaderMaterial = (_slot_meshes[slot_id] as MeshInstance3D).material_override as ShaderMaterial
		if mat != null:
			mat.set_shader_parameter("highlight_mode", 3)
			mat.set_shader_parameter("highlight_strength", 1.0)

func clear_error_highlights() -> void:
	for key: Variant in _slot_meshes.keys():
		var mat: ShaderMaterial = (_slot_meshes[key] as MeshInstance3D).material_override as ShaderMaterial
		if mat != null and int(mat.get_shader_parameter("highlight_mode")) == 3:
			mat.set_shader_parameter("highlight_mode", 0)
			mat.set_shader_parameter("highlight_strength", 0.0)

func reset_visuals() -> void:
	cancel_active_tweens()
	scrub_explode(0.0)
	_is_flipped = false
	if case_root != null:
		case_root.rotation.y = 0.0
	clear_error_highlights()

func cancel_active_tweens() -> void:
	if _active_tween != null and _active_tween.is_running():
		_active_tween.kill()
	_active_tween = null

func get_projected_label_positions() -> Dictionary:
	var out: Dictionary = {}
	if camera_3d == null:
		return out
	for key: Variant in _label_anchors.keys():
		var m: Marker3D = _label_anchors[key]
		if not camera_3d.is_position_behind(m.global_position):
			out[key] = camera_3d.unproject_position(m.global_position)
	return out

func _get_motion_duration(default_sec: float) -> float:
	var tm: Node = get_node_or_null("/root/ThemeManager")
	if tm != null and bool(tm.get("reduce_motion")):
		return 0.0
	return default_sec
```

### 3.6 `RenderMode.FALLBACK_2D` 完整回退策略（`fallback_2d_stage.gd`）

1. **触发条件**：① 检测到 `DisplayServer.get_name() == "headless"`（Docker CI 自动）；② 用户点击顶栏 `RenderFallbackToggle` 手动切换；③ 底层 GPU 驱动降级无法创建 3D `SubViewport`。
2. **零逻辑重复原则**：`Fallback2DStage` 绝不自己存业务状态；所有按钮点击同样构造 `ActionPayload` 并通过 `action_requested` 信号交由 `HardwareCourseRoot.dispatch_action()` 统一驱动 `HardwareCourseState`。
3. **白板同款 2D 呈现规范**：
   - 使用粗圆角 `StyleBoxFlat`（`corner_radius=16`、`border_width=3`）绘制 4 个独立子舞台视图容器：`View_Recognize`（桌面 4 槽 + 4 张可贴标签 + 4 个内部部件分类箱）、`View_Wiring`（PC/PS5 切换按钮 + 「翻面看接口」视图切换 + HDMI/DP 大方框端口热区 `>= 96×72`）、`View_Cleaning`（电源开关 + 墙插拔电按钮 + 工具架 + 显式 `轻擦 / 重压` 按钮 + 上/中/下 3 块屏幕分区大热区）、`View_Assemble`（主板大底板 + CPU/RAM/GPU 3 个大字带框槽位 `>= 140×84`）。
   - **错误高亮**：当 `state.last_error_slot == slot_id` 且 `realtime_error_enabled == true` 时，将该 2D 槽位边框设为高对比警示红 + 显式 `[错误]` 图标标签，关闭动画与音效后依然清晰可辨。

```gdscript
# res://plugins/courses/hardware_sim/stages/fallback_2d_stage.gd
class_name Fallback2DStage
extends Control

signal action_requested(payload: ActionPayload)

@onready var views_root: Control = %ViewsRoot

func sync_from_state(state: HardwareCourseState, _catalog: Dictionary) -> void:
	# 按 state.current_stage 切换对应 2D 子视图，并刷新每个按钮文本/图标与错误红框
	for child: Node in views_root.get_children():
		if child is Control:
			(child as Control).visible = (child.name == _stage_node_name(state.current_stage))

func _stage_node_name(stage: HardwareCourseState.Stage) -> String:
	match stage:
		HardwareCourseState.Stage.RECOGNIZE:
			return "View_Recognize"
		HardwareCourseState.Stage.WIRING:
			return "View_Wiring"
		HardwareCourseState.Stage.CLEANING:
			return "View_Cleaning"
		HardwareCourseState.Stage.ERROR_MUSEUM:
			return "View_ErrorMuseum"
		_:
			return "View_Assemble"

func _emit_slot_tap(action_id: StringName, target_id: StringName, slot_id: StringName, source: StringName = &"touch") -> void:
	action_requested.emit(ActionPayload.new(action_id, target_id, slot_id, {}, source))
```

---

## 4. 纯逻辑状态机、全量状态转移表与边界异常矩阵

### 4.1 `HardwareCourseState` 完整代码（`res://plugins/courses/hardware_sim/state/hardware_course_state.gd`）

> 继承 `RefCounted`，不依赖任何场景树节点，Docker Headless 测试直接 `HardwareCourseState.new()` 实例化运行。

```gdscript
# res://plugins/courses/hardware_sim/state/hardware_course_state.gd
class_name HardwareCourseState
extends RefCounted

enum Stage { RECOGNIZE, WIRING, CLEANING, ASSEMBLE, ERROR_MUSEUM }
enum CleanLevel { LIGHT, HEAVY }
enum CleanTool { NONE, MICROFIBER_CLOTH, SAFE_SPRAY, TISSUE, CORROSIVE_CLEANER }

var current_stage: Stage = Stage.RECOGNIZE
var case_flipped: bool = false
var realtime_error_enabled: bool = true
var last_error_code: StringName = &""
var last_error_slot: StringName = &""
var last_error_message: String = ""
var active_inspector_id: StringName = &""

# --- 1. 认识电脑状态 ---
var picked_recognize_item: StringName = &""
var picked_label_id: StringName = &""
var picked_internal_card: StringName = &""
var desktop_slots: Dictionary = {
	&"slot_host": &"",
	&"slot_monitor": &"",
	&"slot_keyboard": &"",
	&"slot_mouse": &""
}
var device_labels: Dictionary = {
	&"host": &"",
	&"monitor": &"",
	&"keyboard": &"",
	&"mouse": &""
}
var internal_bins: Dictionary = {
	&"cpu": false,
	&"ram": false,
	&"gpu": false,
	&"storage": false
}
var recognize_quiz_answered: bool = false # 仅巩固复核，严禁参与通关判定

# --- 2. 虚拟连线状态（PC 与 PS5 独立状态） ---
var active_wire_scene: StringName = &"pc_to_monitor" # &"pc_to_monitor" | &"ps5_to_monitor"
var picked_cable: StringName = &""
var wire_connections: Dictionary = {
	&"pc_to_monitor": {
		&"cable": &"",
		&"source_port": &"",
		&"target_port": &"",
		&"connected": false
	},
	&"ps5_to_monitor": {
		&"cable": &"",
		&"source_port": &"",
		&"target_port": &"",
		&"connected": false
	}
}

# --- 3. 虚拟清洁台状态（3 分区 + 显式轻擦/重压档位） ---
var clean_power_on: bool = true
var clean_plugged_in: bool = true
var clean_tool: CleanTool = CleanTool.NONE
var clean_level: CleanLevel = CleanLevel.LIGHT
var clean_zones: Dictionary = {
	&"top": &"dirty",      # dirty | clean | scratched | wet_damaged
	&"middle": &"dirty",
	&"bottom": &"dirty"
}
var clean_tools_stowed: bool = false
var clean_history: Array[Dictionary] = []

# --- 4. 虚拟装机状态 ---
var custom_pc_name: String = "小箱一号" # E1 养成起名
var picked_part: StringName = &""
var installed_slots: Dictionary = {
	&"slot_cpu": &"",
	&"slot_ram": &"",
	&"slot_gpu": &""
}
var assemble_undo_stack: Array[Dictionary] = [] # 铁律：仅记录成功装入/取下动作，失败绝不入栈
var explode_preview_ratio: float = 0.0          # 纯教学辅助，绝不改变通关状态
var bypass_blocked_count: int = 0

func reset_all() -> void:
	current_stage = Stage.RECOGNIZE
	case_flipped = false
	last_error_code = &""
	last_error_slot = &""
	last_error_message = ""
	active_inspector_id = &""

	picked_recognize_item = &""
	picked_label_id = &""
	picked_internal_card = &""
	for k: Variant in desktop_slots.keys():
		desktop_slots[k] = &""
	for k: Variant in device_labels.keys():
		device_labels[k] = &""
	for k: Variant in internal_bins.keys():
		internal_bins[k] = false
	recognize_quiz_answered = false

	active_wire_scene = &"pc_to_monitor"
	picked_cable = &""
	for s_key: Variant in wire_connections.keys():
		wire_connections[s_key] = { &"cable": &"", &"source_port": &"", &"target_port": &"", &"connected": false }

	clean_power_on = true
	clean_plugged_in = true
	clean_tool = CleanTool.NONE
	clean_level = CleanLevel.LIGHT
	for z_key: Variant in clean_zones.keys():
		clean_zones[z_key] = &"dirty"
	clean_tools_stowed = false
	clean_history.clear()

	picked_part = &""
	for a_key: Variant in installed_slots.keys():
		installed_slots[a_key] = &""
	assemble_undo_stack.clear()
	explode_preview_ratio = 0.0

func is_desk_placed_done() -> bool:
	return desktop_slots[&"slot_host"] == &"host" \
		and desktop_slots[&"slot_monitor"] == &"monitor" \
		and desktop_slots[&"slot_keyboard"] == &"keyboard" \
		and desktop_slots[&"slot_mouse"] == &"mouse"

func is_labels_done() -> bool:
	return device_labels[&"host"] == &"host" \
		and device_labels[&"monitor"] == &"monitor" \
		and device_labels[&"keyboard"] == &"keyboard" \
		and device_labels[&"mouse"] == &"mouse"

func is_bins_done() -> bool:
	return bool(internal_bins[&"cpu"]) and bool(internal_bins[&"ram"]) \
		and bool(internal_bins[&"gpu"]) and bool(internal_bins[&"storage"])

func is_recognize_done() -> bool:
	return is_desk_placed_done() and is_labels_done() and is_bins_done()

func is_wiring_done() -> bool:
	return bool(wire_connections[&"pc_to_monitor"][&"connected"]) \
		and bool(wire_connections[&"ps5_to_monitor"][&"connected"])

func is_cleaning_done() -> bool:
	return (not clean_power_on) and (not clean_plugged_in) \
		and clean_zones[&"top"] == &"clean" \
		and clean_zones[&"middle"] == &"clean" \
		and clean_zones[&"bottom"] == &"clean" \
		and clean_tools_stowed

func is_assemble_done() -> bool:
	return installed_slots[&"slot_cpu"] == &"cpu" \
		and installed_slots[&"slot_ram"] == &"ram" \
		and installed_slots[&"slot_gpu"] == &"gpu"

func get_completed_step_ids() -> Array[StringName]:
	var steps: Array[StringName] = []
	if is_desk_placed_done():
		steps.append(&"hw_recognize_place_devices")
	if is_labels_done():
		steps.append(&"hw_recognize_label_devices")
	if is_bins_done():
		steps.append(&"hw_recognize_sort_internal")
	if bool(wire_connections[&"pc_to_monitor"][&"connected"]):
		steps.append(&"hw_wire_pc_hdmi")
	if bool(wire_connections[&"ps5_to_monitor"][&"connected"]):
		steps.append(&"hw_wire_ps5_hdmi")
	if not clean_power_on:
		steps.append(&"hw_clean_power_off")
	if not clean_plugged_in:
		steps.append(&"hw_clean_unplug")
	if is_cleaning_done():
		steps.append(&"hw_clean_wipe_zones")
	if is_assemble_done():
		steps.append(&"hw_assemble_core_parts")
	return steps

func to_completion_snapshot(total_steps: int = 9) -> CompletionSnapshot:
	var snap := CompletionSnapshot.new()
	var completed: Array[StringName] = get_completed_step_ids()
	snap.completed_steps = completed
	snap.total_required_steps = total_steps
	snap.verified_by_sim_state = true
	snap.bypass_blocked_count = bypass_blocked_count
	snap.is_completed = is_recognize_done() and is_wiring_done() and is_cleaning_done() and is_assemble_done()
	return snap

func get_stage_display_name() -> String:
	match current_stage:
		Stage.RECOGNIZE:
			return "3. 认配件与桌面"
		Stage.WIRING:
			return "4. 翻面虚拟连线"
		Stage.CLEANING:
			return "6. 保养与安全清洁"
		Stage.ASSEMBLE:
			return "2. 虚拟装机练习"
		Stage.ERROR_MUSEUM:
			return "错. 错误博物馆"
	return "硬件模拟"

func get_active_inspector_id() -> StringName:
	if active_inspector_id != &"":
		return active_inspector_id
	if picked_part != &"":
		return picked_part
	if picked_recognize_item != &"":
		return picked_recognize_item
	if picked_internal_card != &"":
		return picked_internal_card
	return &""

func get_state_snapshot() -> Dictionary:
	return {
		"current_stage": int(current_stage),
		"case_flipped": case_flipped,
		"realtime_error_enabled": realtime_error_enabled,
		"custom_pc_name": custom_pc_name,
		"desktop_slots": desktop_slots.duplicate(true),
		"device_labels": device_labels.duplicate(true),
		"internal_bins": internal_bins.duplicate(true),
		"active_wire_scene": String(active_wire_scene),
		"picked_cable": String(picked_cable),
		"wire_connections": wire_connections.duplicate(true),
		"clean_power_on": clean_power_on,
		"clean_plugged_in": clean_plugged_in,
		"clean_tool": int(clean_tool),
		"clean_level": int(clean_level),
		"clean_zones": clean_zones.duplicate(true),
		"clean_tools_stowed": clean_tools_stowed,
		"clean_history": clean_history.duplicate(true),
		"picked_part": String(picked_part),
		"installed_slots": installed_slots.duplicate(true),
		"assemble_undo_stack": assemble_undo_stack.duplicate(true),
		"bypass_blocked_count": bypass_blocked_count
	}

func restore_state_snapshot(snap: Dictionary) -> void:
	if snap.is_empty():
		return
	current_stage = int(snap.get("current_stage", int(Stage.RECOGNIZE))) as Stage
	case_flipped = bool(snap.get("case_flipped", false))
	realtime_error_enabled = bool(snap.get("realtime_error_enabled", true))
	custom_pc_name = str(snap.get("custom_pc_name", "小箱一号"))
	if snap.has("desktop_slots") and snap["desktop_slots"] is Dictionary:
		desktop_slots = (snap["desktop_slots"] as Dictionary).duplicate(true)
	if snap.has("device_labels") and snap["device_labels"] is Dictionary:
		device_labels = (snap["device_labels"] as Dictionary).duplicate(true)
	if snap.has("internal_bins") and snap["internal_bins"] is Dictionary:
		internal_bins = (snap["internal_bins"] as Dictionary).duplicate(true)
	active_wire_scene = StringName(str(snap.get("active_wire_scene", "pc_to_monitor")))
	picked_cable = StringName(str(snap.get("picked_cable", "")))
	if snap.has("wire_connections") and snap["wire_connections"] is Dictionary:
		wire_connections = (snap["wire_connections"] as Dictionary).duplicate(true)
	clean_power_on = bool(snap.get("clean_power_on", true))
	clean_plugged_in = bool(snap.get("clean_plugged_in", true))
	clean_tool = int(snap.get("clean_tool", int(CleanTool.NONE))) as CleanTool
	clean_level = int(snap.get("clean_level", int(CleanLevel.LIGHT))) as CleanLevel
	if snap.has("clean_zones") and snap["clean_zones"] is Dictionary:
		clean_zones = (snap["clean_zones"] as Dictionary).duplicate(true)
	clean_tools_stowed = bool(snap.get("clean_tools_stowed", false))
	picked_part = StringName(str(snap.get("picked_part", "")))
	if snap.has("installed_slots") and snap["installed_slots"] is Dictionary:
		installed_slots = (snap["installed_slots"] as Dictionary).duplicate(true)
	bypass_blocked_count = int(snap.get("bypass_blocked_count", 0))
```

### 4.2 `HardwareActionDispatcher` 完整核心代码（`res://plugins/courses/hardware_sim/state/hardware_action_dispatcher.gd`）

```gdscript
# res://plugins/courses/hardware_sim/state/hardware_action_dispatcher.gd
class_name HardwareActionDispatcher
extends RefCounted

const BYPASS_ACTIONS: Array[StringName] = [&"skip", &"force_complete", &"auto_solve", &"finish_by_quiz"]

var _state: HardwareCourseState
var _catalog: Dictionary
var _personas: Dictionary
var _wiring_rules: Dictionary
var _cleaning_rules: Dictionary

func _init(
	p_state: HardwareCourseState,
	p_catalog: Dictionary = {},
	p_personas: Dictionary = {},
	p_wiring_rules: Dictionary = {},
	p_cleaning_rules: Dictionary = {}
) -> void:
	_state = p_state
	_catalog = p_catalog
	_personas = p_personas
	_wiring_rules = p_wiring_rules
	_cleaning_rules = p_cleaning_rules

func execute(payload: ActionPayload) -> Dictionary:
	# 1. 硬拦截任何旁路动作
	if payload.action_id in BYPASS_ACTIONS:
		_state.bypass_blocked_count += 1
		return _pack_err(&"BYPASS_FORBIDDEN", "hw.err.bypass_forbidden", "本课程禁止跳过或直接通关，请亲手完成模拟操作。", &"")

	match payload.action_id:
		# --- 全局 / 导航 / 教学辅助（不计入通关） ---
		&"switch_stage":
			_state.current_stage = int(payload.params.get("stage", int(HardwareCourseState.Stage.RECOGNIZE))) as HardwareCourseState.Stage
			return _pack_ok("hw.nav.stage_changed", "已切换学习环节", false, &"info", &"neutral", &"")
		&"flip_case":
			_state.case_flipped = not _state.case_flipped
			return _pack_ok("hw.nav.case_flipped", "已翻转机箱观察端口" if _state.case_flipped else "已转回主板正面", false, &"flip", &"neutral", &"ui_click")
		&"play_explode_preview":
			_state.explode_preview_ratio = clampf(float(payload.params.get("ratio", 1.0)), 0.0, 1.0)
			return _pack_ok("hw.hint.explode_viewed", "大爆炸图仅作结构讲解，不代替装机操作", false, &"explode", &"thinking", &"")
		&"answer_review_quiz":
			_state.recognize_quiz_answered = true
			return _pack_ok("hw.quiz.recorded", "复核问答已记录（不代替动手通关）", false, &"quiz", &"happy", &"")
		&"set_custom_pc_name":
			var new_name: String = str(payload.params.get("name", "")).strip_edges()
			if new_name.is_empty():
				return _pack_err(&"EMPTY_NAME", "hw.err.empty_name", "请给你的虚拟电脑起个名字", &"")
			_state.custom_pc_name = new_name.substr(0, 16)
			return _pack_ok("hw.e1.named", "已命名：%s" % _state.custom_pc_name, false, &"mascot", &"happy", &"")
		&"reset_module", &"reset_stage":
			_state.reset_all()
			return _pack_ok("hw.reset.done", "已重置全部模拟状态与完成标记", true, &"reset", &"neutral", &"ui_click")

		# --- 环节 1：认识电脑 ---
		&"pick_recognize_item":
			_state.picked_recognize_item = payload.target_id
			_state.active_inspector_id = payload.target_id
			return _pack_ok("hw.rec.picked", "已拿起 %s，请点桌面对应位置放下" % String(payload.target_id), false, &"pick", &"neutral", &"ui_click")
		&"place_desktop_device":
			return _handle_place_desktop(payload.target_id, payload.slot_id)
		&"attach_device_label":
			return _handle_attach_label(payload.target_id, payload.slot_id)
		&"sort_internal_card":
			return _handle_sort_internal(payload.target_id, payload.slot_id)

		# --- 环节 2：虚拟连线 ---
		&"switch_wire_scene":
			if payload.target_id not in [&"pc_to_monitor", &"ps5_to_monitor"]:
				return _pack_err(&"INVALID_SCENE", "hw.err.invalid_wire_scene", "未知连线场景", &"")
			_state.active_wire_scene = payload.target_id
			_state.picked_cable = &""
			return _pack_ok("hw.wire.scene_switched", "已切换连线场景（原场景状态保留）", false, &"cable", &"neutral", &"ui_click")
		&"pick_cable":
			_state.picked_cable = payload.target_id
			return _pack_ok("hw.wire.cable_picked", "已拿起 %s 线材，请依次点选两端接口（仅模拟，不指示拔插真实线缆）" % String(payload.target_id), false, &"cable", &"neutral", &"ui_click")
		&"connect_port":
			return _handle_connect_port(payload.target_id, payload.slot_id)
		&"unplug_wire":
			return _handle_unplug_wire(payload.target_id)

		# --- 环节 3：保养判断 ---
		&"toggle_power":
			_state.clean_power_on = not _state.clean_power_on
			return _pack_ok("hw.clean.power", "已关闭电源" if not _state.clean_power_on else "已开启电源", true, &"power", &"neutral", &"ui_click")
		&"unplug_power":
			if _state.clean_power_on:
				return _pack_err(&"POWER_STILL_ON", "hw.err.power_on_unplug", "请先点电源键关机，再拔除电源插头", &"")
			_state.clean_plugged_in = false
			return _pack_ok("hw.clean.unplugged", "已安全拔除电源插头（仅模拟）", true, &"plug", &"happy", &"unplug_pop")
		&"select_clean_tool":
			return _handle_select_clean_tool(payload.target_id)
		&"set_clean_level":
			_state.clean_level = HardwareCourseState.CleanLevel.HEAVY if payload.target_id == &"heavy" else HardwareCourseState.CleanLevel.LIGHT
			return _pack_ok("hw.clean.level_set", "已切换至「%s」档位" % ("重压" if _state.clean_level == HardwareCourseState.CleanLevel.HEAVY else "轻擦"), false, &"clean", &"neutral", &"ui_click")
		&"wipe_screen_zone":
			return _handle_wipe_zone(payload.slot_id)
		&"undo_clean_step":
			return _handle_undo_clean()
		&"stow_tools":
			return _handle_stow_tools()

		# --- 环节 4：虚拟装机 ---
		&"pick_part":
			_state.picked_part = payload.target_id
			_state.active_inspector_id = payload.target_id
			return _pack_ok("hw.asm.picked", "已拿起 %s，请点主板对应高亮槽位" % String(payload.target_id), false, &"pick", &"neutral", &"ui_click")
		&"install_part":
			return _handle_install_part(payload.target_id, payload.slot_id)
		&"remove_installed_part":
			return _handle_remove_part(payload.slot_id)
		&"undo_assemble":
			return _handle_undo_assemble()

	return _pack_err(&"UNKNOWN_ACTION", "hw.err.unknown_action", "未知硬件模拟动作：%s" % String(payload.action_id), &"")

func _handle_place_desktop(device_id: StringName, slot_id: StringName) -> Dictionary:
	var expected: Dictionary = {
		&"slot_host": &"host",
		&"slot_monitor": &"monitor",
		&"slot_keyboard": &"keyboard",
		&"slot_mouse": &"mouse"
	}
	if not expected.has(slot_id):
		return _pack_err(&"INVALID_DESK_SLOT", "hw.err.desk_invalid", "这里不是桌面设备位，组件已回到零件盘", slot_id)
	if expected[slot_id] != device_id:
		_state.picked_recognize_item = &""
		var reason: String = "主机负责计算与存储，显示器负责把画面画出来，两者不能放混位置。"
		return _pack_err(&"WRONG_DESK_SLOT", "hw.err.desk_mismatch", reason, slot_id)
	if _state.desktop_slots[slot_id] == device_id:
		return _pack_ok("hw.rec.already_placed", "该设备已就位", false, &"check", &"happy", &"")
	_state.desktop_slots[slot_id] = device_id
	_state.picked_recognize_item = &""
	_state.active_inspector_id = device_id
	return _pack_ok("hw.rec.placed", "已正确落位：%s" % String(device_id), true, &"check", &"happy", &"install_click")

func _handle_attach_label(label_id: StringName, device_id: StringName) -> Dictionary:
	if not _state.device_labels.has(device_id):
		return _pack_err(&"UNKNOWN_DEVICE", "hw.err.unknown_device", "目标设备不存在", device_id)
	var slot_for_dev: StringName = StringName("slot_" + String(device_id))
	if _state.desktop_slots.get(slot_for_dev, &"") != device_id:
		return _pack_err(&"DEVICE_NOT_PLACED", "hw.err.place_before_label", "请先把设备摆放到桌面正确位置，再贴名称标签", slot_for_dev)
	if label_id != device_id:
		return _pack_err(&"WRONG_LABEL", "hw.err.label_mismatch", "标签与设备用途不符，请区分主机计算与显示器输出，已弹回重选", slot_for_dev)
	_state.device_labels[device_id] = label_id
	return _pack_ok("hw.rec.labeled", "标签贴合正确，设备已点亮！", true, &"light_on", &"happy", &"install_click")

func _handle_sort_internal(card_id: StringName, bin_id: StringName) -> Dictionary:
	if not _state.internal_bins.has(card_id):
		return _pack_err(&"UNKNOWN_CARD", "hw.err.unknown_card", "未知内部部件卡", bin_id)
	if card_id != bin_id:
		return _pack_err(&"WRONG_BIN", "hw.err.bin_mismatch", "分类错误：内存负责运行暂存、显存专管图形渲染、硬盘负责长期存储（具体配置以设备为准）", bin_id)
	_state.internal_bins[card_id] = true
	_state.active_inspector_id = card_id
	return _pack_ok("hw.rec.binned", "分类箱计数 +1：%s 已归类" % String(card_id), true, &"bin_ok", &"happy", &"install_click")

func _handle_connect_port(cable_id: StringName, port_id: StringName) -> Dictionary:
	var cable: StringName = cable_id if cable_id != &"" else _state.picked_cable
	if cable == &"":
		return _pack_err(&"NO_CABLE_PICKED", "hw.err.no_cable", "请先从线盒拿起一根线材", port_id)
	var scene_key: StringName = _state.active_wire_scene
	var conn: Dictionary = _state.wire_connections[scene_key]

	if cable == &"dp" and String(port_id).ends_with("_hdmi"):
		return _pack_err(&"PORT_CABLE_MISMATCH", "hw.err.dp_to_hdmi", "线头停在端口外：这是 HDMI 口，DP 接口带有斜角且协议不同；注意 USB-C 外形相同也不代表都支持视频/供电", port_id)

	var valid_src: StringName = &"port_pc_hdmi" if scene_key == &"pc_to_monitor" else &"port_ps5_hdmi"
	var valid_dst: StringName = &"port_monitor_hdmi"
	if cable != &"hdmi":
		return _pack_err(&"UNSUPPORTED_CABLE", "hw.err.wrong_cable", "当前仅模拟接通 HDMI 显示信号（仅模拟，不指示拔插真实线缆）", port_id)

	if port_id == valid_src:
		conn[&"cable"] = &"hdmi"
		conn[&"source_port"] = valid_src
		var both: bool = (conn[&"target_port"] == valid_dst)
		conn[&"connected"] = both
		return _pack_ok("hw.wire.src_ok", "一端已接好，请再点显示器 HDMI 口" if not both else "信号已接通！", true, &"cable_ok", &"happy", &"install_click")
	elif port_id == valid_dst:
		if conn[&"source_port"] != valid_src:
			return _pack_err(&"CONNECT_SOURCE_FIRST", "hw.err.src_first", "请先接好主机/游戏机侧 HDMI 端口", port_id)
		conn[&"target_port"] = valid_dst
		conn[&"connected"] = true
		_state.picked_cable = &""
		return _pack_ok("hw.wire.connected", "信号已接通（仅模拟，不指示拔插真实线缆）", true, &"cable_ok", &"happy", &"install_click")

	return _pack_err(&"WRONG_PORT_FOR_SCENE", "hw.err.wrong_port", "该端口不属于当前场景的正确 HDMI 链路", port_id)

func _handle_unplug_wire(scene_override: StringName) -> Dictionary:
	var scene_key: StringName = scene_override if scene_override != &"" else _state.active_wire_scene
	if not _state.wire_connections.has(scene_key):
		return _pack_err(&"INVALID_SCENE", "hw.err.invalid_scene", "场景不存在", &"")
	var conn: Dictionary = _state.wire_connections[scene_key]
	if conn[&"source_port"] == &"" and conn[&"target_port"] == &"":
		return _pack_err(&"NOTHING_TO_UNPLUG", "hw.err.no_wire", "当前没有可拔出的线缆", &"")
	_state.wire_connections[scene_key] = { &"cable": &"", &"source_port": &"", &"target_port": &"", &"connected": false }
	return _pack_ok("hw.wire.unplugged", "已拔出模拟线缆，端口恢复为空", true, &"unplug", &"neutral", &"unplug_pop")

func _handle_select_clean_tool(tool_id: StringName) -> Dictionary:
	if _state.clean_power_on:
		return _pack_err(&"POWER_ON_TOOL_BLOCK", "hw.err.power_first", "安全拦截：请先点电源键关机，再拿取清洁工具", &"")
	match tool_id:
		&"microfiber_cloth":
			_state.clean_tool = HardwareCourseState.CleanTool.MICROFIBER_CLOTH
			return _pack_ok("hw.clean.tool_cloth", "已拿起超细纤维布，请确认档位为「轻擦」", false, &"cloth", &"neutral", &"ui_click")
		&"safe_spray":
			if _state.clean_plugged_in:
				return _pack_err(&"PLUGGED_IN_SPRAY", "hw.err.unplug_before_spray", "带电喷液风险：请先拔除电源插头，且勿直接对屏幕喷液（仅模拟）", &"")
			_state.clean_tool = HardwareCourseState.CleanTool.SAFE_SPRAY
			return _pack_ok("hw.clean.tool_spray", "已选用温和屏幕清洁剂（建议先喷在布上，轻擦即可）", false, &"spray", &"neutral", &"ui_click")
		&"tissue":
			_state.clean_tool = HardwareCourseState.CleanTool.TISSUE
			return _pack_ok("hw.clean.tool_tissue", "提示：粗糙纸巾可能刮伤屏幕镀膜，建议换用超细纤维布", false, &"warning", &"confused", &"ui_click")
		&"corrosive_cleaner":
			_state.clean_tool = HardwareCourseState.CleanTool.CORROSIVE_CLEANER
			return _pack_err(&"CORROSIVE_RISK", "hw.err.corrosive", "危险警示：腐蚀性清洁剂会破坏屏幕防眩光镀膜！请放回并换用超细纤维布", &"")
	return _pack_err(&"UNKNOWN_TOOL", "hw.err.unknown_tool", "未知清洁工具", &"")

func _handle_wipe_zone(zone_id: StringName) -> Dictionary:
	if not _state.clean_zones.has(zone_id):
		return _pack_err(&"INVALID_ZONE", "hw.err.invalid_zone", "请点选屏幕上 / 中 / 下三个分区", zone_id)
	if _state.clean_power_on or _state.clean_plugged_in:
		return _pack_err(&"UNSAFE_LIVE_WIPE", "hw.err.live_wipe", "安全拦截：未关机或未拔电时禁止带电擦拭/喷液，有短路进液风险！", zone_id)
	if _state.clean_tool == HardwareCourseState.CleanTool.NONE:
		return _pack_err(&"NO_CLEAN_TOOL", "hw.err.no_tool", "请先从工具架拿起超细纤维布", zone_id)
	if _state.clean_tool == HardwareCourseState.CleanTool.CORROSIVE_CLEANER or _state.clean_tool == HardwareCourseState.CleanTool.TISSUE:
		_state.clean_history.append({ "zone": zone_id, "prev": _state.clean_zones[zone_id] })
		_state.clean_zones[zone_id] = &"scratched"
		return _pack_err(&"DAMAGED_BY_TOOL", "hw.err.tool_damage", "屏幕出现镀膜损伤/划痕警示！请点「撤销这一步」并换超细纤维布", zone_id)
	if _state.clean_level == HardwareCourseState.CleanLevel.HEAVY:
		_state.clean_history.append({ "zone": zone_id, "prev": _state.clean_zones[zone_id] })
		_state.clean_zones[zone_id] = &"scratched"
		return _pack_err(&"HEAVY_PRESSURE_SCRATCH", "hw.err.heavy_scratch", "「重压」档导致屏幕出现卡通划痕警示！请切回「轻擦」档并撤销重擦", zone_id)

	_state.clean_history.append({ "zone": zone_id, "prev": _state.clean_zones[zone_id] })
	_state.clean_zones[zone_id] = &"clean"
	return _pack_ok("hw.clean.zone_ok", "分区 %s 已轻擦干净" % String(zone_id), true, &"clean_ok", &"happy", &"install_click")

func _handle_undo_clean() -> Dictionary:
	if _state.clean_history.is_empty():
		return _pack_err(&"CLEAN_UNDO_EMPTY", "hw.err.undo_empty", "没有可撤销的擦拭步骤", &"")
	var last: Dictionary = _state.clean_history.pop_back()
	var z: StringName = last["zone"]
	_state.clean_zones[z] = last["prev"]
	return _pack_ok("hw.clean.undone", "已撤销 %s 分区上一步痕迹" % String(z), true, &"undo", &"neutral", &"ui_click")

func _handle_stow_tools() -> Dictionary:
	if _state.clean_zones[&"top"] != &"clean" or _state.clean_zones[&"middle"] != &"clean" or _state.clean_zones[&"bottom"] != &"clean":
		return _pack_err(&"ZONES_NOT_CLEAN", "hw.err.zones_incomplete", "请先使用「轻擦」档擦净上、中、下全部三个分区，再收起工具", &"")
	_state.clean_tools_stowed = true
	return _pack_ok("hw.clean.all_done", "屏幕已清洁！提示：不同设备具体方法以厂商说明为准，异常异味或进液请停止并求助专业人员", true, &"all_done", &"happy", &"install_click")

func _handle_install_part(part_id: StringName, slot_id: StringName) -> Dictionary:
	var chosen: StringName = part_id if part_id != &"" else _state.picked_part
	if chosen == &"":
		return _pack_err(&"NO_PART_PICKED", "hw.err.no_part", "请先从底部「配件」托盘点选 CPU、内存或显卡", slot_id)
	if not _state.installed_slots.has(slot_id):
		return _pack_err(&"INVALID_AREA", "hw.err.invalid_slot_area", "这里不是主板插槽，已将部件退回零件盘（不入撤销栈）", slot_id)
	if _state.installed_slots[slot_id] != &"":
		return _pack_err(&"SLOT_OCCUPIED", "hw.err.slot_occupied", "该槽位已被占用！可先点「取下」再重新装入", slot_id)
	for k: Variant in _state.installed_slots.keys():
		if _state.installed_slots[k] == chosen:
			return _pack_err(&"DUPLICATE_PART", "hw.err.duplicate_part", "%s 已经装在主板上了，同一配件不能占用多个槽" % String(chosen), slot_id)

	var expected_slot: StringName = StringName("slot_" + String(chosen))
	if slot_id != expected_slot:
		var persona_msg: String = _get_persona_error_line(chosen, slot_id)
		_state.picked_part = &""
		return _pack_err(&"WRONG_SLOT", "hw.err.wrong_slot", persona_msg, slot_id)

	_state.installed_slots[slot_id] = chosen
	_state.picked_part = &""
	_state.active_inspector_id = chosen
	_state.assemble_undo_stack.append({ "op": &"install", "slot": slot_id, "part": chosen })
	return _pack_ok("hw.asm.installed", "%s 装入到位！（%s 成长台词：感觉更有精神了！）" % [String(chosen).to_upper(), _state.custom_pc_name], true, &"part_ok", &"happy", &"install_click")

func _handle_remove_part(slot_id: StringName) -> Dictionary:
	if not _state.installed_slots.has(slot_id) or _state.installed_slots[slot_id] == &"":
		return _pack_err(&"SLOT_EMPTY", "hw.err.slot_empty", "该槽位目前为空，没有可取下的部件", slot_id)
	var old_part: StringName = _state.installed_slots[slot_id]
	_state.installed_slots[slot_id] = &""
	_state.assemble_undo_stack.append({ "op": &"remove", "slot": slot_id, "part": old_part })
	return _pack_ok("hw.asm.removed", "已从 %s 取下 %s" % [String(slot_id), String(old_part)], true, &"unplug", &"neutral", &"unplug_pop")

func _handle_undo_assemble() -> Dictionary:
	if _state.assemble_undo_stack.is_empty():
		return _pack_err(&"UNDO_EMPTY", "hw.err.assemble_undo_empty", "当前没有可撤销的成功装机记录（失败操作不会入栈）", &"")
	var last: Dictionary = _state.assemble_undo_stack.pop_back()
	var slot_id: StringName = last["slot"]
	if last["op"] == &"install":
		_state.installed_slots[slot_id] = &""
		return _pack_ok("hw.asm.undo_install", "已撤销最近一次装入：%s 回到空槽" % String(slot_id), true, &"undo", &"neutral", &"ui_click")
	else:
		_state.installed_slots[slot_id] = last["part"]
		return _pack_ok("hw.asm.undo_remove", "已恢复取下的部件到 %s" % String(slot_id), true, &"undo", &"neutral", &"ui_click")

func _get_persona_error_line(part_id: StringName, slot_id: StringName) -> String:
	var p: Dictionary = _personas.get("parts", {}).get(String(part_id), {})
	var prefix: String = str(p.get("cry_for_help", ""))
	if prefix != "":
		return "%s（错误原因：%s 只能放进 %s，不能放入 %s）" % [prefix, String(part_id).to_upper(), "slot_" + String(part_id), String(slot_id)]
	return "槽位不匹配：%s 只能放入对应插槽，已退回配件盘" % String(part_id).to_upper()

func _pack_ok(msg_key: String, msg_fb: String, mutated: bool, icon_id: StringName, expr: StringName, sfx: StringName) -> Dictionary:
	_state.last_error_code = &""
	_state.last_error_slot = &""
	_state.last_error_message = ""
	var r := ActionResult.success(msg_key, msg_fb, mutated)
	var e := FeedbackEvent.new()
	e.severity = FeedbackEvent.Severity.SUCCESS if mutated else FeedbackEvent.Severity.INFO
	e.icon_id = icon_id
	e.message_key = msg_key
	e.message_fallback = msg_fb
	e.mascot_expression = expr
	e.sfx_id = sfx
	return { "result": r, "feedback": e }

func _pack_err(code: StringName, msg_key: String, msg_fb: String, err_slot: StringName) -> Dictionary:
	_state.last_error_code = code
	_state.last_error_slot = err_slot
	_state.last_error_message = msg_fb
	var r := ActionResult.fail(code, msg_key, msg_fb)
	var e := FeedbackEvent.new()
	e.severity = FeedbackEvent.Severity.ERROR
	e.icon_id = &"error_circle"
	e.message_key = msg_key
	e.message_fallback = msg_fb
	e.mascot_expression = &"alarm"
	e.sfx_id = &"error_buzz"
	return { "result": r, "feedback": e }

func get_tray_items_for_current_stage() -> Array[Dictionary]:
	match _state.current_stage:
		HardwareCourseState.Stage.RECOGNIZE:
			return [
				{ "id": "host", "label": "主机箱", "pick_action": "pick_recognize_item" },
				{ "id": "monitor", "label": "显示器", "pick_action": "pick_recognize_item" },
				{ "id": "keyboard", "label": "键盘", "pick_action": "pick_recognize_item" },
				{ "id": "mouse", "label": "鼠标", "pick_action": "pick_recognize_item" },
				{ "id": "cpu", "label": "CPU卡", "pick_action": "pick_recognize_item" },
				{ "id": "ram", "label": "内存卡", "pick_action": "pick_recognize_item" },
				{ "id": "gpu", "label": "显卡卡", "pick_action": "pick_recognize_item" },
				{ "id": "storage", "label": "硬盘卡", "pick_action": "pick_recognize_item" }
			]
		HardwareCourseState.Stage.WIRING:
			return [
				{ "id": "hdmi", "label": "HDMI线", "pick_action": "pick_cable" },
				{ "id": "dp", "label": "DP线", "pick_action": "pick_cable" },
				{ "id": "usbc", "label": "USB-C", "pick_action": "pick_cable" }
			]
		HardwareCourseState.Stage.CLEANING:
			return [
				{ "id": "microfiber_cloth", "label": "超细纤维布", "pick_action": "select_clean_tool" },
				{ "id": "safe_spray", "label": "温和清洁剂", "pick_action": "select_clean_tool" },
				{ "id": "tissue", "label": "普通纸巾", "pick_action": "select_clean_tool" },
				{ "id": "corrosive_cleaner", "label": "腐蚀性清洁剂", "pick_action": "select_clean_tool" }
			]
		_:
			return [
				{ "id": "cpu", "label": "CPU", "pick_action": "pick_part" },
				{ "id": "ram", "label": "内存条", "pick_action": "pick_part" },
				{ "id": "gpu", "label": "显卡", "pick_action": "pick_part" }
			]
```

### 4.3 四大教学环节完整状态转移表

| 环节 | 动作 ID | 前置条件 | 合法状态转移 | 推进 `step_id` | 拦截条件与反馈（`state_mutated=false`） |
| --- | --- | --- | --- | --- | --- |
| **1. 认识** | `place_desktop_device` | 选中桌面件 | `desktop_slots[slot]=dev` | `hw_recognize_place_devices`（4件全对） | 放错位/无效区 → 回盘，说明主机vs显示器分工 |
| **1. 认识** | `attach_device_label` | 设备已落位 | `device_labels[dev]=label` | `hw_recognize_label_devices`（4标签全对） | 未落位贴标或贴错 → 不点亮并说明用途区别 |
| **1. 认识** | `sort_internal_card` | 在认识环节 | `internal_bins[card]=true` | `hw_recognize_sort_internal`（4卡全对） | 投错箱 → 弹出并区分内存暂存/显存/硬盘长期存储 |
| **2. 连线** | `pick_cable` | 无 | `picked_cable=cable` | — | — |
| **2. 连线** | `connect_port` | 已拿线材 | `wire_connections[scene].connected=true` | `hw_wire_pc_hdmi` / `hw_wire_ps5_hdmi` | DP 接 HDMI 口 → 停在端口外、`PORT_CABLE_MISMATCH`；先点显示器端 → `CONNECT_SOURCE_FIRST` |
| **2. 连线** | `switch_wire_scene` | 无 | `active_wire_scene=target` | —（原场景状态保留） | 未知场景 → `INVALID_SCENE` |
| **2. 连线** | `unplug_wire` | 已接至少一端 | `wire_connections[scene]` 清空 | 回退对应连线步 | 空场景拔线 → `NOTHING_TO_UNPLUG` |
| **3. 保养** | `toggle_power` | 无 | `clean_power_on` 翻转 | `hw_clean_power_off`（为 false 时） | — |
| **3. 保养** | `unplug_power` | `clean_power_on == false` | `clean_plugged_in=false` | `hw_clean_unplug` | 未关机拔电 → `POWER_STILL_ON` |
| **3. 保养** | `select_clean_tool` | `clean_power_on == false` | `clean_tool` 更新 | — | 未关机取工具 → `POWER_ON_TOOL_BLOCK`；未拔电拿喷雾 → `PLUGGED_IN_SPRAY`；选腐蚀剂 → `CORROSIVE_RISK` |
| **3. 保养** | `set_clean_level` | 无 | `clean_level=LIGHT\|HEAVY` | — | 显式按钮，绝不依赖触屏压感 |
| **3. 保养** | `wipe_screen_zone` | 已关机+已拔电+合法布+`LIGHT` | `clean_zones[z]=&"clean"`，入 `clean_history` | — | 带电擦 → `UNSAFE_LIVE_WIPE`；重压档 → `scratched` + `HEAVY_PRESSURE_SCRATCH`；纸巾 → `DAMAGED_BY_TOOL` |
| **3. 保养** | `stow_tools` | 3 分区全 `clean` | `clean_tools_stowed=true` | `hw_clean_wipe_zones` | 任一区未净/有划痕 → `ZONES_NOT_CLEAN` |
| **4. 装机** | `install_part` | 已拿部件+目标空槽匹配 | `installed_slots[slot]=part`，入 `assemble_undo_stack` | `hw_assemble_core_parts`（3件全对） | 错槽 → `WRONG_SLOT` + 实时红圈 + A2 求救；已占 → `SLOT_OCCUPIED`；无效区 → `INVALID_AREA`；**均不入撤销栈** |
| **4. 装机** | `remove_installed_part` | 目标槽非空 | `installed_slots[slot]=&""`，入撤销栈 | 回退 `hw_assemble_core_parts` | 空槽取下 → `SLOT_EMPTY` |
| **4. 装机** | `undo_assemble` | `assemble_undo_stack` 非空 | 逆转最近一次成功放置/取下 | 同步重算 `is_assemble_done()` | 栈空 → `UNDO_EMPTY` |

### 4.4 边界与异常场景处理矩阵

| 异常场景 | 触发条件 | 确定性系统行为 | 状态与撤销栈影响 |
| --- | --- | --- | --- |
| **连点防抖与幂等** | `< 60ms` 连续点按、或对已占槽重复放置 | 防抖返回 `DEBOUNCE_IGNORED`；已占槽返回 `SLOT_OCCUPIED` 提示可先「取下」 | 不产生重复计数、不破坏原有槽位与撤销栈 |
| **横竖屏实时旋转** | iPad 旋转触发 `NOTIFICATION_RESIZED` | 切换 `MainWorkArea.vertical`，重算 `RightEdgeChapterRail` 宽度 | **零重置**：已装部件、连线双场景状态、清洁痕迹与报错全部保留 |
| **静音与减动效** | `AudioService` 静音 / `ThemeManager.reduce_motion=true` | 静音屏蔽音效但保留 `DualChannelBanner` 图标+文字；减动效跳过 Tween（`0.0s` 到位） | 100% 不影响状态机与通关判定 |
| **重置（单次/全局）** | 点击 `ResetStageButton` 或调用 `reset_module()` | 调用 `HardwareCourseState.reset_all()`，重置 3D/2D 位置与报错高亮 | 完成标记、所有 9 步状态、撤销栈与错误高亮**彻底清空** |
| **防旁路拦截** | 调用 `skip` / `force_complete` / `auto_solve` / `finish_by_quiz` 或仅看爆炸图/问答/博物馆 | 返回 `BYPASS_FORBIDDEN` 并 `bypass_blocked_count += 1`；教学辅助动作 `state_mutated=false` | `CompletionSnapshot.is_completed` 恒为 `false` |

---

## 5. 五份完整可直接落盘的 JSON 数据配置

### 5.1 `res://plugins/courses/hardware_sim/data/part_catalog.json`

```json
{
  "schema_version": "1.0.0",
  "disclaimer": "仅模拟，不连接真实设备；以下参数与外观均为教学简化示意，不代表真实兼容性或市场报价。",
  "default_price_text": "示意价格：未设定",
  "parts_by_id": {
    "host": {
      "id": "host",
      "category": "desktop_device",
      "name_zh": "台式机主机箱",
      "name_en": "Desktop PC Tower",
      "purpose_zh": "电脑的大脑和躯干所在，里面装着 CPU、内存、显卡、硬盘和电源，负责计算与处理任务。",
      "spec_hint": "示意参数：核心运算与供电中心（桌面放置区）",
      "price_display": "示意价格：未设定",
      "is_simulated": true
    },
    "monitor": {
      "id": "monitor",
      "category": "desktop_device",
      "name_zh": "显示器",
      "name_en": "Monitor",
      "purpose_zh": "把主机算好的图形画面显示给你看；它本身没有独立电脑主板，不能替代主机箱。",
      "spec_hint": "示意参数：24英寸模拟屏幕 / 支持 HDMI 输入",
      "price_display": "示意价格：未设定",
      "is_simulated": true
    },
    "keyboard": {
      "id": "keyboard",
      "category": "desktop_device",
      "name_zh": "键盘",
      "name_en": "Keyboard",
      "purpose_zh": "用来向电脑输入文字和快捷键指令的输入设备。",
      "spec_hint": "示意参数：标准全键位模拟输入区",
      "price_display": "示意价格：未设定",
      "is_simulated": true
    },
    "mouse": {
      "id": "mouse",
      "category": "desktop_device",
      "name_zh": "鼠标",
      "name_en": "Mouse",
      "purpose_zh": "控制屏幕指针移动、点选与打开程序的输入设备。",
      "spec_hint": "示意参数：左右键+滚轮模拟外设",
      "price_display": "示意价格：未设定",
      "is_simulated": true
    },
    "cpu": {
      "id": "cpu",
      "category": "core_internal",
      "target_slot": "slot_cpu",
      "name_zh": "CPU（中央处理器）",
      "name_en": "CPU (Processor)",
      "purpose_zh": "电脑的「总指挥官」，负责执行程序指令和绝大多数逻辑运算。",
      "spec_hint": "示意参数：多核逻辑运算单元（模拟简化底座）",
      "price_display": "示意价格：未设定",
      "is_simulated": true
    },
    "ram": {
      "id": "ram",
      "category": "core_internal",
      "target_slot": "slot_ram",
      "name_zh": "内存条（RAM）",
      "name_en": "Memory (RAM)",
      "purpose_zh": "运行时的「高速临时工作台」，断电后里面暂存的数据会清空（注意与硬盘和显存区分）。",
      "spec_hint": "示意参数：高速易失性暂存容量（示意 16GB 教学模型）",
      "price_display": "示意价格：未设定",
      "is_simulated": true
    },
    "gpu": {
      "id": "gpu",
      "category": "core_internal",
      "target_slot": "slot_gpu",
      "name_zh": "显卡（GPU）",
      "name_en": "Graphics Card (GPU)",
      "purpose_zh": "专门处理大量并行图像计算与 3D 渲染；自带显存存放贴图与帧数据（部分轻薄本会与内存共享）。",
      "spec_hint": "示意参数：独立图形加速模块 + 专用显存示意",
      "price_display": "示意价格：未设定",
      "is_simulated": true
    },
    "storage": {
      "id": "storage",
      "category": "internal_card_only",
      "name_zh": "硬盘（SSD/HDD）",
      "name_en": "Storage Drive",
      "purpose_zh": "「长期档案柜」，用来永久保存操作系统、游戏与文档，关机也不会丢失。",
      "spec_hint": "示意参数：非易失性长期存储介质（本切片作分类卡展示）",
      "price_display": "示意价格：未设定",
      "is_simulated": true
    }
  }
}
```

### 5.2 `res://plugins/courses/hardware_sim/data/part_personas.json`

```json
{
  "schema_version": "1.0.0",
  "parts": {
    "cpu": {
      "role_title": "冷静总指挥官",
      "icon_id": "persona_cpu",
      "catchphrase": "每一行指令都要先经过我手里算一算！",
      "cry_for_help": "哎呀！我可是四四方方的 CPU 指挥官，不能硬塞进狭长的内存或显卡槽呀！",
      "install_success_line": "底座稳了！我已经准备好接收指令啦。"
    },
    "ram": {
      "role_title": "闪电速记员",
      "icon_id": "persona_ram",
      "catchphrase": "记住啦：我只管临时手头活，关机了就会忘光哦！",
      "cry_for_help": "救命！我是细长条的内存速记员，CPU 方形底座装不下我，显卡槽也不是我的家！",
      "install_success_line": "咔哒！临时桌面铺好了，跑程序不卡顿！"
    },
    "gpu": {
      "role_title": "图形大力士",
      "icon_id": "persona_gpu",
      "catchphrase": "游戏画面和三渲二特效全包在我和我的显存身上！",
      "cry_for_help": "等等！我个头这么大、还带着散热风扇，请把我放进宽宽的显卡插槽里！",
      "install_success_line": "风扇就位！准备点亮高清画面！"
    },
    "storage": {
      "role_title": "档案管理员",
      "icon_id": "persona_storage",
      "catchphrase": "别把我和内存搞混啦，断电以后我还替你记着照片和作业呢！",
      "cry_for_help": "请把我投进「长期存储」分类箱哦！",
      "install_success_line": "归档完毕，重要数据稳稳保存！"
    },
    "monitor": {
      "role_title": "大眼睛画板",
      "icon_id": "persona_monitor",
      "catchphrase": "我负责把画面画给你看，算账还是得找旁边的电脑主机！",
      "cry_for_help": "我只是一块画板，没有主机箱我可算不动游戏哦！",
      "install_success_line": "屏幕亮起来啦！"
    }
  }
}
```

### 5.3 `res://plugins/courses/hardware_sim/data/inventor_scripts.json`

```json
{
  "schema_version": "1.0.0",
  "disclaimer": "A1 发明者天团使用教学简化拟人口吻与本地离线剧本；AI 追问不计入通关条件。",
  "parts": {
    "cpu": {
      "inventor_role_id": "inventor_neumann",
      "inventor_name": "冯·诺依曼（模拟讲解员）",
      "era_tag": "1945 架构思想",
      "offline_speech": "当年我在思考计算机架构时，决定让「指令」和「数据」一起存进存储器，再由中央控制器按步取出、译码并执行——这就是你手里 CPU 与内存配合的起点！"
    },
    "ram": {
      "inventor_role_id": "inventor_dennard",
      "inventor_name": "动态内存先驱（模拟讲解员）",
      "era_tag": "高速暂存演进",
      "offline_speech": "硬盘虽然能长久保存资料，但速度赶不上 CPU 的节奏。我们需要一个离 CPU 极近的「临时草稿本」，哪怕断电会清空，也要换取极快的读写速度！"
    },
    "gpu": {
      "inventor_role_id": "inventor_gpu_team",
      "inventor_name": "图形并行架构先驱（模拟讲解员）",
      "era_tag": "并行图形渲染",
      "offline_speech": "屏幕上有几百万个像素，每个像素的颜色其实可以同时计算！所以我们把成百上千个小算力单元排在一起，专门给图形和如今的 AI 算力加速。"
    },
    "monitor": {
      "inventor_role_id": "inventor_engelbart",
      "inventor_name": "图形交互先驱（模拟讲解员）",
      "era_tag": "1968 人机交互演示",
      "offline_speech": "早期电脑只会吐出穿孔纸带，直到我们把屏幕、鼠标和窗口组合在一起，普通人才第一次能「看见并指向」电脑里的世界！"
    }
  }
}
```

### 5.4 `res://plugins/courses/hardware_sim/data/wiring_rules.json`

```json
{
  "schema_version": "1.0.0",
  "static_notice": "仅模拟，不指示拔插真实线缆；USB-C 外形相同不代表都支持视频或供电，实际规格请以设备说明书为准。",
  "scenes": {
    "pc_to_monitor": {
      "title_zh": "场景一：台式主机 → 显示器",
      "requires_case_flip": true,
      "source_device": "模拟台式主机",
      "target_device": "模拟显示器",
      "valid_cable": "hdmi",
      "valid_source_port": "port_pc_hdmi",
      "valid_target_port": "port_monitor_hdmi",
      "distractor_ports": ["port_pc_dp", "port_pc_usbc"]
    },
    "ps5_to_monitor": {
      "title_zh": "场景二：游戏主机（模拟示意） → 显示器",
      "requires_case_flip": false,
      "source_device": "游戏主机（模拟示意）",
      "target_device": "模拟显示器",
      "valid_cable": "hdmi",
      "valid_source_port": "port_ps5_hdmi",
      "valid_target_port": "port_monitor_hdmi",
      "distractor_ports": ["port_pc_dp"]
    }
  },
  "cables": {
    "hdmi": { "label": "HDMI 线", "shape_note": "对称梯形接口，同时传高清视频与音频" },
    "dp": { "label": "DP 线（辨认干扰）", "shape_note": "一侧带斜角防呆口，与 HDMI 口物理形状及协议均不同" },
    "usbc": { "label": "USB-C 线", "shape_note": "上下对称椭圆形，但并非所有 USB-C 口都支持视频输出或高功率供电" }
  }
}
```

### 5.5 `res://plugins/courses/hardware_sim/data/cleaning_rules.json`

```json
{
  "schema_version": "1.0.0",
  "safety_notice": "无机箱拆装或带电作业教学；具体清洁材料与方法以设备官方说明书为准。若出现异味、异常发热或进液，请立即停止并联系专业人员。",
  "zones": ["top", "middle", "bottom"],
  "pressure_levels": [
    { "id": "light", "label": "轻擦", "safe": true, "note": "屏幕显式档位按钮，无需手指重按" },
    { "id": "heavy", "label": "重压", "safe": false, "note": "会触发划痕警示，演示过度用力的风险" }
  ],
  "tools": {
    "microfiber_cloth": { "label": "超细纤维布", "safe": true, "requires_unplug": false },
    "safe_spray": { "label": "温和屏幕清洁剂", "safe": true, "requires_unplug": true, "note": "应先断电，并将少量液体喷在布上再轻擦" },
    "tissue": { "label": "普通粗糙纸巾", "safe": false, "note": "木质纤维较粗，可能刮花屏幕镀膜" },
    "corrosive_cleaner": { "label": "腐蚀性清洁剂", "safe": false, "note": "酒精/强溶剂会损伤防眩光镀膜" }
  }
}
```

---

## 6. 30 条承接点子逐条工程落位（Phase 1 / Phase 2 / Phase 3 无漏项）

> 严格对齐父文档 `01-硬件课程与装机模拟-Agent项目文档.md` 第 9 节与 `05` 总映射表的全部 **30 条**（A3 + B4 + E2 + G4 + H5 + I4 + J1 + L1 + M4 + S2 = 30 条）：

| # | 点子编号与名称 | 落位分期 | 在 `hardware_sim/` 中的具体工程实现 / 预留接口 | 安全与防旁路边界 |
| --- | --- | --- | --- | --- |
| 1 | **A1｜发明者天团** | **Phase 1** | `MascotInventorBubble` + `inventor_scripts.json` + `AIService.ask_assistant()` 离线兜底；支持在认识/装机页点击切换冯·诺依曼等讲解员 | 讲解弹窗绝不修改 `installed_slots` 或触发通关 |
| 2 | **A2｜部件拟人化** | **Phase 1** | `part_personas.json` + `HardwareActionDispatcher._get_persona_error_line()`，错槽/错箱由部件角色开口求救 | 状态同步走 `FeedbackEvent` 图标+文字双通道 |
| 3 | **A4｜历史名场面重现** | **Phase 2** | 预留 `stages/advanced/history_reenact_stage.tscn`（继承 `CourseModuleBase` 开关触发器接口，如 1968 鼠标/ENIAC 模拟开关） | 只用原创插画，禁用未授权影像 |
| 4 | **B1｜故障侦探** | **Phase 2** | 复用 `HardwareCourseState.installed_slots` 与 `wire_connections`，在 Phase 2 加 `FaultInjector` 随机注入预置虚构故障 | 只存在于虚构配置，不输出真实维修步骤 |
| 5 | **B2｜错误博物馆** | **Phase 1** | `stages/error_museum_panel.tscn`：集中展示「内存插反 / 针脚压弯 / 电源冒烟」卡通后果动画与风险说明 | 纯警示展柜，不提供真实破坏拆装指引，不计通关 |
| 6 | **B3｜盲装机挑战** | **Phase 2** | 在 `HardwareCourseRoot` 预留 `PracticeFlag.BLIND_TIMED`（关闭高亮提示 + 本地秒表计时给本地星级） | 成绩仅存内存/本地，绝不上传 |
| 7 | **B4｜自由沙盒** | **Phase 2** | 复用 `HardwareActionDispatcher`，新增 `sandbox_mode` 放开槽位前置校验并反馈「不兼容/已占槽」拟真提示 | 沙盒结论仅限虚构配置，不作真实选型报价 |
| 8 | **E1｜救活有名字的电脑** | **Phase 1** | `HardwareCourseState.custom_pc_name`（默认「小箱一号」）+ `CustomNameRow` 输入框 + 每装对一件弹出成长气泡 | 叙事仅作伴随层，通关只看模拟状态 |
| 9 | **E4｜声控装机** | **Phase 2/3** | 预留 `HardwareVoiceIntentMapper`（将「装内存」文本指令转译为 `ActionPayload(&"install_part", &"ram", &"slot_ram")`）；Phase 1/2 不申请麦克风 | 麦克风权限留待 Phase 3 平台统一审定 |
| 10 | **G1｜拍照识件** | **Phase 2/3** | Phase 2 预留内置示意照片框选识别 UI（`stages/advanced/photo_mock_stage.tscn`）；真机相机放 Phase 3 | Phase 1/2 严禁配置 `NSCameraUsageDescription` |
| 11 | **G2｜AR 投影** | **Phase 1(半)** | Phase 1 落地 `CaseRig3D` 三渲二单指旋转 + 180° 翻面观察；真机 AR 投影留待 Phase 3 | Phase 1 零相机权限、零真实环境扫描 |
| 12 | **G3｜听音辨故障** | **Phase 2** | 预留 `stages/advanced/audio_fault_quiz.tscn`，播放预制风扇/硬盘异响，绑定 `AudioService` 静音开关与文字波形描述 | 静音下靠文字描述仍可 100% 完成 |
| 13 | **G4｜装机 ASMR** | **Phase 1** | `HardwareCourseRoot._apply_visual_feedback` 调用 `AudioService.play_sfx()`（`install_click`、`unplug_pop`、`error_buzz`）+ 顶栏一键静音 | 音效关闭不影响任何双通道文字/图标反馈 |
| 14 | **H1｜避坑专栏** | **Phase 2** | 预留 `stages/advanced/pitfall_guide.tscn`（纯漫画卡片对比矿卡/杂牌电源标识） | 严禁导购、严禁商家推荐或实时报价 |
| 15 | **H2｜配机模拟器** | **Phase 2** | 预留 `stages/advanced/build_simulator.tscn`，读固定 JSON 样例展示显存/散热/供电对示意跑分影响 | 价格固定「`示意价格：未设定`」，标明示意跑分 |
| 16 | **H3｜对比实验室** | **Phase 2** | 预留 `stages/advanced/compare_lab.tscn`，动画演示 4GB vs 16GB / HDD vs SSD 开机对照 | 标注受整机与场景影响，非真实基准评测 |
| 17 | **H4｜硬件进化史** | **Phase 2** | 预留 `stages/advanced/timeline_evolution.tscn`，可拖动时间轴查看晶体管规模演变 | 数据标明来源，未核实数据标「待确认」 |
| 18 | **H5｜芯片内部游** | **Phase 2** | 预留 `stages/advanced/chip_city_tour.tscn`，可缩放 2D 示意城市讲 FDE 取指-译码-执行循环 | 画面仅为示意，不代表真实晶圆版图 |
| 19 | **I1｜零件盲盒** | **Phase 2** | 订阅 `completion_updated` 信号，通关后解锁本地示意零件外观贴纸（存内存） | 不含未授权品牌皮肤 |
| 20 | **I2｜急救卡片** | **Phase 2** | 汇总 B2 错误博物馆与 `part_personas.json` 错槽提示生成可收集静态急救卡 | 收集进度仅存内存，不上传 |
| 21 | **I3｜双人对战（装机）** | **Phase 2/3** | Phase 2 预留同屏轮流本地计分状态接口；跨设备 iPad 联机对战放 Phase 3 | Phase 1/2 零局域网/蓝牙/公网联机权限 |
| 22 | **I4｜拆机逆向** | **Phase 2** | 复用 `HardwareCourseState.installed_slots` 与 `remove_installed_part`，从满配机箱逐件取下并匹配说明 | 取下规则复用现有撤销/移除契约 |
| 23 | **J1｜AI 电脑课（GPU 硬件视角）** | **Phase 2** | 预留 `stages/advanced/ai_gpu_lesson.tscn`，讲 GPU 并行算力、显存容量与散热关系 | 不接外部收费模型、不评价具体商用型号 |
| 24 | **L3｜攒机商城** | **Phase 2** | 预留 `stages/advanced/sim_mall_check.tscn`，做「看参数找配置漏洞」交互练习 | 价格一律显示「`示意价格：未设定`」，无电商接口 |
| 25 | **M1｜网络侦探（动画演示版）** | **Phase 2** | 预留 `stages/advanced/net_relay_anim.tscn`，纯代码生成拟人数据包从光猫→路由器→Wi-Fi 动画 | 严禁任何真实网络/Wi-Fi 强度探测 |
| 26 | **M2｜显示器参数实验室** | **Phase 2** | 预留 `stages/advanced/display_param_lab.tscn`，先调研开源可离线方案后再实现刷新率/色域示意对照 | 不自研强行刷帧欺骗，遵守离线与授权要求 |
| 27 | **M3｜机械键盘轴体拆解** | **Phase 2** | 预留 `stages/advanced/keyboard_switch_lab.tscn`，分层拆解示意模型 + 三轴音效与文字对比 | 静音下完整保留轴体特性文字通道 |
| 28 | **M4｜家庭数据中心（动画版）** | **Phase 2** | 预留 `stages/advanced/home_nas_anim.tscn`，拟人动画演示局域网隔离门卫 | 严禁抓包、扫描或真实网络攻击模拟 |
| 29 | **S2｜课程内容路线图** | **Phase 1** | `stages/roadmap_drawer.tscn`：硬件基础→进阶课表直跳目录卡，点击直达对应 `HardwareCourseState.Stage` | 目录跳转仅切换界面，不授予任何完成标记 |
| 30 | **S3｜音效与 BGM 包** | **Phase 1** | 与 G4 共用 `assets/audio/` 清单，接入 `AudioService` 场景 BGM 与全局静音开关 | 所有音频素材自制或可追溯授权，静音可用 |

---

## 7. 施工里程碑（M1–M5）、Q1 演示映射与完整单元测试代码

### 7.1 施工里程碑与 Q1 黄金演示视频（`0:00–1:30`｜12 月 10 日前 Demo 冲刺排期）

| 里程碑 | 排期截止（Sprint 1） | 交付内容 | 自测 / Q1 演示核查点 |
| --- | --- | --- | --- |
| **M1 状态机内核** | **2026-12-06 上午** | `hardware_course_state.gd`、`hardware_action_dispatcher.gd`、5 份 JSON | `test_hardware_states.gd` 在 Docker 全绿 |
| **M2 白板 UI 与 2D 回退** | **2026-12-06 晚** | `hardware_course_root.tscn/.gd`、`dev_standalone.tscn`、`fallback_2d_stage.gd` | 触屏点选 + 键盘 Tab/Enter 双路径均可通关（Gate D1） |
| **M3 三渲二与爆炸图** | **2026-12-07 下午** | `toon_cel.gdshader`、`toon_outline.gdshader`、`striped_progress.gdshader`、`case_rig_3d.gd` | 承载 **Q1 `0:00–0:30`** 爆炸图开场与 **`0:30–1:30`** 翻面+装机报错圈红 |
| **M4 拟人/音效/博物馆** | **2026-12-07 晚** | A1 发明者天团、A2 拟人吐槽、B2 错误博物馆、E1 起名、G4/S3 音效 | 断网下 `AIService` 回退本地剧本；静音双通道可用（Gate D2） |
| **M5 联调与 iPad 实机** | **2026-12-08 联调<br>12-09 22:00 封版** | 挂载到 `03` `ModuleContainer`，macOS 编出 IPA 装入 iPad 实机录屏 | 完成 A1–A11 / I1–I16 逐项填表与 Demo 封版（**12-10 前交付**） |

> **Cut-Line 降级与 Phase 2 扩展窗**：若 12-07 晚外部 `.glb` 模型未到，直接锁用程序化 3D Mesh + Toon Shader 保 12-08 联调；B2/E1 可精简为 1 组精品展示，绝不拖延 12-09 22:00 封版。Phase 2 扩展内容（B1/B3/B4/I4 及 H/M 精选关卡）统一排入 **2026-12-11 — 2026-12-20（Sprint 2）**。

### 7.2 `res://tests/unit/hardware/test_hardware_states.gd`（直接可运行）

```gdscript
# res://tests/unit/hardware/test_hardware_states.gd
extends RefCounted

func _new_dispatcher() -> Dictionary:
	var state := HardwareCourseState.new()
	var personas_raw: String = FileAccess.get_file_as_string("res://plugins/courses/hardware_sim/data/part_personas.json")
	var personas: Dictionary = JSON.parse_string(personas_raw) if not personas_raw.is_empty() else {}
	var disp := HardwareActionDispatcher.new(state, {}, personas, {}, {})
	return { "state": state, "disp": disp }

func test_recognize_stage_full_flow_and_errors() -> bool:
	var ctx: Dictionary = _new_dispatcher()
	var s: HardwareCourseState = ctx["state"]
	var d: HardwareActionDispatcher = ctx["disp"]

	# 放错槽不推进状态
	var bad_place: ActionResult = d.execute(ActionPayload.new(&"place_desktop_device", &"host", &"slot_monitor", {}, &"touch"))["result"]
	if bad_place.ok or bad_place.state_mutated:
		push_error("Expected place mismatch to fail without mutating state")
		return false

	# 正确摆放 + 正确贴标 + 4内部卡归类
	for pair: Array in [
		[&"host", &"slot_host"], [&"monitor", &"slot_monitor"],
		[&"keyboard", &"slot_keyboard"], [&"mouse", &"slot_mouse"]
	]:
		d.execute(ActionPayload.new(&"place_desktop_device", pair[0], pair[1], {}, &"touch"))
		d.execute(ActionPayload.new(&"attach_device_label", pair[0], pair[0], {}, &"touch"))

	var bad_bin: ActionResult = d.execute(ActionPayload.new(&"sort_internal_card", &"ram", &"gpu", {}, &"touch"))["result"]
	if bad_bin.ok or s.internal_bins[&"ram"]:
		push_error("Wrong internal bin should fail")
		return false

	for card: StringName in [&"cpu", &"ram", &"gpu", &"storage"]:
		d.execute(ActionPayload.new(&"sort_internal_card", card, card, {}, &"touch"))

	if not s.is_recognize_done():
		push_error("Expected recognize stage to be completed")
		return false
	return true

func test_wiring_pc_ps5_isolated_and_dp_interference() -> bool:
	var ctx: Dictionary = _new_dispatcher()
	var s: HardwareCourseState = ctx["state"]
	var d: HardwareActionDispatcher = ctx["disp"]

	# DP 接 HDMI 端口必须拒绝并保持未接通
	d.execute(ActionPayload.new(&"pick_cable", &"dp", &"", {}, &"touch"))
	var dp_err: ActionResult = d.execute(ActionPayload.new(&"connect_port", &"dp", &"port_pc_hdmi", {}, &"touch"))["result"]
	if dp_err.ok or dp_err.error_code != &"PORT_CABLE_MISMATCH":
		push_error("DP cable into HDMI port must fail with PORT_CABLE_MISMATCH")
		return false

	# 完成 PC 场景连线
	d.execute(ActionPayload.new(&"pick_cable", &"hdmi", &"", {}, &"touch"))
	d.execute(ActionPayload.new(&"connect_port", &"hdmi", &"port_pc_hdmi", {}, &"touch"))
	d.execute(ActionPayload.new(&"connect_port", &"hdmi", &"port_monitor_hdmi", {}, &"touch"))

	# 切到 PS5 场景，验证 PC 状态保留且 PS5 初始未连
	d.execute(ActionPayload.new(&"switch_wire_scene", &"ps5_to_monitor", &"", {}, &"touch"))
	if not bool(s.wire_connections[&"pc_to_monitor"][&"connected"]) or bool(s.wire_connections[&"ps5_to_monitor"][&"connected"]):
		push_error("PC and PS5 wiring scenes must maintain independent state")
		return false

	d.execute(ActionPayload.new(&"pick_cable", &"hdmi", &"", {}, &"touch"))
	d.execute(ActionPayload.new(&"connect_port", &"hdmi", &"port_ps5_hdmi", {}, &"touch"))
	d.execute(ActionPayload.new(&"connect_port", &"hdmi", &"port_monitor_hdmi", {}, &"touch"))
	if not s.is_wiring_done():
		push_error("Both wiring scenes should now be done")
		return false
	return true

func test_cleaning_sequence_pressure_and_undo() -> bool:
	var ctx: Dictionary = _new_dispatcher()
	var s: HardwareCourseState = ctx["state"]
	var d: HardwareActionDispatcher = ctx["disp"]

	# 未关机取工具必须拦截
	var early_tool: ActionResult = d.execute(ActionPayload.new(&"select_clean_tool", &"microfiber_cloth", &"", {}, &"touch"))["result"]
	if early_tool.ok:
		push_error("Should block tool pickup before power off")
		return false

	d.execute(ActionPayload.new(&"toggle_power", &"", &"", {}, &"touch"))
	d.execute(ActionPayload.new(&"unplug_power", &"", &"", {}, &"touch"))
	d.execute(ActionPayload.new(&"select_clean_tool", &"microfiber_cloth", &"", {}, &"touch"))

	# 显式重压档产生划痕警告，然后撤销恢复
	d.execute(ActionPayload.new(&"set_clean_level", &"heavy", &"", {}, &"touch"))
	var scratch_res: ActionResult = d.execute(ActionPayload.new(&"wipe_screen_zone", &"", &"top", {}, &"touch"))["result"]
	if scratch_res.ok or s.clean_zones[&"top"] != &"scratched":
		push_error("Heavy pressure must scratch top zone and fail")
		return false

	d.execute(ActionPayload.new(&"undo_clean_step", &"", &"", {}, &"touch"))
	if s.clean_zones[&"top"] != &"dirty":
		push_error("Undo must revert scratched zone back to dirty")
		return false

	d.execute(ActionPayload.new(&"set_clean_level", &"light", &"", {}, &"touch"))
	for z: StringName in [&"top", &"middle", &"bottom"]:
		d.execute(ActionPayload.new(&"wipe_screen_zone", &"", z, {}, &"touch"))
	d.execute(ActionPayload.new(&"stow_tools", &"", &"", {}, &"touch"))
	if not s.is_cleaning_done():
		push_error("Cleaning should be done after light wiping all 3 zones and stowing")
		return false
	return true

func test_assemble_undo_ignores_failures_and_snapshot_roundtrip() -> bool:
	var ctx: Dictionary = _new_dispatcher()
	var s: HardwareCourseState = ctx["state"]
	var d: HardwareActionDispatcher = ctx["disp"]

	# 正确放 CPU，再故意把内存插 CPU 槽（失败绝不入撤销栈）
	d.execute(ActionPayload.new(&"pick_part", &"cpu", &"", {}, &"touch"))
	d.execute(ActionPayload.new(&"install_part", &"cpu", &"slot_cpu", {}, &"touch"))
	d.execute(ActionPayload.new(&"pick_part", &"ram", &"", {}, &"touch"))
	var err_res: ActionResult = d.execute(ActionPayload.new(&"install_part", &"ram", &"slot_cpu", {}, &"touch"))["result"]
	if err_res.ok or s.assemble_undo_stack.size() != 1:
		push_error("Failed install must NOT enter assemble_undo_stack")
		return false

	# 状态快照往返验证（模拟横竖屏切换零丢失）
	var snap: Dictionary = s.get_state_snapshot()
	var s2 := HardwareCourseState.new()
	s2.restore_state_snapshot(snap)
	if s2.installed_slots[&"slot_cpu"] != &"cpu":
		push_error("Snapshot restore failed to preserve slot_cpu")
		return false

	d.execute(ActionPayload.new(&"undo_assemble", &"", &"", {}, &"touch"))
	if s.installed_slots[&"slot_cpu"] != &"":
		push_error("Undo should have reverted slot_cpu to empty")
		return false
	return true
```

### 7.3 `res://tests/unit/hardware/test_hardware_no_bypass.gd`（直接可运行）

```gdscript
# res://tests/unit/hardware/test_hardware_no_bypass.gd
extends RefCounted

func test_bypass_actions_and_passive_views_never_complete() -> bool:
	var s := HardwareCourseState.new()
	var d := HardwareActionDispatcher.new(s)

	for bypass_id: StringName in [&"skip", &"force_complete", &"auto_solve", &"finish_by_quiz"]:
		var res: ActionResult = d.execute(ActionPayload.new(bypass_id, &"", &"", {}, &"keyboard"))["result"]
		if res.ok or res.state_mutated:
			push_error("Bypass action must be rejected: " + String(bypass_id))
			return false

	# 仅看大爆炸图 + 仅答巩固题 + 仅给电脑起名，通关快照必须恒为 false
	d.execute(ActionPayload.new(&"play_explode_preview", &"", &"", { "ratio": 1.0 }, &"touch"))
	d.execute(ActionPayload.new(&"answer_review_quiz", &"", &"", {}, &"touch"))
	d.execute(ActionPayload.new(&"set_custom_pc_name", &"", &"", { "name": "测试一号" }, &"keyboard"))

	var snap: CompletionSnapshot = s.to_completion_snapshot(9)
	if snap.is_completed or snap.completed_steps.size() != 0 or snap.bypass_blocked_count != 4:
		push_error("Passive views/quizzes/bypass must never complete module")
		return false
	return true

func test_reset_clears_completed_snapshot() -> bool:
	var s := HardwareCourseState.new()
	var d := HardwareActionDispatcher.new(s)

	d.execute(ActionPayload.new(&"place_desktop_device", &"host", &"slot_host", {}, &"touch"))
	d.execute(ActionPayload.new(&"reset_module", &"", &"", {}, &"touch"))
	if s.desktop_slots[&"slot_host"] != &"" or s.get_completed_step_ids().size() != 0:
		push_error("Reset must wipe all state and completed steps")
		return false
	return true
```

### 7.4 `res://tests/unit/hardware/test_hardware_plugin_contract.gd`（直接可运行）

```gdscript
# res://tests/unit/hardware/test_hardware_plugin_contract.gd
extends RefCounted

func test_manifest_and_data_json_valid_and_safe() -> bool:
	var manifest_raw: String = FileAccess.get_file_as_string("res://plugins/courses/hardware_sim/plugin_manifest.json")
	var m: Variant = JSON.parse_string(manifest_raw)
	if not (m is Dictionary):
		push_error("plugin_manifest.json parse failed")
		return false
	var md: Dictionary = m
	if str(md.get("plugin_id", "")) != "hardware_sim" or str(md.get("board_section", "")) != "hardware":
		push_error("Unexpected plugin_id or board_section")
		return false
	var steps: Array = md.get("interaction_steps", [])
	if steps.size() != 9:
		push_error("Expected 9 interaction_steps, got %d" % steps.size())
		return false
	for st: Variant in steps:
		if not (st is Dictionary) or not bool((st as Dictionary).get("mutates_state", false)):
			push_error("Every interaction_step must declare mutates_state=true")
			return false

	# 核验 5 份 JSON 均可解析且价格固定为「示意价格：未设定」
	for jpath: String in [
		"res://plugins/courses/hardware_sim/data/part_catalog.json",
		"res://plugins/courses/hardware_sim/data/part_personas.json",
		"res://plugins/courses/hardware_sim/data/inventor_scripts.json",
		"res://plugins/courses/hardware_sim/data/wiring_rules.json",
		"res://plugins/courses/hardware_sim/data/cleaning_rules.json"
	]:
		var txt: String = FileAccess.get_file_as_string(jpath)
		if not (JSON.parse_string(txt) is Dictionary):
			push_error("Invalid JSON file: " + jpath)
			return false

	var catalog: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://plugins/courses/hardware_sim/data/part_catalog.json"))
	if str(catalog.get("default_price_text", "")) != "示意价格：未设定":
		push_error("default_price_text must be '示意价格：未设定'")
		return false
	return true
```

---

## 8. 原生 iPadOS 实机与全键盘双路径验收总表（A1–A11 + I1–I16）

> **执行铁律**：已全面废止旧版移动浏览器与 CSS px 口径，改为 **Godot 4.6 原生 iPadOS App + 全键盘双路径**独立验收；未拿真实 iPad 跑完录屏前，所有实机列**严禁填写「通过」，一律保留「未验证」**。

### 8.1 内容、安全与跨平台门槛（A1–A11）

| 编号 | 验收内容与操作 | 通过判据 | 触屏实机结果 | 键盘路径结果 |
| --- | --- | --- | --- | --- |
| **A1 认知** | 桌面摆 4 件 + 贴标签（含错放/错贴改正）+ 4 内部卡进分类箱 | 正确后设备点亮；错误回盘；内存/显存/硬盘解释不混同 | 未验证 | 未验证 |
| **A2 连线** | 翻面完成 PC→显示器 HDMI、PS5→显示器 HDMI；尝试 DP 接 HDMI 口 | 双场景独立接通；DP 停在端口外并说明；常显非真实插拔提示 | 未验证 | 未验证 |
| **A3 保养** | 关机→拔电→拿布→显式点「轻擦」擦 3 区→收起；试「重压」与直接喷液 | 正常完成出「屏幕已清洁」；危险操作出划痕/水痕警示并可撤销 | 未验证 | 未验证 |
| **A4 装机** | CPU/RAM/GPU 放对槽；试错槽/已占/无效区/重复放置 | 对应空槽文字+颜色高亮；右侧显示「`示意价格：未设定`」；错槽实时圈红+拟人求救 | 未验证 | 未验证 |
| **A5 状态** | 装 2 件后撤销，再重置 | 撤销仅移除最近成功件（失败不入栈）；重置清空所有状态 | 未验证 | 未验证 |
| **A6 可操作性** | 分别仅用纯手指触屏与仅用全键盘（Tab/方向键/Enter/Space）跑通 | 双路径均能选/放/报错/重置，焦点框清晰可见，不强制拖拽 | 未验证 | 未验证 |
| **A7 安全离线** | 在 `--network=none` 容器与飞行模式 iPad 运行全流程 | 零崩溃、A1 自动回退离线剧本、零真实系统/硬件读取 | 未验证 | 未验证 |
| **A8 内容复核** | 非制作人员核查全部术语、安全表述与商标合规 | 零未授权商标、零真实报价、无危险真机拆装步骤 | 未验证 | — |
| **A9 性能基线** | 记录真机冷启动与 60s 三渲二旋转+爆炸图交互中位 FPS/内存 | 不卡顿阻塞（参考 `>= 30 FPS`），实测填表，不编造数值 | 未验证 | — |
| **A10 原生 iPadOS** | iPad 实机横竖屏切换、不连键鼠完成全 4 环节 | 旋转状态零丢失；`SafeAreaContainer` 避让 Home 条；所有按钮 `>= 64×64`（`> 44pt`） | 未验证 | — |
| **A11 防旁路** | 仅答认识题、仅播爆炸图、仅看博物馆、尝试调用 skip | `CompletionSnapshot.is_completed` 恒为 `false`；无跳过入口 | 未验证 | 未验证 |

### 8.2 精细交互与实机证据清单（I1–I16）

| 编号 | 测试动作 | 预期结果 | 触屏(iPadOS) | 全键盘 | 留存证据位 |
| --- | --- | --- | --- | --- | --- |
| **I1** | 认识-成功 | 主机等 4 件落位并贴对标签点亮 | 未验证 | 未验证 | `docs/qa/ev_hw_i1.png` |
| **I2** | 认识-错误 | 主机放显示器位、错贴标签后改正 | 未验证 | 未验证 | `docs/qa/ev_hw_i2.png` |
| **I3** | 连线-成功 | PC 翻面连 HDMI，两端显示已连接 | 未验证 | 未验证 | `docs/qa/ev_hw_i3.png` |
| **I4** | 连线-错误 | DP 接 HDMI 口停在端口外并说明原因 | 未验证 | 未验证 | `docs/qa/ev_hw_i4.png` |
| **I5** | 连线-切场景 | 切 PS5 独立连线，回切 PC 状态不丢 | 未验证 | 未验证 | `docs/qa/ev_hw_i5.png` |
| **I6** | 保养-危险操作 | 点「重压」出划痕、未拔电拿喷雾拦截，撤销恢复 | 未验证 | 未验证 | `docs/qa/ev_hw_i6.png` |
| **I7** | 装机-成功 | CPU/RAM/GPU 入槽，右侧显示「`示意价格：未设定`」 | 未验证 | 未验证 | `docs/qa/ev_hw_i7.png` |
| **I8** | 装机-错误 | 错槽（内存→CPU槽）/已占/无效区/重复均拦截圈红 | 未验证 | 未验证 | `docs/qa/ev_hw_i8.png` |
| **I9** | 撤销与重置 | 撤销不回退失败操作；重置清空所有槽与完成标 | 未验证 | 未验证 | `docs/qa/ev_hw_i9.png` |
| **I10** | 双路径独立 | 纯触屏与纯键盘（Tab/方向键/Enter）分别记录 | 未验证 | 未验证 | `docs/qa/ev_hw_i10.mp4` |
| **I11** | 连点与切出重进 | `<60ms` 连点防抖不重复计数；退出重置不留残态 | 未验证 | 未验证 | `docs/qa/ev_hw_i11.txt` |
| **I12** | 触屏主路径 | 全程仅「点拿起→点放下」，零强制拖拽 | 未验证 | — | `docs/qa/ev_hw_i12.mp4` |
| **I13** | 触控热区与安全区 | 所有槽位/按钮 `>= 44×44 pt`，不被 Home 指示条遮挡 | 未验证 | — | `docs/qa/ev_hw_i13.png` |
| **I14** | 横竖屏旋转 | 进行中横竖屏来回旋转，部件/连线/报错零丢失 | 未验证 | — | `docs/qa/ev_hw_i14.png` |
| **I15** | 通关防旁路 | 仅看爆炸图/A1 讲解/博物馆/问答均不产生通关标记 | 未验证 | 未验证 | `docs/qa/ev_hw_i15.png` |
| **I16** | 静音与减动效 | 关全音效 + 开 `reduce_motion` 靠图标+文字仍全通关 | 未验证 | 未验证 | `docs/qa/ev_hw_i16.png` |
