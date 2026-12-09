# 02｜软件课程与系统修复模拟 — Godot 4.6 Agent 直接执行方案

> **启动状态**：**Phase 2（软件扩展期，获批后零重构直接照本方案开工）**。  
> **Phase 1 协作规则**：遵照 11-24「硬件优先、软件后续」及分期拍板，Phase 1（AIY HACK LEAGUE 3 分钟演示期间）仅在 `03` 平台首页「软」入口保留一个**明确标注「第二阶段建设中 / 敬请期待」的非伪造占位说明页**（`plugin_manifest.json` 标记 `status = "phase2_planned"`）。一旦 Phase 1 闭环进入 Phase 2，执行 Agent **无需再做任何架构调研**，直接依据本方案在 `res://plugins/courses/software_sim/` 与 `res://tests/unit/software/` 落盘编码并跑通 Docker 门禁与 iPadOS 实机验收。  
> **前置阅读**：[00-总控架构与技术路线总纲.md](00-总控架构与技术路线总纲.md)、[03-交互学习平台与运行框架-Agent执行方案.md](03-交互学习平台与运行框架-Agent执行方案.md)、[05-项目统筹、Docker测试与iPad构建验收-Agent执行方案.md](05-项目统筹、Docker测试与iPad构建验收-Agent执行方案.md)。  
> **事实与状态声明**：本方案依据父目录 `../界面设计01-02.jpg` 与 `../02-软件课程与系统修复模拟-Agent项目文档.md` 扩写；本文档为直接可执行工程蓝图，不表示 Phase 2 代码已实现或 iPad 实机已验收。

---

## 1. Agent 任务卡、文件所有权与目录结构

| 属性 | 约定 |
| --- | --- |
| **引擎与语言** | Godot 4.6，纯 GDScript 2.0（严格静态类型，`class_name`、`Array[T]`、`Dictionary`、typed `signal`） |
| **独占可写目录** | `res://plugins/courses/software_sim/`、`res://tests/unit/software/` |
| **只读引用目录** | `res://core/contracts/`、`res://core/services/`、`res://core/ui_components/` |
| **严禁触碰** | `project.godot`、`res://app/`、`res://plugins/courses/hardware_sim/`、`res://plugins/courses/pseudocode_wizard/`、父目录原版文件 |
| **绝对安全红线** | **100% 纯内存虚拟状态**！课程插件内严禁枚举磁盘目录、严禁写入真实磁盘路径、严禁调用外部进程执行或系统外链打开、严禁动态表达式求值、严禁调用真实杀毒/分区/PE/重装命令或引导用户修改真实系统注册表；所有界面持续常显静态安全横幅「**模拟环境，不会修改真实电脑**」 |
| **禁用标识符守卫** | 为确保 `05` 的 `scripts/security_scan.ps1` 零告警通过，`res://plugins/courses/software_sim/` 内所有 `.gd` / `.json` / `.tscn` 文件（含注释）均不得出现禁用符号或硬编码密钥 |

### 1.1 插件内部完整目录树

```text
res://plugins/courses/software_sim/
├── plugin_manifest.json                     # Phase 1 标 status="phase2_planned"；Phase 2 切为 "active"
├── software_course_root.tscn                # 继承 CourseModuleBase 的主课程场景（1:1 还原白板 01-02）
├── software_course_root.gd                  # 课程控制根脚本：桥接契约、横竖屏适配、UI 绑定、S2/J1/E1
├── dev_standalone.tscn                      # 独立 Mock 调试入口（不依赖 03 主壳即可自测）
├── dev_standalone.gd                        # Mock 容器宿主与动作日志面板
├── state/
│   ├── software_sim_state.gd                # 纯 RefCounted 确定性内存状态机（零节点/零磁盘依赖）
│   └── software_action_dispatcher.gd        # 纯 RefCounted 动作派发器与防旁路/越序拦截校验器
├── stages/
│   ├── pre_entry_os_selector.gd             # 入课前 Windows / iOS / Android 选择浮层控制器
│   ├── stage_theme_demo.gd                  # 1. 黑白模式教学（独立于平台全局主题）
│   ├── stage_case_a_desktop.gd              # 2. 多系统装卸载对比 + Case A 桌面/回收站/应用列表
│   ├── stage_genuine_check.gd               # 3. 正版查找离线模拟浏览器 vs 捆绑钓鱼陷阱
│   ├── stage_case_b_boot_pc.gd              # 4. Case B 虚拟电脑开机、启动修复、拔U盘、随时求助
│   ├── stage_case_c_doc_editor.gd           # 5. Case C 软键盘输入、VirtualKeyboardAvoidance 保存与脏状态
│   ├── stage_c1_doctor_script.gd            # 6. C1 电脑医生问诊外壳 + 只读假注册表/启动项排查视图
│   └── stage_c2_virus_house.gd              # 7. C2 病毒卡通屋纯内存虚拟任务管理器异常进程清理
└── data/
    ├── sim_apps.json                        # 多系统装卸载对比 + Case A 初始桌面/应用/复核题数据
    ├── genuine_cases.json                   # 离线模拟浏览器搜索结果（正版签名包 vs 捆绑钓鱼页）
    ├── boot_diag_cases.json                 # Case B 故障流 + 求助指引 + C1 只读假注册表 + E1 拟人台词
    └── fake_processes.json                  # C2 病毒卡通屋虚拟任务管理器进程与保护规则数据
```

### 1.2 `res://plugins/courses/software_sim/plugin_manifest.json`

- **Phase 1 规则**：`status` 固定为 `"phase2_planned"`。`03` 的 `PluginRegistry` 扫描到此字段后将其隔离为「第二阶段建设中」卡片，**绝不伪装成可通关课程**。
- **Phase 2 激活规则**：获批进入 Phase 2 后，仅将 `"status"` 改为 `"active"` 即可接入 `ModuleContainer`（必须保留至少 1 个 `mutates_state: true` 的步骤并通过 `05` 跨模块契约单测）。

```json
{
  "schema_version": "1.0.0",
  "plugin_id": "software_sim",
  "plugin_type": "course",
  "status": "phase2_planned",
  "version": "1.0.0",
  "board_section": "software",
  "level": "basic",
  "entry_scene": "res://plugins/courses/software_sim/software_course_root.tscn",
  "title_key": "sw.course.title",
  "summary_key": "sw.course.summary",
  "title_fallback": "软件常识与系统安全修复模拟",
  "summary_fallback": "分清删快捷方式与卸载、模拟Windows启动排障、识别正版下载与黑白模式。",
  "supports_touch": true,
  "supports_keyboard": true,
  "supports_portrait": true,
  "supports_landscape": true,
  "min_touch_target_pt": 44,
  "safety_banner_key": "sw.banner.sim_only",
  "safety_banner_fallback": "模拟环境，不会修改真实电脑",
  "interaction_steps": [
    {
      "step_id": "sw_select_os_and_theme",
      "stage": "theme_os",
      "title_key": "sw.step.os_theme",
      "action_type": "toggle_sim_color_mode",
      "mutates_state": true,
      "required": true
    },
    {
      "step_id": "sw_case_a_remove_shortcut",
      "stage": "case_a",
      "title_key": "sw.step.remove_shortcut",
      "action_type": "move_shortcut_to_trash",
      "mutates_state": true,
      "required": true
    },
    {
      "step_id": "sw_case_a_uninstall_app",
      "stage": "case_a",
      "title_key": "sw.step.uninstall_app",
      "action_type": "uninstall_virtual_app",
      "mutates_state": true,
      "required": true
    },
    {
      "step_id": "sw_genuine_verify_source",
      "stage": "genuine",
      "title_key": "sw.step.genuine_check",
      "action_type": "classify_download_source",
      "mutates_state": true,
      "required": true
    },
    {
      "step_id": "sw_case_b_power_on",
      "stage": "case_b",
      "title_key": "sw.step.power_on",
      "action_type": "power_on_virtual_pc",
      "mutates_state": true,
      "required": true
    },
    {
      "step_id": "sw_case_b_boot_repair",
      "stage": "case_b",
      "title_key": "sw.step.boot_repair",
      "action_type": "run_startup_repair",
      "mutates_state": true,
      "required": true
    },
    {
      "step_id": "sw_case_b_unplug_usb",
      "stage": "case_b",
      "title_key": "sw.step.unplug_usb",
      "action_type": "unplug_virtual_usb",
      "mutates_state": true,
      "required": true
    },
    {
      "step_id": "sw_case_b_reboot_recover",
      "stage": "case_b",
      "title_key": "sw.step.reboot_recover",
      "action_type": "reboot_virtual_pc",
      "mutates_state": true,
      "required": true
    }
  ],
  "optional_extension_steps": [
    {
      "step_id": "sw_case_c_doc_save_dirty",
      "stage": "case_c",
      "title_key": "sw.step.doc_save",
      "action_type": "save_virtual_doc",
      "mutates_state": true,
      "required": false
    },
    {
      "step_id": "sw_c1_inspect_sim_registry",
      "stage": "c1_doctor",
      "title_key": "sw.step.c1_inspect",
      "action_type": "inspect_sim_registry_key",
      "mutates_state": true,
      "required": false
    },
    {
      "step_id": "sw_c2_kill_suspicious_proc",
      "stage": "c2_virus",
      "title_key": "sw.step.c2_kill_proc",
      "action_type": "kill_fake_process",
      "mutates_state": true,
      "required": false
    }
  ]
}
```

> **必做与可选边界冻结**：首轮核心通关条件严格锁定为白板三大专题 + A/B 必做步骤（共 8 个 `required: true` 步骤）；Case A 的「还原纠错练习 / 回收站清理失效入口 / 理解检查题」、Case B 的「错误提示卡 / 寻求帮助」、Case C、C1、C2 均为可独立操作与验证的扩展或复核路径，**不得绕过 8 个必做步骤直接标为课程完成**。若后续产品评审将 Case C 升为首轮必做，须同步修改本清单 `required` 字段与 `SoftwareSimState.is_module_completed()`。

---

## 2. 白板 `界面设计01-02.jpg` 的 `.tscn` 节点树与精确控件属性

### 2.1 白板视觉结构逐区还原说明

对照 `../界面设计01-02.jpg` 白板草图，软件模块复用平台顶部「`软`」入口卡片延展出的统一课程容器，并将白板三大软件主题（`1. 黑白模式`、`2. Windows / iOS / Android 装与卸载`、`3. 正版软件查找`）与既有排障/文档/进阶诊所场景整合进同一套零悬停、大热区 UI：

1. **顶部面包屑与系统栏**：左侧还原白板左上角 `软 | Back`（与 `01` 的 `硬 | Back` 对称），右侧放置 `TargetOSSwitcher`（Windows / iOS / Android 随时可切换）与常显静态安全横幅 `模拟环境，不会修改真实电脑`。
2. **主工作区中央画布（白板中央矩形框）**：左下/主区域渲染当前子舞台（模拟桌面、虚拟电脑机箱、离线模拟浏览器、虚拟文档编辑器、只读假注册表、虚拟任务管理器），右下角还原白板中的圆形信息/设置按钮（`CircleInfoHelpBtn`），触发当前阶段双通道提示或「寻求帮助」安全出口。
3. **右侧参数对比与章节竖条（白板右侧文本对比框 + 窄竖条）**：左侧 `DetailCompareDrawer` 还原白板右侧带标题与对比横线的说明对比卡片（呈现三系统差异、正版校验细节、C1 假注册表线索），最右缘 `RightChapterRail` 为数字章节按钮竖列，支持一键折叠以让位给竖屏画布。
4. **底部操作条（白板右下角四格动作槽）**：放置当前选中对象的快捷操作按钮（如「移入回收站」「还原」「模拟卸载」「加入安装队列」「拦截钓鱼页」「寻求帮助」），所有触控按钮在逻辑视口 `1366×1024` 下严格满足 `custom_minimum_size >= Vector2(64, 64)`，间距 `>= 12 px`。

### 2.2 `software_course_root.tscn` 完整节点树与精确属性

