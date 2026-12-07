# 伪代码 IDE 重构规格书：VS Code 风格双根工作区与剑桥官方规范（Godot 4.6）

> **文档性质**：伪代码板块（`编 Code`）专项审计与重构规格书。第 1 节记录基于当前仓库 `game/scripts/pseudocode/pseudo_ide.gd` 的无头实测结果；第 2–6 节为后续重构的统一技术与交互规范，当前**待实现、未验证**（实体 iPad 实测前一律标「未验证」）。
>
> **关联文档**：
> - 产品总体规格：[PROJECT_DESCRIPTION.md](PROJECT_DESCRIPTION.md)（`CD-01..12`、`OP-03`、`OP-13`、`OP-14`、`UI-10..22`、`VS-01..10`）
> - Godot 工程蓝图：[GODOT_4_6_DETAILED_PLAN.md](GODOT_4_6_DETAILED_PLAN.md)（取代旧版 §2.2.6 与 §4.5 初版原型）
> - 复用评估基线：[REUSE_AUDIT.md](REUSE_AUDIT.md)

---

## 1. 背景与当前伪代码模块实测审计报告

在进入重构前，团队对当前仓库中的 `game/scripts/pseudocode/pseudo_ide.gd` 进行了无头实测（13 项基准用例），验证其词法/语法分析、执行安全、剑桥课纲覆盖、防旁路门控与 Shell 集成现状。实测结果暴露出多处 **数据丢失、静默错判、语法残缺与外壳冲突** 问题，无法支撑高中组 Pro 组演示与学习闭环。

### 1.1 无头实测结果全表（13 项）

| # | 测试用例 / 检查项 | 实测结果 | 精确观测输出与行为记录 |
|---|---|---|---|
| **1a** | 首次启动默认加载 `01_hello.psc` | **FAIL** | `_code_editor.text == ""`（`len=0`），`status="运行成功（0 行输出）"`，`output="(无输出)"`。根因：`_ready()` 先将 `_active_file="01_hello.psc"`，随后调用 `_load_file("01_hello.psc")`，而 `_load_file()` 先执行 `_save_current_buffer()`，用空的 `_code_editor.text` 覆盖了 `_files["01_hello.psc"]`。点击 `ResetBtn` 后才恢复：`editor_len=84`，`output="你好，小机灵\n当前得分：15"`。 |
| **1b** | 默认示例 `02_loop.psc` | **PASS** | `status="运行成功（1 行输出）"`，`output="1 到 5 的和 = 15"` |
| **1c** | 默认示例 `03_branch.psc` | **PASS** | `status="运行成功（1 行输出）"`，`output="CPU 温度偏高：78"` |
| **2** | 字符串内含 `//`（`OUTPUT "https://example.com"`） | **FAIL** | `status="第 1 行语法错误"`，`err_line=0`，`output="第 1 行错误：无法求值: \"https:"`（`s.find("//")` 未识别引号边界，直接截断引号内文本）。 |
| **3** | 括号表达式（`x <- (1 + 2) * 3; OUTPUT x`） | **FAIL** | `status="第 1 行语法错误"`，`err_line=0`，`output="第 1 行错误：无法求值: (1 + 2)"` |
| **4a** | 变量一元负号（`x <- 5; y <- -x; OUTPUT y`） | **FAIL** | `status="第 2 行语法错误"`，`err_line=1`，`output="第 2 行错误：无法求值: -x"` |
| **4b** | 括号一元负号（`z <- -(1 + 2); OUTPUT z`） | **FAIL** | `status="第 1 行语法错误"`，`err_line=0`，`output="第 1 行错误：无法求值: -(1 + 2)"` |
| **4c** | 字面量一元负号（`w <- -5; OUTPUT w`） | **PASS** | `status="运行成功（1 行输出）"`，`output="-5"`（仅因 `to_int()`/`to_float()` 碰巧解析字面量）。 |
| **5** | 已高亮但未实现的关键字 | **FAIL** | `FOR i <- 1 TO 3`：`第 1 行错误：非法变量名: FOR i`；`INPUT x`：`第 1 行错误：无法识别的语句: INPUT x`；`IF 1 = 1 AND 2 = 2 THEN`：`第 1 行错误：无法求值: 1 AND 2 = 2`；`x <- 7 MOD 3`：`第 1 行错误：无法求值: 7 MOD 3`；`x <- 7 DIV 2`：`第 1 行错误：无法求值: 7 DIV 2`；`flag <- TRUE`：`第 1 行错误：未定义的变量: TRUE`。 |
| **6** | 官方剑桥核心语法覆盖 | **FAIL** | `←`（`x ← 10`）：`无法识别的语句: x ← 10`；`DECLARE`：`无法识别的语句: DECLARE x : INTEGER`；`CONSTANT`：`无法识别的语句: CONSTANT PI ← 3.14`；`ARRAY`：`无法识别的语句: DECLARE arr : ARRAY[1:3] OF INTEGER`；`CASE OF`：`第 2 行错误：无法识别的语句: CASE OF x`；`REPEAT`：`无法识别的语句: REPEAT`；`PROCEDURE`：`无法识别的语句: PROCEDURE Foo()`；`FUNCTION`：`无法识别的语句: FUNCTION Add(a : INTEGER) RETURNS INTEGER`；`'A'` `CHAR`：`无法求值: 'A'`；`"hi " & "there"`：**静默错判** `运行成功（1 行输出）` → `hi " & "there`；`LENGTH("abc")`：`无法求值: LENGTH("abc")`；`SUBSTRING("hello", 1, 2)`：`无法求值: SUBSTRING("hello", 1, 2)`；`OPENFILE`：`无法识别的语句: OPENFILE "a.txt" FOR READ`。 |
| **7** | 未配对 `ENDIF` / 孤立 `ELSE` | **FAIL** | `ENDIF\nOUTPUT "after"` 被静默忽略（`运行成功（1 行输出）`，`output="after"`）；`ELSE\nOUTPUT "after"` 报 `第 1 行错误：缺少匹配的 ENDIF`；`ELSE\nOUTPUT "inside"\nENDIF\nOUTPUT "after"` 静默跳过语句块（`运行成功（1 行输出）`，`output="after"`）。 |
| **8** | 字符串比较与 `+` / `&` 拼接 | **FAIL** | `IF "abc" < "def" THEN`：**静默错误结果** `output="not_lt"`（底层用 `float("abc") < float("def")`，等价于 `0 < 0` 返回 `false`）；`IF "abc" = "abc" THEN`：PASS（`"eq"`）；`s <- "a" + "b"` 与 `s <- "a" & "b"`：**静默错判**（`begins_with("\"") and ends_with("\"")` 误匹配外层首尾引号），输出 `a" + "b` / `a" & "b`。 |
| **9** | `CD-07` 防旁路门控 | **FAIL** | 全新启动的 `PseudoIde` 运行未修改（甚至已被启动清空成空字符串！）的 `01_hello.psc` 即置 `_has_ran_ok=true`、`contract.is_completed()=true`、`shell.progress=1.0`。完全缺少源码变更哈希与任务输出断言门控。 |
| **10** | `CD-04` 双语报错与列号定位 | **FAIL** | 切换 `_lang_en=true` 后，`_status_badge.text="Error on line 2"` / `"Error on line 1"`，但 `_output_view.text` 仍输出硬编码中文 `"第 2 行错误：无法识别的语句: BADKEYWORD foo"` / `"第 1 行错误：未定义的变量: y"`；状态栏与输出区均无列号（`has_column=false`）。 |
| **11** | `CD-03` & `CD-06` 步数/输出上限与停止控制 | **FAIL** | `MAX_EXEC_STEPS=256`（远低于契约 `10000`）；死循环在 256 步停止时误报 `status="第 2 行语法错误"`、`output="第 2 行错误：循环次数超过安全上限 (256 步)"`；同步执行 `_execute_pseudocode` 阻塞主线程导致 `StopBtn` 无法触发取消；输出无行/字节截断（直接输出 250 行 `OUTPUT` 全量打印）。 |
| **12** | `CD-02` 虚拟文件系统上限与能力 | **FAIL** | 连续新建 12 个文件成功（`file_count=15`，无 10 文件上限保护）；无文件夹树、无重命名、无删除、无 `user://` 持久化。 |
| **13** | UI 集成、`PrincipleSlot`、键盘避让与 `cd.*` 讲解 | **FAIL** | `IdeToolbar`（`RunBtn/StopBtn/ClearBtn/ResetBtn/LangBtn/ModeTabBtn`）与 `WorkspaceShell` 右侧 `RailPanel`（`1 运行代码 / 2 原理动画 / 3 清空输出 / 4 重置示例`）操作重复；打开 `PrincipleSlot` 时直接隐藏 `EditorAndConsole`（`visible=false`）且仅显示静态 3 步文本；`SafeAreaRoot.avoid_virtual_keyboard=false` 且 `pseudo_ide.gd` 未读取 `DisplayServer.virtual_keyboard_get_height()`；`NarratorLayer` 已有 `cd.overview`，但 `pseudo_ide.gd` 从未调用（`uses_narrator=false`）。 |

