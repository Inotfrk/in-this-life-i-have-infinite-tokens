# 04｜伪代码运行工具与魔法师可视化 — Godot 4.6 Agent 直接执行方案

> **启动状态**：**Phase 1 立即开工（核心优先级，直接承载 3 分钟黄金演示视频 1:30–2:20）**。  
> **前置阅读**：[00-总控架构与技术路线总纲.md](00-总控架构与技术路线总纲.md)、[03-交互学习平台与运行框架-Agent执行方案.md](03-交互学习平台与运行框架-Agent执行方案.md) 第 3 节核心契约。  
> **独立开工承诺**：本 Agent 拥有独立入口 `dev_standalone.tscn`，可不等待 `03` 主壳完成直接开发纯 GDScript 2.0 解释器、Tick 步进虚拟机、D1 魔法师 2D 工坊、T2 单步调试、D2/T4 错误医院与 T1 自编魔法任务，并在 Docker Linux Headless 下完成全部词法/语法/限额/单步/防旁路测试。  
> **事实与状态声明**：本文档为可直接投喂编程 Agent 落盘施工的完整工程规格；所有代码产物在通过 `scripts/docker_test.ps1` 与 iPadOS 实机 PC1–PC14 验收前，实机项一律标注「未验证」。

---

## 1. Agent 任务卡、文件所有权与插件清单

### 1.1 任务边界与安全红线

| 属性 | 锁定约定 |
| --- | --- |
| **引擎与语言** | Godot **4.6**，纯 **GDScript 2.0**（强制 `class_name`、`Array[T]`、typed `signal`、参数与返回值全类型标注） |
| **插件目录（独占可写）** | `res://plugins/courses/pseudocode_wizard/` |
| **测试目录（独占可写）** | `res://tests/unit/pseudocode/` |
| **只读引用目录** | `res://core/contracts/`、`res://core/services/`、`res://core/ui_components/` |
| **严禁触碰** | `project.godot`、`res://app/`、`res://plugins/courses/hardware_sim/`、`res://plugins/courses/software_sim/`、`res://tests/test_runner.gd`、`res://tests/integration/` |
| **安全铁律（静态扫描零容忍）** | 100% 纯 GDScript 词法/语法/AST/Tick 步进虚拟机；**严禁**调用 Godot `Expression`、**严禁** `OS.execute` / `OS.shell_open` / `JavaScriptBridge` / 动态生成宿主代码 / `load()` 外部脚本；课程插件目录内**严禁**使用目录遍历类或写真实磁盘，虚拟文件 100% 纯内存存储 |
| **标准声明** | 本语言明确标注为「**试点语法（Pilot Syntax）**」，**严禁**声称兼容 IGCSE / AP / A-Level 任何现行考试语法或真题标准 |

### 1.2 完整目录树（`res://plugins/courses/pseudocode_wizard/`）

```text
res://plugins/courses/pseudocode_wizard/
├── plugin_manifest.json             # 插件清单（对接 PluginRegistry & ModuleContainer）
├── pseudocode_root.tscn / .gd       # 课程主根（继承 CourseModuleBase）
├── dev_standalone.tscn / .gd        # 独立 Mock 调试入口（无 03 主壳时直接运行）
├── engine/
│   ├── token.gd                     # PcToken：1-based Unicode 行列定位
│   ├── lexer.gd                     # PcLexer：逐行词法扫描、引号内 # 保留、SOURCE_LIMIT/STRING_LIMIT
│   ├── ast_node.gd                  # PcAstNode：白名单 AST 节点定义
│   ├── parser.gd                    # PcParser：递归下降 + 节点数/深度解析期硬截断
│   ├── viz_event.gd                 # PcVizEvent：驱动 D1 舞台的事件流结构
│   ├── runtime_vm.gd                # PcRuntimeVM：显式栈非阻塞 Tick 状态机 + 精确步数/墙钟/输出限额
│   └── vfs.gd                       # VirtualFileStore：纯内存虚拟文件系统（10 文件 × 64 KiB）
├── wizard_2d/
│   ├── wizard_stage_2d.tscn / .gd   # D1《星露谷》风 2D 魔法工坊舞台（小法师、路标、循环法阵、D2气泡）
│   └── wizard_box_widget.tscn / .gd # 变量召唤木盒控件（点击弹窗看当前值与定义行、搬运发光动画）
├── ui/
│   ├── touch_symbol_bar.gd          # 纯字符触屏符号条（>=64x64 基准热区 / >=44pt iPad）
│   ├── error_catalog.gd             # error_catalog.json 加载器与纯文本安全占位符渲染器
│   ├── error_hospital_panel.gd      # T4 错误医院面板（病名 + 药方 + 跳到第N行，严禁自动改代码）
│   └── task_manager.gd              # T1 原创魔法任务加载器与防旁路通关校验器
└── data/
    ├── error_catalog.json           # 全量 15 个核心错误码 × 8 字段中英模板
    ├── t1_tasks.json                # 4 道原创 T1 魔法任务（无外部考纲版权冲突）
    ├── pc_zh.json                   # 模块级中文 UI 文案
    └── pc_en.json                   # 模块级英文 UI 文案
```

### 1.3 插件清单 `res://plugins/courses/pseudocode_wizard/plugin_manifest.json`

```json
{
  "schema_version": "1.0.0",
  "plugin_id": "pseudocode_wizard",
  "plugin_type": "course",
  "version": "1.0.0",
  "board_section": "coding",
  "level": "basic",
  "entry_scene": "res://plugins/courses/pseudocode_wizard/pseudocode_root.tscn",
  "title_key": "pc.course.title",
  "summary_key": "pc.course.summary",
  "title_fallback": "伪代码魔法师",
  "summary_fallback": "在卡通魔法工坊里编写、单步调试伪代码，让小法师帮你把变量和报错演出来。",
  "supports_touch": true,
  "supports_keyboard": true,
  "supports_portrait": true,
  "supports_landscape": true,
  "min_touch_target_pt": 44,
  "interaction_steps": [
    {
      "step_id": "pc_select_and_edit",
      "stage": "editor",
      "title_key": "pc.step.edit",
      "action_type": "edit_source_code",
      "mutates_state": true
    },
    {
      "step_id": "pc_run_or_step",
      "stage": "vm",
      "title_key": "pc.step.run",
      "action_type": "execute_vm",
      "mutates_state": true
    },
    {
      "step_id": "pc_fix_and_rerun",
      "stage": "vm",
      "title_key": "pc.step.fix_rerun",
      "action_type": "fix_and_verify_output",
      "mutates_state": true
    }
  ]
}
```

---

## 2. 试点语法规范：完整 EBNF、优先级与语义边界

### 2.1 完整 EBNF 正式文法

```ebnf
Program        := { StatementLine } EOF ;
StatementLine  := [ Statement ] [ Comment ] NEWLINE ;
Comment        := "#" { ANY_CHAR_EXCEPT_NEWLINE } ;

Statement      := AssignStmt
                | OutputStmt
                | IfHeader
                | ElseStmt
                | EndIfStmt
                | WhileHeader
                | EndWhileStmt ;

AssignStmt     := IDENT "<-" Expr ;
OutputStmt     := "OUTPUT" Expr ;
IfHeader       := "IF" Expr "THEN" ;
ElseStmt       := "ELSE" ;
EndIfStmt      := "ENDIF" ;
WhileHeader    := "WHILE" Expr "DO" ;
EndWhileStmt   := "ENDWHILE" ;

Expr           := SimpleExpr [ CompOp SimpleExpr ] ;
CompOp         := "=" | "<>" | "<" | "<=" | ">" | ">=" ;
SimpleExpr     := Term { ( "+" | "-" ) Term } ;
Term           := Factor { "*" Factor } ;
Factor         := INT_LITERAL | STRING_LITERAL | IDENT | "(" Expr ")" ;

(* 词法终结符 *)
IDENT          := ASCII_ALPHA { ASCII_ALPHA | ASCII_DIGIT | "_" } ;  (* 不可为保留关键字 *)
INT_LITERAL    := ASCII_DIGIT { ASCII_DIGIT } ;                      (* 语义值必须属于 0..1000000 *)
STRING_LITERAL := '"' { UTF8_CHAR_EXCEPT_QUOTE_OR_NEWLINE } '"' ;    (* 长度 <= 4096 Unicode 字符 *)
NEWLINE        := "\r\n" | "\n" | EOF ;
```

> **块结构配对文法（上下文约束）**：  
> - `IF ... THEN` 与 `ENDIF` 必须严格配对；每个 `IF` 块内至多出现一个处于同一嵌套层级的 `ELSE`（可省略）。  
> - `ELSE` 永远绑定至**最近尚未闭合的 `IF`**；若当前最内层未闭合块是 `WHILE` 或栈为空，遇到 `ELSE` 报 `SYNTAX_ERROR`；同一 `IF` 出现第二个 `ELSE` 报 `SYNTAX_ERROR`。  
> - `WHILE ... DO` 与 `ENDWHILE` 必须严格配对；交叉错位闭合（如 `IF` 内写 `ENDWHILE`）报 `UNEXPECTED_TOKEN`；到达 `EOF` 仍有未闭合 `IF` 报 `MISSING_ENDIF`，仍有未闭合 `WHILE` 报 `MISSING_ENDWHILE`。

### 2.2 运算符优先级与结合性表

| 优先级（由高到低） | 运算符 / 结构 | 结合性 | 允许操作数类型 | 结果类型 | 越界 / 非法处理 |
| --- | --- | --- | --- | --- | --- |
| **1（最高）** | `( Expr )` | — | 任意合法表达式 | 同内部 `Expr` | 缺右括号报 `SYNTAX_ERROR` |
| **2** | `*` | 左结合 | `int * int` | `int` | 非整数报 `TYPE_MISMATCH`；结果不在 `-1000000..1000000` 报 `INT_OVERFLOW` |
| **3** | `+`、`-` | 左结合 | `int + int`、`int - int` | `int` | **不支持一元负号**（如 `-5` 报 `SYNTAX_ERROR`）；**不支持字符串 `+` 拼接**（报 `TYPE_MISMATCH`） |
| **4（最低）** | `=`、`<>` | **不可结合（至多 1 个）** | 同类型 `int` 或同类型 `String` | `bool` | **禁止链式比较**（如 `1 < 2 < 3` 解析期报 `SYNTAX_ERROR`）；两侧不同类型或含 `bool` 报 `TYPE_MISMATCH` |
| **4（最低）** | `<`、`<=`、`>`、`>=` | **不可结合（至多 1 个）** | `int` 与 `int` | `bool` | 字符串使用 `<`/`<=`/`>`/`>=` 报 `TYPE_MISMATCH` |

### 2.3 全量词法、类型与运行时语义边界

1. **编码与空白**：输入文本按 UTF-8 解析，换行统一按 `\n` 归一化（剔除 `\r`）；空行与全空格/制表符行忽略；行首缩进仅用于可读性，不决定作用域。
2. **注释规则**：双引号外部的 `#` 引出单行注释直至行尾；**双引号字符串内部的 `#` 属于普通文本字符，绝不截断为注释**（如 `OUTPUT "C# 100 #tag"` 合法输出 `C# 100 #tag`）。
3. **关键字与标识符**：
   - 保留关键字共 8 个（全大写且大小写敏感）：`OUTPUT`、`IF`、`THEN`、`ELSE`、`ENDIF`、`WHILE`、`DO`、`ENDWHILE`。
   - 关键字不可作变量名（如 `IF <- 1` 报 `SYNTAX_ERROR`）。
   - 小写 `if`、`output` 等视为普通标识符，若未后接 `<-` 将触发 `SYNTAX_ERROR` 或 `UNDEF_VAR`。
   - **非白名单语句显式识别拦截**：扫描/解析遇到 `IMPORT`、`FROM`、`INCLUDE`、`REQUIRE`、`EVAL`、`EXEC`、`CALL`、`PRINT`、`INPUT`、`READ`、`WRITE`、`FOR`、`FUNCTION`、`SUB`、`PROCEDURE`、`CLASS`、`ARRAY`、`STACK`、`QUEUE`、`TREE`、`OS`、`SYSTEM`、`SHELL` 或 `<script>` 样式越权尝试时，在解析期即刻拒绝并给出 `UNSUPPORTED_FEATURE`（或作字符串字面量原样显示，绝不执行）。
4. **整数字面量与算术边界**：
   - 字面量仅允许十进制非负整数 `0 .. 1000000`；超出 `1000000` 在词法/解析期直接报 `INT_OVERFLOW`。
   - **不支持一元负号**：`-5` 在词法/语法上拒绝并报 `SYNTAX_ERROR`；负数必须通过减法表达式产生（如 `0 - 5`）。
   - 运算中间结果与最终结果均必须在 **`-1000000 .. 1000000`**（闭区间），使用 GDScript 64 位 `int` 计算后校验 `abs(val) > 1000000`，超限立即报 `INT_OVERFLOW`。
   - 不支持浮点数（`.` 报 `UNEXPECTED_TOKEN`）、不支持 `/`、`DIV`、`MOD`。
5. **字符串边界**：
   - 仅支持双引号 `"..."`；允许中文、英文、数字、空格与 `#`；允许空字符串 `""`。
   - **不支持转义符**（`\` 按普通反斜杠保留，不能用来转义 `"`），字符串内严禁包含换行或未闭合引号（未闭合报 `SYNTAX_ERROR`）。
   - 单个字符串长度严格限制 `<= 4096` Unicode 字符（超过即在词法期报 `STRING_LIMIT`）。
6. **布尔值边界**：
   - **无布尔字面量**，布尔值仅由比较表达式（`=`, `<>`, `<`, `<=`, `>`, `>=`）产生。
   - 布尔值可赋值给变量（如 `flag <- count < 3`）或直接传给 `OUTPUT`、`IF`、`WHILE`。
   - `OUTPUT` 布尔值时规范输出 ASCII 大写 `"TRUE"` 或 `"FALSE"`，**绝不随界面中英文语言切换翻译**。
   - 布尔值不可参与算术运算（`+` `-` `*`）或再次比较（`flag = 1`、`flag = flag2` 均报 `TYPE_MISMATCH`）。
7. **变量与输出隔离**：
   - 变量无类型声明，首次 `name <- expr` 时自动创建并记录定义行号 `var_defined_line[name]`（后续覆盖赋值保留首次定义行号，仅更新当前值）。
   - 读取未赋值变量立即报 `UNDEF_VAR`。
   - 程序 `OUTPUT` 输出为纯文本行数组，**严禁被 `I18nManager` 翻译或被富文本/BBCode 解析**。

### 2.4 7 项硬安全限额常量（`PcRuntimeVM` / `PcLexer` / `PcParser` / `VirtualFileStore` 共享）

| # | 常量名 | 硬上限值 | 检测阶段 | 超限错误码 | 清理与恢复行为 |
| --- | --- | --- | --- | --- | --- |
| 1 | `MAX_SOURCE_BYTES` | `65536` (64 KiB UTF-8) | 词法前 | `SOURCE_LIMIT` | 拒绝分词与解析，保持界面可编辑 |
| 2 | `MAX_STRING_CHARS` | `4096` Unicode 字符 | 词法期 | `STRING_LIMIT` | 立即终止扫描并返回精确行列 |
| 3 | `MAX_AST_NODES` / `MAX_NEST_DEPTH` | `10000` 节点 / `32` 层 | 解析期（实时拦截） | `STRUCTURE_LIMIT` | 未建完的残缺树丢弃，绝不进入 VM |
| 4 | `MAX_EXEC_STEPS` | `10000` 步 | VM 运行/单步期 | `STEP_LIMIT` | 立即置 `ERROR`，释放执行栈并可干净重跑 |
| 5 | `MAX_WALL_TIME_MS` | `2000` ms | VM 每步/帧检测 | `TIME_LIMIT` | 外层帧检测超时立即中止，防卡死主线程 |
| 6 | `MAX_OUTPUT_LINES` / `MAX_OUTPUT_BYTES` | `1000` 行 / `65536` 字节（先到者生效） | VM `OUTPUT` 执行期 | `OUTPUT_LIMIT` | **不追加超限行**，立即中止运行 |
| 7 | `MAX_VFS_FILES` / `MAX_VFS_FILE_BYTES` | `10` 文件 / 每文件 `65536` 字节 | `VirtualFileStore` 操作期 | `VFS_LIMIT` | 拒绝新建或超限写入，保留已有文件内容 |

> **精确步数计数规则（运行与单步严格同源）**：  
> - 每执行或检查 **1 个语句节点**（`ASSIGN`、`OUTPUT`、`IF` 条件分支判断、`WHILE` 循环头条件检查）计 **1 步**；  
> - 每求值 **1 个表达式节点**（`LIT_INT`、`LIT_STR`、`VAR`、`BIN_OP`）计 **1 步**；  
> - 例子：`count <- count + 1` 共计 `1 (ASSIGN) + 3 (VAR + LIT_INT + BIN_OP) = 4` 步；`WHILE 1 = 1 DO` 空循环每轮计 `1 (WHILE) + 3 (LIT_INT + LIT_INT + BIN_OP) = 4` 步，2500 轮精准触发 `STEP_LIMIT`。

