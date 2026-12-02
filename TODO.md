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

## 排队中

### T-004 分支归属规则落地为账号隔离（Gitee 保护分支）

- 状态：done
- 目标分支：`<账号段>-<电脑段>-rules`
- 优先级：P0
- 依赖：T-002
- 涉及文件：`AGENTS.md`、`.github/copilot-instructions.md`、`.agents/branch-registry.md`、
  `README.md`、`README.en.md`、`NOTE.md`
- 验收：`scripts\build.ps1 -Task test` 全绿；推送他人账号前缀的分支会被 Gitee 拒绝
  （`Auth error: No permission to push this protected branch`）
- 说明：账号段改为「Gitee 登录名」，每个账号只能提交 / 推送 `<登录名>-*`；电脑段只区分钟同一账号
  的不同机器；跨账号或主线冲突一律提示用户提 OA。Gitee 侧为每个成员建了 `<登录名>-*` 保护分支规则，
  并开启「只能推送自己的提交」推送规则；已实测用某个账号推别人前缀的分支会被 pre-receive hook 拒绝。

### T-011 学习助手主页面——骨架界面

- 状态：done
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P0
- 依赖：T-010
- 涉及文件：`CMakeLists.txt`、`src/ui/main.cpp`、`src/ui/theme.h/.cpp`、
  `src/ui/qml/Main.qml`、`src/ui/qml/RailButton.qml`、`src/ui/qml/HeaderButton.qml`、
  `src/ui/qml/SubjectRow.qml`、`src/ui/qml/GlyphIcon.qml`
- 验收：`scripts\build.ps1 -Task test` 通过；三套主题（dark / light / star）都能 offscreen 出图
- 说明：纯界面骨架，不接任何功能。已落地 `docs/design-study-app-ui.md`（已清空） 的
  **结构化界面结论**：左侧图标栏、卡片头部（☰ + 右端「＋ / AI / 用户」组，C1–C3）、
  学科侧栏、右侧留空主内容区、侧栏底部预留区。

### T-014 主题系统（多主题 + 明暗双模式 + 可扩展接口）

- 状态：done
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P0
- 依赖：T-011
- 涉及文件：`src/ui/theme.h`、`src/ui/theme.cpp`、`src/ui/main.cpp`、`src/ui/qml/*.qml`
- 验收：`--theme dark|light|star` 三套都能渲染；QML 只读 `Theme.palette.*`，不含任何颜色字面量
- 说明：对应文档 4.6 与第 8 节 S1/S2（C4–C6）。配色集中在 `theme.cpp` 的 `kThemes` 表，
  **新增主题只加一份 `Palette`，不改界面结构代码**。当前内置三套：`dark`、`light`、`star`（星空）。
  切换方式（跟随系统 / 手动）尚未决定，见文档 7.2 第 8 条。

### T-015 主题切换 UI 与设置页面

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P1
- 依赖：T-014
- 涉及文件：新增设置页（路径待定）、`src/ui/main.cpp`（记忆选择）
- 验收：能在界面里切换三套主题并持久化
- 说明：主题数据层已可用，但**设置页面尚不存在**，且切换方式未定
  （文档 7.2 第 8 条：自动跟随系统 / 手动 / 两者都支持）。
  阻塞原因：需要先定切换方式与设置页的入口位置（文档 7.2 第 5 条），否则会返工。

## 记录待做（需要接功能，本阶段只登记不实现）

> 以下条目**只把设计意图落到待办**，本阶段一律不实现。它们的详细背景见
> `docs/design-study-app-ui.md`（已清空） 第 4.4.1–4.4.3、7.1、7.2 与第 8 节。

### T-016 学科专属功能模块（按学科渲染不同内容）

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P2
- 依赖：T-011
- 涉及文件：`src/ui/qml/Main.qml`（主内容区）
- 验收：选中不同学科时主内容区渲染不同模块；无专属功能的学科显示资料视图
- 说明：对应 C8 / C9。**阻塞**：学科专属功能是内置写死还是每学科可配置未定（7.2 第 12 条），
  资料区与专属功能是否共存也未定（第 13 条）。