### 1.2 P0 / P1 / P2 缺陷分级清单

| 级别 | ID | 缺陷摘要 | 影响 |
|---|---|---|---|
| **P0** | **A-01** | 启动时清空 `01_hello.psc` | 新用户进入即丢代码，运行空白脚本零输出 |
| **P0** | **A-02** | `"a" + "b"` 与 `"a" & "b"` 字符串拼接静默错判 | 把中间引号当作字符串内容输出，不报错却算错 |
| **P0** | **A-03** | `s.find("//")` 暴力截断含 `//` 的字符串字面量 | URL 等合法字符串直接触发语法错误 |
| **P0** | **A-04** | 字符串 `<` / `<=` / `>` / `>=` 强转 `float()` 比较 | `"abc" < "def"` 静默返回 `false` |
| **P0** | **A-05** | 缺少括号表达式 `(1+2)*3` 与标识符/表达式一元负号 `-x`、`-(1+2)` | 基础数学运算无法执行 |
| **P0** | **A-06** | 孤立 `ENDIF` 被忽略、`ELSE...ENDIF` 静默跳过块体 | 破坏控制流语法诊断正确性 |
| **P0** | **A-07** | `CD-07` 零改动即判定 100% 通关 | 严重违反产品红线 `PR-01` / `PR-02`（Zero-Skip） |
| **P1** | **A-08** | 官方剑桥伪代码语法全缺失 | 缺 `←`、`DECLARE`/`CONSTANT`/`ARRAY`、`FOR`/`REPEAT`/`CASE OF`、`PROCEDURE`/`FUNCTION`、`INPUT`、`AND`/`OR`/`NOT`、`DIV`/`MOD`、`TRUE`/`FALSE`、`'A'`、`&`、内置函数与顺序文件 I/O |
| **P1** | **A-09** | 同步执行 + `MAX_EXEC_STEPS=256` + 无输出上限 | `StopBtn` 假死不可用、死循环误报语法错误、缺少 `OUTPUT_LIMIT` |
| **P1** | **A-10** | 双语报错残缺且缺少列号（`CD-04`） | EN 模式下 `_output_view`、侧栏、符号 `"缩进"`、原理文本仍为中文 |
| **P1** | **A-11** | VFS 缺上限与目录管理（`CD-02`） | 无文件夹、重命名、删除、`user://` 持久化与容量限制 |
| **P2** | **A-12** | 工具栏与右缘 rail 重复、`PrincipleSlot` 覆盖编辑器 | 双重运行按钮冗余；原理展示阻断“边看边写” |
| **P2** | **A-13** | 缺软键盘避让与 `cd.*` 讲解双向联动 | iPad 软键盘遮挡代码与符号条；`NarratorLayer` 无法联动 `cd.*` |

---

## 2. 总体产品架构：VS Code 风格 IDE + 学习/编译分离的双根工作区

重构后的 `编 Code` 模块采用 **VS Code 桌面级 IDE 范式 + iPadOS 触屏工程优化**，通过「双根资源管理器」与「单栏编译 / 左右分屏学写联动」把**自由编程环境**与**结构化伪代码课程**清晰分离又无缝衔接。

