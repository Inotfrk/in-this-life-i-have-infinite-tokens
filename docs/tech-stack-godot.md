# 客户端技术栈：Godot 4.6（已定）

> 状态：**已定案**，2026-12-02 起本仓库的客户端开发一律按本文档执行。
> 变更本文档要开 Pull Request，并在文末「变更记录」里写清为什么改。

## 一句话

客户端用 **Godot 4.6-stable + GDScript**：日常全部在 **Windows** 上开发和测试，
**Docker** 只跑无头校验与单元测试，**macOS 只在出 iOS 包时用一次**（签名 / 上架）。

## 为什么不用 Unity 那套

| 顾虑 | Godot 的答案 |
| --- | --- |
| Unity 的场景/预制体是二进制，多人协作只能靠「锁文件」，一个人改别人就动不了 | Godot 的场景是 **文本 `tscn`**，官方文档原话：*mostly human-readable and easy for version control systems to manage*。git 能正常合并，不需要 LFS 锁 |
| 换台机器 / 换个引擎，画面就不一样 | 同一个引擎、同一套 shader 自绘，Windows 与 iPad 走同一渲染管线（iPad 用 Metal），观感一致 |
| 想做 3D 转 2D 的卡通渲染（3渲2） | 引擎自带完整 shader 语言，赛璐璐分色 + 描边自己写几十行即可，比在 Unity 里调现成方案更可控 |
| 太贵 / 授权政策反复 | 完全免费，MIT |
| 想在容器里跑自动化 | `godot --headless` 原生支持，天生适合 Docker |
| 编辑器太重，非技术同事不敢碰 | 编辑器一百多 MB，解压即用，秒开 |

**决定性理由**：本仓库是多 agent + 多人协作，二进制资源加锁会直接卡住协作流程。

## 不可绕过的硬边界

1. **iOS 包只能在 macOS + Xcode 上产出。** 官方文档原话：*You must export for iOS from a computer running macOS with Xcode installed.*
   Docker 是 Linux 内核，装不进 Xcode，也跑不了 iOS 模拟器——这不是选型问题，是 Apple 的规矩。
2. 所以流程固定为三段：**Windows 开发 → Docker 回归 → Mac 出包**。
3. **iOS 上只用 GDScript。** Godot 的 C# 在 iOS 上仍是 experimental，不要用。
4. **日常不要依赖 Mac。** 只在版本里程碑 / 上线时占用那台 Mac，别把开发节奏挂在一台共享笔记上。

## 目录约定

```text
game/                    ← Godot 工程（project.godot 在这里）
  scenes/                ← 一个场景一个文件，按人分工
  scripts/               ← .gd，按功能分目录
  shaders/               ← .gdshader（3渲2 的 toon / outline 都放这）
  assets/                ← 模型、贴图、音频（大文件走 LFS）
docker/                  ← Dockerfile + compose，只跑无头校验与单测
docs/                    ← 文档
tools/                   ← 出包、校验、批量脚本
```

## 版本与文件规范

- **版本锁死 `4.6-stable`**：`project.godot` 的 `config/features` 与导出模板必须同版本。
  升级要单独开任务、全员同步，不允许某人自己升。
- **必须提交**：`project.godot`、`*.tscn`、`*.gd`、`*.gdshader`、`*.import`、`export_presets.cfg`。
- **禁止提交**：`game/.godot/`（导入缓存，删了能重建）。
- **禁止开启二进制资源序列化**：源码一律保持文本；导出包里的 `.pck` 是产物，可以是二进制。
- **LFS 只用在大文件**（模型 / 贴图 / 音频）；**场景、脚本、材质绝不走 LFS**——这是「不用锁」的前提。

## 合并规矩（重点）

1. 一个场景一个文件，**同一场景同一时间只由一个人改**；要并行就拆场景、用子场景复用。
2. 两个人改同一个 `tscn` 仍会冲突，但冲突**是可读文本，能手解**——解完在编辑器里打开确认一遍。
3. `.import` 冲突别硬解：删掉对应资源旁的 `.import`，让编辑器重新导入。
4. Godot 4.4+ 用 `uid://` 引用资源，**不要手改 uid**，冲突里也别随手删。

## 日常闭环（Windows）

```text
编辑器里改 → F5 直接跑 → 导出 Windows 包给非技术同事试 → 提交
```

- 画面按 **iPad 的 4:3 比例**模拟：工程设置里固定视口，别只在桌面上宽屏看。
- 命令行冒烟（不需要显卡也能跑）：`godot --headless --path game --quit`
- 非技术同事的验收用**导出的 Windows 独立包**，不用装编辑器。

## Docker 测试（自动化回归）

```yaml
services:
  test:
    image: barichello/godot-ci:4.6
    working_dir: /project
    volumes: ["..:/project"]
    command: >
      sh -c "godot --headless --path game --quit &&
             godot --headless --path game -s addons/gut/gut_cmdln.gd"
```