### T-017 背单词模块（学习 + 复习，5 个记忆点）

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P2
- 依赖：T-016
- 涉及文件：新增背单词页面与数据层
- 验收：可实现「每词 5 个记忆点、点对 5 次算过」的学习与复习流程
- 说明：对应 C10–C13 与文档 4.4.1。记忆逻辑参考有道背单词（艾宾浩斯 + 莱特纳五盒）。
  **阻塞**：答错时记忆点怎么走未定（7.2 第 15 条）、每次考什么未定（第 16 条）、
  是否按时间间隔排程未定（第 17 条）、满级后是否回访未定（第 18 条）。

### T-018 作业提交与切题（题号提问的前提）

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P2
- 依赖：T-016
- 涉及文件：新增作业页面、切题与 OCR/解析管线
- 验收：能把一次作业切成题目列表并逐条编号，支持「第 7 题不会」这类指代
- 说明：对应 C14、C15、C18 与文档 4.4.2。这是「报题号」和「点词收生词」的**共同前置**。
  **阻塞**：作业提交形式未定（7.2 第 19 条）、切题识别不准时怎么办未定（第 20 条）。

### T-019 学习会话（开始 / 结束 + 全程不跳出）

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P2
- 依赖：T-018
- 涉及文件：新增会话状态与计时
- 验收：能开始 / 结束一次学习会话，会话内所有交互不跳转到外部 AI
- 说明：对应 C16、C17。**阻塞**：会话是纯计时还是锁定作业清单未定（7.2 第 21 条）、
  收尾环节（订正 / 错题 / 明日计划）是否属于流程未定（第 22 条）。

### T-020 生词收集与单词本联动

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P2
- 依赖：T-017、T-018
- 涉及文件：新增单词本数据层、题目文本的点选交互
- 验收：点题目里的词 → AI 判是否学科专业词 → 入库 → 作业结束后可被背单词模块取到
- 说明：对应 C19、C20 与文档 4.4.3。单词本是**全局收集箱**，词源有两处（自建词表 + 点选的生词）。
  **阻塞**：用户能否否决 AI 的判断未定（7.2 第 23 条）、生词归属当前学科还是全局未定（第 24 条）、
  结束后自动进背诵还是仅提示未定（第 25 条）。

### T-021 AI 对话与指令执行协议

- 状态：done
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P0
- 依赖：T-025
- 涉及文件：`src/ui/ai_client.h/.cpp`、`src/ui/control_command.h/.cpp`、
  `src/ui/qml/ChatPanel.qml`、`src/ui/qml/Main.qml`、`docs/design-ai-protocol.md`
- 验收：本地假服务器下发 `ui.set_subject` / `ui.set_theme`，客户端真的切换学科与主题
- 说明：对应 C24。**架构按作者要求定为「全部请求经我们的服务器」**：
  客户端不直连任何厂商、不存厂商 Key；服务器回复 `{reply, commands}`，
  客户端只执行**白名单**里的指令。已用假服务器端到端验证通过（见 docs 截图）。
  服务器本身尚未实现。

### T-029 AI 服务端实现

- 状态：queued
- 目标分支：<待定，可能独立仓库>
- 优先级：P1
- 依赖：T-021
- 涉及文件：新增服务端（语言与部署方式待定）
- 验收：客户端配置该地址后能正常对话并返回合法指令
- 说明：协议已在 `docs/design-ai-protocol.md`（已清空） 定义完毕，
  客户端侧已按协议实现并验证。服务端职责：接收 `{message, context}` →
  调用所选厂商 → 把模型输出规整成 `{reply, commands}`。
  **待定**：认证方式、限额与计费、是否中转用户自备 Key（协议文档第 6 节）。

### T-025 AI 服务商注册表与图标

- 状态：done
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P1
- 依赖：T-011
- 涉及文件：`src/ui/ai_provider.h/.cpp`、`src/ui/qml/AiGlyph.qml`、
  `src/ui/qml/AiButton.qml`、`src/ui/qml/AiProviderMenu.qml`、`src/ui/main.cpp`
- 验收：`--ai deepseek|claude|gpt|gemini|qwen|custom` 都能正确渲染对应标识；
  点头部 AI 按钮可切换服务商并立即生效