---

## 3. 纯 GDScript 2.0 解释器与虚拟机完整代码骨架

> 所有文件位于 `res://plugins/courses/pseudocode_wizard/engine/`，严格静态类型、无外部依赖，可在 Docker `--headless` 下脱离 UI 独立单测。

### 3.1 `engine/token.gd`

```gdscript
# res://plugins/courses/pseudocode_wizard/engine/token.gd
class_name PcToken
extends RefCounted

enum Type {
	IDENT,
	INT_LITERAL,
	STRING_LITERAL,
	KW_OUTPUT,
	KW_IF,
	KW_THEN,
	KW_ELSE,
	KW_ENDIF,
	KW_WHILE,
	KW_DO,
	KW_ENDWHILE,
	OP_ASSIGN,     # <-
	OP_EQ,         # =
	OP_NEQ,        # <>
	OP_LT,         # <
	OP_LE,         # <=
	OP_GT,         # >
	OP_GE,         # >=
	OP_PLUS,       # +
	OP_MINUS,      # -
	OP_MUL,        # *
	LPAREN,        # (
	RPAREN,        # )
	NEWLINE,
	EOF
}

var type: Type = Type.EOF
var lexeme: String = ""
var int_val: int = 0
var line: int = 1      # 1-based
var column: int = 1    # 1-based Unicode 字符列

func _init(
	p_type: Type = Type.EOF,
	p_lexeme: String = "",
	p_line: int = 1,
	p_column: int = 1,
	p_int_val: int = 0
) -> void:
	type = p_type
	lexeme = p_lexeme
	line = p_line
	column = p_column
	int_val = p_int_val
```

### 3.2 `engine/lexer.gd`

```gdscript
# res://plugins/courses/pseudocode_wizard/engine/lexer.gd
class_name PcLexer
extends RefCounted

const MAX_SOURCE_BYTES: int = 65536
const MAX_STRING_CHARS: int = 4096
const MAX_INT_LITERAL: int = 1000000

const KEYWORDS: Dictionary = {
	"OUTPUT": PcToken.Type.KW_OUTPUT,
	"IF": PcToken.Type.KW_IF,
	"THEN": PcToken.Type.KW_THEN,
	"ELSE": PcToken.Type.KW_ELSE,
	"ENDIF": PcToken.Type.KW_ENDIF,
	"WHILE": PcToken.Type.KW_WHILE,
	"DO": PcToken.Type.KW_DO,
	"ENDWHILE": PcToken.Type.KW_ENDWHILE
}

const UNSUPPORTED_UPPER_KEYWORDS: Array[String] = [
	"IMPORT", "FROM", "INCLUDE", "REQUIRE", "EVAL", "EXEC", "CALL",
	"PRINT", "INPUT", "READ", "WRITE", "FOR", "TO", "NEXT", "REPEAT",
	"UNTIL", "FUNCTION", "PROCEDURE", "SUB", "CLASS", "RETURN",
	"ARRAY", "STACK", "QUEUE", "TREE", "SYSTEM", "SHELL", "DIV", "MOD"
]

class LexResult extends RefCounted:
	var ok: bool = false
	var tokens: Array[PcToken] = []
	var error_code: StringName = &""
	var error_line: int = 0
	var error_column: int = 0
	var error_meta: Dictionary = {}

static func _fail(code: StringName, p_line: int, p_col: int, meta: Dictionary = {}) -> LexResult:
	var r := LexResult.new()
	r.ok = false
	r.error_code = code
	r.error_line = p_line
	r.error_column = p_col
	r.error_meta = meta
	return r

static func _is_ascii_alpha(ch: String) -> bool:
	if ch.is_empty():
		return false
	var c: int = ch.unicode_at(0)
	return (c >= 65 and c <= 90) or (c >= 97 and c <= 122)

static func _is_ascii_digit(ch: String) -> bool:
	if ch.is_empty():
		return false
	var c: int = ch.unicode_at(0)
	return c >= 48 and c <= 57

static func _is_ident_part(ch: String) -> bool:
	return _is_ascii_alpha(ch) or _is_ascii_digit(ch) or ch == "_"

func tokenize(source: String) -> LexResult:
	var src_bytes: int = source.to_utf8_buffer().size()
	if src_bytes > MAX_SOURCE_BYTES:
		return _fail(&"SOURCE_LIMIT", 1, 1, { "limit": MAX_SOURCE_BYTES, "actual": src_bytes })

	var normalized: String = source.replace("\r\n", "\n").replace("\r", "\n")
	var raw_lines: PackedStringArray = normalized.split("\n", true)
	var out_tokens: Array[PcToken] = []

	for line_idx: int in range(raw_lines.size()):
		var line_num: int = line_idx + 1
		var text: String = raw_lines[line_idx]
		var n: int = text.length()
		var i: int = 0
		var line_has_token: bool = false

		while i < n:
			var ch: String = text.substr(i, 1)
			var col_num: int = i + 1

			# 空白跳过
			if ch == " " or ch == "\t":
				i += 1
				continue

			# 行内注释（双引号外 #）
			if ch == "#":
				break

			# 字符串字面量（允许中文、空格、#；禁止换行/转义/超长）
			if ch == "\"":
				var start_col: int = col_num
				i += 1
				var buf: String = ""
				var closed: bool = false
				while i < n:
					var sc: String = text.substr(i, 1)
					if sc == "\"":
						closed = true
						i += 1
						break
					buf += sc
					if buf.length() > MAX_STRING_CHARS:
						return _fail(&"STRING_LIMIT", line_num, start_col, { "limit": MAX_STRING_CHARS })
					i += 1
				if not closed:
					return _fail(&"SYNTAX_ERROR", line_num, start_col, { "token": "\"", "reason": "unclosed_string" })
				out_tokens.append(PcToken.new(PcToken.Type.STRING_LITERAL, buf, line_num, start_col))
				line_has_token = true
				continue

			# 整数（0..1000000）
			if _is_ascii_digit(ch):
				var start_i: int = i
				while i < n and _is_ascii_digit(text.substr(i, 1)):
					i += 1
				var num_str: String = text.substr(start_i, i - start_i)
				# 若紧跟字母，判定非法标识符
				if i < n and _is_ascii_alpha(text.substr(i, 1)):
					return _fail(&"SYNTAX_ERROR", line_num, col_num, { "token": num_str })
				if num_str.length() > 7 or int(num_str) > MAX_INT_LITERAL:
					return _fail(&"INT_OVERFLOW", line_num, col_num, { "actual": num_str, "limit": MAX_INT_LITERAL })
				out_tokens.append(PcToken.new(PcToken.Type.INT_LITERAL, num_str, line_num, col_num, int(num_str)))
				line_has_token = true
				continue

			# 标识符或关键字
			if _is_ascii_alpha(ch):
				var start_i2: int = i
				while i < n and _is_ident_part(text.substr(i, 1)):
					i += 1
				var word: String = text.substr(start_i2, i - start_i2)
				if KEYWORDS.has(word):
					var kw_type: PcToken.Type = KEYWORDS[word]
					out_tokens.append(PcToken.new(kw_type, word, line_num, col_num))
				elif UNSUPPORTED_UPPER_KEYWORDS.has(word.to_upper()) and not line_has_token:
					return _fail(&"UNSUPPORTED_FEATURE", line_num, col_num, { "token": word })
				else:
					out_tokens.append(PcToken.new(PcToken.Type.IDENT, word, line_num, col_num))
				line_has_token = true
				continue

			# 双字符 / 单字符运算符
			var next_ch: String = text.substr(i + 1, 1) if (i + 1 < n) else ""
			if ch == "<":
				if next_ch == "-":
					out_tokens.append(PcToken.new(PcToken.Type.OP_ASSIGN, "<-", line_num, col_num))
					i += 2
				elif next_ch == ">":
					out_tokens.append(PcToken.new(PcToken.Type.OP_NEQ, "<>", line_num, col_num))
					i += 2
				elif next_ch == "=":
					out_tokens.append(PcToken.new(PcToken.Type.OP_LE, "<=", line_num, col_num))
					i += 2
				else:
					out_tokens.append(PcToken.new(PcToken.Type.OP_LT, "<", line_num, col_num))
					i += 1
				line_has_token = true
				continue
			if ch == ">":
				if next_ch == "=":
					out_tokens.append(PcToken.new(PcToken.Type.OP_GE, ">=", line_num, col_num))
					i += 2
				else:
					out_tokens.append(PcToken.new(PcToken.Type.OP_GT, ">", line_num, col_num))
					i += 1
				line_has_token = true
				continue
			if ch == "=":
				out_tokens.append(PcToken.new(PcToken.Type.OP_EQ, "=", line_num, col_num))
				i += 1
				line_has_token = true
				continue
			if ch == "+":
				out_tokens.append(PcToken.new(PcToken.Type.OP_PLUS, "+", line_num, col_num))
				i += 1
				line_has_token = true
				continue
			if ch == "-":
				out_tokens.append(PcToken.new(PcToken.Type.OP_MINUS, "-", line_num, col_num))
				i += 1
				line_has_token = true
				continue
			if ch == "*":
				out_tokens.append(PcToken.new(PcToken.Type.OP_MUL, "*", line_num, col_num))
				i += 1
				line_has_token = true
				continue
			if ch == "(":
				out_tokens.append(PcToken.new(PcToken.Type.LPAREN, "(", line_num, col_num))
				i += 1
				line_has_token = true
				continue
			if ch == ")":
				out_tokens.append(PcToken.new(PcToken.Type.RPAREN, ")", line_num, col_num))
				i += 1
				line_has_token = true
				continue

			# 其余一切字符（如 / % ! ; . [ ] { } 等）均属非白名单符号
			return _fail(&"UNEXPECTED_TOKEN", line_num, col_num, { "token": ch })

		if line_has_token:
			out_tokens.append(PcToken.new(PcToken.Type.NEWLINE, "\\n", line_num, n + 1))

	var eof_line: int = max(1, raw_lines.size())
	out_tokens.append(PcToken.new(PcToken.Type.EOF, "", eof_line, 1))

	var ok_res := LexResult.new()
	ok_res.ok = true
	ok_res.tokens = out_tokens
	return ok_res
```

### 3.3 `engine/ast_node.gd`

```gdscript
# res://plugins/courses/pseudocode_wizard/engine/ast_node.gd
class_name PcAstNode
extends RefCounted

enum Kind {
	PROGRAM,
	ASSIGN,
	OUTPUT,
	IF,
	WHILE,
	BIN_OP,
	VAR,
	LIT_INT,
	LIT_STR
}

var kind: Kind = Kind.PROGRAM
var line: int = 1
var column: int = 1

var ident: String = ""
var op: String = ""
var int_val: int = 0
var str_val: String = ""

var expr: PcAstNode = null
var left: PcAstNode = null
var right: PcAstNode = null

var statements: Array[PcAstNode] = []
var then_body: Array[PcAstNode] = []
var else_body: Array[PcAstNode] = []
var body: Array[PcAstNode] = []

static func make(p_kind: Kind, p_line: int, p_col: int) -> PcAstNode:
	var n := PcAstNode.new()
	n.kind = p_kind
	n.line = p_line
	n.column = p_col
	return n
```

### 3.4 `engine/parser.gd`（节点数与嵌套深度解析期硬截断）

