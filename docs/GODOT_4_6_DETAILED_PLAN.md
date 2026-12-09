# Godot 4.6 详细工程蓝图：装机小机灵 · PC Coach

> Expo 源码已封存于 [RAR 归档](../archive/README.md)。本文中的旧源码路径是解压后包内的参考路径，Godot 开发与验证不需要恢复 Expo。

> **文档性质**：面向实现阶段的详细工程规格书，当前状态为 **规划中，未实现、未运行、未验证**。文中所有测试命令、验收输出与导出清单均为待执行口径，不得视为「已通过」证据。凡涉及 Windows GPU 视觉、真实 iPad（Metal）导出与触屏实机、DeepSeek 在线请求的结果，在拿到实测证据前一律标注 **未验证**（`PR-09`）。
>
> **目标读者**：弱一些的编码模型（如 DeepSeek）与多 agent 并发协作。第 5 节的每个开发工单（`WP-01` ~ `WP-16`）拥有互斥的文件边界、明确的函数签名、边界条件与无头测试验收命令，模型仅凭本文档 + 指定输入文件即可独立交付；需求不明或受阻时按 [../TODO.md](../TODO.md) 协议标 `blocked`，禁止猜测扩范围。
>
> **已拍板的核心决策（2026-12-03 用户最终确认，与 `PROJECT_DESCRIPTION.md` 一致）**：
> 1. **主赛道锁定（`OP-01` / `OP-02`）**：**AIY 27 高中 Pro 组 · 题目三「AI×社会人文：无碍长大 · 方向一 学业成功」**为唯一主赛道与 ≤8 分钟 Demo 叙事主轴（围绕硬件基础 4 课闭环 + 进阶装机/软件排障/伪代码 + 何时停止使用 AI 与安全求助出口）。
> 2. **Windows 全量测试 → Mac 一键导出即装 iPad（`OP-06`）**：全部日常开发、逻辑单测与 GPU 截图均在本机 Windows 完成；仓库内 `game/export_presets.cfg` 严禁写死 Team ID/证书/Profile，任意 Mac 拉仓后即可在 Godot 4.6 一键导出 Xcode 工程，由用户团队在 Xcode 选定签名团队并直接装入 iPad（实机未测前仍严格标 **未验证**）。
> 3. **「全部讲解」双向触发与全模块覆盖（`OP-03`）**：`硬`（`hw.*`）、`软`（`sw.*`）、`编`（`cd.*`）全部可学对象均配结构化讲解与 100% 离线确定性兜底；支持「先选物体 → 点讲解」与「先点讲解（模块/整机总览）→ 点任意物体实时切换讲解」双向触发，并与通用 AI 对话分离。
>
> **关联文档与一致性基线**：
> - 产品规格与功能编号：[PROJECT_DESCRIPTION.md](PROJECT_DESCRIPTION.md)（权威 ID：`PR-01..12`、`UI-01..34`、`HW-B1..B4`、`HW-S1..S6`、`HW-01..07`、`HW-30..32`、`SW-01..06`、`CD-01..08`、`AI-01..11`、`VS-01..10`、`OP-01..12`、交付物 `D1..D6`）
> - 代码复用审计：[REUSE_AUDIT.md](REUSE_AUDIT.md)（参考分支 `github/lihaoyuan114-FedoraChan-godot` 的 `game/` 与[归档 Expo 原型](../archive/README.md)的纯逻辑规格）
> - 技术栈决议：`git show github/lihaoyuan114-FedoraChan-godot:docs/tech-stack-godot.md`（只读基线）
> - 任务队列与协作规则：[../TODO.md](../TODO.md)、[../AGENTS.md](../AGENTS.md)

---

## 0. 功能编号速查（与 `PROJECT_DESCRIPTION.md` 严格一致）

本蓝图严格沿用 [PROJECT_DESCRIPTION.md](PROJECT_DESCRIPTION.md) 的功能编号，不在代码或工单中另造编号：

| 域 | 编号范围 | 覆盖内容 | 对应工单 |
| --- | --- | --- | --- |
| 产品原则 | `PR-01..12` | 每步动手状态变化、Zero-Skip、禁纯答题/动画通关、错反馈/重试/重置、触屏≥44px、键盘独立路径、纯内存模拟、禁 AI 视频、诚实标未验证、密钥不入库 | 全工单 + `WP-02` + `WP-15` |
| 界面壳与适配 | `UI-01..03`, `UI-10..18`, `UI-20..22`, `UI-30..34` | 首页「软/硬/编」三卡片、Finder 面包屑 + Back、右缘可折叠编号列表 + 灯泡提示、底部 6 格托盘、斜线进度条、发明者气泡层、AI 抽屉、1024×768 与 16:9/安全区、设置页 | `WP-03`, `WP-04` |
| 硬件基础四课 | `HW-B1..HW-B4` | 认识设备/标签/分类箱、线缆连接（PC 翻面 + PS5）、屏幕保养 6 步顺序、入门装机 | `WP-06`, `WP-08` |
| 硬件进阶工作室 | `HW-S1..HW-S6` | 3 种机箱档案（ATX/mATX/ITX）、允许选错的兼容性引擎、硅脂 4 涂法与失效、风道朝向温控、背面 4 项接线、POST 5 级沙盘 | `WP-05`, `WP-06`, `WP-08` |
| 白板 7 项硬件能力 | `HW-01..HW-07` | `1` 虚拟发明家讲解、`2` 自由拖拽/点选无模板装机、`3` 部件名称标签开关、`4` 学习页、`5` AI 讲整台电脑、`6` 实时报错红圈面板、`7` 爆炸图 | `WP-07`, `WP-08`, `WP-09`, `WP-10` |
| 3D 与三渲二 | `HW-30..HW-32`, `VS-01..10` | 机箱正面玻璃 + 0↔π 翻面、倒角低模 + 程序化贴图 + `.glb` 槽位、双主题暖纸/石墨、4 阶 toon、描边玻璃豁免、红圈高亮、动效与温和音频 | `WP-03`, `WP-07`, `WP-09` |
| 软件沙箱 | `SW-01..SW-06` | 黑白模式、Win/iOS/Android 安装卸载 + 删快捷方式陷阱 + 回收站还原、正版查找、快捷键、Win 开机修复（拔干扰 U 盘）、文件保存/WPS/防诈骗/只读终端 | `WP-11`, `WP-12` |
| 伪代码 IDE | `CD-01..CD-08` | 手写词法/语法/白名单解释器、内存虚拟文件≤10、假控制台、中英双语报错 + 行列、触屏符号条、步数/时间上限与停止、防旁路通关、P2 原理动画槽 | `WP-13`, `WP-14` |
| AI 与成本控制 | `AI-01..AI-11` | 发明者讲解/错误解释/装机清单/通用对话、DeepSeek HTTPRequest、缓存、12/min & 40/session 限流、每日预算封顶、8s 超时 + 100% 离线确定性兜底、密钥安全 | `WP-10` |
| 工程与赛事交付 | `D1..D6`, `OP-01..12` | 回归脚本、模型预算检查、固定机位截图、iPad 导出清单、PPT/演示视频/过程卡/AI 协作记录对齐 | `WP-15`, `WP-16` |

---

## 1. 技术栈与工程规范

### 1.1 技术栈硬性决策

| 维度 | 规范 | 说明与约束 |
| --- | --- | --- |
| 引擎版本 | **Godot 4.6-stable（标准版，严禁 .NET 版）** | `project.godot` 的 `config/features` 必须包含 `"4.6"`；导出模板版本严格一致。 |
| 编程语言 | **纯 GDScript**，禁止 C#、禁止 GDExtension | iOS 导出仅稳定支持 GDScript；纯 GDScript 支持离线 `godot --headless` 回归。 |
| 渲染器与驱动 | **iPadOS 目标：`mobile` 渲染器 + Metal 驱动**（`renderer/rendering_method.mobile="mobile"`、`rendering_device/driver.ios="metal"`）；Windows 开发默认 `forward_plus`（`vulkan`），视觉验图阶段须同步用 `--rendering-method mobile` 对照 | 相比 `forward_plus`，`mobile` 渲染器省去集群化高开销通道，更适合 iPad 散热、续航与老机型稳 60 FPS，同时**完整支持**本项目的自定义 4 阶 `toon_ramp` + `outline` + `error_ring` spatial shader。两条管线观感一致性当前为 **未验证**，须经 Windows `mobile` 截图与实机 iPad 截图双重确认（§6.3、§6.4）。 |
| 交付形态与出包流水线 | 最终交付为 **Apple iPad 原生 App（iPadOS `arm64`）**；**Windows 本机全量开发与测试 → Docker 无头回归 → 任意 Mac 拉仓 Godot 4.6 一键导出 Xcode 工程，由用户团队在 Xcode 自签并直接装入 iPad**（`OP-06` 已拍板） | iOS/iPadOS 原生包只能由 macOS + Xcode 产出；日常开发与全量测试在 Windows 完成，签名问题不阻塞开发。仓库内 `export_presets.cfg` 所有个人签名字段留空，详见 §1.3 与 §6.4。 |
| 视口与缩放 | 基准 **1024×768（iPad 4:3 横屏）**，`stretch/mode="canvas_items"`，`stretch/aspect="expand"` | `expand` 保证 16:9（1280×720 / 1920×1080）向两侧平滑延展无黑边；横竖屏切换由 `size_changed` 重排且不丢模拟状态（`UI-20`、`UI-22`）；所有 UI 节点使用锚点与容器布局，**禁止写死绝对坐标**。 |
| 安全区与软键盘 | `SafeAreaRoot` 读取 `DisplayServer.get_display_safe_area()` 避让圆角/状态栏/Home Indicator；含输入页轮询 `DisplayServer.virtual_keyboard_get_height()` 上抬符号条与输入框 | 防止 iPadOS 刘海/圆角遮挡 Back/列表/托盘（`UI-21`），防止软键盘挡住伪代码编辑行、触屏符号条与 AI 抽屉输入框（`CD-05`）。 |
| 交互与无障碍 | 触屏主路径（`InputEventScreenTouch`/`Drag` 点选→点目标 + 自由拖拽）+ 键盘独立路径（Tab/方向键/Enter/Space/Esc）；交互热区 **≥44×44 pt/px**、间距 **≥8 px** | 满足 `PR-05`、`PR-06`；不依赖鼠标悬停或右键触发核心功能。 |
| 包体、存储与内存预算 | 运行期数据仅写入 iOS 沙盒 `user://`；`.pck` 包体预算：首版程序化资源 **≤ 40 MB**（接入 `.glb` 后 **≤ 80 MB**）；iPad 运行期常驻内存 **≤ 350 MB**，3D 整机 `surfaces ≤ 160`、`triangles ≤ 20000` | 保障 4 GB 内存 iPad 流畅运行且不触发 iPadOS Jetsam 强杀；`user://` 映射 iOS `Documents` / `Application Support`，严禁运行期写入 `res://`。 |
| 测试框架 | 纯 GDScript 无头自测脚本（`extends SceneTree`），零外部插件依赖 | `godot --headless --path game -s res://tests/run_all.gd`，失败 `quit(1)`，成功 `quit(0)`。 |
| 网络与密钥边界 | 默认零联网；仅 `DeepSeekClient` 在用户显式配置密钥/代理且启用 AI 时联网 | API Key 仅从 `user://ai_config.json` 或环境变量 `DEEPSEEK_API_KEY` 读取，**永不提交到仓库、永不打包进 `.pck`、永不打印到日志**（`PR-12`、`AI-10`）。生产公开分发建议切换至后端代理模式（见 [REUSE_AUDIT.md](REUSE_AUDIT.md) §2）。 |

### 1.2 终态 `game/project.godot` 配置与分阶段登记规则

> **分阶段追加规则（避免 `--import` 报缺失 autoload 或主场景）**：下方为 M0~M2 全部集成后的**终态**配置。实施时严格按工单分阶段写入：
> - **`WP-01`（`T-040`）**：创建 `project.godot`，`[autoload]` 仅写入 `AppStore`、`AppRouter` 两行，**暂不写 `run/main_scene`**；
> - **`WP-03`（`T-042`）**：向 `[autoload]` 追加 `ThemeManager`、`AudioManager` 两行；
> - **`WP-04`（`T-043`）**：向 `[application]` 追加 `run/main_scene="res://scenes/app/home.tscn"` 一行；
> - **`WP-10`（`T-049`）**：向 `[autoload]` 追加 `DeepSeekClient` 一行。

```ini
; Engine configuration file. (终态配置；WP-01/03/04/10 按上述分阶段规则逐步追加)
; It's best edited using the editor UI and not directly,
; since the parameters that go here are not all obvious.

config_version=5

[application]

config/name="装机小机灵 · PC Coach"
config/description="电脑科普交互学习客户端：软 / 硬 / 编（Godot 4.6-stable + GDScript）"
run/main_scene="res://scenes/app/home.tscn"
config/features=PackedStringArray("4.6", "Forward Plus")
config/icon="res://icon.svg"

[autoload]

AppStore="*res://scripts/core/app_store.gd"
AppRouter="*res://scripts/core/app_router.gd"
ThemeManager="*res://scripts/core/theme_manager.gd"
AudioManager="*res://scripts/core/audio_manager.gd"
DeepSeekClient="*res://scripts/ai/deepseek_client.gd"

[display]

window/size/viewport_width=1024
window/size/viewport_height=768
window/size/window_width_override=1024
window/size/window_height_override=768
window/stretch/mode="canvas_items"
window/stretch/aspect="expand"
window/handheld/orientation=4

[gui]

theme/default_font_antialiasing=1
common/snap_controls_to_pixels=true

[input_devices]

pointing/emulate_mouse_from_touch=true
pointing/emulate_touch_from_mouse=false

[rendering]

renderer/rendering_method="forward_plus"
renderer/rendering_method.mobile="mobile"
rendering_device/driver.ios="metal"
rendering_device/driver.windows="vulkan"
anti_aliasing/quality/msaa_3d=2
textures/vram_compression/import_etc2_astc=true
environment/defaults/default_clear_color=Color(0.980392, 0.960784, 0.909804, 1)

[input]

ui_back={
"deadzone": 0.2,
"events": [Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":0,"physical_keycode":4194305,"key_label":0,"unicode":0,"location":0,"echo":false,"script":null)
]
}
```

配置说明：
1. `window/handheld/orientation=4` 对应 `sensor_landscape`（横屏为主，允许双方向横屏旋转）；同时代码需通过 `size_changed` 兼容 `768×1024` 竖屏不重叠不丢状态（`UI-20`、`UI-22`）。
2. `autoload` 脚本**严禁声明同名 `class_name`**，否则 Godot 4.6 报错 `Class "AppStore" hides an autoload singleton`。统一直接通过单例名访问（如 `AppStore.get_setting(...)`），纯逻辑类则显式声明 `class_name` 且不挂 autoload。
3. 清除色初始为日间暖纸 `#FAF5E8`；夜间模式切换时由 `ThemeManager` 调用 `RenderingServer.set_default_clear_color(Color("#1C1F26"))`。

### 1.3 1024×768 基准视口、16:9 锚点与安全区算法

- **全屏锚点规则**：所有页面根 `Control` 设 `anchors_preset = 15`（`PRESET_FULL_RECT`），背景 `ColorRect` 与 3D `SubViewportContainer` 铺满全屏；所有可交互 UI 必须置于 `SafeAreaRoot`（`MarginContainer`）之下。
- **16:9 扩展规则**：当视口宽于 4:3（例如 `1280×720` 或 `1920×1080` 缩放到 `1365×768`）时：
  - 首页三张卡片容器 `CardsRow` 居中，最大宽度限 `1120 px`，三卡等宽且单卡 ≥ `240×300 px`，间距 ≥ `20 px`（`UI-01`）；
  - 工作区模板中：中央舞台 `size_flags_horizontal = SIZE_EXPAND_FILL` 吸收多余宽度；右缘列表固定贴右缘（展开 `76 px` / 折叠 `48 px`）；底部 6 格托盘居中，单格 ≥ `88×76 px`（`UI-14`）。
- **安全区换算纯函数**（`scripts/core/safe_area.gd`，`class_name SafeAreaUtil`）：
  ```gdscript
  static func compute_margins(safe_rect: Rect2i, win_size: Vector2i, vp_size: Vector2, min_pad: Vector4 = Vector4(16, 12, 16, 12)) -> Dictionary:
      # 返回 {"left": int, "top": int, "right": int, "bottom": int}
      if win_size.x <= 0 or win_size.y <= 0 or safe_rect.size.x <= 0 or safe_rect.size.y <= 0:
          return {"left": int(min_pad.x), "top": int(min_pad.y), "right": int(min_pad.z), "bottom": int(min_pad.w)}
      var sx: float = vp_size.x / float(win_size.x)
      var sy: float = vp_size.y / float(win_size.y)
      return {
          "left": maxi(int(min_pad.x), ceili(float(safe_rect.position.x) * sx)),
          "top": maxi(int(min_pad.y), ceili(float(safe_rect.position.y) * sy)),
          "right": maxi(int(min_pad.z), ceili(float(win_size.x - safe_rect.end.x) * sx)),
          "bottom": maxi(int(min_pad.w), ceili(float(win_size.y - safe_rect.end.y) * sy)),
      }
  ```
  把换算抽成纯函数，无头测试可直接传入模拟刘海 `Rect2i(44, 0, 1192, 734)` 断言所有按钮矩形不侵入 inset（`UI-21`）。
- **iPadOS 软键盘避让算法**（`SafeAreaUtil.compute_keyboard_inset(kb_px: int, win_h: int, vp_h: float) -> int`）：
  ```gdscript
  static func compute_keyboard_inset(kb_px: int, win_h: int, vp_h: float) -> int:
      if kb_px <= 0 or win_h <= 0:
          return 0
      return ceili(float(kb_px) * (vp_h / float(win_h)))
  ```
  `SafeAreaRoot`（当 `avoid_virtual_keyboard = true`，开启于 `pseudo_ide.tscn` 与 `ai_chat_drawer.tscn`）在 `_process` 中轮询 `DisplayServer.virtual_keyboard_get_height()`，将底部边距取 `maxi(safe.bottom, kb_inset)`，保证触屏符号条、运行按钮、编辑行与 AI 输入框永不被 iPad 软键盘遮挡（`CD-05`）。