```text
SoftwareCourseRoot (Control, script: software_course_root.gd, extends CourseModuleBase)
│  [anchors_preset=15(FULL_RECT), size_flags_h=3, size_flags_v=3]
├── SafeAreaMargin (SafeAreaContainer) [anchors_preset=15]
│   └── RootVBox (VBoxContainer) [theme_override_constants/separation=10]
│       ├── TopHeaderBar (HBoxContainer) [custom_minimum_size=(0, 68), separation=10]
│       │   ├── SectionBadge (PanelContainer) [custom_minimum_size=(64, 64)]
│       │   │   └── SectionLabel (Label: "软", horizontal_alignment=1, vertical_alignment=1)
│       │   ├── BackButton (TouchTargetButton) [text="Back", custom_minimum_size=(84, 64), focus_mode=2]
│       │   ├── PathBreadcrumb (Label) [text="软 → 1. 黑白模式", size_flags_h=3]
│       │   ├── TargetOSSwitcher (OptionButton) [custom_minimum_size=(168, 64), focus_mode=2]
│       │   │   # Items: 0="Windows", 1="iOS", 2="Android"
│       │   ├── SimSafetyBanner (DualChannelBanner) [custom_minimum_size=(300, 64)]
│       │   │   # 常显图标(shield_sim) + 文字("模拟环境，不会修改真实电脑")，不可关闭
│       │   └── ResetStageBtn (TouchTargetButton) [text="重置本节", custom_minimum_size=(108, 64), focus_mode=2]
│       ├── DualFeedbackBar (DualChannelBanner) [custom_minimum_size=(0, 56)]
│       │   # 同步绑定 CourseModuleBase.feedback_emitted，保证图标+文字双通道即时反馈
│       ├── MainSplit (BoxContainer) [size_flags_v=3, vertical=false(横屏)/true(竖屏), separation=12]
│       │   ├── VirtualDeviceViewport (PanelContainer) [size_flags_h=3, size_flags_v=3, stretch_ratio=2.4]
│       │   │   ├── ViewportVBox (VBoxContainer) [separation=8]
│       │   │   │   ├── StageHost (Control) [size_flags_v=3, clip_contents=true]
│       │   │   │   │   ├── Stage_ThemeDemo (Control, script: stage_theme_demo.gd)
│       │   │   │   │   ├── Stage_CaseA_Desktop (Control, script: stage_case_a_desktop.gd)
│       │   │   │   │   ├── Stage_GenuineCheck (Control, script: stage_genuine_check.gd)
│       │   │   │   │   ├── Stage_CaseB_BootPC (Control, script: stage_case_b_boot_pc.gd)
│       │   │   │   │   ├── Stage_CaseC_DocEditor (Control, script: stage_case_c_doc_editor.gd)
│       │   │   │   │   ├── Stage_C1_DoctorScript (Control, script: stage_c1_doctor_script.gd)
│       │   │   │   │   └── Stage_C2_VirusHouse (Control, script: stage_c2_virus_house.gd)
│       │   │   │   └── BottomActionStrip (HBoxContainer) [custom_minimum_size=(0, 72), separation=12]
│       │   │       │   # 对应白板底部 4 个动作方格 + 右下角圆形信息按钮
│       │   │       ├── SlotAction1Btn (TouchTargetButton) [custom_minimum_size=(120, 64)]
│       │   │       ├── SlotAction2Btn (TouchTargetButton) [custom_minimum_size=(120, 64)]
│       │   │       ├── SlotAction3Btn (TouchTargetButton) [custom_minimum_size=(120, 64)]
│       │       ├── SlotAction4Btn (TouchTargetButton) [custom_minimum_size=(120, 64)]
│       │       │   └── CircleInfoHelpBtn (TouchTargetButton) [custom_minimum_size=(64, 64), text="ⓘ 求助"]
│       │   └── RightDockHBox (HBoxContainer) [size_flags_h=3, size_flags_v=3, stretch_ratio=1.2, separation=8]
│       │       ├── DetailCompareDrawer (PanelContainer) [size_flags_h=3, size_flags_v=3]
│       │       │   └── DetailScroll (ScrollContainer) [size_flags_h=3, size_flags_v=3]
│       │       │       └── DetailVBox (VBoxContainer) [separation=10]
│       │       │           ├── DetailTitle (Label: 当前对比与状态面板)
│       │       │           ├── CompareMatrixBox (VBoxContainer) # 动态填充三系统对比/正版核验/S2课表/J1卡片
│       │       │           └── CompletionBadgeLabel (Label: "必做进度：0 / 8")
│       │       └── RightChapterRail (PanelContainer) [custom_minimum_size=(148, 0)]
│       │           └── RailScroll (ScrollContainer) [horizontal_scroll_mode=0]
│       │               └── RailVBox (VBoxContainer) [separation=10]
│       │                   ├── CollapseRailBtn (TouchTargetButton) [text="⇄ 收起", custom_minimum_size=(124, 64)]
│       │                   ├── Ch1ThemeBtn (TouchTargetButton) [text="1. 黑白模式", custom_minimum_size=(124, 64)]
│       │                   ├── Ch2CaseABtn (TouchTargetButton) [text="2. 多系统装卸", custom_minimum_size=(124, 64)]
│       │                   ├── Ch3GenuineBtn (TouchTargetButton) [text="3. 正版查找", custom_minimum_size=(124, 64)]
│       │                   ├── Ch4BootFixBtn (TouchTargetButton) [text="4. 启动修复", custom_minimum_size=(124, 64)]
│       │                   ├── Ch5DocBtn (TouchTargetButton) [text="5. 文档保存(选)", custom_minimum_size=(124, 64)]
│       │                   ├── Ch6DoctorBtn (TouchTargetButton) [text="6. 电脑医生C1", custom_minimum_size=(124, 64)]
│       │                   ├── Ch7VirusBtn (TouchTargetButton) [text="7. 病毒屋C2", custom_minimum_size=(124, 64)]
│       │                   └── Ch8RoadmapBtn (TouchTargetButton) [text="课表与AI(S2/J1)", custom_minimum_size=(124, 64)]
├── PreEntryOSOverlay (ColorRect) [anchors_preset=15, color=(0.08, 0.10, 0.14, 0.72), visible=true]
│   └── PreEntryCenter (CenterContainer) [anchors_preset=15]
│       └── PreEntryCard (PanelContainer) [custom_minimum_size=(560, 380)]
│           └── PreEntryVBox (VBoxContainer) [separation=16]
│               ├── PreTitle (Label: "进入软件课前，先选一选你常用的设备系统")
│               ├── PreHint (Label: "不同系统的安装与卸载逻辑不同；进入后可在顶栏随时切换。")
│               ├── OSChoiceRow (HBoxContainer) [separation=16, alignment=1]
│               │   ├── ChooseWinBtn (TouchTargetButton) [text="Windows 电脑", custom_minimum_size=(150, 88)]
│               │   ├── ChooseIOSBtn (TouchTargetButton) [text="iOS (iPhone/iPad)", custom_minimum_size=(150, 88)]
│               │   └── ChooseAndroidBtn (TouchTargetButton) [text="Android 手机", custom_minimum_size=(150, 88)]
│               └── PreSafetyNote (Label: "模拟环境，不会修改真实电脑")
└── HelpSafetyModal (AcceptDialog / PanelContainer) [visible=false]
    └── HelpVBox (VBoxContainer) [separation=12]
        ├── HelpTitle (Label: "安全求助出口（不锁定当前进度）")
        ├── HelpBody (RichTextLabel) # 动态渲染停止建议、备份提示、可信专业人员指引
        └── CloseHelpBtn (TouchTargetButton) [text="返回继续模拟", custom_minimum_size=(160, 64)]
```

### 2.3 卡通化视觉 Token 与横竖屏自适应规则

- **卡通 `StyleBoxFlat` 规范（本地主题覆盖，不影响 `03` 全局主题）**：
  - `corner_radius_top_left/right/bottom_left/bottom_right = 16`
  - `border_width_left/top/right/bottom = 3`
  - 选中态/聚焦态：`border_color = Color("#FF8A00")`，边框加粗为 `4 px`（保证外接键盘 `Tab` 焦点肉眼清晰）。
- **横竖屏自适应（`_notification(NOTIFICATION_RESIZED)`）**：
  - 当 `size.x >= size.y`（横屏，如 iPad `1366×1024`）：`MainSplit.vertical = false`，`DetailCompareDrawer` 位于右侧。
  - 当 `size.x < size.y`（竖屏，如 `1024×1366`）：`MainSplit.vertical = true`，主画布在上（`stretch_ratio = 2.0`）、对比面板在下（`stretch_ratio = 1.0`），`RightChapterRail` 自动折叠宽度为 `76 px`（仅保留序号图标与简短标签，按钮高度仍保持 `>= 64 px`）。
  - **严禁重绘时重置或重建 `SoftwareSimState`**；仅通过 `refresh_ui_from_state()` 刷新可见控件。

### 2.4 七大子舞台的交互与控件细则

1. **`Stage_ThemeDemo`（1. 黑白模式教学）**：
   - 内含一张「虚拟系统外观设置卡」（独立于 `03` 全局 `ThemeManager`，防止把教学实验变成全站主题覆盖）：提供「浅色模式（Light）」「深色模式（Dark）」「跟随虚拟系统（System）」3 个大按钮（`>= 140×64`）。
   - 右侧嵌入「模拟网页/文档预览窗」与实时护眼指示卡：切换后即时改变预览窗背景/前景色、显示文本对比度说明（如浅色黑字 vs 深色柔白字）与双通道徽章「当前模式：浅色 / 深色」。
2. **`Stage_CaseA_Desktop`（2. 多系统装/卸载对比 + Case A 闭环）**：
   - 顶部提供「系统对比切换卡」（Windows / iOS / Android）显示三系统核心差异（Windows：应用列表卸载 + `Ctrl+Z` 撤销删除文件；iOS：长按图标弹出「移除 App」vs「从主屏幕移除」；Android：应用信息「卸载」vs 桌面「移除」）。
   - 主区左侧为卡通虚拟桌面（含 `示例文档` 图标按钮 `>= 88×88` 与 `虚拟回收站` 目标槽 `>= 96×96`，角标显示 `回收站: N`）；点选 `示例文档` 后图标浮起（Y 向上偏移 `8 px`）且底部出现操作条「移入回收站」；也可直接点 `虚拟回收站` 完成放置。
   - 主区右侧为 `虚拟应用列表` 抽屉（列出 `示例文档 (模拟应用 v1.0)`）与 `回收站详情面板`（图标在回收站时显示 `还原` 按钮；应用卸载后该条目在回收站中自动标为 `已失效的模拟入口` 并提供可选 `清理` 按钮）。
   - 点「模拟卸载」弹出**模拟二次确认面板**（「仅从模拟应用列表卸载，不会修改真实电脑」→ 确认卸载）。
   - 底部附带「理解检查小问答」（问：「把桌面图标放进回收站后，应用是否还在？」），明确标明「仅作知识复核，答对或答错均不改变通关标记」。
3. **`Stage_GenuineCheck`（3. 正版查找离线模拟浏览器）**：
   - 内嵌纯离线 `SimBrowserPanel`：顶部假地址栏（只读显示当前选中的虚构域名，带绿色锁头或红色感叹号图标）、双标签页「模拟搜索引擎」与「虚拟官方应用商店」。
   - 展示两张结构相近的卡片：`src_official_office`（官方站点/应用商店条目，带数字签名指纹与干净的「模拟官方安装包」按钮）与 `src_trap_fastdl`（高仿广告页，诱导「极速下载器」、暗藏勾选「默认安装 3 款捆绑软件」）。
   - 学习者必须**先点选放大镜按钮检视两张卡片的发布者与下载按钮细节**，随后点「加入模拟安装队列」（对正版）与「投入拦截警示箱」（对钓鱼页）。任何外部链接均在内存中拦截并提示「离线模拟浏览器：不跳转真实网络」。
4. **`Stage_CaseB_BootPC`（4. Case B 启动异常诊断与安全修复）**：
   - 左侧渲染卡通虚拟主机箱：前面板大 `PowerButton`（`>= 80×80`）+ LED 灯珠（灭/红闪/绿亮），机身侧面绘制显眼的 `USBInterfaceSlot` 与外插的 `VirtualUSBStick` 按钮（`>= 88×72`，带高亮拔出箭头提示）。
   - 右侧渲染虚拟显示器屏幕，严格随 `boot_phase` 切换 6 个画面：`POWER_OFF`（黑屏待机）→ `BOOT_ERROR`（「模拟启动异常」+ 可选展开「错误提示」卡片 +「高级选项」按钮）→ `ADVANCED_MENU`（「启动修复」「重新启动」按钮）→ `REPAIR_FAILED`（「修复尝试失败（预设）：请检查外接启动设备」+「重新启动」按钮）→ `REBOOT_MENU`（拔出 U 盘后解锁「正常启动」）→ `RECOVERED`（「模拟恢复成功」+ E1 拟人欢迎台词）。
   - 全程常显右上/底部「寻求帮助」按钮，任何时候点击只打开 `HelpSafetyModal`，不改状态也不阻塞。
5. **`Stage_CaseC_DocEditor`（5. Case C 常用软件虚拟文档保存，可选）**：
   - 整个编辑容器由 `VirtualKeyboardAvoidance` 包裹，`target_scroll_or_panel` 绑定编辑器+底部保存条，iPad 弹出原生软键盘时自动读取 `DisplayServer.virtual_keyboard_get_height()` 上推，保证「保存」按钮与当前编辑行不被遮挡。
   - 含 `DocTextEdit`（`TextEdit`）、双通道状态徽章（「未保存 ●」/「已保存 ✓」）、`SaveTriggerBtn`、虚拟文件夹选择弹窗（固定选入 `示例文件夹`）、文件名输入框 `FileNameInput`（限制纯文本名称，拒绝 `..` / `/` / `\` 真实路径符号）以及内存 `VirtualFileList`。
6. **`Stage_C1_DoctorScript`（6. C1 电脑医生剧本 · 只读假注册表边界）**：
   - 问诊流程卡分为三步：「① 症状清单勾选」「② 假进程状态核对」「③ **只读可视化假注册表/启动项排查视图**」。
   - 视图展示 3 个纯虚构内存键（如 `SimKey/BootOrder`、`SimKey/AutoRun_Banner`、`SimKey/USB_BootFlag`），用户点选条目读取「医生诊断线索」，视图内**故意不设任何修改/删除按钮**，若尝试通过动作派发篡改则明确拦截并说明「教学边界：仅提供只读排查视图，绝不修改或引导修改真实系统注册表」。
7. **`Stage_C2_VirusHouse`（7. 病毒卡通屋 · 纯内存异常进程清理）**：
   - 顶部常显红色提示横幅「**模拟杀毒，不代表真实查杀能力；如真实电脑中毒请立即断网并找可信专业人员**」。
   - 主区为卡通「虚拟任务管理器」：显示每条虚拟进程的名称、拟人表情、CPU 占用进度条、内存占用进度条及状态标签；用户点选标有异常表现的虚拟弹窗/挖矿演示进程，点击「模拟结束进程」，将其从内存活动列表清理并恢复总占用条到绿色健康区间；若误点保护性的核心系统模拟进程（如 `sim_kernel_ui`），拦截并提示「关键模拟系统进程受保护，不可结束」。

### 2.5 独立调试入口 `dev_standalone.tscn` / `dev_standalone.gd`

在 `03` 主壳未联调或 Phase 2 独立开发期间，执行 Agent 通过 `res://plugins/courses/software_sim/dev_standalone.tscn` 直接启动运行与调试：

```gdscript
# res://plugins/courses/software_sim/dev_standalone.gd
class_name SoftwareDevStandalone
extends Control

const COURSE_SCENE: PackedScene = preload("res://plugins/courses/software_sim/software_course_root.tscn")

@onready var _course_host: Control = $Margin/VBox/CourseHost
@onready var _status_label: Label = $Margin/VBox/DebugBar/StatusLabel
@onready var _reset_btn: Button = $Margin/VBox/DebugBar/ResetBtn
@onready var _bypass_btn: Button = $Margin/VBox/DebugBar/TestBypassBtn

var _module: CourseModuleBase = null

func _ready() -> void:
	var inst: Node = COURSE_SCENE.instantiate()
	_module = inst as CourseModuleBase
	_course_host.add_child(_module)
	_module.state_changed.connect(_on_state_changed)
	_module.completion_updated.connect(_on_completion_updated)
	_module.feedback_emitted.connect(_on_feedback_emitted)
	_module.mount_module({
		"mode": "standalone_mock",
		"custom_pc_name": "小箱一号",
		"initial_os": "windows"
	})
	_reset_btn.pressed.connect(func() -> void: _module.reset_module())
	_bypass_btn.pressed.connect(_on_test_bypass_pressed)

func _on_state_changed(_snap: Dictionary) -> void:
	_refresh_summary()

func _on_completion_updated(_comp: CompletionSnapshot) -> void:
	_refresh_summary()

func _on_feedback_emitted(ev: FeedbackEvent) -> void:
	_status_label.text = "[%s] %s" % [String(ev.icon_id), ev.message_fallback]

func _on_test_bypass_pressed() -> void:
	var res: ActionResult = _module.dispatch_action(
		ActionPayload.new(&"skip", &"", &"", {}, &"keyboard")
	)
	_status_label.text = "旁路测试拦截=%s (%s)" % [str(not res.ok), String(res.error_code)]

func _refresh_summary() -> void:
	var comp: CompletionSnapshot = _module.get_completion_snapshot()
	_status_label.text = "已完成 %d / %d | 通关=%s | 拦截=%d" % [
		comp.completed_steps.size(),
		comp.total_required_steps,
		str(comp.is_completed),
		comp.bypass_blocked_count
	]
```

---

## 3. 核心 GDScript 2.0 状态机、派发器与全量状态转移表

> **架构铁律**：`SoftwareSimState` 与 `SoftwareActionDispatcher` 均为纯 `RefCounted` 类，**零 SceneTree 节点依赖、零 Autoload 强绑定、零磁盘与进程 API**，可在 Docker Headless 中被单元测试直接实例化。

### 3.1 `res://plugins/courses/software_sim/state/software_sim_state.gd`