- 说明：对应 C23 / S3。作者要求 AI 图标**跟着用户所用的服务商变**，当前默认 **DeepSeek**。
  注册表内置六项，每项带展示名、缩写、品牌色；新增服务商只需在注册表与 `AiGlyph.qml`
  各加一处，界面代码不动。图标用形状与配色表达，不内嵌商标文件。

### T-026 AI 服务商设置页与凭据持久化

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P1
- 依赖：T-025
- 涉及文件：`src/ui/qml/SettingsPanel.qml`、`src/ui/ai_provider.cpp`（读写配置）
- 验收：在设置里选服务商并填 API Key，重启后仍然保持
- 说明：设置页界面已完成（AI 服务商单选 + API 凭据说明区），但**不持久化**，
  且**还没有 API Key 输入框**。
  **阻塞**：API Key 存哪、要不要加密、是否跟随账号同步（T-024）；
  「使用我们提供的服务端」这条路怎么走（C25）也还没有方案。

### T-022 新增学科入口与学科数据模型

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P2
- 依赖：T-011
- 涉及文件：`src/ui/qml/SubjectRow.qml`、`src/ui/qml/Main.qml`、新增学科数据层
- 验收：能新增学科并在侧栏出现；学科可持久化
- 说明：原以为是卡片头部的 ＋ 按钮，**2026-11-01 作者已否定**，入口位置需重新确定（7.2 第 31 条）。
  当前 ＋ 已从头部移除，学科列表仍写死 math / phy / che。
  **阻塞**：入口位置未定（31）、学科能否嵌套未定（7.2 第 3 条）。

### T-024 账号登录与资料同步

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P1
- 依赖：T-011
- 涉及文件：`src/ui/qml/GlyphIcon.qml`（user 图标）、`src/ui/qml/Main.qml`（头部右端）、
  新增账号与会话层、新增同步层
- 验收：不同账号登录后能看到各自的资料；退出后可切换账号
- 说明：对应 C21 / C22。目前**只有用户图标外观**（单人剪影，位于 AI 右侧），点击无行为。
  作者意图：多个用户各登各的账号，**数据跟着账号走而不是跟机器走**。
  **阻塞**：点击后的形态（26）、登录后图标是否变头像（27）。同步通道（28）、
  同步范围（29）、未登录能否使用（30）三项已由 T-027 出方案（`docs/server-plan.md`（已清空）），
  但**服务端本身尚未实现**，所以仍按 blocked 处理，可先做本地多用户 profile 作为过渡。

### T-027 服务端方案：账号 · 同步 · 配置下发

- 状态：done
- 目标分支：`inotfrk-Fairy-server`
- 优先级：P1
- 依赖：T-011
- 涉及文件：`docs/server-plan.md`（新增）、`docs/design-study-app-ui.md`（7.2 第 28~30 条）、`TODO.md`
- 验收：方案文档落地，7.2 第 28~30 条标注为已出方案并指向该文档
- 说明：首期平台定为 Cloudflare Workers + D1（免实名免卡），契约与平台无关，将来可整体迁到
  阿里云函数计算 / 腾讯云云函数。内容覆盖匿名设备账号、`/v1/doc/{key}` 乐观锁同步（`baseRev` 冲突返回 409）、
  远程配置下发、以及「资料文件本体首期不同步」的理由。**AI Key 走自填还是官方代转仍需作者拍板**（见文档第 7 节）。
  服务端实现另开任务，本文只定契约。

### T-028 用户中心后端代码与本地验证

- 状态：done
- 目标分支：`inotfrk-Fairy-server`
- 优先级：P0
- 依赖：T-027
- 涉及文件：`server/`（新增：`src/`、`test/`、`Dockerfile`、`docker-compose.yml`、`README.md`）、
  `docs/server-plan.md`
- 验收：`docker compose run --rm tester` 全绿
- 说明：为了让扣子少烧积分，把后端代码改在本地写、本地 Docker 验证，再交给扣子部署。
  6 个接口（health / register / login / verify / profile GET / profile PUT）+ bcrypt 密码哈希 +
  JWT 7 天 + 三类限流（用户名 5 次/15 分、IP 20 次/15 分、注册 IP 10 次/小时），
  计数持久化到 `rate_limits` 表。容器内 **63 项测试全绿**，另用 curl 从宿主机验证过真实 HTTP 与 UTF-8。
  **服务端尚未部署到生产。**

