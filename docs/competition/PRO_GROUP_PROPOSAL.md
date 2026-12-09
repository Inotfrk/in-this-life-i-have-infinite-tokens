# AIY 27 高中专业组立项方案书（Pro Group Proposal）

> 历史 Expo 参考材料：源码及本文原始快照已收进 [RAR 归档](../../archive/README.md)。旧源码路径与 Expo 命令仅适用于独立解压目录；当前客户端为 [Godot](../../game/project.godot)，本文保留供赛事内容迁移，不作为当前运行或验证入口。

> **项目名称**：装机小机灵 · PC Coach（`archive/pc-coach-mobile`）
> **参赛组别**：AIY 27 初级站 · 高中专业组（iPad / Expo Go 跨平台触屏教学原型）
> **技术栈**：Expo SDK 52 + React Native 0.76 + TypeScript（Node 24 可擦除类型零依赖核）+ Three.js「三渲二」WebView / Canvas2D & SVG 兜底 + DeepSeek V4.1 flash AI 教练

---

## 一、项目背景与教学痛点

电脑装机与硬件排障对于高中及初学者存在三大现实门槛：
1. **真机试错成本高、安全隐患多**：带电擦拭、插错显示接口（把显示器插到主板核显口而非独立显卡）、电源开关未拨开、内存/CPU 插槽不匹配或显卡顶到机箱，在真机上容易损坏针脚或挫伤学习信心。
2. **传统图文 / 视频缺乏「背面」与「因果」**：新手往往只看正面玻璃侧透，却不知道**机箱背面（主板 I/O、独显接口、电源 AC 插座、电源总开关 `I / O`、前面板开机跳线）**才是开机点亮（POST）成败的关键。
3. **纯硬核 3D 界面劝退新手**：高密度的参数表单与复杂的鼠标拖拽对 iPad 触屏学生极不友好。

**装机小机灵 · PC Coach** 将全部四大板块（`01` 硬件基础与 3渲2 装机、`02` 软件课程与系统修复模拟、`03` 交互学习平台与运行框架、`04` 伪代码运行工具）彻底整合为单一的 **iPad 触屏优先「三渲二」卡通互动一体化应用**，并清理了早期独立桌面目录，在完整覆盖初级组四环节闭环的基础上，进一步落地高中专业组要求的多项工程能力。

---

## 二、总体架构与功能设计

### 2.1 初级组四环节闭环（Zero-Skip 严格动手门控）

完整保留并强类型化实现 `src/domain/courseMachine.ts`，任何「看说明」「问 AI」「跳过」均**不产生**完成标记：

1. **`intro`（认识电脑）**：放置桌面 4 大设备（显示器、主机、键盘、鼠标；内置 `laptop` 干扰项提示一体机差异）→ 粘贴名称标签 → 将 4 张核心部件卡（`cpu`、`ram`、`gpu`、`storage`）分类投入功能箱（`compute` / `memory` / `graphics` / `longterm`）。
2. **`connect`（虚拟连线）**：双独立场景（`pc` → 显示器、`console`（PS5）→ 显示器，含 **PS5 背面翻转交接**与背面 3 端口交互），支持线缆选择（`hdmi` / `dp`）、物理防呆口拦截（仅 HDMI 口拒绝 DP 线）、点击拔出重连，以及**非阻断式 USB-A / USB-C 端口辨识**拓展卡。
3. **`care`（保养判断）**：强制安全顺序 `关机 (care-power)` → `拔电源 (care-unplug)` → `选工具 (microfiber/spray/paper/corrosive)` → `选力度 (light/heavy)` → `分区擦拭（支持滑动 + 点击双交互）` → `工具归位 (care-stow)`，带电擦拭或腐蚀液触发警示，支持单步撤销。
4. **`build`（虚拟装机）**：主板槽位点选安装 `cpu` / `ram` / `gpu`，错槽拦截、点击拆除、单步撤销，明确标注「仅模拟教学，不代表真实兼容性或实机拆装指导」，并可随时呼出 **2D 虚拟发明家（`InventorDrawer`）** 概念科普。

### 2.2 高中专业组双进阶（Pro-Group Advancements）

#### 进阶 A：Pro Build & Compatibility Studio（`src/domain/catalog.ts` + `src/domain/proStudio.ts`）

1. **三尺寸机箱档案（Multi-Case Profiles）**：
   - `case-lianli-o11d`（**ATX 双仓海景房**：限长 `420mm`，限高 `167mm`）
   - `case-mesh-matx`（**紧凑 mATX 网格箱**：限长 `320mm`，限高 `155mm`）
   - `case-itx-cube`（**迷你 ITX 方糖机箱**：限长 `255mm`，限高 `140mm`）