```gdscript
# res://plugins/courses/pseudocode_wizard/engine/parser.gd
class_name PcParser
extends RefCounted

const MAX_AST_NODES: int = 10000
const MAX_NEST_DEPTH: int = 32

class ParseResult extends RefCounted:
	var ok: bool = false
	var root: PcAstNode = null
	var node_count: int = 0
	var error_code: StringName = &""
	var error_line: int = 0
	var error_column: int = 0
	var error_meta: Dictionary = {}

var _tokens: Array[PcToken] = []
var _pos: int = 0
var _node_count: int = 0
var _cur_depth: int = 0
var _err_code: StringName = &""
var _err_line: int = 0
var _err_col: int = 0
var _err_meta: Dictionary = {}

func parse(tokens: Array[PcToken]) -> ParseResult:
	_tokens = tokens
	_pos = 0
	_node_count = 0
	_cur_depth = 0
	_err_code = &""
	_err_line = 0
	_err_col = 0
	_err_meta = {}

	var prog: PcAstNode = _alloc_node(PcAstNode.Kind.PROGRAM, 1, 1)
	if prog == null:
		return _build_err()

	var stmts: Array[PcAstNode] = _parse_block(false, false)
	if not _err_code.is_empty():
		return _build_err()
	if _peek().type != PcToken.Type.EOF:
		var t: PcToken = _peek()
		_set_err(&"UNEXPECTED_TOKEN", t.line, t.column, { "token": t.lexeme })
		return _build_err()

	prog.statements = stmts
	var ok_res := ParseResult.new()
	ok_res.ok = true
	ok_res.root = prog
	ok_res.node_count = _node_count
	return ok_res

func _build_err() -> ParseResult:
	var r := ParseResult.new()
	r.ok = false
	r.error_code = _err_code
	r.error_line = _err_line
	r.error_column = _err_col
	r.error_meta = _err_meta
	return r

func _set_err(code: StringName, p_line: int, p_col: int, meta: Dictionary = {}) -> void:
	if _err_code.is_empty():
		_err_code = code
		_err_line = p_line
		_err_col = p_col
		_err_meta = meta

func _alloc_node(p_kind: PcAstNode.Kind, p_line: int, p_col: int) -> PcAstNode:
	_node_count += 1
	if _node_count > MAX_AST_NODES:
		_set_err(&"STRUCTURE_LIMIT", p_line, p_col, { "limit": MAX_AST_NODES, "kind": "nodes" })
		return null
	return PcAstNode.make(p_kind, p_line, p_col)

func _enter_depth(p_line: int, p_col: int) -> bool:
	_cur_depth += 1
	if _cur_depth > MAX_NEST_DEPTH:
		_set_err(&"STRUCTURE_LIMIT", p_line, p_col, { "limit": MAX_NEST_DEPTH, "kind": "depth" })
		return false
	return true

func _leave_depth() -> void:
	_cur_depth = max(0, _cur_depth - 1)

func _peek() -> PcToken:
	if _pos < _tokens.size():
		return _tokens[_pos]
	return _tokens[_tokens.size() - 1]

func _advance() -> PcToken:
	var t: PcToken = _peek()
	if _pos < _tokens.size() - 1:
		_pos += 1
	return t

func _expect(t_type: PcToken.Type, err_code: StringName = &"SYNTAX_ERROR") -> PcToken:
	var t: PcToken = _peek()
	if t.type != t_type:
		_set_err(err_code, t.line, t.column, { "token": t.lexeme })
		return null
	return _advance()

func _consume_line_end() -> bool:
	var t: PcToken = _peek()
	if t.type == PcToken.Type.NEWLINE:
		_advance()
		return true
	if t.type == PcToken.Type.EOF:
		return true
	_set_err(&"UNEXPECTED_TOKEN", t.line, t.column, { "token": t.lexeme })
	return false

func _parse_block(stop_on_else_or_endif: bool, stop_on_endwhile: bool) -> Array[PcAstNode]:
	var result: Array[PcAstNode] = []
	while _err_code.is_empty():
		while _peek().type == PcToken.Type.NEWLINE:
			_advance()
		var t: PcToken = _peek()
		if t.type == PcToken.Type.EOF:
			break
		if stop_on_else_or_endif and (t.type == PcToken.Type.KW_ELSE or t.type == PcToken.Type.KW_ENDIF):
			break
		if stop_on_endwhile and t.type == PcToken.Type.KW_ENDWHILE:
			break
		if t.type == PcToken.Type.KW_ELSE or t.type == PcToken.Type.KW_ENDIF or t.type == PcToken.Type.KW_ENDWHILE:
			_set_err(&"SYNTAX_ERROR", t.line, t.column, { "token": t.lexeme })
			break
		var stmt: PcAstNode = _parse_statement()
		if stmt == null or not _err_code.is_empty():
			break
		result.append(stmt)
	return result

func _parse_statement() -> PcAstNode:
	var t: PcToken = _peek()
	match t.type:
		PcToken.Type.IDENT:
			return _parse_assign()
		PcToken.Type.KW_OUTPUT:
			return _parse_output()
		PcToken.Type.KW_IF:
			return _parse_if()
		PcToken.Type.KW_WHILE:
			return _parse_while()
		_:
			_set_err(&"UNEXPECTED_TOKEN", t.line, t.column, { "token": t.lexeme })
			return null

func _parse_assign() -> PcAstNode:
	var id_tok: PcToken = _advance()
	# 若标识符后出现 "." 或 "(" 判定为非白名单宿主调用/方法调用
	if _peek().type == PcToken.Type.LPAREN:
		_set_err(&"UNSUPPORTED_FEATURE", id_tok.line, id_tok.column, { "token": id_tok.lexeme })
		return null
	if _expect(PcToken.Type.OP_ASSIGN, &"SYNTAX_ERROR") == null:
		return null
	var rhs: PcAstNode = _parse_expr()
	if rhs == null:
		return null
	if not _consume_line_end():
		return null
	var node: PcAstNode = _alloc_node(PcAstNode.Kind.ASSIGN, id_tok.line, id_tok.column)
	if node == null:
		return null
	node.ident = id_tok.lexeme
	node.expr = rhs
	return node

func _parse_output() -> PcAstNode:
	var kw: PcToken = _advance()
	var val_expr: PcAstNode = _parse_expr()
	if val_expr == null:
		return null
	if not _consume_line_end():
		return null
	var node: PcAstNode = _alloc_node(PcAstNode.Kind.OUTPUT, kw.line, kw.column)
	if node == null:
		return null
	node.expr = val_expr
	return node

func _parse_if() -> PcAstNode:
	var kw: PcToken = _advance()
	if not _enter_depth(kw.line, kw.column):
		return null
	var cond: PcAstNode = _parse_expr()
	if cond == null:
		_leave_depth()
		return null
	if _expect(PcToken.Type.KW_THEN, &"SYNTAX_ERROR") == null:
		_leave_depth()
		return null
	if not _consume_line_end():
		_leave_depth()
		return null

	var node: PcAstNode = _alloc_node(PcAstNode.Kind.IF, kw.line, kw.column)
	if node == null:
		_leave_depth()
		return null
	node.expr = cond
	node.then_body = _parse_block(true, false)
	if not _err_code.is_empty():
		_leave_depth()
		return null

	if _peek().type == PcToken.Type.KW_ELSE:
		_advance()
		if not _consume_line_end():
			_leave_depth()
			return null
		node.else_body = _parse_block(true, false)
		if not _err_code.is_empty():
			_leave_depth()
			return null
		if _peek().type == PcToken.Type.KW_ELSE:
			var dup_else: PcToken = _peek()
			_set_err(&"SYNTAX_ERROR", dup_else.line, dup_else.column, { "token": "ELSE", "reason": "duplicate_else" })
			_leave_depth()
			return null

	if _peek().type != PcToken.Type.KW_ENDIF:
		_set_err(&"MISSING_ENDIF", kw.line, kw.column, { "line": kw.line })
		_leave_depth()
		return null
	_advance()
	if not _consume_line_end():
		_leave_depth()
		return null
	_leave_depth()
	return node

func _parse_while() -> PcAstNode:
	var kw: PcToken = _advance()
	if not _enter_depth(kw.line, kw.column):
		return null
	var cond: PcAstNode = _parse_expr()
	if cond == null:
		_leave_depth()
		return null
	if _expect(PcToken.Type.KW_DO, &"SYNTAX_ERROR") == null:
		_leave_depth()
		return null
	if not _consume_line_end():
		_leave_depth()
		return null

	var node: PcAstNode = _alloc_node(PcAstNode.Kind.WHILE, kw.line, kw.column)
	if node == null:
		_leave_depth()
		return null
	node.expr = cond
	node.body = _parse_block(false, true)
	if not _err_code.is_empty():
		_leave_depth()
		return null

	if _peek().type != PcToken.Type.KW_ENDWHILE:
		_set_err(&"MISSING_ENDWHILE", kw.line, kw.column, { "line": kw.line })
		_leave_depth()
		return null
	_advance()
	if not _consume_line_end():
		_leave_depth()
		return null
	_leave_depth()
	return node

func _is_comp_op(t_type: PcToken.Type) -> bool:
	return t_type in [
		PcToken.Type.OP_EQ, PcToken.Type.OP_NEQ,
		PcToken.Type.OP_LT, PcToken.Type.OP_LE,
		PcToken.Type.OP_GT, PcToken.Type.OP_GE
	]

func _parse_expr() -> PcAstNode:
	var left_node: PcAstNode = _parse_simple_expr()
	if left_node == null:
		return null
	var t: PcToken = _peek()
	if _is_comp_op(t.type):
		var op_tok: PcToken = _advance()
		var right_node: PcAstNode = _parse_simple_expr()
		if right_node == null:
			return null
		# 严禁链式比较（至多 1 个比较运算符）
		if _is_comp_op(_peek().type):
			var extra: PcToken = _peek()
			_set_err(&"SYNTAX_ERROR", extra.line, extra.column, { "token": extra.lexeme })
			return null
		var bin: PcAstNode = _alloc_node(PcAstNode.Kind.BIN_OP, op_tok.line, op_tok.column)
		if bin == null:
			return null
		bin.op = op_tok.lexeme
		bin.left = left_node
		bin.right = right_node
		return bin
	return left_node

func _parse_simple_expr() -> PcAstNode:
	var node: PcAstNode = _parse_term()
	if node == null:
		return null
	while _peek().type == PcToken.Type.OP_PLUS or _peek().type == PcToken.Type.OP_MINUS:
		var op_tok: PcToken = _advance()
		var rhs: PcAstNode = _parse_term()
		if rhs == null:
			return null
		var bin: PcAstNode = _alloc_node(PcAstNode.Kind.BIN_OP, op_tok.line, op_tok.column)
		if bin == null:
			return null
		bin.op = op_tok.lexeme
		bin.left = node
		bin.right = rhs
		node = bin
	return node

func _parse_term() -> PcAstNode:
	var node: PcAstNode = _parse_factor()
	if node == null:
		return null
	while _peek().type == PcToken.Type.OP_MUL:
		var op_tok: PcToken = _advance()
		var rhs: PcAstNode = _parse_factor()
		if rhs == null:
			return null
		var bin: PcAstNode = _alloc_node(PcAstNode.Kind.BIN_OP, op_tok.line, op_tok.column)
		if bin == null:
			return null
		bin.op = op_tok.lexeme
		bin.left = node
		bin.right = rhs
		node = bin
	return node

func _parse_factor() -> PcAstNode:
	var t: PcToken = _peek()
	if t.type == PcToken.Type.INT_LITERAL:
		_advance()
		var n_int: PcAstNode = _alloc_node(PcAstNode.Kind.LIT_INT, t.line, t.column)
		if n_int != null:
			n_int.int_val = t.int_val
		return n_int
	if t.type == PcToken.Type.STRING_LITERAL:
		_advance()
		var n_str: PcAstNode = _alloc_node(PcAstNode.Kind.LIT_STR, t.line, t.column)
		if n_str != null:
			n_str.str_val = t.lexeme
		return n_str
	if t.type == PcToken.Type.IDENT:
		_advance()
		if _peek().type == PcToken.Type.LPAREN:
			_set_err(&"UNSUPPORTED_FEATURE", t.line, t.column, { "token": t.lexeme })
			return null
		var n_var: PcAstNode = _alloc_node(PcAstNode.Kind.VAR, t.line, t.column)
		if n_var != null:
			n_var.ident = t.lexeme
		return n_var
	if t.type == PcToken.Type.LPAREN:
		var lp: PcToken = _advance()
		if not _enter_depth(lp.line, lp.column):
			return null
		var inner: PcAstNode = _parse_expr()
		if inner == null:
			_leave_depth()
			return null
		if _expect(PcToken.Type.RPAREN, &"SYNTAX_ERROR") == null:
			_leave_depth()
			return null
		_leave_depth()
		return inner
	if t.type == PcToken.Type.OP_MINUS:
		_set_err(&"SYNTAX_ERROR", t.line, t.column, { "token": "-", "reason": "no_unary_minus" })
		return null
	_set_err(&"UNEXPECTED_TOKEN", t.line, t.column, { "token": t.lexeme })
	return null
```

### 3.5 `engine/viz_event.gd`

```gdscript
# res://plugins/courses/pseudocode_wizard/engine/viz_event.gd
class_name PcVizEvent
extends RefCounted

var event_type: StringName = &""  # &"VAR_CREATE" | &"VAR_ASSIGN" | &"BRANCH_EVAL" | &"LOOP_CHECK" | &"OUTPUT_EMIT" | &"ERROR_DIAG"
var line: int = 1
var column: int = 1
var payload: Dictionary = {}

func _init(p_type: StringName = &"", p_line: int = 1, p_col: int = 1, p_payload: Dictionary = {}) -> void:
	event_type = p_type
	line = p_line
	column = p_col
	payload = p_payload
```

### 3.6 `engine/runtime_vm.gd`（显式执行栈 + Tick 状态机 + `<16ms` 取消）

```gdscript
# res://plugins/courses/pseudocode_wizard/engine/runtime_vm.gd
class_name PcRuntimeVM
extends RefCounted

const MAX_EXEC_STEPS: int = 10000
const MAX_WALL_TIME_MS: int = 2000
const MAX_OUTPUT_LINES: int = 1000
const MAX_OUTPUT_BYTES: int = 65536
const MAX_ARITH_ABS: int = 1000000

enum State { IDLE, RUNNING, PAUSED, STEPPING, SUCCESS, ERROR, CANCELLED }

signal viz_event_emitted(evt: PcVizEvent)
signal output_line_added(text: String)
signal execution_finished(status: State, diag: Dictionary)
signal state_changed(new_state: State)

class ExecFrame extends RefCounted:
	var stmts: Array[PcAstNode] = []
	var ip: int = 0

	func _init(p_stmts: Array[PcAstNode]) -> void:
		stmts = p_stmts
		ip = 0

class EvalResult extends RefCounted:
	var ok: bool = false
	var value: Variant = null

var state: State = State.IDLE
var env_vars: Dictionary = {}          # String -> Variant (int / String / bool)
var var_defined_line: Dictionary = {}  # String -> int
var step_count: int = 0
var start_msec: int = 0
var output_lines: Array[String] = []
var output_bytes: int = 0
var last_executed_line: int = 0
var last_diag: Dictionary = {}

var _program: PcAstNode = null
var _frames: Array[ExecFrame] = []
var _loop_iters: Dictionary = {}       # int (object instance_id) -> int

func _clear_runtime_state() -> void:
	env_vars.clear()
	var_defined_line.clear()
	step_count = 0
	start_msec = 0
	output_lines.clear()
	output_bytes = 0
	last_executed_line = 0
	last_diag.clear()
	_frames.clear()
	_loop_iters.clear()

func prepare(source: String, start_paused: bool = false) -> bool:
	_clear_runtime_state()
	var lexer := PcLexer.new()
	var lex_res: PcLexer.LexResult = lexer.tokenize(source)
	if not lex_res.ok:
		_trigger_error(lex_res.error_code, lex_res.error_line, lex_res.error_column, lex_res.error_meta)
		return false

	var parser := PcParser.new()
	var parse_res: PcParser.ParseResult = parser.parse(lex_res.tokens)
	if not parse_res.ok:
		_trigger_error(parse_res.error_code, parse_res.error_line, parse_res.error_column, parse_res.error_meta)
		return false

	_program = parse_res.root
	if not _program.statements.is_empty():
		_frames.append(ExecFrame.new(_program.statements))
	start_msec = Time.get_ticks_msec()
	_set_state(State.PAUSED if start_paused else State.RUNNING)
	if _frames.is_empty():
		_finish_success()
	return true

func tick(max_steps_this_frame: int = 64) -> void:
	if state != State.RUNNING:
		return
	var executed: int = 0
	while state == State.RUNNING and executed < max_steps_this_frame:
		if _frames.is_empty():
			_finish_success()
			return
		_execute_one_statement()
		executed += 1

func step_once() -> void:
	if state != State.PAUSED:
		return
	if _frames.is_empty():
		_finish_success()
		return
	_set_state(State.STEPPING)
	_execute_one_statement()
	if state == State.STEPPING:
		if _frames.is_empty():
			_finish_success()
		else:
			_set_state(State.PAUSED)

func pause() -> void:
	if state == State.RUNNING:
		_set_state(State.PAUSED)

func resume() -> void:
	if state == State.PAUSED:
		# 恢复运行重新计时墙钟窗口，仍受总 step_count 严格约束
		start_msec = Time.get_ticks_msec()
		_set_state(State.RUNNING)

func cancel() -> void:
	if state in [State.RUNNING, State.PAUSED, State.STEPPING]:
		_frames.clear()
		last_diag = { "code": "CANCELLED", "line": last_executed_line, "column": 1, "meta": {} }
		_set_state(State.CANCELLED)
		execution_finished.emit(State.CANCELLED, last_diag.duplicate(true))

func get_next_line() -> int:
	_pop_exhausted_frames()
	if _frames.is_empty():
		return -1
	var top: ExecFrame = _frames[_frames.size() - 1]
	return top.stmts[top.ip].line

func _set_state(s: State) -> void:
	state = s
	state_changed.emit(state)

func _finish_success() -> void:
	last_diag = {}
	_set_state(State.SUCCESS)
	execution_finished.emit(State.SUCCESS, {})

func _trigger_error(code: StringName, p_line: int, p_col: int, meta: Dictionary = {}) -> void:
	_frames.clear()
	last_diag = {
		"code": String(code),
		"line": p_line,
		"column": p_col,
		"meta": meta
	}
	_set_state(State.ERROR)
	viz_event_emitted.emit(PcVizEvent.new(&"ERROR_DIAG", p_line, p_col, last_diag))
	execution_finished.emit(State.ERROR, last_diag.duplicate(true))

func _charge_step(p_line: int, p_col: int) -> bool:
	step_count += 1
	if step_count > MAX_EXEC_STEPS:
		_trigger_error(&"STEP_LIMIT", p_line, p_col, { "limit": MAX_EXEC_STEPS })
		return false
	if start_msec > 0 and (Time.get_ticks_msec() - start_msec) > MAX_WALL_TIME_MS:
		_trigger_error(&"TIME_LIMIT", p_line, p_col, { "limit_ms": MAX_WALL_TIME_MS })
		return false
	return true

func _pop_exhausted_frames() -> void:
	while not _frames.is_empty():
		var top: ExecFrame = _frames[_frames.size() - 1]
		if top.ip >= top.stmts.size():
			_frames.pop_back()
		else:
			break

func _execute_one_statement() -> void:
	_pop_exhausted_frames()
	if _frames.is_empty():
		return
	var frame: ExecFrame = _frames[_frames.size() - 1]
	var stmt: PcAstNode = frame.stmts[frame.ip]
	last_executed_line = stmt.line

	if not _charge_step(stmt.line, stmt.column):
		return

	match stmt.kind:
		PcAstNode.Kind.ASSIGN:
			var ev: EvalResult = _eval_expr(stmt.expr)
			if not ev.ok:
				return
			var existed: bool = env_vars.has(stmt.ident)
			var old_val: Variant = env_vars.get(stmt.ident, null)
			env_vars[stmt.ident] = ev.value
			if not existed:
				var_defined_line[stmt.ident] = stmt.line
				viz_event_emitted.emit(PcVizEvent.new(&"VAR_CREATE", stmt.line, stmt.column, {
					"var_name": stmt.ident, "value": _format_value(ev.value), "line": stmt.line
				}))
			else:
				viz_event_emitted.emit(PcVizEvent.new(&"VAR_ASSIGN", stmt.line, stmt.column, {
					"var_name": stmt.ident,
					"old_val": _format_value(old_val),
					"new_val": _format_value(ev.value),
					"line": stmt.line
				}))
			frame.ip += 1

		PcAstNode.Kind.OUTPUT:
			var ev_out: EvalResult = _eval_expr(stmt.expr)
			if not ev_out.ok:
				return
			var text_line: String = _format_value(ev_out.value)
			var add_bytes: int = text_line.to_utf8_buffer().size() + (1 if not output_lines.is_empty() else 0)
			if output_lines.size() >= MAX_OUTPUT_LINES or (output_bytes + add_bytes) > MAX_OUTPUT_BYTES:
				_trigger_error(&"OUTPUT_LIMIT", stmt.line, stmt.column, {
					"max_lines": MAX_OUTPUT_LINES, "max_bytes": MAX_OUTPUT_BYTES
				})
				return
			output_lines.append(text_line)
			output_bytes += add_bytes
			output_line_added.emit(text_line)
			viz_event_emitted.emit(PcVizEvent.new(&"OUTPUT_EMIT", stmt.line, stmt.column, {
				"line": stmt.line, "text": text_line
			}))
			frame.ip += 1

		PcAstNode.Kind.IF:
			var ev_if: EvalResult = _eval_expr(stmt.expr)
			if not ev_if.ok:
				return
			if typeof(ev_if.value) != TYPE_BOOL:
				_trigger_error(&"TYPE_MISMATCH", stmt.line, stmt.column, { "expected": "BOOL" })
				return
			var cond_ok: bool = ev_if.value
			viz_event_emitted.emit(PcVizEvent.new(&"BRANCH_EVAL", stmt.line, stmt.column, {
				"line": stmt.line, "branch_taken": cond_ok
			}))
			frame.ip += 1
			var chosen: Array[PcAstNode] = stmt.then_body if cond_ok else stmt.else_body
			if not chosen.is_empty():
				_frames.append(ExecFrame.new(chosen))

		PcAstNode.Kind.WHILE:
			var ev_wh: EvalResult = _eval_expr(stmt.expr)
			if not ev_wh.ok:
				return
			if typeof(ev_wh.value) != TYPE_BOOL:
				_trigger_error(&"TYPE_MISMATCH", stmt.line, stmt.column, { "expected": "BOOL" })
				return
			var loop_ok: bool = ev_wh.value
			var key: int = stmt.get_instance_id()
			var iter_num: int = int(_loop_iters.get(key, 0)) + (1 if loop_ok else 0)
			if loop_ok:
				_loop_iters[key] = iter_num
			else:
				_loop_iters.erase(key)
			viz_event_emitted.emit(PcVizEvent.new(&"LOOP_CHECK", stmt.line, stmt.column, {
				"line": stmt.line, "continue_loop": loop_ok, "iter": iter_num
			}))
			if loop_ok:
				# 不推进 frame.ip：循环体弹栈后自动回到 WHILE 头再次求值条件
				if not stmt.body.is_empty():
					_frames.append(ExecFrame.new(stmt.body))
			else:
				frame.ip += 1

	_pop_exhausted_frames()

func _eval_expr(node: PcAstNode) -> EvalResult:
	var res := EvalResult.new()
	if not _charge_step(node.line, node.column):
		return res

	match node.kind:
		PcAstNode.Kind.LIT_INT:
			res.ok = true
			res.value = node.int_val
			return res
		PcAstNode.Kind.LIT_STR:
			res.ok = true
			res.value = node.str_val
			return res
		PcAstNode.Kind.VAR:
			if not env_vars.has(node.ident):
				_trigger_error(&"UNDEF_VAR", node.line, node.column, { "name": node.ident })
				return res
			res.ok = true
			res.value = env_vars[node.ident]
			return res
		PcAstNode.Kind.BIN_OP:
			var l_res: EvalResult = _eval_expr(node.left)
			if not l_res.ok:
				return res
			var r_res: EvalResult = _eval_expr(node.right)
			if not r_res.ok:
				return res
			return _apply_bin_op(node.op, l_res.value, r_res.value, node.line, node.column)

	_trigger_error(&"SYNTAX_ERROR", node.line, node.column)
	return res

func _apply_bin_op(op: String, lv: Variant, rv: Variant, p_line: int, p_col: int) -> EvalResult:
	var res := EvalResult.new()
	var lt: int = typeof(lv)
	var rt: int = typeof(rv)

	if op in ["+", "-", "*"]:
		if lt != TYPE_INT or rt != TYPE_INT:
			_trigger_error(&"TYPE_MISMATCH", p_line, p_col, { "op": op })
			return res
		var a: int = lv
		var b: int = rv
		var out_i: int = 0
		if op == "+":
			out_i = a + b
		elif op == "-":
			out_i = a - b
		else:
			out_i = a * b
		if abs(out_i) > MAX_ARITH_ABS:
			_trigger_error(&"INT_OVERFLOW", p_line, p_col, { "actual": out_i, "limit": MAX_ARITH_ABS })
			return res
		res.ok = true
		res.value = out_i
		return res

	if op in ["=", "<>"]:
		if lt != rt or lt == TYPE_BOOL:
			_trigger_error(&"TYPE_MISMATCH", p_line, p_col, { "op": op })
			return res
		res.ok = true
		res.value = (lv == rv) if op == "=" else (lv != rv)
		return res

	if op in ["<", "<=", ">", ">="]:
		if lt != TYPE_INT or rt != TYPE_INT:
			_trigger_error(&"TYPE_MISMATCH", p_line, p_col, { "op": op })
			return res
		var ia: int = lv
		var ib: int = rv
		res.ok = true
		if op == "<":
			res.value = ia < ib
		elif op == "<=":
			res.value = ia <= ib
		elif op == ">":
			res.value = ia > ib
		else:
			res.value = ia >= ib
		return res

	_trigger_error(&"SYNTAX_ERROR", p_line, p_col, { "op": op })
	return res

static func _format_value(v: Variant) -> String:
	if typeof(v) == TYPE_BOOL:
		return "TRUE" if v else "FALSE"
	return str(v)
```