### T-023 侧栏底部预留区的内容

- 状态：blocked
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P3
- 依赖：无
- 涉及文件：`src/ui/qml/Main.qml`（reservedArea）
- 验收：预留区放实际内容并去掉「待定」占位
- 说明：对应文档 4.5。当前只画了分隔线与「预留区（待定）」文字。
  **阻塞**：放什么未定（7.2 第 2 条：资料树 / 标签 / 说明）。

### T-012 Qt 6 构建与沙箱基础设施

- 状态：in-progress
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P0
- 依赖：T-011
- 涉及文件：`Dockerfile`、`.devcontainer/devcontainer.json`、`scripts/build.ps1`、
  `scripts/build.sh`、`scripts/sandbox.ps1`、`scripts/sandbox.sh`、`scripts/desktop.sh`、
  `docs/docker-sandbox.md`、`README.md`、`README.en.md`
- 验收：沙箱镜像构建通过；容器内 `bash scripts/build.sh test` 出图；
  旧的 JDK / Xvfb / VisualDrive 相关脚本与文档引用全部清除
- 说明：整体从「JDK 21 + Swing」换成「Qt 6 + CMake + Ninja」。界面检查改为
  `--screenshot` + `QT_QPA_PLATFORM=offscreen`，不再依赖 `xvfb-run`。

## 已完成

### T-030 每周一自动存档分支 archive/<日期>

- 状态：done
- 目标分支：`inotfrk-Fairy-Main`
- 优先级：P1
- 依赖：无
- 涉及文件：新增 `.github/workflows/weekly-archive.yml`；修改 `scripts/github-rulesets.ps1`、
  `AGENTS.md`（新增第 9 节）、`.github/copilot-instructions.md`、`.agents/branch-registry.md`
- 验收：workflow YAML 可被 `yaml.safe_load` 解析；步骤脚本在本地裸仓库上跑通，
  生成 `archive/2026-11-03` + `ARCHIVE.md`（按作者分组、过滤机器人 / `release:` / 合并提交），
  重复运行输出「已存在，本次跳过」；`github-rulesets.ps1 -DryRun` 输出 `archive-owner-only`
  规则且 `bypass_actors` 含拥有者与 `Integration` 15368
- 说明：每周一北京时间 06:00（UTC cron `0 22 * * 0`）从 `master` 切快照分支
  `archive/<北京时间日期>`，附 `ARCHIVE.md` 汇总本周各成员在 `develop` 上的改动简介。
  所有人可读，只有拥有者与 GitHub Actions 能建 / 推 / 删（规则 `archive-owner-only`）。

## 已完成

### T-028 账号菜单与全页设置（仿 GitHub 操作逻辑）

- 状态：done
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P0
- 依赖：T-025
- 涉及文件：`src/ui/qml/AccountMenu.qml`、`src/ui/qml/SettingsPage.qml`、
  `src/ui/qml/Main.qml`、`src/ui/theme.h/.cpp`、`src/ui/qml/GlyphIcon.qml`
- 验收：点头像弹分组菜单 → 点「设置…」进入全页设置 → 左侧导航可切换四个分区
- 说明：按作者要求**照 GitHub 的操作逻辑**做，去掉通讯/社交类项目。
  菜单分三组（账号信息 / 更换头像·设置·切换账号 / 退出登录危险色），
  设置页是**整页覆盖 + 左侧导航 + 右侧内容**，与 GitHub `/settings` 同构。
  新增 Theme.preview() / displayName() 供设置页画主题缩略图。
  已用 xdotool 实际点击验证整条链路。

### T-013 废弃计算器实现与设计

- 状态：done
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P0
- 依赖：无
- 涉及文件：删除 `docs/design-cpp-qt.md`、`scripts/drive.sh`；改写 `README.md`、`README.en.md`、
  `TODO.md`、`docs/docker-sandbox.md`
