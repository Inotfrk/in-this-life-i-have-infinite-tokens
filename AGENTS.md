# AGENTS.md — 本仓库的 Agent 规则

本文件每次对话都会自动加载。所有 agent（VS Code Copilot、命令行 agent、夜间批处理 agent）都必须遵守。

---

## 1. 权限边界

| 范围 | 是否先询问 | 说明 |
| --- | --- | --- |
| agent 所在平台的配置文件 | **否** | 例如 VS Code 的 `.vscode/`、Copilot 的 instruction / MCP / settings 文件、平台的配置目录，可直接读取与修改 |
| 本仓库内的所有文件 | **否** | 读取、搜索、构建、测试、新增、修改、删除、移动、改名都无需询问 |
| 仓库以外的文件 | **是** | 仓库外的任何文件，改动前必须先取得用户同意；只读查看也优先说明意图 |
| 不可逆 / 影响面大的操作 | **是** | `git push --force`、删除远端分支、改写提交历史、发布安装包、修改远端仓库设置 |
| 安装依赖、访问网络、对外发送代码 | **是** | 不得把仓库内容或凭据发送给任何第三方 |

一句话：**平台配置和本仓库内免询问；仓库外的改动、破坏性操作先问。**

---

## 2. 分支规则与上传时机

### 2.1 命名格式

```
<账号段>-<电脑段>-<后缀>
```

| 段 | 规则 |
| --- | --- |
| 账号段（第 1 段） | 固定取 **GitHub 用户名**（远端 URL 里出现的那个名字，不是显示名），一律小写。**这一段同时是分支的归属标记** |
| 电脑段（第 2 段） | 取本机 `hostname` 并规范化：去掉空格、`.`、`_` 等非字母数字字符，保留大小写，例如 `studio mac` → `studiomac` |
| 后缀（第 3 段） | **用户可以自定义**，只用字母、数字、连字符，例如 `Main`、`ui`、`test`、`docs` |

- 前两段必须严格遵守上面的规则，不得自己发明。
- 每台电脑的**基础分支**后缀固定为 `Main`：`<账号段>-<电脑段>-Main`。
- **账号段一律小写**：即使 GitHub 用户名为大写（如 `QWERTY6543210`），分支前缀也写成小写的
  `qwerty6543210-*`，全仓库只保留这一种写法。
- 同一台电脑上的其它分支都是基础分支的子分支：`<账号段>-<电脑段>-ui`、`<账号段>-<电脑段>-test`。
- **归属规则**：分支归它的账号段所有。每个账号**只能推送 `<自己的账号段>-*` 的分支**，
  不得推送、改写、删除别人的分支；需要动别人的分支时只能发起合并请求，由对方账号处理。

电脑段只用来区分「同一个人用的不同机器」，不参与权限判断；换机器就换一段，
不需要任何人登记或审批。

### 2.1.1 账号段取值

账号段取 **GitHub 用户名**（远端 URL 里出现的那个名字，一律小写），不是个人资料里的显示名。
当前成员与对应前缀的唯一清单在 [.agents/branch-registry.md](.agents/branch-registry.md) 的「账号表」。

新成员进来时按顺序做三件事：① 在 GitHub 仓库「Settings → Collaborators」邀请成员；
② 在「Settings → Rules → Rulesets」（或 Branches 保护规则）里补一条 `<用户名>-*` 规则；
③ 更新 [.agents/branch-registry.md](.agents/branch-registry.md) 的账号表。**没有对应保护规则的前缀不许新建分支。**

### 2.2 电脑段怎么取

1. 跑 `hostname`（或 `git config --get user.hostname`），拿到本机主机名。
2. 去掉空格与非法字符，保留大小写。
3. 直接拼进分支名，**不需要登记、不需要查表**；判断当前分支属不属于自己只看账号段。

### 2.2.1 远端名因机器而异（不要假设叫 `origin`）

团队里每台机器 clone 的习惯不同，**远端（remote）的名字不统一**：有人是 `origin`，
有人是 `github`、`gitee`、`upstream`，甚至同一台机器上挂着多个远端。文档与脚本里凡是
出现 `origin` 的地方，都要理解成「**指向本仓库的那个远端**」，而不是字面名字。

- **先看自己机器上叫什么**：`git remote -v`，选 push 地址指向
  `Inotfrk/in-this-life-i-have-infinite-tokens` 的那个名字。