### 2.1 左侧双根资源管理器（Two-Root Explorer）

左侧 Primary Side Bar 使用一棵包含两个独立根节点的多段 `Tree`（各自带分组折叠头与行内快捷动作按钮）：

1. **上区：`我的工作区（My Workspace）`**（用户完全自由可修改区域）
   - **持久化路径**：统一保存在沙盒 `user://pseudocode_workspace/`，禁止访问真实宿主文件系统。
   - **文件夹与文件操作**：支持新建文件夹 / 多级子文件夹、新建 `.psc` 源码文件与 `.txt` 虚拟数据文件（供 `OPENFILE` / `READFILE` / `WRITEFILE` 使用）、重命名、移动（含触屏按钮操作与拖拽）、删除、重置工作区。
   - **容量配额**：单文件 `≤ 64 KiB`；单工作区文件数上限与目录深度受 `PseudoVfs` 保护（超出给出清晰双语提示并拒绝）。
   - **交互模式**：点击 `我的工作区` 中的任意 `.psc` 文件，中间舞台默认进入**纯编译器单栏 IDE 模式**（最大化代码编辑与底部面板空间；仍可按需手动唤出右侧语法速查或 `cd.*` 讲解气泡）。

2. **下区：`伪代码学习（Learn Pseudocode）`**（章节课程树 + 课旁自由练习）
   - **目录组织**：按剑桥官方课纲与计算机原理拆分为只读章节目录（随产品内置资源发布于 `res://data/pseudocode_lessons/`）：
     - `01-基础与变量/`（`INPUT` / `OUTPUT` / `DECLARE` / `CONSTANT` / `←`）
     - `02-选择结构/`（`IF..THEN..ELSE..ENDIF` / `CASE OF..OTHERWISE..ENDCASE`）
     - `03-循环结构/`（`FOR..TO..STEP..NEXT` / `WHILE..ENDWHILE` / `REPEAT..UNTIL`）
     - `04-数组与字符串/`（1D/2D `ARRAY` / 字符串函数 / `&` 拼接）
     - `05-过程与函数/`（`PROCEDURE` / `CALL` / `FUNCTION` / `RETURNS` / `BYVAL` / `BYREF`）
     - `06-文件操作/`（`OPENFILE` / `READFILE` / `WRITEFILE` / `CLOSEFILE` / `EOF`）
     - `07-算法与计算机原理/`（FDE 取指-译码-执行、TLS 握手、排序/查找）
   - **文件类型与权限边界**：
     - `.lesson` 课程文档与官方 `.example.psc` 范例为**只读受保护原件**：用户可随时翻阅、运行示例或一键重置初始模板，不可破坏原件。
     - **核心特性（课旁自由新建练习文件）**：用户**可以直接在 `伪代码学习` 任意章节目录下、课程文档旁边新建 / 编辑 / 重命名 / 删除自己的练习 `.psc` 文件**（与该章节 `.lesson` 并排显示，用图标区分「课程文档 / 练习文件」）。这些课旁自建练习 `.psc` 文件同步持久化在 `user://pseudocode_learn_notes/<chapter>/` 中，并在导出或清理时与只读 `.lesson` 原件自动合成展示。

### 2.2 左右分屏联动工作区（Split Learn / Code Workspace）

当用户在 `伪代码学习` 中点击任意 `.lesson` 课程文件时，主编辑舞台自动（或一键）切换为 **`HSplitContainer` 左右分屏学写联动模式**：

```text
+-----------------------------------------------------------------------------+
| [Activity Bar] | [Two-Root Explorer] |       [Split Learn / Code Stage]    |
|  Explorer      |  v 我的工作区         |  [Tabs: 01_vars.lesson | ex1.psc*]  |
|  Learn         |    > my_project/      |  +---------------+---------------+  |
|  Reference     |    main.psc           |  | 左侧: 课程学习 | 右侧: 代码编译 |  |
|  Principles    |  v 伪代码学习         |  | - 剑桥语法卡   | CodeEdit      |  |
|                |    v 01-基础与变量/   |  | - 常见误区     | +-----------+ |  |
|                |      01_vars.lesson   |  | - 点词→cd.*讲 | |Output/Prob| |  |
|                |      my_try.psc (自建)|  | - 动手任务断言 | |Trace/VFS  | |  |
|                |    > 02-选择结构/     |  | (禁直接填答案) | +-----------+ |  |
+-----------------------------------------------------------------------------+
```

1. **左栏（课程学习面板）**：
   - 展示当前 `.lesson` 的结构化教程：概念讲解、官方剑桥语法卡片（按当前 `0478` / `9618` 课纲同步显示）、本课动手任务要求与实时断言状态（展示 `CD-07` 未通过项与提示，**严禁提供“一键填入答案/跳过”按钮**）。
   - 卡片内关键字、运算符、报错示例及原理小节全部可点击，点击后触发 `NarratorLayer.open_for_target("cd....")` 或实时 `set_target(...)`，实现与 `cd.*` 「全部讲解」虚拟人物气泡双向联动（`OP-03`）。
2. **右栏（VS Code 代码编辑与运行面板）**：
   - 保留完整多标签编辑区（`CodeEdit` + 底部 `Output / Problems / Trace Table / Virtual Files / Array Grid` 面板）。
   - **自动伴随练习文件**：打开 `.lesson` 时，右侧自动加载该章节旁用户最近编辑的练习 `.psc` 文件；若尚无练习文件，一键或自动在当前章节旁生成初始带框架的练习 `.psc`（受 `CD-07` `default_source_hash` 保护），实现“左看教程、右写代码、随时运行与调试”。
3. **分屏控制与视图切换**：
   - 支持手指/鼠标拖拽 `HSplitContainer` 分割线调节左右比例（iPad 竖屏下支持折叠/切换为上下或全屏代码）；
   - 右上角提供显式切换按钮：`仅代码（Single）` / `学写分屏（Split）` / `原理动画（Principle）`，折叠左栏即可一键切回全屏编译视图。
   - **多文件标签页（Editor Tab Bar）**：支持同时打开多个 `.psc` / `.txt` / `.lesson` 标签，支持未保存圆点（`●`）指示、关闭按钮与文件面包屑（如 `伪代码学习 > 01-基础与变量 > my_try.psc`）。

