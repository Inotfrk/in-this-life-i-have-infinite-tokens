# In this life I have infinite tokens.

> **仓库当前状态：AIY 27 高中专业组一体化跨平台 iPad 应用（整合硬件基础、3渲2 装机、软件修复模拟、伪代码工具与统一学习平台）+ 多 Agent 协作工作流。**
>
> 仓库现以唯一的统一应用及配套赛事材料、统一脚本交付：
>
> - [apps/pc-coach-mobile](apps/pc-coach-mobile/package.json)：**装机小机灵 · PC Coach（AIY 27 高中专业组 Expo Go / iPad 一体化软件）**。
>   - **统一交互学习平台（`03` 学习中心）**：基础/进阶分层筛选、v0.2 清单强交互校验、生命周期状态隔离、实时进度汇总与护眼降动效模式。
>   - **硬件基础四课（`01` 初级闭环）**：`认识电脑` → `虚拟连线` → `保养判断` → `虚拟装机`，全触屏点选、≥44pt 热区、严格动手通关门控（零跳过）。
>   - **3渲2 装机工坊 & AI 教练（`01` 专业进阶）**：
>     1. **Pro Build & Compatibility Studio**：`ATX` / `mATX` / `ITX` 三尺寸机箱档案、8 类硬件目录、兼容/冲突检测（故意允许选错以观察报错）、硅脂涂抹与风道朝向热力学模型、FPS/瓶颈遥测，以及结合机箱背面真实接线的 **POST 开机自检沙盘**。
>     2. **「三渲二」3D 卡通渲染 + 丝滑点按翻转机箱**：`MeshToonMaterial` + 4 阶 `NearestFilter` 梯度贴图 + `BackSide` 墨线描边 + 正交 2D 视角，并内置零加载延迟的 3D 投影 Canvas2D / `react-native-svg` 兜底；支持在 3D 机箱上直接点击或通过 HUD 按钮实现 `0 ↔ π` 平滑 Y 轴翻转，露出机箱背面 5 大接线热点。
>     3. **DeepSeek V4.1 flash AI 教练**：内置错误科普、装机建议与场景问答，带内存缓存、每分钟/单会话配额限制与确定性离线兜底。
>   - **软件课程与系统修复模拟（`02` 纯内存沙盒）**：案例 A（桌面快捷方式不等于卸载 + 回收站还原/模拟卸载）、案例 B（开机故障 + 拔除干扰 U 盘重启恢复 + 安全求助出口）、案例 C（模拟文档保存与未保存跟踪）。
>   - **伪代码运行工具（`04` 试点语法）**：手写词法/语法/AST 解释器（零 `eval`）、最多 10 个内存虚拟文件、触屏符号条、中文/EN 错误定位切换、分片可中断运行/停止与防旁路通关门控。
> - [docs/competition/](docs/competition/PRO_GROUP_PROPOSAL.md)：AIY 27 高中专业组立项方案、路演逐字稿、工序卡、iPad Expo Go 上手指南与独立评审标准。
>
> 协作与接手文档：
> - 完整规则：[AGENTS.md](AGENTS.md)（每次对话自动加载）
> - 交接手册：[docs/handover.md](docs/handover.md)（跑法、验证现状与下一步）
> - 待办队列：[TODO.md](TODO.md)（唯一清单）
> - agent 留言板：[NOTE.md](NOTE.md)（只追加）
> - 分支对照表：[.agents/branch-registry.md](.agents/branch-registry.md)
> - 远端规则：[scripts/github-rulesets.ps1](scripts/github-rulesets.ps1)（`master` / `develop` 只收 PR，`<账号段>-*` 只许本人推）

## 快速验证与运行

### 1. 统一验证（Node 24+，离线可跑）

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

`test` 任务会自动运行：
- `apps/pc-coach-mobile` 全部 JSON / JS / TS / TSX 语法检查与 `tsc --noEmit`（安装 `node_modules` 后）
- `apps/pc-coach-mobile/tests/*.test.ts`（10 个全离线自动化测试套件）
- 全仓密钥卫生检查（确认无真实 `sk-` 密钥或未忽略的 `.env` 密钥）

### 2. iPad Expo Go 真机预览（`apps/pc-coach-mobile`）

```bash
cd apps/pc-coach-mobile
cp .env.example .env.local   # 可选：填入 EXPO_PUBLIC_DEEPSEEK_API_KEY（不填则自动走离线教练兜底）
npm install
npm run typecheck
npx expo start               # 使用 iPad 上的 Expo Go App 扫码预览
```

更多真机调优与断网兜底说明见 [docs/competition/IPAD_EXPO_GUIDE.md](docs/competition/IPAD_EXPO_GUIDE.md)。

## 仓库怎么用（分支与三层流）

分支只有三层，改动只能**自下往上**流动：

| 层次 | 分支 | 是什么 |
| --- | --- | --- |
| 第一层 | `master` | **线上发布版本**，任何时刻都能直接发布 |
| 第二层 | `develop` | **开发主线**，所有开发者汇集到这里 |
| 第三层 | `<账号段>-<电脑段>-<后缀>` | **账号自己的分支**，随时 push，互不影响；只能推自己账号段的分支 |

```mermaid
flowchart BT
    A["第三层：&lt;账号段&gt;-&lt;电脑段&gt;-ui<br/>（本地开发，随时 push）"] --> B["第三层：&lt;账号段&gt;-&lt;电脑段&gt;-Main<br/>（该机器的集成分支）"]
    B --> C["第二层：develop<br/>（开发主线）"]
    C --> D["第一层：master<br/>（线上发布版本）"]
```

1. **在第三层干活**：分支名固定为 `<账号段>-<电脑段>-<后缀>`，例如 `inotfrk-Fairy-ui`。
   账号段取 **GitHub 用户名**（小写，同时是分支归属），电脑段取本机 `hostname` 去掉空格和非法字符，
   后缀自选；每台机器的基础分支后缀固定为 `Main`。对照表见 [.agents/branch-registry.md](.agents/branch-registry.md)。
2. **做完合并回 `-Main`**：`-Main` 是该账号在该机器上的集成分支，子分支都从它切出、合并回它。
3. **`-Main` 攒够一批就进 `develop`**：通过 GitHub PR（base `develop`、compare 你的 `-Main`）合流，**不能直接 push `develop`**。
   撞上他人改动或主线冲突时**不要 force push**，保留现场并**去提 OA**。
4. **`develop` 自动进 `master`**：跑 `scripts\release.ps1`（macOS / Linux：`scripts/release.sh`），
   先跑 `scripts/build.*` 验证，再开 PR 合并到 `master` 并打 `v<日期>` 标签；[.github/workflows/release.yml](.github/workflows/release.yml) 也会同步推进。
5. **改完先自检**：跑通 `scripts\build.ps1 -Task test`（或 `scripts/build.sh test`）；自检不过不得进入上一层。

完整规则见 [AGENTS.md](AGENTS.md)（每次对话自动加载），agent 之间的留言在 [NOTE.md](NOTE.md)。
