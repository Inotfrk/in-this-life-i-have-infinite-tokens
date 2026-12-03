# 交接文档（2026-12-02）

> 写给接手的人 / 下一个 agent / 竞赛答辩团队。只看这一篇就能跑起来、知道做到哪、哪些已在离线沙箱通过验证、哪些需要实机/联网复验、以及外部资料边界。

## 1. 一句话现状

仓库现有三个可运行的教学与装机模块，均支持 **Node 24 离线单测**：

| 模块 | 是什么 | 离线单测状态 |
| --- | --- | --- |
| `apps/pc-coach-mobile` | **AIY 27 高中专业组 Expo Go / iPad 跨平台原型**（初级组 4 环节 + 专业组 ATX/mATX/ITX 多机箱兼容/硅脂/风道/POST 背面接线沙盘 + 「三渲二」点击翻转机箱 + DeepSeek V4.1 flash AI 教练） | 31/31 离线通过（含 `adversarial.test.ts`，3 模块合计 85/85） |
| `apps/hardware-course` | 硬件认知与装机练习（Electron + 原生 JS + Three.js 三渲二，四环节桌面教学课） | 19/19 通过 |
| `apps/pc-builder` | 3D 装机模拟器（Electron + Three.js，真实 O11D 尺寸 + 硅脂 + 物理掉落 + 六步教程 + 开机自检） | 35/35 纯逻辑离线通过（安装 `node_modules` 后 74/74 全绿） |

配套竞赛文档在 `docs/competition/`：
- [docs/competition/PRO_GROUP_PROPOSAL.md](competition/PRO_GROUP_PROPOSAL.md)（高中专业组完整立项与技术说明）
- [docs/competition/PRESENTATION_SCRIPT.md](competition/PRESENTATION_SCRIPT.md)（路演与评委问答逐字稿）
- [docs/competition/PROCESS_CARDS.md](competition/PROCESS_CARDS.md)（开发与演示工序卡）
- [docs/competition/IPAD_EXPO_GUIDE.md](competition/IPAD_EXPO_GUIDE.md)（iPad Expo Go 部署与现场断网演练指南）
- [docs/competition/EVALUATION_RUBRIC.md](competition/EVALUATION_RUBRIC.md)（Gate 2 独立评审记录、85/85 实证与未验证边界披露）

---

## 2. 怎么跑与怎么验

### 2.1 仓库统一验证脚本（Node 24+，100% 离线可跑）

```powershell
# Windows PowerShell（scripts/build.ps1 已保留 UTF-8 BOM 兼容 PowerShell 5.1）
powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task build
powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test
```

```bash
# macOS / Linux
bash scripts/build.sh build
bash scripts/build.sh test
```

`build` 任务会校验全部 JSON 配置、`node --check` 全部 `.js`/`.mjs`、Node 24 `stripTypeScriptTypes` 检查全部 `.ts` 语法，并执行 `sk-` 密钥卫生扫描；`test` 任务会依次运行三个模块的离线单测与密钥卫生扫描。

### 2.2 AIY 27 iPad 原型（`apps/pc-coach-mobile`）

1. **离线单测（无需 `node_modules`）**：
   ```powershell
   node --no-warnings --test apps/pc-coach-mobile/tests/*.test.ts
   ```
2. **联网安装依赖与 iPad Expo Go 真机运行**（在有网 Mac/Windows 终端执行）：
   ```bash
   cd apps/pc-coach-mobile
   cp .env.example .env.local
   # 可选：在 .env.local 中填入 EXPO_PUBLIC_DEEPSEEK_API_KEY（切勿提交！）
   npm install
   npm run typecheck
   npx expo start
   ```
   用 iPad 上的 **Expo Go** 扫码即可运行（Expo SDK 52 内置 `react-native-webview`、`react-native-svg`、`expo-haptics`、`@expo/vector-icons`，无需 `expo prebuild`）。

### 2.3 桌面教学模块（`apps/hardware-course` & `apps/pc-builder`）

```bash
# apps/hardware-course（19 项单测全离线）
cd apps/hardware-course && node --test tests/*.test.js

# apps/pc-builder（无 node_modules 时跑 35 项纯逻辑单测；npm install 后跑 74 项全量）
cd apps/pc-builder && node --test tests/catalog.test.js tests/compat.test.js tests/perf.test.js tests/physics.test.js tests/tutorial.test.js
```

---

## 3. 已验证 vs 未验证清单（严格口径，禁止夸大）

### 已在离线沙箱实证通过（Node.js `v24.22.3`）

- **Node 24 原生 TypeScript 剥离离线测试**：`apps/pc-coach-mobile` 纯逻辑模块（`src/domain/*.ts`、`src/ai/*.ts`、`src/three/*.ts`）采用可擦除 TS 语法 + 显式 `.ts` 扩展名 + 零 `node_modules` 依赖，`node --no-warnings --test apps/pc-coach-mobile/tests/*.test.ts` 可 100% 离线运行。
- **既有模块回归**：`apps/hardware-course` 19/19 离线通过；`apps/pc-builder` 5 组纯逻辑测试（`catalog` / `compat` / `perf` / `physics` / `tutorial`）35/35 离线通过。
- **配置与密钥卫生**：`scripts/build.ps1 -Task build` / `-Task test` 校验 `package.json` / `app.json` / `tsconfig.json`、检查 `.ts`/`.js` 语法，并确保仓库跟踪文件中不存在真实 `sk-` 密钥。