- **`game/export_presets.cfg` iOS/iPadOS 导出预设关键项（`WP-16` 落地；所有本机/个人签名字段必须留空，确保任意 Mac 拉仓即可一键导出 Xcode 工程）**：
  - `platform="iOS"`、`architecture/arm64=true`（仅真机 `arm64`，不打模拟器 fat 包减体积）；
  - `application/bundle_identifier="com.pccoach.client"`（出包 Mac 可按需微调为团队唯一 Bundle ID）；
  - **以下签名相关字段在仓库中必须保持为空字符串**（绝不写死个人 Team ID、证书名或 Provisioning Profile，防止污染仓库或阻塞他人 Mac 导出）：
    - `application/app_store_team_id=""`
    - `application/provisioning_profile_uuid_debug=""`
    - `application/provisioning_profile_uuid_release=""`
    - `application/code_sign_identity_debug=""`
    - `application/code_sign_identity_release=""`
  - `application/targeted_device_family=2`（iPad 专属全屏模式，非 iPhone 放大兼容模式）；
  - `capabilities/performance_gaming_tier=false`、`rendering/renderer/rendering_method.mobile="mobile"`、`rendering/rendering_device/driver.ios="metal"`；
  - `orientation/landscape_left=true`、`orientation/landscape_right=true`、`orientation/portrait=true`（允许横竖屏旋转且不丢状态 `UI-22`）；
  - `privacy/camera_usage_description=""`、`privacy/microphone_usage_description=""`（本应用不申请相机/麦克风/相册权限，遵循隐私最小化 `PR-07`）。

### 1.4 Git、`uid://` 与文本 `.tscn` 规范

1. **必须提交**：`game/project.godot`、`game/export_presets.cfg`（不含 Team ID/签名证书）、`*.tscn`、`*.tres`（纯文本）、`*.gd`、`*.gd.uid`、`*.gdshader`、`*.gdshader.uid`、`*.import`、`game/data/*.json`、`game/icon.svg`。
2. **禁止提交**（写入根 `.gitignore`）：`game/.godot/`、`game/build/`、`.capture/`、`*.scn`、`*.res`、`*ai_config*.json`、`*.pck`、`*.ipa`。
3. **`uid://` 铁律**：
   - Godot 4.4+ 会为脚本与着色器自动生成 `.uid` 伴随文件，**禁止手改或手造 `uid://` 字符串**。
   - 手写 `.tscn` 时，`[ext_resource type="Script" path="res://scripts/..." id="1"]` 可省略 `uid` 字段；随后执行 `godot --headless --path game --import`，由引擎补全缓存与 `.uid` 文件。
   - 合并遇到 `.import` 冲突时，删除冲突的 `.import` 再跑 `--import` 重建，不要手工拼凑二进制校验值。
4. **文本场景粒度**：
   - UI 页面与子组件（`home.tscn`、`workspace_shell.tscn`、`virtual_desktop.tscn`、`pseudo_ide.tscn` 等）保留清晰可读的文本节点树，方便弱模型按节点路径绑定；
   - 3D 部件网格在 `PcModels` 中由代码组装或加载 `.glb` 槽位，避免在 `.tscn` 里堆积上千行静态几何数据导致 Git 合并冲突。
5. **LFS 策略**：首版无外部二进制音频/贴图/模型（全部程序化生成）；后续若引入 `.glb`/高分贴图，仅对 `game/assets/models/*.glb` 等大文件启用 LFS，**严禁对 `.tscn`/`.gd`/`.gdshader`/`.json` 启用 LFS**。

### 1.5 统一输入抽象（防触屏双触发）

`PointerRouter`（`scripts/core/pointer_router.gd`）统一封装鼠标与触摸，解决 `emulate_mouse_from_touch=true` 引起的点击触发两次问题：
- 收到 `InputEventScreenTouch` 时记录 `_using_touch = true` 并发射 `pointer_down` / `pointer_up`；
- 当 `_using_touch == true` 时忽略 `InputEventMouseButton` 与 `InputEventMouseMotion`；全部手指抬起后延迟 0.1s 恢复鼠标响应；
- 3D 轨道相机 `OrbitRig` 同时支持：单指/左键拖动旋转、双指捏合/滚轮缩放、中键/双击重置视角（`REUSE_AUDIT.md` §4 第 9 条）。

### 1.6 Godot 4.6 必避坑位清单（编码前必读）

| # | 坑位现象 | 根因与硬性规避 |
| --- | --- | --- |
| 1 | Shader 报 `Unknown identifier: AMBIENT_LIGHT` | Godot 4 spatial shader 的 `fragment()` 中无 `AMBIENT_LIGHT`。必须用 `EMISSION += ALBEDO * ambient_fill;` 补底光（`REUSE_AUDIT.md` §4）。 |
| 2 | `Identifier "UIKit" not declared` | 新克隆或新增 `class_name` 后未执行 `godot --headless --path game --import`，全局类缓存缺失。**任何无头运行前必先 `--import`**。 |
| 3 | `Class "AppStore" hides an autoload singleton` | autoload 脚本写了同名 `class_name`。autoload 脚本一律不写 `class_name`。 |
| 4 | 跑 `-s res://tests/...` 时进程被主场景提前退出 | 主场景或 autoload 调用了 `get_tree().quit()`。**严禁在非测试代码中调用 `quit()`**。 |
| 5 | 无头模式下调用 `Viewport.get_texture().get_image()` 失败或全黑 | `--headless` 无渲染后端，不具备视觉验证能力。视觉截图必须在带 GPU/显示后端的 Windows 环境运行 `capture.gd`（§6.3）。 |
| 6 | 复用 `ShaderMaterial` 导致全部同色零件一起高亮/变红 | 会动态变色（选中、报错红圈、屏幕状态）的网格禁止共享缓存材质，必须新建或 `.duplicate()`。 |
| 7 | 描边 shader 把透明玻璃侧板描成实心黑框 | 玻璃、屏幕发光片、指示灯材质必须设置 `outline_enabled = false`，不挂 `next_pass` 描边材质（`VS-03`）。 |
| 8 | 百度同步盘目录运行 Windows 导出包 0xC0000005 崩溃 | 导出产物拷贝至本地非同步目录运行（如 `C:\temp\pc-coach-build\`），不要在云同步盘直接启动。 |
| 9 | 严格类型推断报 `Cannot infer the type` | `Dictionary.get()` 与 `JSON.parse_string()` 返回 `Variant`，接收变量必须写显式类型并用 `String(...)` / `int(...)` / `float(...)` 转换。 |
| 10 | `Tween` 连续点击导致动画抖动打架 | 每次启动新 `Tween` 前必须 `if _tween and _tween.is_running(): _tween.kill()`。 |
| 11 | `HTTPRequest` 在无头单测中卡死或真发网络请求 | `DeepSeekClient` 必须提供 `set_transport_override(callable)` 依赖注入，单测注入纯内存模拟回调，严禁单测联网。 |
| 12 | `user://` 写文件失败导致测试崩溃 | `AppStore` 写盘失败返回 `false` 不抛异常，并提供 `use_memory_backend(true)` 供无头单测隔离状态。 |
| 13 | 3D 零件投影到 2D 标签时，相机背面的部件也显示在屏幕上 | 投影前必须检查 `camera.is_position_behind(world_pos)` 及机箱当前朝向面（正面/背面过滤）。 |
| 14 | iOS 沙盒写入 `res://` 失败 | 运行期写入一律使用 `user://state/` 与 `user://ai_config.json`，严禁写 `res://`。 |
| 15 | 弱模型私自添加“跳过本关/一键装好”按钮方便调试 | **绝对禁止**（`PR-02`）。`tests/no_bypass.gd` 静态扫描源码拦截 `skip_lesson`/`auto_complete`/`force_pass` 等旁路接口。 |
| 16 | 伪代码引擎偷懒使用 Godot `Expression` 类求值 | **绝对禁止**（`CD-01`、`PR-07`）。必须手写 `PseudoLexer` + `PseudoParser` + 白名单 AST `PseudoInterpreter`，`tests/no_bypass.gd` 拦截 `Expression` 与 `OS.execute`。 |

---

## 2. 目录结构与场景树

### 2.1 `game/` 完整目录树（含与旧分支复用映射）

```text
game/
├── project.godot                          # [WP-01] 精确配置（§1.2）
├── export_presets.cfg                     # [WP-16] Windows + iOS(占位无签名) 预设
├── icon.svg                               # [WP-01] 应用图标
├── data/                                  # 全部纯 UTF-8 JSON 数据，禁止硬编码大表
│   ├── parts.json                         # [WP-05] 8 类零件 + 3 种机箱档案（合并 pc_catalog.gd & catalog.ts）
│   ├── hardware_lessons.json              # [WP-06] HW-B1..B4 课程步骤、提示、目标与容错文案
│   ├── explode_offsets.json               # [WP-09] HW-07 爆炸图偏移向量与飞入区间表
│   ├── inventors.json                     # [WP-10] AI-01 发明家与软/编学科引导人设库
│   ├── explanations.json                  # [WP-10] 「全部讲解」全模块全对象结构化离线讲解索引（hw.* / sw.* / cd.*）
│   ├── software_scenarios.json            # [WP-11] SW-01..06 三系统（Win/iOS/Android）皮肤与任务数据
│   ├── pseudo_examples.json               # [WP-13] CD-01..07 初始虚拟文件、示例与通关检查断言
│   └── i18n_zh_en.json                    # [WP-13] 中/英双语错误码文案与主按钮文本（UI-32, CD-04）
├── assets/
│   ├── models/                            # [WP-07] 预留 .glb 替换槽：models/<category>/<part_id>.glb
│   │   └── .gitkeep
│   └── README.md                          # [WP-07] .glb 命名与尺寸单位规范（1 unit = 1cm）
├── shaders/
│   ├── toon_ramp.gdshader                 # [WP-07] 4 阶卡通着色器（改造复用自旧分支，3 阶升 4 阶）
│   ├── outline.gdshader                   # [WP-07] 反向外扩描边（改造复用自旧分支）
│   └── error_ring.gdshader                # [WP-07] 错误红圈双环脉冲 + 选中高亮着色器（新增）
├── scenes/
│   ├── app/
│   │   ├── home.tscn                      # [WP-04] 首页：软 / 硬 / 编 三卡片
│   │   └── workspace_shell.tscn           # [WP-04] 通用工作区外壳（白板版式）
│   ├── ui/
│   │   ├── rail_item.tscn                 # [WP-04] 右缘编号条目（≥44px）
│   │   ├── tray_slot.tscn                 # [WP-04] 底部 6 格托盘单格
│   │   ├── hatched_progress.tscn          # [WP-04] 斜线填充进度条
│   │   ├── narrator_bubble.tscn           # [WP-04] 发明者立绘 + 气泡层
│   │   ├── ai_chat_drawer.tscn            # [WP-04] 右侧滑出 AI 对话抽屉
│   │   └── settings_modal.tscn            # [WP-04] 设置弹窗（系统/深浅/语言/AI/声音/减少动效）
│   ├── hardware/
│   │   ├── hardware_workspace.tscn        # [WP-08] 硬件板块工作区（学/练/进阶工作室）
│   │   └── pc_stage.tscn                  # [WP-08] 3D 舞台（SubViewport + 机箱 + 光照）
│   ├── software/
│   │   ├── software_workspace.tscn        # [WP-12] 软件板块工作区
│   │   └── virtual_desktop.tscn           # [WP-12] 三系统通用虚拟桌面/商店/设置/回收站
│   └── pseudocode/
│       └── pseudo_ide.tscn                # [WP-14] VS Code 风格伪代码 IDE + 原理动画槽
├── scripts/
│   ├── core/
│   │   ├── app_store.gd                   # [WP-01] autoload AppStore（改造复用自 store.gd，加版本号）
│   │   ├── app_router.gd                  # [WP-01] autoload AppRouter（改造复用自 router.gd，加面包屑栈）
│   │   ├── module_contract.gd             # [WP-02] class_name ModuleContract（零旁路完成门控）
│   │   ├── pointer_router.gd              # [WP-02] class_name PointerRouter（触屏/鼠标去重抽象）
│   │   ├── safe_area.gd                   # [WP-02] class_name SafeAreaUtil（安全区纯函数）
│   │   ├── theme_manager.gd               # [WP-03] autoload ThemeManager（暖纸/石墨双主题与动效设置）
│   │   ├── audio_manager.gd               # [WP-03] autoload AudioManager（程序化音频与音量封顶）
│   │   ├── ui_kit.gd                      # [WP-03] class_name UIKit（StyleBoxFlat/字体/热区断言工厂）
│   │   ├── toon_kit.gd                    # [WP-07] class_name ToonKit（材质工厂，改造自 toon.gd）
│   │   ├── mesh_kit.gd                    # [WP-07] class_name MeshKit（含倒角盒与合批工具，改造自旧版）
│   │   ├── tex_kit.gd                     # [WP-07] class_name TexKit（程序化 ImageTexture 丝印/PCB/屏幕）
│   │   └── orbit_rig.gd                   # [WP-07] class_name OrbitRig（轨道相机 + 双指捏合，改造自 orbit_camera.gd）
│   ├── ui/
│   │   ├── safe_area_root.gd              # [WP-04] 安全区边距自动适配容器
│   │   ├── home.gd                        # [WP-04] 首页控制器
│   │   ├── workspace_shell.gd             # [WP-04] 工作区外壳控制器
│   │   ├── breadcrumb_bar.gd              # [WP-04] Finder 面包屑 + Back
│   │   ├── rail_panel.gd                  # [WP-04] 右缘可折叠编号列表 + 灯泡提示
│   │   ├── parts_tray.gd                  # [WP-04] 底部 6 格托盘 + 横向翻页
│   │   ├── hatched_progress.gd            # [WP-04] 斜纹填充进度条自绘 + 双向联动
│   │   ├── narrator_layer.gd              # [WP-04] 发明者立绘气泡层（不挡目标）
│   │   ├── ai_chat_drawer.gd              # [WP-04] AI 对话抽屉
│   │   └── settings_modal.gd              # [WP-04] 设置面板（UI-30..34）
│   ├── hardware/
│   │   ├── hardware_catalog.gd            # [WP-05] class_name HardwareCatalog（读 parts.json）
│   │   ├── pc_layout.gd                   # [WP-05] class_name PcLayout（改造复用自旧版 + 三机箱档案）
│   │   ├── pc_compat.gd                   # [WP-05] class_name PcCompat（直接复用并补全全部错误码）
│   │   ├── pc_paste.gd                    # [WP-05] class_name PcPaste（改造复用自旧版 + NaN/Inf 净化）
│   │   ├── pc_builder_engine.gd           # [WP-06] class_name PCBuilderEngine（核心状态/风道/背面接线/POST）
│   │   ├── hardware_course_machine.gd     # [WP-06] class_name HardwareCourseMachine（HW-B1..B4 状态机）
│   │   ├── pc_models.gd                   # [WP-07] class_name PcModels（倒角低模 + 程序化贴图 + .glb 槽位）
│   │   ├── error_highlighter.gd           # [WP-08] class_name ErrorHighlighter（3D 红圈管理）
│   │   ├── pc_stage.gd                    # [WP-08] 3D 舞台控制（0↔π 翻转、射线拾取、拖拽/点选双通道）
│   │   ├── hardware_workspace.gd          # [WP-08] 硬件区总控（连接 Shell、Engine、Stage、CourseMachine）
│   │   ├── explode_controller.gd          # [WP-09] class_name ExplodeController（HW-07 爆炸图插值）
│   │   └── label_projector.gd             # [WP-09] class_name LabelProjector（HW-03/32 3D→2D 名牌投影）
│   ├── software/
│   │   ├── virtual_os_state.gd            # [WP-11] class_name VirtualOsState（纯内存虚拟系统数据结构）
│   │   ├── software_sandbox_engine.gd     # [WP-11] class_name SoftwareSandboxEngine（SW-01..06 引擎）
│   │   ├── virtual_desktop.gd             # [WP-12] 三系统通用桌面皮肤渲染与交互
│   │   └── software_workspace.gd          # [WP-12] 软件区总控
│   ├── pseudocode/
│   │   ├── pseudo_errors.gd               # [WP-13] class_name PseudoErrors（中英错误码表 + 行列结构）
│   │   ├── pseudo_lexer.gd                # [WP-13] class_name PseudoLexer
│   │   ├── pseudo_parser.gd               # [WP-13] class_name PseudoParser（递归下降 AST + 嵌套深度限制）
│   │   ├── pseudo_interpreter.gd          # [WP-13] class_name PseudoInterpreter（步数/时长/输出预算与取消）
│   │   ├── pseudo_vfs.gd                  # [WP-13] class_name PseudoVfs（≤10 个纯内存虚拟文件）
│   │   └── pseudo_ide.gd                  # [WP-14] IDE 界面、触屏符号条、防旁路门控与 P2 动画槽
│   ├── ai/
│   │   ├── ai_cache.gd                    # [WP-10] class_name AiCache（10min TTL / 100 条 LRU）
│   │   ├── ai_rate_limiter.gd             # [WP-10] class_name AiRateLimiter（12/min, 40/session, 日预算）
│   │   ├── inventor_persona.gd            # [WP-10] class_name InventorPersona（读 inventors.json）
│   │   ├── offline_coach.gd               # [WP-10] class_name OfflineCoach（100% 离线确定性文本）
│   │   └── deepseek_client.gd             # [WP-10] autoload DeepSeekClient（HTTPRequest + 8s 超时回退）
│   └── tools/
│       └── capture.gd                     # [WP-15] 固定机位截图脚本（仅在带显示/GPU 环境调用）
└── tests/                                 # 全部 `extends SceneTree`，无头可执行
    ├── test_assert.gd                     # [WP-01] class_name TestAssert + extends SceneTree（含 _initialize(): quit(0) 与静态断言方法）
    ├── run_all.gd                         # [WP-15] 聚合执行所有 test_*.gd
    ├── test_core.gd                       # [WP-02] 测 AppStore / AppRouter / ModuleContract / SafeArea
    ├── test_theme_audio.gd                # [WP-03] 测 ThemeManager / AudioManager / UIKit 热区
    ├── test_ui_shell.gd                   # [WP-04] 测 Home / WorkspaceShell / 安全区 / 44px 约束
    ├── test_hardware_catalog_compat.gd    # [WP-05] 测 HardwareCatalog / PcCompat / PcPaste
    ├── test_hardware_engine.gd            # [WP-06] 测 PCBuilderEngine / HardwareCourseMachine（含反旁路）
    ├── test_explode_labels.gd             # [WP-09] 测 ExplodeController / LabelProjector
    ├── test_ai.gd                         # [WP-10] 测缓存、限流、预算、8s 超时回退、隐私白名单、密钥脱敏
    ├── test_software_engine.gd            # [WP-11] 测 SW-01..06（含快捷方式陷阱/回收站/开机修复）
    ├── test_pseudocode.gd                 # [WP-13] 测 PC1..PC13 语法、中英报错、步数/输出上限、安全拒绝、防旁路
    ├── no_bypass.gd                       # [WP-15] 静态扫描源码禁跳过/禁 Expression/禁 OS.execute/禁密钥
    ├── smoke_scenes.gd                    # [WP-15] 实例化 scenes/ 下每个 .tscn
    └── model_budget.gd                    # [WP-15] 3D 整机节点/draw call/三角形上限回归（沿用旧版）
```