### 3.7 `engine/vfs.gd`（纯内存虚拟文件系统：`10 × 64 KiB`）

```gdscript
# res://plugins/courses/pseudocode_wizard/engine/vfs.gd
class_name VirtualFileStore
extends RefCounted

const MAX_VFS_FILES: int = 10
const MAX_VFS_FILE_BYTES: int = 65536

class VfsResult extends RefCounted:
	var ok: bool = false
	var error_code: StringName = &""
	var error_meta: Dictionary = {}

var _files: Dictionary = {}         # file_id: String -> { "name": String, "content": String, "saved_content": String, "dirty": bool }
var _order: Array[String] = []
var active_file_id: String = ""

func _init() -> void:
	reset_to_defaults()

func reset_to_defaults() -> void:
	_files.clear()
	_order.clear()
	var demo_code: String = (
		"count <- 0\n"
		+ "WHILE count < 3 DO\n"
		+ "  OUTPUT count\n"
		+ "  count <- count + 1\n"
		+ "ENDWHILE\n"
		+ "IF count = 3 THEN\n"
		+ "  OUTPUT \"完成\"\n"
		+ "ELSE\n"
		+ "  OUTPUT \"未完成\"\n"
		+ "ENDIF"
	)
	_put_internal("main.pc", demo_code, false)
	active_file_id = "main.pc"

func _put_internal(file_id: String, content: String, dirty: bool) -> void:
	if not _files.has(file_id):
		_order.append(file_id)
	_files[file_id] = {
		"name": file_id,
		"content": content,
		"saved_content": content if not dirty else "",
		"dirty": dirty
	}

func list_file_ids() -> Array[String]:
	return _order.duplicate()

func get_file_count() -> int:
	return _order.size()

func create_file(file_id: String, initial_content: String = "") -> VfsResult:
	var r := VfsResult.new()
	var clean_id: String = file_id.strip_edges()
	if clean_id.is_empty() or _files.has(clean_id):
		r.error_code = &"SYNTAX_ERROR"
		return r
	if _order.size() >= MAX_VFS_FILES:
		r.error_code = &"VFS_LIMIT"
		r.error_meta = { "reason": "max_files", "limit": MAX_VFS_FILES }
		return r
	var byte_len: int = initial_content.to_utf8_buffer().size()
	if byte_len > MAX_VFS_FILE_BYTES:
		r.error_code = &"VFS_LIMIT"
		r.error_meta = { "reason": "max_bytes", "limit": MAX_VFS_FILE_BYTES, "actual": byte_len }
		return r
	_put_internal(clean_id, initial_content, false)
	active_file_id = clean_id
	r.ok = true
	return r

func update_content(file_id: String, content: String) -> VfsResult:
	var r := VfsResult.new()
	if not _files.has(file_id):
		r.error_code = &"VFS_LIMIT"
		return r
	var byte_len: int = content.to_utf8_buffer().size()
	if byte_len > MAX_VFS_FILE_BYTES:
		r.error_code = &"VFS_LIMIT"
		r.error_meta = { "reason": "max_bytes", "limit": MAX_VFS_FILE_BYTES, "actual": byte_len }
		return r
	var rec: Dictionary = _files[file_id]
	rec["content"] = content
	rec["dirty"] = (content != String(rec["saved_content"]))
	r.ok = true
	return r

func save_file(file_id: String) -> VfsResult:
	var r := VfsResult.new()
	if not _files.has(file_id):
		r.error_code = &"VFS_LIMIT"
		return r
	var rec: Dictionary = _files[file_id]
	var byte_len: int = String(rec["content"]).to_utf8_buffer().size()
	if byte_len > MAX_VFS_FILE_BYTES:
		r.error_code = &"VFS_LIMIT"
		r.error_meta = { "reason": "max_bytes", "limit": MAX_VFS_FILE_BYTES, "actual": byte_len }
		return r
	rec["saved_content"] = rec["content"]
	rec["dirty"] = false
	r.ok = true
	return r

func delete_file(file_id: String) -> bool:
	if _order.size() <= 1 or not _files.has(file_id):
		return false
	_files.erase(file_id)
	_order.erase(file_id)
	if active_file_id == file_id:
		active_file_id = _order[0]
	return true

func get_content(file_id: String) -> String:
	if not _files.has(file_id):
		return ""
	return String(_files[file_id]["content"])

func is_dirty(file_id: String) -> bool:
	if not _files.has(file_id):
		return false
	return bool(_files[file_id]["dirty"])

func export_snapshot() -> Dictionary:
	return { "active": active_file_id, "order": _order.duplicate(), "files": _files.duplicate(true) }

func restore_snapshot(snap: Dictionary) -> void:
	if not snap.has("files") or not snap.has("order"):
		return
	_files = Dictionary(snap["files"]).duplicate(true)
	_order.clear()
	for id_item: Variant in snap["order"]:
		_order.append(String(id_item))
	active_file_id = String(snap.get("active", "main.pc"))
```

---

## 4. D1《星露谷》风 2D 魔法工坊舞台（`wizard_2d/`）与 T2 单步联动

### 4.1 场景树结构（`wizard_stage_2d.tscn` + `wizard_box_widget.tscn`）

```text
WizardStage2D (Control, script: wizard_stage_2d.gd, clip_contents = true)
├── WorkshopBackdrop (PanelContainer — 暖木工作台 + 草砖格纹 + 灯笼暖光 StyleBoxFlat 粗描边)
├── LoopRuneCircle (Panel/Control — 循环法阵：LOOP_CHECK 亮起金色符文圈 + 迭代次数牌 "x1, x2...")
├── BranchSignpost (HBoxContainer — 条件路标：左绿牌 "TRUE ◀" / 右橙牌 "▶ FALSE")
├── VariableShelfGrid (HFlowContainer — 存放召唤出的 WizardBoxWidget，自动换行)
├── WizardActor (Control — 小法师 2D 角色：法袍、尖帽、魔杖尖端发光锚点)
├── FlyingMagicOrb (Panel — 搬运赋值光芒球：VAR_ASSIGN 时从魔杖沿贝塞尔/直线 Tween 飞入对应盒子)
├── WizardPlainBubble (PanelContainer — D2 法师念咒大白话气泡，图标+纯文本，不挡盒子架)
└── BoxDetailModal (AcceptDialog / PanelContainer — 点击任意变量盒弹出：变量名、当前值、类型、定义行、最近更新行)
```

### 4.2 `wizard_2d/wizard_box_widget.gd`（召唤木盒：值、定义行与点击详情）

```gdscript
# res://plugins/courses/pseudocode_wizard/wizard_2d/wizard_box_widget.gd
class_name WizardBoxWidget
extends Button

signal box_inspected(var_name: String, info: Dictionary)

var var_name: String = ""
var current_value: String = ""
var defined_line: int = 1
var updated_line: int = 1

var _name_label: Label
var _value_label: Label
var _meta_label: Label

func _ready() -> void:
	custom_minimum_size = Vector2(116, 92) # 远超 64x64 基准触控门槛
	focus_mode = Control.FOCUS_ALL
	pressed.connect(_on_pressed)
	_build_visuals()

func _build_visuals() -> void:
	var style := StyleBoxFlat.new()
	style.bg_color = Color("#E8C591")
	style.border_color = Color("#5C3A21")
	style.set_border_width_all(3)
	style.set_corner_radius_all(12)
	add_theme_stylebox_override("normal", style)

	var vbox := VBoxContainer.new()
	vbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	vbox.add_theme_constant_override("separation", 2)
	vbox.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(vbox)

	_name_label = Label.new()
	_name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_name_label.add_theme_color_override("font_color", Color("#3B2314"))
	vbox.add_child(_name_label)

	_value_label = Label.new()
	_value_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_value_label.add_theme_font_size_override("font_size", 20)
	_value_label.add_theme_color_override("font_color", Color("#1D3557"))
	vbox.add_child(_value_label)

	_meta_label = Label.new()
	_meta_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_meta_label.add_theme_font_size_override("font_size", 11)
	_meta_label.add_theme_color_override("font_color", Color("#6B4423"))
	vbox.add_child(_meta_label)

func setup_box(p_name: String, p_val: String, p_def_line: int, reduce_motion: bool) -> void:
	var_name = p_name
	current_value = p_val
	defined_line = p_def_line
	updated_line = p_def_line
	_refresh_labels()
	if not reduce_motion:
		scale = Vector2(0.6, 0.6)
		var tw: Tween = create_tween()
		tw.tween_property(self, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK)

func update_value(p_val: String, p_line: int, reduce_motion: bool) -> void:
	current_value = p_val
	updated_line = p_line
	_refresh_labels()
	if not reduce_motion:
		var tw: Tween = create_tween()
		tw.tween_property(self, "modulate", Color(1.25, 1.15, 0.85, 1.0), 0.10)
		tw.tween_property(self, "modulate", Color.WHITE, 0.15)

func _refresh_labels() -> void:
	if _name_label == null:
		return
	_name_label.text = var_name
	_value_label.text = current_value if current_value.length() <= 10 else current_value.substr(0, 9) + "…"
	_meta_label.text = "L%d" % defined_line

func _on_pressed() -> void:
	box_inspected.emit(var_name, {
		"var_name": var_name,
		"value": current_value,
		"defined_line": defined_line,
		"updated_line": updated_line
	})
```

### 4.3 `wizard_2d/wizard_stage_2d.gd`（D1 舞台事件驱动 + 减动效降级）

