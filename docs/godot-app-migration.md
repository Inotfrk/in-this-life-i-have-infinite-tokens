# apps/ 网页原型 → Godot 迁移（装机工坊 / 硬件课）

> 状态：**已完成**（2026-12-02）。原 `apps/pc-builder`、`apps/hardware-course` 是 Electron + three.js 的
> 网页原型，现已 **1:1 迁到 `game/`**（Godot 4.6-stable + GDScript），业务逻辑、数据、文案、交互都在新工程里。
> 对应任务：[TODO.md](../TODO.md) 的 T-037。

## 怎么跑起来

| 场景 | 命令 / 操作 |
| --- | --- |
| 编辑器 | 打开 `game/project.godot`，F5（主场景是首页 `scenes/app/home.tscn`） |
| 无头校验 | `scripts/godot-check.sh`（导入 → 主场景 → 两个应用的 selftest） |
| 场景冒烟 | `godot --headless --path game -s res://tests/smoke_scenes.gd` |
| 截一张图 | `scripts/capture-godot.sh res://scenes/pc_builder/pc_builder.tscn .capture/pc.png 40` |

首页是应用选择器，两张卡片分别进「装机工坊」和「硬件课」；每个应用右上角都有「← 返回首页」。

## 目录

```text
game/
  project.godot                主场景 = scenes/app/home.tscn，autoload：Router / Store
  scenes/
    app/home.tscn              首页（应用选择）
    app/skeleton.tscn          T-032 的 worldsim 占位界面（原 main.tscn）
    pc_builder/pc_builder.tscn        装机工坊
    hardware_course/hardware_course.tscn  硬件课
  scripts/
    app/home.gd                首页
    core/ui_kit.gd             UIKit：主题、卡片、按钮、进度条、toast（两个应用共用）
    core/orbit_camera.gd       OrbitRig：轨道相机（对应网页版 OrbitControls）
    core/toon.gd               Toon：3 渲 2 材质 / 描边 / 自发光 / 玻璃
    core/mesh_kit.gd           MeshKit：盒 / 柱 / 环 / 球 / 圆盘等程序化几何
    core/store.gd              Store（autoload）：user://state/*.json 小存档
    core/router.gd             Router（autoload）：首页 ↔ 应用的场景切换
    pc_builder/*.gd            装机工坊（数据 / 判定 / 3D / UI 分层）
    hardware_course/*.gd       硬件课（数据+状态机 / 道具 / 舞台 / UI 分层）
    tools/capture.gd           离屏截图（开发用）
  shaders/toon_ramp.gdshader   卡通分色
  shaders/outline.gdshader     反向外扩描边
  tests/smoke_scenes.gd        把 scenes/ 下每个场景实例化一遍
```

## 共享底座（两个应用都靠它，改这里两个一起变）

| 模块 | 职责 | 关键接口 |
| --- | --- | --- |
| `UIKit` | 深色（装机）/ 纸质（硬件课）两套配色、SystemFont 中文字体、卡片 / 按钮 / 进度条 / toast | `panel` `vbox` `hbox` `label` `button` `chip` `progress` `section` `toast` |
| `OrbitRig` | 轴心 + Camera3D 的轨道相机：左键旋转、滚轮缩放、中键平移、R 重置、`fly_to` 机位飞行 | `rotate_by` `zoom_by` `focus_on` `fly_to` `snap` |
| `Toon` | 卡通材质（3 档分色 + 边缘光）、反向外扩描边、自发光 / 玻璃 | `material` `outline` `flat` `glow` `glass` |
| `MeshKit` | 程序化几何（网页版 BoxGeometry / CylinderGeometry 的等价物） | `box` `quad` `cylinder` `sphere` `ring` `disc` `group` |
| `Store` | 极小的 JSON 存档，落 `user://state/<key>.json` | `load_json` `save_json` `erase` |
| `Router` | 场景路由，路径集中登记 | `go("builder"|"course"|"skeleton")` `home()` |

约定：**场景根节点用 Control，UI 与 3D 都在 `_ready` 里用代码搭**，`.tscn` 只有根节点一行。
这样 git 冲突面最小（不用合并几百行节点树），也和「一个场景一个文件、文本可读」的规矩一致。

## 装机工坊（`scenes/pc_builder`）

网页版把零件拖进机箱、按真机规则判定能不能装，迁移后规则一条没省。

