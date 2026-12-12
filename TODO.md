# TODO — 待完成任务队列

本文件是 [AGENTS.md](AGENTS.md) 第 3 节的队列。agent 在高峰期或夜间读取本文件，按下面的协议认领任务。

## 任务格式

```markdown
### T-001 任务标题

- 状态：queued | in-progress | done | blocked
- 目标分支：`<账号段>-<电脑段>-text`
- 优先级：P0 | P1 | P2
- 依赖：无 / T-000
- 涉及文件：src/main/java/...
- 验收：`powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 全绿
- 说明：要做什么、为什么
```

## 执行协议

1. 读本文件，挑一个 `queued` 任务（P0 优先，其次按编号顺序，依赖未完成的跳过）。
2. **先单独提交一次**把状态改成 `in-progress` 并 push，避免与其他 agent 抢同一个任务。
3. 按 `目标分支` 工作：分支不存在就从你的 `-Main` 切出，命名为
   `<账号段>-<电脑段>-<后缀>`（见 AGENTS.md 2.1）。
4. 每轮迭代通过验收后 commit + push 到当前分支（见 AGENTS.md 2.5）。
5. 任务完成：状态改 `done`，合并回你的 `-Main`；再由 `-Main` 进入 `develop`，
   `develop` 经 `scripts/release` 自动推进 `master`（三层流，见 AGENTS.md 2.5 / 第 8 节）。
6. 需求不清或受阻：状态改 `blocked`，在说明里写清缺什么决策，不做猜测性改动。
7. 队列为空 → 不改动任何代码，直接结束。

---

> Expo 已封存为 [RAR 历史包](archive/README.md)。下文的旧 Expo 源码路径只指向独立解压目录；已完成条目保留历史语境，当前开发客户端为 Godot。

## 排队中

### T-063 按参考图重制原点工坊首页

- 状态：done
- 目标分支：`inotfrk-Fairy-home-reference`
- 优先级：P1
- 依赖：无（沿用现有课程路由与设置）
- 涉及文件：`game/scenes/app/home.tscn`、`game/scripts/ui/{home,safe_area_root}.gd`、`game/scripts/core/theme_manager.gd`、`game/tests/test_ui_shell.gd`
- 验收：`powershell -ExecutionPolicy Bypass -File scripts/build.ps1 -Task test`；核对 4:3 首页截图、窄屏布局及课程/设置/关于入口。
- 说明：已复现浅灰绿侧栏、原点品牌、陆游引文、纵向三行课程与离线状态；保留课程路由、设置与关于弹窗，并修复桌面窗口安全区偏移。6 个现有 Godot 测试脚本、RAR 与密钥卫生检查通过；已核对 1024×768 Forward+ 实际渲染截图，窄屏布局与状态切换回归通过。

> 以下 `T-040` ~ `T-055` 对应 [docs/GODOT_4_6_DETAILED_PLAN.md](docs/GODOT_4_6_DETAILED_PLAN.md) 第 5 节的 16 个文件互斥工单（`WP-01` ~ `WP-16`），面向 **AIY 27 高中 Pro 组 · 题目三「AI×社会人文：无碍长大 · 方向一 学业成功」**，采用 **Godot 4.6-stable + 纯 GDScript**（Windows 本机全量开发与测试 → 任意 Mac 拉仓一键导出 Xcode 工程由团队自签装入 iPad，采用 `mobile` + Metal）。每个任务在实现与实测前均处于 `queued`（未实现、未验证），目标分支按 `AGENTS.md` 2.1 填入本机 `<账号段>-<电脑段>-<后缀>`。

### T-040 [WP-01] Godot 4.6 工程骨架、`AppStore` 与 `AppRouter`（M0）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-core`
- 优先级：P0
- 依赖：无
- 涉及文件：`game/project.godot`（初始化，仅登记 `AppStore`/`AppRouter`）、`game/icon.svg`、`game/scripts/core/app_store.gd`、`game/scripts/core/app_router.gd`、`game/tests/test_assert.gd`、`.gitignore`
- 验收：`godot --headless --path game --import` 与 `godot --headless --path game -s res://tests/test_assert.gd` 打印 `PASS test_assert` 且退出码 0，零 `Class hides an autoload` / 缺失资源 / 解析错误（待执行）。
- 说明：【DeepSeek ok】按 [docs/GODOT_4_6_DETAILED_PLAN.md](docs/GODOT_4_6_DETAILED_PLAN.md) §1.2 与 §4.1.1–4.1.2 落地初始 `project.godot`（1024×768 基准、`canvas_items`+`expand`、iPadOS `mobile`+`metal` 覆盖；仅登记 `AppStore`/`AppRouter`，暂不写 `run/main_scene` 与后续 autoload 以防 `--import` 报错）、带 `schema_version=1` 与内存测试后端的 `AppStore`（落盘 `user://state/app_state.json`）、支持 Finder 面包屑栈的 `AppRouter`，以及 `extends SceneTree`（含 `_initialize(): print("PASS test_assert"); quit(0)` 与静态断言方法）的 `TestAssert`；autoload 不写 `class_name`。可参考 `github/lihaoyuan114-FedoraChan-godot` 的 `store.gd` / `router.gd`。

### T-041 [WP-02] `ModuleContract` 零旁路门控、`PointerRouter` 与 `SafeAreaUtil`（M0）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-contract`
- 优先级：P0
- 依赖：T-040
- 涉及文件：`game/scripts/core/module_contract.gd`、`game/scripts/core/pointer_router.gd`、`game/scripts/core/safe_area.gd`、`game/tests/test_core.gd`
- 验收：`godot --headless --path game -s res://tests/test_core.gd` 打印 `PASS test_core` 且退出码 0（待执行）。
- 说明：【DeepSeek ok】按 §1.3、§1.5、§4.1.5 实现 Zero-Skip 完成门控 `ModuleContract`（`PR-01..PR-04`，拒绝 `next`/`hint`/`ai_ask`/`quiz_answer` 与无状态变化动作通关）、触屏/鼠标去重抽象 `PointerRouter`（防 `emulate_mouse_from_touch` 双触发）、以及纯函数 `SafeAreaUtil.compute_margins` / `compute_keyboard_inset`（`UI-21`、iPadOS 软键盘避让）。