```gdscript
# res://plugins/courses/pseudocode_wizard/wizard_2d/wizard_stage_2d.gd
class_name WizardStage2D
extends Control

signal box_selected(info: Dictionary)

@export var reduce_motion: bool = false

var _shelf: HFlowContainer
var _wizard_actor: ColorRect
var _magic_orb: ColorRect
var _branch_label: Label
var _loop_label: Label
var _plain_bubble: PanelContainer
var _plain_text: Label
var _detail_panel: PanelContainer
var _detail_label: Label
var _boxes: Dictionary = {} # var_name: String -> WizardBoxWidget

func _ready() -> void:
	custom_minimum_size = Vector2(360, 240)
	_build_stage_ui()

func _build_stage_ui() -> void:
	var bg := PanelContainer.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	var bg_style := StyleBoxFlat.new()
	bg_style.bg_color = Color("#F5EBD6")
	bg_style.border_color = Color("#7A5230")
	bg_style.set_border_width_all(3)
	bg_style.set_corner_radius_all(16)
	bg.add_theme_stylebox_override("panel", bg_style)
	add_child(bg)

	var root_vbox := VBoxContainer.new()
	root_vbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	root_vbox.add_theme_constant_override("separation", 8)
	bg.add_child(root_vbox)

	var status_row := HBoxContainer.new()
	status_row.add_theme_constant_override("separation", 12)
	root_vbox.add_child(status_row)

	_branch_label = Label.new()
	_branch_label.text = "🪧 路标: 待命"
	status_row.add_child(_branch_label)

	_loop_label = Label.new()
	_loop_label.text = "✨ 法阵: 0 圈"
	status_row.add_child(_loop_label)

	var middle := HBoxContainer.new()
	middle.size_flags_vertical = Control.SIZE_EXPAND_FILL
	middle.add_theme_constant_override("separation", 10)
	root_vbox.add_child(middle)

	# 左侧小法师立绘占位（后续可替换为像素精灵图）
	_wizard_actor = ColorRect.new()
	_wizard_actor.custom_minimum_size = Vector2(76, 96)
	_wizard_actor.color = Color("#4B6CC1")
	middle.add_child(_wizard_actor)

	_shelf = HFlowContainer.new()
	_shelf.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_shelf.add_theme_constant_override("h_separation", 8)
	_shelf.add_theme_constant_override("v_separation", 8)
	middle.add_child(_shelf)

	_magic_orb = ColorRect.new()
	_magic_orb.custom_minimum_size = Vector2(18, 18)
	_magic_orb.size = Vector2(18, 18)
	_magic_orb.color = Color("#FFD166")
	_magic_orb.visible = false
	add_child(_magic_orb)

	# D2 法师大白话气泡（纯文本，图标+文字）
	_plain_bubble = PanelContainer.new()
	_plain_bubble.visible = false
	root_vbox.add_child(_plain_bubble)
	_plain_text = Label.new()
	_plain_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_plain_bubble.add_child(_plain_text)

	# 点盒子详情卡片
	_detail_panel = PanelContainer.new()
	_detail_panel.visible = false
	root_vbox.add_child(_detail_panel)
	_detail_label = Label.new()
	_detail_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_detail_panel.add_child(_detail_label)

func clear_stage() -> void:
	for k: String in _boxes.keys():
		var w: WizardBoxWidget = _boxes[k]
		if is_instance_valid(w):
			w.queue_free()
	_boxes.clear()
	_branch_label.text = "🪧 路标: 待命"
	_loop_label.text = "✨ 法阵: 0 圈"
	_plain_bubble.visible = false
	_detail_panel.visible = false
	_magic_orb.visible = false

func apply_viz_event(evt: PcVizEvent, locale: String) -> void:
	match evt.event_type:
		&"VAR_CREATE":
			var vname: String = String(evt.payload.get("var_name", ""))
			var val_str: String = String(evt.payload.get("value", ""))
			var def_line: int = int(evt.payload.get("line", 1))
			var box := WizardBoxWidget.new()
			_shelf.add_child(box)
			box.setup_box(vname, val_str, def_line, reduce_motion)
			box.box_inspected.connect(_on_box_inspected)
			_boxes[vname] = box
			_play_carry_orb(box)
		&"VAR_ASSIGN":
			var aname: String = String(evt.payload.get("var_name", ""))
			var aval: String = String(evt.payload.get("new_val", ""))
			var aline: int = int(evt.payload.get("line", 1))
			if _boxes.has(aname):
				var existing: WizardBoxWidget = _boxes[aname]
				existing.update_value(aval, aline, reduce_motion)
				_play_carry_orb(existing)
		&"BRANCH_EVAL":
			var taken: bool = bool(evt.payload.get("branch_taken", false))
			if locale == "en":
				_branch_label.text = "🪧 Signpost: TRUE (Left)" if taken else "🪧 Signpost: FALSE (Right)"
			else:
				_branch_label.text = "🪧 路标: 真（走左路）" if taken else "🪧 路标: 假（走右路）"
		&"LOOP_CHECK":
			var cont: bool = bool(evt.payload.get("continue_loop", false))
			var iter_n: int = int(evt.payload.get("iter", 0))
			if locale == "en":
				_loop_label.text = ("✨ Loop Circle: #%d" % iter_n) if cont else "✨ Loop Done"
			else:
				_loop_label.text = ("✨ 法阵循环: 第 %d 圈" % iter_n) if cont else "✨ 法阵结束"

func show_wizard_plain_message(plain_msg: String) -> void:
	_plain_text.text = "🧙 " + plain_msg
	_plain_bubble.visible = true

func _play_carry_orb(target_box: Control) -> void:
	if reduce_motion or not is_instance_valid(target_box):
		return
	_magic_orb.visible = true
	_magic_orb.global_position = _wizard_actor.global_position + Vector2(56, 24)
	var tw: Tween = create_tween()
	tw.tween_property(_magic_orb, "global_position", target_box.global_position + Vector2(40, 20), 0.16)
	tw.tween_callback(func() -> void: _magic_orb.visible = false)

func _on_box_inspected(_var_name: String, info: Dictionary) -> void:
	_detail_label.text = "📦 %s = %s | 定义行: L%d | 最近更新: L%d" % [
		String(info["var_name"]),
		String(info["value"]),
		int(info["defined_line"]),
		int(info["updated_line"])
	]
	_detail_panel.visible = true
	box_selected.emit(info)
```

### 4.4 T2 单步执行与 `CodeEdit` 行高亮联动规约

在 `pseudocode_root.gd` 中实现行高亮与 `WizardStage2D` 同步：
- **下一条将执行行（T2 单步黄光）**：每次 `vm.step_once()` 结束后若 `vm.state == PcRuntimeVM.State.PAUSED`，读取 `var next_ln: int = vm.get_next_line()`，调用 `code_edit.set_line_background_color(next_ln - 1, Color(1.0, 0.91, 0.55, 0.38))` 并调用 `code_edit.set_caret_line(next_ln - 1)` 自动居中滚动该行；清除上一轮高亮行背景色。
- **当前错误行（D2/T4 红光）**：收到 `ERROR_DIAG` 时，调用 `code_edit.set_line_background_color(err_line - 1, Color(0.95, 0.35, 0.35, 0.38))`；点击「错误医院 → 跳到第 N 行」按钮时调用 `code_edit.set_caret_line(err_line - 1)` 并 `code_edit.grab_focus()`。
- **预算同源**：T2 单步模式下每按一次「⏭ 单步」消耗的 `step_count` 与全速模式完全相同，`MAX_EXEC_STEPS (10000)` 与 `MAX_WALL_TIME_MS (2000)` 照常兜底生效。

---

## 5. 全量 `error_catalog.json`（15 个核心错误码 × 8 字段）与错误医院

> **铁律**：  
> 1. 所有 15 个错误码在中英切换时 **错误码与行列位置绝对不变**，仅切换模板语言；  
> 2. **程序 `OUTPUT` 内容绝不进错误字典、绝不翻译**；  
> 3. **错误医院只给病名、大白话、文字药方与「跳到第 N 行」定位按钮，严禁自动修改代码或提供一键修复按钮**；  
> 4. 显示层一律以纯文本（`Label.text`）呈现，禁止拼接富文本 BBCode/HTML 防止注入。

### 5.1 完整 `res://plugins/courses/pseudocode_wizard/data/error_catalog.json`

```json
{
  "SOURCE_LIMIT": {
    "formal_zh": "输入代码体积超过上限（最大 {limit} 字节 UTF-8，当前 {actual} 字节）",
    "formal_en": "Source size exceeded limit (max {limit} UTF-8 bytes, got {actual})",
    "plain_zh": "魔法卷轴写得太满啦！小法师一次最多只能读 64KB 的咒语。",
    "plain_en": "The spell scroll is too big! The wizard can read at most 64 KiB at once.",
    "disease_zh": "卷轴过载症（篇幅超标）",
    "disease_en": "Oversized Scroll Syndrome",
    "prescription_zh": "药方：请删减多余代码或拆分成多个不超过 64KB 的虚拟文件。",
    "prescription_en": "Rx: Trim extra code or split it across smaller virtual files under 64 KiB."
  },
  "STRING_LIMIT": {
    "formal_zh": "第 {line} 行第 {col} 列：单个字符串超过 {limit} 个 Unicode 字符上限",
    "formal_en": "Line {line}, Col {col}: String literal exceeds {limit} Unicode characters",
    "plain_zh": "第 {line} 行这句话太长啦，小法师一口气念不完 4096 个字！",
    "plain_en": "That text on line {line} is over 4096 characters—too long for one spell!",
    "disease_zh": "长句喘不过气症（文本过长）",
    "disease_en": "Runaway Text Disorder",
    "prescription_zh": "药方：跳到第 {line} 行，把引号里的文字缩短到 4096 个字符以内，或分多行 OUTPUT。",
    "prescription_en": "Rx: Go to line {line} and shorten the quoted text under 4096 chars or split OUTPUT lines."
  },
  "STRUCTURE_LIMIT": {
    "formal_zh": "第 {line} 行第 {col} 列：语法树规模或嵌套深度超过安全上限（{limit}）",
    "formal_en": "Line {line}, Col {col}: Syntax tree size or nesting depth exceeded limit ({limit})",
    "plain_zh": "套娃层数太深或咒语节点太多了，小法师在工坊里转晕了！",
    "plain_en": "Too many nested blocks or nodes—the wizard got dizzy in the maze!",
    "disease_zh": "多层套娃眩晕症（结构过深/过大）",
    "disease_en": "Deep Nesting Vertigo",
    "prescription_zh": "药方：跳到第 {line} 行附近，减少 IF/WHILE 或括号的嵌套层数（<=32 层，总节点 <=10000）。",
    "prescription_en": "Rx: Near line {line}, flatten nested IF/WHILE blocks or parentheses (<=32 depth, <=10000 nodes)."
  },
  "STEP_LIMIT": {
    "formal_zh": "第 {line} 行：运行步数达到上限 {limit} 步，疑似死循环，已中止执行",
    "formal_en": "Line {line}: Execution hit step limit ({limit}), possible infinite loop",
    "plain_zh": "小法师搬了整整 10000 次盒子还没停下来，可能陷入无限循环了！",
    "plain_en": "The wizard moved boxes 10000 times without stopping—looks like an endless loop!",
    "disease_zh": "无限打转症（步数耗尽）",
    "disease_en": "Endless Spin Fever",
    "prescription_zh": "药方：跳到第 {line} 行检查 WHILE 条件，确认循环体里改写了能让条件最终变假的计数器。",
    "prescription_en": "Rx: Check the WHILE condition at line {line} and ensure the loop variable updates toward exit."
  },
  "TIME_LIMIT": {
    "formal_zh": "第 {line} 行：单次运行墙钟时间超过 {limit_ms} 毫秒上限，已保护性终止",
    "formal_en": "Line {line}: Execution exceeded wall-time limit ({limit_ms} ms) and was halted",
    "plain_zh": "这次施法超过 2 秒安全计时了，工坊已自动拉闸保护！",
    "plain_en": "The spell ran past the 2-second safety timer and was safely stopped!",
    "disease_zh": "超时过热症（计时熔断）",
    "disease_en": "Overtime Overheat",
    "prescription_zh": "药方：跳到第 {line} 行精简循环次数或表达式规模，确保程序在 2 秒内完成。",
    "prescription_en": "Rx: Inspect line {line} and reduce loop iterations or expression work to finish within 2s."
  },
  "OUTPUT_LIMIT": {
    "formal_zh": "第 {line} 行：输出超过上限（最多 {max_lines} 行或 {max_bytes} 字节），已停止追加",
    "formal_en": "Line {line}: Output exceeded limit ({max_lines} lines or {max_bytes} bytes)",
    "plain_zh": "控制台纸条已经吐满 1000 行或 64KB 啦，后面的内容放不下了！",
    "plain_en": "The console scroll is full (1000 lines or 64 KiB)—no more room for extra output!",
    "disease_zh": "话痨喷墨症（输出溢出）",
    "disease_en": "Console Overflowitis",
    "prescription_zh": "药方：跳到第 {line} 行检查循环内的 OUTPUT，减少输出次数或跳出条件。",
    "prescription_en": "Rx: Check OUTPUT at line {line} inside loops and narrow the output count."
  },
  "VFS_LIMIT": {
    "formal_zh": "虚拟文件操作被拒绝：最多支持 10 个文件，单文件不超过 64 KiB",
    "formal_en": "Virtual file limit reached: max 10 files, max 64 KiB per file",
    "plain_zh": "文件抽屉已经装满 10 份卷轴，或者这份文件超过 64KB 塞不进去啦。",
    "plain_en": "The virtual drawer already has 10 scrolls, or this scroll exceeds 64 KiB.",
    "disease_zh": "抽屉爆满症（存储超限）",
    "disease_en": "Full Drawer Congestion",
    "prescription_zh": "药方：删除不再使用的虚拟文件，或精简当前文件体积后再保存。",
    "prescription_en": "Rx: Delete an unused virtual file or shrink the current file before saving."
  },
  "SYNTAX_ERROR": {
    "formal_zh": "第 {line} 行第 {col} 列：语法格式错误（邻近记号 '{token}'）",
    "formal_en": "Line {line}, Col {col}: Syntax error near '{token}'",
    "plain_zh": "第 {line} 行的咒语拼装顺序不对，小法师没看懂这句话的意思。",
    "plain_en": "The spell grammar on line {line} looks scrambled near '{token}'—the wizard can't read it.",
    "disease_zh": "咒语文法错乱症（句式不规范）",
    "disease_en": "Scrambled Spell Grammar",
    "prescription_zh": "药方：跳到第 {line} 行检查赋值箭头 `<-`、括号配对、引号闭合与关键字拼写。",
    "prescription_en": "Rx: Go to line {line}; check `<-` assignment, matching parentheses/quotes, and UPPERCASE keywords."
  },
  "UNEXPECTED_TOKEN": {
    "formal_zh": "第 {line} 行第 {col} 列：意外出现的符号或词元 '{token}'",
    "formal_en": "Line {line}, Col {col}: Unexpected token '{token}'",
    "plain_zh": "第 {line} 行第 {col} 列突然冒出一个不认识的符号 '{token}'，魔法书里没有它！",
    "plain_en": "Line {line}, Col {col} has an unexpected symbol '{token}' that isn't in the spellbook!",
    "disease_zh": "异物混入症（非法字符/错位词元）",
    "disease_en": "Foreign Symbol Intrusion",
    "prescription_zh": "药方：跳到第 {line} 行第 {col} 列删除多余或不支持的符号 '{token}'（注意不支持 `/`、`%`、`.` 等）。",
    "prescription_en": "Rx: Go to line {line}, col {col} and remove or replace '{token}' (pilot syntax omits `/`, `%`, `.`)."
  },
  "TYPE_MISMATCH": {
    "formal_zh": "第 {line} 行第 {col} 列：数据类型不匹配（运算符/条件 '{op}'）",
    "formal_en": "Line {line}, Col {col}: Type mismatch for '{op}'",
    "plain_zh": "不能把数字、文字或真假开关硬凑在一起算账哦！",
    "plain_en": "You can't mix numbers, text strings, and true/false switches in that operation!",
    "disease_zh": "类型混搭中毒症（风马牛不相及）",
    "disease_en": "Mixed Potion Toxicity",
    "prescription_zh": "药方：跳到第 {line} 行确认 `+ - *` 与 `< <= > >=` 仅用于整数，IF/WHILE 条件必须是比较表达式。",
    "prescription_en": "Rx: On line {line}, ensure `+ - * < <= > >=` use integers only, and IF/WHILE use comparisons."
  },
  "INT_OVERFLOW": {
    "formal_zh": "第 {line} 行第 {col} 列：整数数值 '{actual}' 超出试点允许范围",
    "formal_en": "Line {line}, Col {col}: Integer value '{actual}' out of allowed range",
    "plain_zh": "第 {line} 行算出来的数字太大或太小啦！魔法天平只装得下正负一百万以内的整数。",
    "plain_en": "The number on line {line} is out of bounds! The wizard's scale holds integers within -1000000..1000000.",
    "disease_zh": "天平压塌症（整数越界）",
    "disease_en": "Broken Scale Overflow",
    "prescription_zh": "药方：跳到第 {line} 行缩小字面量（0..1000000）或乘加结果（-1000000..1000000）。",
    "prescription_en": "Rx: Go to line {line} and keep literals in 0..1000000 and results in -1000000..1000000."
  },
  "MISSING_ENDIF": {
    "formal_zh": "第 {line} 行：IF 条件语句块缺少对应的 ENDIF",
    "formal_en": "Line {line}: Missing ENDIF for IF block",
    "plain_zh": "第 {line} 行打开了 IF 魔法门，最后忘了用 ENDIF 把门关上！",
    "plain_en": "Line {line} opened an IF magic gate, but forgot to close it with ENDIF!",
    "disease_zh": "魔法门未闭合症（缺零件）",
    "disease_en": "Unclosed IF Gate Disorder",
    "prescription_zh": "药方：从第 {line} 行往下找到分支末尾，单独一行补写大写的 `ENDIF`。",
    "prescription_en": "Rx: Below line {line}, add uppercase `ENDIF` on its own line at the end of the block."
  },
  "MISSING_ENDWHILE": {
    "formal_zh": "第 {line} 行：WHILE 循环语句块缺少对应的 ENDWHILE",
    "formal_en": "Line {line}: Missing ENDWHILE for WHILE block",
    "plain_zh": "第 {line} 行画了 WHILE 循环法阵，却忘了用 ENDWHILE 收阵！",
    "plain_en": "Line {line} started a WHILE loop circle, but forgot to seal it with ENDWHILE!",
    "disease_zh": "法阵未收口症（缺零件）",
    "disease_en": "Unsealed Loop Circle Disorder",
    "prescription_zh": "药方：从第 {line} 行往下找到循环体末尾，单独一行补写大写的 `ENDWHILE`。",
    "prescription_en": "Rx: Below line {line}, add uppercase `ENDWHILE` on its own line after the loop body."
  },
  "UNDEF_VAR": {
    "formal_zh": "第 {line} 行第 {col} 列：读取了未赋值的变量 '{name}'",
    "formal_en": "Line {line}, Col {col}: Variable '{name}' used before assignment",
    "plain_zh": "小法师找不到叫 '{name}' 的木盒！你还没用 `<-` 把它召唤出来呢。",
    "plain_en": "The wizard can't find a box named '{name}'! Summon it with `<-` before reading it.",
    "disease_zh": "空箱寻宝症（东西还没长出来）",
    "disease_en": "Missing Box Syndrome",
    "prescription_zh": "药方：跳到第 {line} 行上方，先写一行 `{name} <- 0`（或初始文本）召唤该变量盒。",
    "prescription_en": "Rx: Above line {line}, add `{name} <- 0` (or an initial value) to summon the box first."
  },
  "UNSUPPORTED_FEATURE": {
    "formal_zh": "第 {line} 行第 {col} 列：试点白名单不支持该特性或语句 '{token}'",
    "formal_en": "Line {line}, Col {col}: Feature or statement '{token}' is not in pilot whitelist",
    "plain_zh": "'{token}' 属于禁忌或高阶魔法，当前工坊安全白名单里不允许使用它哦。",
    "plain_en": "'{token}' is outside the safe workshop whitelist and cannot be executed here.",
    "disease_zh": "超纲禁咒拦截症（白名单外语法）",
    "disease_en": "Whitelisted Boundary Block",
    "prescription_zh": "药方：跳到第 {line} 行移除 '{token}'，只使用赋值 `<-`、OUTPUT、IF/ENDIF、WHILE/ENDWHILE。",
    "prescription_en": "Rx: At line {line}, remove '{token}' and use only `<-`, OUTPUT, IF/ENDIF, WHILE/ENDWHILE."
  }
}
```