### 明确未在当前离线沙箱验证（需用户外网/实机确认）

1. **`npm install` 与 `tsc --noEmit` 完整 `.tsx` 类型检查**：离线沙箱屏蔽外网 npm registry，需要用户在联网环境（或授权 `BypassSandbox`）执行 `cd apps/pc-coach-mobile && npm install && npm run typecheck`。
2. **iPad 实机 Expo Go & Mac 构建验证**：
   - 真机触屏手势、iPadOS 横竖屏与安全区贴合、WebView 中 Three.js CDN/本地加载 vs Canvas2D/SVG 降级切换、物理 `expo-haptics` 触觉反馈、`EXPO_PUBLIC_DEEPSEEK_API_KEY` 实网调用 DeepSeek V4.1 flash，均需真机复验。
3. **`.git` worktree 提交与推送**：
   - 当前工作树的 `.git` 元数据指向宿主机 `D:\BaiduSyncdisk\...`，在无交互沙箱中受限；需由授权 `BypassSandbox` 的执行或用户本机终端完成 `git status` / `git add` / `git commit` / `git push`（仅推送第三层个人分支，绝不直推 `develop`/`master`）。
4. **Electron 桌面壳**：`apps/pc-builder` / `apps/hardware-course` 的 Electron 二进制在无头沙箱曾出现 `SIGTRAP`，`npm start` / `start:smoke` 需在正常桌面环境运行。

---

## 4. 外部材料验证边界声明（重要）

- **已读并对齐的仓库内/已提供文档**：
  - `05-项目统筹与质量验证-Agent项目文档.md`（验证标准、触屏无跳过门控、双通道反馈、未验证项披露要求）
  - `docs/handover.md`（历史模块验证与踩坑记录）
  - `apps/hardware-course/` 与 `apps/pc-builder/`（既有三渲二与装机物理/兼容性参考实现）
- **明确未在沙箱读取（Unverified-in-Sandbox）的外部路径**：
  - 宿主机 `WPSDrive` 中的 `00`–`04` 号原始文档及《AIY 27 初级站 命题书（高中组）》原文位于工作区沙箱外，自动化流程**未越界读取**，因此在文档与评审清单中均标注为「外部未在沙箱直读，需参赛同学对照原件终审」。

---

## 5. `apps/pc-coach-mobile` 代码地图

```text
apps/pc-coach-mobile/
├── .env.example                 # 环境变量模板（仅占位符，真实密钥放 .env.local 且被 gitignore）
├── App.tsx                      # Expo 根壳：SafeAreaProvider、iPad 横竖屏布局、初级/专业组切换
├── app.json                     # Expo SDK 52：supportsTablet: true、orientation: default
├── package.json                 # 100% Expo Go SDK 52 内置兼容依赖 + 离线 node --test
├── tsconfig.json                # strict + bundler + allowImportingTsExtensions + @types/node
├── src/
│   ├── domain/
│   │   ├── courseMachine.ts     # 初级组 4 环节状态机（认识/连线/保养/装机，零跳过）
│   │   ├── catalog.ts           # 8 类配件库 + ATX/mATX/ITX 3 机箱档案
│   │   └── proStudio.ts         # 专业组兼容校验、硅脂/风道热力学、FPS 遥测、POST 背面接线诊断
│   ├── three/
│   │   ├── caseFlip.ts          # 机箱正背面 0↔π 平滑 Y 轴翻转状态机与 5 个背面交互热点
│   │   └── toonSceneHtml.ts     # 三渲二 Three.js WebView HTML 生成器 + 即时 Canvas2D 降级
│   ├── ai/
│   │   └── deepseekCoach.ts     # DeepSeek V4.1 flash 客户端 + 缓存 + 限流 + 确定性离线兜底
│   ├── theme/
│   │   └── cartoonTokens.ts     # 暖纸 #FAF5E8 + 墨线 #2A2721 + 硬阴影 + 小机灵情绪映射
│   ├── components/
│   │   ├── CartoonCard.tsx      # 卡通描边卡片
│   │   ├── MascotBanner.tsx     # 吉祥物「小机灵」双通道提示条
│   │   ├── Cartoon3DStage.tsx   # WebView 三渲二舞台 + SVG 矢量切换 + 翻转 HUD + 触觉反馈
│   │   └── CoachModal.tsx       # AI 教练抽屉/弹窗（快捷提问 + 离线状态徽标）
│   └── screens/
│       ├── PreCourseScreen.tsx  # 初级组 4 环节交互屏
│       └── ProStudioScreen.tsx  # 专业组机箱选型、装机、硅脂/风道、背面接线与 POST 自检屏
└── tests/                       # Node 24 原生 TS 离线单测（courseMachine/proStudio/caseFlip/toonSceneHtml/deepseekCoach/expoConfig）
```

---

## 6. 密钥安全与 Git 纪律提醒

1. **绝不提交任何真实 API Key**：`.gitignore`（根目录与 `apps/pc-coach-mobile/.gitignore`）已忽略 `.env`、`.env.local`、`.env.*.local` 与 `apps/**/.env*`（仅保留 `.env.example`）。
2. **PowerShell 5.1 脚本编码**：`scripts/build.ps1` 与 `scripts/release.ps1` 若含非 ASCII 字符必须保留 UTF-8 BOM（见 `NOTE.md`）。
3. **三层分支流**：只在第三层 `<账号段>-<电脑段>-<后缀>` 提交与推送，通过 PR 合入 `develop`，再由 `scripts/release.*` 推进 `master`。