### T-042 [WP-03] `ThemeManager`（暖纸/石墨）、`AudioManager`（封顶音频）与 `UIKit`（M0）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-theme`
- 优先级：P0
- 依赖：T-040
- 涉及文件：`game/scripts/core/theme_manager.gd`、`game/scripts/core/audio_manager.gd`、`game/scripts/core/ui_kit.gd`、`game/tests/test_theme_audio.gd`、`game/project.godot`（仅向 `[autoload]` 追加 `ThemeManager`/`AudioManager`）
- 验收：`godot --headless --path game -s res://tests/test_theme_audio.gd` 打印 `PASS test_theme_audio` 且退出码 0（待执行）。
- 说明：【DeepSeek ok】按 §3.1–3.2、§3.9、§4.1.3–4.1.4 实现日间暖纸（`#FAF5E8` / `#FFFDF7` / `#2A2721`）与夜间柔和石墨（`#1C1F26`，无纯黑纯白）双主题 token、减少动效开关、程序化 PCM 温和提示音（`MAX_ALARM_DB = -10.0` 封顶、含总静音与警报静音开关），以及强制 ≥44×44 px 热区与 12–16px 圆角硬投影的 `UIKit`。

### T-043 [WP-04] 首页（软/硬/编）与统一工作区外壳 `workspace_shell`（M0）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-shell`
- 优先级：P0
- 依赖：T-041、T-042
- 涉及文件：`game/scenes/app/{home,workspace_shell}.tscn`、`game/scenes/ui/{rail_item,tray_slot,hatched_progress,narrator_bubble,ai_chat_drawer,settings_modal}.tscn`、`game/scripts/ui/{safe_area_root,home,workspace_shell,breadcrumb_bar,rail_panel,parts_tray,hatched_progress,narrator_layer,ai_chat_drawer,settings_modal}.gd`、`game/tests/test_ui_shell.gd`、`game/project.godot`（仅向 `[application]` 追加 `run/main_scene`）
- 验收：`godot --headless --path game -s res://tests/test_ui_shell.gd` 打印 `PASS test_ui_shell` 且退出码 0（待执行）。
- 说明：【needs strong-model review】按 §2.2.1–2.2.3、§4.2 与白板草图实现首页三卡（软/硬/编 + 免责声明 + AI 状态）、统一 `workspace_shell`（Finder 面包屑 + Back、右缘可折叠编号列表 + 底部灯泡提示、6 格底部托盘横向翻页、斜纹进度条 + 章节徽标、支持双向触发 `open_for_target`/`open_overview`/`set_target` 的 `NarratorLayer` 气泡层、独立右侧 AI 对话抽屉、设置弹窗 `UI-30..34`），接入 `SafeAreaRoot`（含 `@export var avoid_virtual_keyboard`）与键盘焦点路径。

### T-044 [WP-05] 硬件目录 JSON、三机箱布局、`PcCompat` 与 `PcPaste`（M1）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-hw-data`
- 优先级：P0
- 依赖：T-040
- 涉及文件：`game/data/parts.json`、`game/scripts/hardware/{hardware_catalog,pc_layout,pc_compat,pc_paste}.gd`、`game/tests/test_hardware_catalog_compat.gd`
- 验收：`godot --headless --path game -s res://tests/test_hardware_catalog_compat.gd` 打印 `PASS test_hardware_catalog_compat` 且退出码 0（待执行）。
- 说明：【DeepSeek ok】按 §4.3.1–4.3.2 合并旧分支 `pc_catalog.gd` 与 `archive/pc-coach-mobile/src/domain/catalog.ts` 字段产出 `data/parts.json`（8 类部件 + 3 种机箱档案 ATX/mATX/ITX 数据驱动 `HW-S1`），改造复用 `pc_layout.gd`、`pc_compat.gd`（全错误码）、`pc_paste.gd`（4 种涂法 + 拆散热器失效 + NaN/Inf 净化 `HW-S3`）。

### T-045 [WP-06] `HardwareCourseMachine`（HW-B1..B4）与 `PCBuilderEngine`（HW-S2..S6）（M1）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-hw-engine`
- 优先级：P0
- 依赖：T-041、T-044
- 涉及文件：`game/data/hardware_lessons.json`、`game/scripts/hardware/{hardware_course_machine,pc_builder_engine}.gd`、`game/tests/test_hardware_engine.gd`
- 验收：`godot --headless --path game -s res://tests/test_hardware_engine.gd` 打印 `PASS test_hardware_engine` 且退出码 0（待执行）。
- 说明：【needs strong-model review】按 §4.3.3–4.3.4 实现初级站 4 基础课状态机（认识设备/分类箱、PC 翻面 + PS5 接线防呆、屏幕保养 6 步顺序、入门装机，全接入 `ModuleContract` 零旁路）与装机核心引擎（自由无模板练习、允许选错兼容报错、风道朝向温控、背面 4 项接线、POST 5 级沙盘、单步撤销与重置）。

### T-046 [WP-07] 三渲二着色器、倒角几何、程序化贴图与 `PcModels`（M1）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-toon3d`
- 优先级：P0
- 依赖：T-042、T-044
- 涉及文件：`game/shaders/{toon_ramp,outline,error_ring}.gdshader`、`game/scripts/core/{toon_kit,mesh_kit,tex_kit,orbit_rig}.gd`、`game/scripts/hardware/pc_models.gd`、`game/assets/models/.gitkeep`、`game/assets/README.md`
- 验收：`godot --headless --path game --import` 与 `godot --headless --path game --quit` 零 shader/脚本错误退出码 0（待执行；后续配合 `T-054` 的 `model_budget.gd --strict` 验收 draw call）。
- 说明：【needs strong-model review】按 §3.3–3.6 升级 4 阶卡通着色器（使用 `EMISSION` 严禁 `AMBIENT_LIGHT`）、反向外扩描边（玻璃侧板豁免描边 `VS-03`）、双环虚线红圈高亮着色器（色盲友好 `VS-05`）、倒角低模与合批工具、程序化丝印/PCB/屏幕/全模块原创人物头像（`TexKit.inventor_avatar`）`ImageTexture`、支持双指捏合的 `OrbitRig`，以及不改脚本即可替换的 `res://assets/models/<category>/<part_id>.glb` 槽位（`HW-31`）。

