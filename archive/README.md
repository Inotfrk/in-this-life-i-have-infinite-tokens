# Expo 网页历史归档（Godot 不在压缩包内）

当前继续开发的是 [Godot 4.6 工程](../game/project.godot)。旧 Expo 网页 / iPad 原型已收纳为单个 [RAR 文件](pc-coach-expo-2026-12-09.rar)，无需解压、安装 Expo 或启动网页即可开发、运行和测试 Godot。

## 内容与压缩方式

- 包含旧 Expo 的全部 49 个跟踪文件：源码（含内嵌 HTML 网页）、配置、依赖锁文件、空环境变量模板和 13 个测试文件。
- 同时保存当时的 README、交接说明、赛事材料和旧版验证脚本；保留原有相对目录布局。
- 共 66 个文件，原始载荷 1,661,762 字节，RAR 为 318,384 字节（约 311 KiB，缩小约 80.8%）。
- RAR 7.23：`-m5` 最高压缩级别 + `-s` 固实压缩 + `-mcx` 穷尽搜索，`-md64m` 字典上限；RAR 根据载荷自动缩减实际字典。
- 基线为提交 `80f297e00fff5dafd7d6ed2d45ede1876f8a4f15`。不包含 Godot 工程、Git 历史、真实密钥、可重新安装的 `node_modules`、Expo 缓存或浏览器本地数据。

## 校验与恢复

[SHA-256 校验值](pc-coach-expo-2026-12-09.rar.sha256)：

```text
7e3c4509c24c23cd9d85b1db392d9f28c74461a2a42cbbda69a8a82cad29899d
```

使用 WinRAR 7 或兼容工具**解压到独立目录，不要覆盖 Godot 仓库**。包内的 `ARCHIVE_README.md` 是恢复指南，`ARCHIVE_MANIFEST.json` 保存各载荷文件的 SHA-256 与字节数。根目录的规则和队列也是历史快照，不代替当前仓库的规则。

解压目录中的历史工程保留 `archive/pc-coach-mobile/` 路径。需要回归旧版时，从解压根目录执行：

```powershell
node --no-warnings --test archive/pc-coach-mobile/tests/*.test.ts
```

需要网页预览时，进入解压后的 `archive/pc-coach-mobile`，安装锁定依赖 `npm ci`，再运行 `npx expo start --web`。网络访问与依赖安装仍遵守所在环境的权限规则。

本次已通过 RAR 完整性校验、全部文件的解压 SHA-256 比对，以及解压后旧版 75 项离线测试。Godot 的验证入口只校验本包的签名和 SHA-256，不需要 RAR 工具，不会解压或执行 Expo。
