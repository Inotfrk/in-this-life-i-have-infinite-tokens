# 复用审计（REUSE_AUDIT）

> Expo 源码已封存于 [RAR 归档](../archive/README.md)。本文中的旧源码路径是解压后包内的参考路径，Godot 开发与验证不需要恢复 Expo。

> 审计基线：`github/master` @ `52aa4e0`。范围：(a) `apps/pc-coach-mobile`（Expo/React Native 原型）、`docs/competition/*`、`docs/handover.md`；(b) 远端分支 `github/lihaoyuan114-FedoraChan-godot` 的 `game/`（Godot 4.6 客户端）与 `docs/tech-stack-godot.md`、`docs/godot-app-migration.md`；(c) 未合并工作。
> 文中使用审计时的路径；Expo 原型源码已移至[归档目录](../archive/README.md)。
> 方式：只用 `git ls-tree` / `git show` 只读查看，未 checkout、未合并。

## 0. 结论先行

1. **Expo 原型的 UI / 版式 / 视觉全部不复用。** 用户判断「前一个 AI 做得丑，不好就重写」成立（理由见第 2 节）。
2. **纯逻辑当作"规格"移植**到 Godot 4.6 GDScript：课程状态机、兼容规则、伪代码解释器设计、DeepSeek 教练的限频/缓存/兜底、测试用例。移植的是**行为与用例**，不是 TS 代码本身。
3. **Godot 分支 `lihaoyuan114-FedoraChan-godot` 是目前唯一真实的 Godot 4.6 代码**，其核心层（`core/*`、shader、`pc_compat`、`store`）质量可用，应优先"改造复用"，而不是从零写。
4. 其余为未合并/存档内容，**归档保留，不进入新客户端**。

## 1. 未合并工作（(c)）

| 范围 | 结果 |
| --- | --- |
| `git log github/master..inotfrk-Fairy-software-course` | 0 条（已并入 master 或无独有提交） |
| `git log github/master..github/inotfrk-Fairy-godot` | 5 条：`e89149c`/`9bb8989` 定 Godot 4.6 技术栈并登记 T-032~T-036；`4ad6e27` 建 `game/` 骨架（T-032）；`9138a8d` 合并回 `game/`；另有一条与本项目无关的 IGCSE 物理讲义提交（`2be5696`） |

> 注：已分别执行两条 `git log` 核实：`inotfrk-Fairy-software-course` 无独有提交（0 条），上述 5 条全部归属 `github/inotfrk-Fairy-godot`；其中 IGCSE 物理讲义提交（`2be5696`）与本项目无关，**不要带入**。

## 2. 为什么 Expo UI 被否决

具体理由（来自读代码，而非只看文件名）：

- **渲染路径是 WebView 里塞 HTML**：`src/three/toonSceneHtml.ts`（965 行）把整套 three.js 场景拼成字符串注入 WebView。无法热调试、无类型、无法与 RN 原生手势稳定协作，iPad 上性能和输入延迟都不可控；视觉（卡通描边/分色）只能靠字符串里的 shader。
- **UI 是"卡片堆叠"**：`CartoonCard`/`MascotBanner`/`PlatformHubScreen`（415 行）以通用卡片+吉祥物横幅为主，缺少"装机＝在 3D 机箱里拖拽零件"的核心交互，更像文档列表而非产品。
- **三维与课程耦合在屏幕组件里**：各 `*Screen.tsx` 同时承担状态、布局、动画，难以单测，也与 Godot 的场景树模型不对应，移植时只能重写。
- **API Key 暴露在客户端**：`deepseekCoach.ts` 读取 `EXPO_PUBLIC_DEEPSEEK_API_KEY`——`EXPO_PUBLIC_` 前缀会被打进前端包体，**任何用户可提取**。新实现按 [PROJECT_DESCRIPTION.md](PROJECT_DESCRIPTION.md) `AI-10` 与 [GODOT_4_6_DETAILED_PLAN.md](GODOT_4_6_DETAILED_PLAN.md) §4.6.1 执行：开发与个人真机演示阶段仅从 `user://ai_config.json` 或环境变量 `DEEPSEEK_API_KEY` 读取（永不提交仓库、永不打进导出包、日志脱敏）；面向外部用户公开分发时切换为后端代理模式（`mode = "proxy"`），客户端不持有密钥。
- **技术栈与既定方向冲突**：技术栈决议已定 Godot 4.6 为唯一客户端（见远端分支 `github/lihaoyuan114-FedoraChan-godot:docs/tech-stack-godot.md`），继续维护 Expo 会造成双栈。

被保留的是**无 UI 依赖的纯逻辑**：它们有测试、边界清楚，适合作为规格。

## 3. 文件级复用矩阵

判定：**直接复用** / **改造复用**（移植为 GDScript） / **推倒重写** / **归档保留**。

### 3.1 `apps/pc-coach-mobile`（Expo）