| 模块 | 文件 | 内容 |
| --- | --- | --- |
| 部件目录 | `pc_catalog.gd` | **8 类 28 个真实型号**：specs（给人看）+ metrics（给判定/建模用）+ 颜色；`REQUIRED_METRICS`、示例装机清单、价格格式化 |
| 尺寸与槽位 | `pc_layout.gd` | 机箱内腔、主板托盘与接口、各槽位坐标、零件包围盒、旋转盒 / 平移盒 / 相交体积 |
| 装配判定 | `pc_assembly.gd` | 防呆朝向（CPU 三角 / 内存缺口 / 金手指 / M.2 key）、装不进的原因文案、装好后的干涉（散热器压内存 / 顶玻璃 / 顶盖 / 面板）、电源副仓、温度与风道、开机自检 |
| 兼容性 | `pc_compat.gd` | 插槽、内存类型、板型、显卡限长、散热器限高、电源功率 |
| 评估 | `pc_perf.gd` | 功耗估算、评分 / 分档 / 瓶颈 |
| 硅脂 | `pc_paste.gd` | 中点法 / 一条线 / 十字 / 刮平四种图样的覆盖率、气泡、用量评分 |
| 教程 | `pc_tutorial.gd` | 6 步硅脂教程文案 + 完成判定 + 状态机 |
| 物理 | `pc_physics.gd` | 松手掉落、翻滚、摩擦、静止（对应网页版手搓的重力） |
| 3D | `pc_models.gd` / `pc_scene.gd` | 机箱（玻璃 / 框架 / 托盘 / 风扇）、主板、CPU、内存、双塔散热器、显卡、M.2、电源；深色房间 + 地面网格 + 三点光 + 电影镜头机位 |
| 主控 | `pc_builder.gd` | 三栏 UI、拖拽 / 幽灵框预演 / 引导线、右键菜单、检视器、硅脂、自检、教程、FPS、toast |

**判定口径**（与网页版一致）：

- 防呆优先于一切：CPU 转 90° / 180° 直接判定「压不下去」，内存缺口反了「按不下去」；
- 容差内（离槽位足够近）才允许落位，否则松手交给物理掉件；
- 装进去之后才算干涉：散热器压内存 / 顶到玻璃或顶盖、显卡超过机箱限长会顶到前面板；
- 前置条件缺失（比如没主板却装显卡）可以放，但标「未生效」，自检会报缺件。

**交互**：左侧库点选或拖拽 → 视口幽灵框（绿可装 / 金未对准 / 红防呆或干涉）→ 落位；已装部件可再拖出、
右键「拿起移动 / 拆下 / 取消」；`R` 旋转 90°、`Esc` 取消、`Delete` 拆下；工具栏有硅脂教程、旋转、
重置视角、电影环绕、清空配置、开机自检、示例装机。

**自测**：`scripts/pc_builder/selftest.gd` —— **153 项全 PASS**，覆盖目录完整性、插槽/限长/防呆/干涉文案、
四种涂法评分、6 步教程推进、温度与自检、功耗与评分、物理静止，以及「示例装机 → 自检通过 → 拆机箱掉件」这类场景级流程。

## 硬件课（`scenes/hardware_course`）

| 模块 | 文件 | 内容 |
| --- | --- | --- |
| 数据 + 状态机 | `hc_course.gd` | 四环节、五个段位、设备 / 箱子 / 卡片 / 线缆 / 工具 / 槽位定义，`create_state` `completion` `progress_of` `apply`；XP 只结算一次 |
| 道具工厂 | `hc_props.gd` | 纸 / 青 / 金配色，盒 / 柱 / 盘 + Label3D 拼出讲台、显示器、主机、笔记本、卡片、箱子、线轴、端口、匾额、蓝图 |
| 四舞台 | `hc_stages.gd` | 四个环节各自的教室布景，按 `visual_state` 摆位换色 |
| 世界 | `hc_world.gd` | 舞台沿 X 轴 0 / 210 / 420 / 630 排开、WorldEnvironment 的 glow、相机预设、Area3D 拾取 |
| UI | `hc_ui.gd` | 顶部栏（段位 / XP / 四环节 chip / 全部重置）、左侧环节卡、左下说明、底部进度、右下操作面板、toast、奖励弹窗 |
| 主控 | `hardware_course.gd` | `dispatch` → 状态机 → 重绘；3D 点选与 UI 走同一套 action；存档 |

**段位**（与网页版一致）：见习学员 0 · 装机技师 100 · 硬件工匠 200 · 课程导师 300 · 硬件大师 400（每环节 100 XP）。