### 2.3 VS Code 风格 UI 组件映射与去重约束

全部控件严格遵循 [PROJECT_DESCRIPTION.md](PROJECT_DESCRIPTION.md) 第 6 节的 **Warm Paper（暖纸日间 `#FAF5E8`） / Soft Graphite（柔和石墨夜间 `#1C1F26`）** 双主题 Token，以及 **iPad 触控热区 ≥44×44 pt/px** 和 `SafeAreaRoot` 安全区/软键盘避让规则：

| VS Code 概念组件 | Godot 4.6 节点与脚本映射 | 职责与触屏/无障碍规范 |
|---|---|---|
| **Activity Bar** | 左侧竖条 `VBoxContainer`（宽 `52px`） | 4 个 ≥44×44 图标按钮：`资源管理器（Explorer）`、`伪代码学习（Learn）`、`语法速查（Reference）`、`原理动画（Principles: FDE/TLS）`；支持再次点击折叠侧栏。 |
| **Primary Side Bar** | `PanelContainer` + `Tree`（可调宽 `210–300px`） | 渲染 **Two-Root Explorer**：上区 `我的工作区` + 下区 `伪代码学习`；每个节点旁按需展示「新建文件 / 新建文件夹 / 重命名 / 删除 / 重置」触屏快捷按钮（≥44×44，不依赖鼠标右键上下文菜单）。 |
| **Editor Header & Tab Bar** | `VBoxContainer`（`TabBarRow` + `BreadcrumbRow` + `ToolbarRow`） | 展示打开的标签页、未保存圆点、面包屑路径；右侧放置**唯一一组**编译控制按钮：`运行`、`停止`、`清空`、`重置`、`课纲切换（0478 / 9618）`、`分屏开关`、`中/EN`。 |
| **Code Editor** | `CodeEdit`（`gutters_draw_line_numbers = true`） | 绑定课纲驱动的 `CodeHighlighter`（动态区分 `0478`/`9618` 关键字）；支持出错行与列高亮/书签标记；点击/长按光标所在关键字可唤起悬浮语法提示卡片并联动 `NarratorLayer.set_target("cd.syntax.<kw>")`。 |
| **Bottom Panel** | `TabContainer`（或分段按钮 + 内容区，置于 `VSplitContainer` 下部） | 5 个分页标签（Tab 按钮高度 ≥44px）：① **`输出 Output`**（`bbcode_enabled=false` 纯文本流 + **内联交互式 `INPUT` 输入条**，遇到 `INPUT` 语句时高亮提示并等待用户输入后继续执行）；② **`问题 Problems`**（错误列表含 `line:col` 与错误码，点击直接跳转并聚焦 `CodeEdit` 对应行列）；③ **`追踪表 Trace Table`**（记录每步/关键变量取值变化序列，支持横向滚动与清空）；④ **`虚拟文件 Virtual Files`**（直观查看与编辑 `user://` 沙盒内 `.txt` 文件内容与 `OPENFILE` 读写结果）；⑤ **`数组视图 Array Grid`**（1D/2D `ARRAY[l1:u1, l2:u2]` 下标表头与单元格值矩阵，高亮最近修改单元）。 |
| **键盘主路径与软键盘避让（Requirement #3 / `CD-05`）** | `CodeEdit` 直接键盘输入 + `SafeAreaRoot.avoid_virtual_keyboard = true` | **移除常驻底部 `SymbolBar`**，避免挤压编辑区与控制台空间；以**直接键盘输入**作为唯一主路径输入 `<-`、`<>`、`<=`、`>=`、`:`、`[`、`]`、`"`、`'`、`(`、`)`、`&` 与缩进（词法器同时兼容粘贴的 Unicode `←`），**绝不自动补全整行答案**。 |
| **Status Bar** | 底部细条 `HBoxContainer`（高 `32–36px`） | 显示当前课纲模式 pill（`IGCSE 0478` / `A-Level 9618`，可点击切换，在 `CD-07` 指定挑战关卡可锁定）、当前光标 `Ln X, Col Y`、界面/报错语言 `中文 / EN`、运行状态（`就绪 / 运行中 / 已停止 / 出错`）。 |

#### 与 `WorkspaceShell` 的去重与共存约束（解决实测 #13 缺陷）

1. **禁止两组重复的运行/清空/重置按钮**：IDE 内核操作（`运行 / 停止 / 清空 / 重置 / 课纲 / 中英`）**统一收口于 IDE 顶部控制条**。当 `WorkspaceShell` 挂载 `pseudo_ide.tscn` 时：
   - `WorkspaceShell` 的右缘 `RailPanel` 仅保留**模块级全局导航/快捷入口**（例如：`切换模块教程章节 / 打开语法速查 / 切换原理动画 / 触发当前课提示灯泡`），**不再出现第二组「1 运行代码 / 3 清空输出 / 4 重置示例」按钮**；
   - 或者在 `编 Code` 视图下由 `WorkspaceShell` 自动将 `RailPanel` 设为默认折叠且精简其条目，避免与 IDE 左侧 Activity Bar / Primary Side Bar 造成视觉拥挤与操作冗余。
2. **软键盘避让**：`WorkspaceShell`（或独立入口）上的 `SafeAreaRoot.avoid_virtual_keyboard` 在进入 `pseudo_ide` 时必须置为 `true`；同时 `pseudo_ide.gd` 监听 `DisplayServer.virtual_keyboard_get_height()` 变化，确保软键盘弹出时 `CodeEdit` 光标所在行自动上抬至可视区域且不遮挡 `运行 / 停止` 按钮。
3. **非阻断式原理动画（`CD-08`）**：`PrincipleSlot`（CPU `FDE` 与 `TLS` 握手交互演示）集成到**右侧/左侧分屏视图或 Activity Bar 的独立视图**中，不再粗暴把 `EditorAndConsole.visible` 设为 `false` 导致无法对照代码学习。

