# AIY 27 高中专业组独立评审与质量门禁记录（Evaluation Rubric — Gate 2）

> 历史 Expo 参考材料：源码及本文原始快照已收进 [RAR 归档](../../archive/README.md)。旧源码路径与 Expo 命令仅适用于独立解压目录；当前客户端为 [Godot](../../game/project.godot)，本文保留供赛事内容迁移，不作为当前运行或验证入口。

> **评审对象**：`archive/pc-coach-mobile` 及仓库工程治理产出
> **评审基线**：Node.js `v24.22.3`、Expo SDK 52 / React Native `0.76.5`（含 `npm install` + 全量 `tsc --noEmit` + `expo config --type public` + 11 个测试套件校验）
> **评审结论**：**R1–R6 全部 PASS**，精确自动化测试通过数由 `GATE_RESULT.md` 与 `scripts\build.ps1 -Task test` / `bash scripts/build.sh test` 实测输出记录；物理 iPad Expo Go 真机扫码与在线 DeepSeek HTTP API 调用诚实标注为 **「待真机扫码实测 / 未验证」**。

---

## 一、R1–R6 独立评分总表（Agent-as-Judge Shard A / Shard B + Challenger）

| 准则编号 | 评估维度 | 结论 | 评分 | 核心源码与自动化测试证据 |
| --- | --- | --- | --- | --- |
| **R1** | AIY 27 对齐度与初级组严格动手门控 | **PASS** | **5 / 5** | `src/domain/courseMachine.ts`（`intro` / `connect` 含 PS5 背面翻转交接与非阻断式 USB-A/C 辨识 / `care` 支持滑动+点击双操作 / `build` 4 环节、仅读模拟状态的 `getCourseCompletion`、零跳过/答题旁路）；`tests/courseMachine.test.ts` + `tests/adversarial.test.ts` |
| **R2** | 高中专业组进阶深度 & 四合一完整闭环 | **PASS** | **5 / 5** | `src/domain/{catalog,proStudio,inventors}.ts`（8 大类硬件、`ATX`/`mATX`/`ITX`、故意允许选错+`getHighlightedErrorCategories` 实时报错分类、硅脂/风道、5 阶段 POST 背面接线诊断、2D 虚拟发明家）；`src/domain/softwareCourse.ts`（案例 A–F 6 大互动案例）；`src/domain/pseudocodeEngine.ts`（纯 AST 解释器、单文件 `代码未变化`、脏重置确认、无碰撞重命名/删除、Python/JS 转译预览）；`src/domain/platformRegistry.ts`（`PLATFORM_MODULE_ADAPTERS`、`PI7` 异常重试、`PI9` `PLATFORM_MOCK_PROBES` 隔离 `测试数据`）；对应 `tests/{proStudio,inventors,softwareCourse,pseudocodeEngine,platformRegistry}.test.ts` |
| **R3** | 新手友好卡通 UI 与 iPad 人体工学 | **PASS** | **5 / 5** | `App.tsx`（4 标签一体化外壳：`学习中心` / `硬 · 硬件`[`基础四课`⇄`3渲2 装机工坊`] / `软 · 软件` / `编 · 伪代码`、Finder 面包屑 + `Back` + 圆形步骤徽标、右侧可折叠步骤抽屉、全局 `黑白模式` + `音效开/关` + `护眼降动效`）、`src/theme/cartoonTokens.ts`（暖纸/暗黑双色板、`FOCUS_RING_STYLE`、`MIN_TAP_TARGET = 44`）、`src/hooks/useKeyboardNav.ts`（RN `0.76.5` `focusable` 兼容 + `Ctrl/Cmd+Enter` / `Esc`）、`InventorDrawer.tsx`、`MascotBanner.tsx`、`CartoonCard.tsx`、`CoachModal.tsx`、`Cartoon3DStage.tsx` |
| **R4** | 「三渲二」渲染与丝滑点按翻转机箱 | **PASS** | **5 / 5** | `src/three/caseFlip.ts`（`[0, Math.PI]` 有界指数缓动、PC 5 个背面热点 + PS5 背面接口热点）与 `src/three/toonSceneHtml.ts`（单 `<script>` 约束、首帧即时 Canvas2D + 异步 Three.js `MeshToonMaterial`、`NearestFilter` `toonGradient(4)`、`BackSide` 墨线描边、`OrthographicCamera`、`黑白模式`/`🏷️ 标签`/`💥 爆炸图`+底部进度条+`💡 提示`、`🚨 实时报错`红环与静音受控 WebAudio 提示音、`escapeJsonForHtml`）；`tests/{caseFlip,toonSceneHtml,adversarial}.test.ts` |
| **R5** | DeepSeek V4.1 flash 集成与密钥卫生 | **PASS** | **5 / 5** | `src/ai/deepseekCoach.ts`（静态点访问 `process.env.EXPO_PUBLIC_*`、`deepseek-v4.1-flash`、`explainInventorConcept`、不含 `apiKey` 的 LRU 缓存、12 RPM / 40 会话 / 220 token / 8s 超时护栏、`offlineFallbackReply`、`sanitizeErrorReason`）、`.env.example` 与 `.gitignore`；`tests/{deepseekCoach,expoConfig,adversarial}.test.ts` + 全仓 `sk-` 密钥扫描（0 泄露） |
| **R6** | Expo Go 结构就绪度、CI 接入与仓库整洁度 | **PASS** | **5 / 5** | `archive/pc-coach-mobile/{package.json,app.json,tsconfig.json,babel.config.js,.env.example,.gitignore}`（`supportsTablet: true`、100% Expo Go SDK 52 兼容）、`.github/workflows/release.yml`（已清理占位测试，接入 Node 24 + `npm ci` + `scripts/build.sh test`）、`.github/agents/project-designer.agent.md`、`scripts/build.{ps1,sh}`、`AGENTS.md` §4、`README*.md`、`TODO.md`、`docs/handover.md`、`docs/competition/*.md` |

