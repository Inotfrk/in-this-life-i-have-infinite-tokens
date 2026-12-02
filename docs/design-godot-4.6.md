# Godot 4.6 架构规范

本文件是本仓库**唯一**的客户端 / UI 技术栈规范。自 2026-12-02 起，所有写进仓库的实现必须使用
Godot 4.6；违反本文件的改动必须打回，除非同一个 PR 先修改本文件并写明理由。

## 1. 版本与语言

- 引擎：**Godot 4.6 stable，Standard 版（非 .NET）**。禁止使用 4.5 / 4.7 / nightly / 第三方分支构建发布产物。
- 语言：**GDScript 4，全部静态类型**。函数参数、返回值、成员变量都必须写类型；
  只有存档 / JSON / 资源序列化边界允许 `Variant`。
- **禁止** C#、GDExtension、C++ 模块或任何原生插件，除非单独评审并在本文件登记。
  理由：当前只需要数据与 UI，原生扩展会引入第二套构建链。
- 不使用 `@tool` 脚本承载业务逻辑；编辑器工具脚本放 `addons/` 并单独说明用途。

## 2. 渲染与平台

- 渲染器统一用 **Mobile**（`renderer/rendering_method="mobile"`），桌面和 iPad 同一套，
  保证「Windows 上看到的就是 iPad 上看到的」。iPad 走 Metal，Windows 走 D3D12 / Vulkan。
- **禁止**为了桌面效果临时切 Forward+：一旦桌面与 iPad 渲染器不同，观感就会分叉，
  这正是本项目要避免的事；确需 Forward+ 必须单独评审并在本文件登记。
- 基准分辨率按 **iPad 的 4:3**（如 1024×768），拉伸模式 `canvas_items`；UI 一律使用 `Control` 体系。
- **TODO**：T-032 建骨架时 `project.godot` 写的是 `forward_plus` + 1280×720，与本条不一致，
  收尾时必须改成 `mobile` + 1024×768；改完在编辑器里重开一次工程确认。
- **禁止**把依赖特定 GPU 的着色器 / 后处理当作骨架能跑的前提条件。

## 3. 工程根与目录

工程根固定为 `godot/`（尚未创建，见 TODO.md T-032），仓库根不直接放 Godot 工程文件：

```text
godot/
  project.godot          # 工程入口，config_version=5
  icon.svg               # 工程图标
  autoload/              # 全局服务：EventBus / GameState / SaveSystem / Config
  core/                  # 纯逻辑：不依赖 Node，可在 headless 下单测
  scenes/<feature>/      # 每个功能一个目录，<name>.tscn + 同名 <name>.gd
  resources/             # 自定义 Resource（.tres）：角色档案、数值、剧本数据
  assets/                # 美术 / 音频 / 字体等原始素材
  shaders/               # .gdshader：3渲2 的 toon / outline
  tests/                 # headless 测试脚本
  addons/                # 第三方插件（必须写许可证）
  export_presets.cfg     # 导出预设，入库；不含密钥
  build/                 # 导出产物，gitignore，不入库
```

- `scenes/` 下**必须**按 feature 建子目录，**禁止**把场景平铺在 `scenes/` 根。
- `core/` 与 `resources/` 的脚本**禁止** `preload` / `load` `res://scenes/` 下的任何东西。
- `assets/` 只放原始素材；**禁止**把 `.tres` 数据塞进 `assets/`。

## 4. 分层与依赖方向（硬性）

依赖方向**只能向下**：

```text
scenes/  ──▶  autoload/  ──▶  core/
```

- `scenes/`：`Node` / `Control`，负责界面、输入、动画；可以调用 autoload 与 core。
- `autoload/`：常驻全局服务，负责编排、跨场景通信、存档入口；可以调用 core，**禁止**被 core 引用。
- `core/`：纯逻辑与数据模型，基类只能是 `RefCounted` / `Resource`（不继承 `Node`），必须可单测。
- **禁止** `core/` 反向引用 `autoload/` 或 `scenes/`。
- **禁止** `core/` 使用 `get_tree()`、`get_node()`、`Node`、`Control`、`Input`、`Viewport`、
  `Engine.get_main_loop()` 这类表现层 / 宿主 API；需要时间、随机数、网络时从外部注入接口。