- **不要因为远端名不同就去改仓库设置或改名**：名字是各机本地配置，不影响分支规则与归属。
- 下文命令为了可读性仍写 `<远端>`，请按 `git remote -v` 的结果替换；
  只有本机确实叫 `origin` 时才能照抄成 `origin`。
- `scripts/release.ps1` / `scripts/release.sh` 已改成**自动探测**：
  优先选 push URL 指向本仓库的远端，其次 `origin`，再其次唯一的远端；找不到就报错并提示。
  所以它们不再依赖本机把远端命名为 `origin`。
- 顺带说明：**端口之外的凭据也不统一**。有人用 GitHub 用户名 + PAT，有人用 Git Credential
  Manager；`git push` 被要求输入凭据属正常，不要写进文档或提交里。

### 2.3 第一次在某台电脑上工作

1. `git fetch <远端> && git switch -c <账号段>-<电脑段>-Main <远端>/develop`（从最新 `develop` 切出）。
2. `git push -u <远端> <账号段>-<电脑段>-Main`。
3. 之后按 2.4 切子分支。

### 2.4 父子关系与多分支

- 子分支**必须**从所属机器的 `-Main` 切出，命名仍用 `<账号段>-<电脑段>-<后缀>`。
- 子分支完成后合并回 `-Main`，再由 `-Main` 按 2.5 的流向进入 `develop`。
- 禁止跨账号、跨电脑共享分支名；不同人只通过第二层 `develop` 汇合，最终由 `develop` 进入 `master`。

### 2.5 三层上传流（这是硬性要求）

仓库只有三个层次。任何改动都按 **第三层 → 第二层 → 第一层** 向上流动，
禁止越层（第三层直接进 `master`）、禁止反向（主线倒推回个人分支）。

| 层次 | 分支 | 是什么 | 谁能写入 |
| --- | --- | --- | --- |
| 第一层 | `master` | **线上发布版本**，只能处于可发布状态 | 只接受来自 `develop` 的 **Pull Request** |
| 第二层 | `develop` | **开发主线**，所有开发者汇聚在这里 | 只接受来自第三层 `-Main` 的 **Pull Request** |
| 第三层 | `<账号段>-<电脑段>-<后缀>` | **账号自己的分支**，`-Main` 是该账号在该机器上的集成分支 | 只有该账号段的主人，且只能推自己账号段的分支 |

推进动作，一步都不能跳：

| # | 时机 | 动作 |
| --- | --- | --- |
| 1 | 每轮迭代（一次改动 / 一次答复）完成并通过验证 | commit 并 push 到**第三层当前分支**：`git push <远端> HEAD` |
| 2 | 一个子分支做完、测试全绿 | 合并回 `-Main` 并 push：`git switch <账号段>-<电脑段>-Main && git merge --no-ff <子分支> && git push <远端> HEAD` |
| 3 | `-Main` 攒够一批改动、测试全绿 | **开 PR** 合并进**第二层** `develop`（不能直推，见 2.5.2） |
| 4 | `develop` 收到新提交 | **自动**推进到**第一层** `master`：本地跑 `scripts/release`，或由 `.github/workflows/release.yml` 开 PR 合并（见第 8 节） |
| 5 | 推送冲突 / 被拒绝 | 先 `git fetch <远端>` 再看差异；**不许 force push**，冲突解决不了就保留现场并报告 |

> `<远端>` 按 `git remote -v` 填（见 2.2.1），本机叫 `origin` 就写 `origin`。

#### 冲突处理（硬性）

出现冲突时**不要自行强推，也不要反复重试**，按下面做：

1. `git status` / `git diff` 说明冲突文件与冲突双方。
2. 判断冲突来自「自己账号段的两个分支」→ 可以在本地正常解冲突后继续。
3. 判断冲突来自「别人的账号段」或「`develop` / `master` 已有他人提交」→ **停下来告诉用户去提 OA**，
   由人工决定谁先合并；agent 只保留现场，不做 `--force`、不 `reset --hard`、不强行改主线。

- 第三层分支**允许多个、允许随时 push**，它本来就是「账号自己那堆东西」，不进主线也不会影响别人。
- 每个账号**只能推送 `<自己的账号段>-*` 分支**；`develop` / `master` 只能通过 Pull Request 合并。
- 第二层与第一层不接受任何直接推送；`master` 更不接受第三层直接发起的 PR（必须先经 `develop`）。
- 以上 push 属于用户预先授权，不需要逐次确认；`--force`、删除远端分支、改写历史仍然需要先问。

