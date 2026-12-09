# 原点工坊 · Godot 4.6

当前继续开发的唯一客户端是 [Godot 工程](game/project.godot)。旧 Expo 网页 / iPad 原型已完整整理进 [最高压缩 RAR 归档](archive/README.md)，不再参与默认运行、构建或测试。

- 开发规格：[项目描述](docs/PROJECT_DESCRIPTION.md)、[Godot 执行方案](docs/GODOT_4_6_DETAILED_PLAN.md)。
- 运行与交接：[交接说明](docs/handover.md)。
- 协作规则：[AGENTS.md](AGENTS.md)；唯一待办：[TODO.md](TODO.md)；只追加留言：[NOTE.md](NOTE.md)。
- 旧版参考：[Expo 归档内容、校验与恢复说明](archive/README.md)。

## 运行与验证

使用 Godot 4.6-stable 打开 [game/project.godot](game/project.godot)；本机 Windows 默认启动方式见 [默认启动命令](AGENTS.md#41-默认启动)。不要启动 Expo 作为替代。

统一验证需要 Node 24+ 和 Godot 4.6-stable。引擎可放在 PATH 上，或通过环境变量 GODOT_BIN 指向可执行文件；也支持本机预置引擎路径。

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build.ps1 -Task test
```

```bash
bash scripts/build.sh test
```

验证包含 RAR 签名与 SHA-256、密钥卫生、Godot 资源导入和全部 6 个现有无头测试脚本，不需要 npm 安装依赖或解压 Expo。build 仅做校验与 Godot 导入，不生成发布包；clean 只清构建输出，保留引擎、缓存、用户数据与 RAR。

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