---

## 二、离线自动化实证汇总（Verifier & Challenger Run）

通过统一脚本 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` / `bash scripts/build.sh test` 实测（Node.js `v24.22.3`）：

- **`archive/pc-coach-mobile/tests/*.test.ts`（11 个离线测试套件）**：覆盖 `platformRegistry.test.ts`、`courseMachine.test.ts`、`proStudio.test.ts`、`inventors.test.ts`、`softwareCourse.test.ts`、`pseudocodeEngine.test.ts`、`caseFlip.test.ts`、`toonSceneHtml.test.ts`、`deepseekCoach.test.ts`、`expoConfig.test.ts` 与 `adversarial.test.ts`（具体通过用例总数见 `GATE_RESULT.md` 及 `scripts/build.*` 实测日志）。
- **编译与卫生检查**：`npm run typecheck`（`tsc --noEmit`）通过，`scripts/build.ps1 -Task test` / `scripts/build.sh test` 全绿且 `sk-` 密钥扫描 0 泄露。
- **Challenger 对抗探针**：验证了极端 `NaN` / `±Infinity` / 负值硅脂输入净化、`deepFreeze` 状态不可变性与非法 `skip`/`answer`/`__proto__` 动作零旁路、`caseFlip` 极值 `deltaMs` 边界收敛、`vm.Script` 对 `</script>` 注入的防逃逸安全、单 `<script>` 约束、`AbortError` 真超时兜底、密钥脱敏以及 `.tsx` 跨文件导入/导出/样式一致性静态检查。

---

## 三、已补充验证项与真机实测边界披露（Mandatory Disclosure）

### 3.1 已补充实测通过项

1. **依赖安装、全量 `.tsx`/`.ts` 编译与 Expo 配置解析**：
   - `npm.cmd --prefix archive/pc-coach-mobile install` / `npm --prefix archive/pc-coach-mobile ci` 完成依赖安装；
   - `npm.cmd --prefix archive/pc-coach-mobile run typecheck`（`tsc --noEmit`，覆盖 `App.tsx` 与全部 `src/**/*.ts` / `src/**/*.tsx` / `tests/**/*.ts`）退出码 `0`、零类型错误；
   - `expo config --type public` 正常解析 SDK `52.0.0`、`supportsTablet: true` 及 `.env.local` 环境变量注入；
   - 统一脚本 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` / `bash scripts/build.sh test` 执行 `[tsc]` 类型检查、`sk-` 密钥卫生扫描（0 泄露）与 11 个离线测试套件（精确通过计数见 `GATE_RESULT.md`）。
2. **外部 `WPSDrive` 文档直读与四合一全部落盘**：
   - 已直接读取并核对 `WPSDrive\AI马拉松` 中的 **`00-项目文档总入口.md`**、**`01-硬件课程与装机模拟-Agent项目文档.md`**、**`02-软件课程与系统修复模拟-Agent项目文档.md`**、**`03-交互学习平台与运行框架-Agent项目文档.md`**、**`04-伪代码运行工具-Agent项目文档.md`**、**`05-项目统筹与质量验证-Agent项目文档.md`** 及 **《AIY 27 初级站 命题书（高中组）》** 原文；四个板块已全部合入 `archive/pc-coach-mobile` 4 标签一体化外壳，并移除冗余旧目录 `apps/hardware-course` 与 `apps/pc-builder`。

### 3.2 仍待真机实测项（未用桌面环境替代）

1. **物理 iPad Expo Go 实机与在线 DeepSeek HTTP 交互（待真机扫码实测 / 未验证）**：
   - `npx expo start` 局域网/隧道连接、物理 **iPad Expo Go** 扫码真机手势/横竖屏/WebGL 渲染/爆炸图/报警音/触觉震动（`expo-haptics`）以及真实 **DeepSeek HTTP API** 在线调用仍标为 **「待真机扫码实测 / 未验证」**，需由用户拿 iPad 扫码实机点验留证。
2. **Git 第三层分支提交与推送**：
   - 本次改动将按 `AGENTS.md` 规范提交并推送至合规第三层分支 **`inotfrk-Fairy-pc-coach-mobile`**（绝不直推 `develop` 或 `master`）。