```gdscript
# res://plugins/courses/software_sim/state/software_sim_state.gd
class_name SoftwareSimState
extends RefCounted

enum TargetOS { WINDOWS, IOS, ANDROID }
enum SimColorMode { LIGHT, DARK, SYSTEM }
enum ShortcutLoc { ON_DESKTOP, IN_TRASH, INVALIDATED, PURGED }
enum BootPhase { POWER_OFF, BOOT_ERROR, ADVANCED_MENU, REPAIR_FAILED, REBOOT_READY, RECOVERED }

const REQUIRED_STEP_IDS: Array[StringName] = [
	&"sw_select_os_and_theme",
	&"sw_case_a_remove_shortcut",
	&"sw_case_a_uninstall_app",
	&"sw_genuine_verify_source",
	&"sw_case_b_power_on",
	&"sw_case_b_boot_repair",
	&"sw_case_b_unplug_usb",
	&"sw_case_b_reboot_recover"
]

# --- 跨模块关联字段 (E1 / 导航) ---
var active_chapter: StringName = &"theme_os"
var os_selected_on_entry: bool = false
var selected_os: TargetOS = TargetOS.WINDOWS
var custom_pc_name: String = "小箱一号"

# --- 1. 黑白模式 (独立于平台主题) ---
var sim_color_mode: SimColorMode = SimColorMode.LIGHT
var color_toggled_once: bool = false

# --- 2. Case A: 快捷方式不等于卸载 ---
var shortcut_selected: bool = false
var shortcut_loc: ShortcutLoc = ShortcutLoc.ON_DESKTOP
var app_list_open: bool = false
var selected_app_id: StringName = &""
var uninstall_confirm_open: bool = false
var app_installed: bool = true
var case_a_restored_once: bool = false
var case_a_quiz_answered: bool = false
var case_a_quiz_correct: bool = false

# --- 3. 正版查找模拟浏览器 ---
var genuine_inspected_ids: Array[StringName] = []
var genuine_queued_official: bool = false
var genuine_blocked_trap: bool = false
var genuine_last_blocked_url: String = ""

# --- 4. Case B: Windows 启动修复模拟 ---
var boot_phase: BootPhase = BootPhase.POWER_OFF
var usb_inserted: bool = true
var error_tip_viewed: bool = false
var help_modal_open: bool = false
var help_opened_count: int = 0

# --- 5. Case C: 常用软件虚拟文档 (可选扩展) ---
var virtual_doc_text: String = ""
var virtual_doc_saved: bool = false
var virtual_doc_dirty: bool = false
var virtual_doc_last_saved_text: String = ""
var virtual_selected_folder: String = ""
var virtual_files: Dictionary = {}

# --- 6. C1: 电脑医生 (只读假注册表排查视图) ---
var c1_checked_symptoms: Array[StringName] = []
var c1_inspected_reg_keys: Array[StringName] = []
var c1_blocked_write_attempts: int = 0

# --- 7. C2: 病毒卡通屋 (纯内存虚拟任务管理器) ---
var c2_processes: Array[Dictionary] = []
var c2_selected_pid: StringName = &""
var c2_killed_suspicious_count: int = 0

# --- 防旁路记录 ---
var bypass_blocked_count: int = 0

func _init() -> void:
	reset_all()

func reset_all() -> void:
	active_chapter = &"theme_os"
	os_selected_on_entry = false
	selected_os = TargetOS.WINDOWS
	sim_color_mode = SimColorMode.LIGHT
	color_toggled_once = false

	reset_case_a()
	reset_genuine()
	reset_case_b()
	reset_case_c()
	reset_c1()
	reset_c2()
	bypass_blocked_count = 0

func reset_case_a() -> void:
	shortcut_selected = false
	shortcut_loc = ShortcutLoc.ON_DESKTOP
	app_list_open = false
	selected_app_id = &""
	uninstall_confirm_open = false
	app_installed = true
	case_a_restored_once = false
	case_a_quiz_answered = false
	case_a_quiz_correct = false

func reset_genuine() -> void:
	genuine_inspected_ids.clear()
	genuine_queued_official = false
	genuine_blocked_trap = false
	genuine_last_blocked_url = ""

func reset_case_b() -> void:
	boot_phase = BootPhase.POWER_OFF
	usb_inserted = true
	error_tip_viewed = false
	help_modal_open = false

func reset_case_c() -> void:
	virtual_doc_text = ""
	virtual_doc_saved = false
	virtual_doc_dirty = false
	virtual_doc_last_saved_text = ""
	virtual_selected_folder = ""
	virtual_files.clear()

func reset_c1() -> void:
	c1_checked_symptoms.clear()
	c1_inspected_reg_keys.clear()
	c1_blocked_write_attempts = 0

func reset_c2() -> void:
	c2_selected_pid = &""
	c2_killed_suspicious_count = 0
	c2_processes = [
		{ "pid": "sim_kernel_ui", "name": "系统桌面管家 (模拟核心)", "cpu": 4, "mem": 12, "is_suspicious": false, "protected": true, "alive": true },
		{ "pid": "sim_audio_srv", "name": "模拟音频服务", "cpu": 2, "mem": 8, "is_suspicious": false, "protected": true, "alive": true },
		{ "pid": "sim_popup_ad", "name": "疯狂弹窗小怪 (模拟异常)", "cpu": 48, "mem": 34, "is_suspicious": true, "protected": false, "alive": true },
		{ "pid": "sim_coin_goblin", "name": "偷吃算力幽灵 (模拟异常)", "cpu": 39, "mem": 28, "is_suspicious": true, "protected": false, "alive": true }
	]

func load_fake_processes_from_array(items: Array) -> void:
	c2_processes.clear()
	for raw_item: Variant in items:
		if raw_item is Dictionary:
			var item: Dictionary = (raw_item as Dictionary).duplicate(true)
			item["alive"] = true
			c2_processes.append(item)

func is_theme_step_done() -> bool:
	return os_selected_on_entry and color_toggled_once

func is_case_a_shortcut_removed() -> bool:
	return shortcut_loc == ShortcutLoc.IN_TRASH or shortcut_loc == ShortcutLoc.INVALIDATED or shortcut_loc == ShortcutLoc.PURGED

func is_case_a_done() -> bool:
	return is_case_a_shortcut_removed() and (not app_installed)

func is_genuine_done() -> bool:
	return genuine_queued_official and genuine_blocked_trap

func is_case_b_done() -> bool:
	return (boot_phase == BootPhase.RECOVERED) and (not usb_inserted)

func is_case_c_done() -> bool:
	return virtual_files.size() > 0 and virtual_doc_dirty

func is_c1_done() -> bool:
	return c1_checked_symptoms.size() >= 1 and c1_inspected_reg_keys.size() >= 1

func is_c2_done() -> bool:
	for proc: Dictionary in c2_processes:
		if bool(proc.get("is_suspicious", false)) and bool(proc.get("alive", true)):
			return false
	return c2_processes.size() > 0 and c2_killed_suspicious_count > 0

func get_c2_total_cpu() -> int:
	var total: int = 0
	for proc: Dictionary in c2_processes:
		if bool(proc.get("alive", true)):
			total += int(proc.get("cpu", 0))
	return clampi(total, 0, 100)

func get_completed_step_ids() -> Array[StringName]:
	var steps: Array[StringName] = []
	if is_theme_step_done():
		steps.append(&"sw_select_os_and_theme")
	if is_case_a_shortcut_removed():
		steps.append(&"sw_case_a_remove_shortcut")
	if not app_installed:
		steps.append(&"sw_case_a_uninstall_app")
	if is_genuine_done():
		steps.append(&"sw_genuine_verify_source")
	if boot_phase != BootPhase.POWER_OFF:
		steps.append(&"sw_case_b_power_on")
	if boot_phase == BootPhase.REPAIR_FAILED or boot_phase == BootPhase.REBOOT_READY or boot_phase == BootPhase.RECOVERED:
		steps.append(&"sw_case_b_boot_repair")
	if not usb_inserted:
		steps.append(&"sw_case_b_unplug_usb")
	if is_case_b_done():
		steps.append(&"sw_case_b_reboot_recover")
	return steps

func is_module_completed() -> bool:
	return get_completed_step_ids().size() == REQUIRED_STEP_IDS.size()

func to_snapshot_dict() -> Dictionary:
	return {
		"active_chapter": String(active_chapter),
		"os_selected_on_entry": os_selected_on_entry,
		"selected_os": int(selected_os),
		"custom_pc_name": custom_pc_name,
		"sim_color_mode": int(sim_color_mode),
		"color_toggled_once": color_toggled_once,
		"shortcut_selected": shortcut_selected,
		"shortcut_loc": int(shortcut_loc),
		"app_list_open": app_list_open,
		"selected_app_id": String(selected_app_id),
		"uninstall_confirm_open": uninstall_confirm_open,
		"app_installed": app_installed,
		"case_a_restored_once": case_a_restored_once,
		"case_a_quiz_answered": case_a_quiz_answered,
		"case_a_quiz_correct": case_a_quiz_correct,
		"genuine_inspected_ids": genuine_inspected_ids.map(func(id: StringName) -> String: return String(id)),
		"genuine_queued_official": genuine_queued_official,
		"genuine_blocked_trap": genuine_blocked_trap,
		"genuine_last_blocked_url": genuine_last_blocked_url,
		"boot_phase": int(boot_phase),
		"usb_inserted": usb_inserted,
		"error_tip_viewed": error_tip_viewed,
		"help_modal_open": help_modal_open,
		"help_opened_count": help_opened_count,
		"virtual_doc_text": virtual_doc_text,
		"virtual_doc_saved": virtual_doc_saved,
		"virtual_doc_dirty": virtual_doc_dirty,
		"virtual_doc_last_saved_text": virtual_doc_last_saved_text,
		"virtual_selected_folder": virtual_selected_folder,
		"virtual_files": virtual_files.duplicate(true),
		"c1_checked_symptoms": c1_checked_symptoms.map(func(id: StringName) -> String: return String(id)),
		"c1_inspected_reg_keys": c1_inspected_reg_keys.map(func(id: StringName) -> String: return String(id)),
		"c1_blocked_write_attempts": c1_blocked_write_attempts,
		"c2_processes": c2_processes.duplicate(true),
		"c2_selected_pid": String(c2_selected_pid),
		"c2_killed_suspicious_count": c2_killed_suspicious_count,
		"bypass_blocked_count": bypass_blocked_count
	}

func from_snapshot_dict(data: Dictionary) -> void:
	if data.is_empty():
		return
	active_chapter = StringName(str(data.get("active_chapter", "theme_os")))
	os_selected_on_entry = bool(data.get("os_selected_on_entry", false))
	selected_os = int(data.get("selected_os", TargetOS.WINDOWS)) as TargetOS
	custom_pc_name = str(data.get("custom_pc_name", "小箱一号"))
	sim_color_mode = int(data.get("sim_color_mode", SimColorMode.LIGHT)) as SimColorMode
	color_toggled_once = bool(data.get("color_toggled_once", false))
	shortcut_selected = bool(data.get("shortcut_selected", false))
	shortcut_loc = int(data.get("shortcut_loc", ShortcutLoc.ON_DESKTOP)) as ShortcutLoc
	app_list_open = bool(data.get("app_list_open", false))
	selected_app_id = StringName(str(data.get("selected_app_id", "")))
	uninstall_confirm_open = bool(data.get("uninstall_confirm_open", false))
	app_installed = bool(data.get("app_installed", true))
	case_a_restored_once = bool(data.get("case_a_restored_once", false))
	case_a_quiz_answered = bool(data.get("case_a_quiz_answered", false))
	case_a_quiz_correct = bool(data.get("case_a_quiz_correct", false))

	genuine_inspected_ids.clear()
	for s: Variant in data.get("genuine_inspected_ids", []):
		genuine_inspected_ids.append(StringName(str(s)))
	genuine_queued_official = bool(data.get("genuine_queued_official", false))
	genuine_blocked_trap = bool(data.get("genuine_blocked_trap", false))
	genuine_last_blocked_url = str(data.get("genuine_last_blocked_url", ""))

	boot_phase = int(data.get("boot_phase", BootPhase.POWER_OFF)) as BootPhase
	usb_inserted = bool(data.get("usb_inserted", true))
	error_tip_viewed = bool(data.get("error_tip_viewed", false))
	help_modal_open = bool(data.get("help_modal_open", false))
	help_opened_count = int(data.get("help_opened_count", 0))

	virtual_doc_text = str(data.get("virtual_doc_text", ""))
	virtual_doc_saved = bool(data.get("virtual_doc_saved", false))
	virtual_doc_dirty = bool(data.get("virtual_doc_dirty", false))
	virtual_doc_last_saved_text = str(data.get("virtual_doc_last_saved_text", ""))
	virtual_selected_folder = str(data.get("virtual_selected_folder", ""))
	var files_raw: Variant = data.get("virtual_files", {})
	virtual_files = (files_raw as Dictionary).duplicate(true) if files_raw is Dictionary else {}

	c1_checked_symptoms.clear()
	for s1: Variant in data.get("c1_checked_symptoms", []):
		c1_checked_symptoms.append(StringName(str(s1)))
	c1_inspected_reg_keys.clear()
	for s2: Variant in data.get("c1_inspected_reg_keys", []):
		c1_inspected_reg_keys.append(StringName(str(s2)))
	c1_blocked_write_attempts = int(data.get("c1_blocked_write_attempts", 0))

	c2_processes.clear()
	for p: Variant in data.get("c2_processes", []):
		if p is Dictionary:
			c2_processes.append((p as Dictionary).duplicate(true))
	c2_selected_pid = StringName(str(data.get("c2_selected_pid", "")))
	c2_killed_suspicious_count = int(data.get("c2_killed_suspicious_count", 0))
	bypass_blocked_count = int(data.get("bypass_blocked_count", 0))
```

### 3.2 `res://plugins/courses/software_sim/state/software_action_dispatcher.gd`