根目录配套脚本（`WP-15`、`WP-16`）：
- `scripts/godot-check.ps1` / `scripts/godot-check.sh`：一键执行 `--import` → `--quit` → `tests/run_all.gd` → `smoke_scenes.gd` → `no_bypass.gd` → `model_budget.gd --strict`。
- `scripts/capture-godot.ps1`：Windows GPU 环境下按固定分辨率与场景列表批量截图至 `.capture/`。

### 2.2 场景树与节点脚本绑定

约定：`节点名 : 节点类型  [脚本路径]  {关键属性}`。所有可点击控件均必须满足 `custom_minimum_size >= Vector2(44, 44)` 且 `focus_mode = Control.FOCUS_ALL`。

#### 2.2.1 `scenes/app/home.tscn`（`UI-01..03`）

```text
Home : Control  [scripts/ui/home.gd]  {anchors_preset=15}
├── Background : ColorRect  {anchors_preset=15}
└── SafeAreaRoot : MarginContainer  [scripts/ui/safe_area_root.gd]  {anchors_preset=15}
    └── WindowCard : PanelContainer  {size_flags_horizontal=3, size_flags_vertical=3}
        └── Column : VBoxContainer  {separation=20}
            ├── WindowHeader : HBoxContainer  {custom_minimum_size=(0,52)}
            │   ├── BrandTitle : Label  {text="装机小机灵 · PC Coach", font_size=26}
            │   ├── Spacer : Control  {size_flags_horizontal=3}
            │   ├── AiStatusChip : Button  {text="AI：离线就绪", min=(120,44)}
            │   ├── ThemeBtn : Button  {text="日 / 夜", min=(84,44)}
            │   └── SettingsBtn : Button  {text="设置", min=(72,44)}
            ├── CardsCenter : CenterContainer  {size_flags_vertical=3}
            │   └── CardsRow : HBoxContainer  {separation=24, alignment=1}
            │       ├── CardSoft : Button  {custom_minimum_size=(256,310), focus_mode=2}  # 大字「软」+ 2 行装饰说明
            │       ├── CardHard : Button  {custom_minimum_size=(256,310), focus_mode=2}  # 大字「硬」+ 2 行装饰说明
            │       └── CardCode : Button  {custom_minimum_size=(256,310), focus_mode=2}  # 大字「编」+ 2 行装饰说明
            └── DisclaimerBar : HBoxContainer  {custom_minimum_size=(0,44), alignment=1}
                ├── DisclaimerText : Label  {text="教学模拟，不代表真实硬件兼容或操作指导", font_size=16}
                └── AboutBtn : Button  {text="安全与免责声明", min=(136,44)}
```

#### 2.2.2 `scenes/app/workspace_shell.tscn`（`UI-10..18`）

```text
WorkspaceShell : Control  [scripts/ui/workspace_shell.gd]  {anchors_preset=15}
├── Background : ColorRect  {anchors_preset=15}
├── ContentHost : Control  {anchors_preset=15, mouse_filter=1}           # 动态挂载当前模块 *_workspace.tscn
├── SafeAreaRoot : MarginContainer  [scripts/ui/safe_area_root.gd]  {anchors_preset=15, mouse_filter=2}
    └── RootColumn : VBoxContainer  {separation=8, mouse_filter=2}
        ├── TopBar : HBoxContainer  {custom_minimum_size=(0,52)}
        │   ├── BreadcrumbBar : HBoxContainer  [scripts/ui/breadcrumb_bar.gd]  # Finder 风格：「硬 › 学」+「Back」
        │   ├── Spacer : Control  {size_flags_horizontal=3, mouse_filter=2}
        │   ├── AiDrawerBtn : Button  {text="AI 助手", min=(96,44)}      # 独立通用对话入口（UI-18）
        │   ├── SettingsBtn : Button  {text="设置", min=(72,44)}
        │   └── RailToggleBtn : Button  {text="→", min=(48,44)}          # 白板「点击列表折叠」
        ├── MiddleRow : HBoxContainer  {size_flags_vertical=3, mouse_filter=2}
        │   ├── StageOverlay : Control  {size_flags_horizontal=3, mouse_filter=2}
        │   │   ├── NarratorLayer : Control  [scripts/ui/narrator_layer.gd]  {anchors_preset=15, mouse_filter=2}
        │   │   └── BottomOverlay : VBoxContainer  {anchor_left=0, anchor_right=1, anchor_top=1, anchor_bottom=1, offset_top=-68}
        │   │       ├── ChapterRow : HBoxContainer  {separation=12}
        │   │       │   ├── ChapterBadge : Label  {text="硬件 · 学习", font_size=16}  # UI-16
        │   │       │   └── ProgressHint : Label  {text="提示：亲手放置配件推进进度", font_size=16}
        │   │       └── HatchedProgress : Control  [scripts/ui/hatched_progress.gd]  {custom_minimum_size=(0,26)}
        │   └── RailPanel : PanelContainer  [scripts/ui/rail_panel.gd]  {custom_minimum_size=(76,0)}
        │       └── RailVBox : VBoxContainer  {separation=8}
        │           ├── RailItems : VBoxContainer  {size_flags_vertical=3, separation=8}  # 实例 rail_item.tscn
        │           └── HintBulbBtn : Button  {text="💡", min=(60,52)}   # UI-13 右缘底部灯泡提示
        └── TrayBar : PanelContainer  {custom_minimum_size=(0,92)}
            └── PartsTray : HBoxContainer  [scripts/ui/parts_tray.gd]  {alignment=1, separation=10}
                ├── PrevPageBtn : Button  {text="‹", min=(48,72)}
                ├── SlotsRow : HBoxContainer  {separation=10}            # 固定 6 个 tray_slot.tscn 实例（UI-14）
                └── NextPageBtn : Button  {text="›", min=(48,72)}
├── AiChatDrawer : Control  [scripts/ui/ai_chat_drawer.gd]  {anchors_preset=15, visible=false}
└── SettingsModal : Control  [scripts/ui/settings_modal.gd]  {anchors_preset=15, visible=false}
```

#### 2.2.3 UI 子场景（`scenes/ui/*.tscn`）

- `rail_item.tscn`：`Button`（`custom_minimum_size=(60,48)`，显示编号 `1..7` 与图标文字提示）。
- `tray_slot.tscn`：`Button`（`custom_minimum_size=(96,76)`）→ `VBoxContainer` → `TextureRect`（`44×44` 程序化图标）+ `Label`（零件短名，16px）。
- `hatched_progress.tscn`：`Control` `[scripts/ui/hatched_progress.gd]`（支持点击/拖动在爆炸图模式下反向驱动 `explode_t`，普通模式下只读展示进度）。
- `narrator_bubble.tscn`：`PanelContainer`（锚定左下/左上空白区，不遮挡舞台中心）→ `HBoxContainer` → `TextureRect`（`64×64` 原创卡通立绘）+ `VBoxContainer`（`NameLabel` + `RoleDisclaimerLabel("AI 扮演的历史人物，非真实言论")` + `BodyLabel` + `CloseBtn(44×44)`）。
- `ai_chat_drawer.tscn`：`PanelContainer`（锚定右侧 `340 px` 宽）→ `VBoxContainer`（`Header(Title + ModeBadge + CloseBtn)` + `MessageLog(RichTextLabel, bbcode_enabled=false)` + `InputRow(LineEdit + SendBtn)`）。
- `settings_modal.tscn`：`CenterContainer` → `PanelContainer`（`560×520`）→ `VBoxContainer`：系统选择（`Windows/iOS/Android`，`UI-30`）、深/浅色（`UI-31`）、语言（`zh/en`，`UI-32`）、AI 开关 + 在线/仅离线 + 每日余量显示（`UI-33`）、总静音 + 警报静音（`UI-34`）、减少动效开关（`VS-08`）、关闭按钮。

#### 2.2.4 `scenes/hardware/hardware_workspace.tscn` 与 `pc_stage.tscn`

```text
HardwareWorkspace : Control  [scripts/hardware/hardware_workspace.gd]  {anchors_preset=15}
├── StageViewportContainer : SubViewportContainer  {anchors_preset=15, stretch=true}
│   └── StageViewport : SubViewport  {own_world_3d=true, msaa_3d=2, handle_input_locally=false}
│       └── PcStage : Node3D  [scripts/hardware/pc_stage.gd]  (实例化自 pc_stage.tscn)
├── LabelsOverlay : Control  {anchors_preset=15, mouse_filter=2}  # LabelProjector 在此维护 2D 名牌
├── QuickActions : VBoxContainer  {anchor_left=0, anchor_top=0.15, offset_left=16, separation=10}
│   ├── FlipCaseBtn : Button  {text="翻转机箱 (正/背)", min=(148,48)}
│   ├── LabelsToggleBtn : Button  {text="配件标签：开", min=(136,48)}
│   ├── UndoBtn : Button  {text="撤销一步", min=(112,48)}
│   └── ResetBtn : Button  {text="重置", min=(88,48)}
└── ErrorPanel : PanelContainer  {anchor_left=0, anchor_top=0.62, offset_left=16, visible=false}
    └── ErrorVBox : VBoxContainer  # 实时报错条目 + 双环警示图标 + "AI 解释" 按钮（只读不改状态）
```

`scenes/hardware/pc_stage.tscn`：
```text
PcStage : Node3D  [scripts/hardware/pc_stage.gd]
├── OrbitRig : Node3D  [scripts/core/orbit_rig.gd]
│   └── Camera3D  {fov=38, near=0.5, far=500.0, current=true}
├── KeyLight : DirectionalLight3D  {rotation_degrees=(-42,-32,0), light_energy=1.05, shadow_enabled=false}
├── FillLight : DirectionalLight3D  {rotation_degrees=(-18,135,0), light_energy=0.38, shadow_enabled=false}
├── WorldEnv : WorldEnvironment  {background_mode=CLEAR_COLOR, ambient_light_source=DISABLED}
├── CasePivot : Node3D  # 0 <-> PI 绕 Y 轴翻转唯一旋转节点（HW-30）
│   ├── ChassisRoot : Node3D         # 机箱外壳 + 玻璃侧板（免描边）
│   ├── PartsRoot : Node3D           # 已装/动画中的 8 类零件根节点
│   ├── FrontSlotsRoot : Node3D      # 正面槽位碰撞体与高亮圈
│   └── RearHotspotsRoot : Node3D    # 背面 5 个接线热点：主板I/O、独显口、AC口、总开关、开机跳线
└── ErrorRingsRoot : Node3D          # ErrorHighlighter 挂红圈网格
```

#### 2.2.5 `scenes/software/software_workspace.tscn` 与 `virtual_desktop.tscn`

```text
SoftwareWorkspace : Control  [scripts/software/software_workspace.gd]  {anchors_preset=15}
├── OsGateModal : PanelContainer  {visible=false}  # 首次进入强制选 Windows/iOS/Android（UI-30）
├── DesktopHost : Control  {anchors_preset=15}     # 实例化 virtual_desktop.tscn
└── TaskHeader : HBoxContainer  {anchor_top=0, offset_top=60, offset_left=16}
    ├── ScenarioTitle : Label
    ├── UndoBtn : Button  {min=(96,44)}
    ├── ResetBtn : Button  {min=(88,44)}
    └── SafeHelpBtn : Button  {text="安全求助出口", min=(136,44), visible=false}  # SW-05 常显
```

`virtual_desktop.tscn` 内部包含：`Wallpaper : ColorRect`、`DesktopGrid : GridContainer`（图标 ≥ `64×64`）、`TaskbarOrDock : HBoxContainer`（按 OS 皮肤置底或置顶状态栏）、`AppWindow : PanelContainer`（复用为模拟设置/商店/浏览器搜索/文档编辑器/回收站/只读终端/蓝屏开机修复向导）、`TouchShortcutBar : HBoxContainer`（触屏快捷键面板，如 `Ctrl+Z`、`Ctrl+S`，`SW-04`）。

#### 2.2.6 `scenes/pseudocode/pseudo_ide.tscn`（`CD-01..08`，初版原型；重构扩充至 `CD-01..12`）

> **重构升级说明**：本小节下方节点树（扁平 `FileList`、`IdeToolbar` 与占位 `PrincipleSlot`）**仅为初版原型设计**。后续重构已升级并统一以 [PSEUDOCODE_IDE_REDESIGN_SPEC.md](PSEUDOCODE_IDE_REDESIGN_SPEC.md) 中的 **VS Code 风格双根/分屏工作区（Activity Bar + `我的工作区`/`伪代码学习` 双根 `Tree` + `HSplitContainer` 左学右写分屏 + 课旁自建 `.psc` + 多分页底部面板 + `WorkspaceShell` 右缘 rail 去重 + 软键盘避让）+ 官方剑桥 0478/9618 伪代码规范** 为准。

```text
PseudoIde : Control  [scripts/pseudocode/pseudo_ide.gd]  {anchors_preset=15}
└── MainVBox : VBoxContainer  {anchors_preset=15, separation=8}
    ├── IdeToolbar : HBoxContainer  {custom_minimum_size=(0,52), separation=8}
    │   ├── RunBtn : Button  {text="运行", min=(92,48)}
    │   ├── StopBtn : Button  {text="停止", min=(92,48), disabled=true}
    │   ├── ClearBtn : Button  {text="清空输出", min=(108,48)}
    │   ├── ResetBtn : Button  {text="重置", min=(88,48)}
    │   ├── LangBtn : Button  {text="中 / EN", min=(96,48)}
    │   └── ModeTabBtn : Button  {text="原理动画槽 (P2)", min=(148,48)}   # CD-08 预留
    ├── BodySplit : HSplitContainer  {size_flags_vertical=3}
    │   ├── FileSidebar : VBoxContainer  {custom_minimum_size=(180,0)}   # VS Code 风格左文件栏（CD-02）
    │   │   ├── NewFileBtn : Button  {text="+ 新建文件", min=(160,44)}
    │   │   └── FileList : VBoxContainer
    │   └── EditorAndConsole : VSplitContainer  {size_flags_horizontal=3}
    │       ├── CodeEditor : CodeEdit  {gutters_draw_line_numbers=true, custom_minimum_size=(0,260)}
    │       └── ConsolePanel : VBoxContainer  {custom_minimum_size=(0,160)}
    │           ├── StatusBar : HBoxContainer  {StatusBadge:Label, ErrorJumpBtn:Button(min=(112,44))}
    │           └── OutputView : RichTextLabel  {bbcode_enabled=false, selection_enabled=true, scroll_following=true}
    └── SymbolBar : HBoxContainer  {custom_minimum_size=(0,50), separation=6}  # CD-05：<-, <>, <=, >=, ", (, ), 缩进
```

---

## 3. 视觉重制与三渲二管线（`VS-01..10`、`HW-30..32`、`HW-07`）

### 3.1 双主题 Design Tokens（严格十六进制，严禁页面硬编码）

所有颜色集中定义在 `ThemeManager.TOKENS` 中（`scripts/core/theme_manager.gd`）：

| Token 键 | 日间「暖纸」(`day`, `VS-01`) | 夜间「柔和石墨」(`night`, `VS-02`) | 用途 |
| --- | --- | --- | --- |
| `bg` | `#FAF5E8` | `#1C1F26` | 全局背景与 3D 清除色 |
| `surface` | `#FFFDF7` | `#252A34` | 卡片、窗口、托盘底色 |
| `surface_alt` | `#F2EAD6` | `#2E3440` | 次级容器、未选中槽位、表头 |
| `ink` | `#2A2721` | `#DCE1EA` | 主文字与 UI 2.5px 描边（夜间非纯白） |
| `ink_muted` | `#665E52` | `#9AA4B5` | 辅助说明、面包屑分隔符 |
| `outline_3d` | `#2A2721` | `#0E1117` | 3D 反向外扩描边色（夜间非纯黑） |
| `accent` | `#2F6FE4` | `#5B96F7` | 主强调色（行动蓝，一屏仅此主焦点 `VS-07`） |
| `accent_hover` | `#2459BD` | `#74A8FA` | 主按钮悬停/聚焦态 |
| `success` | `#2E9E5B` | `#48C77C` | 通关、正确放置、正常状态 |
| `warning` | `#D9822B` | `#F0A44B` | 提示气泡、过热/功率预警 |
| `danger` | `#D94141` | `#F06464` | 错误红圈、不兼容拦截、警示态 |
| `select_ring` | `#2F6FE4` | `#6EA8FE` | 3D 选中高亮描边（`HW-32`、`VS-05`） |
| `disabled_bg` | `#E6DEC8` | `#353C4A` | 禁用控件底色 |
| `disabled_ink` | `#9B917F` | `#697386` | 禁用控件文字 |
| `shadow_hard` | `#2A2721` (alpha 0.22) | `#0E1117` (alpha 0.45) | 卡通硬投影（`VS-06`） |

### 3.2 字体、圆角、`StyleBoxFlat` 与热区参数

- **字体（`VS-10`）**：使用 `SystemFont`（不打包中文字体二进制）：
  - 正文/UI：`font_names = ["PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Noto Sans CJK SC", "sans-serif"]`，`subpixel_positioning = TextServer.SUBPIXEL_POSITIONING_AUTO`。
  - 伪代码等宽：`font_names = ["SF Mono", "Cascadia Mono", "Consolas", "Noto Sans Mono CJK SC", "monospace"]`。
  - 字号下限：卡片主字 `36 px`、页面标题 `26 px`（≥24px）、区块标题 `20 px`、正文/按钮 `16 px`（≥16px）、代码区 `16 px`。
- **`StyleBoxFlat` 精确参数（由 `UIKit.make_style(...)` 统一产出）**：
  - 标准卡片/面板：`corner_radius_* = 16`，`border_width_* = 3`（2.5px 在像素对齐下取 3px，按钮/小槽位取 2px），`border_color = tokens.ink`，`content_margin_* = 14`，`shadow_color = tokens.shadow_hard`，`shadow_size = 0`（硬投影不模糊！），`shadow_offset = Vector2(3, 4)`。
  - 按钮（normal / hover / pressed / focus）：`corner_radius_* = 12`，`border_width_* = 2`；pressed 态 `shadow_offset = Vector2(1, 1)` 配合下压位移制造按压手感；focus 态外扩 `3 px` 的 `tokens.accent` 描边，保证键盘路径焦点清晰可见（`PR-06`）。