---

## 3. 官方最新伪代码语言规范（全项目后续统一标准）

为解决旧版原型自创方言（# 行注释、无 `FOR`/`REPEAT`/`INPUT`/`ARRAY`/`←`）与真实考试脱节的问题，全项目后续伪代码词法、语法、高亮、教程与评测断言统一采用 **剑桥官方最新伪代码规范**：

- **默认课纲**：**Cambridge IGCSE Computer Science (0478) 2026–2028 考纲官方伪代码规范**（面向初学者最友好的官方标准，也是当前中学计算机主流入门规范）。
- **可选切换模式**：**Cambridge International AS & A Level Computer Science (9618) 2027–2029 考纲严格伪代码规范**（在 IDE 课纲选择器中一键切换；挑战关卡可按需锁定目标课纲）。
- **最新考纲演进背景（必须在课程与文档中清晰告知学习者）**：**IGCSE 0478（及 0265）将于 2029–2031 考纲起取消伪代码、全面转向 Python 3**，而 **AS & A Level 9618（2027–2029）继续保留官方剑桥伪代码**。因此本 IDE 以 `IGCSE 0478 (2026–2028)` 作为零基础默认入口，同时完整提供 `A-Level 9618 (2027–2029)` 进阶无缝衔接。

### 3.1 `IGCSE 0478` vs `A-Level 9618` 核心差异对照表

| 语法特性 | IGCSE 0478（2026–2028，默认） | AS & A Level 9618（2027–2029，严格模式） |
|---|---|---|
| **课程定位** | 入门标准（2029–2031 考纲起转向 Python 3） | 进阶严格模式（2027–2029 考纲继续保留伪代码） |
| **标准缩进** | **4 空格**（换行续行 2 空格） | **3 空格**（解析器以块结束关键字定界，对学习者缩进宽度宽松容错） |
| **`DECLARE` 声明** | 推荐显式声明；入门宽松模式可容忍隐式变量 | **强制先声明后使用**（`DECLARE id : TYPE`） |
| **常量 `CONSTANT`** | `CONSTANT Name ← value`（兼容 `<-`） | `CONSTANT Name = value`（使用 `=` 而非 `←`） |
| **`WHILE` 循环** | `WHILE <cond> DO ... ENDWHILE` | `WHILE <cond> ... ENDWHILE`（通常不写 `DO`，解析器做兼容提示） |
| **子串函数** | `SUBSTRING(s, start, length)`（1-based） | `MID(s, start, length)` 与 `RIGHT(s, length)`（1-based） |
| **随机数与取整** | `RANDOM()`（返回 `[0, 1]` 实数）、`ROUND(x, places)` | `RAND(x)`（返回 `[0, x)` 实数）、`INT(x)`（向 0 截断取整） |
| **整除与取余** | `DIV(a, b)` / `MOD(a, b)` 或中缀 `a DIV b`、`a MOD b` | 中缀运算符 `a DIV b`、`a MOD b` |
| **`LCASE` / `UCASE`** | 接受 `CHAR` 或 `STRING` | 正式签名为 `CHAR`（宽松模式提示后可兼容单/多字符） |
| **`CASE` 分支标签** | 离散值（`val : stmt`） | 支持范围标签（`val1 TO val2 : stmt`） |
| **过程调用 `PROCEDURE`** | `CALL Proc(args)`（部分教学允许直接 `Proc(args)`） | **必须显式使用 `CALL Proc(args)`** |
| **参数传递** | 位置参数（`param : TYPE`） | 支持显式 `BYVAL` / `BYREF` 传值与传引用 |
| **扩展类型与文件** | 基础类型 `INTEGER, REAL, CHAR, STRING, BOOLEAN`；文件 `READ`/`WRITE` | 增加 `DATE`（`dd/mm/yyyy`）、`TYPE...ENDTYPE`（记录/枚举/指针 `^`）、`APPEND`/`RANDOM` 随机文件（`SEEK`/`GETRECORD`/`PUTRECORD`）与面向对象 `CLASS...ENDCLASS`（P2 进阶路线） |

### 3.2 词法规则（Lexical Rules）

1. **注释**：`//` 到行尾为注释。**词法扫描器必须严格跟踪字符串 `"..."` 与字符 `'...'` 边界**，绝不剥离引号内部出现的 `//`（彻底修复实测 #2 `"https://example.com"` 截断问题）。
2. **大小写规范**：
   - 关键字与内置函数名**全大写**（`IF`, `THEN`, `ELSE`, `ENDIF`, `OUTPUT`, `INTEGER`, `LENGTH` 等）；小写关键字在严格模式下报错并给出明确的大写纠正建议（如“关键字请使用大写 `IF`”）。
   - 标识符遵循 `[A-Za-z][A-Za-z0-9_]*`（推荐 PascalCase / camelCase，如 `StudentScore`、`totalSum`）。
3. **赋值符号与运算符输入（Requirement #3）**：**键盘直接输入 ASCII `<-`、`<>`、`<=`、`>=`、`:`、`[`、`]`、`"`、`'`、`(`、`)`、`&` 为官方主输入方式**（已在编辑器内去掉冗余的常驻底部 `SymbolBar`），同时**词法器原生兼容粘贴的 Unicode `←`**（两者等价识别为 `TOKEN_ASSIGN`）。
4. **字面量**：
   - `STRING`：双引号包围 `"..."`（支持 Unicode/中文/空格/`//`，支持基础转义或明确报错）。
   - `CHAR`：单引号包围单字符 `'A'`（空字符或超过 1 字符在词法/类型检查阶段报错）。
   - `BOOLEAN`：`TRUE` / `FALSE`（输出保持固定全大写 `TRUE` / `FALSE`）。
   - `INTEGER` / `REAL`：支持正负号、小数（`3.14`），严格区分整数与实数类型语义（`/` 除法恒返回 `REAL`，`DIV` 返回 `INTEGER`）。
   - `DATE`（9618）：`dd/mm/yyyy` 格式字面量支持（可分阶段落地）。
