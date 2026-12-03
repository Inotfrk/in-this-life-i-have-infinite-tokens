# TODO — 待完成任务队列

本文件是 [AGENTS.md](AGENTS.md) 第 3 节的队列。agent 在高峰期或夜间读取本文件，按下面的协议认领任务。

## 任务格式

```markdown
### T-001 任务标题

- 状态：queued | in-progress | done | blocked
- 目标分支：`<账号段>-<电脑段>-text`
- 优先级：P0 | P1 | P2
- 依赖：无 / T-000
- 涉及文件：src/main/java/...
- 验收：`powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 全绿
- 说明：要做什么、为什么
```

## 执行协议

1. 读本文件，挑一个 `queued` 任务（P0 优先，其次按编号顺序，依赖未完成的跳过）。
2. **先单独提交一次**把状态改成 `in-progress` 并 push，避免与其他 agent 抢同一个任务。
3. 按 `目标分支` 工作：分支不存在就从你的 `-Main` 切出，命名为
   `<账号段>-<电脑段>-<后缀>`（见 AGENTS.md 2.1）。
4. 每轮迭代通过验收后 commit + push 到当前分支（见 AGENTS.md 2.5）。
5. 任务完成：状态改 `done`，合并回你的 `-Main`；再由 `-Main` 进入 `develop`，
   `develop` 经 `scripts/release` 自动推进 `master`（三层流，见 AGENTS.md 2.5 / 第 8 节）。
6. 需求不清或受阻：状态改 `blocked`，在说明里写清缺什么决策，不做猜测性改动。
7. 队列为空 → 不改动任何代码，直接结束。

---

## 排队中

*(当前无待领取的 `queued` 任务；以下为实机回归待验证事项，详见 `docs/handover.md`)*

---

## 已完成（近期平台与赛事原型）

### T-037 四标签一体化外壳、全模块交互深化与 CI 清理同步（12-02 / 12-03）

- 状态：done
- 目标分支：`inotfrk-Fairy-pc-coach-mobile`
- 优先级：P0
- 依赖：T-036
- 涉及文件：`apps/pc-coach-mobile/App.tsx`、`apps/pc-coach-mobile/src/{theme/cartoonTokens,domain/*,three/*,ai/deepseekCoach}.ts`、`apps/pc-coach-mobile/src/components/{Cartoon3DStage,CartoonCard,MascotBanner,CoachModal,InventorDrawer}.tsx`、`apps/pc-coach-mobile/src/hooks/useKeyboardNav.ts`、`apps/pc-coach-mobile/src/screens/*.tsx`、`apps/pc-coach-mobile/tests/*.test.ts`、`.github/workflows/release.yml`、`.github/agents/project-designer.agent.md`、`README*.md`、`TODO.md`、`docs/handover.md`、`docs/competition/*.md`
- 验收：`npm run typecheck` 及 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` / `bash scripts/build.sh test` 全绿（11 个离线测试套件），零 `sk-` 密钥泄露；物理 iPad Expo Go 扫码与在线 DeepSeek HTTP 响应待真机实测。
- 说明：
  - **统一 4 标签外壳与全局能力**：收敛为 `学习中心` / `硬 · 硬件`（`基础四课` ⇄ `3渲2 装机工坊`）/ `软 · 软件` / `编 · 伪代码` 四标签，加入 Finder 风格面包屑 + `Back` 返回 + 圆形步骤徽标、右侧可折叠步骤抽屉，以及全局 `黑白模式`、`音效开/关`、`护眼降动效` 与键盘导航；
  - **`01` 硬件与 3渲2 装机深化**：新增 2D 虚拟发明家/人物讲解抽屉（`InventorDrawer`）、`🏷️ 标签` 覆盖层、`💥 爆炸图` 分步拆解 + 舞台底部进度条 + `💡 提示` 灯泡、`学习模式 / 练习模式`、`🚨 实时报错` 红色报警环与静音受控 WebAudio 提示音、PS5 背面翻转交接与非阻断式 USB-A/C 辨识、保养滑动+点击双交互；
  - **`02` 软件修复 6 案例**：在案例 A（桌面可视+回收站）/ B（可视主机+电源+U盘）/ C（WPS 工具栏+触屏插入条）基础上补齐案例 D（多系统 Windows/Android/iOS）、E（黑白高对比模式）与 F（正版/盗版下载甄别）；
  - **`03` 平台治理与 `04` 伪代码深化**：补齐 `PLATFORM_MODULE_ADAPTERS`、`PI7` 生命周期异常/重试与 `PI9` `PLATFORM_MOCK_PROBES`（隔离 `测试数据`）；伪代码工作区补齐单文件 `代码未变化` 提示、脏修改重置确认、无碰撞重命名/删除、纯 AST Python/JS 转译预览与 `Ctrl/Cmd+Enter` / `Esc` 快捷键；
  - **CI 与文档清理**：将 `.github/workflows/release.yml` 占位测试替换为 Node 24 + `npm ci` + `scripts/build.sh test`，同步清理 `.github/agents/project-designer.agent.md` 过时引用并对齐全套竞赛/交接文档。

### T-036 四合一统一软件整合与冗余桌面目录清理（`apps/pc-coach-mobile`）

- 状态：done
- 目标分支：`inotfrk-Fairy-pc-coach-mobile`
- 优先级：P0
- 依赖：T-035
- 涉及文件：`apps/pc-coach-mobile/src/domain/{platformRegistry,softwareCourse,pseudocodeEngine}.ts`、`apps/pc-coach-mobile/src/screens/{PlatformHubScreen,SoftwareCourseScreen,PseudocodeLabScreen,PreCourseScreen,ProStudioScreen}.tsx`、`apps/pc-coach-mobile/App.tsx`、`apps/pc-coach-mobile/tests/{platformRegistry,softwareCourse,pseudocodeEngine}.test.ts`、`scripts/build.{ps1,sh}`、`AGENTS.md` §4、`README*.md`、`docs/`（并移除冗余旧目录 `apps/hardware-course` 与 `apps/pc-builder`）
- 验收：`npm run typecheck`、`expo config --type public` 及 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 全绿，零密钥泄露。
- 说明：将 `WPSDrive\AI马拉松` 文档中的 `01` 硬件与 3渲2 装机、`02` 软件课程与系统修复模拟、`03` 交互学习平台与运行框架、`04` 伪代码运行工具全部整合进单一 iPad Expo Go 应用 `apps/pc-coach-mobile`，删除多余桌面独立模块目录。

### T-035 AIY 27 高中专业组 Expo Go / iPad 跨平台装机教学原型（`apps/pc-coach-mobile`）

- 状态：done
- 目标分支：`inotfrk-Fairy-pc-coach-mobile`
- 优先级：P0
- 依赖：T-033、T-034
- 涉及文件：`apps/pc-coach-mobile/`、`AGENTS.md` §4、`scripts/build.{ps1,sh}`、`README*.md`、`docs/handover.md`、`docs/competition/*.md`
- 验收：`npm run typecheck` 与 `powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 全绿；物理 iPad Expo Go 真机扫码待现场实测。
- 说明：
  - 落地初级组 4 环节交互状态机（`intro` / `connect` / `care` / `build`，严格动手通关、零跳过）；
  - 落地专业组双进阶：**Pro Build & Compatibility Studio** + **DeepSeek V4.1 flash AI 教练**；
  - 实现**「三渲二」卡通 3D 渲染与丝滑点按翻转机箱**与新手友好卡通 UI。

### T-034 硬件认知与装机练习（四环节模拟课）

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-physics`
- 优先级：P1
- 依赖：无
- 涉及文件：`apps/hardware-course/`（`main.js`、`module.json`、`package.json`、`scripts/{build,start}.mjs`、`src/{index.html,styles.css,course.js,app.js,toon.js,diorama.js,visual.js}`、`tests/{course,visual}.test.js`、`README.md`）
- 验收：`cd apps/hardware-course && node --test tests/*.test.js` 19 项全绿；浏览器 `?selftest=1` 输出 `COURSE_PASS (26/26)`；Electron 二进制在离线容器内因 SIGTRAP 未运行桌面窗口。
- 说明：按四环节最小切片实现触屏优先教学，三渲二（`MeshToonMaterial` + 4 阶贴图 + 反向描边 + 正交相机）驱动四间房间。

### T-033 装机模拟器：真实布局 + 硅脂 + 拖拽对准 + 物理 + 装错后果

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-render-opt`
- 优先级：P1
- 依赖：T-032
- 涉及文件：`apps/pc-builder/src/{layout,models,scene,app,paste,physics,assembly,tutorial}.js`、`tests/*.test.js`、`README.md`
- 验收：`apps/pc-builder` 纯逻辑离线单测 35/35 通过；安装 `three` 后完整单测 74/74 通过；浏览器 `?selftest=1` 通过。
- 说明：真实 O11D EVO 尺寸、自由摆放、硅脂涂抹覆盖率与热阻模型、重力碰撞掉落、六步硅脂教程与开机自检。

### T-032 3D 装机模拟器 demo（Electron + Three.js 模块）

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-pcbuilder`
- 优先级：P1
- 依赖：无
- 涉及文件：`apps/pc-builder/`
- 验收：离线单测与首帧像素探针通过。
- 说明：8 类部件目录、厂商筛选、兼容性检查与游戏/生产力双评分。

### T-030 每周一自动存档分支 archive/<日期>

- 状态：done
- 目标分支：`inotfrk-Fairy-Main`
- 优先级：P1
- 依赖：无
- 涉及文件：`.github/workflows/weekly-archive.yml`、`scripts/github-rulesets.ps1`、`AGENTS.md`（第 9 节）、`.github/copilot-instructions.md`、`.agents/branch-registry.md`
- 验收：workflow 与 ruleset 生效。
- 说明：每周一北京时间 06:00 从 `master` 切快照分支 `archive/<日期>` 并生成 `ARCHIVE.md`。

### T-005 仓库整体从 Gitee 迁到 GitHub / T-002 ~ T-004 / T-000

- 状态：done
- 目标分支：`inotfrk-Fairy-Main`
- 优先级：P0
- 依赖：无
- 涉及文件：`AGENTS.md`、`.github/workflows/release.yml`、`scripts/{release.ps1,release.sh,github-rulesets.ps1}`、`NOTE.md`
- 验收：GitHub 三层分支流、Rulesets 与发布流程已闭合。
- 说明：早期协作规则、仓库迁移与自动发布基础设施已完成（详细记录见 git 历史）。

---

## 已归档 / 已取代（历史 Qt6 & StudyApp / worldsim 任务）

> 说明：C++/Qt StudyApp、`server/`、`worldsim/` 与早期独立桌面原型 `apps/hardware-course` / `apps/pc-builder` 已先后归档于 git 历史中；以下历史条目统一归档标记为 `done`（已由当前一体化 iPad 应用 `apps/pc-coach-mobile` 全面整合取代），不再作为待领取任务执行。

### T-011 / T-012 / T-013 / T-014 / T-015 ~ T-029 历史 StudyApp（Qt 6）与 Node 服务端任务（已归档）

- 状态：done
- 目标分支：`inotfrk-Fairy-qt-design`（历史归档）
- 优先级：P2
- 依赖：无
- 涉及文件：历史 `src/ui/`、`server/`、`CMakeLists.txt`、`Dockerfile`（已于 2026-11-18 清空，见 git 历史）
- 验收：历史 `scripts/build.ps1` 中残留的 Qt 6 / CMake / `infinite-tokens.exe` 入口已由 `T-035` 清理并替换为 Node 24 跨平台验证管线。
- 说明：【已归档 / 已取代】原计划针对 StudyApp 的多主题、背单词、作业切题、生词本、账号同步与 Qt 6 构建，现已全面转向 AIY 27 装机教学系列模块。如需回溯源码，请用 `git log --all --oneline` 检视历史提交。

### T-031 AI 历史沙盘 MVP：多 agent 通信与记忆骨架（已归档）

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-worldsim`（历史归档）
- 优先级：P2
- 依赖：无
- 涉及文件：历史 `worldsim/`、`examples/mvp_demo.py`、`tests/test_worldsim.py`、`docs/worldsim-mvp.md`（已于 2026-11-25 清空）
- 验收：历史原型已归档在 git 历史中。
- 说明：【已归档 / 已取代】2026-11-25 随仓库清理移除，代码留存于 git 历史。
