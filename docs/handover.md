# 交接文档（2026-12-03）

> 写给接手的人 / 下一个 agent / 竞赛答辩团队。只看这一篇就能跑起来、知道做到哪、哪些已实测通过、哪些仍待物理 iPad 真机复验。

## 1. 一句话现状

仓库已完成四合一整合，现以 **`apps/pc-coach-mobile`** 作为唯一的跨平台 iPad 成品原型，将 `WPSDrive\AI马拉松` 文档中的四个板块全部合入同一应用内：

| 一体化板块 | 对应文档 | 核心实现文件 |
| --- | --- | --- |
| **学习中心（统一平台）** | `03-交互学习平台与运行框架` | `src/domain/platformRegistry.ts`、`src/screens/PlatformHubScreen.tsx` |
| **硬件基础四课** | `01-硬件课程与装机模拟`（初级） | `src/domain/courseMachine.ts`、`src/screens/PreCourseScreen.tsx` |
| **3渲2 装机工坊 + AI 教练** | `01`（专业进阶）+ DeepSeek | `src/domain/{catalog,proStudio}.ts`、`src/three/{caseFlip,toonSceneHtml}.ts`、`src/ai/deepseekCoach.ts`、`src/screens/ProStudioScreen.tsx` |
| **软件课程与系统修复模拟** | `02-软件课程与系统修复模拟` | `src/domain/softwareCourse.ts`、`src/screens/SoftwareCourseScreen.tsx` |
| **伪代码运行工具（试点语法）** | `04-伪代码运行工具` | `src/domain/pseudocodeEngine.ts`、`src/screens/PseudocodeLabScreen.tsx` |

多余的历史独立桌面目录（`apps/hardware-course`、`apps/pc-builder`）已移除，历史源码保留在 git 提交记录中。

配套竞赛文档在 `docs/competition/`：
- [docs/competition/PRO_GROUP_PROPOSAL.md](competition/PRO_GROUP_PROPOSAL.md)（高中专业组完整立项与四合一技术说明）
- [docs/competition/PRESENTATION_SCRIPT.md](competition/PRESENTATION_SCRIPT.md)（路演与评委问答逐字稿）
- [docs/competition/PROCESS_CARDS.md](competition/PROCESS_CARDS.md)（开发与演示工序卡）
- [docs/competition/IPAD_EXPO_GUIDE.md](competition/IPAD_EXPO_GUIDE.md)（iPad Expo Go 部署与现场断网演练指南）
- [docs/competition/EVALUATION_RUBRIC.md](competition/EVALUATION_RUBRIC.md)（评审记录、实测结果与真机验证边界）

---

## 2. 怎么跑与怎么验

### 2.1 仓库统一验证脚本（Node 24+）

```powershell
# Windows PowerShell
powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task build
powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test
```

```bash
# macOS / Linux
bash scripts/build.sh build
bash scripts/build.sh test
```

`build` 与 `test` 任务会校验全部 JSON 配置、`babel.config.js` 语法、Node 24 `stripTypeScriptTypes` 检查全部 `.ts`、全量 `tsc --noEmit`（安装 `node_modules` 后）、`sk-` 密钥卫生扫描，并运行 `apps/pc-coach-mobile/tests/*.test.ts` 全部测试套件。

### 2.2 AIY 27 一体化 iPad 应用（`apps/pc-coach-mobile`）

```powershell
cd apps/pc-coach-mobile
Copy-Item .env.example .env.local
# 在 .env.local 填入 EXPO_PUBLIC_DEEPSEEK_API_KEY（已加入 .gitignore，绝不提交）
npm.cmd install
npm.cmd run typecheck
npx.cmd expo start
```

用 iPad 上的 **Expo Go** 扫码即可运行（Expo SDK 52 内置 `react-native-webview`、`react-native-svg`、`expo-haptics`、`@expo/vector-icons`）。

---

## 3. 已验证 vs 待真机实测清单（严格口径）

### 已实测通过（Node.js `v24.22.3` + TypeScript `tsc --noEmit`）