### T-047 [WP-08] 硬件 3D 舞台（0↔π 翻转、双通道拖/点选、实时报错红圈）与工作区（M1）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-hw-stage`
- 优先级：P0
- 依赖：T-043、T-045、T-046
- 涉及文件：`game/scenes/hardware/{hardware_workspace,pc_stage}.tscn`、`game/scripts/hardware/{error_highlighter,pc_stage,hardware_workspace}.gd`
- 验收：`godot --headless --path game --quit` 无节点空指针错误退出码 0（待执行；完整场景冒烟由 `T-054` `smoke_scenes.gd` 覆盖）。
- 说明：【needs strong-model review】按 §2.2.4、§3.7、§4.3 装配 3D 舞台：正面玻璃侧透 + `CasePivot` `0↔π` 平滑翻面露出背面 5 热点（`HW-30`）；自由拖拽、触屏点选→点目标、键盘导航三通道统一走 `PCBuilderEngine.try_place`；`practice` 模式零模板轮廓（`HW-02`）；错槽播放温和封顶报警并 200ms 内触发 3D 双环红圈（`HW-06`）。

### T-048 [WP-09] 爆炸图控制器（`HW-07`）与 3D→2D 配件名牌投影（`HW-03`）（M2）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-explode-labels`
- 优先级：P1
- 依赖：T-046、T-047
- 涉及文件：`game/data/explode_offsets.json`、`game/scripts/hardware/{explode_controller,label_projector}.gd`、`game/tests/test_explode_labels.gd`
- 验收：`godot --headless --path game -s res://tests/test_explode_labels.gd` 打印 `PASS test_explode_labels` 且退出码 0（待执行）。
- 说明：【DeepSeek ok】按 §3.8 与 §4.3.5 实现偏移向量表驱动的爆炸图插值（与斜纹进度条双向联动，0%→100% 分段飞入）及 3D→2D 配件名称标签一键开关（自动裁剪相机背面与非当前朝向面部件，2D 防重叠且 `mouse_filter=IGNORE` 不挡点击）。

### T-049 [WP-10] `DeepSeekClient`、缓存/限流/预算、8s 离线兜底与「全部讲解」人设词条库（M2）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-ai`
- 优先级：P0
- 依赖：T-040、T-043
- 涉及文件：`game/data/inventors.json`、`game/data/explanations.json`、`game/scripts/ai/{ai_cache,ai_rate_limiter,inventor_persona,offline_coach,deepseek_client}.gd`、`game/tests/test_ai.gd`、`game/project.godot`（仅向 `[autoload]` 追加 `DeepSeekClient`）
- 验收：`godot --headless --path game -s res://tests/test_ai.gd` 打印 `PASS test_ai` 且退出码 0，全程零真实联网与零密钥日志，且断言 `hw.*`/`sw.*`/`cd.*` 全部对象离线讲解非空（待执行）。
- 说明：【DeepSeek ok】按 §4.6 实现 `DeepSeekClient`（`HTTPRequest`，支持直连与后端代理模式，密钥仅由 `user://ai_config.json` 或环境变量加载永不入库）、双向触发接口（`request_target_explain` / `request_module_overview` / `request_inventor_explain`）、10min/100 条 LRU 缓存、12/min + 40/session + 每日预算封顶、8s 超时/缺 Key/异常 JSON 静默切换 100% 离线确定性讲解，以及覆盖 `硬`/`软`/`编` 全模块全对象的 `inventors.json` + `explanations.json`（含原创卡通头像与「AI 扮演的历史人物/引导角色，非真实言论」标注，`AI-01..11`、`OP-03`）。

### T-050 [WP-11] 软件纯内存虚拟系统引擎 `SoftwareSandboxEngine`（`SW-01..06`）（M3）

- 状态：blocked
- 目标分支：`inotfrk-Fairy-computing-labs`
- 优先级：P1
- 依赖：T-041
- 涉及文件：`game/data/software_scenarios.json`、`game/scripts/software/{virtual_os_state,software_sandbox_engine}.gd`、`game/tests/test_software_engine.gd`
- 验收：`godot --headless --path game -s res://tests/test_software_engine.gd` 打印 `PASS test_software_engine` 且退出码 0（待执行）。
- 说明：【已被 T-064 改版取代，不可领取】原三系统虚拟桌面与软件修复题组不再符合当前软件区教学目标；保留本条作历史记录，不实施、不把 Windows/iOS/Android 桌面模拟带入新课。

### T-051 [WP-12] 软件板块三系统虚拟桌面 UI（M3）

- 状态：blocked
- 目标分支：`inotfrk-Fairy-computing-labs`
- 优先级：P1
- 依赖：T-043、T-050
- 涉及文件：`game/scenes/software/{software_workspace,virtual_desktop}.tscn`、`game/scripts/software/{software_workspace,virtual_desktop}.gd`
- 验收：`godot --headless --path game --quit` 零报错退出码 0（待执行；由 `T-054` `smoke_scenes.gd` 实例化验收）。
- 说明：【已被 T-064 改版取代，不可领取】原三系统桌面、商店和设置 UI 计划停止；由 T-064 的三个有状态计算机科学实验替代，保留本条作历史记录。

### T-064 软件区计算机科学实验首版：CPU 微步、内存寻址与布尔逻辑