5. **缩进与排版**：`CodeEdit` 默认生成 4 空格（0478）或 3 空格（9618）缩进；Parser 采用**块结束关键字定界**（`ENDIF`、`ENDWHILE`、`NEXT`、`ENDCASE`、`ENDPROCEDURE`、`ENDFUNCTION`），不对学习者的缩进空格数做致命报错，从而避免因为多敲一个空格卡住初学者。

### 3.3 运算符优先级表（由高到低）

| 优先级 | 运算符 | 说明 |
|---|---|---|
| **1（最高）** | `( )`、`[ ]`、`.`、函数调用 `f(...)` | 括号分组、1D/2D 数组下标、记录成员、内置/用户函数调用 |
| **2** | 一元 `-`、一元 `+`、`NOT` | 支持 `-x`、`-(1 + 2)`、`-5` 及逻辑非 `NOT flag` |
| **3** | `*`、`/`、`DIV`、`MOD` | `/` 始终产生 `REAL`；`DIV` 与 `MOD` 要求整数且除数为 0 时报运行时除零错误 |
| **4** | `+`、`-`、`&` | 数值加减；`&` 为官方**字符串/字符拼接**运算符（对 `+` 误拼字符串在教育提示中引导改用 `&`，或明确按严格/兼容规则处理） |
| **5** | `=`、`<>`、`<`、`<=`、`>`、`>=` | 同类型比较（数值可互通比较；`STRING`/`CHAR` 按字典序比较，修复实测 #8 `float()` 错判） |
| **6** | `AND` | 短路或完整求值逻辑与（要求布尔操作数） |
| **7（最低）** | `OR` | 逻辑或（要求布尔操作数） |

### 3.4 完整语句与声明语法

- **声明与数组**：
  - `DECLARE <id> : <TYPE>`（`INTEGER | REAL | CHAR | STRING | BOOLEAN [| DATE]`）
  - `CONSTANT <id> ← <literal>`（0478） / `CONSTANT <id> = <literal>`（9618）
  - 1D 数组：`DECLARE <id> : ARRAY[<l>:<u>] OF <TYPE>`，访问 `<id>[<i>]`（越界精确报错含下标与合法范围）
  - 2D 数组：`DECLARE <id> : ARRAY[<l1>:<u1>, <l2>:<u2>] OF <TYPE>`，访问 `<id>[<r>, <c>]`
- **输入与输出**：
  - `INPUT <target>`（支持变量或数组元素；执行到 `INPUT` 时解释器挂起为等待输入状态，在底部控制台弹出内联输入条供学习者输入并回车继续）
  - `OUTPUT <expr1>[, <expr2>, ...]`（多参数逗号分隔连续输出为单行文本）
- **条件分支**：
  - `IF <cond> THEN <stmts> [ELSE <stmts>] ENDIF`（未配对 `ELSE` / `ENDIF` 必须精确报行列错误）
  - `CASE OF <expr>` 后接若干 `<val> : <stmt>`（9618 支持 `<l> TO <u> : <stmt>`），可选 `OTHERWISE : <stmt>`，以 `ENDCASE` 结束
- **循环结构**：
  - `FOR <id> ← <start> TO <end> [STEP <step>] ... NEXT <id>`（校验 `NEXT` 后标识符一致，`STEP 0` 报错，支持正负步长）
  - `WHILE <cond> [DO] ... ENDWHILE`
  - `REPEAT ... UNTIL <cond>`（至少执行一次，条件为 `TRUE` 时退出）
- **过程与函数（子程序）**：
  - `PROCEDURE <Name>([BYVAL|BYREF] <p1> : <T1>, ...) ... ENDPROCEDURE`，通过 `CALL <Name>(<args>)` 调用
  - `FUNCTION <Name>(<p1> : <T1>, ...) RETURNS <RetType> ... RETURN <expr> ... ENDFUNCTION`
  - 若触发递归调用，受调用栈深度上限（如 `MAX_CALL_DEPTH = 64`）与 `MAX_STEPS` 保护
- **顺序文件操作（基于 `user://` 沙盒或内存 VFS）**：
  - `OPENFILE <filename_expr> FOR READ | WRITE | APPEND`
  - `READFILE <filename_expr>, <target_var>`
  - `WRITEFILE <filename_expr>, <expr>`
  - `CLOSEFILE <filename_expr>`
  - 配合 `EOF(<filename_expr>)` 控制读循环

### 3.5 官方内置函数清单

| 函数签名 | 适用课纲 | 行为与边界说明 |
|---|---|---|
| `LENGTH(s : STRING) -> INTEGER` | 0478 / 9618 | 返回字符串字符长度 |
| `SUBSTRING(s : STRING, start : INTEGER, len : INTEGER) -> STRING` | 0478 | **1-based** 起始索引，取 `len` 个字符；越界报错 |
| `MID(s : STRING, start : INTEGER, len : INTEGER) -> STRING` | 9618 | **1-based** 起始索引，取 `len` 个字符 |
| `RIGHT(s : STRING, len : INTEGER) -> STRING` | 9618 | 取字符串右侧 `len` 个字符 |
| `LCASE(x : CHAR\|STRING) -> CHAR\|STRING` | 0478 / 9618 | 转小写（9618 严格模式下提示推荐传 `CHAR`） |
| `UCASE(x : CHAR\|STRING) -> CHAR\|STRING` | 0478 / 9618 | 转大写 |
| `ROUND(x : REAL, places : INTEGER) -> REAL` | 0478 | 四舍五入保留 `places` 位小数 |
| `INT(x : REAL) -> INTEGER` | 9618 | 向零截断取整数部分 |
| `RANDOM() -> REAL` | 0478 | 返回 `[0.0, 1.0]` 之间随机实数 |
| `RAND(x : INTEGER\|REAL) -> REAL` | 9618 | 返回 `[0.0, x)` 之间随机实数 |
| `EOF(filename : STRING) -> BOOLEAN` | 0478 / 9618 | 检测已打开可读文件是否到达末尾；未打开报错 |
| `NUM_TO_STRING(n : INTEGER\|REAL) -> STRING` | 0478 / 9618 | 数值转字符串（9618 常用辅助） |
| `STRING_TO_NUM(s : STRING) -> REAL\|INTEGER` | 0478 / 9618 | 数字字符串转数值；非法数字串报类型转换错 |
| `IS_NUM(s : STRING) -> BOOLEAN` | 9618 | 判断字符串能否安全转换为数值 |