**四个环节**：

1. **识器之眼**：设备摆上桌 → 贴名称标签 → 部件卡投进正确的箱子（错标签 / 错箱都不计数）；
2. **接线之手**：从线盒拿线 → 点两端端口（DP 插不进 HDMI，可拔线，两个场景各自独立）；
3. **护屏之心**：关机 → 拔电 → 选工具 → 选力度 → 三区擦拭（重压划痕 / 喷雾水痕 / 纸巾划痕 / 腐蚀痕迹，可撤销）；
4. **装机之魂**：CPU / 内存 / 显卡进对应槽位（错槽、取下、撤销都按原逻辑）。

**自测**：`scripts/hardware_course/selftest.gd` —— **74 项**（初始进度、逐 action 推进、答错不计、四环节全通 400XP、
重置本环节保留 XP、全部重置清零、段位边界、存档往返与坏档容错、文案完整性）；
另有 `HC_SELFTEST=1` 的场景内自检 **22 项**：真实场景里 UI → dispatch → 状态机 → 3D 重绘、四舞台切换、
面板开合、把 CPU 投影到屏幕后点选拿起、存档读回。

## 画面

![首页](screenshots/godot-home.png)

![装机工坊](screenshots/godot-pc-builder.png)

![硬件课](screenshots/godot-hardware-course.png)

（截图由 `scripts/capture-godot.sh` 离屏渲染产出：weston headless + Forward+ 软渲染，不需要显示器与显卡。）

## 与原型的差异（有意为之）

| 原型 | 迁移后 | 原因 |
| --- | --- | --- |
| three.js `MeshStandardMaterial`（装机工坊） | Godot `StandardMaterial3D` | 同为 PBR，观感最接近原图的金属 / 玻璃 |
| 自写 celShade + UnrealBloom（硬件课） | 共享 `Toon.material`（分色 + 边缘光）+ `WorldEnvironment` glow | 两套卡通材质只留一份，改风格只改一个 shader |
| Canvas 2D 程序化贴图（屏幕 / 匾额 / 蓝图 / PCB 丝印） | 纯色块 + Label3D | 迁移期先保结构；要做成贴图见 T-038 |
| 手搓刚体（`physics.js`） | 手搓刚体（`pc_physics.gd`） | 原逻辑本来就是为了「能掉、能翻、能停」，换引擎不换规则 |
| emoji 分类图标 | 色点 / 文字 | 系统字体里 emoji 不稳，避免出豆腐块 |
| `localStorage` | `Store`（`user://state/*.json`） | 跨 Windows / iPad 一致 |

## 迁移时踩到的坑（别再踩）

1. **`class_name` 需要先 `--import`**：全局类注册表存在 `game/.godot/` 里，新克隆直接 `--quit` 会
   报 `Identifier "UIKit" not declared`。CI 与本地都先跑 `godot --headless --path game --import`。
2. **Godot 4 的 spatial 着色器没有 `AMBIENT_LIGHT`**（那是 3.x 的写法）。写了会在编译期报
   `Unknown identifier`，材质直接失效；环境光用 `EMISSION` 垫。
3. **主场景不能自己 `quit()`**：`-s` 跑自测脚本时主场景仍会被加载，场景里主动退出会把自测掐掉。
   退出交给命令行的 `--quit`。
4. **离屏截图要真渲染后端**：`--headless` 是 dummy 渲染器，截不出画面；用
   `scripts/capture-godot.sh`（weston headless + lavapipe/GPU）。

## 遗留（见 TODO.md T-038）

- 圆角盒（网页版 `RoundedBoxGeometry`）→ 现在用直角盒，可以换成带倒角的网格；
- Canvas 程序化贴图（屏幕画面、清洁分区、匾额、蓝图、PCB / CPU 丝印）→ 用 `Image` 画完转 `ImageTexture`；
- 接触阴影 / SSAO、礼花、studio / ink 双风格；
- 电源线用 CatmullRom 管代替折线；硅脂「四图样」按钮补缩略图；
- 拖拽手感：把抓取时的速度传给物理做惯性。

## 关于原 `apps/` 目录

`apps/` 里是 Electron 打包产物（`dist/app.js` + 缓存 / 截图），**没有入库**，只作本机对照；
可读的原始源码是从 `dist/app.js.map` 的 `sourcesContent` 里解出来的，放在 `.migrate-src/`
（已进 `.gitignore`，不进仓库）。新代码一律以 `game/` 为准。