- 验收：仓库内不再有 Java / Swing / 计算器求值器的构建入口与文档指引
- 说明：产品方向从「计算器」改为「学习助手」，Java 计算器连同其 C++/Qt 移植设计一并淘汰。

### T-002 上传流改为三层（master ← develop ← 个人分支）

- 状态：done
- 目标分支：`<账号段>-<电脑段>-flow`
- 优先级：P0
- 依赖：无
- 涉及文件：`AGENTS.md`、`README.md`、`README.en.md`、`.github/copilot-instructions.md`、
  `TODO.md`、`.agents/branch-registry.md`、`scripts/release.ps1`、`scripts/release.sh`、
  `.workflow/release.yml`
- 验收：`scripts\build.ps1 -Task test` 全绿；`scripts\release.ps1 -DryRun` 能正确列出待发布提交
- 说明：第一层 `master`（线上发布）← 第二层 `develop`（开发主线）← 第三层各机分支。
  文档、规则、发布脚本一次性对齐。

### T-003 同步远端 develop 与 master

- 状态：done
- 目标分支：`<账号段>-<电脑段>-Main`
- 优先级：P0
- 依赖：T-002
- 涉及文件：无代码改动（纯 git 操作）
- 验收：`scripts\release.ps1 -DryRun` 输出「develop 与 master 已一致，无需发布」
- 说明：`develop` 原来停在 `ca62600` Initial commit、落后 `master` 15 个提交。已把 `gitee/master`
  快进合入本地 `develop`，接收本地改动后推送，再用 `scripts/release.ps1` 完成首次
  `develop -> master` 自动发布（标签 `v2026.10.25-1731`）。三层流现已闭合。

## 已完成

### T-010 学习助手主页面设计文档

- 状态：done
- 目标分支：`inotfrk-Fairy-qt-design`
- 优先级：P1
- 依赖：无
- 涉及文件：新增 `docs/design-study-app-ui.md`、`TODO.md`
- 验收：文档 Markdown 链接有效；明确写出「仅设计、不实现功能」与「GitHub 风格非仓库共识」
- 说明：按用户口述 + 手绘草图整理主页面分区（全局图标栏、卡片头部 ☰ 与 AI 入口、学科可滚动侧栏、
  右侧空白主内容区、侧栏底部预留区），并留下 5 个待确认问题供产品决策。

### T-005 仓库整体从 Gitee 迁到 GitHub

- 状态：done
- 目标分支：`inotfrk-Fairy-Main`
- 优先级：P0
- 依赖：无
- 涉及文件：`AGENTS.md`、`.github/copilot-instructions.md`、`.github/workflows/release.yml`、
  `.github/ISSUE_TEMPLATE/bug_report.md`、`.github/pull_request_template.md`、`.agents/branch-registry.md`、
  `README.md`、`README.en.md`、`TODO.md`、`NOTE.md`、`scripts/release.ps1`、`scripts/release.sh`；
  删除 `.gitee/`、`.workflow/`
- 验收：`git ls-remote origin` 与本地 5 个分支 + 12 个标签逐一一致；`scripts\build.ps1 -Task test` 全绿
- 说明：GitHub 侧新建私有仓库 `Inotfrk/in-this-life-i-have-infinite-tokens`，完整推送全部提交历史
  （111 个提交、45 个合并提交）、5 条分支与 12 个标签，远端名统一为 `origin`。
  删除了用户此前用 GitHub Import 试导入的 `in-this-life-i-have-infinite-tokens.` 仓库（只有 1 个
  Initial commit，无独有内容）。CI 从 Gitee Go 换成 GitHub Actions：`.workflow/` 删除，
  新增 `.github/workflows/release.yml` 承担 develop → master 自动发布；`.gitee/` 模板迁到 `.github/`。
  Gitee 仓库保留只读归档，不再接收推送。

### T-000 README 主描述从 Java 改为 C++

- 状态：done
- 目标分支：`<账号段>-<电脑段>-docs-cpp`
- 优先级：P2
- 依赖：无
- 涉及文件：`README.md`、`README.en.md`、`.agents/branch-registry.md`
- 验收：Markdown 链接与命令示例正确，Java 构建与测试流程未被改动
- 说明：按用户要求把仓库说明的技术栈从 Java 改为 C++17 单文件计算器，补齐「仓库怎么用」的
  入门段落，并把 Java 实现标注为历史示例；源码、构建脚本与 CI 未改动。