### 3.6 对旧版 `GODOT_4_6_DETAILED_PLAN.md §4.5` 的替代迁移说明

- 原 `GODOT_4_6_DETAILED_PLAN.md §4.5` 采用的是旧 WPS 04 试点极简子集（`#` 行注释、无 `FOR`/`REPEAT`/`INPUT`/`ARRAY`/子程序、禁用一元负号）。
- 从本规格书生效起，**`#` 行注释与极简子集契约正式作废**，后续代码重构与无头测试统一以本节 **剑桥 0478 / 9618 规范** 为准（`//` 注释、`←` 与 `<-` 兼容、完整语句与内置函数）。
- 原 `GODOT_4_6_DETAILED_PLAN.md §4.5` 中已验证有效的**安全与工程契约部分予以保留并增强**：纯手写 GDScript 解释器、分帧步进（`start_stepped` / `tick_budget` / `cancel`）、严格资源配额、`OutputView.bbcode_enabled = false`、`CD-07` 防旁路门控。

---

## 4. 参考仓库 `abloom25/PseudocodeEditor` 的洁净室借鉴与开源合规边界

### 4.1 许可证与洁净室红线（GNU AGPL-3 合规）

- 参考开源项目：`https://github.com/abloom25/PseudocodeEditor`
- 开源许可证：**GNU AGPL-3**（实测根目录 `LICENSE` 文件 35,149 字节）。
- **刚性合规边界（不可逾越）**：
  1. **严禁直接复制任何源码、JSON 配置文件（如高亮/补全/悬浮文档 JSON）、正则或解析器逻辑**到本仓库；
  2. 所有 Godot 4.6 GDScript 词法器（`PseudoLexer`）、递归下降解析器（`PseudoParser`）、步进解释器（`PseudoInterpreter`）、追踪器、虚拟文件系统与 UI 场景代码，必须为 **100% 独立原创洁净室编写**；
  3. 仅借鉴其面向剑桥考纲的**产品交互形态、教学功能矩阵与用户体验思路**。

### 4.2 可借鉴交互能力与本项目洁净室映射表

| `abloom25/PseudocodeEditor` 启发能力 | 本项目 Godot 4.6 洁净室设计映射 |
|---|---|
| **单课纲切换（`0478` / `9618`）驱动全局** | 状态栏/顶栏切换 `IGCSE 0478` / `A-Level 9618`，联动同步驱动 `CodeHighlighter`、语法校验规则、`.lesson` 参考语法卡，并在 `CD-07` 指定关卡锁定目标课纲。 |
| **内联交互式 `INPUT` 控制台** | 解释器状态机新增 `waiting_input` 状态；运行遇到 `INPUT` 时暂停步进并在底部 `Output` 面板激活内联输入条，输入回车后写回目标变量并恢复步进。 |
| **变量追踪表（Trace Table）** | 解释器在执行每条语句时记录精简步进快照（行号 + 变化变量 + 输出），在底部 `Trace` 分页渲染可横向滚动的表格（受步数与行数上限保护）。 |
| **1D / 2D 数组网格视图（Array Grid）** | 在 `Trace` 或独立 `Array Grid` 分页中将 `ARRAY[l:u]` / `ARRAY[l1:u1, l2:u2]` 渲染为带真实上下界表头的二维网格，并高亮最近一次写入的单元格。 |
| **虚拟文件面板（Virtual Files）** | 整合至左侧 `我的工作区` `.txt` 数据文件 + 底部 `Virtual Files` 实时监视面板，用户可直观看到 `WRITEFILE` 写入后的变化或预置测试数据给 `READFILE`。 |
| **悬浮/侧边参考卡** | 结合本项目独有的「全部讲解（`cd.*`）」：点击 `CodeEdit` 关键字、报错行或 `.lesson` 术语时弹出非阻断参考卡并联动 `NarratorLayer`（内置历史人物/专家人设 + 100% 离线兜底）。 |
| **中英友好报错（含修复建议）** | `PseudoErrors` 建立统一双语错误码词典，每条诊断必须包含：`code`、`line`、`column`（1-based Unicode 列号）、`message`（精确原因）与 `hint`（面向初中/高中初学者的温和修复提示）。 |

---

## 5. 安全沙盒、防旁路（`CD-07`）与资源限制规范

本节对齐 `PR-07`、`PR-12`、`CD-01`、`CD-02`、`CD-03`、`CD-06`、`CD-07`、`CD-08`：

1. **纯白名单解释器与零系统访问（`CD-01`）**：
   - 严禁使用 Godot `Expression`、严禁 `OS.execute`、严禁动态加载外部脚本、严禁读写 `user://` 沙盒之外的宿主文件路径。
   - 用户写入的任意 `<script>`、`OS.execute`、`IMPORT os` 等文本在词法/语法阶段报标准未定义语句错误，或在输出中作为纯文本显示；`OutputView` 与所有问题/追踪文本控件严格设置 `bbcode_enabled = false`，杜绝富文本注入。
2. **工作区与虚拟文件持久化隔离（`CD-02`）**：
   - 用户工作区文件持久化在 `user://pseudocode_workspace/`；
   - 课程旁自建练习文件持久化在 `user://pseudocode_learn_notes/`；
   - 两处均强制路径规范化检查（禁止 `..` 路径穿越）、单文件 `≤ 64 KiB`、单工作区文件总数上限保护（如工作区用户文件上限、学习目录单章练习文件上限），且自带“一键恢复示例/重置工作区”入口。
