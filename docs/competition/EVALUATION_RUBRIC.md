# AIY 27 高中专业组独立评审与质量门禁记录（Evaluation Rubric — Gate 2）

> **评审对象**：`apps/pc-coach-mobile` 及仓库工程治理产出
> **评审基线**：Node.js `v24.22.3`、Expo SDK 52 / React Native `0.76.5`（含 `npm install` + 全量 `tsc --noEmit` + `expo config --type public` 实测通过）
> **评审结论**：**R1–R6 全部 PASS（30 / 30）**，并已补齐联网依赖安装、全量 `.tsx` 编译校验与 `WPSDrive` 核心文档直读对齐；物理 iPad 真机扫码实测仍诚实标注为待真机验证。

---

## 一、R1–R6 独立评分总表（Agent-as-Judge Shard A / Shard B + Challenger）

| 准则编号 | 评估维度 | 结论 | 评分 | 核心源码与自动化测试证据 |
| --- | --- | --- | --- | --- |
| **R1** | AIY 27 对齐度与初级组严格动手门控 | **PASS** | **5 / 5** | `src/domain/courseMachine.ts`（`intro` / `connect` / `care` / `build` 4 环节、仅读模拟状态的 `getCourseCompletion`、严格 `care-wipe` 安全顺序、零跳过/答题旁路）；`tests/courseMachine.test.ts`（5/5）+ `tests/adversarial.test.ts`（`deepFreeze` 不可变性与旁路探针） |
| **R2** | 高中专业组进阶深度 | **PASS** | **5 / 5** | `src/domain/catalog.ts`（8 大类 26 个硬件部件 + `ATX`/`mATX`/`ITX` 三机箱档案）与 `src/domain/proStudio.ts`（`checkCompatibility` 允许故意选错并精准报出冲突、`evaluatePaste` 含 `NaN`/生命周期净化、`thermalReport`、`scoreBuild` FPS/瓶颈遥测、`runPostDiagnostics` 5 种 POST 阶段含机箱背面接线 `NO_POWER` 与核显口误插 `NO_DISPLAY` 陷阱）；`tests/proStudio.test.ts`（5/5）+ `tests/adversarial.test.ts` |
| **R3** | 新手友好卡通 UI 与 iPad 人体工学 | **PASS** | **5 / 5** | `src/theme/cartoonTokens.ts`（`#FAF5E8` 暖纸/`#FFFDF7` 卡片/`#2A2721` 墨线、`2.5px` 边框、硬阴影、`MIN_TAP_TARGET = 44`）、`MascotBanner.tsx`（4 情绪 SVG「小机灵」+ 图标文字双通道）、`CartoonCard.tsx`、`CoachModal.tsx`、`Cartoon3DStage.tsx`（单次挂载 WebView + `injectJavaScript` 增量同步、`SvgCartoonStage` 矢量兜底、安全封装 `Haptics`）、`App.tsx`、`PreCourseScreen.tsx`、`ProStudioScreen.tsx`（`width >= 768` 横屏分栏 / 竖屏堆叠 + `SafeAreaView`） |
| **R4** | 「三渲二」渲染与丝滑点按翻转机箱 | **PASS** | **5 / 5** | `src/three/caseFlip.ts`（`[0, Math.PI]` 有界指数缓动、`0.002` 吸附、`case-body` + 5 个机箱背面热点）与 `src/three/toonSceneHtml.ts`（首帧即时 Canvas2D 4 阶赛璐璐 + 异步 Three.js `MeshToonMaterial`、`NearestFilter` `toonGradient(4)`、`BackSide` 墨线描边且透明玻璃 `<0.9` 跳过描边、`OrthographicCamera`、XSS 安全转义 `escapeJsonForHtml`）；`tests/caseFlip.test.ts`（4/4）、`tests/toonSceneHtml.test.ts`（2/2）+ `tests/adversarial.test.ts` |
| **R5** | DeepSeek V4.1 flash 集成与密钥卫生 | **PASS** | **5 / 5** | `src/ai/deepseekCoach.ts`（静态点访问 `process.env.EXPO_PUBLIC_*`、支持 `deepseek-v4.1-flash`、不含 `apiKey` 的 LRU 缓存、12 RPM / 40 会话 / 220 token / 8s 超时护栏、`offlineFallbackReply`、`sanitizeErrorReason`）、`.env.example` 与 `.gitignore`；`tests/deepseekCoach.test.ts`（5/5）、`tests/expoConfig.test.ts`（4/4）、`tests/adversarial.test.ts` + 全仓 `sk-` 密钥扫描（0 泄露） |
| **R6** | Expo Go 结构就绪度与仓库整洁度 | **PASS** | **5 / 5** | `apps/pc-coach-mobile/{package.json,app.json,tsconfig.json,babel.config.js,.env.example,.gitignore}`（`supportsTablet: true`、无缺失静态 PNG 资源依赖、100% Expo Go SDK 52 兼容）、已清理重构的 `scripts/build.{ps1,sh}`、`AGENTS.md` §4、`README.md` / `README.en.md`、`TODO.md`、`docs/handover.md`、`docs/competition/*.md` |