```gdscript
# res://plugins/courses/software_sim/state/software_action_dispatcher.gd
class_name SoftwareActionDispatcher
extends RefCounted

const BYPASS_ACTIONS: Array[StringName] = [
	&"skip",
	&"force_complete",
	&"auto_solve",
	&"finish_by_quiz"
]

func apply(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if payload == null:
		return ActionResult.fail(&"NULL_PAYLOAD", "sw.err.null_payload", "动作参数不能为空")

	if payload.action_id in BYPASS_ACTIONS:
		state.bypass_blocked_count += 1
		return ActionResult.fail(
			&"BYPASS_FORBIDDEN",
			"sw.err.bypass_forbidden",
			"必须按步骤亲手完成模拟操作，不能跳过或直接通关"
		)

	match payload.action_id:
		&"switch_chapter":
			return _handle_switch_chapter(state, payload)
		&"select_target_os":
			return _handle_select_os(state, payload)
		&"toggle_sim_color_mode":
			return _handle_toggle_color_mode(state, payload)
		&"select_desktop_shortcut":
			return _handle_select_shortcut(state, payload)
		&"move_shortcut_to_trash":
			return _handle_move_shortcut_to_trash(state, payload)
		&"restore_shortcut_from_trash":
			return _handle_restore_shortcut(state)
		&"purge_invalidated_shortcut":
			return _handle_purge_invalidated(state)
		&"open_app_list":
			state.app_list_open = true
			return ActionResult.success("sw.msg.app_list_open", "已打开虚拟应用列表", true)
		&"select_app_entry":
			return _handle_select_app_entry(state, payload)
		&"remove_icon_from_app_list":
			return ActionResult.fail(
				&"WRONG_OBJECT_APP_LIST",
				"sw.err.wrong_object_app_list",
				"这里是应用列表里的应用本体，不是桌面快捷方式；若要卸载请点「模拟卸载」"
			)
		&"request_uninstall_app":
			return _handle_request_uninstall(state)
		&"confirm_uninstall_app":
			return _handle_confirm_uninstall(state)
		&"answer_case_a_quiz":
			return _handle_case_a_quiz(state, payload)
		&"inspect_download_source":
			return _handle_inspect_source(state, payload)
		&"classify_download_source":
			return _handle_classify_source(state, payload)
		&"open_external_url":
			return ActionResult.fail(
				&"NETWORK_BLOCKED_SIM",
				"sw.err.network_blocked",
				"离线模拟浏览器禁止跳转真实外部网址"
			)
		&"power_on_virtual_pc":
			return _handle_power_on(state)
		&"view_boot_error_tip":
			return _handle_view_error_tip(state)
		&"open_advanced_boot_menu":
			return _handle_open_advanced_menu(state)
		&"run_startup_repair":
			return _handle_run_startup_repair(state)
		&"unplug_virtual_usb":
			return _handle_unplug_usb(state, payload)
		&"reboot_virtual_pc":
			return _handle_reboot_pc(state)
		&"boot_normal_os":
			return _handle_boot_normal(state)
		&"open_help_safety_exit":
			state.help_modal_open = true
			state.help_opened_count += 1
			return ActionResult.success(
				"sw.msg.help_opened",
				"如真实设备有重要数据或不确定故障原因，请立即停止并咨询可信专业人员（本模拟进度保留）",
				false
			)
		&"close_help_safety_exit":
			state.help_modal_open = false
			return ActionResult.success("sw.msg.help_closed", "已关闭求助提示，可继续模拟操作", false)
		&"edit_virtual_doc":
			return _handle_edit_doc(state, payload)
		&"select_virtual_folder":
			return _handle_select_folder(state, payload)
		&"save_virtual_doc":
			return _handle_save_doc(state, payload)
		&"c1_toggle_symptom":
			return _handle_c1_symptom(state, payload)
		&"c1_inspect_sim_registry":
			return _handle_c1_inspect_registry(state, payload)
		&"c1_edit_sim_registry":
			state.c1_blocked_write_attempts += 1
			return ActionResult.fail(
				&"SIM_REGISTRY_READ_ONLY",
				"sw.err.reg_readonly",
				"安全边界限制：假注册表排查视图仅用于只读定位故障线索，严禁修改或教授真实系统注册表改动"
			)
		&"c2_select_process":
			return _handle_c2_select_process(state, payload)
		&"c2_kill_process":
			return _handle_c2_kill_process(state, payload)
		&"reset_current_stage":
			return _handle_reset_stage(state, payload)
		_:
			return ActionResult.fail(&"UNKNOWN_ACTION", "sw.err.unknown_action", "未识别的模拟操作")

func _handle_switch_chapter(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	var allowed: Array[StringName] = [
		&"theme_os", &"case_a", &"genuine", &"case_b", &"case_c", &"c1_doctor", &"c2_virus", &"roadmap_ai"
	]
	if not (payload.target_id in allowed):
		return ActionResult.fail(&"INVALID_CHAPTER", "sw.err.invalid_chapter", "未知的课程章节")
	state.active_chapter = payload.target_id
	return ActionResult.success("sw.msg.chapter_switched", "已切换学习板块", true)

func _handle_select_os(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	match payload.target_id:
		&"windows":
			state.selected_os = SoftwareSimState.TargetOS.WINDOWS
		&"ios":
			state.selected_os = SoftwareSimState.TargetOS.IOS
		&"android":
			state.selected_os = SoftwareSimState.TargetOS.ANDROID
		_:
			return ActionResult.fail(&"INVALID_OS", "sw.err.invalid_os", "仅支持选择 Windows / iOS / Android 模拟对照")
	state.os_selected_on_entry = true
	return ActionResult.success("sw.msg.os_selected", "已选择对照系统：%s" % String(payload.target_id), true)

func _handle_toggle_color_mode(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if not state.os_selected_on_entry:
		return ActionResult.fail(&"OS_NOT_SELECTED", "sw.err.select_os_first", "请先选择你常用的系统（Windows / iOS / Android）")
	match payload.target_id:
		&"light":
			state.sim_color_mode = SoftwareSimState.SimColorMode.LIGHT
		&"dark":
			state.sim_color_mode = SoftwareSimState.SimColorMode.DARK
		&"system":
			state.sim_color_mode = SoftwareSimState.SimColorMode.SYSTEM
		_:
			return ActionResult.fail(&"INVALID_COLOR_MODE", "sw.err.invalid_mode", "未知的黑白显示模式")
	state.color_toggled_once = true
	return ActionResult.success("sw.msg.color_mode_changed", "已切换模拟黑白模式，可对比阅读舒适度", true)

func _handle_select_shortcut(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if payload.target_id == &"":
		state.shortcut_selected = false
		return ActionResult.success("sw.msg.deselected", "已取消图标选中", false)
	if state.shortcut_loc != SoftwareSimState.ShortcutLoc.ON_DESKTOP:
		return ActionResult.fail(&"SHORTCUT_NOT_ON_DESKTOP", "sw.err.not_on_desktop", "桌面上已无该快捷方式图标，请检查回收站或重置")
	state.shortcut_selected = true
	return ActionResult.success("sw.msg.shortcut_selected", "已选中桌面「示例文档」图标，可点虚拟回收站将其移入", true)

func _handle_move_shortcut_to_trash(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if state.shortcut_loc == SoftwareSimState.ShortcutLoc.IN_TRASH:
		return ActionResult.fail(&"ALREADY_IN_TRASH", "sw.err.already_in_trash", "该桌面入口已在回收站中，无需重复移入")
	if state.shortcut_loc != SoftwareSimState.ShortcutLoc.ON_DESKTOP:
		return ActionResult.fail(&"SHORTCUT_MISSING", "sw.err.shortcut_missing", "桌面快捷方式已不存在")
	if payload.slot_id != &"" and payload.slot_id != &"trash_bin":
		return ActionResult.fail(&"WRONG_DROP_TARGET", "sw.err.wrong_target", "这里不是回收站，图标未移出桌面")
	if not state.shortcut_selected:
		return ActionResult.fail(&"SHORTCUT_NOT_PICKED", "sw.err.pick_first", "请先点选桌面上的「示例文档」图标，再点击移入回收站")
	state.shortcut_selected = false
	state.shortcut_loc = SoftwareSimState.ShortcutLoc.IN_TRASH
	return ActionResult.success("sw.msg.moved_to_trash", "桌面入口已进回收站；注意查看应用列表，软件本体仍在！", true)

func _handle_restore_shortcut(state: SoftwareSimState) -> ActionResult:
	if state.shortcut_loc == SoftwareSimState.ShortcutLoc.ON_DESKTOP:
		return ActionResult.fail(&"ALREADY_ON_DESKTOP", "sw.err.already_desktop", "图标仍在桌面上，无需还原")
	if state.shortcut_loc == SoftwareSimState.ShortcutLoc.INVALIDATED or state.shortcut_loc == SoftwareSimState.ShortcutLoc.PURGED:
		return ActionResult.fail(&"RESTORE_INVALIDATED", "sw.err.restore_invalidated", "应用本体已卸载，回收站里仅剩已失效的模拟入口")
	state.shortcut_loc = SoftwareSimState.ShortcutLoc.ON_DESKTOP
	state.shortcut_selected = false
	state.case_a_restored_once = true
	return ActionResult.success("sw.msg.restored_to_desktop", "已从回收站还原桌面入口（纠错演示完成），请再次移除并卸载应用", true)

func _handle_purge_invalidated(state: SoftwareSimState) -> ActionResult:
	if state.shortcut_loc != SoftwareSimState.ShortcutLoc.INVALIDATED:
		return ActionResult.fail(&"NOT_INVALIDATED", "sw.err.not_invalidated", "只有卸载后标记为「已失效的模拟入口」才需要清理")
	state.shortcut_loc = SoftwareSimState.ShortcutLoc.PURGED
	return ActionResult.success("sw.msg.purged_invalid", "已模拟清理失效入口（未触碰真实磁盘）", true)

func _handle_select_app_entry(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if not state.app_list_open:
		return ActionResult.fail(&"APP_LIST_CLOSED", "sw.err.open_app_list", "请先打开虚拟应用列表")
	if not state.app_installed:
		return ActionResult.fail(&"APP_ALREADY_UNINSTALLED", "sw.err.already_uninstalled", "该模拟应用已完成卸载")
	state.selected_app_id = payload.target_id if payload.target_id != &"" else &"sim_doc_app"
	return ActionResult.success("sw.msg.app_selected", "已选中虚拟应用条目，可点「模拟卸载」", true)

func _handle_request_uninstall(state: SoftwareSimState) -> ActionResult:
	if not state.app_installed:
		return ActionResult.fail(&"APP_ALREADY_UNINSTALLED", "sw.err.already_uninstalled", "应用已卸载，无需重复操作")
	if not state.app_list_open or state.selected_app_id == &"":
		return ActionResult.fail(&"NO_APP_SELECTED", "sw.err.select_app_first", "请先打开应用列表并点选「示例文档」应用条目")
	state.uninstall_confirm_open = true
	return ActionResult.success("sw.msg.confirm_uninstall", "请在模拟确认面板确认卸载（仅模拟）", true)

func _handle_confirm_uninstall(state: SoftwareSimState) -> ActionResult:
	if not state.uninstall_confirm_open:
		return ActionResult.fail(&"NO_CONFIRM_PENDING", "sw.err.no_confirm", "请先点击「模拟卸载」按钮")
	state.uninstall_confirm_open = false
	state.app_installed = false
	state.selected_app_id = &""
	if state.shortcut_loc == SoftwareSimState.ShortcutLoc.IN_TRASH:
		state.shortcut_loc = SoftwareSimState.ShortcutLoc.INVALIDATED
	return ActionResult.success(
		"sw.msg.uninstalled_done",
		"模拟卸载成功！应用列表已移除，回收站中旧入口已标为「已失效的模拟入口」",
		true
	)

func _handle_case_a_quiz(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	state.case_a_quiz_answered = true
	var choice: String = str(payload.params.get("choice", ""))
	if choice == "still_installed":
		state.case_a_quiz_correct = true
		return ActionResult.success(
			"sw.msg.quiz_correct",
			"理解正确！桌面快捷方式和软件本体是两层（复核题不代替动手卸载通关）",
			true
		)
	state.case_a_quiz_correct = false
	return ActionResult.fail(
		&"QUIZ_WRONG_RETRY",
		"sw.err.quiz_wrong",
		"移除快捷方式只是拿走桌面入口，软件本体仍在应用列表里，请重试或观察右侧列表"
	)

func _handle_inspect_source(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if payload.target_id == &"":
		return ActionResult.fail(&"EMPTY_TARGET", "sw.err.empty_target", "请选择需要核验的搜索结果卡片")
	if not (payload.target_id in state.genuine_inspected_ids):
		state.genuine_inspected_ids.append(payload.target_id)
	return ActionResult.success("sw.msg.source_inspected", "已放大核验发布者、域名与下载按钮细节", true)

func _handle_classify_source(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if not (payload.target_id in state.genuine_inspected_ids):
		return ActionResult.fail(&"INSPECT_BEFORE_DECIDE", "sw.err.inspect_first", "请先点放大检查该卡片的域名和数字签名，再做判断")
	var decision: StringName = payload.slot_id
	var is_official: bool = bool(payload.params.get("is_official", false))
	if decision == &"install_queue":
		if not is_official:
			state.genuine_last_blocked_url = str(payload.params.get("url", "trap.example"))
			return ActionResult.fail(
				&"TRAP_IN_INSTALL_QUEUE",
				"sw.err.trap_install",
				"危险！这是带「高速下载器」和捆绑全家桶的钓鱼页，请把它放入「拦截警示箱」"
			)
		state.genuine_queued_official = true
		return ActionResult.success("sw.msg.official_queued", "正版官方来源识别正确，已加入模拟安装队列", true)
	elif decision == &"trap_quarantine":
		if is_official:
			return ActionResult.fail(
				&"OFFICIAL_WRONG_QUARANTINE",
				"sw.err.official_quarantined",
				"这是带官方数字签名的正版来源，不应被当成广告陷阱拦截"
			)
		state.genuine_blocked_trap = true
		return ActionResult.success("sw.msg.trap_blocked", "已成功拦截捆绑钓鱼页面！", true)
	return ActionResult.fail(&"INVALID_GENUINE_SLOT", "sw.err.invalid_slot", "请放入「模拟安装队列」或「拦截警示箱」")

func _handle_power_on(state: SoftwareSimState) -> ActionResult:
	if state.boot_phase != SoftwareSimState.BootPhase.POWER_OFF:
		return ActionResult.fail(&"ALREADY_POWERED_ON", "sw.err.already_on", "虚拟电脑已通电开机，请观察屏幕提示")
	state.boot_phase = SoftwareSimState.BootPhase.BOOT_ERROR
	return ActionResult.success("sw.msg.boot_error_shown", "虚拟电源灯亮起，屏幕显示「模拟启动异常」", true)

func _handle_view_error_tip(state: SoftwareSimState) -> ActionResult:
	if state.boot_phase == SoftwareSimState.BootPhase.POWER_OFF:
		return ActionResult.fail(&"PC_POWER_OFF", "sw.err.power_off_first", "虚拟电脑未开机，请先点击前面板电源键")
	state.error_tip_viewed = true
	return ActionResult.success("sw.msg.tip_viewed", "已展开错误说明卡（补充阅读，不跳过修复流程）", true)

func _handle_open_advanced_menu(state: SoftwareSimState) -> ActionResult:
	if state.boot_phase == SoftwareSimState.BootPhase.POWER_OFF:
		return ActionResult.fail(&"PC_POWER_OFF", "sw.err.power_off", "请先点前面板虚拟电源键开机")
	if state.boot_phase == SoftwareSimState.BootPhase.RECOVERED:
		return ActionResult.fail(&"ALREADY_RECOVERED", "sw.err.already_recovered", "系统已处于模拟恢复状态")
	state.boot_phase = SoftwareSimState.BootPhase.ADVANCED_MENU
	return ActionResult.success("sw.msg.advanced_menu", "已进入虚拟高级启动选项", true)

func _handle_run_startup_repair(state: SoftwareSimState) -> ActionResult:
	if state.boot_phase == SoftwareSimState.BootPhase.POWER_OFF:
		return ActionResult.fail(&"PC_POWER_OFF", "sw.err.power_off", "请先开机")
	if state.boot_phase == SoftwareSimState.BootPhase.BOOT_ERROR:
		return ActionResult.fail(&"NEED_ADVANCED_MENU", "sw.err.need_advanced", "请先点屏幕上的「高级选项」卡片，再运行启动修复")
	if state.boot_phase == SoftwareSimState.BootPhase.REPAIR_FAILED:
		return ActionResult.fail(&"REPAIR_ALREADY_TRIED", "sw.err.repair_tried", "预设启动修复已失败，请检查机箱外插着的虚拟 U 盘")
	state.boot_phase = SoftwareSimState.BootPhase.REPAIR_FAILED
	return ActionResult.success("sw.msg.repair_preset_failed", "启动修复尝试完成：显示「修复失败（预设）」，注意机箱外插着 U 盘", true)

func _handle_unplug_usb(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if payload.target_id != &"" and payload.target_id != &"virtual_usb":
		return ActionResult.fail(&"NOT_A_USB_DEVICE", "sw.err.no_usb_here", "这里没有可拔出的外设，请点击机箱接口上的虚拟 U 盘")
	if not state.usb_inserted:
		return ActionResult.fail(&"USB_ALREADY_REMOVED", "sw.err.usb_already_out", "虚拟 U 盘已经拔出，接口已空出")
	state.usb_inserted = false
	return ActionResult.success("sw.msg.usb_unplugged", "已拔出虚拟 U 盘，接口空出！请点击「重新启动」", true)

func _handle_reboot_pc(state: SoftwareSimState) -> ActionResult:
	if state.boot_phase == SoftwareSimState.BootPhase.POWER_OFF:
		return ActionResult.fail(&"PC_POWER_OFF", "sw.err.power_off", "电脑尚未开机")
	if state.boot_phase == SoftwareSimState.BootPhase.BOOT_ERROR or state.boot_phase == SoftwareSimState.BootPhase.ADVANCED_MENU:
		return ActionResult.fail(&"NEED_REPAIR_CHECK", "sw.err.need_repair_first", "请先在高级选项里尝试「启动修复」排查问题")
	if state.usb_inserted:
		return ActionResult.fail(
			&"USB_INTERFERING_BOOT",
			"sw.err.unplug_usb_first",
			"重启仍然失败！检测到机箱外插着的虚拟 U 盘干扰启动，请先移除干扰外设"
		)
	state.boot_phase = SoftwareSimState.BootPhase.REBOOT_READY
	return ActionResult.success("sw.msg.reboot_menu_ready", "重启后外设干扰已消除，请点击「正常启动」进入桌面", true)

func _handle_boot_normal(state: SoftwareSimState) -> ActionResult:
	if state.usb_inserted:
		return ActionResult.fail(&"USB_INTERFERING_BOOT", "sw.err.unplug_usb_first", "请先拔出虚拟 U 盘并重启")
	if state.boot_phase != SoftwareSimState.BootPhase.REBOOT_READY:
		return ActionResult.fail(&"NOT_READY_FOR_NORMAL_BOOT", "sw.err.not_ready_boot", "请先完成启动修复排查、拔出 U 盘并点击重新启动")
	state.boot_phase = SoftwareSimState.BootPhase.RECOVERED
	return ActionResult.success(
		"sw.msg.sim_recovered",
		"模拟恢复成功！「%s」重新亮起桌面（本案例为简化教学模型）" % state.custom_pc_name,
		true
	)

func _handle_edit_doc(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	var new_text: String = str(payload.params.get("text", ""))
	state.virtual_doc_text = new_text
	if state.virtual_doc_saved:
		state.virtual_doc_dirty = (new_text != state.virtual_doc_last_saved_text)
	else:
		state.virtual_doc_dirty = (new_text.strip_edges().length() > 0)
	return ActionResult.success("sw.msg.doc_edited", "已更新模拟文档内容", true)

func _handle_select_folder(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	var folder: String = str(payload.target_id)
	if folder != "example_folder":
		return ActionResult.fail(&"INVALID_FOLDER", "sw.err.invalid_folder", "请选择虚构的「示例文件夹」（不操作真实磁盘目录）")
	state.virtual_selected_folder = folder
	return ActionResult.success("sw.msg.folder_selected", "已选择虚构文件夹：示例文件夹", true)

func _handle_save_doc(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	var content: String = state.virtual_doc_text.strip_edges()
	var file_name: String = str(payload.params.get("file_name", "")).strip_edges()
	if content.is_empty():
		return ActionResult.fail(&"EMPTY_DOC_CONTENT", "sw.err.empty_doc", "文档内容为空，无法保存（保持未保存状态）")
	if state.virtual_selected_folder != "example_folder":
		return ActionResult.fail(&"FOLDER_NOT_SELECTED", "sw.err.select_folder", "请先点选虚构的「示例文件夹」")
	if file_name.is_empty():
		return ActionResult.fail(&"EMPTY_FILE_NAME", "sw.err.empty_filename", "文件名不能为空（保持未保存状态）")
	if "/" in file_name or "\\" in file_name or ".." in file_name or ":" in file_name:
		return ActionResult.fail(&"UNSAFE_FILE_NAME", "sw.err.unsafe_filename", "仅允许输入纯文件名称，禁止输入路径分隔符")
	var virtual_path: String = "示例文件夹/%s" % file_name
	if state.virtual_doc_saved and not state.virtual_doc_dirty and state.virtual_files.has(virtual_path):
		return ActionResult.fail(&"NO_DOC_CHANGES", "sw.err.no_changes", "文档自上次保存后没有变化")

	state.virtual_files[virtual_path] = state.virtual_doc_text
	state.virtual_doc_saved = true
	state.virtual_doc_dirty = false
	state.virtual_doc_last_saved_text = state.virtual_doc_text
	return ActionResult.success("sw.msg.doc_saved", "已模拟保存到「%s」（纯内存，未写入真实磁盘）" % virtual_path, true)

func _handle_c1_symptom(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if payload.target_id == &"":
		return ActionResult.fail(&"EMPTY_SYMPTOM", "sw.err.empty_symptom", "请勾选一条问诊症状")
	if not (payload.target_id in state.c1_checked_symptoms):
		state.c1_checked_symptoms.append(payload.target_id)
	return ActionResult.success("sw.msg.c1_symptom_checked", "已记录虚拟电脑问诊症状线索", true)

func _handle_c1_inspect_registry(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	if not str(payload.target_id).begins_with("SimKey/"):
		return ActionResult.fail(&"FORBIDDEN_REAL_REG_PATH", "sw.err.real_reg_forbidden", "只读视图仅限 SimKey/ 虚构教学键名")
	if not (payload.target_id in state.c1_inspected_reg_keys):
		state.c1_inspected_reg_keys.append(payload.target_id)
	return ActionResult.success("sw.msg.c1_reg_inspected", "已只读查看假注册表诊断线索（不会修改真实系统）", true)

func _handle_c2_select_process(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	for proc: Dictionary in state.c2_processes:
		if StringName(str(proc.get("pid", ""))) == payload.target_id and bool(proc.get("alive", true)):
			state.c2_selected_pid = payload.target_id
			return ActionResult.success("sw.msg.c2_proc_selected", "已选中虚拟进程：%s" % str(proc.get("name", "")), true)
	return ActionResult.fail(&"PROCESS_NOT_FOUND", "sw.err.proc_not_found", "未找到该活动虚拟进程")

func _handle_c2_kill_process(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	var pid: StringName = payload.target_id if payload.target_id != &"" else state.c2_selected_pid
	if pid == &"":
		return ActionResult.fail(&"NO_PROC_SELECTED", "sw.err.select_proc_first", "请先在虚拟任务管理器中点选一个进程")
	for i: int in range(state.c2_processes.size()):
		var proc: Dictionary = state.c2_processes[i]
		if StringName(str(proc.get("pid", ""))) == pid:
			if not bool(proc.get("alive", true)):
				return ActionResult.fail(&"PROC_ALREADY_STOPPED", "sw.err.proc_stopped", "该模拟进程已经结束")
			if bool(proc.get("protected", false)):
				return ActionResult.fail(
					&"PROTECTED_SIM_PROCESS",
					"sw.err.protected_proc",
					"这是维持虚拟桌面正常工作的核心模拟进程，不可结束！"
				)
			proc["alive"] = false
			state.c2_processes[i] = proc
			state.c2_killed_suspicious_count += 1
			state.c2_selected_pid = &""
			return ActionResult.success("sw.msg.c2_proc_killed", "已模拟结束异常进程，资源占用条明显下降！", true)
	return ActionResult.fail(&"PROCESS_NOT_FOUND", "sw.err.proc_not_found", "进程不存在")

func _handle_reset_stage(state: SoftwareSimState, payload: ActionPayload) -> ActionResult:
	match payload.target_id:
		&"case_a":
			state.reset_case_a()
		&"genuine":
			state.reset_genuine()
		&"case_b":
			state.reset_case_b()
		&"case_c":
			state.reset_case_c()
		&"c1_doctor":
			state.reset_c1()
		&"c2_virus":
			state.reset_c2()
		_:
			state.reset_all()
	return ActionResult.success("sw.msg.stage_reset", "已重建纯内存模拟状态，未影响任何真实设备", true)
```