3. **硬资源上限与可随时中止的步进执行（`CD-03` / `CD-06`）**：
   - 统一保留并升级解释器硬限制常量：
     - `MAX_SOURCE_BYTES := 65536`（`SOURCE_LIMIT`）
     - `MAX_STRING_CHARS := 4096`（`STRING_LIMIT`）
     - `MAX_AST_NODES := 10000`、`MAX_NESTING_DEPTH := 32`、`MAX_CALL_DEPTH := 64`（`STRUCTURE_LIMIT` / `STACK_LIMIT`）
     - `MAX_ARRAY_ELEMENTS := 4096`（防止 `ARRAY[1:100000000]` 内存耗尽，超限报 `ARRAY_LIMIT`）
     - `MAX_STEPS := 10000`（`STEP_LIMIT`，不再使用 256）
     - `MAX_WALL_MS := 2000`（`TIME_LIMIT`，排除 `waiting_input` 等待用户敲键盘的挂起时间）
     - `MAX_OUTPUT_LINES := 1000`、`MAX_OUTPUT_BYTES := 65536`（`OUTPUT_LIMIT`，超限截断并明确附加提示）
     - `MAX_TRACE_ROWS := 500`（防止追踪表 UI 内存膨胀）
   - 执行模型强制采用 `start_stepped` + `_process` 内每帧 `tick_budget(250)` 分帧推进，确保运行时 UI 保持响应，点击 `停止（Stop）` 按钮可在当前帧立即终止并置状态为 `cancelled`。
4. **防旁路通关门控（`CD-07`、`PR-01`、`PR-02`）**：
   - 针对每个带通关任务的 `.lesson` 伴随练习：
     - 记录初始模板的 `default_source_hash = sha256(template_source)`；
     - 仅当 **① 用户代码非空且 `sha256(current_source) != default_source_hash`（用户真实修改过代码）**、**② 程序运行状态 `status == "success"`**、**③ `output`（及可选预期变量/文件输出）满足该课预设的确定性断言集合** 时，才调用 `ModuleContract.try_complete()`；
     - 未修改默认示例直接点运行、运行报错、或仅翻阅 `.lesson` / 查看 `PrincipleSlot` / 听取 `NarratorLayer` 讲解，**均绝不推进通关进度**。
5. **交互式原理动画槽与 `cd.*` 讲解（`CD-08`、`OP-03`）**：
   - 原理动画槽（`cpu_fetch_decode_exec` 与 `tls_handshake`）须由用户亲手点击推进每个阶段并完成关键节点连接/配对，只观看不操作不完成；
   - 点击任意伪代码关键字、报错概念、虚拟文件概念或 FDE/TLS 节点，均通过 `NarratorLayer.open_for_target("cd....")` / `set_target(...)` 提供图文讲解与 100% 离线确定性兜底（`explanations.json` / 内置字典），与通用 AI 抽屉严格分离。

---

## 6. 后续分阶段实施路线与验收清单

| 阶段 | 目标与主要交付物 | 核心验收口径（未执行前均标「待实现 / 未验证」） |
|---|---|---|
| **M3-A：剑桥词法/语法/步进解释器重构** | 原创洁净室实现 `PseudoLexer`、`PseudoParser`、`PseudoInterpreter`（含 `waiting_input` 与 `TraceCollector`）、`PseudoBuiltins`、`PseudoErrors`（中英+列号）、`PseudoVfs`（含 `user://` 持久化与防穿越）。 | 新增全面无头单元测试覆盖：第 1 节 13 项缺陷全部转为 **PASS**；`0478` 与 `9618` 差异对照用例全绿；死循环、除零、数组越界、`//` 引号、字符串比较、`INPUT` 挂起恢复、`OUTPUT_LIMIT` 截断、`Expression`/`OS.execute` 零调用静态扫描全绿。 |
| **M3-B：VS Code 双根外壳与分屏布局重构** | 重构 `pseudo_ide.tscn` 与 `pseudo_ide.gd`：Activity Bar、双根 `Tree`（`我的工作区` + `伪代码学习` 课旁建文件）、多标签 Editor Tab Bar、`HSplitContainer` 左学右写分屏、Bottom Panel 5 分页（Output/Problems/Trace/Virtual Files/Array Grid）、Status Bar；移除常驻底部 `SymbolBar`（Requirement #3：直接键盘输入 `<-`/`<>`/`<=`/`>=` 等符号）；精简 `WorkspaceShell` 右缘 rail 去重；开启 `SafeAreaRoot.avoid_virtual_keyboard = true`。 | 无头场景实例化与交互单测：启动不清空 `01_hello.psc`；`我的工作区` 建文件夹/改名/删文件后重载仍在；`伪代码学习` 章节旁可建/改/删 `.psc` 而 `.lesson` 只读受保护；点击 `.lesson` 自动分屏；`StopBtn` 在运行中可立即中止；按钮尺寸均 `>= 44×44`；无常驻底部 `SymbolBar`，软键盘模拟高度下编辑行与运行/停止按钮不被遮挡。 |
| **M3-C：剑桥课程包、`CD-07` 关卡断言与 `cd.*` 讲解接入** | 制作 `res://data/pseudocode_lessons.json` 7 大章节 `.lesson` 与官方示例库；完善每课确定性通关断言（`CD-07`）；补齐 `cd.*` 全部关键字/报错/原理节点离线讲解词条并双向绑定 `NarratorLayer`；把 `PrincipleSlot`（FDE/TLS）接入分屏/Activity Bar 交互化。 | 无头防旁路测试：未改源码/空代码/报错/仅翻看课程或动画时 `is_completed() == false`；按任务修改并运行正确输出后 `is_completed() == true`；断网下全部 `cd.*` 词条返回非空离线文本；EN 模式下输出区/问题面板/状态栏无残留硬编码中文。 |
| **M3-D：全量无头回归、GPU 视觉验图与真机声明** | 更新并跑通 `game/tests/run_all.gd`、`no_bypass.gd`、`smoke_scenes.gd`；Windows `forward_plus` 与 `mobile` 渲染器在 1024×768、768×1024、1280×720 下截屏查验暖纸/石墨双主题无遮挡。 | **诚实声明**：Windows 无头单测与 GPU 截屏完成后，实体 iPad（Metal + 真实系统软键盘弹起 + 触屏拖拽）表现**在真机实测留证前仍严格标为「未验证」**。 |