---

## 二、离线自动化实证汇总（Verifier & Challenger Run）

通过统一脚本 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 实测（Node.js `v24.22.3`）：

- **`apps/pc-coach-mobile/tests/*.test.ts`**：**31 / 31 通过**（7 个测试文件：`adversarial`、`caseFlip`、`courseMachine`、`deepseekCoach`、`expoConfig`、`proStudio`、`toonSceneHtml`，合计 31 项全绿）。
- **`apps/hardware-course/tests/*.test.js`**：**19 / 19 通过**。
- **`apps/pc-builder` 纯逻辑离线套件**（`catalog` / `compat` / `perf` / `physics` / `tutorial`）：**35 / 35 通过**。
- **总计**：**85 / 85 离线测试全绿**；`scripts/build.ps1 -Task build` 校验全部 JSON 配置、JS/TS 语法与全仓 `sk-` 密钥卫生扫描通过（0 泄露）。
- **Challenger 对抗探针**：验证了极端 `NaN` / `±Infinity` / 负值硅脂输入净化、`deepFreeze` 状态不可变性与非法 `skip`/`answer`/`__proto__` 动作零旁路、`caseFlip` 极值 `deltaMs` 边界收敛、`vm.Script` 对 `</script>` 注入的防逃逸安全、`AbortError` 真超时兜底、密钥脱敏以及 `.tsx` 跨文件导入/导出/样式一致性静态检查。

---

## 三、已补充验证项与真机实测边界披露（Mandatory Disclosure）

### 3.1 已补充实测通过项

1. **依赖安装、全量 `.tsx`/`.ts` 编译与 Expo 配置解析**：
   - `npm.cmd --prefix apps/pc-coach-mobile install` 已完成安装（895 个依赖包）；
   - `npm.cmd --prefix apps/pc-coach-mobile run typecheck`（`tsc --noEmit`，覆盖 `App.tsx` 与全部 `src/**/*.ts` / `src/**/*.tsx` / `tests/**/*.ts`）退出码 `0`、零类型错误；
   - `expo config --type public` 正常解析 SDK `52.0.0`、`supportsTablet: true` 及 `.env.local` 环境变量注入；
   - 统一脚本 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 实测包含 `[tsc] OK: apps/pc-coach-mobile typecheck passed`、密钥卫生扫描（0 泄露）与 **85 / 85** 自动化测试通过。
2. **外部 `WPSDrive` 文档直读与命题书对齐**：
   - 已直接读取并核对 `WPSDrive\AI马拉松` 中的 **`00-项目文档总入口.md`**、**`01-硬件课程与装机模拟-Agent项目文档.md`**、**`03-交互学习平台与运行框架-Agent项目文档.md`**、**`05-项目统筹与质量验证-Agent项目文档.md`** 及 **《AIY 27 初级站 命题书（高中组）》** 原文，确认“硬件优先、每步亲手模拟操作、状态门控防旁路、卡通直观、iPad `>=44pt` 触控优先、横竖屏与安全区适配”均已对齐实现（`02` 软件课程与 `04` 伪代码工具按 `00` 总入口定位为硬件优先后的可选延展，未纳入本次最小切片）。

### 3.2 仍待真机实测项（未用桌面环境替代）

1. **物理 iPad Expo Go 实机与在线 DeepSeek HTTP 交互**：
   - `npx expo start` 局域网/隧道连接、物理 **iPad Expo Go** 扫码真机手势/横竖屏/WebGL 渲染/触觉震动（`expo-haptics`）以及真实 **DeepSeek HTTP API** 在线调用仍标为 **「待真机扫码实测」**，需由用户拿 iPad 扫码实机点验留证。
2. **Git 第三层分支提交与推送**：
   - 本次改动将按 `AGENTS.md` 规范提交并推送至合规第三层分支 **`inotfrk-Fairy-pc-coach-mobile`**（绝不直推 `develop` 或 `master`）。