- 容器里只做：工程能加载、脚本不报错、单元测试（GUT / gdUnit4）通过。
- **容器里不做 3渲2 的画面验收**——无头渲染不可靠，画面必须在 Windows 的 GPU 上看，固定机位截图对比。

## 本机环境（inotfrk-Fairy 这台 Windows）

```text
D:\Godot\4.6-stable\
  Godot_v4.6-stable_win64.exe        ← 编辑器（portable 模式，目录里有 _sc_ 标记）
  Godot_v4.6-stable_win64_console.exe← 带控制台的版本，看报错用这个
  editor_data\export_templates\4.6.stable\   ← 导出模板（含 ios.zip）
```

- portable 模式下所有编辑器配置都留在这个目录里，**不要删 `_sc_`**，否则配置会跑回 `%APPDATA%`。
- **导出的包不要在百度同步盘目录里直接跑**（实测 `D:\BaiduSyncdisk\...` 下双击会 0xC0000005 崩溃，拷到别的目录就正常）。验收时把 `game/build/windows/` 整个拷出去再跑。
- 其它机器照这个结构放即可，路径不同没关系，只要版本是 `4.6-stable`。

## Mac 出包 Runbook（里程碑 / 上线时执行）

1. 那台 Mac 装 **Godot 4.6-stable**（不装 .NET 版）+ 同版本导出模板 + 当前 Xcode。
2. 拉仓库，打开 `game/project.godot`，确认没有报错、场景能正常打开。
3. `Project → Export → iOS`：填 Bundle ID / Team ID，导出 Xcode 工程。
4. Xcode 里设签名（Team + 描述文件），真机或模拟器跑一遍冒烟。
5. `Product → Archive` → 上传 TestFlight（内部测试不需要审核），分发到 iPad。
6. 出包失败时把完整日志放到仓库外的临时目录，别提交进仓库。

## 和旧方案的关系

- [design-cpp-qt.md](design-cpp-qt.md) 里的 **C++/Qt 客户端方案作废**，保留作历史，不再按它建工程。
- `worldsim/` 的 Python 逻辑保留，作为**服务端 / 逻辑原型**：客户端通过 HTTP + JSON 调它；
  接口稳定后可以再把核心迁到 C++（GDExtension）或独立服务。
- 3D 资源管线：**Blender → glTF 2.0 → Godot**，不要用引擎私有格式做中间层。

## 验证命令（分阶段生效）

| 阶段 | 验证 |
| --- | --- |
| 现在（只有本文档） | 不跑构建，只检查 Markdown 链接与 `TODO.md` 状态 |
| Godot 工程落地后（已生效） | `scripts/godot-check.sh` 全绿：导入 → 主场景 `--quit` → 所有 `selftest.gd` |
| 画面验收（无显示器也行） | `scripts/capture-godot.sh` 出 PNG，见下一节 |
| 有了单测后 | `docker compose run --rm test` 全绿 |
| 出包前 | Windows 包能启动、4:3 画面正常、iPad 真机冒烟通过 |

### 一条命令跑完无头校验

```bash
scripts/godot-check.sh
# 内部依次执行（GODOT 环境变量可换引擎路径）：
#   godot --headless --path game --import      # 首次/换引擎后必须，否则 class_name 注册表是空的
#   godot --headless --path game --quit
#   godot --headless --path game -s res://<各应用>/selftest.gd
#   （另可直接跑场景冒烟：-s res://tests/smoke_scenes.gd，会把 scenes/ 下每个 .tscn 实例化一遍）
```

**注意两点**：

1. **先 `--import` 再跑**。`class_name` 的全局注册表存在 `game/.godot/` 里，
   新克隆的仓库没这份缓存，直接 `--quit` 会报 `Identifier "UIKit" not declared`。
2. **主场景不要自己 `quit()`**。`-s` 跑自测时主场景也会被加载，场景里主动退出会掐掉自测；
   退出交给命令行的 `--quit`。

### 无显示器上验画面（离屏截图）

```bash
scripts/capture-godot.sh res://scenes/app/home.tscn .capture/home.png 30
```

脚本用 **weston 的 headless 后端**起一个虚拟合成器，再让 Godot 走正常的 Forward+ 管线渲染
（软件 Vulkan 也能跑），最后由 `game/scripts/tools/capture.gd` 把根视口存成 PNG。
好处是材质、glow、描边、中文字体全都能验，不需要开窗口，也不需要 GPU。

- 参数依次是「场景路径 / 输出 PNG / 等待帧数」；3D 场景给 30 帧左右让相机与材质稳定。
- 产物目录 `.capture/` 已在 `.gitignore` 里，别提交。
- Windows 上想对照，直接在编辑器里按 F5 截图即可，效果口径一致。

## 变更记录

| 日期 | 变更 | 原因 |
| --- | --- | --- |
| 2026-12-02 | 初版：Godot 4.6 + GDScript + Windows 优先 + Docker 回归 + Mac 出包 | Unity 的二进制资源导致多人协作必须锁文件；需要文本化且跨端一致的方案 |