- **最小热区（`PR-05`）**：所有 `BaseButton` 工厂默认强制 `custom_minimum_size.x = maxf(w, 44.0)`、`custom_minimum_size.y = maxf(h, 44.0)`，相邻按钮容器 `separation >= 8`。

### 3.3 4 阶卡通着色器（`game/shaders/toon_ramp.gdshader`，`VS-04`）

严格遵循「**使用 `EMISSION` 补底光、严禁写 `AMBIENT_LIGHT`**」与「**恰好 4 个离散亮度档（暗 / 中 / 亮 / 高光）**」：

```glsl
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

uniform vec4 albedo_color : source_color = vec4(0.85, 0.85, 0.85, 1.0);
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap;
uniform bool use_texture = false;
uniform vec3 shade_dark : source_color = vec3(0.42, 0.46, 0.56);
uniform vec3 shade_mid : source_color = vec3(0.72, 0.75, 0.80);
uniform float ambient_fill : hint_range(0.0, 0.6) = 0.28;
uniform float rim_strength : hint_range(0.0, 0.6) = 0.22;
uniform vec3 rim_color : source_color = vec3(1.0, 0.98, 0.92);
uniform float roughness_amount : hint_range(0.05, 1.0) = 0.55;

void fragment() {
	vec3 base_col = use_texture ? texture(albedo_tex, UV).rgb * albedo_color.rgb : albedo_color.rgb;
	ALBEDO = base_col;
	ROUGHNESS = roughness_amount;
	METALLIC = 0.0;
	// Godot 4 spatial fragment() 无 AMBIENT_LIGHT；用 EMISSION 补底光避免背光死黑
	EMISSION += base_col * ambient_fill;
	float rim = pow(clamp(1.0 - dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0), 3.2);
	EMISSION += rim_color * step(0.45, rim) * rim_strength;
}

void light() {
	float ndl = clamp(dot(normalize(NORMAL), normalize(LIGHT)), 0.0, 1.0);
	// 严格 4 阶离散色阶：0 暗面 / 1 中间面 / 2 亮面 / 3 高光面
	vec3 half_vec = normalize(LIGHT + VIEW);
	float spec = pow(clamp(dot(normalize(NORMAL), half_vec), 0.0, 1.0), 28.0);
	vec3 band_tint = shade_dark;
	if (ndl > 0.22) {
		band_tint = shade_mid;
	}
	if (ndl > 0.58) {
		band_tint = vec3(1.0);
	}
	DIFFUSE_LIGHT += band_tint * ATTENUATION * LIGHT_COLOR / PI;
	float spec_band = step(0.62, spec) * 0.26;
	SPECULAR_LIGHT += vec3(spec_band) * ATTENUATION * LIGHT_COLOR;
}
```

### 3.4 反向外扩描边（`game/shaders/outline.gdshader`，玻璃豁免 `VS-03`）

```glsl
shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled;

uniform vec4 outline_color : source_color = vec4(0.165, 0.153, 0.129, 1.0);
uniform float width : hint_range(0.0, 4.0) = 0.26;
uniform bool scale_with_distance = true;

void vertex() {
	vec3 n = normalize(NORMAL);
	float w = width;
	if (scale_with_distance) {
		float dist = length((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz);
		w *= clamp(dist / 65.0, 0.45, 2.2);
	}
	VERTEX += n * w;
}

void fragment() {
	ALBEDO = outline_color.rgb;
}
```

**玻璃豁免与选中描边规则**：
- `ToonKit.make_toon_material(color, opts)` 默认挂 `next_pass = make_outline_material(ThemeManager.color("outline_3d"), 0.26)`；
- 当 `opts.get("outline_enabled", true) == false`（玻璃侧板、透明风道箭头、屏幕发光片、指示灯）时，**不设置 `next_pass`**；
- 选中部件高亮时，为该部件克隆独立 `ShaderMaterial` 并将其 `next_pass` 替换为 `outline_color = ThemeManager.color("select_ring")`、`width = 0.48`（`HW-32`、`VS-05`）。

### 3.5 红圈高亮着色器（`game/shaders/error_ring.gdshader`，`HW-06`、`VS-05`）

用于错误部件四周的 3D 警示圈，**内置双环虚线形态**（色盲仅凭形状也能与单环选中态区分），且支持 `reduce_motion` 关闭脉冲：

```glsl
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_test_disabled;

uniform vec4 ring_color : source_color = vec4(0.851, 0.255, 0.255, 0.95);
uniform float pulse_speed = 4.0;
uniform bool reduce_motion = false;

void fragment() {
	vec2 p = UV * 2.0 - vec2(1.0);
	float r = length(p);
	float angle = atan(p.y, p.x);
	float outer_ring = smoothstep(0.96, 0.93, r) * smoothstep(0.80, 0.83, r);
	float inner_dash = smoothstep(0.73, 0.70, r) * smoothstep(0.62, 0.65, r) * step(0.0, sin(angle * 12.0));
	float mask = clamp(outer_ring + inner_dash, 0.0, 1.0);
	if (mask < 0.05) {
		discard;
	}
	float pulse = reduce_motion ? 1.0 : (0.78 + 0.22 * sin(TIME * pulse_speed));
	ALBEDO = ring_color.rgb;
	ALPHA = ring_color.a * mask * pulse;
}
```

### 3.6 模型升级、程序化贴图与 `.glb` 替换槽（`HW-31`）

1. **倒角低模（`MeshKit.bevel_box`）**：
   - 取代旧版直角 `BoxMesh`：用 `SurfaceTool` 生成 8 角切斜（默认倒角 `chamfer = min(size) * 0.08`，上限 `0.35 cm`）的倒角盒，法线按面平滑插值，让 4 阶 toon 与外扩描边不出现断缝。
   - **Draw Call 预算控制**：每个零件的静态子几何体按同材质合并为单个 `ArrayMesh`（`MeshKit.merge_into_mesh`），确保 `tests/model_budget.gd --strict` 整机 `surfaces <= 160`、`triangles <= 20000`。
2. **程序化 `ImageTexture`（`scripts/core/tex_kit.gd`，`class_name TexKit`）**：
   - 运行时用 `Image.create(w, h, false, Image.FORMAT_RGBA8)` 绘制细节，缓存到静态字典（提供 `clear_cache()`）：
     - `pcb_texture(base_color)`（256×256）：深绿/黑蓝 PCB 底色 + 铜色走线折线 + 焊盘小圆点；
     - `cpu_ihs_texture(vendor, model_short)`（256×256）：银灰顶盖 + 左下角金色防呆三角 + 丝印条纹；
     - `gpu_shroud_texture(accent_color, fan_count)`（256×128）：风罩导流棱线 + 2/3 风扇圆环；
     - `screen_texture(state: String)`（256×160）：支持 `"off"`（熄屏反光）、`"post_ok"`（绿色自检通过图标 + 条纹）、`"post_err"`（红感叹号）、`"bios"`（蓝白方格）；
     - `part_icon(category: String, tint: Color)`（64×64）：供底部 6 格托盘显示清晰卡通部件图标；
     - `inventor_avatar(inventor_id: String)`（64×64）：按人设 ID 生成原创卡通头像，覆盖硬件发明家与软/编学科引导人物，供 `NarratorLayer` 使用（`AI-01`、`OP-09`）。
3. **可替换 `.glb` 槽位**：
   - `PcModels.build_part(part: Dictionary) -> Node3D` 首先检查 `var glb := "res://assets/models/%s/%s.glb" % [part["category"], part["id"]]`；
   - 若 `ResourceLoader.exists(glb)`，实例化 `.glb` 并将所有非玻璃 `MeshInstance3D` 材质自动套用 `ToonKit` 卡通材质；否则回退到程序化 `MeshKit + TexKit` 模型。美术同学后续放入 `.glb` 无需修改任何脚本（`HW-31`）。

### 3.7 机箱正面玻璃视角与 `0 ↔ π` 平滑翻转（`HW-30`）

- 坐标系沿用旧分支 `PcLayout`（单位 `1 = 1 cm`）：`-X` 为正面玻璃侧板，`+X` 为主板托盘与电源背仓，`+Y` 向上，`+Z` 向前，`-Z` 向后（后置 I/O）。
- **正面（`is_rear_view = false`）**：`CasePivot.rotation.y = 0.0`，相机正对 `-X` 玻璃侧板观察内部 8 类零件；玻璃使用 `ToonKit.glass()`（`alpha = 0.18`，`outline_enabled = false`）。
- **背面（`is_rear_view = true`）**：点击「翻转机箱」按钮或机箱翻转热点，平滑驱动 `CasePivot.rotation.y` 在 `0.0` 与 `PI` 之间插值（`duration = 0.0 if ThemeManager.is_reduce_motion() else 0.45`，`Tween.TRANS_CUBIC`，`Tween.EASE_IN_OUT`）。
- **热点面门控**：翻转过半（`absf(rotation.y) > PI * 0.5`）时自动切换：`FrontSlotsRoot.visible = not is_rear`，`RearHotspotsRoot.visible = is_rear`；背面暴露 5 个必接热点：`mb_io`（主板核显口，用于误区教学）、`gpu_io`（独显 HDMI/DP 口）、`psu_ac`（电源 AC 线口）、`psu_switch`（电源总开关 I/O）、`front_panel`（前面板开机跳线）。

### 3.8 爆炸图偏移向量表与进度条双向插值（`HW-07`）

数据落在 `game/data/explode_offsets.json`（单位 `cm`，与 `PcLayout` 同坐标轴）。进度条 `progress ∈ [0.0, 1.0]`：`0.0` 为完全拆开（爆炸态），`1.0` 为完全装回原位；部件按 `[start_p, end_p]` 分段飞入，使视觉呈现「依次合拢安装」而非一团齐动：

| 部件类别 (`category`) | 爆炸偏移向量 `offset_cm` `(x, y, z)` | 飞入进度区间 `[start_p, end_p]` | 说明 |
| --- | --- | --- | --- |
| `case` | `(0.0, 0.0, 0.0)` | `[0.00, 0.05]` | 机箱作为中心基准不动（玻璃侧板单独沿 `-X` 外移 `-18.0 cm`） |
| `psu` | `(16.0, -10.0, -8.0)` | `[0.05, 0.25]` | 向电源背仓右下方展开 |
| `motherboard` | `(-10.0, 0.0, 0.0)` | `[0.15, 0.40]` | 沿 `-X` 垂直托盘拉出 |
| `cpu` | `(-18.0, 6.0, -3.0)` | `[0.35, 0.55]` | 相对主板再向玻璃侧前上方拉出 |
| `storage` | `(-16.0, -4.0, 4.0)` | `[0.45, 0.65]` | M.2 固态从主板中下段拉出 |
| `ram` | `(-20.0, 5.0, 6.0)` | `[0.55, 0.75]` | 内存条沿插槽法线拉出 |
| `cooler` | `(-26.0, 9.0, -3.0)` | `[0.65, 0.85]` | 散热器位于 CPU 外层 |
| `gpu` | `(-24.0, -8.0, 2.0)` | `[0.75, 0.95]` | 显卡最后飞入 PCIe 槽 |
| `case_glass` | `(-32.0, 0.0, 0.0)` | `[0.90, 1.00]` | 玻璃侧板压轴合盖 |

插值公式（`ExplodeController.compute_part_position(rest_pos: Vector3, offset_cm: Vector3, start_p: float, end_p: float, progress: float) -> Vector3`，与 §4.3.5 一致）：
```gdscript
static func compute_part_position(rest_pos: Vector3, offset_cm: Vector3, start_p: float, end_p: float, progress: float) -> Vector3:
	var local_t: float = clampf((progress - start_p) / maxf(end_p - start_p, 0.001), 0.0, 1.0)
	var eased: float = 1.0 - pow(1.0 - local_t, 3.0)  # easeOutCubic
	return rest_pos + offset_cm * (1.0 - eased)
```

### 3.9 音频与动效规格（`VS-08`、`VS-09`、`UI-34`、`OP-07`）

- **全程序化 PCM 音频（`AudioManager`）**：初始化时用 GDScript 生成 22050 Hz 16-bit 单声道 `AudioStreamWAV`，零外部 `.wav`/`.ogg` 依赖：
  - `sfx_click`：轻脆木鱼感正弦衰减（660 Hz，45 ms，峰值 `-16 dB`）；
  - `sfx_success`：轻柔双音上升（C5 523 Hz 70 ms → E5 659 Hz 110 ms，正弦包络，峰值 `-12 dB`）；
  - `sfx_alarm`：**温和非尖锐**错误提示（三角波低中频双脉冲 330 Hz 90 ms → 停 30 ms → 260 Hz 110 ms，严禁高频刺耳啸叫，**硬峰值上限 `MAX_ALARM_DB = -10.0`**）；
  - `sfx_flip`：低频柔和呼啸（180 Hz → 240 Hz 180 ms，峰值 `-18 dB`）。
- **静音控制**：`AudioManager.set_muted(bool)` 与 `AudioManager.set_alarm_muted(bool)` 均持久化至 `AppStore`，静音后不触发播放并置零 `AudioStreamPlayer`。
- **动效规范**：
  - 按钮按下弹回：缩放 `1.0 → 0.95 → 1.0`，`0.16 s`，`Tween.TRANS_BACK`，`Tween.EASE_OUT`；
  - 右缘列表折叠/展开与 AI 抽屉滑入：`0.22 s`，`Tween.TRANS_CUBIC`，`Tween.EASE_OUT`；
  - 零件贴合到位：微弹 `1.0 → 1.06 → 1.0`，`0.24 s`，`Tween.TRANS_BACK`；
  - **减少动效开关（`VS-08`）**：`ThemeManager.is_reduce_motion() == true` 时，所有 `duration` 强制归 `0.0`，且错误红圈停止脉冲，绝不循环闪烁。

---

## 4. 模块与接口契约

> 约定：所有纯逻辑引擎继承 `RefCounted` 并声明 `class_name`，**不依赖 `SceneTree`、不读取节点路径**，确保无头单测可直接 `var eng := PCBuilderEngine.new()` 运行。所有「空值」在跨 JSON 序列化字段中统一用 `""` / `{}` / `[]`，避免 `null` 比较报错。

### 4.1 Core 底座层

#### 4.1.1 `AppStore`（autoload，文件 `scripts/core/app_store.gd`，**不写 `class_name`**）

- **落盘位置**：`user://state/app_state.json`（iOS 映射至应用沙盒，禁止写 `res://`）。
- **Schema 版本**：`const SCHEMA_VERSION := 1`。读盘若 `schema_version < SCHEMA_VERSION` 调用 `_migrate(data)`，解析失败则备份损坏文件并回退默认快照，写盘失败返回 `false` 不抛异常。
- **信号**：`signal state_changed(section: String, value: Variant)`
- **方法签名**：
  ```gdscript
  func use_memory_backend(enabled: bool) -> void           # 无头单测隔离磁盘
  func load_state() -> Dictionary
  func save_state() -> bool
  func get_section(section: String, fallback: Dictionary = {}) -> Dictionary
  func set_section(section: String, value: Dictionary) -> bool
  func get_setting(key: String, default_val: Variant = null) -> Variant
  func set_setting(key: String, value: Variant) -> bool
  func record_completion(module_id: String, lesson_id: String, evidence: Dictionary) -> bool
  func is_completed(module_id: String, lesson_id: String) -> bool
  func reset_module_progress(module_id: String) -> bool
  func reset_all() -> bool
  ```
- **JSON Schema（`user://state/app_state.json`）**：
  ```json
  {
    "schema_version": 1,
    "settings": {
      "theme": "day",
      "os_skin": "",
      "locale": "zh",
      "rail_collapsed": false,
      "labels_enabled": true,
      "error_ring_enabled": true,
      "ai_enabled": true,
      "ai_mode": "offline_only",
      "ai_daily_limit": 40,
      "muted": false,
      "alarm_muted": false,
      "reduce_motion": false
    },
    "progress": {
      "hardware": { "HW-B1": false, "HW-B2": false, "HW-B3": false, "HW-B4": false },
      "software": { "SW-01": false, "SW-02": false, "SW-03": false, "SW-04": false, "SW-05": false, "SW-06": false },
      "pseudocode": { "CD-LAB-1": false, "CD-LAB-2": false }
    },
    "ai_usage": {
      "date_iso": "2026-12-03",
      "daily_count": 0
    }
  }
  ```

#### 4.1.2 `AppRouter`（autoload，`scripts/core/app_router.gd`，**不写 `class_name`**）

- **信号**：`signal route_changed(route_stack: Array[Dictionary])`
- **路由栈元素结构**：`{"id": "hardware", "label": "硬", "subpage": "learn", "sub_label": "学"}`
- **方法签名**：
  ```gdscript
  func go_home() -> void
  func open_module(module_id: String, subpage: String = "") -> bool     # "software" | "hardware" | "pseudocode"
  func push_subpage(subpage_id: String, label: String) -> void
  func pop_to_depth(depth: int) -> void                                 # Finder 面包屑点击任意层级（UI-10）
  func back() -> bool                                                   # 返回上一级；已在根层则回首页
  func current_module() -> String
  func current_subpage() -> String
  func get_breadcrumbs() -> Array[Dictionary]                           # [{"depth":0,"label":"硬"}, ...]
  ```

#### 4.1.3 `ThemeManager`（autoload，`scripts/core/theme_manager.gd`，**不写 `class_name`**）

- **信号**：`signal theme_changed(theme_id: String)`、`signal reduce_motion_changed(enabled: bool)`、`signal locale_changed(locale: String)`
- **方法签名**：
  ```gdscript
  func get_theme_id() -> String                                         # "day" | "night"
  func set_theme_id(theme_id: String) -> void                           # 同步写入 AppStore 并刷新 ClearColor
  func toggle_theme() -> void
  func color(token: String) -> Color                                    # 查 §3.1 TOKENS，缺失 push_error 回退 ink
  func build_godot_theme() -> Theme                                     # 生成按钮/面板/字体/间距统一 Theme
  func apply_to_control(root_ctrl: Control) -> void
  func is_reduce_motion() -> bool
  func set_reduce_motion(enabled: bool) -> void
  func get_locale() -> String                                           # "zh" | "en"
  func set_locale(locale: String) -> void
  ```

#### 4.1.4 `AudioManager`（autoload，`scripts/core/audio_manager.gd`，**不写 `class_name`**）