| 文件 | 行数 | 判定 | 说明 |
| --- | --- | --- | --- |
| `App.tsx`、`app.json`、`babel.config.js`、`tsconfig.json`、`package*.json` | – | 归档保留 | 仅 Expo 工程配置，Godot 不用 |
| `src/screens/*.tsx`（5 个） | 约 400/个 | 推倒重写 | UI 与状态耦合；改用 Godot Control 场景 |
| `src/components/*.tsx`（4 个） | – | 推倒重写 | RN 卡片组件；用 `ui_kit.gd` 重做 |
| `src/theme/cartoonTokens.ts` | – | 改造复用 | 仅取色板/圆角/间距数值，转成 `Theme` 资源 |
| `src/three/toonSceneHtml.ts` | 965 | 推倒重写 | 以 `shaders/toon_ramp.gdshader` + `outline.gdshader` 替代 |
| `src/three/caseFlip.ts` | – | 改造复用 | 机箱翻转/开盖的动画参数与判定，作为规格 |
| `src/domain/courseMachine.ts` | 740 | 改造复用 | 课程状态机（阶段、迁移、非法迁移防护）→ GDScript `RefCounted` |
| `src/domain/softwareCourse.ts` | 871 | 改造复用 | 软件课内容与流程；数据转 JSON/`Resource`，逻辑移植 |
| `src/domain/pseudocodeEngine.ts` | 1204 | 改造复用（只取设计） | 解释器的词法/求值/步数上限/沙箱约束；**按设计重写**为 GDScript，用例逐条搬 |
| `src/domain/catalog.ts` | 758 | 改造复用 | 部件目录数据与兼容规则；与 Godot 分支 `pc_catalog.gd`（634 行）**对比后合并**，以后者为底 |
| `src/domain/proStudio.ts` | 920 | 改造复用（低优先） | 进阶工作室逻辑；P2，先不做 |
| `src/domain/platformRegistry.ts` | 641 | 归档保留 | 多平台注册表，Godot 单客户端用不到；仅参考概念 |
| `src/ai/deepseekCoach.ts` | 456 | 改造复用（设计）+ 改架构 | 保留：限频 12/min、会话上限 40、`max_tokens` 220、8s 超时、10min 缓存、100 条上限、离线兜底与任务边界。改变：废弃 `EXPO_PUBLIC_*` 打包方式，对齐 `AI-10` 与 `GODOT_4_6_DETAILED_PLAN.md` §4.6.1——本地开发/个人真机演示走 `user://ai_config.json` 或环境变量 `DEEPSEEK_API_KEY`（绝不提交/不打包），公开对外分发切换后端代理（`mode = "proxy"`） |
| `tests/*.test.ts`（10 个） | – | 改造复用 | 作为验收用例逐条转成 GDScript 自测（`selftest.gd` 风格）；`expoConfig`/`toonSceneHtml` 两个随 Expo 归档 |

### 3.2 文档

| 文件 | 判定 | 说明 |
| --- | --- | --- |
| `docs/competition/*`（评分标准、iPad 展会指南、演讲稿、流程卡、专业组提案） | 直接复用 | 与客户端技术栈无关；只需把"Expo"措辞更新为 Godot（后续任务） |
| `docs/handover.md` | 改造复用 | 保留流程，补充 Godot 路线 |

### 3.3 `github/lihaoyuan114-FedoraChan-godot` 的 `game/`