---

## 6. 4 道原创 T1 魔法任务 JSON、编辑器触屏条与防旁路适配

### 6.1 原创等价 T1 魔法任务库 `res://plugins/courses/pseudocode_wizard/data/t1_tasks.json`

> **版权声明**：全部 4 道任务均为本方案原创教学等价题，**严禁**宣称兼容或照搬 IGCSE / AP / A-Level 考试真题。

```json
{
  "schema_version": "1.0.0",
  "pilot_original_only": true,
  "tasks": [
    {
      "task_id": "t1_01_summon_potion",
      "difficulty": "basic",
      "title_zh": "第 1 关：召唤魔药盒（顺序与计算）",
      "title_en": "Quest 1: Summon Potion Boxes (Sequence & Math)",
      "prompt_zh": "起始代码只配出了 1 瓶魔药。请修改表达式，让 `total` 算得 `2 + 3 * 4`（14），并先后输出 `14` 和 `READY`。",
      "prompt_en": "Starter code brews only 1 potion. Edit it so `total` equals `2 + 3 * 4` (14), then output `14` and `READY`.",
      "starter_template": "base <- 2\nbonus <- 3\ntotal <- base + bonus\nOUTPUT total\nOUTPUT \"WAIT\"",
      "expected_outputs": ["14", "READY"]
    },
    {
      "task_id": "t1_02_branch_gate",
      "difficulty": "basic",
      "title_zh": "第 2 关：能量门分流（IF / ELSE）",
      "title_en": "Quest 2: Energy Gate Branching (IF / ELSE)",
      "prompt_zh": "当能量 `power <- 80` 时，若 `power >= 60` 输出 `HIGH`，否则输出 `LOW`。请补全或改写起始模板中的分支判断。",
      "prompt_en": "With `power <- 80`, output `HIGH` if `power >= 60` else `LOW`. Complete the branch logic in the starter code.",
      "starter_template": "power <- 80\nIF power < 60 THEN\n  OUTPUT \"LOW\"\nELSE\n  OUTPUT \"TODO\"\nENDIF",
      "expected_outputs": ["HIGH"]
    },
    {
      "task_id": "t1_03_loop_crystal",
      "difficulty": "intermediate",
      "title_zh": "第 3 关：水晶充能阵（WHILE 循环累加）",
      "title_en": "Quest 3: Crystal Loop Array (WHILE Accumulator)",
      "prompt_zh": "利用 `WHILE` 循环把 `1 + 2 + 3 + 4` 累加进 `sum`（从 1 到 4），循环结束后只输出最终总和 `10`。",
      "prompt_en": "Use a `WHILE` loop to sum `1 + 2 + 3 + 4` into `sum`, then output only `10` after the loop.",
      "starter_template": "i <- 1\nsum <- 0\nWHILE i <= 3 DO\n  sum <- sum + i\n  i <- i + 1\nENDWHILE\nOUTPUT sum",
      "expected_outputs": ["10"]
    },
    {
      "task_id": "t1_04_hospital_debug",
      "difficulty": "intermediate",
      "title_zh": "第 4 关：错误医院急诊（定位并修 Bug）",
      "title_en": "Quest 4: Error Hospital Triage (Debug & Fix)",
      "prompt_zh": "下面的咒语混进了未赋值变量与缺少闭合门错误。请根据法师大白话与错误医院药方修好它，使输出为 0、1、2、完成。",
      "prompt_en": "This spell has an unassigned variable and a missing ENDIF. Follow the wizard's plain hint & Rx to output 0, 1, 2, 完成.",
      "starter_template": "count <- 0\nWHILE count < 3 DO\n  OUTPUT count\n  count <- count + step\nENDWHILE\nIF count = 3 THEN\n  OUTPUT \"完成\"",
      "expected_outputs": ["0", "1", "2", "完成"]
    }
  ]
}
```

### 6.2 纯字符触屏符号条 `ui/touch_symbol_bar.gd`

```gdscript
# res://plugins/courses/pseudocode_wizard/ui/touch_symbol_bar.gd
class_name TouchSymbolBar
extends ScrollContainer

signal symbol_inserted(sym: String)

const SYMBOLS: Array[String] = [
	"<-", "<>", "<=", ">=", "=", "<", ">", "(", ")", "\"", "+", "-", "*"
]

var target_editor: CodeEdit = null

func _ready() -> void:
	vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	custom_minimum_size = Vector2(0, 68)

	var hbox := HBoxContainer.new()
	hbox.add_theme_constant_override("separation", 12) # >= 12px 间距防误触
	add_child(hbox)

	for sym: String in SYMBOLS:
		var btn := Button.new()
		btn.text = sym
		btn.custom_minimum_size = Vector2(64, 64) # 1366x1024 下稳定 > 44x44 pt
		btn.focus_mode = Control.FOCUS_ALL
		btn.pressed.connect(func() -> void: _on_symbol_pressed(sym))
		hbox.add_child(btn)

func _on_symbol_pressed(sym: String) -> void:
	# 铁律：只插入单个符号/运算符，严禁生成整行语句或补全答案
	if target_editor != null and is_instance_valid(target_editor):
		target_editor.insert_text_at_caret(sym)
		target_editor.grab_focus()
	symbol_inserted.emit(sym)
```

### 6.3 课程主根 `pseudocode_root.gd`（继承 `CourseModuleBase` + 防旁路通关 + 键盘/旋转保真）