- 状态：done
- 目标分支：`inotfrk-Fairy-computing-labs`
- 优先级：P0
- 依赖：现有软件入口、共享 AppStore/AppRouter 与 ModuleContract；保留既有模块页回归
- 涉及文件：`game/scenes/software/`、`game/scripts/software/`、`game/tests/test_module_pages.gd`、`game/tests/` 中新增软件实验回归、`TODO.md`
- 验收：2026-12-12 执行 `powershell -ExecutionPolicy Bypass -File scripts/build.ps1 -Task test` 退出码 0：RAR/SHA-256、hygiene、Godot 4.6 资源导入及 6 个无头脚本全部通过；其中 `test_theme_audio` 有既有清理 WARNING，0 failures。独立运行首页→软件页→三课、返回、Settings/theme 和旧存档兼容回归通过；720×540 实际窗口可见并可操作。旧软件记录保留但不自动解锁新实验。
- 说明：替换软件区中旧虚拟桌面、操作系统主题/平台比较与系统修复等内容，保留稳定软件路由和共享 AppStore，不改其它课程模块。首版含三个可操作实验：① CPU 取指微步，按 `PC→MAR→RAM→MDR→CIR` 展示取指，区分 CU/ALU/ACC，支持预测、程序/数据载入、存储动作，并对错误预测即时说明原因；② RAM 与寻址，玩家选择或修改地址/内存值，对比立即、直接、间接寻址并观察读写，说明 RAM/ROM 的差异（仅呈现当前版本能准确支持的范围）；③ 布尔门，玩家切换输入、选择门、先预测再验证，最终完成真值表。每步有动画、真实状态反馈、重置、由输入/选择影响结果的通关条件；禁止只播放演示动画或用静态答案冒充互动。学习边界参考 [Cambridge IGCSE 0478 2026–28](https://www.cambridgeinternational.org/Images/697167-2026-2028-syllabus.pdf) 印刷页 15、18、31 和 [Cambridge International AS & A Level 9618 2027–29](https://www.cambridgeinternational.org/Images/721397-2027-2029-syllabus.pdf) 印刷页 18–21、34。寄存器和 CPU 可作为美高进阶延伸，不宣称 AP CSP/CSA 必考，参照 [AP CSP 课程说明](https://apcentral.collegeboard.org/media/pdf/ap-computer-science-principles-course-and-exam-description.pdf) 与 [AP CSA 课程说明](https://apcentral.collegeboard.org/media/pdf/ap-computer-science-a-course-and-exam-description.pdf)。[9618 June 2022 examiner report](https://dynamicpapers.com/wp-content/uploads/2015/09/9618_s22_er.pdf) 提醒明确 PC/MAR 的功能及寄存器位置与内容，避免概念混淆；[Hara/Imai 微步周期演示研究](https://doi.org/10.1541/ieejeiss.138.1123) 可参考其可视化思路，不将其表述为高中教学效果验证。参考材料 DOCX 的 CU/ALU/寄存器类比和布尔逻辑互动题，保留易懂类比并讲清硬件真实作用；调制/解调暂不进首版。旧数据不删除，使用独立实验 ID，旧软件完成状态不会自动标记新实验通过。

### T-065 调制/解调与 Modem 数据路径实验（后续）

- 状态：queued
- 目标分支：`inotfrk-Fairy-computing-labs`
- 优先级：P2
- 依赖：T-064
- 涉及文件：`game/scenes/software/`、`game/scripts/software/`、`game/tests/`
- 验收：`powershell -ExecutionPolicy Bypass -File scripts/build.ps1 -Task test` 全绿；互动路径分别展示数据/协议封装与物理信号调制/解调，状态变化可预测、观察并重置；新增实验记录不会误读旧存档。
- 说明：基于 DOCX 手绘数据流设计后续 Modem 实验。明确协议封装和物理层调制是不同过程，以动画和玩家操作呈现发送与接收，不把二者合并成“Modem 把数据变成网络”的模糊说法；本任务不扩大 T-064 首版范围。

### T-066 CPU 扩展概念实验：中断、缓存与虚拟内存（后续）

- 状态：queued
- 目标分支：`inotfrk-Fairy-computing-labs`
- 优先级：P2
- 依赖：T-064
- 涉及文件：`game/scenes/software/`、`game/scripts/software/`、`game/tests/`
- 验收：`powershell -ExecutionPolicy Bypass -File scripts/build.ps1 -Task test` 全绿；每个概念均有玩家操作、可观察状态与准确边界说明，不改变首版实验完成状态。
- 说明：在首版反馈和范围稳定后，再评估中断、缓存、虚拟内存是否适合作为可选进阶实验；每个概念单独解释，不与取指、RAM/寻址混为一题。不得把拓展内容误写为 IGCSE 核心考点或 AP 必考。

### T-052 [WP-13] 伪代码手写词法/语法/白名单解释器、内存 VFS 与中英错误（M3）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-pseudo-engine`
- 优先级：P1
- 依赖：T-040
- 涉及文件：`game/data/{pseudo_examples,i18n_zh_en}.json`、`game/scripts/pseudocode/{pseudo_errors,pseudo_lexer,pseudo_parser,pseudo_interpreter,pseudo_vfs}.gd`、`game/tests/test_pseudocode.gd`
- 验收：`godot --headless --path game -s res://tests/test_pseudocode.gd` 打印 `PASS test_pseudocode` 且退出码 0（待执行）。
- 说明：【needs strong-model review】按 §4.5 与 WPS 04 实现手写词法分析、递归下降 AST 与白名单解释器（严禁 `Expression`/`OS.execute`），支持分片预算执行与随时取消、10000 步 / 2s / 1000 行 / 64KiB / 32 层嵌套硬限额、≤10 个纯内存虚拟文件 `PseudoVfs` 及中英双语精确行列报错（`CD-01..06`）。

### T-053 [WP-14] 伪代码 IDE 界面、触屏符号条、软键盘避让与防旁路门控（M3）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-pseudo-ui`
- 优先级：P1
- 依赖：T-041、T-043、T-052
- 涉及文件：`game/scenes/pseudocode/pseudo_ide.tscn`、`game/scripts/pseudocode/pseudo_ide.gd`
- 验收：`godot --headless --path game --quit` 零报错退出码 0（待执行；由 `T-054` `smoke_scenes.gd` 实例化验收）。
- 说明：【DeepSeek ok】按 §2.2.6 与 §4.5 实现 VS Code 风格左文件栏 + 中编辑器 + 下纯文本控制台（`bbcode_enabled=false`）、底部 ≥48×44 px 触屏符号条、iPadOS 软键盘避让（`SafeAreaRoot.avoid_virtual_keyboard=true`）、防旁路通关校验（仅跑默认示例不通关 `CD-07`）及 P2 原理动画槽入口（`CD-08`）。

### T-054 [WP-15] 全量无头回归套件、反旁路扫描与 Windows GPU 固定机位截图脚本（M4）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-verify`
- 优先级：P0
- 依赖：T-047、T-048、T-049、T-050、T-051、T-052、T-053
- 涉及文件：`game/tests/{run_all,no_bypass,smoke_scenes,model_budget}.gd`、`game/scripts/tools/capture.gd`、`scripts/godot-check.ps1`、`scripts/godot-check.sh`、`scripts/capture-godot.ps1`
- 验收：`powershell -ExecutionPolicy Bypass -File scripts\godot-check.ps1` 全绿（`--import` → `--quit` → `run_all` → `smoke_scenes` → `no_bypass` → `model_budget --strict`），并在 Windows GPU 环境下运行 `capture-godot.ps1` 完成 `forward_plus` 与 `mobile` 两组视觉核对（待执行）。
- 说明：【DeepSeek ok】按 §6.2–6.3 落地一键回归与反旁路静态扫描（拦截 `skip_lesson`/`Expression`/`OS.execute`/`AMBIENT_LIGHT`/敏感密钥/主场景 `quit()`）以及 3D 模型 draw call 预算检查，输出固定机位截图至 `.capture/`（不入库）。

### T-055 [WP-16] iPadOS 原生导出预设、Mac 一键导出清单与题目三赛事交付物（`D1..D6`）对齐（M4）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-godot-ipad-delivery`
- 优先级：P0
- 依赖：T-054
- 涉及文件：`game/export_presets.cfg`、`docs/competition/IPAD_GODOT_EXPORT_CHECKLIST.md`、`docs/competition/{PRO_GROUP_PROPOSAL,PRESENTATION_SCRIPT,PROCESS_CARDS,EVALUATION_RUBRIC}.md`、`docs/handover.md`
- 验收：`powershell -ExecutionPolicy Bypass -File scripts\godot-check.ps1` 全绿、Markdown 链接与密钥卫生零告警；确认 `export_presets.cfg` 所有本机签名字段为空字符串；所有实体 iPad 真机项（`IPAD-01..07`）在 Mac 一键导出 Xcode 工程并由团队完成签名实测、留存机型/系统/录屏证据前严格保持「未验证」（待执行）。
- 说明：【needs strong-model review】按 §1.3 与 §6.4 落地零硬编码签名的 iOS/iPadOS 导出预设（`arm64`、`targeted_device_family=2`、`mobile` + `Metal`，`app_store_team_id`/`provisioning_profile_uuid_*`/`code_sign_identity_*` 全部留空，确保任意 Mac 拉仓即可一键导出 Xcode 工程由用户团队自签直装 iPad），编写《Mac 一键导出与 iPad 装机清单》，并更新赛事文档（`D1` 8–10 页 PPT、`D2` ≤8 分钟真实录屏、`D3` 问题与证据卡/AI 机会与解决方案卡/Demo 制作与迭代卡、`D4` AI 协作记录）严格锁定 **AIY 27 高中 Pro 组 · 题目三「AI×社会人文：无碍长大 · 方向一 学业成功」**。

> 以下 `T-056` ~ `T-061` 对应 **2026-12-09 唐宇老师「组装电脑大作业游戏化改造」需求沟通会**拍板的新增规格（见 [docs/PROJECT_DESCRIPTION.md](docs/PROJECT_DESCRIPTION.md) `HW-S7..HW-S11`、`HW-31`、`UI-19`、`AI-12`、`VS-11` 与 `OP-15..OP-17`）：按「**本周五先交人工梳理方案 + 数据参数清单 + 界面原型 → 确认后下周开工、两周内交付成品**」节奏拆解。

### T-056 角色驱动装机实施方案、精简装机原则与前端界面原型定稿（周五交付节点）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-pc-plan-prototype`
- 优先级：P0
- 依赖：无
- 涉及文件：`docs/PC_BUILD_GAME_PLAN.md`、`docs/prototypes/`、`docs/PROJECT_DESCRIPTION.md`
- 验收：`powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 全绿；检查 Markdown 链接有效、零真实密钥泄露；方案为团队人工梳理定稿（非生硬 AI 堆砌文本），完整包含实现路径、离线硬件采集字段表、每类硬件 2～4 条精简装机规则及界面原型图。
- 说明：落实沟通会周五前置交付要求——由三位负责同学共同商定产品形态（吴泓霄输出涵盖「选角色 → 看需求与预算 → 装机选配 → 小助手提示与指针式预算表盘」的前端界面原型），梳理适合 3D 展示的精简装机原则与本地硬件数据清单，提交唐宇老师确认后再启动全面编码。

### T-057 四大角色人设档案（北漂/职业玩家/白领/学生）与 Newegg 分类本地真实硬件库

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-hw-personas-catalog`
- 优先级：P0
- 依赖：T-044、T-056
- 涉及文件：`game/data/personas.json`、`game/data/parts.json`、`game/scripts/hardware/persona_catalog.gd`、`game/tests/test_persona_catalog.gd`
- 验收：`godot --headless --path game -s res://tests/test_persona_catalog.gd` 打印 `PASS test_persona_catalog` 且退出码 0，断言 4 大角色约束与各品类真实差异化字段齐全、全程零外网爬虫请求（待执行）。
- 说明：按 `HW-S7`、`HW-S8`、`OP-15`、`OP-16` 落地唐宇老师高中大作业四大角色配置（① 北漂小王：900 美金预算上限、合租小空间须选 `ITX` 主板与小机箱、禁 27 寸大显示器、主玩网游对独显要求不高；② 签约职业玩家小钱：最高预算、千元级专业键盘鼠标外设要求最高、主玩竞速游戏须配顶级显卡；③ 职场白领小李：文档办公；④ 学生：均衡学习预算）及原创卡通立绘/形象元数据；参照 **Newegg（新蛋）** 品类（主板、CPU、内存、GPU、机箱、电源、散热风扇、机械/固态硬盘、显示器、**键盘与鼠标**）按 AMD/Intel 高中低档离线整理真实型号、差异化价格、缩略图与 2～4 条核心参数存入本地 JSON（核心品类如主板预备 10～20 款代表型号，不做运行时实时网页抓取）。

### T-058 精简装机兼容性引擎：硬冲突报错 + 角色软冲突告警与预算实时核算

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-hw-conflict-budget`
- 优先级：P0
- 依赖：T-045、T-057
- 涉及文件：`game/scripts/hardware/{pc_compat,pc_budget_evaluator,pc_builder_engine}.gd`、`game/tests/test_conflict_budget.gd`
- 验收：`godot --headless --path game -s res://tests/test_conflict_budget.gd` 打印 `PASS test_conflict_budget` 且退出码 0（待执行）。
- 说明：按 `HW-S9`、`HW-S10` 聚焦每类硬件 2～4 条核心参数（主板版型 `ITX/mATX/ATX`、`AMD/Intel` 平台与 `LGA 1500/1700/1750` 等 Socket、`DDR4/DDR5` 插槽、核心 Slot/Port 与核显/声卡；CPU 主频、接口、核心/线程数等），在角色任务模式下简化繁琐接线阻塞，实现双层冲突检测与实时预算扣减/返还：① **硬冲突**（物理/接口直接不兼容，如 Intel 主板配 AMD CPU、LGA 数字不匹配、DDR4/DDR5 混插、大板入 ITX 机箱）立即报错拦截；② **软冲突**（物理可装但违背角色预算或场景，如北漂超 900 美金、小房间配 27 寸屏、职业竞速玩家配弱显卡或低端键鼠）输出软冲突风险码与调整建议。

### T-059 角色选择开场、分类详情选配、常驻配置清单与指针式预算超支仪表盘 UI

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-hw-persona-hud`
- 优先级：P0
- 依赖：T-043、T-047、T-058
- 涉及文件：`game/scenes/hardware/{persona_select_panel,budget_gauge_panel}.tscn`、`game/scripts/hardware/{persona_select_panel,budget_gauge_panel,hardware_workspace}.gd`、`game/tests/test_persona_hud.gd`
- 验收：`godot --headless --path game -s res://tests/test_persona_hud.gd` 打印 `PASS test_persona_hud` 且退出码 0（待执行）。
- 说明：按 `UI-19`、`HW-S7`、`HW-S11`、`VS-11` 重构装机主流程为「选角色卡片 → 查看人设需求与预算 → 主板优先分类选配（点击看参数详情 → 拖入/点选装入机箱扣预算 → 返回列表继续选下一项）」；侧边实现**常驻展开的已选配置清单 + 总金额/剩余预算 + 指针式预算小表盘**（超总预算或单项超出默认合理比例时表盘指针偏转，自动展开各超支项比例与优化建议），并使用前端设计规范打磨视觉质感、消除 AI 塑料味。

### T-060 具象化主板与核心硬件 3D 模型及正面 PCB 贴图升级（告别纯色方块占位）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-hw-board-models`
- 优先级：P0
- 依赖：T-046、T-047
- 涉及文件：`game/scripts/hardware/pc_models.gd`、`game/scripts/core/tex_kit.gd`、`game/assets/models/`
- 验收：`godot --headless --path game --import` 与 `godot --headless --path game --quit` 零报错退出码 0（待执行；配合 `T-054` `model_budget.gd --strict` 与 Windows GPU 截图核验）。
- 说明：落实 `HW-31` 与沟通会硬性视觉要求——配件拖入机箱后绝不能仅显示粗糙的“纯色绿方块”，须提供一眼可辨认的具象主板/部件 3D 模型（可采用统一打磨的通用精细主板模型/`.glb` 配合立体 CPU 座、内存槽、PCIe 槽、散热装甲几何与正面 PCB 贴图，列表卡片保留真实型号与参数差异），让装入机箱后的视觉反馈真实美观。

### T-061 《原点工坊》跨模块伴随式 AI 小助手（采纳 / 无视建议闭环与统一形象）

- 状态：queued
- 目标分支：`<账号段>-<电脑段>-cross-module-assistant`
- 优先级：P0
- 依赖：T-043、T-049、T-058
- 涉及文件：`game/scenes/ui/companion_assistant.tscn`、`game/scripts/ui/companion_assistant.gd`、`game/scripts/ai/offline_coach.gd`、`game/data/explanations.json`、`game/tests/test_companion_assistant.gd`
- 验收：`godot --headless --path game -s res://tests/test_companion_assistant.gd` 打印 `PASS test_companion_assistant` 且退出码 0，断网 100% 可用且零密钥日志（待执行）。
- 说明：按 `AI-12` 与 `OP-17` 实现跨 `硬`（组装电脑）、`编`（伪代码编译器）、`软`/知识点模块统一原创形象的伴随式 AI 小助手：在装机过程中针对当前选配与角色需求实时给出精简建议，提供**「采纳」**（高亮推荐类别/方向，仍由玩家动手放置，严守 Zero-Skip）与**「无视」**选项；若玩家无视建议导致最终出现硬冲突或软冲突，联动界面红圈报错与指针预算表盘集中报警，并内置 100% 离线确定性规则建议兜底。

---

## 已完成（近期平台与赛事原型）

### T-062 Expo 网页最高压缩 RAR 归档与 Godot 验证解耦

- 状态：done
- 目标分支：`inotfrk-Fairy-expo-rar`
- 优先级：P1
- 依赖：无
- 涉及文件：`archive/`、`scripts/build.*`、`.github/workflows/release.yml`、`README*.md`、`AGENTS.md`、`docs/handover.md`
- 验收：RAR 完整性及 66 个解压文件 SHA-256 比对通过，49 个 Expo 文件逐字节相同，解压旧版 75 项离线测试通过；`powershell -ExecutionPolicy Bypass -File scripts/build.ps1 -Task test` 的 Godot 资源导入与 6 个无头脚本通过；`game/` 跟踪文件无变化。
- 说明：将完整 Expo 源码、锁文件、配置、测试及历史说明打成最高压缩级别的单个 RAR；Godot 保持展开开发，默认验证与发布不再依赖 Expo。

### T-037 四标签一体化外壳、全模块交互深化与 CI 清理同步（12-02 / 12-03）

- 状态：done
- 目标分支：`inotfrk-Fairy-pc-coach-mobile`
- 优先级：P0
- 依赖：T-036
- 涉及文件：`apps/pc-coach-mobile/App.tsx`、`apps/pc-coach-mobile/src/{theme/cartoonTokens,domain/*,three/*,ai/deepseekCoach}.ts`、`apps/pc-coach-mobile/src/components/{Cartoon3DStage,CartoonCard,MascotBanner,CoachModal,InventorDrawer}.tsx`、`apps/pc-coach-mobile/src/hooks/useKeyboardNav.ts`、`apps/pc-coach-mobile/src/screens/*.tsx`、`apps/pc-coach-mobile/tests/*.test.ts`、`.github/workflows/release.yml`、`.github/agents/project-designer.agent.md`、`README*.md`、`TODO.md`、`docs/handover.md`、`docs/competition/*.md`
- 验收：`npm run typecheck` 及 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` / `bash scripts/build.sh test` 全绿（11 个离线测试套件），零 `sk-` 密钥泄露；物理 iPad Expo Go 扫码与在线 DeepSeek HTTP 响应待真机实测。
- 说明：
  - **统一 4 标签外壳与全局能力**：收敛为 `学习中心` / `硬 · 硬件`（`基础四课` ⇄ `3渲2 装机工坊`）/ `软 · 软件` / `编 · 伪代码` 四标签，加入 Finder 风格面包屑 + `Back` 返回 + 圆形步骤徽标、右侧可折叠步骤抽屉，以及全局 `黑白模式`、`音效开/关`、`护眼降动效` 与键盘导航；
  - **`01` 硬件与 3渲2 装机深化**：新增 2D 虚拟发明家/人物讲解抽屉（`InventorDrawer`）、`🏷️ 标签` 覆盖层、`💥 爆炸图` 分步拆解 + 舞台底部进度条 + `💡 提示` 灯泡、`学习模式 / 练习模式`、`🚨 实时报错` 红色报警环与静音受控 WebAudio 提示音、PS5 背面翻转交接与非阻断式 USB-A/C 辨识、保养滑动+点击双交互；
  - **`02` 软件修复 6 案例**：在案例 A（桌面可视+回收站）/ B（可视主机+电源+U盘）/ C（WPS 工具栏+触屏插入条）基础上补齐案例 D（多系统 Windows/Android/iOS）、E（黑白高对比模式）与 F（正版/盗版下载甄别）；
  - **`03` 平台治理与 `04` 伪代码深化**：补齐 `PLATFORM_MODULE_ADAPTERS`、`PI7` 生命周期异常/重试与 `PI9` `PLATFORM_MOCK_PROBES`（隔离 `测试数据`）；伪代码工作区补齐单文件 `代码未变化` 提示、脏修改重置确认、无碰撞重命名/删除、纯 AST Python/JS 转译预览与 `Ctrl/Cmd+Enter` / `Esc` 快捷键；
  - **CI 与文档清理**：将 `.github/workflows/release.yml` 占位测试替换为 Node 24 + `npm ci` + `scripts/build.sh test`，同步清理 `.github/agents/project-designer.agent.md` 过时引用并对齐全套竞赛/交接文档。

### T-036 四合一统一软件整合与冗余桌面目录清理（`apps/pc-coach-mobile`）

- 状态：done
- 目标分支：`inotfrk-Fairy-pc-coach-mobile`
- 优先级：P0
- 依赖：T-035
- 涉及文件：`apps/pc-coach-mobile/src/domain/{platformRegistry,softwareCourse,pseudocodeEngine}.ts`、`apps/pc-coach-mobile/src/screens/{PlatformHubScreen,SoftwareCourseScreen,PseudocodeLabScreen,PreCourseScreen,ProStudioScreen}.tsx`、`apps/pc-coach-mobile/App.tsx`、`apps/pc-coach-mobile/tests/{platformRegistry,softwareCourse,pseudocodeEngine}.test.ts`、`scripts/build.{ps1,sh}`、`AGENTS.md` §4、`README*.md`、`docs/`（并移除冗余旧目录 `apps/hardware-course` 与 `apps/pc-builder`）
- 验收：`npm run typecheck`、`expo config --type public` 及 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 全绿，零密钥泄露。
- 说明：将 `WPSDrive\AI马拉松` 文档中的 `01` 硬件与 3渲2 装机、`02` 软件课程与系统修复模拟、`03` 交互学习平台与运行框架、`04` 伪代码运行工具全部整合进单一 iPad Expo Go 应用 `apps/pc-coach-mobile`，删除多余桌面独立模块目录。

### T-035 AIY 27 高中专业组 Expo Go / iPad 跨平台装机教学原型（`apps/pc-coach-mobile`）

- 状态：done
- 目标分支：`inotfrk-Fairy-pc-coach-mobile`
- 优先级：P0
- 依赖：T-033、T-034
- 涉及文件：`apps/pc-coach-mobile/`、`AGENTS.md` §4、`scripts/build.{ps1,sh}`、`README*.md`、`docs/handover.md`、`docs/competition/*.md`
- 验收：`npm run typecheck` 与 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 全绿；物理 iPad Expo Go 真机扫码待现场实测。
- 说明：
  - 落地初级组 4 环节交互状态机（`intro` / `connect` / `care` / `build`，严格动手通关、零跳过）；
  - 落地专业组双进阶：**Pro Build & Compatibility Studio** + **DeepSeek V4.1 flash AI 教练**；
  - 实现**「三渲二」卡通 3D 渲染与丝滑点按翻转机箱**与新手友好卡通 UI。

### T-034 硬件认知与装机练习（四环节模拟课）

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-physics`
- 优先级：P1
- 依赖：无
- 涉及文件：`apps/hardware-course/`（`main.js`、`module.json`、`package.json`、`scripts/{build,start}.mjs`、`src/{index.html,styles.css,course.js,app.js,toon.js,diorama.js,visual.js}`、`tests/{course,visual}.test.js`、`README.md`）
- 验收：`cd apps/hardware-course && node --test tests/*.test.js` 19 项全绿；浏览器 `?selftest=1` 输出 `COURSE_PASS (26/26)`；Electron 二进制在离线容器内因 SIGTRAP 未运行桌面窗口。
- 说明：按四环节最小切片实现触屏优先教学，三渲二（`MeshToonMaterial` + 4 阶贴图 + 反向描边 + 正交相机）驱动四间房间。

### T-033 装机模拟器：真实布局 + 硅脂 + 拖拽对准 + 物理 + 装错后果

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-render-opt`
- 优先级：P1
- 依赖：T-032
- 涉及文件：`apps/pc-builder/src/{layout,models,scene,app,paste,physics,assembly,tutorial}.js`、`tests/*.test.js`、`README.md`
- 验收：`apps/pc-builder` 纯逻辑离线单测 35/35 通过；安装 `three` 后完整单测 74/74 通过；浏览器 `?selftest=1` 通过。
- 说明：真实 O11D EVO 尺寸、自由摆放、硅脂涂抹覆盖率与热阻模型、重力碰撞掉落、六步硅脂教程与开机自检。

### T-032 3D 装机模拟器 demo（Electron + Three.js 模块）

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-pcbuilder`
- 优先级：P1
- 依赖：无
- 涉及文件：`apps/pc-builder/`
- 验收：离线单测与首帧像素探针通过。
- 说明：8 类部件目录、厂商筛选、兼容性检查与游戏/生产力双评分。

### T-030 每周一自动存档分支 archive/<日期>

- 状态：done
- 目标分支：`inotfrk-Fairy-Main`
- 优先级：P1
- 依赖：无
- 涉及文件：`.github/workflows/weekly-archive.yml`、`scripts/github-rulesets.ps1`、`AGENTS.md`（第 9 节）、`.github/copilot-instructions.md`、`.agents/branch-registry.md`
- 验收：workflow 与 ruleset 生效。
- 说明：每周一北京时间 06:00 从 `master` 切快照分支 `archive/<日期>` 并生成 `ARCHIVE.md`。

### T-005 仓库整体从 Gitee 迁到 GitHub / T-002 ~ T-004 / T-000

- 状态：done
- 目标分支：`inotfrk-Fairy-Main`
- 优先级：P0
- 依赖：无
- 涉及文件：`AGENTS.md`、`.github/workflows/release.yml`、`scripts/{release.ps1,release.sh,github-rulesets.ps1}`、`NOTE.md`
- 验收：GitHub 三层分支流、Rulesets 与发布流程已闭合。
- 说明：早期协作规则、仓库迁移与自动发布基础设施已完成（详细记录见 git 历史）。

---

## 已归档 / 已取代（历史 Qt6 & StudyApp / worldsim 任务）

> 说明：C++/Qt StudyApp、`server/`、`worldsim/` 与早期独立桌面原型 `apps/hardware-course` / `apps/pc-builder` 已先后归档于 git 历史中；以下历史条目统一归档标记为 `done`（已由当前一体化 iPad 应用 `apps/pc-coach-mobile` 全面整合取代），不再作为待领取任务执行。

### T-011 / T-012 / T-013 / T-014 / T-015 ~ T-029 历史 StudyApp（Qt 6）与 Node 服务端任务（已归档）

- 状态：done
- 目标分支：`inotfrk-Fairy-qt-design`（历史归档）
- 优先级：P2
- 依赖：无
- 涉及文件：历史 `src/ui/`、`server/`、`CMakeLists.txt`、`Dockerfile`（已于 2026-11-18 清空，见 git 历史）
- 验收：历史 `scripts/build.ps1` 中残留的 Qt 6 / CMake / `infinite-tokens.exe` 入口已由 `T-035` 清理并替换为 Node 24 跨平台验证管线。
- 说明：【已归档 / 已取代】原计划针对 StudyApp 的多主题、背单词、作业切题、生词本、账号同步与 Qt 6 构建，现已全面转向 AIY 27 装机教学系列模块。如需回溯源码，请用 `git log --all --oneline` 检视历史提交。

### T-031 AI 历史沙盘 MVP：多 agent 通信与记忆骨架（已归档）

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-worldsim`（历史归档）
- 优先级：P2
- 依赖：无
- 涉及文件：历史 `worldsim/`、`examples/mvp_demo.py`、`tests/test_worldsim.py`、`docs/worldsim-mvp.md`（已于 2026-11-25 清空）
- 验收：历史原型已归档在 git 历史中。
- 说明：【已归档 / 已取代】2026-11-25 随仓库清理移除，代码留存于 git 历史。