| 文件 | 判定 | 说明 |
| --- | --- | --- |
| `project.godot`、`export_presets.cfg`、`icon.svg` | 改造复用 | 配置合理（Forward Plus、1024×768、autoload `Router`/`Store`）。**iPadOS 目标需改用 `mobile` 渲染器 + `metal` 驱动**（对齐 [GODOT_4_6_DETAILED_PLAN.md](GODOT_4_6_DETAILED_PLAN.md) §1.1）并实测；`export_presets.cfg` 内签名项需自填 |
| `shaders/toon_ramp.gdshader` | 直接复用 | 量化 N·L + 边缘光；已规避 `AMBIENT_LIGHT`（用 EMISSION 垫底）。仅需在目标渲染器上实测 |
| `shaders/outline.gdshader` | 直接复用 | 描边；同上需实机验证 |
| `scripts/core/store.gd` | 直接复用 | 小 JSON 存档于 `user://state/`；写失败不抛异常 |
| `scripts/core/router.gd` | 直接复用 | 场景路由 autoload |
| `scripts/core/toon.gd`、`mesh_kit.gd`、`orbit_camera.gd`、`ui_kit.gd` | 直接复用（评审后） | 程序化网格与轨道相机、UI 工具；iPad 触控手势（捏合/双指）需补 |
| `scripts/pc_builder/pc_compat.gd` | 直接复用 | 插槽/内存类型/显卡长度/散热高度/功率检查，错误码清晰；应与 TS 版 `catalog.ts` 规则逐条对账 |
| `scripts/pc_builder/pc_catalog.gd`（634）、`pc_models.gd`、`pc_layout.gd`、`pc_assembly.gd`、`pc_perf.gd`、`pc_physics.gd`、`pc_paste.gd`、`pc_scene.gd`、`pc_tutorial.gd`、`pc_builder.gd` | 改造复用 | 装机核心。需要：与课程状态机对接、触控拖拽、按 iPad 性能预算裁剪 |
| `scripts/hardware_course/hc_*.gd`（world 415 行等） | 改造复用 | 硬件课场景；与 `courseMachine` 规格对齐，补课程进度存档 |
| `scripts/hardware_course/selftest.gd`、`pc_builder/selftest.gd`、`tests/model_budget.gd`、`tests/smoke_scenes.gd` | 直接复用 | 无头自测与模型预算；纳入验证命令 |
| `scripts/tools/capture.gd` | 归档保留 | 截图工具；无头不能截图，需有显示环境 |
| `scripts/app/home.gd`、`skeleton.gd`、`scenes/app/*` | 改造复用 | 骨架首页；视觉需按新设计重做 |
| `docs/tech-stack-godot.md`、`docs/godot-app-migration.md`（仅存于该远端分支） | 直接复用 | 技术栈决议与迁移说明，作为计划基线（只读参考） |
| 该远端分支遗留的旧设计文档（Qt/世界模拟/AI 协议/旧服务端/旧 UI 设计等，**仅存于 `github/lihaoyuan114-FedoraChan-godot`，`master` 已删除**） | 归档保留 | 历史遗留文档，遵守 `AGENTS.md` 第 4.4 节，不再于当前 `master` 文档中引用或迁回 |

### 3.4 无关内容

| 内容 | 判定 |
| --- | --- |
| IGCSE 物理讲义（`2be5696`） | 归档保留（不并入客户端工作） |

## 4. Godot 4.6 坑位清单

1. **导入顺序**：新工程/新资源首次运行前先 `godot --headless --path game --import`，再跑脚本或 `--quit`；否则 `class_name`、`.import` 资源缺失导致自测误报。
2. **spatial shader 没有 `AMBIENT_LIGHT`**（fragment 中写它会 "Unknown identifier"）；用 `EMISSION` 补底光（现有 toon shader 已如此）。
3. **iOS 只用 GDScript，禁用 C#**：Godot 4 的 C# 在 iOS 上仍属实验性（experimental），且项目技术栈决议（`github/lihaoyuan114-FedoraChan-godot:docs/tech-stack-godot.md`）与 [GODOT_4_6_DETAILED_PLAN.md](GODOT_4_6_DETAILED_PLAN.md) §1.1 明确禁止 C# 与 GDExtension；所有逻辑统一写纯 GDScript。
4. **不要手改 `uid://`**：由编辑器生成；手改会使引用断裂。冲突时重新导入，不要手工合并 uid。
5. **主场景不得调用 `get_tree().quit()`**：自测脚本才可退出，否则 App 启动即闪退。
6. **无头模式不能截图**（无渲染后端）：视觉验收需带显示的环境。
7. **iOS 导出需要 macOS + Xcode**（及签名证书）；Windows 只能导出 Xcode 工程前的准备/Android。
8. 渲染器：Forward Plus 开销较高，不适合 iPad 散热/续航与老机型稳 60 FPS；iPadOS 目标统一使用 **`mobile` 渲染器 + `metal` 驱动**（对齐 [GODOT_4_6_DETAILED_PLAN.md](GODOT_4_6_DETAILED_PLAN.md) §1.1），并需实测 `toon_ramp` + `outline` 描边 shader 的观感一致性与性能开销。
9. 触控：`InputEventScreenTouch/Drag` 与鼠标模拟并存，轨道相机要处理双指缩放。
10. `user://` 存档在 iOS 沙盒内；不要写 `res://`。

## 5. 验证声明（诚实说明）

- **已做**：`git fetch`、`ls-tree`、`git show` 读取并阅读了 `project.godot`、`pc_compat.gd`、`store.gd`、`toon_ramp.gdshader` 的前约 45 行、`deepseekCoach.ts` 前 60 行及 `github/lihaoyuan114-FedoraChan-godot:docs/tech-stack-godot.md` 关键条款；统计了主要文件行数；分别执行了两条 `git log` 核实未合并提交归属。
- **未做**：**没有运行 Godot**（未 `--import`、未跑自测、未导出），也**没有运行 Expo 的 `npm test`**。因此"直接复用"的含义是"代码阅读后判断可用，仍需在 Godot 4.6 中跑通自测"，不代表已验证通过。
- **读得不全**：`pseudocodeEngine.ts`、`courseMachine.ts`、`catalog.ts`、`hc_*.gd`、`pc_*.gd`（除 `pc_compat.gd` 开头）仅看了文件规模与命名，其"改造复用"判定是估计，进入实现前需逐文件细读。
