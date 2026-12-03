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

### T-035 AIY 27 高中专业组 Expo Go / iPad 跨平台装机教学原型（`apps/pc-coach-mobile`）

- 状态：done
- 目标分支：`<账号段>-<电脑段>-pc-coach-mobile`
- 优先级：P0
- 依赖：T-033、T-034
- 涉及文件：`apps/pc-coach-mobile/`（`App.tsx`、`app.json`、`package.json`、`tsconfig.json`、`babel.config.js`、`.env.example`、`src/domain/{courseMachine,catalog,proStudio}.ts`、`src/three/{caseFlip,toonSceneHtml}.ts`、`src/ai/deepseekCoach.ts`、`src/theme/cartoonTokens.ts`、`src/components/{CartoonCard,MascotBanner,Cartoon3DStage,CoachModal}.tsx`、`src/screens/{PreCourseScreen,ProStudioScreen}.tsx`、`tests/*.test.ts`）、`.gitignore`、`AGENTS.md` §4、`scripts/build.{ps1,sh}`、`README*.md`、`docs/handover.md`、`docs/competition/*.md`
- 验收：`powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test` 全绿（Node 24 原生 TS 剥离运行 `apps/pc-coach-mobile/tests/*.test.ts` + `apps/hardware-course` 19 项 + `apps/pc-builder` 35 项纯逻辑单测 + 全仓 `sk-` 密钥卫生扫描）；iPad Expo Go 真机预览待用户联网执行 `npm install && npm run typecheck && npx expo start` 复验。
- 说明：
  - 完整继承 `apps/hardware-course` 的初级组 4 环节交互状态机（`intro` / `connect` / `care` / `build`，严格动手通关、零跳过）；
  - 落地专业组双进阶：**Pro Build & Compatibility Studio**（`ATX` / `mATX` / `ITX` 多机箱尺寸档案、允许故意选错以揭示不兼容报错、硅脂涂抹与冷却器/电源朝向热力学模型、FPS/瓶颈遥测、带机箱背面真实接线的 POST 开机自检沙盘）+ **DeepSeek V4.1 flash AI 教练**（缓存、每分钟/会话配额限制与确定性离线兜底）；
  - 实现**「三渲二」卡通 3D 渲染与丝滑点按翻转机箱**：`MeshToonMaterial` + 4 阶 `NearestFilter` 梯度贴图 + `BackSide` 墨线描边 + 正交 2D 视角，并内置即时首帧 Canvas2D 3D 投影与 `react-native-svg` 矢量兜底，点击机箱或 HUD 按钮即可平滑绕 Y 轴翻转 `0 ↔ π`，直观操作背面主板 I/O、独显接口、电源 AC 插座、电源总开关 `I/O` 与开机跳线；
  - 新手友好卡通 UI（暖纸 `#FAF5E8` + `#2A2721` 墨线 + 硬阴影 + 吉祥物「小机灵」+ 图标文字双通道 + ≥44pt 触控热区 + iPad 横竖屏与安全区适配）。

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

> 说明：C++/Qt StudyApp、`server/` 与 `worldsim/` 原型已于 2026-11-18 与 2026-11-25 清空并保留在 git 历史中；以下历史条目统一归档标记为 `done`（已由当前硬件教学模块 `apps/hardware-course` / `apps/pc-builder` / `apps/pc-coach-mobile` 取代），不再作为待领取任务执行。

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