- **硬常量**：`const MAX_ALARM_DB := -10.0`（绝对上限，防止刺耳报警 `VS-09`、`OP-07`）
- **方法签名**：
  ```gdscript
  func play_click() -> void
  func play_success() -> void
  func play_alarm() -> void                                             # 若 muted 或 alarm_muted 为 true 直接返回
  func play_flip() -> void
  func set_muted(enabled: bool) -> void
  func set_alarm_muted(enabled: bool) -> void
  func is_muted() -> bool
  func is_alarm_muted() -> bool
  func get_last_played_event() -> String                                # 供无头测试断言静音不发事件（UI-34）
  ```

#### 4.1.5 `ModuleContract`（`class_name ModuleContract`，`scripts/core/module_contract.gd`，**零旁路完成门控 `PR-01..PR-04`**）

全项目唯一合法的通关出口；任何课程引擎必须通过 `ModuleContract` 实例校验真实模拟状态变更后才可标记完成：

- **常量**：
  ```gdscript
  const NON_COMPLETING_ACTIONS := [&"next", &"hint", &"ai_ask", &"view_animation", &"quiz_answer", &"open_help"]
  ```
- **信号**：`signal step_progressed(lesson_id: String, ratio: float)`、`signal lesson_completed(lesson_id: String, evidence: Dictionary)`、`signal action_rejected(lesson_id: String, reason_code: String)`
- **方法签名**：
  ```gdscript
  func _init(module_id: String, lesson_id: String, initial_snapshot: Dictionary, completion_predicate: Callable)
  func record_simulated_action(action_type: StringName, before_state: Dictionary, after_state: Dictionary) -> Dictionary
      # 1. 若 action_type in NON_COMPLETING_ACTIONS → 拒绝推进，返回 {"accepted": false, "completed": false, "code": "NON_SIM_ACTION"}
      # 2. 若 JSON.stringify(before_state) == JSON.stringify(after_state) → 状态未变，返回 {"accepted": false, "completed": false, "code": "NO_STATE_CHANGE"}
      # 3. 状态确实变化：_valid_action_count += 1；调用 completion_predicate.call(after_state)
      # 4. 仅当 _valid_action_count >= 1 且 predicate 返回 true 时置 _completed = true 并发射 lesson_completed
  func try_complete(current_state: Dictionary) -> bool
      # 只读检查：无有效动手操作前必返回 false（满足 PR-01 AC）
  func is_completed() -> bool
  func reset() -> Dictionary                                            # 清零计数与完成态，返回深拷贝 initial_snapshot（PR-04）
  ```
- **严格约束**：`ModuleContract` **绝不提供** `skip()`、`force_complete()`、`auto_pass()` 等任何旁路方法；`tests/no_bypass.gd` 会对整个 `game/scripts/` 扫描校验。

---

### 4.2 UI Shell 契约（`home.tscn` 与 `workspace_shell.tscn`）

#### 4.2.1 `Home`（`scripts/ui/home.gd`）

- 绑定三张大卡片（`CardSoft`→`software`、`CardHard`→`hardware`、`CardCode`→`pseudocode`）、设置按钮、主题切换、免责声明弹窗按钮（`PR-11` 免门控直接可读）与 AI 状态胶囊。
- 卡片点击后在 `≤ 300 ms` 内播放按压弹性缓动（减少动效开启时 0 ms）并调用 `AppRouter.open_module(...)`（`UI-02`）。

#### 4.2.2 `WorkspaceShell`（`scripts/ui/workspace_shell.gd`）

对外暴露统一控制接口，供硬件/软件/编程三个工作区调用：
```gdscript
signal rail_item_selected(item_id: String)
signal tray_slot_selected(slot_index: int, item_data: Dictionary)
signal hint_requested()
signal progress_scrubbed(new_value: float)                              # 爆炸图模式双向联动（HW-07）
signal ai_chat_requested(prompt_text: String)

func mount_content(scene_path: String) -> Node
func set_breadcrumbs(items: Array[Dictionary]) -> void                  # Finder 风格 + Back（UI-10）
func set_rail_items(items: Array[Dictionary], active_id: String) -> void # [{"id":"HW-03","num":"3","label":"配件标签","toggle":true,"on":true}]
func set_rail_collapsed(collapsed: bool, animate: bool = true) -> void  # 折叠状态同步 AppStore（UI-12）
func set_tray_items(items: Array[Dictionary], selected_id: String = "") -> void # 6 格分页（UI-14）
func set_tray_visible(visible_flag: bool) -> void
func set_progress(value: float, hint_text: String, chapter_text: String, scrubbable: bool = false) -> void # UI-15/16
func show_narrator(persona_data: Dictionary, text: String, is_offline: bool) -> void # UI-17，不遮挡操作目标
func open_narrator_for_target(target_id: String) -> void                # 双向触发①：先选物体 → 点讲解（OP-03）
func open_narrator_overview(module_id: String) -> void                  # 双向触发②：先点讲解 → 模块/整机总览（OP-03）
func update_narrator_target(target_id: String) -> void                  # 讲解开启期间点任意对象实时切换（无刷新打断）
func hide_narrator() -> void
func open_ai_drawer(prefill: String = "") -> void                       # UI-18，不暂停模拟（与讲解分离）
```

#### 4.2.3 关键子组件规格

- `NarratorLayer`（`scripts/ui/narrator_layer.gd`，又称 `InventorNarrator` 视图层，严格独立于 `AiChatDrawer`）：
  ```gdscript
  signal target_changed(target_id: String)
  signal closed()

  func open_for_target(target_id: String) -> void       # 立即请求并展示 target_id（如 hw.part.cpu / sw.topic.uninstall / cd.syntax.while）讲解
  func open_overview(module_id: String) -> void         # 立即展示 module_id（"hardware"|"software"|"pseudocode"）总览与默认引导，并保持开启态
  func set_target(target_id: String) -> void            # 仅当 is_open() == true 时响应舞台/界面内任意点击，实时切换当前讲解对象
  func is_open() -> bool
  func close() -> void
  ```
  约束：① 讲解气泡停靠于舞台边缘空白区且 `mouse_filter = MOUSE_FILTER_PASS`，**绝不阻挡**下层物体点选与拖拽；② 打开或切换讲解对象只读展示内容，**绝不改变任何模拟状态或触发通关**（`PR-01`）。
- `PartsTray`（`scripts/ui/parts_tray.gd`）：固定渲染 **6 个槽位**（`const PAGE_SIZE := 6`），超过 6 件自动启用 `PrevPageBtn`/`NextPageBtn` 横向翻页（`OP-11`）；选中槽位以 `tokens.accent` 3px 描边高亮；所有槽位与翻页键 ≥ `44×44 px`。
- `HatchedProgress`（`scripts/ui/hatched_progress.gd`）：`_draw()` 绘制圆角边框 + 45° 间距 `10 px` 的斜线填充；当 `scrubbable == true`（爆炸图激活时）响应触摸/鼠标横向拖动并发射 `progress_scrubbed(clampf(x / size.x, 0.0, 1.0))`。
- `RailPanel`（`scripts/ui/rail_panel.gd`）：顶部 `→ / ←` 折叠按钮切换展开宽度 `76 px` 与折叠宽度 `48 px`（折叠后仅保留箭头与重要编号，如白板右图保留 5、7）；最底部固定 `HintBulbBtn`（`💡`），点击仅发 `hint_requested` 弹气泡，**绝不改变模拟状态**（`UI-13`）。

---

### 4.3 硬件板块契约（`HW-B1..B4`、`HW-S1..S6`、`HW-01..07`、`HW-30..32`）

#### 4.3.1 `HardwareCatalog`（`class_name HardwareCatalog`，`scripts/hardware/hardware_catalog.gd`）

从 `res://data/parts.json` 加载 8 类零件与 3 种机箱档案（`HW-S1`：`case_atx_dual` ATX 双仓、`case_matx_mesh` mATX 网格、`case_itx_cube` ITX 方糖），**限制数值严禁代码硬编码**：

```gdscript
static func load_catalog(path: String = "res://data/parts.json") -> Dictionary
static func get_part(part_id: String) -> Dictionary                     # 未找到返回 {}
static func list_by_category(category: String) -> Array[Dictionary]
static func list_chassis_profiles() -> Array[Dictionary]                # 3 种机箱档案
static func list_categories() -> Array[String]                          # ["case","motherboard","cpu","cooler","ram","gpu","storage","psu"]
```

`data/parts.json` 单件 Schema：
```json
{
  "id": "cpu-r5-7600",
  "category": "cpu",
  "vendor": "AMD",
  "name": "Ryzen 5 7600",
  "short_name": "R5 7600",
  "price_cny": 1299,
  "color_hex": "#E8AB38",
  "inventor_id": "von_neumann",
  "summary": "6核12线程，AM5 插槽，TDP 65W，负责通用逻辑运算。",
  "specs": { "插槽": "AM5", "核心": "6C/12T", "功耗": "65W" },
  "metrics": { "socket": "AM5", "tdp": 65, "score": 78, "cores": 6, "threads": 12 }
}
```
机箱 `metrics` 必含：`form_factor`（`"ATX"|"mATX"|"ITX"`）、`supported_boards`（数组）、`gpu_max_mm`、`cooler_max_mm`、`psu_max_mm`。

#### 4.3.2 `PcCompat` 与 `PcPaste`（`scripts/hardware/pc_compat.gd`、`pc_paste.gd`）

- `PcCompat.check(installed_parts: Dictionary) -> Array[Dictionary]`：返回 `[{"level":"error"|"warn"|"info", "code":"socket_mismatch"|"ram_type_mismatch"|"board_form_factor"|"gpu_too_long"|"cooler_too_tall"|"psu_underpowered"|"missing_<cat>", "slot":"cpu", "text":"中文原因"}]`。**故意允许选错安装**，不禁止选择不兼容零件，而是通过报错码与 3D 红圈教学（`HW-S2`）。
- `PcPaste.evaluate(pattern_id: String, amount_ml: float, offset_cm: float, pressed_invalid: bool) -> Dictionary`：
  - 支持 4 种涂法：`dot`（中点法）、`line`（一条线）、`cross`（十字）、`spread`（刮平）（`HW-S3`）；
  - **NaN / Inf 净化**：若 `is_nan(amount_ml) or is_inf(amount_ml)` 归零并加告警；`amount_ml = clampf(amount_ml, 0.0, 0.5)`；
  - 拆除散热器必须把 `pressed_invalid = true`；失效状态下返回 `{"valid": false, "code": "paste_invalidated", "temp_penalty_c": 22.0, "text": "拆过散热器后硅脂已压损，需擦除重涂"}`。

#### 4.3.3 `HardwareCourseMachine`（`class_name HardwareCourseMachine`，`scripts/hardware/hardware_course_machine.gd`）

覆盖初级站 4 节核心基础课（`HW-B1..B4`），每课内持有一个 `ModuleContract` 实例，**纯函数式状态迁移 + 撤销栈**：

```gdscript
signal state_updated(lesson_id: String, state: Dictionary, feedback: Dictionary)
signal lesson_completed(lesson_id: String)

func start_lesson(lesson_id: String) -> Dictionary                      # "HW-B1" | "HW-B2" | "HW-B3" | "HW-B4"
func apply_action(action: Dictionary) -> Dictionary                     # 返回 {"ok":bool, "code":String, "text":String, "state":Dictionary, "completed":bool}
func undo() -> Dictionary                                               # 单步撤销（HW-B3, HW-B4, PR-04）
func reset_lesson() -> Dictionary                                       # 回到初始快照并重置 ModuleContract
func get_state() -> Dictionary
func get_progress_ratio() -> float                                      # 0.0 .. 1.0，仅随正确模拟状态增长
func is_lesson_completed(lesson_id: String) -> bool
```

四课核心动作与完成谓词（精确对齐 `PROJECT_DESCRIPTION.md` §4.1.1）：
- **`HW-B1`（认识设备/标签/分类箱）**：动作 `place_desk_item(item_id)`（含干扰项 `"all_in_one"` 被拒）、`attach_label(item_id, label_id)`、`sort_card(card_id, bin_id)`（4 张卡投入计算/记忆/图形/长期存储，放错弹回给原因）。完成：`4 设备在位 && 4 标签全对 && 4 卡全分对`。
- **`HW-B2`（线缆连接：PC 翻面 + PS5）**：动作 `flip_case(to_rear: bool)`、`plug_cable(device: "pc"|"ps5", cable: "hdmi"|"dp"|"usb", port: String)`、`unplug_cable(port: String)`。防呆：DP 插 HDMI 拒插；PC 必须先翻到背面才可操作独显口；插主板核显口给出误区提示不通关；插独显口且两端匹配使屏幕点亮。完成：`pc_display_lit && ps5_display_lit`。
- **`HW-B3`（屏幕保养 6 步顺序）**：严格顺序 `power_off` → `unplug_power` → `pick_tool("microfiber")`（纸巾/腐蚀液拦截回退）→ `pick_pressure("gentle")`（重压拦截回退）→ `wipe_zone("top"|"mid"|"bottom")`（三区全擦）→ `return_tool`。乱序不推进，带电擦拭报错回退。
- **`HW-B4`（入门装机）**：动作 `install_entry_part(part_id, slot_id)`、`remove_entry_part(slot_id)`。槽位：`cpu_slot`、`ram_slot`、`gpu_slot`；错槽拦截并说明，标注“仅模拟，不代表真实兼容”。完成：三件均在正确槽位。

#### 4.3.4 `PCBuilderEngine`（`class_name PCBuilderEngine`，`scripts/hardware/pc_builder_engine.gd`）

服务于自由练习装机（`HW-02`，无模板）、学习页（`HW-04`）与进阶工作室（`HW-S1..S6`）：

```gdscript
signal parts_changed(installed: Dictionary)
signal errors_updated(issues: Array[Dictionary])                        # 实时驱动 3D 红圈（HW-06）
signal post_evaluated(result: Dictionary)
signal mode_changed(mode: String)                                       # "learn" | "practice" | "studio"

func set_mode(mode: String) -> void
func select_chassis(case_part_id: String) -> Dictionary                 # 切 ATX/mATX/ITX 档案（HW-S1）
func try_place(part_id: String, target_slot: String) -> Dictionary      # 拖拽与点选-点目标统一入口！（HW-02）
    # 错槽（如 ram 放入 cpu 槽）：返回 {"ok":false,"code":"wrong_slot","alarm":true,"slot":target_slot,"text":...}
    # 正确类别但参数不兼容（如 AM5 CPU 放 LGA1700 主板）：在 studio/practice 允许装入但立即发 error 标红（HW-S2）
func remove_part(slot_id: String) -> Dictionary                         # 若拆除 cooler 自动置 paste.pressed_invalid = true（HW-S3）
func apply_thermal_paste(pattern_id: String, amount_ml: float, offset_cm: float = 0.0) -> Dictionary
func clean_thermal_paste() -> void
func set_airflow(cooler_dir: String, psu_intake: String) -> Dictionary  # "rear_exhaust"|"front_conflict", "bottom_fresh"|"inside_hot"（HW-S4）
func set_rear_wiring(cable_id: String, state: Variant) -> Dictionary    # "psu_ac":bool, "psu_switch":bool, "display_port":"gpu"|"mb"|"none", "front_panel":bool（HW-S5）
func run_post() -> Dictionary                                           # HW-S6 POST 5 级沙盘
    # 返回 {"stage":"no_power"|"error_led"|"no_display"|"thermal_throttle"|"boot_ok", "temp_c":float, "power_w":int, "issues":[...], "summary":String}
func undo() -> Dictionary
func reset() -> void
func get_snapshot() -> Dictionary                                       # 只读快照，供 AI 装机清单/报错解释使用
```

**POST 5 级确定性判定（`HW-S6`）**：
1. `no_power`：缺 `psu`，或背面 `psu_ac == false`，或 `psu_switch == false`，或 `front_panel == false`；
2. `error_led`：缺少 `motherboard`/`cpu`/`ram`，或 `PcCompat` 存在 `level == "error"`（插槽/内存代数/功率不足等）；
3. `no_display`：缺少 `gpu`（无核显配置）或 `display_port == "none"` 或独显已装却插在 `"mb"` 核显口；
4. `thermal_throttle`：缺少 `cooler`，或未涂硅脂 / 硅脂失效，或 `temp_c >= 95.0`（由 CPU TDP + 硅脂覆盖惩罚 + 风道朝向惩罚确定性计算：`base_38 + tdp * 0.35 + paste_penalty + airflow_penalty`，其中冲突风道 `+14°C`、电源吸热风 `+6°C`）；
5. `boot_ok`：以上全部通过，屏幕切换 `"post_ok"`。

#### 4.3.5 `ExplodeController` 与 `LabelProjector`（`WP-09`）

- `ExplodeController`（`class_name ExplodeController`，`scripts/hardware/explode_controller.gd`）：
  ```gdscript
  func load_offsets(path: String = "res://data/explode_offsets.json") -> void
  func set_active(enabled: bool) -> void
  func set_progress(p: float) -> void                                   # 0.0(全炸开) .. 1.0(全装回)
  func get_progress() -> float
  static func compute_part_position(rest_pos: Vector3, offset_cm: Vector3, start_p: float, end_p: float, progress: float) -> Vector3
  func apply_to_nodes(part_nodes: Dictionary, rest_positions: Dictionary) -> void
  ```
- `LabelProjector`（`class_name LabelProjector`，`scripts/hardware/label_projector.gd`）：
  ```gdscript
  func set_enabled(enabled: bool) -> void                               # HW-03 一键开关
  func is_enabled() -> bool
  static func project_point(cam: Camera3D, world_pos: Vector3, viewport_size: Vector2, is_rear_view: bool, part_face: String) -> Dictionary
      # part_face: "front" | "rear" | "both"
      # 返回 {"visible": bool, "screen_pos": Vector2}；相机背面或非当前朝向面返回 visible=false（HW-03 AC）
  func update_labels(cam: Camera3D, targets: Array[Dictionary], overlay: Control, is_rear_view: bool) -> void
      # 自动做 2D 避让（相邻名牌垂直错开 28px）且 mouse_filter=IGNORE，不遮挡点选目标
  ```

---

### 4.4 软件板块契约（`SW-01..06`）

#### 4.4.1 `VirtualOsState` 与 `SoftwareSandboxEngine`（`scripts/software/software_sandbox_engine.gd`）

**100% 纯内存模拟**，绝不调用 `OS.execute` 或读写 `user://` 以外路径（`PR-07`）。支持三种皮肤数据驱动：`windows` / `ios` / `android`（`UI-30`）。