- 这样 `core/` 可以在 `godot --headless` 下不建场景直接单测，也方便以后整体替换 UI。

## 5. 场景组织与跨场景通信

- 场景**必须**一个 `.tscn` 对应一个同名 `.gd`，脚本挂在根节点；
  例如 `scenes/main/main.tscn` + `scenes/main/main.gd`。
- **禁止**用 `get_node("../../")`、`get_node("/root/...")` 跨场景取节点或调用对方私有方法。
- 跨场景通信只允许两种方式：
  1. **EventBus 信号**：`message_sent` / `world_event` / `agent_added` / `round_advanced` 这类广播；
  2. **GameState 的公开方法**：如 `new_world()` / `advance_round()` / `to_dict()`。
- 场景内部可以用 `@onready` / `%UniqueName` 取自己的子节点；子节点**禁止**反向持有父场景并越权修改。
- `autoload/` 只放真正的全局服务：`EventBus`、`GameState`、`SaveSystem`、`Config`。
  新增 autoload 必须先改本文件；**禁止**把业务角色、业务场景塞进 autoload。
- EventBus **只声明信号**，不写业务逻辑、不缓存状态。

## 6. 命名与代码风格

- 文件 / 目录：`snake_case`（`main.gd`、`agent_manager.gd`、`scenes/main/`）。
- `class_name`：`PascalCase`（`AgentManager`、`MemoryStore`），全仓库必须唯一。
- 变量 / 函数：`snake_case`；私有成员 / 方法用 `_` 前缀（`_log_view`、`_on_message_sent`）。
- 常量：`UPPER_SNAKE_CASE`（`DEFAULT_LIMIT`、`DEMO_PROFILES_PATH`）。
- 信号：**过去式**，表示已经发生的事（`message_sent`、`round_advanced`、`agent_added`）。
- 缩进：**Tab**，禁止空格缩进混用；编码：**UTF-8 无 BOM**；换行策略交给 `.gitattributes`。
- 所有函数参数、返回值、成员变量**必须**写静态类型；容器也写元素类型（`Array[Dictionary]`）。
- 公开 API 写 `##` 文档注释；注释用中文，术语保留英文原名。

## 7. 数据驱动

- 角色档案、初始数值、剧本 / 事件表等内容数据**必须**做成自定义 `Resource`（`.tres`），放在 `resources/`。
- **禁止**把角色档案、初始数值、平衡参数写死在 `.gd` 里；脚本只负责加载、校验与组合。
- 运行时动态生成的数据（记忆、世界日志）留在内存 / 存档，**禁止**写回 `resources/`。
- `Resource` 字段用 `@export` 暴露，字段命名与 `.tres` 保持一致；schema 变化要同步改本文件并补迁移逻辑。

## 8. 存档与版本迁移

- 存档统一用 `SaveData extends Resource`，**必须**带 `version: int`。
- 路径固定为 `user://saves/slot_<n>.tres`（`n` 从 1 开始），用 `ResourceSaver.save()` 写、`load()` 读。
- 读档流程：先读 `version`，再按需走迁移链 `_migrate_v1_to_v2()` …；迁移后的数据才交给 GameState。
- 遇到比当前版本更高的存档：**必须**拒绝加载并报错，**禁止**静默丢字段或强行套用旧 schema。
- 存档里**禁止**写本机绝对路径、密钥、令牌或任何凭据。

## 9. 线程、网络与 AI

- 网络 / 模型请求**禁止**阻塞主线程。用 `WorkerThreadPool` 或 `HTTPRequest` + `await`；
  主线程**禁止** `Semaphore.wait()`、`Thread.wait_to_finish()` 这类阻塞等待。