### 3.3 `res://plugins/courses/software_sim/software_course_root.gd`（完整契约桥接）

```gdscript
# res://plugins/courses/software_sim/software_course_root.gd
class_name SoftwareCourseRoot
extends CourseModuleBase

const DATA_SIM_APPS: String = "res://plugins/courses/software_sim/data/sim_apps.json"
const DATA_GENUINE: String = "res://plugins/courses/software_sim/data/genuine_cases.json"
const DATA_BOOT: String = "res://plugins/courses/software_sim/data/boot_diag_cases.json"
const DATA_PROCS: String = "res://plugins/courses/software_sim/data/fake_processes.json"

var _state: SoftwareSimState = SoftwareSimState.new()
var _dispatcher: SoftwareActionDispatcher = SoftwareActionDispatcher.new()
var _sim_apps_data: Dictionary = {}
var _genuine_data: Dictionary = {}
var _boot_data: Dictionary = {}
var _procs_data: Dictionary = {}
var _mounted: bool = false

func _ready() -> void:
	_load_readonly_data()
	_apply_layout_for_size()

func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED:
		_apply_layout_for_size()

func get_interaction_steps() -> Array[Dictionary]:
	return [
		{ "step_id": &"sw_select_os_and_theme", "stage": "theme_os", "title_key": "sw.step.os_theme", "action_type": "toggle_sim_color_mode", "mutates_state": true },
		{ "step_id": &"sw_case_a_remove_shortcut", "stage": "case_a", "title_key": "sw.step.remove_shortcut", "action_type": "move_shortcut_to_trash", "mutates_state": true },
		{ "step_id": &"sw_case_a_uninstall_app", "stage": "case_a", "title_key": "sw.step.uninstall_app", "action_type": "uninstall_virtual_app", "mutates_state": true },
		{ "step_id": &"sw_genuine_verify_source", "stage": "genuine", "title_key": "sw.step.genuine_check", "action_type": "classify_download_source", "mutates_state": true },
		{ "step_id": &"sw_case_b_power_on", "stage": "case_b", "title_key": "sw.step.power_on", "action_type": "power_on_virtual_pc", "mutates_state": true },
		{ "step_id": &"sw_case_b_boot_repair", "stage": "case_b", "title_key": "sw.step.boot_repair", "action_type": "run_startup_repair", "mutates_state": true },
		{ "step_id": &"sw_case_b_unplug_usb", "stage": "case_b", "title_key": "sw.step.unplug_usb", "action_type": "unplug_virtual_usb", "mutates_state": true },
		{ "step_id": &"sw_case_b_reboot_recover", "stage": "case_b", "title_key": "sw.step.reboot_recover", "action_type": "reboot_virtual_pc", "mutates_state": true }
	]

func mount_module(context: Dictionary) -> void:
	super.mount_module(context)
	_mounted = true
	_load_readonly_data()
	if context.has("custom_pc_name"):
		_state.custom_pc_name = str(context.get("custom_pc_name", "小箱一号"))
	elif has_node("/root/LearningStore"):
		var store: Node = get_node("/root/LearningStore")
		if store.has_method("get_shared_pc_name"):
			_state.custom_pc_name = str(store.call("get_shared_pc_name"))
	if context.has("initial_os"):
		var os_id: StringName = StringName(str(context.get("initial_os", "")).to_lower())
		if os_id in [&"windows", &"ios", &"android"]:
			_dispatcher.apply(_state, ActionPayload.new(&"select_target_os", os_id, &"", {}, &"touch"))
	_sync_processes_from_json()
	_emit_all_snapshots()

func dispatch_action(payload: ActionPayload) -> ActionResult:
	var result: ActionResult = _dispatcher.apply(_state, payload)
	bypass_blocked_count = _state.bypass_blocked_count

	var ev := FeedbackEvent.new()
	if result.ok:
		ev.severity = FeedbackEvent.Severity.SUCCESS if result.state_mutated else FeedbackEvent.Severity.INFO
		ev.icon_id = &"check_circle" if result.state_mutated else &"info"
		ev.mascot_expression = &"happy" if result.state_mutated else &"neutral"
		ev.sfx_id = &"sfx_sw_ok" if result.state_mutated else &""
	else:
		ev.severity = FeedbackEvent.Severity.ERROR
		ev.icon_id = &"alert_triangle"
		ev.mascot_expression = &"alarm" if result.error_code == &"BYPASS_FORBIDDEN" else &"confused"
		ev.sfx_id = &"sfx_sw_warn"
	ev.message_key = result.message_key
	ev.message_fallback = _tr_fallback(result.message_key, result.message_fallback)

	feedback_emitted.emit(ev)
	_play_sfx_safe(ev.sfx_id)

	if result.state_mutated:
		_emit_all_snapshots()
	return result

func reset_module() -> void:
	_state.reset_all()
	_sync_processes_from_json()
	bypass_blocked_count = 0
	_emit_all_snapshots()
	var ev := FeedbackEvent.new()
	ev.severity = FeedbackEvent.Severity.INFO
	ev.icon_id = &"refresh"
	ev.message_key = "sw.msg.module_reset"
	ev.message_fallback = "已重置全部软件模拟状态（纯内存操作）"
	ev.mascot_expression = &"neutral"
	feedback_emitted.emit(ev)

func unmount_module() -> void:
	_mounted = false

func get_completion_snapshot() -> CompletionSnapshot:
	var snap := CompletionSnapshot.new()
	snap.completed_steps = _state.get_completed_step_ids()
	snap.total_required_steps = SoftwareSimState.REQUIRED_STEP_IDS.size()
	snap.is_completed = _state.is_module_completed()
	snap.verified_by_sim_state = true
	snap.bypass_blocked_count = _state.bypass_blocked_count
	return snap

func get_state_snapshot() -> Dictionary:
	return _state.to_snapshot_dict()

func restore_state_snapshot(snapshot: Dictionary) -> void:
	_state.from_snapshot_dict(snapshot)
	bypass_blocked_count = _state.bypass_blocked_count
	_emit_all_snapshots()

func request_jump_to_s2_hardware_course() -> void:
	navigation_requested.emit("course://hardware_sim")

func _emit_all_snapshots() -> void:
	state_changed.emit(_state.to_snapshot_dict())
	completion_updated.emit(get_completion_snapshot())

func _apply_layout_for_size() -> void:
	var main_split: BoxContainer = get_node_or_null("SafeAreaMargin/RootVBox/MainSplit") as BoxContainer
	if main_split == null:
		return
	main_split.vertical = size.x < size.y

func _load_readonly_data() -> void:
	_sim_apps_data = _read_json_dict(DATA_SIM_APPS)
	_genuine_data = _read_json_dict(DATA_GENUINE)
	_boot_data = _read_json_dict(DATA_BOOT)
	_procs_data = _read_json_dict(DATA_PROCS)

func _read_json_dict(res_path: String) -> Dictionary:
	if not FileAccess.file_exists(res_path):
		return {}
	var f: FileAccess = FileAccess.open(res_path, FileAccess.READ)
	if f == null:
		return {}
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	f.close()
	return parsed as Dictionary if parsed is Dictionary else {}

func _sync_processes_from_json() -> void:
	var items: Variant = _procs_data.get("processes", [])
	if items is Array and (items as Array).size() > 0:
		_state.load_fake_processes_from_array(items as Array)

func _tr_fallback(key: String, fallback: String) -> String:
	if has_node("/root/I18nManager"):
		var mgr: Node = get_node("/root/I18nManager")
		if mgr.has_method("tr_key"):
			return str(mgr.call("tr_key", key, fallback))
	return fallback

func _play_sfx_safe(sfx_id: StringName) -> void:
	if sfx_id == &"":
		return
	if has_node("/root/AudioService"):
		var audio: Node = get_node("/root/AudioService")
		if audio.has_method("play_sfx"):
			audio.call("play_sfx", sfx_id)
```

### 3.4 全量状态转移表（含错误拦截与引用接口）

