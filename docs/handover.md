# Expo 原型交接文档（2026-12-03）

> 本文保留旧版 Expo 原型的交接记录。当前默认运行 [Godot 客户端](../AGENTS.md#41-默认启动)。

## 1. 一句话现状

[已归档的 Expo 原型](../archive/pc-coach-mobile/README.md)曾将 `WPSDrive\AI马拉松` 文档中的四个板块整合到同一个跨平台 iPad 应用中：

| 一体化板块 | 对应文档 | 核心实现文件 |
| --- | --- | --- |
| **统一 4 标签外壳与全局控制** | 全应用外壳 | `App.tsx`、`src/theme/cartoonTokens.ts`、`src/hooks/useKeyboardNav.ts`、`src/components/InventorDrawer.tsx` |
| **学习中心（统一平台）** | `03-交互学习平台与运行框架` | `src/domain/platformRegistry.ts`、`src/screens/PlatformHubScreen.tsx` |
| **硬件基础四课** | `01-硬件课程与装机模拟`（初级） | `src/domain/courseMachine.ts`、`src/domain/inventors.ts`、`src/screens/PreCourseScreen.tsx` |
| **3渲2 装机工坊 + AI 教练** | `01`（专业进阶）+ DeepSeek / Codex | `src/domain/{catalog,proStudio,inventors}.ts`、`src/three/{caseFlip,toonSceneHtml}.ts`、`src/ai/coach.ts`（`deepseekCoach.ts` 兼容转出）、`src/screens/ProStudioScreen.tsx` |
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

`build` 与 `test` 会检查归档的 Expo 原型配置、JS / TS / TSX 语法、全量 `tsc --noEmit`（安装 `node_modules` 后）和密钥卫生；`test` 还运行 `archive/pc-coach-mobile/tests/*.test.ts` 全部回归套件。

### 2.2 复现历史 Expo 版本

仅在需要回看旧版时，使用 [Expo Go 历史运行指南](competition/IPAD_EXPO_GUIDE.md)。

---

## 3. 已验证 vs 待真机实测清单（严格口径）

### 已实测通过（Node.js `v24.22.3` + TypeScript `tsc --noEmit`）

- **依赖与全量 TypeScript 编译**：`npm.cmd --prefix archive/pc-coach-mobile install`、`npm.cmd --prefix archive/pc-coach-mobile run typecheck`（覆盖 `App.tsx` 与全部 `.tsx`/`.ts`）及 `expo config --type public` 全部通过。
- **一体化核心单测**：`archive/pc-coach-mobile/tests/*.test.ts` 共 **12 个离线测试套件**（覆盖 `platformRegistry`、`courseMachine`、`proStudio`、`inventors`、`softwareCourse`、`pseudocodeEngine`、`caseFlip`、`toonSceneHtml`、`coachProviders`、`deepseekCoach`、`expoConfig`、`adversarial`），具体通过用例计数以 `scripts\build.ps1 -Task test` / `bash scripts/build.sh test` 与 `GATE_RESULT.md` 实测输出为准。
- **密钥卫生与 Git**：仓库跟踪文件 `0` 处 `sk-` 密钥泄露；第三层合规分支 `inotfrk-Fairy-pc-coach-mobile` 已提交推送。

### 待真机实测项（未用桌面环境替代）

- **物理 iPad Expo Go 真机点验（待真机扫码实测 / 未验证）**：真机触屏手势、横竖屏旋转与安全区留边、软键盘弹出不遮挡保存/运行按钮、WebView 三渲二（含爆炸图/标签/报错红环/WebAudio 提示音）与 SVG 切换、`expo-haptics` 震动反馈，以及真实 `DeepSeek` 在线 API HTTP 响应，均须在实体 iPad 扫码实测并留存截图录屏。

---

## 4. `archive/pc-coach-mobile` 代码地图

```text
archive/pc-coach-mobile/
├── .env.example                       # 环境变量模板（真实密钥放 .env.local，已 gitignore）
├── App.tsx                            # 4 标签一体化外壳（学习中心/硬·硬件[基础四课⇄3渲2工坊]/软·软件/编·伪代码 + Finder 面包屑 + 全局黑白/音效/降动效 + AI 助教 + 发明家抽屉）
├── app.json                           # Expo SDK 52：supportsTablet: true、orientation: default
├── package.json                       # Expo Go SDK 52 内置兼容依赖 + 离线 node --test
├── tsconfig.json                      # strict + bundler + allowImportingTsExtensions + @types/node
├── src/
│   ├── domain/
│   │   ├── platformRegistry.ts        # 03 平台契约校验（PLATFORM_MODULE_ADAPTERS / PI7 / PI9 PLATFORM_MOCK_PROBES）、分层筛选与生命周期状态机
│   │   ├── courseMachine.ts           # 01 初级组 4 环节状态机（含 PS5 背面翻转交接、非阻断 USB-A/C 辨识、保养滑动+点击、零跳过）
│   │   ├── inventors.ts               # 2D 虚拟发明家人物设定与课题映射（INVENTOR_PERSONAS）
│   │   ├── catalog.ts                 # 8 类配件库 + ATX/mATX/ITX 3 机箱档案
│   │   ├── proStudio.ts               # 01 专业组兼容校验、实时报错分类、硅脂/风道、FPS 遥测、POST 背面接线诊断
│   │   ├── softwareCourse.ts          # 02 软件课程与系统修复模拟（6 案例：A–F）
│   │   └── pseudocodeEngine.ts        # 04 纯 AST 伪代码词法/解释器、Python/JS 转译预览与虚拟文件工作区
│   ├── three/
│   │   ├── caseFlip.ts                # 机箱/PS5 正背面 0↔π 平滑 Y 轴翻转状态机与背面交互热点
│   │   └── toonSceneHtml.ts           # 三渲二 Three.js WebView HTML（单 script：黑白模式/标签/爆炸图/红色报警环/静音受控 WebAudio）+ 即时 Canvas2D 降级
│   ├── ai/
│   │   └── deepseekCoach.ts           # DeepSeek V4.1 flash 客户端 + 发明家概念讲解 + 缓存 + 限流 + 确定性离线兜底
│   ├── hooks/
│   │   └── useKeyboardNav.ts          # 键盘导航与 RN 0.76.5 兼容 Focus Ring 辅助 Hook
│   ├── theme/
│   │   └── cartoonTokens.ts           # 暖纸/暗黑双色板（getCartoonPalette）+ 墨线 + 硬阴影 + FOCUS_RING_STYLE + 小机灵情绪映射
│   ├── components/
│   │   ├── CartoonCard.tsx            # 卡通描边卡片（支持 Dark/Light）
│   │   ├── MascotBanner.tsx           # 吉祥物「小机灵」双通道提示条（支持 Dark/Light）
│   │   ├── Cartoon3DStage.tsx         # WebView 三渲二舞台 + SVG 矢量切换 + 底部进度条 + 💡提示 + 翻转 HUD + 触觉反馈
│   │   ├── CoachModal.tsx             # AI 教练抽屉/弹窗（支持 Dark/Light + DeepSeek/Codex 内核切换）
│   │   └── InventorDrawer.tsx         # 2D 虚拟发明家讲解抽屉 + AI 延伸提问（跟随当前内核）
│   └── screens/
│       ├── PlatformHubScreen.tsx      # 03 统一学习中心屏（硬/软/编快捷卡 + PI7 异常重试演示 + PI9 正反探针校验器）
│       ├── PreCourseScreen.tsx        # 01 硬件基础 4 环节交互屏（含 PS5 翻转、USB-A/C、滑动+点击保养、发明家入口）
│       ├── ProStudioScreen.tsx        # 01 3渲2 专业装机屏（学习/练习模式、标签、爆炸图、实时报错、右侧折叠步骤抽屉）
│       ├── SoftwareCourseScreen.tsx   # 02 软件修复模拟屏（案例 A–F 可视化桌面/主机/WPS工具栏/多系统/黑白对比/正版甄别）
│       └── PseudocodeLabScreen.tsx    # 04 伪代码运行工具屏（单文件代码未变化、脏重置确认、重命名/删除、AST 转译预览、快捷键）
└── tests/                             # 12 个 Node 24 原生 TS 离线自动化测试套件
```
