# iPad Expo Go 真机部署与现场演示指南（`archive/pc-coach-mobile`）

> 仅供复现已归档的 Expo 原型。日常运行请使用 [Godot 默认启动命令](../../AGENTS.md#41-默认启动)。
>
> 本指南面向开发联调与 AIY 27 赛场现场演示，帮助你在 Windows / macOS 上快速把 `archive/pc-coach-mobile` 跑在真机 iPad 的 **Expo Go** 中，并做好弱网/断网应急兜底。

---

## 一、环境准备

1. **电脑端**：
   - Node.js `v22+` / `v24+`（仓库验证基线为 `v24.22.3`）
   - npm（Windows PowerShell 建议直接用 `npm.cmd`，避免 ExecutionPolicy 拦截 `npm.ps1`）
2. **iPad 端**：
   - 从 App Store 安装官方 **Expo Go**（支持 Expo SDK 52）。
   - 确保 iPad 与开发机处于同一局域网（校园网若隔离 AP 间通信，请使用手机个人热点或 `--tunnel`）。

---

## 二、安装依赖与启动（首次需联网）

```bash
cd archive/pc-coach-mobile

# 1. 可选：配置 AI 内核（不配置也可完整使用离线 AI 教练兜底）
cp .env.example .env.local
# 用编辑器打开 .env.local：
#   - DeepSeek：填 EXPO_PUBLIC_DEEPSEEK_API_KEY
#   - Codex（OpenAI Responses API）：填 EXPO_PUBLIC_OPENAI_API_KEY
#   - 用 EXPO_PUBLIC_AI_PROVIDER=deepseek|openai 指定默认内核
# 注意：.env.local 已被 .gitignore 忽略，绝不要提交到 git！

# 2. 安装 Expo SDK 52 内置兼容依赖
npm install

# 3. 执行完整 TypeScript 校验（包含 .tsx 组件）
npm run typecheck

# 4. 启动 Metro 服务
npx expo start
```

- 如果终端二维码扫码无法直连（常见于校园网/比赛会场内网隔离），改用：
  ```bash
  npx expo start --tunnel
  ```
- 或使用手机热点同时连接电脑与 iPad，局域网延迟最低、最稳定。

---

## 三、iPad 实机检查矩阵

拿到真机 iPad 后，建议按以下顺序逐项打勾验证：

| 检查项 | 操作方法 | 期望表现 |
| --- | --- | --- |
| **4 标签外壳与全局开关** | 依次点击 `学习中心`、`硬 · 硬件`、`软 · 软件`、`编 · 伪代码` 与顶部 `Back`/面包屑、`黑白模式`、`音效开/关`、`护眼降动效` | 顶部 Finder 面包屑与圆形步骤徽标同步更新；`黑白模式` 即时切换全屏（含 3D 舞台）配色；静音时 WebAudio 报错音不发声 |
| **学习中心 (`PI7` / `PI9`)** | 在 `学习中心` 测试 `硬/软/编` 快捷卡、点击 `模拟异常 -> 重试` 及 `PI9 契约校验演示器` | `PI7` 异常覆盖层出现并可点击 `🔄 重试模块` 恢复；`PI9` 仅标为 `测试数据` 的探针通过且隔离于真实进度 |
| **安全区与横竖屏** | 旋转 iPad 横屏 ↔ 竖屏，并点击右侧步骤列表折叠按钮 | 横屏左右分栏（左 3D 舞台 / 右可折叠操作面板）；竖屏上下堆叠，不被 Home 条或状态栏遮挡 |
| **触控与震动反馈** | 点击配件卡片、插线端口、翻转按钮 | 按钮易点中（`>=44pt`），`expo-haptics` 触发轻触反馈，无报错弹窗 |
| **硬件基础 4 环节** | 在 `硬 · 硬件` → `基础四课` 完成 `认识电脑`、`虚拟连线`（含 PS5 背面翻转与 USB-A/C 辨识）、`保养判断`（滑动+点击）、`虚拟装机` | 必须真实操作才能点亮完成徽章；带电擦拭/错插 DP 线有清晰报错；可呼出 2D 虚拟发明家抽屉 |
| **软件修复（6 案例）与伪代码** | 切入 `软 · 软件`（案例 A–F）与 `编 · 伪代码` 标签 | 拔除 U 盘恢复、WPS 工具栏保存跟踪、多系统/黑白/正版甄别正常流转；伪代码支持重命名/删除、脏重置确认、`代码未变化` 提示与 Python/JS 转译预览 |
| **三渲二 3D 交互增强** | 在 `硬 · 硬件` → `3渲2 装机工坊` 轻点机箱翻转，测试 `🏷️ 标签`、`💥 爆炸图`、`💡 提示`、`学习/练习模式` 与 `🚨 实时报错` | 机箱顺滑翻转 `0 ↔ π`；爆炸图展开并更新底部进度条；实时报错触发红色报警环与提示音 |
| **SVG 矢量模式切换** | 点击舞台右上角模式切换至「卡通矢量模式（SVG）」 | 立即切为纯原生 `react-native-svg` 卡通视图，支持同样流畅的正面/背面点击 |
| **POST 背面接线排障** | 故意把显示器线插到「主板 I/O」或关闭电源开关，点运行 POST | 准确报 `NO_DISPLAY` / `NO_POWER`；切回「独显口」+ 开电源开关后报 `BOOT_OK` |
| **AI 教练与断网兜底** | 有网提问一次 → 拔掉 Key 或断网再提问；弹窗顶部「🧠 模型内核」可在 `DeepSeek` / `Codex` 之间切换 | 有网走对应 API 并缓存；无网/限流时无缝返回确定性中文教学回复，不崩溃 |

---

## 四、常见问题排查（Troubleshooting）

1. **Windows 下报 `npm.ps1 无法加载，因为在此系统上禁止运行脚本`**：
   - 使用 `npm.cmd install`、`npm.cmd run typecheck`、`npx.cmd expo start`。
2. **赛场完全无外网，`Three.js` 3D 舞台会怎样？**
   - `Cartoon3DStage` 内的 HTML 首帧 **<50ms** 直接以本地嵌入式 **3D 投影 Canvas2D 卡通引擎**渲染并支持点击翻转，同时可一键切至 **`react-native-svg`** 矢量视图，完全不依赖外网 CDN。
3. **修改 `.env.local` 后 AI 教练没生效**：
   - Expo Metro 会缓存环境变量内联结果，修改 `.env.local` 后请执行 `npx expo start -c` 清缓存重启。
   - 两颗内核**始终**显示在弹窗顶部：已配 Key 的为实线芯片，未配 Key 的为虚线并标 `未配 Key`，点选后会提示该填哪个环境变量；此时提问走离线兜底。
4. **只跑离线自动化测试（无需 `node_modules` 与真机）**：
   - 在仓库根目录执行：
     ```powershell
     powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test
     ```