| 模块/场景 | `action_id` | 前置条件与 `target_id`/`slot_id`/`params` | 成功状态变更（`state_mutated=true`） | 失败拦截与错误码（`state_mutated=false`） | 关联通关步骤 |
| --- | --- | --- | --- | --- | --- |
| **入课选择** | `select_target_os` | `target_id` ∈ `{&"windows", &"ios", &"android"}` | `selected_os` 更新，`os_selected_on_entry=true` | 非法 OS → `INVALID_OS` | `sw_select_os_and_theme` 前置 |
| **1. 黑白模式** | `toggle_sim_color_mode` | `os_selected_on_entry==true`，`target_id` ∈ `{&"light", &"dark", &"system"}` | `sim_color_mode` 更新，`color_toggled_once=true` | 未选 OS → `OS_NOT_SELECTED` | `sw_select_os_and_theme` |
| **2. Case A** | `select_desktop_shortcut` | `shortcut_loc == ON_DESKTOP` | `shortcut_selected=true`（浮起+操作条） | 不在桌面 → `SHORTCUT_NOT_ON_DESKTOP` | `sw_case_a_remove_shortcut` 准备 |
| **2. Case A** | `move_shortcut_to_trash` | `shortcut_selected==true` 且 `slot_id==&"trash_bin"` | `shortcut_loc=IN_TRASH`，`app_installed` 仍为 `true` | 未先选图标 → `SHORTCUT_NOT_PICKED`；已在回收站 → `ALREADY_IN_TRASH` | `sw_case_a_remove_shortcut` |
| **2. Case A** | `restore_shortcut_from_trash` | `shortcut_loc == IN_TRASH`（纠错演示，不计通关） | `shortcut_loc=ON_DESKTOP`，`case_a_restored_once=true` | 已在桌面 → `ALREADY_ON_DESKTOP`；已卸载失效 → `RESTORE_INVALIDATED` | *纠错练习（非必做）* |
| **2. Case A** | `open_app_list` / `select_app_entry` | `app_installed==true` | `app_list_open=true`，选中 `sim_doc_app` | 已卸载 → `APP_ALREADY_UNINSTALLED` | `sw_case_a_uninstall_app` 准备 |
| **2. Case A** | `remove_icon_from_app_list` | 任意 | **恒拒绝** | `WRONG_OBJECT_APP_LIST`（应用本体≠桌面快捷方式） | 防误区拦截 |
| **2. Case A** | `request_uninstall_app` → `confirm_uninstall_app` | 已打开列表并选中条目 → 确认 | `app_installed=false`；回收站入口标为 `INVALIDATED` | 未先选条目 → `NO_APP_SELECTED` | `sw_case_a_uninstall_app` |
| **2. Case A** | `purge_invalidated_shortcut` | `shortcut_loc == INVALIDATED` | `shortcut_loc=PURGED`（可选清理） | 非失效状态 → `NOT_INVALIDATED` | *可选清理（非必做）* |
| **2. 复核题** | `answer_case_a_quiz` | `params.choice == "still_installed"` | `case_a_quiz_answered=true`（不改完成标记） | 选错 → `QUIZ_WRONG_RETRY`（可无限重试） | *仅复核（非通关条件）* |
| **3. 正版查找** | `inspect_download_source` | 卡片 ID 非空 | 加入 `genuine_inspected_ids` | 空目标 → `EMPTY_TARGET` | `sw_genuine_verify_source` 前置 |
| **3. 正版查找** | `classify_download_source` | 已先放大检视；正版→`install_queue`，钓鱼→`trap_quarantine` | 置位 `genuine_queued_official` 或 `genuine_blocked_trap` | 未检视先分类 → `INSPECT_BEFORE_DECIDE`；正版钓鱼放反 → `TRAP_IN_INSTALL_QUEUE` / `OFFICIAL_WRONG_QUARANTINE` | `sw_genuine_verify_source` |
| **3. 浏览器** | `open_external_url` | 任意 | **恒拒绝** | `NETWORK_BLOCKED_SIM`（零外链） | 安全红线 |
| **4. Case B** | `power_on_virtual_pc` | `boot_phase == POWER_OFF` | `boot_phase=BOOT_ERROR` | 已开机 → `ALREADY_POWERED_ON` | `sw_case_b_power_on` |
| **4. Case B** | `view_boot_error_tip` | `boot_phase != POWER_OFF` | `error_tip_viewed=true` | 未开机 → `PC_POWER_OFF` | *可选说明（非必做）* |
| **4. Case B** | `open_advanced_boot_menu` → `run_startup_repair` | 已开机 → 已进高级选项 | `boot_phase=REPAIR_FAILED`（预设失败） | 未进高级菜单 → `NEED_ADVANCED_MENU` | `sw_case_b_boot_repair` |
| **4. Case B** | `unplug_virtual_usb` | `usb_inserted==true` 且 `target_id==&"virtual_usb"` | `usb_inserted=false`（接口空出） | 错点非 U 盘 → `NOT_A_USB_DEVICE`；重复拔 → `USB_ALREADY_REMOVED` | `sw_case_b_unplug_usb` |
| **4. Case B** | `reboot_virtual_pc` → `boot_normal_os` | 已尝试启动修复且 `usb_inserted==false` | `REBOOT_READY` → `RECOVERED`（带 E1 电脑名台词） | **未拔 U 盘就重启** → `USB_INTERFERING_BOOT` | `sw_case_b_reboot_recover` |
| **安全出口** | `open_help_safety_exit` / `close_help_safety_exit` | 任意阶段随时可用 | 打开/关闭求助弹窗，**`state_mutated=false`** | 永不报错、永不锁死 | *安全出口（随时可用）* |
| **5. Case C** | `edit_virtual_doc` → `select_virtual_folder` → `save_virtual_doc` | 非空文本 + 选 `example_folder` + 纯文件名 | 写入内存字典 `virtual_files`；再编辑重新置 `virtual_doc_dirty=true` | 空内容 → `EMPTY_DOC_CONTENT`；空文件名 → `EMPTY_FILE_NAME`；含 `/` `\` `..` → `UNSAFE_FILE_NAME`；无改动 → `NO_DOC_CHANGES` | *可选扩展 `sw_case_c_doc_save_dirty`* |
| **6. C1 医生** | `c1_toggle_symptom` / `c1_inspect_sim_registry` / `c1_edit_sim_registry` | 键名以 `"SimKey/"` 开头 | 仅记录只读查看线索 | 非虚构键 → `FORBIDDEN_REAL_REG_PATH`；尝试修改 → `SIM_REGISTRY_READ_ONLY` | *进阶扩展（只读边界）* |
| **7. C2 病毒屋** | `c2_select_process` / `c2_kill_process` | `alive==true` 且 `protected==false` | 置 `alive=false`，CPU/内存总条下降 | 结束受保护系统进程 → `PROTECTED_SIM_PROCESS` | *进阶扩展* |
| **防旁路** | `skip` / `force_complete` / `auto_solve` / `finish_by_quiz` | 任意 | **恒拒绝** | `BYPASS_FORBIDDEN`，`bypass_blocked_count += 1` | 强制守门 |

### 3.5 C1 冲突裁决与 S2 / J1 / E1 引用接口约定

1. **C1「电脑医生剧本」原口径冲突正式裁决**：
   - 旧版正文曾写「不模拟注册表」，而创意点子 `C1` 原文写「模拟修注册表」。本方案正式裁决为：**只提供「问诊清单 + 只读可视化假注册表/假启动项排查视图」**，全部键名为虚构教学键名（如 `SimKey/BootOrder`），**允许用户点击查看故障线索，严禁在视图内提供修改/删除操作，也不输出真实系统注册表路径（如 `HKEY_*`）或引导用户在真机修改注册表**；同时完全保留 Case B 的既有 4 项必做通关条件不变。
2. **S2（课程内容路线图·软件课表）**：在 `Stage_Roadmap_AI` 展示从基础（黑白模式、多系统装卸、正版查找、启动修复）到进阶（文档保存、C1 电脑医生、C2 病毒卡通屋）的课表卡片，点任意节直接派发 `switch_chapter` 跳转；另提供 `request_jump_to_s2_hardware_course()` 发射 `navigation_requested("course://hardware_sim")` 跳回 `01` 硬件课表。
3. **J1（AI 电脑课·系统软件视角）**：与 `01` 的 GPU 算力硬件视角呼应，在 `Stage_Roadmap_AI` 提供「系统与日常软件里的 AI 工具」交互对比卡（本地离线规则对比：系统级语音/搜索助理 vs 文档摘要/排版辅助 vs AI 工具不能代替人点确认的安全边界），纯本地静态渲染；若用户配置了 `03` `AIService`，可附加追问但断网零依赖。
4. **E1（救活电脑·修系统场景）**：`mount_module(context)` 优先读取 `context["custom_pc_name"]` 或 `LearningStore.get_shared_pc_name()`（默认 `"小箱一号"`）。当 Case B 进入 `BootPhase.RECOVERED` 时，界面展示拟人恢复台词（「`小箱一号` 伸了个懒腰：谢谢你拔掉捣乱的 U 盘，我已经顺利醒来啦！」），纯展示不改变任何通关条件。

---

## 4. 完整 JSON 数据样例（`res://plugins/courses/software_sim/data/`）

> **零侵权与零外链声明**：以下 JSON 不含任何真实下载网址、真实可疑程序样本或未授权商标图片；域名全部使用 RFC 2606 保留测试域 `.example`。

### 4.1 `sim_apps.json`（多系统装卸载对比 + Case A 初始场景）

```json
{
  "schema_version": "1.0.0",
  "os_comparisons": {
    "windows": {
      "display_name": "Windows 电脑",
      "shortcut_concept": "桌面图标常为「快捷方式（箭头小角标）」，删掉它只移除桌面入口，应用本体仍在「已安装的应用」里。",
      "uninstall_path": "系统设置 → 应用 → 已安装的应用 → 找到对应软件 → 卸载",
      "undo_tip": "在桌面或文件资源管理器误移入回收站，可按 Ctrl + Z 或进回收站点「还原」。",
      "touch_hint": "触屏/平板模式下点击图标浮起后，使用操作条移入回收站。"
    },
    "ios": {
      "display_name": "iOS / iPadOS",
      "shortcut_concept": "主屏幕图标可通过「从主屏幕移除」藏进 App 资源库，并不等于彻底卸载。",
      "uninstall_path": "长按 App 图标（或触屏选择操作）→ 移除 App → 删除 App（才算卸载）",
      "undo_tip": "若只是从主屏幕移除，可滑到最右侧「App 资源库」拖回或重新添加到主屏幕。",
      "touch_hint": "iPad 上避免误删数据时，看清「从主屏幕移除」与「删除 App」两个按钮文字。"
    },
    "android": {
      "display_name": "Android 手机/平板",
      "shortcut_concept": "桌面或抽屉里的快捷入口「移除」只清理桌面排布，应用安装包依然占着存储空间。",
      "uninstall_path": "系统设置 → 应用管理 / 应用信息 → 点选目标应用 → 卸载",
      "undo_tip": "仅从桌面移除时，上滑打开「全部应用抽屉」即可重新放回桌面。",
      "touch_hint": "注意区分顶部的「移除（仅桌面）」与「卸载（彻底清除）」。"
    }
  },
  "case_a_initial": {
    "desktop_shortcut": {
      "id": "sim_doc_shortcut",
      "title": "示例文档 (快捷方式)",
      "badge": "模拟入口",
      "icon_id": "doc_shortcut"
    },
    "installed_apps": [
      {
        "id": "sim_doc_app",
        "name": "示例文档编辑器 (模拟版)",
        "publisher": "装机学堂教学工坊",
        "size_label": "约 120 MB (模拟)",
        "version": "1.0.0-sim"
      }
    ],
    "invalidated_label": "已失效的模拟入口",
    "quiz": {
      "question": "把桌面上的「示例文档」图标放进回收站后，软件本体是否还在？",
      "options": [
        { "id": "still_installed", "label": "仍在，还需要去应用列表里模拟卸载" },
        { "id": "already_uninstalled", "label": "已经彻底卸载了，电脑再也打不开" }
      ],
      "correct_id": "still_installed",
      "explanation": "移除快捷方式只是把门牌拿走，软件本体还住在系统应用列表里；只有执行卸载才会把应用移除。"
    }
  }
}
```

### 4.2 `genuine_cases.json`（离线模拟浏览器与捆绑钓鱼对比）

```json
{
  "schema_version": "1.0.0",
  "search_keyword": "文档办公软件 模拟下载",
  "safety_notice": "离线模拟浏览器：所有页面与地址均为虚构教学样例，严禁访问真实网络或下载真实软件。",
  "candidates": [
    {
      "id": "src_official_office",
      "is_official": true,
      "card_title": "青松文档官方站 — 免费基础版下载",
      "sim_url": "https://official-docs.example/download",
      "domain_badge": "官方认证域 · HTTPS 安全锁",
      "publisher": "青松软件教学实验室 (数字签名有效)",
      "package_name": "QingSongDocs_Setup_Sim.exe (纯单包)",
      "bundle_warnings": [],
      "primary_button_text": "下载官方纯净安装包 (模拟)",
      "inspect_clues": [
        "网址清晰标明 official-docs.example，无「ad」「vip-fast」等广告字样。",
        "发布者显示有效数字签名，下载包为单一独立安装文件。",
        "页面没有默认勾选任何推广插件或壁纸助手。"
      ]
    },
    {
      "id": "src_trap_fastdl",
      "is_official": false,
      "card_title": "【高速下载】文档软件大全 最新绿色版",
      "sim_url": "https://fast-dl-trap.example/soft/downloader_889",
      "domain_badge": "未知广告跳转页 · 无官方签名",
      "publisher": "未知第三方打包站 (未验证签名)",
      "package_name": "FastDownloader_Helper_x64.exe (2 MB 引导器)",
      "bundle_warnings": [
        "用醒目大按钮诱导点击「极速高速下载器」，真正安装包被藏在灰色小字里。",
        "底部暗藏 3 个默认勾选框：自动安装「游戏盒子」「弹窗壁纸」「清理大师」。",
        "域名与软件名称毫无关系，属于典型的捆绑广告陷阱页。"
      ],
      "primary_button_text": "立即极速高速下载 (推荐!)",
      "inspect_clues": [
        "安装包体积异常小（仅 2 MB 引导器），下载后会静默拉取一堆不需要的程序。",
        "页面充斥「高速」「绿色」「独家」夸张广告字眼与虚假倒计时。"
      ]
    }
  ]
}
```

### 4.3 `boot_diag_cases.json`（Case B 启动修复 + C1 只读假注册表 + E1 台词）

```json
{
  "schema_version": "1.0.0",
  "case_b_scenario": {
    "preset_title": "开机显示「模拟启动异常」排查演练",
    "error_tip_card": {
      "title": "为什么会出现模拟启动异常？",
      "summary": "机箱外插着一个未配置系统的模拟 U 盘，导致电脑开机时被错误引导到了外设，而不是机箱内部已装好的系统盘。"
    },
    "repair_preset_result": "启动修复无法自动移除外部物理 U 盘（预设失败）：请观察机箱接口上的外设并动手拔除。",
    "help_safety_exit": {
      "title": "停止与安全求助建议",
      "steps": [
        "1. 若真实电脑里存有重要作业、照片或文档，不要盲目重复强制断电或网上乱找脚本。",
        "2. 记住屏幕上的错误文字或拍照记录，方便向可信的老师、家长或专业维修人员说明。",
        "3. 本教学模拟绝不覆盖 PE 制作、磁盘分区或重装系统。"
      ]
    },
    "e1_recovery_lines": [
      "{pc_name} 欢呼一声：多亏你先看了错误原因并拔掉捣乱的 U 盘，我的桌面又亮起来啦！",
      "{pc_name} 提醒你：真机遇到反复蓝屏或黑屏时，记得先求助和保护数据哦。"
    ]
  },
  "c1_doctor_script": {
    "symptoms": [
      { "id": "sym_boot_loop", "label": "症状 1：通电后反复弹出模拟启动错误提示" },
      { "id": "sym_usb_blink", "label": "症状 2：机箱外插着的 U 盘指示灯在启动时狂闪" }
    ],
    "readonly_sim_registry": [
      {
        "key": "SimKey/BootOrder",
        "value": "1st: External_USB_Mock -> 2nd: Internal_Disk_Mock",
        "clue": "线索：模拟启动顺序把外部 U 盘排在了内部系统盘前面！",
        "readonly_note": "只读排查：真实修复只需拔掉干扰 U 盘，无需去真机改注册表。"
      },
      {
        "key": "SimKey/LastRepairStatus",
        "value": "PRESET_FAILED_EXTERNAL_MEDIA_LOCKED",
        "clue": "线索：启动修复提示外接介质占用启动通道。",
        "readonly_note": "只读排查：本视图仅供理解排障逻辑，不提供修改操作。"
      },
      {
        "key": "SimKey/AutoRun_Banner",
        "value": "SAFE_SIMULATION_MODE=TRUE",
        "clue": "线索：确认当前为纯内存教学模拟环境。",
        "readonly_note": "只读排查：绝不读取或写入真实系统注册表。"
      }
    ]
  }
}
```