- 工作线程**禁止**直接操作 `Node` / `Control` / 场景树；结果必须 `call_deferred()` 回主线程。
- 每个 Agent 一条队列（`Mutex` + `Array` + `Semaphore`），保证同一角色串行处理消息，
  沿用 `worldsim/` 的「单实例串行」语义；**禁止**多个角色共享一条队列。
- 共享状态用 `Mutex` 保护；**禁止**在持锁时调用可能回调上层的函数，避免死锁。
- 模型返回的数值变化必须先校验（只作用于已有键、截断 0~100、单条变化限幅），再写进 `Agent`。

## 10. 测试

- 统一入口：

  ```bash
  godot --headless --path godot --script res://tests/run_tests.gd
  ```

  退出码非 0 即失败。Windows 侧计划补 `scripts/verify-godot.ps1`（见 TODO.md T-032）：
  优先读 `GODOT_BIN`，否则从 PATH 找 `godot`；脚本落地前直接敲上面的命令。
- 测试只断言 `core/` 与 `autoload/` 的纯逻辑；需要真实渲染 / 输入的用例另行登记，不算骨架验收。
- 测试必须离线、确定性：不联网、不读本机绝对路径、不依赖系统当前时间。
- 没装 Godot 的机器**只能**写代码和做静态检查，**不许**宣称测试已通过；PR 里要写清「未验证」。

## 11. 导出与产物

- `godot/export_presets.cfg` **必须**入库，但**禁止**包含密钥、签名密码、公证凭据。
- 导出产物统一写 `godot/build/`，该目录已在 `.gitignore` 中，**禁止**入库。
- 发布版本只能从 `master` 的标签构建；第三层分支可以本地导出验证，但不发版。

## 12. 与 Python 参考实现的关系

`worldsim/` 是**参考实现 + 离线验证**，不是交付物，也不是第二套 UI。Godot 侧以它为准迁移语义：

| Python（worldsim/） | Godot（godot/） | 说明 |
| --- | --- | --- |
| `message.py` 的 `Message` | `core/message.gd` | 谁、对谁、正文、议题、可信度、立场、深度 |
| `memory.py` 的 `MemoryStore` | `core/memory_store.gd` | 见闻 + 对他人印象（往来次数） |
| `agent.py` 的 `Agent` | `core/agent.gd` | 档案 + 0~100 数值 + 私有记忆 |
| `manager.py` 的 `AgentManager` | `core/agent_manager.gd` | 注册表、路由、轮次、世界事件、快照 |
| `social.py` 的 DeGroot 趋势 | `core/trend.gd` | 每 topic 的触达 / 消息数 / 平均立场 / 分歧度 |

- **行为不一致时以 Python 的离线测试为准**：先修 Python 测试，再让 GDScript 对齐；不允许只改一边。
- 改 `worldsim/` 仍要跑 `python3 -m unittest discover -s tests`（需要 Python 3.10+）。
- `worldsim/` **禁止**引用 Godot 工程；`godot/` 也**禁止** import Python 实现；两边只共享语义与测试用例。

## 13. 变更流程

- 所有新实现**只能**落在 `godot/` 下，并按第 4 节分层。
- **禁止**在仓库根新增散落脚本；工具脚本放 `scripts/`，Godot 专用工具放 `godot/`。
- **禁止**引入第二套 UI / 构建 / 渲染体系（C++/Qt、Node、Web、Unity 等）。
- 第三方插件**必须**放 `godot/addons/`，PR 描述里写清来源、版本、许可证；许可证不兼容的禁止引入。
- 破坏架构的改动（新增 autoload、跨层依赖、换渲染器、引入原生扩展）**必须**先在同一个 PR 里改本文件，
  再改代码；否则评审直接打回。
- 本文件与 [AGENTS.md](../AGENTS.md) 第 4.1 节冲突时，以本文件为准，并同步修正 AGENTS.md。

## 14. 选型背景（为什么不是 Unity / Flutter / 网页壳）