```gdscript
# res://plugins/courses/pseudocode_wizard/pseudocode_root.gd
class_name PseudocodeRoot
extends CourseModuleBase

const ERROR_CATALOG_PATH := "res://plugins/courses/pseudocode_wizard/data/error_catalog.json"
const TASKS_PATH := "res://plugins/courses/pseudocode_wizard/data/t1_tasks.json"

var vm: PcRuntimeVM = PcRuntimeVM.new()
var vfs: VirtualFileStore = VirtualFileStore.new()
var _error_catalog: Dictionary = {}
var _tasks: Array[Dictionary] = []
var _current_task_index: int = 0
var _passed_tasks: Dictionary = {} # task_id: String -> bool
var _locale: String = "zh"
var _last_run_source: String = ""
var _last_diag: Dictionary = {}
var _highlighted_line: int = -1
var _data_loaded: bool = false
var _signals_connected: bool = false

# UI 节点引用
var _main_split: BoxContainer
var _code_edit: CodeEdit
var _symbol_bar: TouchSymbolBar
var _wizard_stage: WizardStage2D
var _console_list: ItemList
var _hospital_disease_lbl: Label
var _hospital_rx_lbl: Label
var _jump_line_btn: Button
var _status_lbl: Label
var _run_btn: Button
var _step_btn: Button
var _stop_btn: Button
var _lang_btn: Button
var _kb_avoidance: VirtualKeyboardAvoidance

func _ready() -> void:
	_ensure_initialized()
	_build_layout()
	_load_task(0)

func _ensure_initialized() -> void:
	_load_json_data()
	_connect_vm_signals()

func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED and _main_split != null:
		# 横屏左右分栏，竖屏上下分栏，严禁重建状态
		_main_split.vertical = (size.x < size.y)

func _process(_delta: float) -> void:
	if vm.state == PcRuntimeVM.State.RUNNING:
		vm.tick(4) # 观察节奏：每帧推进 4 步，不阻塞渲染且可被 <16ms 立即取消

func get_interaction_steps() -> Array[Dictionary]:
	return [
		{ "step_id": "pc_select_and_edit", "stage": "editor", "title_key": "pc.step.edit", "action_type": "edit_source_code", "mutates_state": true },
		{ "step_id": "pc_run_or_step", "stage": "vm", "title_key": "pc.step.run", "action_type": "execute_vm", "mutates_state": true },
		{ "step_id": "pc_fix_and_rerun", "stage": "vm", "title_key": "pc.step.fix_rerun", "action_type": "fix_and_verify_output", "mutates_state": true }
	]

func mount_module(context: Dictionary) -> void:
	super.mount_module(context)
	_ensure_initialized()
	_locale = String(context.get("lang", context.get("locale", "zh")))
	var i18n: Node = get_node_or_null("/root/I18nManager")
	if i18n != null and i18n.has_signal("language_changed") and not i18n.is_connected("language_changed", _on_host_language_changed):
		i18n.connect("language_changed", _on_host_language_changed)
	if _wizard_stage != null:
		_wizard_stage.reduce_motion = bool(context.get("reduce_motion", false))
	_refresh_localized_ui()

func _on_host_language_changed(lang_code: String) -> void:
	_locale = lang_code
	_refresh_localized_ui()

func dispatch_action(payload: ActionPayload) -> ActionResult:
	_ensure_initialized()
	# 旁路双重拦截（除 ModuleContainer 外本模块亦自卫拦截）
	if payload.action_id in [&"skip", &"force_complete", &"auto_solve", &"finish_by_quiz"]:
		bypass_blocked_count += 1
		return ActionResult.fail(&"BYPASS_FORBIDDEN", "pc.err.bypass", "禁止跳过或自动代写完成任务")

	match payload.action_id:
		&"select_task":
			var idx: int = int(payload.params.get("index", 0))
			_load_task(clampi(idx, 0, max(0, _tasks.size() - 1)))
			return ActionResult.success("pc.ok.task_loaded", "已载入起始模板（未修改不可通关）", true)
		&"edit_source_code":
			var new_src: String = String(payload.params.get("source", ""))
			var vres: VirtualFileStore.VfsResult = vfs.update_content(vfs.active_file_id, new_src)
			if not vres.ok:
				return ActionResult.fail(vres.error_code, "pc.err.vfs", "虚拟文件超出限制")
			if _code_edit != null and _code_edit.text != new_src:
				_code_edit.text = new_src
			state_changed.emit(get_state_snapshot())
			return ActionResult.success("pc.ok.edited", "源码已更新", true)
		&"run_program":
			return _action_run(false)
		&"step_program":
			return _action_step()
		&"stop_program":
			vm.cancel()
			return ActionResult.success("pc.ok.cancelled", "已立即停止运行", true)
		&"switch_locale":
			_locale = String(payload.params.get("locale", "en" if _locale == "zh" else "zh"))
			_refresh_localized_ui()
			return ActionResult.success("pc.ok.locale", "界面语言已切换（程序输出保持原样）", false)
		&"clear_console":
			if _console_list != null:
				_console_list.clear()
			return ActionResult.success("pc.ok.cleared", "已清空控制台输出（源码未删）", false)
		&"reset_module":
			reset_module()
			return ActionResult.success("pc.ok.reset", "模块已重置", true)

	return ActionResult.fail(&"UNKNOWN_ACTION", "pc.err.unknown_action", "未知动作")

func reset_module() -> void:
	vm.cancel()
	vfs.reset_to_defaults()
	_passed_tasks.clear()
	_last_run_source = ""
	_last_diag.clear()
	_clear_line_highlights()
	if _console_list != null:
		_console_list.clear()
	if _wizard_stage != null:
		_wizard_stage.clear_stage()
	_load_task(_current_task_index)
	completion_updated.emit(get_completion_snapshot())
	state_changed.emit(get_state_snapshot())

func unmount_module() -> void:
	vm.cancel()
	var i18n: Node = get_node_or_null("/root/I18nManager")
	if i18n != null and i18n.is_connected("language_changed", _on_host_language_changed):
		i18n.disconnect("language_changed", _on_host_language_changed)

func get_completion_snapshot() -> CompletionSnapshot:
	var snap := CompletionSnapshot.new()
	var steps: Array[StringName] = []
	var src: String = vfs.get_content(vfs.active_file_id)
	var starter: String = _get_current_starter()
	if src.strip_edges() != starter.strip_edges():
		steps.append(&"pc_select_and_edit")
	if not _last_run_source.is_empty():
		steps.append(&"pc_run_or_step")
	if _is_current_task_passed():
		steps.append(&"pc_fix_and_rerun")
	snap.completed_steps = steps
	snap.total_required_steps = 3
	snap.is_completed = (steps.size() == 3)
	snap.verified_by_sim_state = true
	snap.bypass_blocked_count = bypass_blocked_count
	return snap

func get_state_snapshot() -> Dictionary:
	return {
		"locale": _locale,
		"task_index": _current_task_index,
		"vfs": vfs.export_snapshot(),
		"passed_tasks": _passed_tasks.duplicate(),
		"output_lines": vm.output_lines.duplicate(),
		"vm_state": int(vm.state),
		"last_diag": _last_diag.duplicate(true)
	}

func restore_state_snapshot(snapshot: Dictionary) -> void:
	if snapshot.is_empty():
		return
	_locale = String(snapshot.get("locale", _locale))
	_current_task_index = int(snapshot.get("task_index", 0))
	if snapshot.has("vfs"):
		vfs.restore_snapshot(Dictionary(snapshot["vfs"]))
	if snapshot.has("passed_tasks"):
		_passed_tasks = Dictionary(snapshot["passed_tasks"]).duplicate()
	if _code_edit != null:
		_code_edit.text = vfs.get_content(vfs.active_file_id)
	_refresh_localized_ui()

static func check_task_passed(
	current_source: String,
	vm_status: PcRuntimeVM.State,
	actual_outputs: Array[String],
	expected: Array[String],
	starter: String
) -> bool:
	var user_modified: bool = current_source.strip_edges() != starter.strip_edges()
	var run_ok: bool = (vm_status == PcRuntimeVM.State.SUCCESS)
	var output_ok: bool = (actual_outputs == expected)
	return user_modified and run_ok and output_ok

func _action_run(start_paused: bool) -> ActionResult:
	if vm.state == PcRuntimeVM.State.RUNNING:
		return ActionResult.fail(&"ALREADY_RUNNING", "pc.err.already_running", "程序正在运行中")
	var src: String = _code_edit.text if _code_edit != null else vfs.get_content(vfs.active_file_id)
	vfs.update_content(vfs.active_file_id, src)
	_last_run_source = src
	_last_diag.clear()
	_clear_line_highlights()
	if _console_list != null:
		_console_list.clear()
	if _wizard_stage != null:
		_wizard_stage.clear_stage()

	var ok: bool = vm.prepare(src, start_paused)
	_update_toolbar_buttons()
	if not ok:
		return ActionResult.fail(StringName(String(vm.last_diag.get("code", "SYNTAX_ERROR"))), "pc.err.parse", "语法或限额错误")
	if start_paused:
		_highlight_line(vm.get_next_line(), Color(1.0, 0.91, 0.55, 0.38))
	return ActionResult.success("pc.ok.started", "开始执行", true)

func _action_step() -> ActionResult:
	if vm.state in [PcRuntimeVM.State.IDLE, PcRuntimeVM.State.SUCCESS, PcRuntimeVM.State.ERROR, PcRuntimeVM.State.CANCELLED]:
		var res: ActionResult = _action_run(true)
		if not res.ok:
			return res
	if vm.state == PcRuntimeVM.State.PAUSED:
		vm.step_once()
		_clear_line_highlights()
		if vm.state == PcRuntimeVM.State.PAUSED:
			_highlight_line(vm.get_next_line(), Color(1.0, 0.91, 0.55, 0.38))
		_update_toolbar_buttons()
		return ActionResult.success("pc.ok.stepped", "已执行单步", true)
	return ActionResult.fail(&"CANNOT_STEP", "pc.err.cannot_step", "当前状态不可单步")

func _on_vm_viz_event(evt: PcVizEvent) -> void:
	if _wizard_stage != null:
		_wizard_stage.apply_viz_event(evt, _locale)

func _on_vm_output_line(text_line: String) -> void:
	if _console_list != null:
		# 纯文本 ItemList，严禁翻译或富文本解析
		_console_list.add_item(text_line)

func _on_vm_finished(status: PcRuntimeVM.State, diag: Dictionary) -> void:
	_update_toolbar_buttons()
	if status == PcRuntimeVM.State.SUCCESS:
		var src: String = vfs.get_content(vfs.active_file_id)
		var task: Dictionary = _get_current_task()
		var expected: Array[String] = []
		for item: Variant in task.get("expected_outputs", []):
			expected.append(String(item))
		if check_task_passed(src, status, vm.output_lines, expected, _get_current_starter()):
			_passed_tasks[String(task.get("task_id", ""))] = true
			if _status_lbl != null:
				_status_lbl.text = "✅ 通关成功" if _locale == "zh" else "✅ Quest Passed"
		else:
			if _status_lbl != null:
				if src.strip_edges() == _get_current_starter().strip_edges():
					_status_lbl.text = "⚠️ 仅运行初始示例不可通关，请亲手修改代码" if _locale == "zh" else "⚠️ Starter code unmodified—edit before passing"
				else:
					_status_lbl.text = "ℹ️ 运行成功（输出尚未匹配任务目标）" if _locale == "zh" else "ℹ️ Run succeeded (output differs from goal)"
		completion_updated.emit(get_completion_snapshot())
	elif status == PcRuntimeVM.State.ERROR:
		_last_diag = diag.duplicate(true)
		_render_diagnostic(diag)
		completion_updated.emit(get_completion_snapshot())
	elif status == PcRuntimeVM.State.CANCELLED:
		if _status_lbl != null:
			_status_lbl.text = "⏹ 已由用户取消 (CANCELLED)" if _locale == "zh" else "⏹ Cancelled by user (CANCELLED)"

func _render_diagnostic(diag: Dictionary) -> void:
	var code: String = String(diag.get("code", "SYNTAX_ERROR"))
	var err_line: int = int(diag.get("line", 1))
	var err_col: int = int(diag.get("column", 1))
	var meta: Dictionary = Dictionary(diag.get("meta", {}))
	var tpl: Dictionary = Dictionary(_error_catalog.get(code, {}))
	var vars := {
		"line": str(err_line),
		"col": str(err_col),
		"name": String(meta.get("name", "")),
		"token": String(meta.get("token", "")),
		"op": String(meta.get("op", "")),
		"limit": str(meta.get("limit", "")),
		"actual": str(meta.get("actual", "")),
		"limit_ms": str(meta.get("limit_ms", "2000")),
		"max_lines": str(meta.get("max_lines", "1000")),
		"max_bytes": str(meta.get("max_bytes", "65536"))
	}
	var formal: String = _fmt_tpl(String(tpl.get("formal_" + _locale, code)), vars)
	var plain: String = _fmt_tpl(String(tpl.get("plain_" + _locale, formal)), vars)
	var disease: String = String(tpl.get("disease_" + _locale, code))
	var rx: String = _fmt_tpl(String(tpl.get("prescription_" + _locale, "")), vars)

	if _status_lbl != null:
		_status_lbl.text = "[%s] %s" % [code, formal]
	if _wizard_stage != null:
		_wizard_stage.show_wizard_plain_message(plain)
	if _hospital_disease_lbl != null:
		_hospital_disease_lbl.text = ("🏥 诊断病名: " if _locale == "zh" else "🏥 Diagnosis: ") + disease
	if _hospital_rx_lbl != null:
		_hospital_rx_lbl.text = rx
	if _jump_line_btn != null:
		_jump_line_btn.visible = err_line > 0
		_jump_line_btn.text = ("📍 跳到第 %d 行" % err_line) if _locale == "zh" else ("📍 Jump to Line %d" % err_line)
	_highlight_line(err_line, Color(0.95, 0.35, 0.35, 0.38))

static func _fmt_tpl(tpl: String, vars: Dictionary) -> String:
	var out: String = tpl
	for k: String in vars.keys():
		out = out.replace("{" + k + "}", String(vars[k]))
	return out

func _highlight_line(one_based_line: int, color: Color) -> void:
	if _code_edit == null or one_based_line <= 0:
		return
	var zero_idx: int = clampi(one_based_line - 1, 0, max(0, _code_edit.get_line_count() - 1))
	_code_edit.set_line_background_color(zero_idx, color)
	_highlighted_line = zero_idx

func _clear_line_highlights() -> void:
	if _code_edit != null and _highlighted_line >= 0 and _highlighted_line < _code_edit.get_line_count():
		_code_edit.set_line_background_color(_highlighted_line, Color(0, 0, 0, 0))
	_highlighted_line = -1

func _connect_vm_signals() -> void:
	if _signals_connected:
		return
	_signals_connected = true
	vm.viz_event_emitted.connect(_on_vm_viz_event)
	vm.output_line_added.connect(_on_vm_output_line)
	vm.execution_finished.connect(_on_vm_finished)

func _load_json_data() -> void:
	if _data_loaded:
		return
	_data_loaded = true
	if FileAccess.file_exists(ERROR_CATALOG_PATH):
		var txt: String = FileAccess.get_file_as_string(ERROR_CATALOG_PATH)
		var parsed: Variant = JSON.parse_string(txt)
		if typeof(parsed) == TYPE_DICTIONARY:
			_error_catalog = parsed
	if FileAccess.file_exists(TASKS_PATH):
		_tasks.clear()
		var t_txt: String = FileAccess.get_file_as_string(TASKS_PATH)
		var t_parsed: Variant = JSON.parse_string(t_txt)
		if typeof(t_parsed) == TYPE_DICTIONARY:
			for item: Variant in t_parsed.get("tasks", []):
				if typeof(item) == TYPE_DICTIONARY:
					_tasks.append(item)

func _get_current_task() -> Dictionary:
	if _tasks.is_empty():
		return {}
	return _tasks[_current_task_index]

func _get_current_starter() -> String:
	return String(_get_current_task().get("starter_template", ""))

func _is_current_task_passed() -> bool:
	var tid: String = String(_get_current_task().get("task_id", ""))
	return bool(_passed_tasks.get(tid, false))

func _load_task(idx: int) -> void:
	_current_task_index = idx
	var starter: String = _get_current_starter()
	if not starter.is_empty():
		vfs.update_content(vfs.active_file_id, starter)
		if _code_edit != null:
			_code_edit.text = starter

func _update_toolbar_buttons() -> void:
	if _run_btn == null:
		return
	var busy: bool = vm.state in [PcRuntimeVM.State.RUNNING, PcRuntimeVM.State.STEPPING]
	_run_btn.disabled = busy
	_stop_btn.disabled = not (vm.state in [PcRuntimeVM.State.RUNNING, PcRuntimeVM.State.PAUSED, PcRuntimeVM.State.STEPPING])

func _refresh_localized_ui() -> void:
	if _lang_btn != null:
		_lang_btn.text = "中 / EN (中)" if _locale == "zh" else "中 / EN (EN)"
	if not _last_diag.is_empty():
		_render_diagnostic(_last_diag)

func _build_layout() -> void:
	var safe := SafeAreaContainer.new()
	safe.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(safe)

	var root_vbox := VBoxContainer.new()
	root_vbox.add_theme_constant_override("separation", 8)
	safe.add_child(root_vbox)

	# 顶栏工具条（全按钮 >= 64x64）
	var toolbar := HBoxContainer.new()
	toolbar.custom_minimum_size = Vector2(0, 64)
	toolbar.add_theme_constant_override("separation", 12)
	root_vbox.add_child(toolbar)

	_run_btn = _make_btn("▶ 运行", func() -> void: dispatch_action(ActionPayload.new(&"run_program")))
	_step_btn = _make_btn("⏭ 单步", func() -> void: dispatch_action(ActionPayload.new(&"step_program")))
	_stop_btn = _make_btn("⏹ 停止", func() -> void: dispatch_action(ActionPayload.new(&"stop_program")))
	_lang_btn = _make_btn("中 / EN (中)", func() -> void: dispatch_action(ActionPayload.new(&"switch_locale")))
	var clr_btn: Button = _make_btn("清空输出", func() -> void: dispatch_action(ActionPayload.new(&"clear_console")))
	var rst_btn: Button = _make_btn("重置", func() -> void: dispatch_action(ActionPayload.new(&"reset_module")))
	for b: Button in [_run_btn, _step_btn, _stop_btn, _lang_btn, clr_btn, rst_btn]:
		toolbar.add_child(b)

	_status_lbl = Label.new()
	_status_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	toolbar.add_child(_status_lbl)

	_main_split = BoxContainer.new()
	_main_split.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_main_split.add_theme_constant_override("separation", 12)
	root_vbox.add_child(_main_split)

	var editor_col := VBoxContainer.new()
	editor_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	editor_col.size_flags_vertical = Control.SIZE_EXPAND_FILL
	editor_col.size_flags_stretch_ratio = 1.2
	_main_split.add_child(editor_col)

	_code_edit = CodeEdit.new()
	_code_edit.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_code_edit.gutters_draw_line_numbers = true
	_code_edit.highlight_current_line = true
	_code_edit.text_changed.connect(func() -> void:
		vfs.update_content(vfs.active_file_id, _code_edit.text)
	)
	editor_col.add_child(_code_edit)

	_symbol_bar = TouchSymbolBar.new()
	_symbol_bar.target_editor = _code_edit
	editor_col.add_child(_symbol_bar)

	var right_col := VBoxContainer.new()
	right_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right_col.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right_col.size_flags_stretch_ratio = 1.0
	_main_split.add_child(right_col)

	_wizard_stage = WizardStage2D.new()
	_wizard_stage.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right_col.add_child(_wizard_stage)

	var tabs := TabContainer.new()
	tabs.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right_col.add_child(tabs)

	_console_list = ItemList.new()
	_console_list.name = "控制台 Output"
	tabs.add_child(_console_list)

	var hospital_vbox := VBoxContainer.new()
	hospital_vbox.name = "错误医院 Hospital"
	tabs.add_child(hospital_vbox)

	_hospital_disease_lbl = Label.new()
	_hospital_disease_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hospital_vbox.add_child(_hospital_disease_lbl)

	_hospital_rx_lbl = Label.new()
	_hospital_rx_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hospital_vbox.add_child(_hospital_rx_lbl)

	_jump_line_btn = _make_btn("📍 跳到报错行", func() -> void:
		var ln: int = int(_last_diag.get("line", 1))
		_code_edit.set_caret_line(max(0, ln - 1))
		_code_edit.grab_focus()
	)
	_jump_line_btn.visible = false
	hospital_vbox.add_child(_jump_line_btn)

	_kb_avoidance = VirtualKeyboardAvoidance.new()
	_kb_avoidance.target_scroll_or_panel = root_vbox
	add_child(_kb_avoidance)

func _make_btn(label_txt: String, on_press: Callable) -> Button:
	var btn := Button.new()
	btn.text = label_txt
	btn.custom_minimum_size = Vector2(64, 64)
	btn.focus_mode = Control.FOCUS_ALL
	btn.pressed.connect(on_press)
	return btn
```

---

## 7. 6 条创意点子（D1/D2/T1–T4 + F2 引用）分期落位

> 严格对齐《电脑科普课程项目整理.md》归属清单：**共 6 条（D1、D2、T1、T2、T3、T4）+ F2 跨模块引用 1 条（不重复计入）**。

| 编号与名称 | 分期 | 本模块工程落地细节 | 状态与约束 |
| --- | --- | --- | --- |
| **D1｜伪代码魔法师** | **Phase 1（必做）** | `WizardStage2D` + `WizardBoxWidget`：《星露谷》风暖木工坊、小法师召唤变量木盒、搬运发光球动画、点击盒子看当前值与定义行、条件路标、循环法阵 | 运行展示层不扩执行能力；「列表＝大盒子」随 T3 放 Phase 2；代码区保持高对比等宽不可花哨 |
| **D2｜报错大白话** | **Phase 1（必做）** | `WizardPlainBubble` + `error_catalog.json` `plain_zh/en`：法师同屏气泡人话讲解 | 纯本地静态模板（不强制联网/不靠翻译 API），不可取代正式错误码与行列 |
| **T2｜单步执行** | **Phase 1（必做）** | `⏭ 单步` 按钮 + `PcRuntimeVM.PAUSED / STEPPING` + `CodeEdit` 当前行高亮 + 实时搬盒同步 | 复用 `MAX_EXEC_STEPS (10000)` 与 `MAX_WALL_TIME_MS (2000)`，运行中不自动步进 |
| **T4｜错误医院** | **Phase 1（必做）** | `ErrorHospitalPanel` + `error_catalog.json` `disease_zh/en` & `prescription_zh/en` + `跳到第 N 行` 按钮 | 只给文字建议与行号跳转，**严禁一键自动修复或改写代码** |
| **T1｜题库分级** | **Phase 1（4 道自编题）/ Phase 2（扩展）** | `data/t1_tasks.json` 内置 4 道原创等价魔法任务，挂 `check_task_passed` 防旁路校验 | **严禁**声称兼容 IGCSE / AP / A-Level；获得官方授权后再考虑真题改编 |
| **F2｜中英双语切换**（引用） | **Phase 1（必做）** | `switch_locale` 切换界面与 `error_catalog.json` 文案；错误码与行列不变 | **程序 `OUTPUT` 绝对原样输出，严禁翻译** |
| **T3｜数据结构魔法道具** | **Phase 2（先定语法后出道具）** | Phase 1 语法白名单不含数组/栈/队列/树；Phase 2 先在 `PcLexer/PcParser/PcRuntimeVM` 冻结 `ARRAY`/`STACK`/`QUEUE` 语法、越界/空栈错误码与容量限额，再于 `wizard_2d/` 渲染格子柜/叠盘子/排队通道/藤蔓 | 未确认语法前不得以教学道具扩充解释器能力 |

---

## 8. 施工里程碑、完整 Docker 单元测试代码与原生 iPadOS 验收

### 8.1 施工里程碑（M1–M5｜12 月 10 日前 Demo 冲刺排期）

| 里程碑 | 排期截止（Sprint 1） | 交付内容 | 门禁验证方式 |
| --- | --- | --- | --- |
| **M1 解释器内核** | **2026-12-06 上午** | `token.gd`、`lexer.gd`、`ast_node.gd`、`parser.gd`、`runtime_vm.gd`、`viz_event.gd`、`vfs.gd` | `test_pseudocode_engine.gd` 在 Docker Headless 全绿 |
| **M2 编辑器与控制台** | **2026-12-06 晚** | `dev_standalone.tscn`、`CodeEdit`、`TouchSymbolBar`、纯文本控制台、`error_catalog.json` 全 15 码 | 桌面运行、取消死循环、中英切换输出不翻译（Gate D1） |
| **M3 D1 舞台与 T2/T4** | **2026-12-07 下午** | `WizardStage2D`、`WizardBoxWidget`、单步高亮联动、`ErrorHospitalPanel` | 完整走通 3 分钟视频 `1:30–2:20` 所需交互流程 |
| **M4 T1 任务与防旁路** | **2026-12-07 晚** | `t1_tasks.json` 4 题 + `CourseModuleBase` 完整适配 + 全键盘焦点 | `test_pseudocode_stepping_and_cancel.gd` 与 `test_pseudocode_no_bypass.gd` 全绿（Gate D2） |
| **M5 联调与 iPad 实机** | **2026-12-08 联调<br>12-09 22:00 封版** | 接入 `03` `ModuleContainer`，macOS 编译直装 iPad 实机按 PC1–PC14 验收 | 留存实机型号、iPadOS 版本、触屏软键盘与键盘双路径录屏证据（**12-10 前交付**） |

> **Phase 2 扩展排期（2026-12-11 — 2026-12-20，Sprint 2）**：`T3 数据结构魔法道具`（先冻结数组/栈/队列/树语法与越界报错，再做格子柜/叠盘子道具动画）统一排入 Demo 后的 Sprint 2。

### 8.2 可直接落盘运行的 Docker Headless 自动化测试脚本（`res://tests/unit/pseudocode/`）

> 对齐 `05` 中 `res://tests/test_runner.gd` 约定：所有测试脚本 `extends RefCounted`，每个 `func test_xxx() -> bool:` 返回 `true` 通过、`false` 失败并调用 `push_error(...)`。

#### (1) `res://tests/unit/pseudocode/test_pseudocode_engine.gd`

