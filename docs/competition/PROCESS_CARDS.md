# AIY 27 高中专业组工序卡（Process Cards）

> 历史 Expo 参考材料：源码及本文原始快照已收进 [RAR 归档](../../archive/README.md)。旧源码路径与 Expo 命令仅适用于独立解压目录；当前客户端为 [Godot](../../game/project.godot)，本文保留供赛事内容迁移，不作为当前运行或验证入口。

> 本文件将产品架构、课堂教学链路与赛前验收拆解为可执行的标准化工序卡，便于团队分工、开发追踪与现场演示排练。

---

## 一、工程研发工序卡（M1 – M6）

| 工序卡 | 责任模块 | 核心交付物 | 关键不变量 / 质量门禁 |
| --- | --- | --- | --- |
| **PC-01 领域内核卡** | `src/domain/{courseMachine,inventors,catalog,proStudio}.ts` | 初级 4 环节（含 PS5 翻转、USB-A/C 辨识、保养滑动+点击）+ 2D 虚拟发明家 + 8 类硬件库 + 3 机箱 + 兼容/硅脂/风道/POST/实时报错分类 | 可擦除 TS 语法、显式 `.ts` 扩展名、零 `node_modules` 依赖、`NaN` 净化、零跳过通关 |
| **PC-02 三渲二与翻转卡** | `src/three/{caseFlip,toonSceneHtml}.ts` | `0 ↔ π` 阻尼翻转（PC/PS5）+ 背面热点 + Three.js / Canvas2D 双引擎 HTML（黑白模式/标签/爆炸图/报错红环/静音受控 WebAudio） | `MeshToonMaterial` + 4 阶 `NearestFilter` + `BackSide` 描边 + 单 `<script>` 约束 + XSS 安全转义 |
| **PC-03 AI 教练卡** | `src/ai/deepseekCoach.ts` | DeepSeek V4.1 flash 客户端 + 发明家概念延伸 + 缓存 + 限流 + 离线兜底 | 静态点读取 `EXPO_PUBLIC_DEEPSEEK_*`、缓存命中 0 API 消耗、密钥零泄露 |
| **PC-04 卡通 UI 组件卡** | `src/theme/cartoonTokens.ts` + `src/components/*.tsx` | 暖纸/暗黑双色板 + 吉祥物横幅 + 3D/SVG 舞台（底部进度条+💡提示）+ AI 抽屉 + 2D 发明家抽屉 | 全交互按钮 `>=44pt`、图标+文字双通道、WebView 只挂载一次并通过 `injectJavaScript` 同步 |
| **PC-05 iPad 4 标签一体化壳卡** | `App.tsx`, `app.json`, `src/hooks/useKeyboardNav.ts`, `src/screens/*.tsx` | 4 标签外壳（学习中心 / 硬·硬件[基础四课⇄3渲2工坊] / 软·软件[6案例] / 编·伪代码）+ Finder 面包屑/`Back`/步骤徽标 + 右侧折叠抽屉 + 全局黑白/音效/降动效 | `supportsTablet: true`、`orientation: "default"`、RN `0.76.5` `focusable` 兼容、切标签保留状态、无压力/悬停/强制拖拽依赖 |
| **PC-06 离线测试与治理卡** | `tests/*.test.ts`, `scripts/build.*`, `.github/workflows/release.yml`, `docs/` | 11 组 Node 24 离线单测 + `tsc --noEmit` + 密钥卫生扫描 + CI 统一构建/测试 + 竞赛文档 | `scripts/build.ps1 -Task test` 全绿、`.env*` 被 gitignore、明确真机未验证边界 |

---

## 二、现场演示操作工序卡（Demo Choreography Card）