2. **「故意允许选错」的兼容性引擎**：系统允许选择不兼容的组合（例如 `AM5` CPU 配 `LGA1700` 主板、`DDR4` 内存配 `DDR5` 主板、336mm 三风扇显卡塞进 255mm ITX 机箱），在遥测面板与 POST 自检中给出 `socket` / `ram-type` / `form-factor-fit` / `gpu-length` / `cooler-height` / `psu-power` 精确报错。
3. **硅脂涂抹与风道朝向热力学模型**：
   - 支持 4 种涂法（`dot` 中点、`line` 一字、`cross` 交叉、`spread` 刮平）+ 用量/偏心校准（内置 `NaN` / `Infinity` 数值净化护栏）；拆下散热器会让已压平硅脂失效（`stale: true`），提示需重新涂抹。
   - 散热器 4 向旋转（`0°` / `90°` / `180°` / `270°`）与电源进风朝向（`0°` 面向防尘网 vs `180°` 贴死背板闷罐 `+9°C`）实时计算 CPU/GPU 温度。
4. **交互式 POST 开机自检沙盘 + 机箱背面真实接线**：
   - 除硬件装机与散热状态外，自检同时校验 `RearWiringState`：电源 AC 线（`psuCordPlugged`）、电源背面拨动开关 `I/O`（`psuSwitchOn`）、显示线接法（`none` / `motherboard` 核显误区 / `gpu` 独显口）、机箱开机跳线（`frontPanelPowerWired`）。
   - 严格故障分级：`NO_POWER`（灯灭）→ `POST_ERROR`（`CPU`/`DRAM`/`VGA`/`BOOT` 排错灯）→ `NO_DISPLAY`（未插线或误插主板核显口，蜂鸣 `1-long-3-short`）→ `THERMAL_THROTTLE`（未涂/过期硅脂或过温 ≥95°C）→ `BOOT_OK`（`1-short` 点亮）。

#### 进阶 B：DeepSeek V4.1 flash AI 教练（`src/ai/deepseekCoach.ts`）

- **四类低延迟教学任务**：`explain-error`（两句话新手错因解读 + 下一步提示）、`build-hints`（结合当前配置生成装机检查清单）、`qa`（基于当前关卡/背面接线状态的即时问答）与 `explain-inventor-concept`（结合 2D 虚拟发明家人物抽屉延伸解释冯·诺依曼、散热与接口概念）。
- **工程防线**：静态点访问 `process.env.EXPO_PUBLIC_DEEPSEEK_*` 兼容 Expo Metro 内联；内存缓存（同请求零消耗 API）；每分钟（`12`）与单会话（`40`）限流；超时（`8000ms`）、缺 Key 或异常 JSON 自动无缝退回确定性离线教练回复（`offline-fallback`），且绝不泄露任何密钥。

---

## 三、「三渲二」3D 渲染与新手友好 iPad UI 设计

### 3.1 「三渲二」（3D-to-2D Cel-Shading）与零阻塞离线渲染策略

- **主路径**：WebView 内嵌 Three.js `MeshToonMaterial` + 4 阶 `NearestFilter` `DataTexture` 梯度贴图 + `BackSide` 墨线描边（透明玻璃侧板跳过反向描边以保持内部硬件清晰可见）+ `OrthographicCamera` 微倾正交镜头，营造《纸片/手绘实验室》质感。
- **3D 互动与排障增强**：支持 **`🏷️ 标签` 覆盖层**、**`💥 爆炸图` 分步拆解（`0..7` 步）+ 舞台底部进度条 + `💡 提示` 灯泡**、**`学习模式 / 练习模式`** 切换、**`🚨 实时报错` 红色报警环 + 静音受控 WebAudio 提示音**，以及右侧可折叠步骤抽屉（`点击列表折叠`）。
- **零等待离线降级链**：
  1. 首帧 **<50ms** 立即启动嵌入式 **3D 投影 Canvas2D 赛璐璐引擎**（真实 Y 轴旋转矩阵 `cos(θ)/sin(θ)`、画家深度排序、4 阶明暗分段与 `#2A2721` 描边），彻底消除断网等待；
  2. 异步非阻塞加载 Three.js，成功即平滑接管，失败/断网时 Canvas2D 无缝继续；
  3. 同时提供一键切换 **`react-native-svg` 卡通矢量模式**，100% 保证赛场弱网/离线 iPad 稳定演示。

### 3.2 丝滑「点按翻转机箱」（`src/three/caseFlip.ts`）