```gdscript
signal os_state_changed(os_state: Dictionary, feedback: Dictionary)
signal scenario_completed(scenario_id: String)

func set_os_skin(skin: String) -> void                                  # "windows" | "ios" | "android"
func get_os_skin() -> String
func start_scenario(scenario_id: String) -> Dictionary                  # "SW-01" .. "SW-06"
func apply_action(action: Dictionary) -> Dictionary                     # 统一经 ModuleContract 校验状态变更
func undo() -> Dictionary
func reset_scenario() -> Dictionary
func get_os_state() -> Dictionary
```

6 个主题的精确动作与完成条件（对齐 `PROJECT_DESCRIPTION.md` §4.2）：
- **`SW-01`（黑白模式）**：`{"type":"toggle_virtual_theme", "mode":"dark"|"light"}`。虚拟系统外观状态真实变更即完成。
- **`SW-02`（三系统安装 / 卸载 + 快捷方式陷阱）**：
  - 安装：`{"type":"install_app", "app_id":"demo_reader", "source":"official_store"}`；
  - **快捷方式陷阱（Windows）**：`{"type":"delete_desktop_shortcut", "app_id":"demo_reader"}` → `desktop_shortcuts` 移除、进入 `recycle_bin`，但 `installed_apps` **仍保留** `demo_reader`！返回提示「你只删除了桌面快捷方式，程序仍在电脑里！可以从回收站还原，或到『设置 → 应用』真正卸载」，**不通关**；
  - 回收站还原：`{"type":"restore_from_recycle_bin", "item_id":"demo_reader.lnk"}` → 快捷方式回到桌面；
  - 真正卸载：`{"type":"uninstall_app", "app_id":"demo_reader", "via":"settings_apps"|"long_press_remove"}` → 从 `installed_apps` 移除，此时达成完成条件（`not installed_apps.has("demo_reader")`）。
- **`SW-03`（正版软件查找）**：搜索结果含 1 个官方站/商店 + 2 个山寨捆绑下载站（仿冒域名、无认证、带「高速下载器」勾选）；点山寨站触发 `{"ok":false, "code":"fake_site_trap"}` 模拟中招弹窗并回退；必须选官方来源并完成安装才通关。
- **`SW-04`（快捷键）**：模拟文档输入误删后，Windows 接收真实按键 `Ctrl+Z` 或触屏快捷键栏按钮 `{"type":"shortcut", "combo":"undo"}`（iOS/Android 支持长按撤销/双指撤销按钮）；文档文本恢复原内容才完成。
- **`SW-05`（Windows 开机失败修复模拟）**：虚拟开机进入 `boot_failed`（原因：插入了非启动 U 盘）；乱点“格式化重装”给出风险后果并阻止；动作 `{"type":"unplug_usb", "device":"usb_stick_1"}` → `{"type":"virtual_reboot"}` 进入 `boot_ok` 完成；界面常显「安全求助出口」按钮（只读指导何时找家长/老师/售后，不跳过）。
- **`SW-06`（基础概念）**：涵盖虚拟 WPS/文档保存（`dirty == true` → `{"type":"save_doc"}` → `dirty == false` 且虚拟文件树版本号 +1）、防诈骗短信/弹窗识别（选“核实官方渠道并拒绝验证码”）、只读虚拟终端概念演示（白名单 `help`/`dir`/`echo` 仅返回静态文本）。

---

### 4.5 伪代码板块契约（`CD-01..08`，初版原型；重构扩充至 `CD-01..12`）

> **重构升级说明**：本小节（原 WPS 04 `#` 注释与极简子集契约）**仅为初版原型设计**，经实测审计已确认存在多项语法与防旁路缺陷。后续重构已升级并统一以 [PSEUDOCODE_IDE_REDESIGN_SPEC.md](PSEUDOCODE_IDE_REDESIGN_SPEC.md) 中的 **VS Code 风格双根/分屏工作区 + 官方剑桥 0478（2026–2028 默认）/ 9618（2027–2029 可选）伪代码规范**（`//` 注释、`←`/`<-` 兼容、完整声明/数组/分支/循环/子程序/文件操作与内置函数、交互式 `INPUT`、Trace Table、Array Grid 及防旁路门控）为准；本节原有的安全白名单（禁止 `Expression` / `OS.execute`）、分帧步进（`start_stepped` / `tick_budget` / `cancel`）与资源上限原则继续保留并升级执行。

**严格白名单 AST 解释器，禁止 `Expression` / `eval` / `OS.execute` / 真实文件读写**。

#### 4.5.1 语法与硬限制常量（与 WPS 04 第 3–4 节完全一致）

- 语句（全大写关键字，每行一条）：`name <- expr`、`OUTPUT expr`、`IF expr THEN ... [ELSE ...] ENDIF`、`WHILE expr DO ... ENDWHILE`；`#` 行注释（双引号字符串内的 `#` 为普通字符）。
- 类型：整数（`-1000000 .. 1000000`，整数字面量 `0..1000000`，不支持一元负号，超界报 `INT_OVERFLOW`）、字符串（双引号，无转义，支持中文/空格/`#`，不支持拼接，仅支持 `=`/`<>`）、布尔值（仅由比较 `=`/`<>`/`<`/`<=`/`>`/`>=` 产生，输出固定 `TRUE`/`FALSE` 不随语言变）。
- 硬资源上限（写入 `PseudoInterpreter` 常量）：
  - `MAX_SOURCE_BYTES := 65536`（超限 `SOURCE_LIMIT`）
  - `MAX_STRING_CHARS := 4096`（超限 `STRING_LIMIT`）
  - `MAX_AST_NODES := 10000`、`MAX_NESTING_DEPTH := 32`（超限 `STRUCTURE_LIMIT`）
  - `MAX_STEPS := 10000`（每求值一个表达式节点、执行/检查一个语句节点计 1 步，超限 `STEP_LIMIT`）
  - `MAX_WALL_MS := 2000`（墙钟兜底，超限 `TIME_LIMIT`）
  - `MAX_OUTPUT_LINES := 1000`、`MAX_OUTPUT_BYTES := 65536`（先到生效，超限 `OUTPUT_LIMIT`）
  - `MAX_VFS_FILES := 10`（每个 ≤ 64 KiB，仅内存 `PseudoVfs`）

#### 4.5.2 核心类签名

```gdscript
# scripts/pseudocode/pseudo_lexer.gd (class_name PseudoLexer)
static func tokenize(source: String) -> Dictionary
# 返回 {"ok": bool, "tokens": Array[Dictionary], "error": Dictionary}
# token: {"type": String, "value": Variant, "line": int, "col": int} (行列 1-based，Unicode 字符计列)

# scripts/pseudocode/pseudo_parser.gd (class_name PseudoParser)
static func parse(tokens: Array[Dictionary]) -> Dictionary
# 返回 {"ok": bool, "ast": Array[Dictionary], "node_count": int, "error": Dictionary}

# scripts/pseudocode/pseudo_interpreter.gd (class_name PseudoInterpreter)
func run_sync(source: String, locale: String = "zh", step_limit: int = MAX_STEPS) -> Dictionary
func start_stepped(source: String, locale: String = "zh") -> Dictionary   # 分片执行，供 UI 随时点「停止」取消！
func tick_budget(max_steps_per_frame: int = 250) -> Dictionary            # 每帧推进 250 步，不冻结界面
func cancel() -> Dictionary                                               # 立即置 status="cancelled"
# 统一返回结构：
# {
#   "status": "success" | "error" | "cancelled" | "running",
#   "output": Array[String],                                              # 纯文本行，绝不当作 BBCode/HTML
#   "steps_used": int,
#   "error": {"code": String, "line": int, "column": int, "message": String}  # 无错为空字典 {}
# }

# scripts/pseudocode/pseudo_vfs.gd (class_name PseudoVfs)
func create_file(name: String, content: String = "") -> Dictionary        # 超 10 个或 >64KiB 返回 {"ok":false,"code":"VFS_LIMIT"}
func switch_file(name: String) -> Dictionary
func update_content(name: String, content: String) -> Dictionary
func delete_file(name: String) -> Dictionary
func list_files() -> Array[String]
func reset_defaults(defaults: Array[Dictionary]) -> void

# scripts/pseudocode/pseudo_errors.gd (class_name PseudoErrors)
static func format_error(code: String, locale: String, line: int, col: int, detail: String = "") -> Dictionary
# 错误码示例：SOURCE_LIMIT, STRING_LIMIT, STRUCTURE_LIMIT, UNEXPECTED_TOKEN, UNCLOSED_BLOCK,
# UNDEFINED_VAR, TYPE_MISMATCH, NON_BOOL_CONDITION, INT_OVERFLOW, UNSUPPORTED_SYNTAX,
# STEP_LIMIT, TIME_LIMIT, OUTPUT_LIMIT, CANCELLED
```

- **防旁路通关（`CD-07`、PC13）**：`PseudoIde` 记录当前关卡的 `default_source_hash`；仅当 `sha256(current_source) != default_source_hash` 且 `result.status == "success"` 且 `result.output` 满足关卡断言时，才向 `ModuleContract` 提交模拟动作并判定通关；只点运行默认示例绝不通关。
- **触屏符号条（`CD-05`）**：按钮 `<-`、`<>`、`<=`、`>=`、`"`、`(`、`)`、`  `（缩进）均 ≥ `48×44 px`，点击在 `CodeEdit` 光标处仅插入符号，绝不自动补全答案。
- **P2 原理动画槽（`CD-08`）**：预留 `PrincipleSlot` 面板接口 `load_principle_demo("cpu_fetch_decode_exec" | "tls_handshake")`，需用户逐步点按并摆放/连接元素推进，仅观看不触发完成。

---

### 4.6 AI 教练与发明家人设契约（`AI-01..11`）

#### 4.6.1 `DeepSeekClient`（autoload，`scripts/ai/deepseek_client.gd`，**不写 `class_name`**）

- **信号**：`signal response_ready(request_id: String, result: Dictionary)`
- **配置与密钥加载（`AI-05`、`AI-10`、`PR-12`）**：
  1. 优先读取 `user://ai_config.json`（不入库、写入 `.gitignore`），其次读取环境变量 `OS.get_environment("DEEPSEEK_API_KEY")` 与 `OS.get_environment("DEEPSEEK_BASE_URL")`；
  2. 支持两种接入模式：`mode = "direct"`（比赛本地演示直连 `https://api.deepseek.com/chat/completions`）或 `mode = "proxy"`（生产发布指向团队后端代理，客户端不持密钥，对齐 [REUSE_AUDIT.md](REUSE_AUDIT.md) §2）；
  3. 模型名从配置 `model` 读取（默认 `"deepseek-chat"`，不写死）；
  4. **日志脱敏**：任何 `push_warning` / `print` 均禁止输出 Header 或密钥片段。
- **四类任务与「全部讲解」请求体白名单（`AI-01..04`、`AI-11`、`OP-03`）**：
  ```gdscript
  # 仅允许白名单字段进入请求体，严禁发送文件路径、系统信息、账号或无关存档
  func request_target_explain(target_id: String, context_summary: String = "") -> String   # 覆盖 hw.* / sw.* / cd.* 全对象双向触发
  func request_module_overview(module_id: String, context_summary: String = "") -> String  # 模块/整机总览（hw.overview / sw.overview / cd.overview）
  func request_inventor_explain(part_id: String, context_summary: String = "") -> String   # 兼容简写：内部归一化为 hw.part.<part_id> 调用 request_target_explain
  func request_error_explain(error_code: String, part_summary: String) -> String           # 限 <=120 字，禁含“已帮你修复”
  func request_build_checklist(installed_names: Array[String], issues: Array[String]) -> String
  func request_general_chat(user_question: String, topic_tag: String) -> String            # 独立抽屉，拒绝代做通关/生成视频
  func set_transport_override(fn: Callable) -> void                                        # 无头单测注入，禁止单测联网
  func get_quota_status() -> Dictionary                                                    # {"minute_left":int,"session_left":int,"daily_left":int,"online_ready":bool}
  ```
- **统一响应结构**：
  ```json
  {
    "ok": true,
    "source": "online" | "cache" | "offline_fallback",
    "fallback_reason": "" | "ai_disabled" | "no_key" | "rate_limited" | "budget_exhausted" | "timeout" | "http_error" | "bad_json",
    "text": "简洁中文回答文本",
    "disclaimer": "AI 扮演的历史人物，非真实言论"
  }
  ```
- **成本、缓存与 8 秒回退硬参数（对齐 `REUSE_AUDIT.md` §3.1 与 `AI-06..09`）**：
  - `AiCache`：键为 `sha256(task + "|" + payload_json)`，TTL `600 s`（10 分钟），容量上限 `100` 条 LRU；命中直接返回 `source = "cache"`，零网络请求；
  - `AiRateLimiter`：滑动窗口 **每分钟 12 次**、**单会话 40 次**、**每日预算封顶（默认 40 次，可在 `AppStore` 调整）**；超限直接走 `OfflineCoach`；
  - `HTTPRequest.timeout = 8.0`，请求体 `max_tokens = 220`；超时、断网、缺 Key、HTTP 非 200、JSON 非法均静默切 `OfflineCoach`，界面以小字标注「离线讲解」，绝不弹窗打断学习。

#### 4.6.2 `data/inventors.json` 与 `data/explanations.json` 全模块讲解 Schema（`AI-01`、`OP-03`、`OP-09`）

使用**原创卡通头像**（`TexKit.inventor_avatar(id)` 程序化生成）避免肖像权问题，并在气泡固定标注「AI 扮演的历史人物/引导角色，非真实言论」。两份 JSON 分离「人设」与「全对象词条」，确保 `hw.*`、`sw.*`、`cd.*` 100% 离线确定性覆盖：

1. **`game/data/inventors.json`（人设库）**：
```json
{
  "inventors": [
    {
      "id": "von_neumann",
      "name": "冯·诺依曼（卡通讲解员）",
      "era": "1945 年 · 存储程序体系",
      "mapped_prefixes": ["hw.part.cpu", "hw.part.motherboard", "hw.overview", "cd.principle.fde"],
      "tone": "温和启发式，喜欢用厨房和菜谱打比方",
      "forbidden": ["不代做装机步骤", "不编造未验证真实引语", "不推荐具体购买链接"],
      "disclaimer": "AI 扮演的历史人物，非真实言论"
    }
  ]
}
```
2. **`game/data/explanations.json`（「全部讲解」统一词条索引，全模块对象命名空间）**：
```json
{
  "entries": {
    "hw.overview": {
      "title": "整机与硬件总览",
      "persona_id": "von_neumann",
      "offline_text": "一台电脑就像协作的团队：CPU 负责思考计算，内存暂存手头任务，硬盘长期保管资料，主板与电源把大家连在一起。点按任意部件可立即切换讲解！",
      "safety_note": "教学模拟仅供参考，真实装机前请务必断电并参考官方说明书。"
    },
    "hw.desk.monitor": { "title": "显示器", "persona_id": "display_guide", "offline_text": "负责把电脑算出的画面显示给你看；接线时要注意区分 HDMI 与 DP 接口。", "safety_note": "" },
    "hw.part.cpu": { "title": "处理器（CPU）", "persona_id": "von_neumann", "offline_text": "CPU 负责指令运算，安装前要核对主板插槽型号，并涂好硅脂再压散热器。", "safety_note": "" },
    "hw.rear.gpu_io": { "title": "独立显卡视频输出口", "persona_id": "gpu_guide", "offline_text": "装了独显后显示器线必须插在机箱下方横排的独显口，插主板口会导致没发挥独显或黑屏。", "safety_note": "" },
    "sw.overview": { "title": "软件与系统操作总览", "persona_id": "os_guide", "offline_text": "不同系统（Windows/iOS/Android）的界面不同，但安装、卸载、保存和排障思路相通。点按任意模拟控件可实时查看讲解！", "safety_note": "面对真实设备重要数据故障，请停止模拟并联系家长、老师或官方售后。" },
    "sw.topic.shortcut_trap": { "title": "桌面快捷方式 ≠ 软件本体", "persona_id": "os_guide", "offline_text": "把桌面图标拖进回收站只删了入口，程序还占着空间；真正卸载要进『设置 → 应用』。", "safety_note": "" },
    "cd.overview": { "title": "伪代码与计算机原理总览", "persona_id": "ada_guide", "offline_text": "伪代码用接近自然语言的固定规则表达步骤，不依赖特定编程语言。点按语法块或报错项即可实时讲解！", "safety_note": "" },
    "cd.syntax.while": { "title": "WHILE 循环", "persona_id": "ada_guide", "offline_text": "每次进入循环前检查条件是否为真；别忘了在循环体内更新计数器，否则会触发步数上限保护。", "safety_note": "" }
  }
}
```
覆盖范围硬要求（`WP-10` 自测断言）：
- **`hw.*`**：`hw.overview` + 基础 4 课设备/线材/接口/保养工具（`hw.desk.*` / `hw.cable.*` / `hw.care.*`）+ 装机工坊全部 8 类配件（`hw.part.*`）+ 背面 5 端口（`hw.rear.*`）；
- **`sw.*`**：`sw.overview` + 三系统概念（`sw.os.windows` / `sw.os.ios` / `sw.os.android`）+ 6 主题词条（`sw.topic.theme` / `sw.topic.uninstall` / `sw.topic.shortcut_trap` / `sw.topic.genuine` / `sw.topic.shortcuts` / `sw.topic.boot_repair` / `sw.topic.save_doc`）；
- **`cd.*`**：`cd.overview` + 核心语法（`cd.syntax.assign` / `output` / `if` / `while`）+ 常见报错解释（`cd.error.*`）+ 原理动画对象（`cd.principle.fde` / `cd.principle.tls`）。
- 未知 `target_id` 回退至所属模块 `*.overview`，绝不返回空字符串或报错崩溃。

---

## 5. 开发工单（16 个独立、文件互斥工单，面向 DeepSeek 友好实现）

> **并行规则**：除 `game/project.godot` 作为受控的按段追加集成点（仅 `WP-01` 初始化、`WP-03`/`WP-04`/`WP-10` 各自追加自己的 autoload/`main_scene` 行，见 §1.2）外，其余每个工单拥有**完全互斥的输出文件列表**；编码模型只可创建/修改本工单「输出文件」，只读参考「输入文件」。标注 `DeepSeek ok` 的工单可直接交给较弱编码模型单次完成；标注 `needs strong-model review` 的工单涉及 3D 管线、跨状态机集成或递归解析器，DeepSeek 实现后须由强模型复核关键逻辑与边界。