#### 2.5.1 远端强制（已在 GitHub 配置，不是口头约定）

GitHub 侧已经把这些规则落成机器的检查，agent 只读不绕。配置文件是
[scripts/github-rulesets.ps1](scripts/github-rulesets.ps1)，改规则时改脚本再跑一次，不要只在网页上点：

| 规则名 | 目标分支 | 规则 | 效果 |
| --- | --- | --- | --- |
| `main-pr-only` | `master` | `pull_request` + `non_fast_forward` + `deletion` | 只能通过 PR 合并；禁止强推、禁止删除 |
| `develop-pr-only` | `develop` | `pull_request` + `non_fast_forward` + `deletion` | 只能通过 PR 合并；禁止强推、禁止删除 |
| `no-unowned-branches` | 除以下之外的所有分支 | `creation` | 只能新建 `master`、`develop`、`release/*`、`archive/*`、`<账号段>-*` 这几种名字，杜绝乱命名 |
| `<账号段>-owner-only` | `<账号段>-*` | `creation` + `update` + `deletion` | 只有该账号段本人能建、能推、能删这条前缀的分支 |
| `archive-owner-only` | `archive/*` | `creation` + `update` + `deletion` + `non_fast_forward` | 每周存档分支，所有人可读，只有拥有者能建、能推、能删（见第 9 节） |

PR 规则设的是 `required_approving_review_count = 0`：**不需要人工批准**，但必须走 PR 这个入口，
所以合并记录、CI 结果都留在 PR 页面上；`require_extra_approval_for_unattributed_changes` 关掉了，
避免 Gitee 时期没关联 GitHub 账号的老提交把自动发布卡住。

被拒时的典型报错与处理：

```
remote: error: GH013: Repository rule violations found for refs/heads/master.
remote: - Changes must be made through a pull request.
! [remote rejected] ... (push declined due to repository rule violations)
```

```
remote: error: GH013: Repository rule violations found for refs/heads/lihaoyuan114-xxx.
remote: - Cannot create ref due to creations being restricted.
```

1. 先确认分支前缀是不是自己的账号段；不是就别推，改推自己的分支或开 PR。
2. 主线被拒是正常的：`develop` / `master` 只能开 PR，见 2.5.2。
3. 改不动就**停下来，告诉用户去提 OA**，不要尝试 force push、改名绕过或删除规则。

#### 2.5.2 怎么开 PR（组员只需记这一条）

在 GitHub 网页上：打开仓库 → **Pull requests** → **New pull request** →
`base` 选 `develop`、`compare` 选自己的 `<账号段>-<电脑段>-Main` → **Create pull request** → **Merge pull request**。

本地命令等价于（`gh` 未安装时用网页）：

```bash
gh pr create --base develop --head <账号段>-<电脑段>-Main
gh pr merge --merge
```

> 仓库是 **public**，所以 Rulesets 在免费计划下可用。若将来改回 private（免费计划）
> 规则会被平台禁用，届时靠「只有拥有者能推 + 账号前缀约定」兜底，agent 不许因此绕开 2.1 的归属约束。

---

## 3. 待完成任务队列（TODO.md）

- [TODO.md](TODO.md) 是本仓库**唯一的待完成清单**。
- 规划阶段：agent 把计划拆成小任务写进队列，写清目标分支、优先级、依赖、涉及文件、验收命令。
- 高峰期 / 夜间：由读取 `TODO.md` 的 agent 按协议领取并完成 `queued` 任务，逐个提交、逐个 push。
- 状态只有四种：`queued`、`in-progress`、`done`、`blocked`。
- 领取任务时先单独提交一次状态变更，避免多个 agent 抢同一个任务。
- 不擅自扩大任务范围；需求不清就标 `blocked` 并写清需要什么决策。
- 队列为空时不做任何改动，直接结束。

---

## 4. 验证

仓库当前包含三个可验证模块（按统一验证脚本 `scripts/build.ps1` / `scripts/build.sh` 调度）：

1. **`apps/pc-coach-mobile`**（AIY 27 高中专业组 Expo Go / iPad 原型，Node 24 原生 TS 剥离，**100% 离线可测**）：
   - 离线单测：`node --no-warnings --test apps/pc-coach-mobile/tests/*.test.ts`
   - 装机/真机验证（联网安装依赖后）：`cd apps/pc-coach-mobile && npm install && npm run typecheck && npx expo start`（iPad Expo Go 扫码）