| 步骤 | 画面/屏幕 | 演示动作 | 预期系统反应 | 讲解重点 |
| --- | --- | --- | --- | --- |
| **D-01** | 初级课程 · `care` | 不关机直接点击屏幕区域擦拭 | 吉祥物切换 `oops` 表情，提示「带电擦拭有触电/短路风险」 | 演示触屏优先与安全门控，看提示无法跳过通关 |
| **D-02** | 初级课程 · `care` | `关机` → `拔电源` → `超细纤维布` + `轻擦` → 擦完 3 区 → `归位` | 通关徽章点亮，吉祥物切换 `celebrate` | 说明 4 环节全部遵循「真操作才算完成」 |
| **D-03** | 硬 · 硬件（`3渲2 装机工坊`）· 选件 | 切换 `Cooler Master NR200 ITX` + 超长 336mm 显卡（开启 `🚨 实时报错`） | 兼容面板报 `gpu-length` 红色错误；3D 舞台触发红色报警环与提示音（受 `音效开/关` 控制） | 证明「故意允许选错 + 实时视觉/声音报警」才能教出真实排错思维 |
| **D-04** | 硬 · 硬件（`3渲2 装机工坊`）· 硅脂与爆炸图 | 点击 `💥 爆炸图`、`🏷️ 标签`、`💡 提示` 灯泡并呼出 `👨‍🔬 人物讲解` | 舞台分步展开内部硬件、展示中文标注与底部进度条，打开 2D 虚拟发明家抽屉 | 展示零门槛可视化拆解、探索提示与跨学科人物科普 |
| **D-05** | 硬 · 硬件（`3渲2 装机工坊`）· **3D 机箱** | **直接轻点 3D 机箱本体**（或点 `🔄 翻转机箱`） | 机箱顺滑绕 Y 轴旋转 `0 → π`，露出机箱背面 5 个接口热点 | 展示「三渲二」渲染与正反面一体交互 |
| **D-06** | 硬 · 硬件（`3渲2 装机工坊`）· 背面 POST | 将显示线接到 **主板核显口** 或关闭电源开关，点 `运行 POST` | 亮起 `VGA` / `OFF` 报错，提示 `NO_DISPLAY` / `NO_POWER` | 还原新手装机点不亮的经典第一现场 |
| **D-07** | AI 教练弹窗 & 发明家抽屉 | 点击「问问 AI 教练」解释刚才的报错 | DeepSeek V4.1 flash（或离线兜底）2 句话给出直白指导 | 展示缓存、限流与断网零崩溃能力 |
| **D-08** | 硬 · 硬件（`3渲2 装机工坊`）· 排障点亮 | 拨开电源开关 `I`、显示线改接 **独立显卡口**，再点 `运行 POST` | 绿色 **`BOOT_OK`**，`1-short` 蜂鸣，吉祥物庆祝 | 完整闭环收尾 |
| **D-09** | `软 · 软件` & `编 · 伪代码` | 切至软件 6 案例（如案例 C WPS 工具栏 / 案例 F 正版甄别）与伪代码 Python/JS 转译预览 | 软件沙盒实时更新未保存状态，伪代码展示纯 AST 转译结果并支持重命名/重置确认 | 展示四合一软件闭环与全局 `黑白模式` 一致性 |

---

## 三、赛前 5 分钟检查工序卡（Pre-Flight Checklist）

1. **代码与测试**：运行 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test`（或 `bash scripts/build.sh test`），确认全部测试与密钥扫描通过。
2. **依赖与静态类型**：在 `archive/pc-coach-mobile` 目录确认 `npm run typecheck` 通过（0 TypeScript 报错）。
3. **密钥隔离**：检查 `git status` 确保 `.env.local` 未被跟踪，`.env.example` 仅含占位符。
4. **iPad 现场模式预演**：
   - 将 iPad 与笔记本连入同一 Wi-Fi（或开启热点 + `npx expo start --tunnel`）；
   - 测试横屏分栏与竖屏堆叠各操作 1 轮；
   - 试切一次「卡通矢量模式（SVG）」与离线 AI 回复，确保弱网环境下演示节奏不被打断。