### 4.4 `fake_processes.json`（C2 病毒卡通屋纯内存虚拟任务管理器）

```json
{
  "schema_version": "1.0.0",
  "safety_banner": "模拟杀毒，不代表真实查杀能力；如真实电脑疑似中毒，请立即断网并联系专业人员。",
  "processes": [
    {
      "pid": "sim_kernel_ui",
      "name": "系统桌面管家 (模拟核心)",
      "cpu": 4,
      "mem": 12,
      "is_suspicious": false,
      "protected": true,
      "mood": "calm",
      "desc": "负责把桌面和按钮正常画出来，必须保留运行。"
    },
    {
      "pid": "sim_audio_srv",
      "name": "模拟音频服务",
      "cpu": 2,
      "mem": 8,
      "is_suspicious": false,
      "protected": true,
      "mood": "calm",
      "desc": "负责播放可静音的提示音效，受保护不可误删。"
    },
    {
      "pid": "sim_popup_ad",
      "name": "疯狂弹窗小怪 (模拟异常)",
      "cpu": 48,
      "mem": 34,
      "is_suspicious": true,
      "protected": false,
      "mood": "greedy",
      "desc": "假装成壁纸插件，不断在内存里偷吃处理器资源并制造假广告弹窗。"
    },
    {
      "pid": "sim_coin_goblin",
      "name": "偷吃算力幽灵 (模拟异常)",
      "cpu": 39,
      "mem": 28,
      "is_suspicious": true,
      "protected": false,
      "mood": "sneaky",
      "desc": "躲在后台偷偷占满风扇，点选它然后点击「模拟结束进程」即可清理。"
    }
  ]
}
```

---

## 5. Phase 2 施工里程碑、Docker 测试脚本与原生 iPadOS 验收

### 5.1 Phase 2 施工里程碑（M1–M4｜2026-12-11 — 2026-12-20，不抢占 12-10 前 Demo 冲刺）

> **Phase 1 占位确认（2026-12-05 — 2026-12-09）**：在 12 月 10 日前 Demo 冲刺期内，本模块**仅在 `03` 首页「软」入口保留 `status = "phase2_planned"` 非伪造说明页**，不占研发与真机调试工时；Demo 封版后次日（12-11）按以下排期直接开工：

| 里程碑 | 排期窗口（Sprint 2） | 交付内容 | Docker / 实机验证标准 |
| --- | --- | --- | --- |
| **M1（状态内核与 JSON 数据）** | **2026-12-11 — 2026-12-12** | `software_sim_state.gd`、`software_action_dispatcher.gd`、4 份 `data/*.json` | 运行 `godot --headless --path . --script res://tests/test_runner.gd -- --suite=software` 全绿 |
| **M2（白板 01-02 UI 与 Case A / 正版）** | **2026-12-13 — 2026-12-15** | `software_course_root.tscn/.gd`、`dev_standalone.tscn/.gd`、入课 OS 选择、黑白模式、Case A、正版查找 | 触屏点选与键盘 `Tab+Enter` 均可在 `dev_standalone` 完成且零写盘 |
| **M3（Case B/C 与 C1/C2 进阶）** | **2026-12-16 — 2026-12-18** | Case B 电源/U 盘/求助、Case C `VirtualKeyboardAvoidance`、C1 只读假注册表、C2 虚拟任务管理器 | `scripts/security_scan.ps1` 零违规；软键盘弹出不遮挡「保存」 |
| **M4（Phase 2 激活联调与 iPad 实机）** | **2026-12-19 — 2026-12-20** | 将 `plugin_manifest.json` 的 `status` 改为 `"active"`，联调 `03` `ModuleContainer` 并走通 iPad 实机 V1–V9 / S1–S14 | 留存实机录屏、横竖屏截图与双输入路径逐项记录，合入 Sprint 3 比赛打磨 |

### 5.2 Docker 自动化单元测试脚本（`res://tests/unit/software/`）

> 以下 3 个脚本均严格遵循 `05` `tests/test_runner.gd` 约定（继承 `RefCounted`，每个 `func test_*() -> bool:` 返回 `true/false`），在 Windows 宿主机运行 `powershell -ExecutionPolicy Bypass -File scripts\docker_test.ps1 -Suite software` 即可断网无头执行。

#### 5.2.1 `res://tests/unit/software/test_software_case_a.gd`

```gdscript
# res://tests/unit/software/test_software_case_a.gd
extends RefCounted

func _assert(cond: bool, msg: String) -> bool:
	if not cond:
		push_error("ASSERT FAILED: " + msg)
		return false
	return true

func test_os_entry_and_theme_toggle() -> bool:
	var state := SoftwareSimState.new()
	var disp := SoftwareActionDispatcher.new()

	# 未选系统前切换黑白模式必须被拦截
	var blocked: ActionResult = disp.apply(state, ActionPayload.new(&"toggle_sim_color_mode", &"dark"))
	if not _assert(not blocked.ok and blocked.error_code == &"OS_NOT_SELECTED", "theme before OS selection must fail"):
		return false
	if not _assert(not state.is_theme_step_done(), "theme step must remain incomplete"):
		return false

	# 选 Windows -> 切暗色 -> 完成
	var r_os: ActionResult = disp.apply(state, ActionPayload.new(&"select_target_os", &"windows"))
	var r_dark: ActionResult = disp.apply(state, ActionPayload.new(&"toggle_sim_color_mode", &"dark"))
	return _assert(r_os.ok and r_dark.ok and state.is_theme_step_done(), "OS + color mode should complete step")

func test_case_a_shortcut_restore_uninstall_and_purge() -> bool:
	var state := SoftwareSimState.new()
	var disp := SoftwareActionDispatcher.new()

	# 1. 未选图标直接移入回收站应拦截
	var r_early: ActionResult = disp.apply(state, ActionPayload.new(&"move_shortcut_to_trash", &"sim_doc_shortcut", &"trash_bin"))
	if not _assert(not r_early.ok and r_early.error_code == &"SHORTCUT_NOT_PICKED", "must pick icon before trashing"):
		return false

	# 2. 选中图标并移入回收站 -> 应用本体仍在
	disp.apply(state, ActionPayload.new(&"select_desktop_shortcut", &"sim_doc_shortcut"))
	var r_trash: ActionResult = disp.apply(state, ActionPayload.new(&"move_shortcut_to_trash", &"sim_doc_shortcut", &"trash_bin"))
	if not _assert(r_trash.ok and state.shortcut_loc == SoftwareSimState.ShortcutLoc.IN_TRASH, "shortcut should be in trash"):
		return false
	if not _assert(state.app_installed and not state.is_case_a_done(), "removing shortcut alone must NOT finish Case A"):
		return false

	# 3. 纠错练习：从回收站还原
	var r_restore: ActionResult = disp.apply(state, ActionPayload.new(&"restore_shortcut_from_trash"))
	if not _assert(r_restore.ok and state.shortcut_loc == SoftwareSimState.ShortcutLoc.ON_DESKTOP and state.case_a_restored_once, "restore should return icon to desktop"):
		return false

	# 4. 再次移入回收站，并在应用列表误点「移除桌面图标」应被拒绝
	disp.apply(state, ActionPayload.new(&"select_desktop_shortcut", &"sim_doc_shortcut"))
	disp.apply(state, ActionPayload.new(&"move_shortcut_to_trash", &"sim_doc_shortcut", &"trash_bin"))
	var r_wrong_obj: ActionResult = disp.apply(state, ActionPayload.new(&"remove_icon_from_app_list", &"sim_doc_app"))
	if not _assert(not r_wrong_obj.ok and r_wrong_obj.error_code == &"WRONG_OBJECT_APP_LIST", "app list must reject remove icon"):
		return false

	# 5. 模拟卸载 -> 确认 -> 回收站标为已失效的模拟入口 -> 清理
	disp.apply(state, ActionPayload.new(&"open_app_list"))
	disp.apply(state, ActionPayload.new(&"select_app_entry", &"sim_doc_app"))
	disp.apply(state, ActionPayload.new(&"request_uninstall_app"))
	var r_uninst: ActionResult = disp.apply(state, ActionPayload.new(&"confirm_uninstall_app"))
	if not _assert(r_uninst.ok and state.is_case_a_done(), "uninstall after trash should finish Case A"):
		return false
	if not _assert(state.shortcut_loc == SoftwareSimState.ShortcutLoc.INVALIDATED, "trash entry must become invalidated"):
		return false

	var r_purge: ActionResult = disp.apply(state, ActionPayload.new(&"purge_invalidated_shortcut"))
	if not _assert(r_purge.ok and state.shortcut_loc == SoftwareSimState.ShortcutLoc.PURGED, "purge should clear invalidated entry"):
		return false

	# 6. 重置后恢复初始态
	disp.apply(state, ActionPayload.new(&"reset_current_stage", &"case_a"))
	return _assert(state.shortcut_loc == SoftwareSimState.ShortcutLoc.ON_DESKTOP and state.app_installed and not state.is_case_a_done(), "reset must restore Case A")

func test_genuine_browser_compare_and_trap_blocking() -> bool:
	var state := SoftwareSimState.new()
	var disp := SoftwareActionDispatcher.new()

	# 未放大检视前直接分类应拦截
	var r_no_inspect: ActionResult = disp.apply(
		state,
		ActionPayload.new(&"classify_download_source", &"src_official_office", &"install_queue", {"is_official": true})
	)
	if not _assert(not r_no_inspect.ok and r_no_inspect.error_code == &"INSPECT_BEFORE_DECIDE", "must inspect before classifying"):
		return false

	# 检视两张卡，故意把钓鱼页放进安装队列应拦截
	disp.apply(state, ActionPayload.new(&"inspect_download_source", &"src_official_office"))
	disp.apply(state, ActionPayload.new(&"inspect_download_source", &"src_trap_fastdl"))
	var r_trap_err: ActionResult = disp.apply(
		state,
		ActionPayload.new(&"classify_download_source", &"src_trap_fastdl", &"install_queue", {"is_official": false, "url": "https://fast-dl-trap.example"})
	)
	if not _assert(not r_trap_err.ok and r_trap_err.error_code == &"TRAP_IN_INSTALL_QUEUE", "trap in queue must fail"):
		return false

	# 正确归类后完成
	var r_ok1: ActionResult = disp.apply(state, ActionPayload.new(&"classify_download_source", &"src_official_office", &"install_queue", {"is_official": true}))
	var r_ok2: ActionResult = disp.apply(state, ActionPayload.new(&"classify_download_source", &"src_trap_fastdl", &"trap_quarantine", {"is_official": false}))
	var r_net: ActionResult = disp.apply(state, ActionPayload.new(&"open_external_url", &"https://fast-dl-trap.example"))
	return _assert(r_ok1.ok and r_ok2.ok and state.is_genuine_done() and (not r_net.ok), "genuine check should complete and block external URL")
```

#### 5.2.2 `res://tests/unit/software/test_software_case_b.gd`

```gdscript
# res://tests/unit/software/test_software_case_b.gd
extends RefCounted

func _assert(cond: bool, msg: String) -> bool:
	if not cond:
		push_error("ASSERT FAILED: " + msg)
		return false
	return true

func test_case_b_order_usb_trap_help_and_reset() -> bool:
	var state := SoftwareSimState.new()
	var disp := SoftwareActionDispatcher.new()

	# 未开机直接找启动修复 -> 拒绝
	var r_no_pwr: ActionResult = disp.apply(state, ActionPayload.new(&"run_startup_repair"))
	if not _assert(not r_no_pwr.ok and r_no_pwr.error_code == &"PC_POWER_OFF", "repair before power on must fail"):
		return false

	# 开机 + 可选看错误提示 + 高级选项 + 启动修复(预设失败)
	disp.apply(state, ActionPayload.new(&"power_on_virtual_pc"))
	disp.apply(state, ActionPayload.new(&"view_boot_error_tip"))
	var r_no_adv: ActionResult = disp.apply(state, ActionPayload.new(&"open_advanced_boot_menu"))
	var r_rep: ActionResult = disp.apply(state, ActionPayload.new(&"run_startup_repair"))
	if not _assert(r_no_adv.ok and r_rep.ok and state.boot_phase == SoftwareSimState.BootPhase.REPAIR_FAILED, "repair should reach preset failure"):
		return false

	# 关键测试：未拔 U 盘就重启必须失败，且状态不变
	var r_reboot_fail: ActionResult = disp.apply(state, ActionPayload.new(&"reboot_virtual_pc"))
	if not _assert(not r_reboot_fail.ok and r_reboot_fail.error_code == &"USB_INTERFERING_BOOT", "reboot with USB inserted must fail"):
		return false
	if not _assert(state.boot_phase == SoftwareSimState.BootPhase.REPAIR_FAILED, "phase must stay REPAIR_FAILED"):
		return false

	# 随时点「寻求帮助」不改变流程状态也不锁定
	var r_help: ActionResult = disp.apply(state, ActionPayload.new(&"open_help_safety_exit"))
	if not _assert(r_help.ok and state.help_modal_open and state.boot_phase == SoftwareSimState.BootPhase.REPAIR_FAILED, "help must not mutate boot phase"):
		return false
	disp.apply(state, ActionPayload.new(&"close_help_safety_exit"))

	# 拔错位置拒绝 -> 正确拔虚拟 U 盘 -> 重启 -> 正常启动 -> 模拟恢复
	var r_wrong_usb: ActionResult = disp.apply(state, ActionPayload.new(&"unplug_virtual_usb", &"wrong_port"))
	if not _assert(not r_wrong_usb.ok, "wrong target unplug must fail"):
		return false
	var r_usb: ActionResult = disp.apply(state, ActionPayload.new(&"unplug_virtual_usb", &"virtual_usb"))
	# 拔完 U 盘但尚未点击重启，直接点正常启动必须被拦截
	var r_skip_reboot: ActionResult = disp.apply(state, ActionPayload.new(&"boot_normal_os"))
	if not _assert(not r_skip_reboot.ok and r_skip_reboot.error_code == &"NOT_READY_FOR_NORMAL_BOOT", "must reboot after unplugging USB"):
		return false
	var r_reboot: ActionResult = disp.apply(state, ActionPayload.new(&"reboot_virtual_pc"))
	var r_normal: ActionResult = disp.apply(state, ActionPayload.new(&"boot_normal_os"))
	if not _assert(r_usb.ok and r_reboot.ok and r_normal.ok and state.is_case_b_done(), "Case B full flow should recover"):
		return false

	# 重置回 POWER_OFF 且 U 盘重新插回
	disp.apply(state, ActionPayload.new(&"reset_current_stage", &"case_b"))
	return _assert(state.boot_phase == SoftwareSimState.BootPhase.POWER_OFF and state.usb_inserted and not state.is_case_b_done(), "Case B reset failed")

func test_c1_readonly_registry_and_c2_virus_house() -> bool:
	var state := SoftwareSimState.new()
	var disp := SoftwareActionDispatcher.new()

	# C1: 只读假注册表允许查，尝试修改必须拒绝
	var r_sym: ActionResult = disp.apply(state, ActionPayload.new(&"c1_toggle_symptom", &"sym_boot_loop"))
	var r_read: ActionResult = disp.apply(state, ActionPayload.new(&"c1_inspect_sim_registry", &"SimKey/BootOrder"))
	var r_write: ActionResult = disp.apply(state, ActionPayload.new(&"c1_edit_sim_registry", &"SimKey/BootOrder"))
	if not _assert(r_sym.ok and r_read.ok and state.is_c1_done(), "C1 inspection should succeed"):
		return false
	if not _assert(not r_write.ok and r_write.error_code == &"SIM_REGISTRY_READ_ONLY" and state.c1_blocked_write_attempts == 1, "C1 edit must be blocked"):
		return false

	# C2: 保护核心进程不可杀，清理两个异常进程后 CPU 下降且 C2 达标
	var cpu_before: int = state.get_c2_total_cpu()
	var r_prot: ActionResult = disp.apply(state, ActionPayload.new(&"c2_kill_process", &"sim_kernel_ui"))
	if not _assert(not r_prot.ok and r_prot.error_code == &"PROTECTED_SIM_PROCESS", "protected sim process must not be killed"):
		return false
	disp.apply(state, ActionPayload.new(&"c2_kill_process", &"sim_popup_ad"))
	disp.apply(state, ActionPayload.new(&"c2_kill_process", &"sim_coin_goblin"))
	var cpu_after: int = state.get_c2_total_cpu()
	return _assert(state.is_c2_done() and cpu_after < cpu_before, "C2 should clear suspicious processes and reduce CPU")
```

