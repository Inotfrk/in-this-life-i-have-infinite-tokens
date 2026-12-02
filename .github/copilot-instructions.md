# 仓库指令（Copilot 自动加载）

完整规则见 [AGENTS.md](../AGENTS.md)，每次对话都必须先读取并遵守。不可协商的要点：

- **权限**：可免询问读取 / 修改 agent 所在平台的配置文件与本仓库内的全部文件；**仓库以外文件的任何改动都要先取得同意**，破坏性 git 操作同样要先问。
- **分支**：`<账号段>-<电脑段>-<后缀>`，账号段 = GitHub 用户名（小写），电脑段 = 本机 `hostname` 去掉非法字符，后缀自选；每台机器的基础分支后缀为 `Main`。
- **归属**：分支归账号段所有，每个账号**只能提交 / 推送自己账号段的分支**，别人的分支只能发合并请求。
- **电脑段**：只用来区分同一账号的不同机器，取 `hostname` 规范化即可，不需要登记。
- **接入新成员**：GitHub 仓库邀请协作者 → 建 `<用户名>-*` 保护分支规则 → 更新 [.agents/branch-registry.md](../.agents/branch-registry.md)。
- **父子关系**：子分支从所属机器（账号）的 `-Main` 切出，完成后合并回它。
- **上传**：三层流 —— 第三层（`<账号段>-<电脑段>-<后缀>`）随时 push；做完开 PR 合并进第二层 `develop`；
  `develop` 再自动推进到第一层 `master`（`scripts/release.ps1` 或 GitHub Actions），永不越层。
  **`develop` / `master` 不允许直接 push，只能走 PR。**
- **冲突**：遇到跨账号、跨主线（`develop` / `master`）的冲突，**不要 force push**，保留现场并提示用户去提 OA。
- **存档**：`archive/<日期>` 是每周一 06:00 由 `.github/workflows/weekly-archive.yml` 自动生成的只读快照，
  所有人可读，只有拥有者能写；**不要在这些分支上提交或开 PR**（见 AGENTS.md 第 9 节）。
- **客户端技术栈**：Godot 4.6-stable + GDScript（工程在 `godot/`），Windows 日常开发、Docker 无头校验、macOS 只出 iOS 包；
  规格见 [docs/design-godot-4.6.md](../docs/design-godot-4.6.md)，不要另起一套客户端方案。
- **队列**：[TODO.md](../TODO.md) 是唯一待完成清单，夜间 / 空闲 agent 按其中协议领取 `queued` 任务执行。