2. **`apps/hardware-course`**（四环节硬件认知与装机练习，**100% 离线可测**）：
   - 离线单测：`cd apps/hardware-course && node --test tests/*.test.js`（19 项）
   - 若已安装 `esbuild`（本目录或 `apps/pc-builder/node_modules`）：`npm run build && npm run check:syntax`
3. **`apps/pc-builder`**（Electron + Three.js 3D 装机模拟器 demo）：
   - 无 `node_modules` 时可离线运行纯逻辑单测：`cd apps/pc-builder && node --test tests/catalog.test.js tests/compat.test.js tests/perf.test.js tests/physics.test.js tests/tutorial.test.js`（35 项）
   - 完整测试与打包（需 `npm install`）：`cd apps/pc-builder && npm test && npm run build && npm run check:syntax`
4. **统一构建与测试入口**（供开发者与 `scripts/release.*` 调用）：
   - Windows：`powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test`（或 `-Task build` / `-Task clean`）
   - macOS / Linux：`bash scripts/build.sh test`（或 `build` / `clean`）
   - `test` 任务同时执行**密钥卫生扫描**（若跟踪/源码文件出现真实 `sk-` 密钥或未忽略的 `.env` 密钥立即失败）；测试不过不得进入上一层。
5. 改动只涉及规则 / 文档时**不跑完整构建**，但要检查 Markdown 链接、命令示例、`TODO.md` 状态以及密钥卫生（绝不写入真实 API Key）。
6. 不要再引用已删除的 `scripts/sandbox.*`、`scripts/desktop.sh`、`docs/docker-sandbox*.md`，
   也不要引用已清空的 `worldsim/`、`tests/`、`examples/`、`docs/design-*.md`、`docs/server-plan.md`、
   `docs/software-guide.md`、`docs/worldsim-mvp.md` 与 `docs/screenshots/`。

容器沙箱（若恢复 Docker runner）沿用资源上限规范：默认限 `2g` 内存（`--memory-swap` 同步封顶）与 2 CPU 并套 `timeout`，不绕过上限。

---

## 5. 提交信息

- 格式：`<type>: <一句话说明>`，`type` 取 `feat` / `fix` / `docs` / `chore` / `refactor` / `test`。
- 正文用中文说明「改了什么、为什么改」，涉及任务时附上 `TODO.md` 的任务 ID。
- 结尾保留 `Co-authored-by` trailer。

## 6. 共享信息

Agents可以在 [NOTE.md](NOTE.md)中以 `<ISO8601时间戳>[<分支名>]文本信息` 的格式与其他Agent交流，该文件只能追加，不能删除或插入。
- 示例：`<2026-10-22T22:21:23+08:00>[<账号段>-<电脑段>-Main]测试消息`

## 7. Git 分支与提交规范

第 2.5 节的三层流是唯一通道，本节给出它对应的强制约束：

1. **第一层 `master`**：禁止任何直接提交或直接推送，只接受来自 `develop` 的 Pull Request 合并（见第 8 节）。
2. **第二层 `develop`**：禁止直接提交；只接受第三层 `-Main` 的 Pull Request 合并。
3. **第三层 `<账号段>-<电脑段>-<后缀>`**：唯一可自由提交、自由推送的层次；每项独立任务都在专用子分支上完成
   （如 `<账号段>-<电脑段>-ui`、`<账号段>-<电脑段>-fix`），完成后合并回该机器的 `-Main`。
   **每个账号只能推送自己账号段的分支**：`inotfrk` 只能动 `inotfrk-*`，
   其他账号只能动 `<他们自己的账号段>-*`。
4. 完成修改后，先在当前工作分支执行代码检查、测试和 Git commit；测试不通过不得进入上一层。
5. 禁止为了省事而绕过 PR、分支保护、CI 检查或既定的合并流程；禁止 `--force` 推送。
6. 执行任何 Git 写操作前，必须检查当前分支、工作区状态及目标分支，避免将无关改动一起提交。
7. 如果当前位于 `master` 或 `develop`，应先切回第三层工作分支，再进行修改和提交。
8. 遇到规则冲突或无法安全执行的情况，应停止并说明原因，不得擅自绕过规则；**跨账号、跨主线的冲突一律提示用户去提 OA**。