### T-031 AI 历史沙盘 MVP：多 agent 通信与记忆骨架

- 状态：blocked
- 目标分支：`lihaoyuan114-FedoraChan-worldsim`
- 优先级：P0
- 依赖：无
- 涉及文件：`worldsim/`（message / memory / agent / manager / llm / social）、`examples/mvp_demo.py`、
  `tests/test_worldsim.py`、`docs/worldsim-mvp.md`
- 验收：`python3 -m unittest discover -s tests` 全绿（14 项，全离线）；`python3 -m examples.mvp_demo` 跑完三轮
- 说明：**2026-11-25 已随仓库清空作废**——`worldsim/`、`tests/`、`examples/` 与 `docs/worldsim-mvp.md`
  已删除，代码在 git 历史里（`git log --all --oneline` 找 SHA）。原实现参考 Ayaka V2.5 的
  `WorldEngine` / `AIThread`，验证「agent 实例化 + 互相通信 + 独立记忆 + 独立数值 + 每实例队列调度」。
  原说明保留如下：Manager 用名字做 key 管理实例，注册表加 `asyncio.Lock`，
  每个实例一条队列与专属 worker 保证不串线；趋势层用 DeGroot 占位，后续换理论模型。

### T-032 3D 装机模拟器 demo（Electron + Three.js 模块）

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-pcbuilder`
- 优先级：P1
- 依赖：无
- 涉及文件：`apps/pc-builder/`（`main.js`、`src/{index.html,styles.css,app.js,scene.js,models.js,catalog.js,compat.js,perf.js}`、`tests/`、`module.json`、`README.md`）
- 验收：`cd apps/pc-builder && npm test` 19 项全绿（离线）；`npm run build` 成功；浏览器实测首帧有内容（像素探针 9.9% 非背景像素）
- 说明：平台的一个模块，3D 机箱里拖拽装 8 个类别各一个部件，按厂商筛选，展示真实参数（CPU 频率、显存、SSD 读写等），
  做插槽 / 内存类型 / 显卡限长 / 散热限高 / 电源功率的兼容性检查，并给出游戏与生产力两套加权评分、帧数估算与瓶颈提示。

### T-033 装机模拟器：真实布局 + 硅脂 + 拖拽对准 + 物理 + 装错后果

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-render-opt`
- 优先级：P1
- 依赖：T-032
- 涉及文件：`apps/pc-builder/src/{layout,models,scene,app,paste,physics,assembly,tutorial}.js`、
  `src/{index.html,styles.css}`、`tests/{layout,assembly,paste,physics,tutorial}.test.js`、`main.js`、`README.md`
- 验收：`cd apps/pc-builder && npm test` 72 项全绿；`npm run build` 与 `npm run check:syntax` 成功；
  无头浏览器 `?selftest=1` 输出 `SELFTEST_PASS (18/18)` + `FREEPLACE_PASS (11/11)` + `TUTORIAL_PASS (9/9)`
- 说明：上一版的机箱布局是错的（主板贴在后板上、散热器竖着摆顶部、显卡悬空）。
  这次按官方规格与实机照片重做：O11D EVO 285×465×459 双仓、ATX 305×244 竖装、
  塔冷垂直于主板朝玻璃侧板伸出、显卡水平挂装风扇朝下、电源在副仓立放。
  新增：拖拽必须进容差且朝向正确才装得上（不再一键到位）、防呆装错直接塞不进、
  散热器/电源装错只影响温度、没对准松手会掉件（重力/反弹/摩擦）、
  以及装完 CPU 先抹硅脂（涂法 × 用量 → 覆盖率 → 热阻惩罚）、六步硅脂教程（高亮对应控件、
  按真实装配状态判定每步完成）与一键开机自检。交互后来改成自由摆放：装好的可以拿起来移动 /
  丢到桌面，缺前置条件只是标「未生效」，落地不再自动回正。
  部件库扩到多型号（5 CPU / 5 显卡 / 4 散热器 / 4 内存 / 3 主板 / 3 硬盘 / 3 电源），
  显卡长度与散热器高度直接改模型与碰撞盒，翻车组合（插槽 / 内存世代 / 电源功率 / 散热能力）
  都能真实报出来。