- **依赖与全量 TypeScript 编译**：`npm.cmd --prefix apps/pc-coach-mobile install`、`npm.cmd --prefix apps/pc-coach-mobile run typecheck`（覆盖 `App.tsx` 与全部 `.tsx`/`.ts`）及 `expo config --type public` 全部通过。
- **一体化核心单测**：`apps/pc-coach-mobile/tests/*.test.ts`（覆盖 `platformRegistry`、`courseMachine`、`proStudio`、`softwareCourse`、`pseudocodeEngine`、`caseFlip`、`toonSceneHtml`、`deepseekCoach`、`expoConfig`、`adversarial`）全部通过。
- **密钥卫生与 Git**：仓库跟踪文件 `0` 处 `sk-` 密钥泄露；第三层合规分支 `inotfrk-Fairy-pc-coach-mobile` 已提交推送。

### 待真机实测项（未用桌面环境替代）

- **物理 iPad Expo Go 真机点验**：真机触屏手势、横竖屏旋转与安全区留边、软键盘弹出不遮挡保存/运行按钮、WebView 三渲二与 SVG 切换、`expo-haptics` 震动反馈，以及真实 `DeepSeek` 在线 API 响应，均须在实体 iPad 扫码实测并留存截图录屏。

---

## 4. `apps/pc-coach-mobile` 代码地图

```text
apps/pc-coach-mobile/
├── .env.example                       # 环境变量模板（真实密钥放 .env.local，已 gitignore）
├── App.tsx                            # 5 标签一体化外壳（学习中心/硬件基础/3渲2装机/软件修复/伪代码 + AI 助教）
├── app.json                           # Expo SDK 52：supportsTablet: true、orientation: default
├── package.json                       # Expo Go SDK 52 内置兼容依赖 + 离线 node --test
├── tsconfig.json                      # strict + bundler + allowImportingTsExtensions + @types/node
├── src/
│   ├── domain/
│   │   ├── platformRegistry.ts        # 03 平台契约校验、分层筛选与生命周期状态机
│   │   ├── courseMachine.ts           # 01 初级组 4 环节状态机（零跳过）
│   │   ├── catalog.ts                 # 8 类配件库 + ATX/mATX/ITX 3 机箱档案
│   │   ├── proStudio.ts               # 01 专业组兼容校验、硅脂/风道、FPS 遥测、POST 背面接线诊断
│   │   ├── softwareCourse.ts          # 02 软件课程与系统修复模拟（案例 A/B/C）
│   │   └── pseudocodeEngine.ts        # 04 纯代码伪代码词法/AST/受限解释器与虚拟文件工作区
│   ├── three/
│   │   ├── caseFlip.ts                # 机箱正背面 0↔π 平滑 Y 轴翻转状态机与 5 个背面交互热点
│   │   └── toonSceneHtml.ts           # 三渲二 Three.js WebView HTML 生成器 + 即时 Canvas2D 降级
│   ├── ai/
│   │   └── deepseekCoach.ts           # DeepSeek V4.1 flash 客户端 + 缓存 + 限流 + 确定性离线兜底
│   ├── theme/
│   │   └── cartoonTokens.ts           # 暖纸 #FAF5E8 + 墨线 #2A2721 + 硬阴影 + 小机灵情绪映射
│   ├── components/
│   │   ├── CartoonCard.tsx            # 卡通描边卡片
│   │   ├── MascotBanner.tsx           # 吉祥物「小机灵」双通道提示条
│   │   ├── Cartoon3DStage.tsx         # WebView 三渲二舞台 + SVG 矢量切换 + 翻转 HUD + 触觉反馈
│   │   └── CoachModal.tsx             # AI 教练抽屉/弹窗
│   └── screens/
│       ├── PlatformHubScreen.tsx      # 03 统一学习中心屏
│       ├── PreCourseScreen.tsx        # 01 硬件基础 4 环节交互屏
│       ├── ProStudioScreen.tsx        # 01 3渲2 专业装机与 POST 自检屏
│       ├── SoftwareCourseScreen.tsx   # 02 软件修复模拟屏（案例 A/B/C）
│       └── PseudocodeLabScreen.tsx    # 04 伪代码运行工具屏（虚拟文件 + 符号条 + 双语假控制台）
└── tests/                             # 10 个 Node 24 原生 TS 离线自动化测试套件
```