| 工单 / TODO | 名称 | 里程碑 / 优先级 | 适配模型 | 依赖 |
| --- | --- | --- | --- | --- |
| `WP-01` / `T-040` | Godot 4.6 工程骨架、`AppStore` 与 `AppRouter` | M0 / P0 | `DeepSeek ok` | 无 |
| `WP-02` / `T-041` | `ModuleContract` 零旁路门控、`PointerRouter` 与 `SafeAreaUtil` | M0 / P0 | `DeepSeek ok` | `WP-01` |
| `WP-03` / `T-042` | `ThemeManager`（暖纸/石墨）、`AudioManager`（封顶音频）与 `UIKit` | M0 / P0 | `DeepSeek ok` | `WP-01` |
| `WP-04` / `T-043` | 首页（软/硬/编）与统一工作区外壳 `workspace_shell` | M0 / P0 | `needs strong-model review` | `WP-02`, `WP-03` |
| `WP-05` / `T-044` | 硬件目录 JSON、三机箱布局、`PcCompat` 与 `PcPaste` | M1 / P0 | `DeepSeek ok` | `WP-01` |
| `WP-06` / `T-045` | `HardwareCourseMachine`（HW-B1..B4）与 `PCBuilderEngine`（HW-S2..S6） | M1 / P0 | `needs strong-model review` | `WP-02`, `WP-05` |
| `WP-07` / `T-046` | 3 渲 2 着色器（4 阶 toon/描边/红圈）、倒角几何、程序化贴图与 `PcModels` | M1 / P0 | `needs strong-model review` | `WP-03`, `WP-05` |
| `WP-08` / `T-047` | 硬件 3D 舞台（0↔π 翻转、双通道拖/点选、实时报错红圈）与工作区接线 | M1 / P0 | `needs strong-model review` | `WP-04`, `WP-06`, `WP-07` |
| `WP-09` / `T-048` | 爆炸图控制器（`HW-07`）与 3D→2D 配件名牌投影（`HW-03`） | M2 / P1 | `DeepSeek ok` | `WP-07`, `WP-08` |
| `WP-10` / `T-049` | `DeepSeekClient`、缓存/限流/预算、8s 离线兜底与发明家人设（`AI-01..11`） | M2 / P0 | `DeepSeek ok` | `WP-01`, `WP-04` |
| `WP-11` / `T-050` | 软件纯内存虚拟系统引擎 `SoftwareSandboxEngine`（`SW-01..06`） | M3 / P1 | `DeepSeek ok` | `WP-02` |
| `WP-12` / `T-051` | 软件板块三系统虚拟桌面 UI（Win/iOS/Android + 快捷方式陷阱 + 开机修复） | M3 / P1 | `DeepSeek ok` | `WP-04`, `WP-11` |
| `WP-13` / `T-052` | 伪代码手写词法/语法/白名单解释器、内存 VFS 与中英错误（`CD-01..06`） | M3 / P1 | `needs strong-model review` | `WP-01` |
| `WP-14` / `T-053` | 伪代码 IDE 界面、触屏符号条、软键盘避让、防旁路门控与 P2 动画槽 | M3 / P1 | `DeepSeek ok` | `WP-02`, `WP-04`, `WP-13` |
| `WP-15` / `T-054` | 全量无头回归套件（`run_all`、`smoke_scenes`、`no_bypass`、`model_budget`）与截图工具 | M4 / P0 | `DeepSeek ok` | `WP-08`~`WP-14` |
| `WP-16` / `T-055` | iPadOS 原生导出预设（Metal `mobile`）、Mac 出包手册验证与赛事交付物（`D1..D6`）对齐 | M4 / P0 | `needs strong-model review` | `WP-15` |

以下为各工单的**自包含实施规格**（DeepSeek 直接按此执行）：

#### `WP-01`（`T-040`）：Godot 4.6 工程骨架、`AppStore` 与 `AppRouter`
- **适配**：`DeepSeek ok`｜**依赖**：无
- **输入（只读）**：本文 §1.2、§4.1.1–4.1.2；参考 `git show github/lihaoyuan114-FedoraChan-godot:game/scripts/core/store.gd` 与 `router.gd`
- **输出（互斥）**：`game/project.godot`（仅登记 `AppStore`/`AppRouter`，暂不写 `run/main_scene`）、`game/icon.svg`、`game/scripts/core/app_store.gd`、`game/scripts/core/app_router.gd`、`game/tests/test_assert.gd`、根 `.gitignore` 追加 Godot 忽略项
- **必备签名**：§4.1.1 `AppStore` 全部方法、§4.1.2 `AppRouter` 全部方法；`TestAssert` 必须 `class_name TestAssert` 且 `extends SceneTree`，提供 `func _initialize() -> void: print("PASS test_assert"); quit(0)` 及 `static func eq/is_true/is_false/fail(...)`（满足 Godot 4.6 `-s` 运行规范）
- **边界条件**：损坏 JSON 回退默认快照不崩溃；`schema_version` 缺失时升级到 `1`；`AppRouter.back()` 在首页调用返回 `false` 不报错；autoload 不写 `class_name`；`project.godot` 不提前引用尚未创建的 autoload 或主场景
- **无头验收命令**：`godot --headless --path game --import && godot --headless --path game -s res://tests/test_assert.gd`
- **预期输出**：打印 `PASS test_assert`，退出码 `0`，无 `Class hides an autoload` / 缺失资源 / `Parser Error`

#### `WP-02`（`T-041`）：`ModuleContract`、`PointerRouter` 与 `SafeAreaUtil`
- **适配**：`DeepSeek ok`｜**依赖**：`WP-01`
- **输入**：本文 §1.3、§1.5、§4.1.5
- **输出**：`game/scripts/core/module_contract.gd`、`game/scripts/core/pointer_router.gd`、`game/scripts/core/safe_area.gd`、`game/tests/test_core.gd`
- **必备签名**：`ModuleContract`（§4.1.5）、`PointerRouter`（§1.5）、`SafeAreaUtil.compute_margins` & `compute_keyboard_inset`（§1.3）
- **边界条件**：向 `ModuleContract` 连续提交 `hint`/`next`/`ai_ask`/`quiz_answer` 或前后状态相同的动作，`try_complete()` 必返回 `false`；`reset()` 后完成态清零；模拟刘海 `Rect2i(44,0,1192,734)` 返回 `left>=38`；软键盘 `300px` 返回正整数 inset
- **无头验收命令**：`godot --headless --path game -s res://tests/test_core.gd`
- **预期输出**：`PASS test_core (all assertions passed)`，退出码 `0`

#### `WP-03`（`T-042`）：`ThemeManager`、`AudioManager` 与 `UIKit`
- **适配**：`DeepSeek ok`｜**依赖**：`WP-01`
- **输入**：本文 §3.1、§3.2、§3.9、§4.1.3–4.1.4
- **输出**：`game/scripts/core/theme_manager.gd`、`game/scripts/core/audio_manager.gd`、`game/scripts/core/ui_kit.gd`、`game/tests/test_theme_audio.gd`、`game/project.godot`（仅向 `[autoload]` 追加 `ThemeManager` 与 `AudioManager` 两行）
- **必备签名**：`ThemeManager`（§4.1.3）、`AudioManager`（§4.1.4）、`UIKit.make_style(kind, tokens)`、`UIKit.make_button(text, min_size)`、`UIKit.make_card(title, subtitle)`
- **边界条件**：夜间模式不包含 `#000000` 或 `#FFFFFF`（`VS-02`）；`AudioManager.MAX_ALARM_DB <= -10.0`；开启 `alarm_muted` 调用 `play_alarm()` 后 `get_last_played_event()` 为 `""`；`UIKit.make_button("x", Vector2(20, 20))` 自动抬升至 `>= Vector2(44, 44)`
- **无头验收命令**：`godot --headless --path game -s res://tests/test_theme_audio.gd`
- **预期输出**：`PASS test_theme_audio`，退出码 `0`

#### `WP-04`（`T-043`）：首页（软/硬/编）与通用工作区外壳 `workspace_shell`
- **适配**：`needs strong-model review`（锚点与安全区复杂）｜**依赖**：`WP-02`, `WP-03`
- **输入**：本文 §2.2.1–2.2.3、§4.2、`界面设计01-01.jpg` / `01-02.jpg` 规格
- **输出**：`game/scenes/app/home.tscn`、`game/scenes/app/workspace_shell.tscn`、`game/scenes/ui/{rail_item,tray_slot,hatched_progress,narrator_bubble,ai_chat_drawer,settings_modal}.tscn`、`game/scripts/ui/{safe_area_root,home,workspace_shell,breadcrumb_bar,rail_panel,parts_tray,hatched_progress,narrator_layer,ai_chat_drawer,settings_modal}.gd`、`game/tests/test_ui_shell.gd`、`game/project.godot`（仅向 `[application]` 追加 `run/main_scene="res://scenes/app/home.tscn"` 一行）
- **必备签名**：§4.2.2 `WorkspaceShell` 全部方法与信号、§4.2.3 `NarratorLayer` 双向触发 API（`open_for_target`/`open_overview`/`set_target`/`is_open`/`close`）；`SafeAreaRoot`（`scripts/ui/safe_area_root.gd`）必须导出 `@export var avoid_virtual_keyboard: bool = false`（供 §1.3 与 `WP-14` 启用软键盘避让）
- **边界条件**：1024×768 与 1366×768 下三张首页卡等宽、点击区 ≥ `120×120`；托盘固定 6 格可见，传入 9 件零件自动分页；点击灯泡按钮仅发 `hint_requested` 不改外部状态；`NarratorLayer` 在 `open_overview` 打开后调用 `set_target` 实时切换目标，`close()` 后 `set_target` 不意外弹出；所有可见 `BaseButton` `custom_minimum_size >= Vector2(44, 44)`；设置弹窗含 `UI-30..34` 与减少动效开关
- **无头验收命令**：`godot --headless --path game -s res://tests/test_ui_shell.gd`
- **预期输出**：`PASS test_ui_shell`，退出码 `0`

#### `WP-05`（`T-044`）：硬件目录 JSON、三机箱布局、`PcCompat` 与 `PcPaste`
- **适配**：`DeepSeek ok`｜**依赖**：`WP-01`
- **输入**：本文 §4.3.1–4.3.2；参考旧分支 `pc_catalog.gd`、`pc_layout.gd`、`pc_compat.gd`、`pc_paste.gd` 与 `archive/pc-coach-mobile/src/domain/catalog.ts`
- **输出**：`game/data/parts.json`、`game/scripts/hardware/{hardware_catalog,pc_layout,pc_compat,pc_paste}.gd`、`game/tests/test_hardware_catalog_compat.gd`
- **必备签名**：§4.3.1–4.3.2 全部静态方法
- **边界条件**：8 类每类至少 2 款零件（含可制造不兼容的 AM5/LGA1700、DDR4/DDR5、超长显卡、超高散热器、小瓦数电源）；3 种机箱档案（ATX/mATX/ITX）限值均来自 JSON；`PcPaste.evaluate` 传入 `NAN`/`INF` 不产生 NaN 温度；`pressed_invalid=true` 必返回 `valid=false`
- **无头验收命令**：`godot --headless --path game -s res://tests/test_hardware_catalog_compat.gd`
- **预期输出**：`PASS test_hardware_catalog_compat`，退出码 `0`

#### `WP-06`（`T-045`）：`HardwareCourseMachine`（HW-B1..B4）与 `PCBuilderEngine`（HW-S2..S6）
- **适配**：`needs strong-model review`（状态机穷举与零旁路关键）｜**依赖**：`WP-02`, `WP-05`
- **输入**：本文 §4.3.3–4.3.4；参考旧分支 `hc_course.gd`、`pc_assembly.gd` 与 `archive/pc-coach-mobile/src/domain/courseMachine.ts`
- **输出**：`game/data/hardware_lessons.json`、`game/scripts/hardware/{hardware_course_machine,pc_builder_engine}.gd`、`game/tests/test_hardware_engine.gd`
- **必备签名**：§4.3.3 `HardwareCourseMachine` 与 §4.3.4 `PCBuilderEngine` 全部方法
- **边界条件**：HW-B1 干扰项拒绝、错箱弹回；HW-B2 必翻背面接独显口、DP 插 HDMI 防呆、核显口误区不通关；HW-B3 乱序/带电/腐蚀液回退；HW-B4 错槽拦截；PCBuilderEngine 5 级 POST（`no_power`/`error_led`/`no_display`/`thermal_throttle`/`boot_ok`）每级至少 1 组确定性用例；拆散热器自动使硅脂失效；撤销与重置恢复原快照
- **无头验收命令**：`godot --headless --path game -s res://tests/test_hardware_engine.gd`
- **预期输出**：`PASS test_hardware_engine`，退出码 `0`

#### `WP-07`（`T-046`）：三渲二着色器、倒角几何、程序化贴图与 `PcModels`
- **适配**：`needs strong-model review`（着色器跨 Metal/Vulkan 语法与 draw call 预算）｜**依赖**：`WP-03`, `WP-05`
- **输入**：本文 §3.3–3.6；参考旧分支 `toon_ramp.gdshader`、`outline.gdshader`、`toon.gd`、`mesh_kit.gd`、`pc_models.gd`、`orbit_camera.gd`
- **输出**：`game/shaders/{toon_ramp,outline,error_ring}.gdshader`、`game/scripts/core/{toon_kit,mesh_kit,tex_kit,orbit_rig}.gd`、`game/scripts/hardware/pc_models.gd`、`game/assets/models/.gitkeep`、`game/assets/README.md`
- **必备签名**：`ToonKit.make_toon_material/make_outline_material/make_error_ring_material/glass`、`MeshKit.bevel_box/merge_into_mesh`、`TexKit.pcb_texture/cpu_ihs_texture/gpu_shroud_texture/screen_texture/part_icon/inventor_avatar/clear_cache`、`PcModels.build_part(part)`、`OrbitRig` 双指捏合缩放
- **边界条件**：shader 中**零 `AMBIENT_LIGHT`**；玻璃 `outline_enabled=false` 无描边 `next_pass`；`TexKit.inventor_avatar(id)` 覆盖硬件发明家及软/编引导角色且未知 ID 返回默认卡通头像；`PcModels.build_part` 优先检测 `res://assets/models/<cat>/<id>.glb`，不存在则平滑回退程序化几何；单整机合批后 `surfaces <= 160`、`triangles <= 20000`
- **无头验收命令**：`godot --headless --path game --import && godot --headless --path game --quit`（后续由 `WP-15` `model_budget.gd --strict` 量化验收）
- **预期输出**：零 shader 编译错误、零脚本错误，退出码 `0`

#### `WP-08`（`T-047`）：硬件 3D 舞台（0↔π 翻转、双通道拖/点选、实时报错红圈）与工作区
- **适配**：`needs strong-model review`（3D 拾取与双通道手势）｜**依赖**：`WP-04`, `WP-06`, `WP-07`
- **输入**：本文 §2.2.4、§3.7、§4.3.3–4.3.4
- **输出**：`game/scenes/hardware/{hardware_workspace,pc_stage}.tscn`、`game/scripts/hardware/{error_highlighter,pc_stage,hardware_workspace}.gd`
- **必备签名**：`PcStage.flip_case(to_rear: bool)`、`PcStage.set_selected_part(part_id: String)`、`PcStage.highlight_errors(issues: Array[Dictionary], enabled: bool)`、`ErrorHighlighter.sync(issues, anchors, enabled)`
- **边界条件**：点选托盘部件再点槽位、自由拖拽到槽位、键盘 `Tab`/`Enter`/`←→` 三条通道全部汇聚到 `PCBuilderEngine.try_place`；`practice` 模式不画模板槽位轮廓（`HW-02`）；错槽播放 `AudioManager.play_alarm()`；错误出现 200ms 内圈红，修复后红圈立即清除；翻面时自动切正/背面热点
- **无头验收命令**：`godot --headless --path game --quit`（场景实例化验收纳入 `WP-15` `smoke_scenes.gd`）
- **预期输出**：无节点空指针错误，退出码 `0`

#### `WP-09`（`T-048`）：爆炸图控制器（`HW-07`）与 3D→2D 配件名牌投影（`HW-03`）
- **适配**：`DeepSeek ok`｜**依赖**：`WP-07`, `WP-08`
- **输入**：本文 §3.8、§4.3.5
- **输出**：`game/data/explode_offsets.json`、`game/scripts/hardware/{explode_controller,label_projector}.gd`、`game/tests/test_explode_labels.gd`
- **必备签名**：§4.3.5 全部方法
- **边界条件**：`progress=0.0` 处位于 `rest_pos + offset_cm`，`progress=1.0` 精确回到 `rest_pos`（误差 `<0.001`）；拖动进度条反向驱动位置；相机背面的点及非当前朝向面部件 `visible=false`；名牌 `mouse_filter = Control.MOUSE_FILTER_IGNORE`
- **无头验收命令**：`godot --headless --path game -s res://tests/test_explode_labels.gd`
- **预期输出**：`PASS test_explode_labels`，退出码 `0`

#### `WP-10`（`T-049`）：`DeepSeekClient`、缓存/限流/预算、8s 离线兜底与「全部讲解」人设词条库
- **适配**：`DeepSeek ok`｜**依赖**：`WP-01`, `WP-04`
- **输入**：本文 §4.6；参考 `archive/pc-coach-mobile/src/ai/deepseekCoach.ts` 行为规格
- **输出**：`game/data/inventors.json`、`game/data/explanations.json`、`game/scripts/ai/{ai_cache,ai_rate_limiter,inventor_persona,offline_coach,deepseek_client}.gd`、`game/tests/test_ai.gd`、`game/project.godot`（仅向 `[autoload]` 追加 `DeepSeekClient` 一行）
- **必备签名**：§4.6.1 全部方法与信号（含 `request_target_explain`、`request_module_overview`、`request_inventor_explain`）
- **边界条件**：`explanations.json` 必须覆盖 `hw.*`、`sw.*`、`cd.*` 全部必学对象及三模块 `*.overview`，未知 `target_id` 自动回退对应 `*.overview` 不返回空文本；缺 Key、AI 关闭、超 12/min、超 40/session、超日预算、模拟 8s 超时、模拟 HTTP 500、模拟非法 JSON 全部返回 `ok=true, source="offline_fallback"` 且文本非空；同请求第二次命中缓存 `transport_call_count == 1`；请求体仅含白名单字段且日志不含密钥；人设回答必带免责标注
- **无头验收命令**：`godot --headless --path game -s res://tests/test_ai.gd`
- **预期输出**：`PASS test_ai`，退出码 `0`