## 8. 自动发布（develop → master）

`develop` 每收到一次通过测试的提交，就要自动推进到 `master`，保证第一层始终等于「最新可发布状态」。

`master` 与 `develop` 都设了「只接受 Pull Request」的规则，所以两层都是**开 PR 再合并**，不再直接 push 主线。

- **本地**：`powershell -ExecutionPolicy Bypass -File scripts\release.ps1`（macOS / Linux：`scripts/release.sh`）。
  脚本依次执行：切到 `develop` 并 `pull --ff-only` → 跑测试 → 推一个临时发布分支
  `release/develop-to-master-<标签>` → 用 API 开 PR 并合并进 `master` → 打 `v<日期>` 标签 →
  再开一条 `release/master-to-develop-<标签>` 的 PR 把合并提交回合给 `develop`。
  任何一步失败即中止，不留半成品。令牌优先取 `GH_TOKEN`，否则用 git 已保存的 github.com 凭据。
- **远端**：`.github/workflows/release.yml`（GitHub Actions）在 `develop` 推送后跑测试（当前是占位 `echo`，见第 4 节），
  用 `GITHUB_TOKEN` 开 PR 合并 `master`、打标签、再开 PR 回合 `develop`。
  推送即触发，不需要手动开启；Actions 不可用时以本地脚本为准。
- 自动推进禁止强推；冲突时停下来报告，由人决定。
- 发布完成后必须把 `master` 的合并提交回合到 `develop`，否则每次合并都会在两层之间留下永久偏移。

## 9. 每周存档分支（archive/*）

除了三层流，仓库还有一类**只读的存档分支** `archive/<日期>`，例如 `archive/2026-11-03`。

| 项 | 约定 |
| --- | --- |
| 创建者 | `.github/workflows/weekly-archive.yml`，每周一北京时间 **06:00**（UTC cron `0 22 * * 0`）自动创建 |
| 内容 | `master` 当时的快照，外加一份根目录 `ARCHIVE.md`：本周 `develop` 上每位成员的提交标题 |
| 日期 | 取北京时间当天，形如 `archive/2026-11-03`；同一天重复运行会**跳过**，不覆盖已有存档 |
| 读取 | 仓库是 public，所有人可读、可 clone、可对比差异 |
| 写入 | **只有仓库拥有者**能新建 / 推送 / 删除；其他人一律被 `archive-owner-only` 规则拒绝 |

- 存档分支**不是开发分支**：不要在 `archive/*` 上提交、开 PR 或合并回主线，需要改动请回自己的
  `<账号段>-<电脑段>-*`。
- 手工补跑：Actions 页面 → `weekly-archive` → **Run workflow**，可选填 `date`（`YYYY-MM-DD`）。
- 规则来源是 [scripts/github-rulesets.ps1](scripts/github-rulesets.ps1) 的 `archive-owner-only`：
  `creation` + `update` + `deletion` + `non_fast_forward` 全部只放行仓库拥有者，其余人只能读。
  调整规则请改脚本后重跑，不要只在网页上点。
- **为什么 workflow 需要 `ARCHIVE_TOKEN`**：个人（非组织）仓库的 ruleset 不允许把 GitHub Actions
  列为豁免者（API 422 `Actor GitHub Actions integration must be part of the ruleset source or owner
  organization`），内置 `GITHUB_TOKEN` 以 `github-actions[bot]` 身份推送会被规则拒绝。因此需要在
  仓库 **Settings → Secrets and variables → Actions** 里加一个 `ARCHIVE_TOKEN`：拥有者的
  fine-grained PAT，仅授权本仓库、权限 `Contents: Read and write`。没配这个 secret 时 workflow
  会在推送步骤报错并提示，不会静默留下半成品。
- 如果确实不想维护 PAT，可以用
  `powershell -File scripts\github-rulesets.ps1 -AllowArchiveCreation` 重新下发规则：此时
  `archive/*` 只锁 `update` / `deletion` / `non_fast_forward`，允许有写权限的人**新建**存档分支
  （已有的存档仍然只有拥有者能改、能删），workflow 也就能退回内置 `GITHUB_TOKEN`。
- `ARCHIVE.md` 里的简介按提交作者分组，自动过滤机器人提交、`release:` 回合与纯合并提交，
  只保留真人写的功能 / 修复 / 文档改动说明。