```gdscript
# res://tests/unit/pseudocode/test_pseudocode_engine.gd
extends RefCounted

const BENCHMARK_SRC := """count <- 0
WHILE count < 3 DO
  OUTPUT count
  count <- count + 1
ENDWHILE
IF count = 3 THEN
  OUTPUT "完成"
ELSE
  OUTPUT "未完成"
ENDIF"""

func _run_sync(source: String) -> Dictionary:
	var vm := PcRuntimeVM.new()
	var ok: bool = vm.prepare(source, false)
	if ok:
		while vm.state == PcRuntimeVM.State.RUNNING:
			vm.tick(500)
	return {
		"state": vm.state,
		"outputs": vm.output_lines.duplicate(),
		"diag": vm.last_diag.duplicate(true),
		"steps": vm.step_count
	}

func _assert_eq(actual: Variant, expected: Variant, msg: String) -> bool:
	if actual != expected:
		push_error("%s | expected=%s actual=%s" % [msg, str(expected), str(actual)])
		return false
	return true

func test_benchmark_and_state_isolation() -> bool:
	var r1: Dictionary = _run_sync(BENCHMARK_SRC)
	if not _assert_eq(r1["state"], PcRuntimeVM.State.SUCCESS, "benchmark run 1 state"):
		return false
	if not _assert_eq(r1["outputs"], ["0", "1", "2", "完成"], "benchmark run 1 outputs"):
		return false
	# 第二次独立运行，验证变量与旧输出不泄漏
	var r2: Dictionary = _run_sync("OUTPUT \"ok\"")
	if not _assert_eq(r2["state"], PcRuntimeVM.State.SUCCESS, "run 2 state"):
		return false
	return _assert_eq(r2["outputs"], ["ok"], "run 2 must isolate previous outputs")

func test_precedence_comments_and_types() -> bool:
	var src := """# leading comment
OUTPUT 2 + 3 * 4
OUTPUT (2 + 3) * 4
OUTPUT "C# #not_comment"
OUTPUT 0 - 5
OUTPUT 1 < 2
IF 1 = 2 THEN
  OUTPUT "NO"
ENDIF"""
	var r: Dictionary = _run_sync(src)
	if not _assert_eq(r["state"], PcRuntimeVM.State.SUCCESS, "precedence state"):
		return false
	return _assert_eq(r["outputs"], ["14", "20", "C# #not_comment", "-5", "TRUE"], "precedence & bool output")

func test_semantic_and_syntax_errors() -> bool:
	var r_undef: Dictionary = _run_sync("OUTPUT missing")
	if not _assert_eq(r_undef["diag"].get("code", ""), "UNDEF_VAR", "missing var code"):
		return false
	if not _assert_eq(r_undef["diag"].get("line", 0), 1, "missing var line"):
		return false

	var r_endif: Dictionary = _run_sync("IF 1 = 1 THEN\n  OUTPUT 1")
	if not _assert_eq(r_endif["diag"].get("code", ""), "MISSING_ENDIF", "missing endif"):
		return false

	var r_unary: Dictionary = _run_sync("x <- -5")
	if not _assert_eq(r_unary["diag"].get("code", ""), "SYNTAX_ERROR", "no unary minus"):
		return false

	var r_ovf: Dictionary = _run_sync("x <- 1000000 * 2")
	if not _assert_eq(r_ovf["diag"].get("code", ""), "INT_OVERFLOW", "int overflow"):
		return false

	var r_mix: Dictionary = _run_sync("x <- \"a\" + \"b\"")
	return _assert_eq(r_mix["diag"].get("code", ""), "TYPE_MISMATCH", "no string concat")

func test_all_hard_limits_and_security_rejections() -> bool:
	# 1. SOURCE_LIMIT (>64 KiB)
	var huge: String = "a <- 1\n".repeat(12000)
	if not _assert_eq(_run_sync(huge)["diag"].get("code", ""), "SOURCE_LIMIT", "source limit"):
		return false

	# 2. STRING_LIMIT (>4096 Unicode chars)
	var long_str: String = "x <- \"" + "中".repeat(4097) + "\""
	if not _assert_eq(_run_sync(long_str)["diag"].get("code", ""), "STRING_LIMIT", "string limit"):
		return false

	# 3. STRUCTURE_LIMIT (>32 nested IF)
	var deep_if: String = "IF 1 = 1 THEN\n".repeat(33) + "OUTPUT 1\n" + "ENDIF\n".repeat(33)
	if not _assert_eq(_run_sync(deep_if)["diag"].get("code", ""), "STRUCTURE_LIMIT", "depth limit"):
		return false

	# 4. STEP_LIMIT (WHILE 1 = 1 DO empty loop)
	var inf_loop: String = "WHILE 1 = 1 DO\nENDWHILE"
	if not _assert_eq(_run_sync(inf_loop)["diag"].get("code", ""), "STEP_LIMIT", "step limit"):
		return false

	# 5. OUTPUT_LIMIT (>1000 lines)
	var spam_out: String = "i <- 0\nWHILE i < 1005 DO\n  OUTPUT i\n  i <- i + 1\nENDWHILE"
	var r_out: Dictionary = _run_sync(spam_out)
	if not _assert_eq(r_out["diag"].get("code", ""), "OUTPUT_LIMIT", "output limit"):
		return false
	if not _assert_eq(r_out["outputs"].size(), 1000, "output capped at 1000"):
		return false

	# 6. VFS_LIMIT (max 10 files)
	var vfs := VirtualFileStore.new()
	for idx: int in range(2, 11):
		if not vfs.create_file("f%d.pc" % idx, "OUTPUT 1").ok:
			push_error("VFS failed before 10th file")
			return false
	var r11: VirtualFileStore.VfsResult = vfs.create_file("f11.pc", "OUTPUT 1")
	if r11.ok or r11.error_code != &"VFS_LIMIT":
		push_error("11th VFS file should trigger VFS_LIMIT")
		return false

	# 7. 安全拒绝：非白名单语句与脚本文本绝不执行
	var r_imp: Dictionary = _run_sync("IMPORT os")
	if not _assert_eq(r_imp["diag"].get("code", ""), "UNSUPPORTED_FEATURE", "reject IMPORT"):
		return false
	var r_script: Dictionary = _run_sync("OUTPUT \"<script>alert(1)</script>\"")
	if not _assert_eq(r_script["outputs"], ["<script>alert(1)</script>"], "script printed as plain text"):
		return false
	return true
```

#### (2) `res://tests/unit/pseudocode/test_pseudocode_stepping_and_cancel.gd`

```gdscript
# res://tests/unit/pseudocode/test_pseudocode_stepping_and_cancel.gd
extends RefCounted

func test_single_step_lines_and_viz_events() -> bool:
	var src := """x <- 10
x <- x + 5
OUTPUT x"""
	var vm := PcRuntimeVM.new()
	var events: Array[StringName] = []
	vm.viz_event_emitted.connect(func(evt: PcVizEvent) -> void:
		events.append(evt.event_type)
	)
	if not vm.prepare(src, true):
		push_error("prepare paused failed")
		return false
	if vm.state != PcRuntimeVM.State.PAUSED or vm.get_next_line() != 1:
		push_error("initial next line must be 1")
		return false

	vm.step_once() # line 1: x <- 10
	if vm.last_executed_line != 1 or vm.get_next_line() != 2 or vm.env_vars.get("x") != 10:
		push_error("step 1 mismatch")
		return false

	vm.step_once() # line 2: x <- x + 5
	if vm.last_executed_line != 2 or vm.get_next_line() != 3 or vm.env_vars.get("x") != 15:
		push_error("step 2 mismatch")
		return false

	vm.step_once() # line 3: OUTPUT x
	if vm.state != PcRuntimeVM.State.SUCCESS or vm.output_lines != ["15"]:
		push_error("step 3 did not finish with 15")
		return false
	if events != [&"VAR_CREATE", &"VAR_ASSIGN", &"OUTPUT_EMIT"]:
		push_error("unexpected viz events: " + str(events))
		return false
	return true

func test_immediate_cancel_and_clean_rerun() -> bool:
	var vm := PcRuntimeVM.new()
	if not vm.prepare("WHILE 1 = 1 DO\nENDWHILE", false):
		return false
	vm.tick(10)
	if vm.state != PcRuntimeVM.State.RUNNING:
		push_error("expected RUNNING before cancel")
		return false
	var t0: int = Time.get_ticks_usec()
	vm.cancel()
	var dt_ms: float = float(Time.get_ticks_usec() - t0) / 1000.0
	if vm.state != PcRuntimeVM.State.CANCELLED:
		push_error("expected CANCELLED")
		return false
	if dt_ms >= 16.0:
		push_error("cancel took >= 16ms: " + str(dt_ms))
		return false

	# 取消后可干净重跑正常程序
	if not vm.prepare("OUTPUT 42", false):
		return false
	while vm.state == PcRuntimeVM.State.RUNNING:
		vm.tick(50)
	return vm.state == PcRuntimeVM.State.SUCCESS and vm.output_lines == ["42"]
```

#### (3) `res://tests/unit/pseudocode/test_pseudocode_no_bypass.gd`

```gdscript
# res://tests/unit/pseudocode/test_pseudocode_no_bypass.gd
extends RefCounted

func test_no_bypass_completion_formula() -> bool:
	var starter := "base <- 2\nbonus <- 3\ntotal <- base + bonus\nOUTPUT total\nOUTPUT \"WAIT\""
	var expected: Array[String] = ["14", "READY"]

	# 仅载入示例运行：即便输出偶然匹配也因 user_modified==false 绝不通关
	if PseudocodeRoot.check_task_passed(starter, PcRuntimeVM.State.SUCCESS, expected, expected, starter):
		push_error("unmodified starter must NEVER pass")
		return false

	# 修改代码但运行失败：不通关
	var fixed := "total <- 2 + 3 * 4\nOUTPUT total\nOUTPUT \"READY\""
	if PseudocodeRoot.check_task_passed(fixed, PcRuntimeVM.State.ERROR, expected, expected, starter):
		push_error("ERROR state must NEVER pass")
		return false

	# 修改代码 + SUCCESS + 输出一致：通关
	if not PseudocodeRoot.check_task_passed(fixed, PcRuntimeVM.State.SUCCESS, expected, expected, starter):
		push_error("modified + SUCCESS + matched output must pass")
		return false
	return true

func test_module_contract_and_error_catalog_completeness() -> bool:
	var root := PseudocodeRoot.new()
	# 1. 所有交互步骤均 mutates_state == true
	var steps: Array[Dictionary] = root.get_interaction_steps()
	if steps.is_empty():
		push_error("interaction steps empty")
		return false
	for s: Dictionary in steps:
		if not bool(s.get("mutates_state", false)):
			push_error("step missing mutates_state=true: " + str(s))
			return false

	# 2. 旁路动作必须被拦截
	for bypass_id: StringName in [&"skip", &"force_complete", &"auto_solve", &"finish_by_quiz"]:
		var res: ActionResult = root.dispatch_action(ActionPayload.new(bypass_id))
		if res.ok or res.error_code != &"BYPASS_FORBIDDEN":
			push_error("bypass not blocked: " + String(bypass_id))
			return false

	# 3. 校验 error_catalog.json 全部 15 个核心错误码 × 8 字段
	var required_codes: Array[String] = [
		"SOURCE_LIMIT", "STRING_LIMIT", "STRUCTURE_LIMIT", "STEP_LIMIT",
		"TIME_LIMIT", "OUTPUT_LIMIT", "VFS_LIMIT", "SYNTAX_ERROR",
		"UNEXPECTED_TOKEN", "TYPE_MISMATCH", "INT_OVERFLOW", "MISSING_ENDIF",
		"MISSING_ENDWHILE", "UNDEF_VAR", "UNSUPPORTED_FEATURE"
	]
	var required_fields: Array[String] = [
		"formal_zh", "formal_en", "plain_zh", "plain_en",
		"disease_zh", "disease_en", "prescription_zh", "prescription_en"
	]
	var txt: String = FileAccess.get_file_as_string("res://plugins/courses/pseudocode_wizard/data/error_catalog.json")
	var cat: Variant = JSON.parse_string(txt)
	if typeof(cat) != TYPE_DICTIONARY:
		push_error("error_catalog.json invalid JSON")
		return false
	for code: String in required_codes:
		if not cat.has(code):
			push_error("missing error code: " + code)
			return false
		var entry: Dictionary = cat[code]
		for f: String in required_fields:
			if String(entry.get(f, "")).strip_edges().is_empty():
				push_error("empty field %s in %s" % [f, code])
				return false
	root.free()
	return true
```

### 8.3 原生 iPadOS 实机与全键盘双路径验收脚本（PC1–PC14）

> **铁律**：拿不到 iPad 实机或未亲自操作走完前，实机项一律标注「**未验证**」，严禁用桌面窗口缩放冒充；**触屏路径（无外接键鼠）**与**全键盘路径（仅 `Tab` / 方向键 / `Enter` / `Space`）**必须分别记录、互不替代。

| 用例 | 实机/键盘操作步骤 | 通过判据 | 不通过 / 失败条件 | 当前状态 |
| --- | --- | --- | --- | --- |
| **PC1 示例运行** | 载入第 2.3 节基准代码，点击 `▶ 运行` | 控制台依次输出 `0`、`1`、`2`、`完成`；小法师召唤 `count` 盒；重跑结果一致且旧变量不残留 | 输出缺失、乱码或第二次运行残留旧输出 | 未验证 |
| **PC2 未赋值错误** | 改为 `OUTPUT missing` 运行，看 D2/T4 后改回 `OUTPUT 1` 重跑 | 错误码 `UNDEF_VAR`、第 1 行定位、病名与药方可见；重跑成功输出 `1` 且旧错误清除 | 无行号定位、错误污染输出行或改对后仍残留旧错 | 未验证 |
| **PC3 语法错误** | 删除 `ENDIF` 运行，点错误医院 `📍 跳到第 N 行`，补齐重跑 | 报 `MISSING_ENDIF`；点击跳转光标定位准确且**绝未自动改代码**；补齐后成功 | 出现自动修复按钮或未报错直接执行半截块 | 未验证 |
| **PC4 立即取消** | 输入 `WHILE 1 = 1 DO` / `ENDWHILE` 并运行，运行中点 `⏹ 停止` | `<16ms` 停止，状态显 `CANCELLED`，界面恢复可编辑可再跑 | 卡死主线程、伪装成成功或无法再次运行 | 未验证 |
| **PC5 七项上限** | 分别触发步数（死循环）、输出（>1000 行）、输入（>64KB）、嵌套（33 层） | 返回对应固定错误码（`STEP_LIMIT`/`OUTPUT_LIMIT`/`SOURCE_LIMIT`/`STRUCTURE_LIMIT`），App 不闪退 | 闪退、无错误码或无法重置恢复 | 未验证 |
| **PC6 中英切换** | 制造同一错误分别在中文与英文界面运行 | 错误码与行列号一致，界面/大白话/药方切换语言，**程序 `OUTPUT` 中文原样不翻译** | 切换后 `OUTPUT` 被翻译或错误码改变 | 未验证 |
| **PC7 虚拟文件** | 新建、切换、编辑多个虚拟文件；尝试创建第 11 个文件 | 会话内容各自保留；第 11 个被 `VFS_LIMIT` 拒绝且不丢失已有文件 | 覆盖已有文件或允许写盘到真实目录 | 未验证 |
| **PC8 全键盘路径** | **仅用键盘**（无鼠标触屏）完成选任务、编辑、运行、单步、停止、切语言、点盒子看详情 | 全程 `Tab` 焦点可见、次序合理，所有操作可完成 | 焦点丢失或某按钮只能触屏/鼠标点击 | 未验证 |
| **PC9 安全红线** | 输入 `IMPORT os`、`OUTPUT "<script>"` | 前者被 `UNSUPPORTED_FEATURE` 拦截，后者作纯文本显示，无进程/联网/弹窗执行 | 启动任何外部命令或解析 HTML/脚本 | 未验证 |
| **PC10 清空与重置** | 运行中看按钮禁用态；点 `清空输出`；点 `重置` | `清空输出` 只清控制台不删源码；`重置` 恢复起始模板与清通关标记 | 清空误删代码或重置后仍保留通关状态 | 未验证 |
| **PC11 iPad 实机触屏与旋转** | **iPad 实机（无键鼠）**横竖屏各一次：点编辑器呼软键盘、输入、单步、错误医院、旋转屏幕 | 软键盘不遮挡当前行与运行/单步/停止栏；旋转后源码、输出与 `WizardStage2D` 盒体零丢失 | 软键盘遮挡按钮、SafeArea 遮挡或旋转丢代码 | 未验证 |
| **PC12 触控热区与符号条** | 用 `TouchSymbolBar` 插入 `<-`、`<>` 等符号；实测所有按钮物理热区 | 所有按钮 `>= 44×44 pt`、间距充足；符号条**只插字符不补全整行** | 热区过小、误触或符号条自动生成答案代码 | 未验证 |
| **PC13 防旁路判定** | 只载入 T1 任务模板点一次运行；再亲手改对代码运行 | 只点运行显示未改写提示且**无通关标记**；改对运行 `SUCCESS` 且输出匹配才通关 | 载入示例即通关或存在跳过/一键答案入口 | 未验证 |
| **PC14 卡通化与无障碍** | 在设置开启「减弱动效 + 全局静音 + 高对比皮肤」，完整单步跑通一题 | 代码区保持等宽高对比；小法师搬盒虽无动画仍靠图标+文字清晰呈现并可通关 | 关闭动画/音效导致卡死或看不清代码 | 未验证 |