| 方案 | 为什么没选 |
| --- | --- |
| **Unity** | 场景 / 预制体是二进制，多人协作只能靠 LFS 锁；本仓库 6 人共用 git，一个人锁住场景别人就动不了，合并直接卡死 |
| **Flutter** | 全文本、跨端像素一致，但 3D 引擎（flutter_scene）太年轻，撑不起 3渲2 主体 |
| **网页壳（Capacitor + three.js）** | 一致性最好，但「网页手感」重、3D 上限低，而且引入第二套前端构建链，违反第 13 节 |
| **原生 SwiftUI** | 只能在 Mac 上开发，与「Windows 是唯一日常开发平台」直接冲突 |

Godot 正好卡在中间：场景是**文本 `.tscn`**（可合并、不用锁）、引擎自绘（桌面与 iPad 一致）、
免费、`--headless` 原生支持（Docker 友好）。

## 15. 三段流：Windows 开发 → Docker 回归 → Mac 出包

**硬边界**：iOS 包只能在 macOS + Xcode 上产出（Apple 限制），Docker 是 Linux 内核，跑不了 Xcode。
所以流程固定为三段，任何凭证 / 技巧都不要绕：

```text
Windows（日常）        Docker（回归）              Mac（里程碑 / 上线）
编辑器 + 导出 Windows 包 → headless 单测 / 校验 → Godot 导出 Xcode 工程 → 签名 → Archive → TestFlight
```

- **Windows**：编辑器里 F5 跑；给非技术同事的验收用**导出的 Windows 独立包**（双击即用，不装编辑器）。
  画面按 iPad 的 4:3 机位看，别只按宽屏调 UI。
- **Docker**：只做「工程能加载、脚本不报错、`core/` 单测通过」，**不做画面验收**（无头渲染不可靠）。

  ```yaml
  services:
    test:
      image: barichello/godot-ci:4.6
      working_dir: /project
      volumes: ["..:/project"]
      command: godot --headless --path godot --script res://tests/run_tests.gd
  ```

- **Mac**：只在版本里程碑 / 上线时占用，按第 16 节 Runbook 走，不参与日常开发。

## 16. Mac 出包 Runbook（里程碑 / 上线）

1. 那台 Mac 装 **Godot 4.6-stable Standard 版**（不装 .NET 版）+ 同版本导出模板 + 当前 Xcode。
2. 拉仓库，打开 `godot/project.godot`，确认编辑器无报错、主场景能打开。
3. `Project → Export → iOS`：Bundle ID / Team ID 填好，导出 Xcode 工程。
4. Xcode 里设签名（Team + 描述文件），真机或模拟器跑一遍冒烟。
5. `Product → Archive` → 上传 TestFlight（**内部测试不需要审核**），分发到 iPad。
6. 出包日志放仓库外的临时目录，**不要提交进仓库**；踩到的新坑回写本节。

## 17. 3渲2 约定

- 卡通渲染的 shader 一律放 `godot/shaders/`（toon 分色、描边分开写），参数用 `@export` 暴露，方便在检查器里调。
- 画面验收**只认有 GPU 的机器**：Windows 上固定机位截图，存 `docs/screenshots/` 作为基线；headless 出图不算验收。
- 3D 资源管线固定 **Blender → glTF 2.0 → Godot**，不要用引擎私有格式做中间层。
- 技术验证顺序：单角色赛璐璐分色 → 描边 → 多角色同屏 → iPad 真机帧率。跳步会返工。

## 18. 本机环境（inotfrk-Fairy 这台 Windows）

```text
D:\Godot\4.6-stable\
  Godot_v4.6-stable_win64.exe          ← 编辑器（portable 模式，目录里有 _sc_ 标记）
  Godot_v4.6-stable_win64_console.exe  ← 带控制台，看报错用这个
  editor_data\export_templates\4.6.stable\  ← 导出模板（含 ios.zip）
```

- portable 模式：配置全在这个目录里，**不要删 `_sc_`**，否则配置会跑回 `%APPDATA%`。
- 其它机器不必同路径，只要版本是 `4.6-stable`；升级要改本文件后全员同步。

> 状态：现行规范（2026-12-02 起）；实现见 godot/。
