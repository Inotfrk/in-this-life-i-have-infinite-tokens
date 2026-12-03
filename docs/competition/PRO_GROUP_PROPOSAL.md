# AIY 27 高中专业组立项方案书（Pro Group Proposal）

> **项目名称**：装机小机灵 · PC Coach（`apps/pc-coach-mobile`）
> **参赛组别**：AIY 27 初级站 · 高中专业组（iPad / Expo Go 跨平台触屏教学原型）
> **技术栈**：Expo SDK 52 + React Native 0.76 + TypeScript（Node 24 可擦除类型零依赖核）+ Three.js「三渲二」WebView / Canvas2D & SVG 兜底 + DeepSeek V4.1 flash AI 教练

---

## 一、项目背景与教学痛点

电脑装机与硬件排障对于高中及初学者存在三大现实门槛：
1. **真机试错成本高、安全隐患多**：带电擦拭、插错显示接口（把显示器插到主板核显口而非独立显卡）、电源开关未拨开、内存/CPU 插槽不匹配或显卡顶到机箱，在真机上容易损坏针脚或挫伤学习信心。
2. **传统图文 / 视频缺乏「背面」与「因果」**：新手往往只看正面玻璃侧透，却不知道**机箱背面（主板 I/O、独显接口、电源 AC 插座、电源总开关 `I / O`、前面板开机跳线）**才是开机点亮（POST）成败的关键。
3. **纯硬核 3D 界面劝退新手**：高密度的参数表单与复杂的鼠标拖拽对 iPad 触屏学生极不友好。

**装机小机灵 · PC Coach** 将既有的桌面教学成果（`apps/hardware-course` 四环节课程 + `apps/pc-builder` 装机物理与兼容性引擎）全面重构为 **iPad 触屏优先的「三渲二」卡通互动实验室**，在完整覆盖初级组四环节闭环的基础上，进一步落地高中专业组要求的两项硬核进阶能力。

---

## 二、总体架构与功能设计

### 2.1 初级组四环节闭环（Zero-Skip 严格动手门控）

完整保留并强类型化实现 `src/domain/courseMachine.ts`，任何「看说明」「问 AI」「跳过」均**不产生**完成标记：

1. **`intro`（认识电脑）**：放置桌面 4 大设备（显示器、主机、键盘、鼠标；内置 `laptop` 干扰项提示一体机差异）→ 粘贴名称标签 → 将 4 张核心部件卡（`cpu`、`ram`、`gpu`、`storage`）分类投入功能箱（`compute` / `memory` / `graphics` / `longterm`）。
2. **`connect`（虚拟连线）**：双独立场景（`pc` → 显示器、`console` → 显示器），支持线缆选择（`hdmi` / `dp`）、物理防呆口拦截（仅 HDMI 口拒绝 DP 线）及点击拔出重连。
3. **`care`（保养判断）**：强制安全顺序 `关机 (care-power)` → `拔电源 (care-unplug)` → `选工具 (microfiber/spray/paper/corrosive)` → `选力度 (light/heavy)` → `分区轻擦 (top/mid/bottom)` → `工具归位 (care-stow)`，带电擦拭或腐蚀液触发警示，支持单步撤销。
4. **`build`（虚拟装机）**：主板槽位点选安装 `cpu` / `ram` / `gpu`，错槽拦截、点击拆除、单步撤销，明确标注「仅模拟教学，不代表真实兼容性或实机拆装指导」。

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

- **三类低延迟教学任务**：`explain-error`（两句话新手错因解读 + 下一步提示）、`build-hints`（结合当前配置生成装机检查清单）、`qa`（基于当前关卡/背面接线状态的即时问答）。
- **工程防线**：静态点访问 `process.env.EXPO_PUBLIC_DEEPSEEK_*` 兼容 Expo Metro 内联；内存缓存（同请求零消耗 API）；每分钟（`12`）与单会话（`40`）限流；超时（`8000ms`）、缺 Key 或异常 JSON 自动无缝退回确定性离线教练回复（`offline-fallback`），且绝不泄露任何密钥。

---

## 三、「三渲二」3D 渲染与新手友好 iPad UI 设计

### 3.1 「三渲二」（3D-to-2D Cel-Shading）与零阻塞离线渲染策略

- **主路径**：WebView 内嵌 Three.js `MeshToonMaterial` + 4 阶 `NearestFilter` `DataTexture` 梯度贴图 + `BackSide` 墨线描边（透明玻璃侧板跳过反向描边以保持内部硬件清晰可见）+ `OrthographicCamera` 微倾正交镜头，营造《纸片/手绘实验室》质感。
- **零等待离线降级链**：
  1. 首帧 **<50ms** 立即启动嵌入式 **3D 投影 Canvas2D 赛璐璐引擎**（真实 Y 轴旋转矩阵 `cos(θ)/sin(θ)`、画家深度排序、4 阶明暗分段与 `#2A2721` 描边），彻底消除断网等待；
  2. 异步非阻塞加载 Three.js，成功即平滑接管，失败/断网时 Canvas2D 无缝继续；
  3. 同时提供一键切换 **`react-native-svg` 卡通矢量模式**，100% 保证赛场弱网/离线 iPad 稳定演示。

### 3.2 丝滑「点按翻转机箱」（`src/three/caseFlip.ts`）

- 在 3D 画布直接点击机箱或点击 HUD `🔄 翻转机箱` 按钮，即可触发 `0 ↔ π` 平滑 Y 轴阻尼翻转，在**正面（玻璃侧透看内部结构与风道）**与**背面（后面插线那个面）**之间自由切换。
- 翻转到背面后，可直接在机箱背面点按 5 个真实热点：`主板 I/O`、`独显输出口`、`电源 AC 三相插座`、`电源总开关 (I/O)` 与 `开机跳线`。

### 3.3 新手友好卡通视觉规范（`src/theme/cartoonTokens.ts`）

- **色彩与描边**：暖纸底色 `#FAF5E8`、卡片 `#FFFDF7`、硬质墨线 `#2A2721`（`2.5px`）与硬投影（`shadowRadius: 0`）。
- **双通道与人体工学**：吉祥物「小机灵」随反馈情绪变化（思考/点赞/纠错/通关），所有状态均有「图标 + 文字」双通道，全按钮强制 `minWidth >= 44, minHeight >= 44`，支持 iPad 横屏左右分栏与竖屏上下堆叠，无任何强制拖拽/悬停/压感操作。

---

## 四、质量验证与外部资料边界声明

1. **已实证的离线自动化验证（Node.js `v24.22.3`）**：
   - `apps/pc-coach-mobile/tests/*.test.ts`：覆盖初级 4 环节、专业兼容/热力学/POST、机箱翻转数学、`3渲2` HTML 安全转义、DeepSeek 缓存/限流/兜底、Expo 配置与密钥卫生。
   - `apps/hardware-course`（19/19）与 `apps/pc-builder` 纯逻辑测试（35/35）通过统一脚本 `scripts/build.ps1 -Task test` / `scripts/build.sh test` 联动回归。
2. **明确标注为待实机/联网复验项**：
   - iPad 真机 Expo Go（`npm install && npm run typecheck && npx expo start`）、横竖屏真机手势、物理触觉反馈及 DeepSeek 实网 API 响应延迟。
3. **外部资料边界**：
   - 宿主机 `WPSDrive` 目录下的 `00`–`04` 号原始参考文档与《AIY 27 初级站 命题书（高中组）》原文处于工作区沙箱外，自动化流程未越界读取（详见 `docs/handover.md` 第 4 节），赛前需由参赛队员对照官方命题书完成最终核对。
