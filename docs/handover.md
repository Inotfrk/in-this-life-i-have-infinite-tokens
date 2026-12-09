# 当前开发交接：Godot 4.6

## 1. 开发边界

唯一继续开发的客户端是 [Godot 工程](../game/project.godot)，其场景、脚本、数据和测试保持展开。旧 Expo 网页和 iPad 原型已移入 [单个最高压缩 RAR](../archive/README.md)，原来的 Expo 交接记录与赛事资料快照也在包内。

[项目描述](PROJECT_DESCRIPTION.md)与 [Godot 执行方案](GODOT_4_6_DETAILED_PLAN.md)继续作为开发规格，[TODO 队列](../TODO.md)继续作为唯一工作清单。赛事公共文档保留供后续 Godot 交付物适配，不把历史 Expo 验证结论当作 Godot 验证结果。

## 2. 运行与验证

Windows 默认启动见 [AGENTS 默认启动](../AGENTS.md#41-默认启动)。其他机器使用 Godot 4.6-stable 打开 [工程文件](../game/project.godot)。

统一入口：

```powershell
# 引擎不在 PATH 或本机预置位置时，先设置 GODOT_BIN 为引擎绝对路径。
powershell -ExecutionPolicy Bypass -File scripts/build.ps1 -Task test
```

macOS / Linux 对应 bash scripts/build.sh test。需要 Node 24+，不需要 npm install、Expo 依赖或 RAR 解压工具。Windows 隔离工作区可将本机引擎复制到工作区忽略目录后设置 GODOT_BIN；引擎不随 Git 分发。

验证先检查归档签名与 SHA-256、密钥卫生，再执行 Godot 无头资源导入与全部 test_*.gd。构建入口只导入/校验，不等价于发布导出；清理只删 build、dist 和 game/build，不删引擎、用户数据或 RAR。验证时的用户数据和编辑器缓存定向到仓库忽略目录。

## 3. 本次归档验收（2026-12-09）

- RAR 完整性检查及 66 个文件的解压 SHA-256 校验通过；其中 49 个 Expo 源文件与原始文件逐字节相同。
- 解压后的 Expo 旧版 75 项离线测试通过。
- Godot 4.6-stable 资源导入与 6 个现有无头测试脚本通过；本次未改动 Godot 跟踪文件。
- iPad 真机、在线 AI 与发布导出未在本次执行，不把无头测试视为真机验证。

## 4. 回看旧网页

按照 [Expo 归档恢复说明](../archive/README.md)解压到独立目录。不要解压覆盖当前 Godot 仓库；包内规则、队列和交接均为历史快照。旧源码引用中的 archive/pc-coach-mobile 路径均指向解压后的包内路径。