- 在 3D 画布直接点击机箱或点击 HUD `🔄 翻转机箱` 按钮，即可触发 `0 ↔ π` 平滑 Y 轴阻尼翻转，在**正面（玻璃侧透看内部结构与风道）**与**背面（后面插线那个面）**之间自由切换；同样支持基础课中 PS5 主机的正背面翻转接线。
- 翻转到背面后，可直接在机箱背面点按 5 个真实热点：`主板 I/O`、`独显输出口`、`电源 AC 三相插座`、`电源总开关 (I/O)` 与 `开机跳线`。

### 3.3 四标签一体化外壳与新手友好卡通视觉规范（`App.tsx` + `src/theme/cartoonTokens.ts`）

- **四标签一体化外壳（4-Tab Unified Shell）**：收敛为 **`学习中心`** / **`硬 · 硬件`**（内含 `基础四课` ⇄ `3渲2 装机工坊` 子模式切换）/ **`软 · 软件`** / **`编 · 伪代码`**；配备 Finder 风格面包屑导航（含 `Back` 返回与圆形步骤徽标）、右侧可折叠步骤抽屉，以及键盘导航支持（`useKeyboardNav`）。
- **双色板与全局开关**：支持暖纸白天（`#FAF5E8` / `#FFFDF7` / `#2A2721`）与护眼暗黑 **`黑白模式`**（`CARTOON_DARK_PALETTE`）、全局 **`音效开/关`**（同步静音控制 WebAudio 报错提示音）与 **`护眼降动效`**。
- **双通道与人体工学**：吉祥物「小机灵」随反馈情绪变化（思考/点赞/纠错/通关），所有状态均有「图标 + 文字」双通道，全按钮强制 `minWidth >= 44, minHeight >= 44`，支持 iPad 横屏左右分栏与竖屏上下堆叠，无任何强制拖拽/悬停/压感操作。

#### 进阶 C：软件修复模拟（6 案例）& 伪代码工具 & 统一学习平台（`src/domain/{platformRegistry,softwareCourse,pseudocodeEngine}.ts`）

1. **统一交互学习平台（`PlatformHubScreen`）**：提供 **`硬 / 软 / 编` 快捷入口卡**、`基础层 / 进阶层` 筛选、`PLATFORM_MODULE_ADAPTERS` 实时适配器状态、v0.2 强交互契约校验、`PI7` 生命周期异常/重试状态隔离、`PI9` 正反用例校验演示器（`PLATFORM_MOCK_PROBES`，明确隔离 `测试数据`）与护眼降动效模式。
2. **软件课程与系统修复模拟（`SoftwareCourseScreen`，6 案例）**：纯内存状态机覆盖「案例 A（可视化桌面 + 回收站还原：快捷方式不等于卸载）」、「案例 B（可视化主机/电源/U盘状态：开机故障拔除干扰 U 盘重启恢复 + 安全求助出口）」、「案例 C（WPS 工具栏 + 触屏插入条：虚拟文档保存与未保存跟踪）」、「案例 D（Windows / Android / iOS 多系统对照）」、「案例 E（深浅黑白高对比视觉实验）」与「案例 F（正版官网 vs 盗版下载站甄别）」。
3. **伪代码运行工具（`PseudocodeLabScreen`）**：纯手写词法/递归下降 AST/白名单解释器（零 `eval`），支持最多 10 个虚拟文件（含无碰撞文件重命名/删除、脏修改重置确认）、单文件 **`代码未变化`** 提示、**纯 AST Python / JS 转译预览**、触屏符号条、中文/EN 错误定位切换、`Ctrl/Cmd+Enter` 运行 / `Esc` 停止快捷键与步数/时长/输出/嵌套限额；仅运行默认示例不判通关。

---

## 四、质量验证与边界声明

1. **已实证的自动化验证（Node.js `v24.22.3` + `tsc --noEmit`）**：
   - `npm run typecheck`（覆盖 `App.tsx` 与全部 `.tsx` / `.ts`）及 `expo config --type public` 全部通过。
   - `archive/pc-coach-mobile/tests/*.test.ts`（11 个离线测试套件）：覆盖统一学习平台、硬件初级 4 环节、2D 虚拟发明家、专业兼容/热力学/POST、软件修复模拟（A–F）、伪代码解释器与转译预览、机箱翻转、`3渲2` HTML 安全转义与交互状态、DeepSeek 缓存/限流/兜底、Expo 配置与对抗/静态一致性校验。
2. **明确标注为待实机复验项**：
   - 物理 iPad 真机 Expo Go 扫码手势、横竖屏旋转、软键盘交互、WebView 音效与触觉反馈及 DeepSeek 实网 API 响应延迟（**待真机扫码实测 / 未验证**）。