#### `WP-11`（`T-050`）：软件纯内存虚拟系统引擎 `SoftwareSandboxEngine`（`SW-01..06`）
- **适配**：`DeepSeek ok`｜**依赖**：`WP-02`
- **输入**：本文 §4.4；参考 `archive/pc-coach-mobile/src/domain/softwareCourse.ts` 行为规格
- **输出**：`game/data/software_scenarios.json`、`game/scripts/software/{virtual_os_state,software_sandbox_engine}.gd`、`game/tests/test_software_engine.gd`
- **必备签名**：§4.4.1 全部方法
- **边界条件**：`SW-02` 删除桌面快捷方式后 `is_completed() == false` 且回收站可还原，仅从“设置→应用”卸载后通关；`SW-03` 点山寨下载站拦截回退；`SW-05` 拔除干扰 U 盘并虚拟重启才达成 `boot_ok`；三系统皮肤数据全部来自 JSON；零真实系统调用
- **无头验收命令**：`godot --headless --path game -s res://tests/test_software_engine.gd`
- **预期输出**：`PASS test_software_engine`，退出码 `0`

#### `WP-12`（`T-051`）：软件板块三系统虚拟桌面 UI
- **适配**：`DeepSeek ok`｜**依赖**：`WP-04`, `WP-11`
- **输入**：本文 §2.2.5、§4.4、`界面设计01-02.jpg` 规格
- **输出**：`game/scenes/software/{software_workspace,virtual_desktop}.tscn`、`game/scripts/software/{software_workspace,virtual_desktop}.gd`
- **必备签名**：`VirtualDesktop.render_state(os_skin: String, os_state: Dictionary)`、`SoftwareWorkspace.select_os_skin(skin: String)`
- **边界条件**：首次进入且 `AppStore` 中 `os_skin == ""` 时弹出 `OsGateModal` 强制选 Windows/iOS/Android（`UI-30`）；`SW-04` 同时支持键盘 `Ctrl+Z` 与触屏快捷键栏按钮；`SW-05` 常显「安全求助出口」按钮；全部图标与按钮 ≥ `44×44 px`
- **无头验收命令**：`godot --headless --path game --quit`（由 `WP-15` `smoke_scenes.gd` 实例化验收）
- **预期输出**：零脚本错误，退出码 `0`

#### `WP-13`（`T-052`）：伪代码手写词法/语法/白名单解释器、内存 VFS 与中英错误
- **适配**：`needs strong-model review`（递归下降 AST、安全白名单与限额）｜**依赖**：`WP-01`
- **输入**：本文 §4.5；参考 WPS 04 第 3–6 节与 `archive/pc-coach-mobile/src/domain/pseudocodeEngine.ts`
- **输出**：`game/data/{pseudo_examples,i18n_zh_en}.json`、`game/scripts/pseudocode/{pseudo_errors,pseudo_lexer,pseudo_parser,pseudo_interpreter,pseudo_vfs}.gd`、`game/tests/test_pseudocode.gd`
- **必备签名**：§4.5.2 全部类与方法
- **边界条件**：逐条覆盖 WPS 04 验收用例（`OUTPUT 2 + 3 * 4 -> 14`、`OUTPUT (2 + 3) * 4 -> 20`、字符串内 `#` 非注释、缺 `ENDIF`、未赋值变量定位第 1 行、中英切换错误码/行列一致而文案不同且程序输出不变、`WHILE 1 = 1 DO` 在 `STEP_LIMIT` 中止且支持 `cancel()`、`IMPORT os` 与 `<script>` 拒绝或纯文本显示、VFS 超 10 文件拒绝、绝不使用 `Expression`）
- **无头验收命令**：`godot --headless --path game -s res://tests/test_pseudocode.gd`
- **预期输出**：`PASS test_pseudocode`，退出码 `0`

#### `WP-14`（`T-053`）：伪代码 IDE 界面、触屏符号条、软键盘避让与防旁路门控
- **适配**：`DeepSeek ok`｜**依赖**：`WP-02`, `WP-04`, `WP-13`
- **输入**：本文 §1.3、§2.2.6、§4.5
- **输出**：`game/scenes/pseudocode/pseudo_ide.tscn`、`game/scripts/pseudocode/pseudo_ide.gd`
- **必备签名**：`PseudoIde.run_current_file()`、`PseudoIde.stop_execution()`、`PseudoIde.insert_symbol(sym: String)`、`PseudoIde.load_principle_demo(demo_id: String)`
- **边界条件**：`OutputView.bbcode_enabled == false`（防富文本注入）；运行中 `StopBtn.disabled == false` 且调用分片 `tick_budget` 保证界面不卡死；只点运行默认示例不触发 `ModuleContract` 通关（`CD-07`）；开启 `SafeAreaRoot.avoid_virtual_keyboard = true`；符号条按钮 ≥ `48×44 px`
- **无头验收命令**：`godot --headless --path game --quit`（由 `WP-15` `smoke_scenes.gd` 验收）
- **预期输出**：零脚本错误，退出码 `0`

#### `WP-15`（`T-054`）：全量无头回归套件、反旁路静态扫描与固定机位截图脚本
- **适配**：`DeepSeek ok`｜**依赖**：`WP-08` ~ `WP-14`
- **输入**：本文 §1.6、§2.1；参考旧分支 `tests/smoke_scenes.gd`、`tests/model_budget.gd`、`scripts/tools/capture.gd`
- **输出**：`game/tests/{run_all,no_bypass,smoke_scenes,model_budget}.gd`、`game/scripts/tools/capture.gd`、`scripts/godot-check.ps1`、`scripts/godot-check.sh`、`scripts/capture-godot.ps1`
- **必备签名**：`no_bypass.gd` 扫描 `game/scripts/`（排除 `tests/`）断言无 `Expression.new`、无 `OS.execute`、无 `skip_lesson`/`force_complete`、无 `AMBIENT_LIGHT`、无敏感密钥模式、非测试脚本无 `get_tree().quit()`
- **边界条件**：所有 `.tscn` 实例化并跑 3 帧释放不报错；`model_budget.gd --strict` 校验整机 `surfaces <= 160`、`triangles <= 20000`
- **无头验收命令**：`powershell -ExecutionPolicy Bypass -File scripts\godot-check.ps1`（或 `bash scripts/godot-check.sh`）
- **预期输出**：全部测试脚本打印 `PASS` / `OK`，最终退出码 `0`

#### `WP-16`（`T-055`）：iPadOS 原生导出预设、Mac 一键导出清单与题目三赛事交付物（`D1..D6`）对齐
- **适配**：`needs strong-model review`（真机签名边界与赛事材料口径审查）｜**依赖**：`WP-15`
- **输入**：本文 §1.3、§6.4、`docs/PROJECT_DESCRIPTION.md`、`docs/competition/*.md`
- **输出**：`game/export_presets.cfg`（所有 Team ID/证书/Profile 签名字段留空，确保任意 Mac 拉仓一键导出）、`docs/competition/IPAD_GODOT_EXPORT_CHECKLIST.md`、更新 `docs/competition/{PRO_GROUP_PROPOSAL,PRESENTATION_SCRIPT,PROCESS_CARDS,EVALUATION_RUBRIC}.md` 与 `docs/handover.md` 中旧 Expo 措辞为 Godot 4.6 iPadOS 原生方案并锁定题目三「无碍长大 · 方向一 学业成功」（Pro 组）
- **边界条件**：所有未在真实 iPad 上实测的项目必须保留 **「未验证」** 状态，严禁伪造设备日志；`export_presets.cfg` 中 `app_store_team_id`/`provisioning_profile_uuid_*`/`code_sign_identity_*` 均为空字符串；严格对齐 AIY 27 题目三 Pro 组官方必交（8–10 页 PPT、≤8 分钟真实录屏 Demo，围绕硬件 4 课闭环 + 进阶装机/软件排障/伪代码 + 何时停止使用 AI 与安全求助出口）与自愿提交（3 张过程记录卡、AI 协作记录）
- **无头验收命令**：`powershell -ExecutionPolicy Bypass -File scripts\godot-check.ps1` + Markdown 相对链接与密钥卫生检查
- **预期输出**：退出码 `0`，零失效链接，零敏感密钥，所有未实测真机项显式标注「未验证」

---

## 6. 里程碑、验证闭环与 iPadOS 实机出包清单

### 6.1 五大里程碑（M0 ~ M4）

| 里程碑 | 包含工单 | 目标产出与进入下一阶段门槛 | 对应赛事交付 |
| --- | --- | --- | --- |
| **M0 底座与外壳** | `WP-01` ~ `WP-04` | `project.godot`、核心 autoload、`ModuleContract`、双主题、温和音频、首页三卡与 `workspace_shell`；`test_core` / `test_theme_audio` / `test_ui_shell` 全绿 | 架构地基（`D5`） |
| **M1 硬件闭环与三渲二核心** | `WP-05` ~ `WP-08` | 硬件 4 基础课（`HW-B1..B4`）、自由装机 + 兼容/硅脂/风道/背面接线/POST（`HW-S1..S6`）、4 阶 toon + 描边 + 红圈 + 0↔π 翻转；`test_hardware_*` 全绿 | 初级站核心闭环 |
| **M2 爆炸图、发明家与 AI 教练** | `WP-09` ~ `WP-10` | 进度条联动爆炸图（`HW-07`）、3D 名牌投影开关（`HW-03`）、DeepSeek 客户端 + 限流/缓存/8s 离线兜底 + 发明家人设（`AI-01..11`）；`test_explode_labels` / `test_ai` 全绿 | Pro 组 AI 工作流亮点 |
| **M3 软件沙箱与伪代码 IDE** | `WP-11` ~ `WP-14` | Win/iOS/Android 虚拟系统（`SW-01..06`）、手写伪代码解释器 + 内存 VFS + 中英报错 + 触屏符号条 + 防旁路（`CD-01..07`）；`test_software_engine` / `test_pseudocode` 全绿 | Pro 组系统深度扩展 |
| **M4 精修、性能与赛事交付** | `WP-15` ~ `WP-16` | 全量 Windows 无头回归 + `model_budget --strict`、Windows GPU 固定机位视觉验图、任意 Mac 拉仓一键导出 iPadOS Xcode 工程（团队自签装入 iPad，实测前严格标未验证）、锁定 **AIY 27 Pro 组题目三「无碍长大 · 方向一 学业成功」** 赛事材料更新（`D1` 8–10 页 PPT、`D2` ≤8 分钟真实 Demo Presentation 视频、`D3` 三张过程记录卡[问题与证据卡/AI 机会与解决方案卡/Demo 制作与迭代卡]、`D4` AI 协作记录、`D5` Godot 工程、`D6` 文档） | 完整比赛交付（`D1..D6`） |

### 6.2 自动化无头验证闭环（Windows 本地 & Docker CI）

每次提交进入上一层前必须按顺序执行（**当前规划阶段均尚未执行**）：

```powershell
# 1. 首次或新增 class_name/资源后必跑导入，重建 game/.godot 类缓存
godot --headless --path game --import

# 2. 主场景加载与无错退出冒烟（确认主场景不自行 quit）
godot --headless --path game --quit

# 3. 全部无头逻辑自测（含反旁路、AI 模拟回调、伪代码边界、硬件/软件引擎）
godot --headless --path game -s res://tests/run_all.gd

# 4. 全部 .tscn 场景实例化冒烟
godot --headless --path game -s res://tests/smoke_scenes.gd

# 5. 静态安全与零旁路扫描（禁 skip/Expression/OS.execute/AMBIENT_LIGHT/密钥）
godot --headless --path game -s res://tests/no_bypass.gd

# 6. 3D Draw Call 与三角形预算回归（surfaces <= 160, triangles <= 20000）
godot --headless --path game -s res://tests/model_budget.gd --strict
```

Docker CI（`barichello/godot-ci:4.6`）执行相同 6 步（通过 `bash scripts/godot-check.sh`）。**容器只验逻辑与加载，绝不充当三渲二视觉验收**。

### 6.3 Windows GPU 固定机位视觉验收清单

在 Windows 实体显卡环境下运行 `scripts/capture-godot.ps1`（分别以默认 `forward_plus` 与 `--rendering-method mobile` 两组各拍一套，输出至 `.capture/` 不入库），人工逐张核对：

| 编号 | 场景与参数 | 核对要点 | 状态 |
| --- | --- | --- | --- |
| `VIS-01` | `home.tscn` @ `1024×768` / `1280×720` / `1920×1080` / `768×1024`（日/夜） | 三卡等宽、暖纸 `#FAF5E8` 与石墨 `#1C1F26` 正确、无文字截断或重叠 | **未验证** |
| `VIS-02` | `hardware_workspace.tscn` 正面玻璃视角（日/夜，`mobile` 渲染器） | 玻璃无黑边描边（`VS-03`）、4 阶卡通明暗分明（`VS-04`）、倒角与丝印清晰 | **未验证** |
| `VIS-03` | `hardware_workspace.tscn` 背面翻面视角（`CasePivot.rotation.y = PI`） | 无穿模，5 个背面接线热点可点且名牌仅显示背面部件 | **未验证** |
| `VIS-04` | 爆炸图 `progress = 0.0 / 0.5 / 1.0` | 部件按偏移表展开并随进度条平滑归位 | **未验证** |
| `VIS-05` | 实时报错红圈（装错插槽 + 不兼容 CPU） | 双环虚线红圈可见（`VS-05`），修复后消失 | **未验证** |
| `VIS-06` | `software_workspace.tscn`（Win/iOS/Android 三皮肤）与 `pseudo_ide.tscn`（中/英） | 图标与按钮 ≥44px、代码等宽清晰、底部符号条不挤占控制台 | **未验证** |

### 6.4 Apple iPadOS 原生导出与真机验收清单（严格「未验证」红线）

> **已拍板流水线（`OP-06`）**：**Windows 本机全量开发与测试 → Docker 无头回归 → 任意 Mac 拉仓一键导出 Xcode 工程 → 用户团队在 Xcode 自签并直接装入 iPad**。仓库不写死个人 Team ID、证书或 Provisioning Profile，签名问题不阻塞开发。

#### 6.4.1 《Mac 一键导出与 iPad 装机清单》（照抄执行，不入库任何产物）

**前置条件（出包 Mac 上一次性准备）**：
1. 安装 **Godot 4.6-stable（标准非 .NET 版）** 与同版本官方导出模板（确认 `ios.zip` 已就位）。
2. 安装当前稳定版 **Xcode**，并在 Xcode `Settings → Accounts` 登录团队 Apple ID（免费个人账号或 Apple Developer Program 均可）。

**每次出包步骤（约 3 分钟）**：
```bash
# 1. 在 Mac 上拉取已通过 Windows 全量回归的最新分支
git fetch github
git checkout <已验收分支> && git pull --ff-only

# 2. 创建仓库外的临时导出目录（严禁放进仓库目录内！）
mkdir -p ~/Builds/pc-coach-ios

# 3. 命令行或界面一键导出 Xcode 工程（GUI：Godot 打开 game/project.godot → Project → Export → 选 iOS → Export Project）
# 若已配置好 headless Mac CLI，也可直接执行：
godot --headless --path game --import
godot --headless --path game --export-release "iOS" ~/Builds/pc-coach-ios/pc-coach.xcodeproj
```
4. 用 Xcode 打开 `~/Builds/pc-coach-ios/pc-coach.xcodeproj`：
   - 选中主 Target → **Signing & Capabilities** → 勾选 **Automatically manage signing**；
   - 在 **Team** 下拉菜单选择团队自己的 Apple ID / Developer Team（如 Bundle Identifier 冲突，将其本地微调为团队唯一后缀，**不要反向提交到仓库的 `export_presets.cfg`**）；
   - **方案 A（个人免费 Apple ID · 7 天真机签名）**：USB 连接 iPad → 顶部设备栏选中实体 iPad → 点击 **Run (⌘R)** 直接安装到 iPad（首次需在 iPad `设置 → 通用 → VPN 与设备管理` 信任开发者；每 7 天连 Mac 重装续期）。
   - **方案 B（Apple Developer Program · TestFlight / Ad-Hoc）**：执行 `Product → Archive` → 上传 TestFlight 内部测试（90 天有效期、免审核分发至多台 iPad）或导出 Ad-Hoc `.ipa`。
5. 装机完成后，按 §6.4.2 逐项实测并留存机型/iPadOS 版本/录屏证据；未实测项严格维持 **「未验证」**。

#### 6.4.2 实体 iPad 验收矩阵（拿不到实机则整表保持「未验证」，严禁用桌面缩放窗口冒充）

记录表头（实测时必填，缺一项即不得标通过）：`测试日期：待填`｜`iPad 型号：待填`｜`iPadOS 版本：待填`｜`签名方式：待填`｜`录屏/截图证据路径：待填`。

| 编号 | 真机验收项 | 预期指标 | 当前状态 |
| --- | --- | --- | --- |
| `IPAD-01` | Metal + `mobile` 渲染器启动与 3 渲 2 观感 | 正常启动无闪退，4 阶 toon / 玻璃免描边 / 红圈与 Windows `mobile` 截图一致 | **未验证** |
| `IPAD-02` | 安全区与横竖屏旋转（`UI-21`, `UI-22`） | 四周圆角/状态栏/Home Indicator 不遮挡 Back、右缘列表、6 格托盘；旋转后模拟状态零丢失 | **未验证** |
| `IPAD-03` | 纯手指点选主路径与 44pt 热区（`PR-05`） | 无需外接键盘/鼠标，单指点选→点目标可通关 HW-B1..B4、SW-02、PC1..PC13；无误触、无触屏双触发 | **未验证** |
| `IPAD-04` | 3D 双指捏合缩放与机箱 0↔π 翻面 | 手势跟手不漂移，翻面 60 FPS 无卡顿（低配/老机型 ≥30 FPS） | **未验证** |
| `IPAD-05` | 软键盘弹出避让（`CD-05`） | 伪代码编辑器与 AI 抽屉弹出系统软键盘后，编辑行、触屏符号条与运行按钮仍完整可见可点 | **未验证** |
| `IPAD-06` | `user://` 持久化与断网离线演示 | 杀进程重开后进度与深浅主题保留；开启飞行模式可完整跑通软/硬/编全部流程且 AI 静默走离线讲解 | **未验证** |
| `IPAD-07` | 包体、内存与声音礼仪（`VS-09`） | `.pck` ≤40 MB（无 `.glb`），运行期 Xcode Instruments 内存 ≤350 MB；错误提示音温和不刺耳，静音开关立即生效 | **未验证** |

**诚实性铁律（`PR-09`）**：在拿到上述 7 项的真机录屏与日期/机型/iPadOS 版本记录之前，任何文档、PPT、演示视频口播均必须明确声明 **「iPadOS 实体真机验证：未验证」**，只展示已实际执行并通过的 Windows / 无头测试证据。