### T-034 硬件认知与装机练习（四环节模拟课）

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-physics`
- 优先级：P1
- 依赖：无
- 涉及文件：`apps/hardware-course/`（`main.js`、`module.json`、`package.json`、`scripts/{build,start}.mjs`、
  `src/{index.html,styles.css,course.js,app.js}`、`tests/course.test.js`、`README.md`）
- 验收：`cd apps/hardware-course && npm test` 14 项全绿；`npm run build`（esbuild 出 `dist/app.js`）与
  `npm run check:syntax` 成功；浏览器 `?selftest=1` 页面底部显示 `COURSE_PASS (26/26)`；
  Electron 壳（`main.js`）加载本地页面，`npm start` 起窗、`npm run start:smoke` 截图——
  **本仓库沙箱里 Electron 二进制 SIGTRAP 起不来，截图未验证**
- 说明：按《01｜硬件课程与装机模拟 Agent 项目文档》第 3 节最小切片实现四个环节
  （认识电脑 / 虚拟连线 / 保养判断 / 虚拟装机）。触屏优先：点一下拿起、点一下放下，
  没有任何一步必须拖拽；所有可操作对象都是 button（键盘 Tab + Enter 可用）；热区 ≥44px；
  状态只用图标 + 文字；通关判定只读模拟状态，答题 / 看说明 / 切环节都不产生完成标记，
  代码里没有「跳过」动作；离线、无请求、无本地存储、不保存进度。
  iPad 实机（A10 / I12 / I14 / I16）与真实键盘回归尚未执行，按文档标「未验证」。
  视觉按三渲二方向补了一版：卡通分段着色（MeshToonMaterial + 4 阶贴图）+ 反向外壳描边 +
  正交相机的 2D 视角小剧场，四个环节各一间房间，设备落位 / 线缆 / 屏幕分区 / 装机件全部由状态驱动；
  WebGL 不可用时退回纯 DOM，操作与通关判定不受影响。

### T-035 硬件课升级为完整 3D 三渲二（自定义 GLSL + 四间 3D 凹间 + 练习等级）

- 状态：done
- 目标分支：`lihaoyuan114-FedoraChan-hardwarecourse`
- 优先级：P1
- 依赖：T-034
- 涉及文件：`apps/hardware-course/`（新增 `src/{shaders,toon,props,world}.js`、`tests/shaders.test.js`、
  `scripts/link-deps.mjs`；改写 `src/{app,course,visual,index.html,styles.css}`、`tests/{course,visual}.test.js`、
  `src/toon.js`、`scripts/build.mjs`、`main.js`、`package.json`、`module.json`、`README.md`；删除 `src/diorama.js`）
- 验收：`cd apps/hardware-course && npm test` **32/32**；`npm run build` 与 `npm run check:syntax` 通过；
  浏览器 `?selftest=1` 输出 **COURSE_PASS (37/37)**（含 GLSL 编译、描边数、3D 射线命中、触控尺寸）；
  `?diag=1` 回读的帧里 `shaderErrors=0`、`outlines=422`；Electron 窗口仍未在本沙箱验证（SIGTRAP）
- 说明：把原来的 MeshToonMaterial + 正交小剧场升级成**完全自己写的 GLSL 管线**：半兰伯特 3 阶硬分段、
  屏幕空间排线、卡通高光/轮廓光、屏幕空间等宽反向外壳描边、渐变天空、格纹地面、UnrealBloom +
  暗角/纸纹后处理；四个环节各一间抬高的 3D 凹间（后墙 / 置物架 / 图纸 / 悬赏旗 / 讲台），
  切换环节时相机沿 easeInOutCubic 飞过去。交互仍保持「点一下拿起、点一下放下」、键盘等价、44px 热区、
  无跳过、离线与纯状态机；新增练习等级（四个环节各 +100 XP，只结算一次）与 3D 礼花/晋升提示。
  合并时保留 `hardware-course` 模块 id 与原有四个环节，没有另起新模块。