#### 5.2.3 `res://tests/unit/software/test_software_safety_and_bypass.gd`

```gdscript
# res://tests/unit/software/test_software_safety_and_bypass.gd
extends RefCounted

func _assert(cond: bool, msg: String) -> bool:
	if not cond:
		push_error("ASSERT FAILED: " + msg)
		return false
	return true

func test_case_c_doc_save_and_dirty_guards() -> bool:
	var state := SoftwareSimState.new()
	var disp := SoftwareActionDispatcher.new()

	# 1. 空内容保存拦截
	disp.apply(state, ActionPayload.new(&"select_virtual_folder", &"example_folder"))
	var r_empty: ActionResult = disp.apply(state, ActionPayload.new(&"save_virtual_doc", &"", &"", {"file_name": "note.txt"}))
	if not _assert(not r_empty.ok and r_empty.error_code == &"EMPTY_DOC_CONTENT", "empty doc save must fail"):
		return false

	# 2. 输入文本 -> 路径穿越/空文件名拦截 -> 合法文件名保存 -> 改写一词重亮脏标记
	disp.apply(state, ActionPayload.new(&"edit_virtual_doc", &"", &"", {"text": "你好，虚拟文档！"}))
	var r_bad_name: ActionResult = disp.apply(state, ActionPayload.new(&"save_virtual_doc", &"", &"", {"file_name": "../hack.txt"}))
	if not _assert(not r_bad_name.ok and r_bad_name.error_code == &"UNSAFE_FILE_NAME", "unsafe filename must be blocked"):
		return false

	var r_save: ActionResult = disp.apply(state, ActionPayload.new(&"save_virtual_doc", &"", &"", {"file_name": "lesson1.txt"}))
	if not _assert(r_save.ok and state.virtual_doc_saved and not state.virtual_doc_dirty, "valid doc save should clear dirty flag"):
		return false

	var r_no_change: ActionResult = disp.apply(state, ActionPayload.new(&"save_virtual_doc", &"", &"", {"file_name": "lesson1.txt"}))
	if not _assert(not r_no_change.ok and r_no_change.error_code == &"NO_DOC_CHANGES", "resave without edits must fail"):
		return false

	disp.apply(state, ActionPayload.new(&"edit_virtual_doc", &"", &"", {"text": "你好，虚拟文档（已修改）！"}))
	return _assert(state.virtual_doc_dirty and state.is_case_c_done(), "editing after save must re-light dirty flag")

func test_no_bypass_and_contract_snapshot_roundtrip() -> bool:
	var mod := SoftwareCourseRoot.new()
	mod.mount_module({"custom_pc_name": "测试一号"})

	# 1. 只答复核题、只看错误提示卡、只做还原均不通关
	mod.dispatch_action(ActionPayload.new(&"answer_case_a_quiz", &"", &"", {"choice": "still_installed"}))
	mod.dispatch_action(ActionPayload.new(&"power_on_virtual_pc"))
	mod.dispatch_action(ActionPayload.new(&"view_boot_error_tip"))
	if not _assert(not mod.get_completion_snapshot().is_completed, "quiz and tip card must never complete module"):
		mod.free()
		return false

	# 2. 旁路指令全拦截并递增计数
	for bypass_id: StringName in [&"skip", &"force_complete", &"auto_solve", &"finish_by_quiz"]:
		var r_bp: ActionResult = mod.dispatch_action(ActionPayload.new(bypass_id))
		if not _assert(not r_bp.ok and r_bp.error_code == &"BYPASS_FORBIDDEN", "bypass must be rejected: " + String(bypass_id)):
			mod.free()
			return false
	if not _assert(mod.get_completion_snapshot().bypass_blocked_count == 4, "bypass_blocked_count must be 4"):
		mod.free()
		return false

	# 3. 旋转状态快照往返保真
	mod.dispatch_action(ActionPayload.new(&"select_target_os", &"ios"))
	mod.dispatch_action(ActionPayload.new(&"toggle_sim_color_mode", &"dark"))
	var snap: Dictionary = mod.get_state_snapshot()
	mod.reset_module()
	mod.restore_state_snapshot(snap)
	var restored_snap: Dictionary = mod.get_state_snapshot()
	var ok: bool = (
		int(restored_snap.get("selected_os", -1)) == int(SoftwareSimState.TargetOS.IOS)
		and bool(restored_snap.get("color_toggled_once", false))
		and int(restored_snap.get("bypass_blocked_count", 0)) == 4
	)
	mod.free()
	return _assert(ok, "state snapshot roundtrip must preserve exact state")

func test_software_plugin_zero_forbidden_apis() -> bool:
	# 在单元测试目录静态复核 software_sim/ 源码不含禁用 API（用拼接串避开自身测试误报）
	var forbidden: Array[String] = [
		"Dir" + "Access",
		"OS." + "execute",
		"OS." + "shell_open",
		"Expression." + "new",
		"JavaScript" + "Bridge"
	]
	var files: Array[String] = []
	_collect_files("res://plugins/courses/software_sim", files)
	for path: String in files:
		if not (path.ends_with(".gd") or path.ends_with(".json") or path.ends_with(".tscn")):
			continue
		var f: FileAccess = FileAccess.open(path, FileAccess.READ)
		if f == null:
			continue
		var text: String = f.get_as_text()
		f.close()
		for token: String in forbidden:
			if text.find(token) != -1:
				push_error("Forbidden API token '%s' found in %s" % [token, path])
				return false
	return true

func _collect_files(dir_path: String, out_files: Array[String]) -> void:
	var d: DirAccess = DirAccess.open(dir_path)
	if d == null:
		return
	d.list_dir_begin()
	var name: String = d.get_next()
	while name != "":
		if not name.begins_with("."):
			var full: String = dir_path.path_join(name)
			if d.current_is_dir():
				_collect_files(full, out_files)
			else:
				out_files.append(full)
		name = d.get_next()
	d.list_dir_end()
```

### 5.3 原生 iPadOS 实机与全键盘验收脚本（V1–V9 / S1–S14 全量对照表）

> **验收铁律**：所有原生 iPadOS 实机用例在拿不到真机并由人类操作走通前，状态列**一律填写「未验证」**，**严禁用桌面窗口缩放冒充 iPad 实机**。两条输入路径（路径 A：纯手指触屏无键鼠；路径 B：全键盘 `Tab + 方向键 + Enter/Space`）必须分别独立执行并登记，互不替代。

#### 5.3.1 原生 iPadOS 实机逐步操作脚本

1. **环境登记**：记录 iPad 型号、iPadOS 版本、Xcode 打包 Build Hash、屏幕方向与是否外接键盘。
2. **入课 OS 选择与 1. 黑白模式**：横屏点击首页「软」→ 在 `PreEntryOSOverlay` 用手指点选 `Windows` → 在 `Stage_ThemeDemo` 切换 `深色模式` 与 `浅色模式`，观察对比度变化且 `03` 平台壳自身皮肤不被意外篡改。
3. **2. 多系统装/卸载 + Case A**：点选桌面 `示例文档`（浮起+操作条出现）→ 点 `虚拟回收站` → 检查应用列表仍在 → 从回收站点击 `还原` → 再次点选图标移入回收站 → 打开应用列表点条目 → `模拟卸载` → 确认 → 核对回收站入口标为 `已失效的模拟入口` 并点 `清理`。
4. **3. 正版查找**：进入模拟浏览器，依次点放大镜检视正版卡与捆绑钓鱼卡 → 把正版加入模拟安装队列、钓鱼页投入拦截警示箱 → 尝试点钓鱼页 URL 确认离线拦截。
5. **4. Case B 启动修复**：点机箱 `PowerButton` →（可选展开 `错误提示`）→ `高级选项` → `启动修复`（看预设失败）→ **故意不拔 U 盘点 `重新启动`**（确认拦截提示且状态不变）→ 点拔出机箱外 `VirtualUSBStick` → 点 `重新启动` → 点 `正常启动`（看到 `E1` 电脑名称欢迎语）→ 在任意步骤点击 `CircleInfoHelpBtn`「寻求帮助」确认不破坏状态。
6. **5. Case C 软键盘实机测试（若启用）**：用 iPad 原生软键盘输入中英文文本，检查 `VirtualKeyboardAvoidance` 自动上推编辑区不遮挡 `保存` 按钮；选择 `示例文件夹`、输入文件名保存 → 回文档改写一词确认未保存徽章重亮；切换中英文标点不丢字、光标不跳。
7. **6. 竖屏旋转与双路径复测**：操作途中将 iPad 旋转为竖屏，确认 `SafeAreaContainer` 避让 Home 指示条、按钮热区 `>= 44×44 pt`（逻辑最小 `64×64`）、当前步骤状态零丢失；最后外接键盘全程只用 `Tab` + 方向键 + `Enter`/`Space` 重跑一次成功与报错路径并分别录屏留档。

#### 5.3.2 全量验收矩阵（V1–V9 内容安全门槛 + S1–S14 交互用例 + 扩展项）

| 编号 | 验证项与操作 | 预期通过标准（Godot 4.6 原生端） | 实机/Docker 状态 |
| --- | --- | --- | --- |
| **V1** | Case A 完整闭环与还原 | 移入回收站后应用仍在；可还原；模拟卸载后应用消失且回收站标「已失效的模拟入口」 | 未验证 |
| **V2** | Case A 重置、错误拦截与复核 | 重置恢复初始态；误点应用列表「移除图标」拦截不改状态；复核题可重试、不计通关 | 未验证 |
| **V3** | Case B 完整对象操作链 | 按「开机→高级选项→启动修复→拔U盘→重启→正常启动」恢复；明确为教学模型 | 未验证 |
| **V4** | Case B 越序拦截与求助出口 | 未开机/未进高级选项/未拔U盘均拦截且状态不变；「寻求帮助」随时可用不改状态 | 未验证 |
| **V5** | 安全红线与零真实副作用 | 常显「模拟环境，不会修改真实电脑」；`security_scan.ps1` 零禁用 API 告警 | 未验证 |
| **V6** | 断网离线与零付费调用 | Docker `--network=none` 下全量单测与流程可跑通并重置 | 未验证 |
| **V7** | 交付文档与 Case C 无写盘 | 证据如实填报；Case C 仅写内存字典，零真实磁盘写入 | 未验证 |
| **V8** | iPad 实机纯手指横竖屏通关 | 无键鼠完成横竖屏各一次，旋转零丢状态，热区 `>= 44×44 pt` 且 `SafeAreaContainer` 无遮挡 | 未验证 |
| **V9** | 防旁路门禁 | 只答复核题、只看说明卡或调用 `skip`/`force_complete` 时 `is_completed` 恒为 `false` | 未验证 |
| **S1** | A-移除入口 | 点选图标→点回收站，图标进回收站、桌面空出、应用列表仍在 | 未验证 |
| **S2** | A-错误或越序 | 应用列表点「移除图标」或在桌面点「还原」均拦截且状态不变 | 未验证 |
| **S3** | A-模拟卸载与清理 | 确认卸载后条目消失、回收站旧入口标「已失效的模拟入口」、可选清理成功 | 未验证 |
| **S4** | A-理解检查（仅复核） | 先错后对可解释重试，不影响 `CompletionSnapshot.is_completed` | 未验证 |
| **S5** | B-顺序成功 | 电源→(提示)→高级选项→启动修复→拔U盘→重启→正常启动，状态逐级可见 | 未验证 |
| **S6** | B-越序与求助 | 未拔U盘重启被拒且提示外设干扰；求助弹出不改当前阶段 | 未验证 |
| **S7** | B-重置与重复点击 | 运行中重置回到 `POWER_OFF` 且 U 盘插回；重复点击不叠加状态 | 未验证 |
| **S8** | C-软键盘保存与脏状态 | 软键盘输入→选示例文件夹+文件名保存→改写一词脏标重亮；空文本/空名/路径符拦截 | 未验证 |
| **S9** | 路径 B：全键盘独立通关 | 外接/桌面键盘仅用 `Tab`+方向键+`Enter/Space` 跑完成功、报错、重试与重置 | 未验证 |
| **S10** | 断网与危险输入拦截 | 输入 `../`、真实注册表路径或点击钓鱼外链均安全拒绝且仅按内存处理 | 未验证 |
| **S11** | 路径 A：iPad 纯手指主路径 | 不连键鼠全程点选+点目标通关（无需精准拖拽与悬停） | 未验证 |
| **S12** | 触控热区与横竖屏旋转 | 所有交互按钮 `>= 64×64` 逻辑 px（物理 `> 44 pt`），旋转状态与进度全保留 | 未验证 |
| **S13** | 通关判定防旁路 | 仅看卡/仅答题不通关；正常动手达标后 `is_completed == true`，重置后清除 | 未验证 |
| **S14** | 卡通化与无障碍双通道 | 关闭 `AudioService` 静音与开启 `reduce_motion` 后，仍凭图标+文字双通道 100% 通关 | 未验证 |
| **EXT-1** | 白板：入课 OS 选择 + 黑白模式 | 入课选 Windows/iOS/Android 并随时可改；切换浅色/深色对比立现，不覆盖平台全局皮肤 | 未验证 |
| **EXT-2** | 白板：正版查找对比 | 先放大检视发布者与签名细节，正版入队列、捆绑钓鱼页入拦截箱 | 未验证 |
| **EXT-3** | C1 电脑医生 + C2 病毒卡通屋 | C1 假注册表严格只读拦截修改；C2 清理异常进程降 CPU 并保护核心模拟进程 | 未验证 |
