class_name PseudoErrors
extends RefCounted

## Bilingual (zh / en) diagnostic builder for the Cambridge 0478 / 9618 pseudocode engine.

const _TEMPLATES: Dictionary = {
	"SOURCE_LIMIT": {
		"zh_msg": "源代码体积超过安全上限（64 KiB）",
		"zh_hint": "请精简代码或拆分不必要的注释与长文本后再试。",
		"en_msg": "Source code exceeds the safety limit (64 KiB).",
		"en_hint": "Shorten the program or remove unnecessary comments and long text."
	},
	"STRING_LIMIT": {
		"zh_msg": "字符串字面量长度超过安全上限（4096 个字符）",
		"zh_hint": "请缩短单个字符串长度，或将其拆分为多条 OUTPUT。",
		"en_msg": "String literal exceeds the safety limit (4096 characters).",
		"en_hint": "Shorten the string literal or split it across multiple OUTPUT statements."
	},
	"UNTERMINATED_STRING": {
		"zh_msg": "字符串缺少结束双引号 \"",
		"zh_hint": "请在字符串末尾补上成对的双引号 \"。",
		"en_msg": "Unterminated string literal: missing closing '\"'.",
		"en_hint": "Add a matching double quote '\"' at the end of the string."
	},
	"INVALID_CHAR_LITERAL": {
		"zh_msg": "字符字面量格式无效（%s）",
		"zh_hint": "单引号 '...' 仅用于单个字符（如 'A'）；多字符文本请使用双引号 \"...\"。",
		"en_msg": "Invalid CHAR literal (%s).",
		"en_hint": "Single quotes '...' hold exactly one character (e.g. 'A'); use double quotes \"...\" for strings."
	},
	"UNEXPECTED_CHAR": {
		"zh_msg": "无法识别的字符：%s",
		"zh_hint": "请检查是否误输入了全角标点、分号 ';' 或不支持的符号。",
		"en_msg": "Unexpected character: %s",
		"en_hint": "Check for stray punctuation, semicolons ';', or unsupported symbols."
	},
	"LOWERCASE_KEYWORD": {
		"zh_msg": "关键字 '%s' 请使用全大写写法",
		"zh_hint": "剑桥伪代码关键字必须全大写，例如将 '%s' 改为 '%s'。",
		"en_msg": "Keyword '%s' must be written in UPPERCASE.",
		"en_hint": "Cambridge pseudocode keywords are uppercase: change '%s' to '%s'."
	},
	"INVALID_NUMBER": {
		"zh_msg": "数字格式无效：%s",
		"zh_hint": "整数写作 42，小数写作 3.14。",
		"en_msg": "Invalid numeric literal: %s",
		"en_hint": "Write integers like 42 and real numbers like 3.14."
	},
	"STRUCTURE_LIMIT": {
		"zh_msg": "程序结构复杂度或嵌套深度超出安全上限（%s）",
		"zh_hint": "请减少语句嵌套层数或拆分过长的程序。",
		"en_msg": "Program structure or nesting depth exceeds the safety limit (%s).",
		"en_hint": "Reduce nesting depth or split overly large programs."
	},
	"UNEXPECTED_TOKEN": {
		"zh_msg": "意外的词法单元：%s",
		"zh_hint": "请检查该行语法是否完整，关键字与运算符拼写是否正确。",
		"en_msg": "Unexpected token: %s",
		"en_hint": "Check the statement syntax, keywords, and operators on this line."
	},
	"EXPECTED_TOKEN": {
		"zh_msg": "语法不完整，此处期望 %s",
		"zh_hint": "请补全缺失的关键字、括号、冒号或逗号。",
		"en_msg": "Expected %s here.",
		"en_hint": "Add the missing keyword, bracket, colon, or comma."
	},
	"ASSIGN_HINT": {
		"zh_msg": "赋值请使用 '<-' 或 '←'，而不是 '='",
		"zh_hint": "剑桥伪代码中使用 '<-'（或 '←'）给变量赋值，'=' 仅用于比较或 9618 常量。",
		"en_msg": "Use '<-' or '←' for assignment instead of '='.",
		"en_hint": "Cambridge pseudocode uses '<-' (or '←') for assignment; '=' is for comparison or 9618 constants."
	},
	"SYLLABUS_CONSTANT_OP": {
		"zh_msg": "当前课纲的 CONSTANT 声明运算符不匹配：%s",
		"zh_hint": "IGCSE 0478 使用 'CONSTANT 名称 <- 值'（或 '←'）；A-Level 9618 使用 'CONSTANT 名称 = 值'。",
		"en_msg": "CONSTANT operator mismatch for current syllabus: %s",
		"en_hint": "IGCSE 0478 uses 'CONSTANT Name <- value' (or '←'); A-Level 9618 uses 'CONSTANT Name = value'."
	},
	"STRAY_ELSE": {
		"zh_msg": "孤立的 ELSE：缺少对应的 IF ... THEN",
		"zh_hint": "请确认 ELSE 前方存在尚未闭合的 IF ... THEN 语句。",
		"en_msg": "Stray ELSE without a matching IF ... THEN.",
		"en_hint": "Ensure there is an open IF ... THEN statement before this ELSE."
	},
	"UNMATCHED_ENDIF": {
		"zh_msg": "未配对的 ENDIF（或 IF 缺少 ENDIF）",
		"zh_hint": "每个 IF ... THEN 都必须有且仅有一个对应的 ENDIF。",
		"en_msg": "Unmatched ENDIF (or IF missing ENDIF).",
		"en_hint": "Every IF ... THEN block must be closed by exactly one ENDIF."
	},
	"UNMATCHED_ENDWHILE": {
		"zh_msg": "未配对的 ENDWHILE（或 WHILE 缺少 ENDWHILE）",
		"zh_hint": "每个 WHILE 循环都必须由一个 ENDWHILE 结束。",
		"en_msg": "Unmatched ENDWHILE (or WHILE missing ENDWHILE).",
		"en_hint": "Every WHILE loop must be closed by one ENDWHILE."
	},
	"UNMATCHED_NEXT": {
		"zh_msg": "未配对的 NEXT（或 FOR 缺少 NEXT）",
		"zh_hint": "每个 FOR 循环都必须以 'NEXT 循环变量' 结束。",
		"en_msg": "Unmatched NEXT (or FOR missing NEXT).",
		"en_hint": "Every FOR loop must end with 'NEXT <variable>'."
	},
	"NEXT_VAR_MISMATCH": {
		"zh_msg": "NEXT 后的变量名与 FOR 循环变量不一致：%s",
		"zh_hint": "请将 NEXT 后的变量名改为与对应 FOR 语句相同的标识符。",
		"en_msg": "NEXT variable does not match the FOR loop variable: %s",
		"en_hint": "Change the variable after NEXT to match the FOR loop variable."
	},
	"UNMATCHED_UNTIL": {
		"zh_msg": "未配对的 UNTIL（或 REPEAT 缺少 UNTIL）",
		"zh_hint": "每个 REPEAT 循环都必须以 'UNTIL <条件>' 结束。",
		"en_msg": "Unmatched UNTIL (or REPEAT missing UNTIL).",
		"en_hint": "Every REPEAT loop must end with 'UNTIL <condition>'."
	},
	"UNMATCHED_ENDCASE": {
		"zh_msg": "未配对的 ENDCASE / OTHERWISE（或 CASE 缺少 ENDCASE）",
		"zh_hint": "CASE OF ... 结构必须以 ENDCASE 结束，OTHERWISE 只能写在 CASE 内部。",
		"en_msg": "Unmatched ENDCASE / OTHERWISE (or CASE missing ENDCASE).",
		"en_hint": "CASE OF ... must close with ENDCASE, and OTHERWISE is only valid inside CASE."
	},
	"UNMATCHED_ENDPROCEDURE": {
		"zh_msg": "未配对的 ENDPROCEDURE（或 PROCEDURE 缺少 ENDPROCEDURE）",
		"zh_hint": "每个 PROCEDURE 定义都必须以 ENDPROCEDURE 结束。",
		"en_msg": "Unmatched ENDPROCEDURE (or PROCEDURE missing ENDPROCEDURE).",
		"en_hint": "Every PROCEDURE definition must end with ENDPROCEDURE."
	},
	"UNMATCHED_ENDFUNCTION": {
		"zh_msg": "未配对的 ENDFUNCTION（或 FUNCTION 缺少 ENDFUNCTION）",
		"zh_hint": "每个 FUNCTION 定义都必须以 ENDFUNCTION 结束。",
		"en_msg": "Unmatched ENDFUNCTION (or FUNCTION missing ENDFUNCTION).",
		"en_hint": "Every FUNCTION definition must end with ENDFUNCTION."
	},
	"CALL_REQUIRED": {
		"zh_msg": "A-Level 9618 模式下调用过程必须使用 CALL：%s",
		"zh_hint": "请在过程名前加上 CALL 关键字，例如 'CALL %s(...)'。",
		"en_msg": "A-Level 9618 requires CALL to invoke a procedure: %s",
		"en_hint": "Prefix the procedure call with CALL, e.g. 'CALL %s(...)'."
	},
	"RETURN_OUTSIDE_FUNC": {
		"zh_msg": "RETURN 只能写在 FUNCTION 内部",
		"zh_hint": "过程 PROCEDURE 不使用 RETURN 返回值，请改用 FUNCTION ... RETURNS ...",
		"en_msg": "RETURN is only allowed inside a FUNCTION.",
		"en_hint": "PROCEDURE does not return a value; use FUNCTION ... RETURNS ... instead."
	},
	"DUPLICATE_DECL": {
		"zh_msg": "标识符在当前作用域重复声明：%s",
		"zh_hint": "请更换变量、常量或子程序名称，避免重复定义。",
		"en_msg": "Duplicate declaration in current scope: %s",
		"en_hint": "Choose a distinct name for each variable, constant, or subprogram."
	},
	"UNDEFINED_VAR": {
		"zh_msg": "未定义的变量或常量：%s",
		"zh_hint": "请先使用 DECLARE 声明或先用 '<-' 赋值再读取（9618 模式要求必须先 DECLARE）。",
		"en_msg": "Undefined variable or constant: %s",
		"en_hint": "Declare the variable with DECLARE or assign it with '<-' before reading (9618 requires DECLARE)."
	},
	"UNDEFINED_SUBPROGRAM": {
		"zh_msg": "未定义的过程或函数：%s",
		"zh_hint": "请检查子程序名称拼写（区分大小写）及参数个数是否正确。",
		"en_msg": "Undefined procedure or function: %s",
		"en_hint": "Check the subprogram spelling and ensure it is defined."
	},
	"CONSTANT_REASSIGN": {
		"zh_msg": "不允许修改常量 '%s' 的值",
		"zh_hint": "CONSTANT 一经定义便不可更改；如需修改请改用 DECLARE 变量。",
		"en_msg": "Cannot reassign CONSTANT '%s'.",
		"en_hint": "Constants are read-only; use DECLARE if the value needs to change."
	},
	"TYPE_MISMATCH": {
		"zh_msg": "类型不匹配：%s",
		"zh_hint": "请检查变量声明类型与表达式结果是否一致（如 INTEGER、REAL、STRING、CHAR、BOOLEAN）。",
		"en_msg": "Type mismatch: %s",
		"en_hint": "Check that operand and variable types match (INTEGER, REAL, STRING, CHAR, BOOLEAN)."
	},
	"STRING_PLUS_HINT": {
		"zh_msg": "字符串或字符不能使用 '+' 拼接：%s",
		"zh_hint": "剑桥伪代码使用 '&' 拼接字符串，例如 \"Hello \" & \"World\"。",
		"en_msg": "Cannot use '+' on strings or chars: %s",
		"en_hint": "Use '&' to concatenate strings in Cambridge pseudocode, e.g. \"Hello \" & \"World\"."
	},
	"DIV_ZERO": {
		"zh_msg": "发生除零错误（%s）",
		"zh_hint": "在执行 '/'、DIV 或 MOD 前，请确保除数不为 0。",
		"en_msg": "Division by zero (%s).",
		"en_hint": "Ensure the divisor is non-zero before '/', DIV, or MOD."
	},
	"ARRAY_LIMIT": {
		"zh_msg": "数组元素总数超过安全上限（最多 4096 个元素：%s）",
		"zh_hint": "请缩小数组上下界范围，避免占用过多内存。",
		"en_msg": "Array element count exceeds safety limit (max 4096: %s).",
		"en_hint": "Use smaller array bounds to stay within the 4096-element sandbox limit."
	},
	"ARRAY_BOUNDS": {
		"zh_msg": "数组下标越界或范围无效：%s",
		"zh_hint": "请核对数组声明的上下界 [下界:上界]，确保下标处于合法范围内。",
		"en_msg": "Array index out of bounds or invalid range: %s",
		"en_hint": "Check the declared [lower:upper] bounds and keep indices within range."
	},
	"ARRAY_DIM_MISMATCH": {
		"zh_msg": "数组维数不匹配：%s",
		"zh_hint": "一维数组使用 arr[i]，二维数组使用 grid[r, c]。",
		"en_msg": "Array dimension mismatch: %s",
		"en_hint": "Use arr[i] for 1D arrays and grid[r, c] for 2D arrays."
	},
	"NOT_AN_ARRAY": {
		"zh_msg": "'%s' 不是数组，不能使用下标 '[...]'",
		"zh_hint": "请先用 'DECLARE 名称 : ARRAY[1:N] OF 类型' 声明为数组。",
		"en_msg": "'%s' is not an array and cannot be indexed with '[...]'.",
		"en_hint": "Declare it first with 'DECLARE Name : ARRAY[1:N] OF TYPE'."
	},
	"INVALID_STEP": {
		"zh_msg": "FOR 循环的 STEP 步长不能为 0",
		"zh_hint": "请使用非零整数/实数步长，例如 STEP 1 或 STEP -1。",
		"en_msg": "FOR loop STEP cannot be 0.",
		"en_hint": "Use a non-zero step such as STEP 1 or STEP -1."
	},
	"ARG_COUNT_MISMATCH": {
		"zh_msg": "调用参数个数不匹配：%s",
		"zh_hint": "请核对过程或函数定义中的参数个数。",
		"en_msg": "Argument count mismatch: %s",
		"en_hint": "Check the number of parameters expected by this procedure or function."
	},
	"BYREF_NOT_LVALUE": {
		"zh_msg": "BYREF 参数必须传入变量或数组元素：%s",
		"zh_hint": "按引用传递的参数不能传入字面量（如 5）或复合表达式（如 x + 1）。",
		"en_msg": "BYREF argument must be a variable or array element: %s",
		"en_hint": "Do not pass literals or expressions (like x + 1) to a BYREF parameter."
	},
	"MISSING_RETURN": {
		"zh_msg": "函数 '%s' 结束前未执行 RETURN 返回值",
		"zh_hint": "请在 FUNCTION 内部通过 RETURN <表达式> 返回符合 RETURNS 类型的结果。",
		"en_msg": "FUNCTION '%s' finished without executing RETURN.",
		"en_hint": "Return a value inside the FUNCTION using 'RETURN <expression>'."
	},
	"CALL_ON_FUNCTION": {
		"zh_msg": "'%s' 是 FUNCTION（函数），不能用 CALL 当作过程调用",
		"zh_hint": "函数应出现在赋值或表达式中，例如 'ans <- %s(...)'。",
		"en_msg": "'%s' is a FUNCTION and cannot be invoked with CALL.",
		"en_hint": "Use functions inside expressions or assignments, e.g. 'ans <- %s(...)'."
	},
	"PROC_IN_EXPR": {
		"zh_msg": "'%s' 是 PROCEDURE（过程），没有返回值，不能用于表达式",
		"zh_hint": "请使用 'CALL %s(...)' 单独调用过程。",
		"en_msg": "'%s' is a PROCEDURE and has no return value for expressions.",
		"en_hint": "Call procedures as statements with 'CALL %s(...)'."
	},
	"FILE_NOT_OPEN": {
		"zh_msg": "虚拟文件尚未打开：%s",
		"zh_hint": "读写或关闭文件前，请先执行 OPENFILE \"%s\" FOR READ|WRITE|APPEND。",
		"en_msg": "Virtual file is not open: %s",
		"en_hint": "Call OPENFILE before reading, writing, checking EOF, or closing the file."
	},
	"FILE_MODE_ERROR": {
		"zh_msg": "虚拟文件打开模式不允许当前操作：%s",
		"zh_hint": "READFILE / EOF 需要 FOR READ；WRITEFILE 需要 FOR WRITE 或 FOR APPEND。",
		"en_msg": "Virtual file mode does not allow this operation: %s",
		"en_hint": "Use FOR READ for READFILE/EOF, and FOR WRITE or FOR APPEND for WRITEFILE."
	},
	"FILE_NOT_FOUND": {
		"zh_msg": "虚拟文件不存在：%s",
		"zh_hint": "请在左侧工作区或 Virtual Files 面板先创建该文件，或改用 FOR WRITE 新建。",
		"en_msg": "Virtual file not found: %s",
		"en_hint": "Create the file in your workspace / Virtual Files panel first, or open with FOR WRITE."
	},
	"FILE_ALREADY_OPEN": {
		"zh_msg": "虚拟文件已处于打开状态：%s",
		"zh_hint": "重新打开前请先调用 CLOSEFILE 关闭文件。",
		"en_msg": "Virtual file is already open: %s",
		"en_hint": "Call CLOSEFILE before opening the same file again."
	},
	"FILE_EOF": {
		"zh_msg": "已到达虚拟文件末尾，无法继续 READFILE：%s",
		"zh_hint": "请用 WHILE NOT EOF(\"...\") DO 控制读取循环。",
		"en_msg": "Reached end of virtual file during READFILE: %s",
		"en_hint": "Guard reads with 'WHILE NOT EOF(\"...\")'."
	},
	"FILE_SIZE_LIMIT": {
		"zh_msg": "写入会使虚拟文件超过 64 KiB：%s",
		"zh_hint": "请减少写入内容，或把数据分到多个虚拟文件。",
		"en_msg": "Writing would exceed the 64 KiB limit for virtual file: %s",
		"en_hint": "Write less data or split it across virtual files."
	},
	"FILE_COUNT_LIMIT": {
		"zh_msg": "虚拟文件数量或同时打开的文件数超过上限（%s 个）",
		"zh_hint": "请减少创建的文件，或先关闭不再使用的文件。",
		"en_msg": "Virtual files or simultaneously open files exceeded the limit (%s).",
		"en_hint": "Create fewer files or close files you no longer need."
	},
	"INVALID_CONVERSION": {
		"zh_msg": "无法将文本转换为数字：%s",
		"zh_hint": "使用 STRING_TO_NUM 前可用 IS_NUM(s) 先判断字符串是否为合法数字。",
		"en_msg": "Cannot convert string to number: %s",
		"en_hint": "Ensure the string represents a valid number (check with IS_NUM first)."
	},
	"INDEX_OUT_OF_RANGE": {
		"zh_msg": "字符串函数索引或长度越界：%s",
		"zh_hint": "注意 SUBSTRING 与 MID 为 1-based 下标（从 1 开始），且长度不能超出字符串结尾。",
		"en_msg": "String function index or length out of range: %s",
		"en_hint": "SUBSTRING and MID are 1-based; ensure start >= 1 and length stays inside the string."
	},
	"STEP_LIMIT": {
		"zh_msg": "运行步数超过安全上限（%s 步）",
		"zh_hint": "可能存在死循环，请检查 WHILE / REPEAT / FOR 的终止条件。",
		"en_msg": "Execution exceeded the step safety limit (%s steps).",
		"en_hint": "Check WHILE / REPEAT / FOR exit conditions for an infinite loop."
	},
	"TIME_LIMIT": {
		"zh_msg": "运行耗时超过安全上限（%s ms）",
		"zh_hint": "请简化循环或减少嵌套计算次数。",
		"en_msg": "Execution exceeded the wall-clock time limit (%s ms).",
		"en_hint": "Reduce loop iterations or simplify heavy computations."
	},
	"STACK_LIMIT": {
		"zh_msg": "子程序调用栈深度超过安全上限（%s 层）",
		"zh_hint": "请检查递归函数/过程是否缺少正确的基准终止条件。",
		"en_msg": "Call stack depth exceeded the safety limit (%s frames).",
		"en_hint": "Check recursive FUNCTION / PROCEDURE calls for a missing base case."
	},
	"OUTPUT_LIMIT": {
		"zh_msg": "输出行数或字节数超出安全上限（最多 1000 行 / 64 KiB），已截断",
		"zh_hint": "请避免在死循环中持续调用 OUTPUT。",
		"en_msg": "Output exceeded safety limit (1000 lines / 64 KiB) and was truncated.",
		"en_hint": "Avoid calling OUTPUT inside an unbounded loop."
	},
	"STRING_SIZE_LIMIT": {
		"zh_msg": "拼接结果超过字符串大小上限（64 KiB）",
		"zh_hint": "请缩短文本，或分开处理多个字符串。",
		"en_msg": "Concatenation would exceed the 64 KiB string size limit.",
		"en_hint": "Use shorter text or process multiple strings separately."
	},
	"INPUT_REQUIRED": {
		"zh_msg": "程序执行到 INPUT '%s'，但没有提供输入数据",
		"zh_hint": "请在控制台内联输入框填写数据，或预先传入 inputs 队列。",
		"en_msg": "Program reached INPUT '%s' with no input provided.",
		"en_hint": "Enter a value in the inline console input bar or supply inputs before running."
	},
	"SYNTAX_ERROR": {
		"zh_msg": "语法错误：%s",
		"zh_hint": "请检查该行伪代码是否符合剑桥 0478 / 9618 规范。",
		"en_msg": "Syntax error: %s",
		"en_hint": "Check that this line follows Cambridge 0478 / 9618 pseudocode syntax."
	},
	"RUNTIME_ERROR": {
		"zh_msg": "运行时错误：%s",
		"zh_hint": "请检查变量值与操作是否合法。",
		"en_msg": "Runtime error: %s",
		"en_hint": "Verify variable values and operations on this line."
	}
}


static func make(code: String, locale: String, line: int, column: int, detail: String = "") -> Dictionary:
	var safe_line: int = maxi(1, line)
	var safe_col: int = maxi(1, column)
	var is_en: bool = locale.to_lower() == "en"
	var entry_var: Variant = _TEMPLATES.get(code, _TEMPLATES["RUNTIME_ERROR"])
	var entry: Dictionary = entry_var if entry_var is Dictionary else {}

	var msg_tpl: String = str(entry.get("en_msg" if is_en else "zh_msg", code))
	var hint_tpl: String = str(entry.get("en_hint" if is_en else "zh_hint", ""))

	var message: String = _apply_detail(msg_tpl, detail)
	var hint: String = _apply_hint(code, hint_tpl, detail)

	return {
		"code": code,
		"line": safe_line,
		"column": safe_col,
		"message": message,
		"hint": hint
	}


static func format_short(err: Dictionary, locale: String) -> String:
	if err.is_empty():
		return ""
	var is_en: bool = locale.to_lower() == "en"
	var line: int = maxi(1, int(err.get("line", 1)))
	var col: int = maxi(1, int(err.get("column", 1)))
	var code: String = str(err.get("code", ""))
	var msg: String = str(err.get("message", ""))
	if is_en:
		if code != "":
			return "Line %d, Col %d [%s]: %s" % [line, col, code, msg]
		return "Line %d, Col %d: %s" % [line, col, msg]
	if code != "":
		return "第 %d 行第 %d 列 [%s]：%s" % [line, col, code, msg]
	return "第 %d 行第 %d 列：%s" % [line, col, msg]


static func _apply_detail(tpl: String, detail: String) -> String:
	var count: int = tpl.count("%s")
	if count <= 0:
		return tpl
	if count == 1:
		return tpl % detail
	var args: Array[String] = []
	for i in range(count):
		args.append(detail)
	return tpl % args


static func _apply_hint(code: String, tpl: String, detail: String) -> String:
	var count: int = tpl.count("%s")
	if count <= 0:
		return tpl
	if code == "LOWERCASE_KEYWORD" and count == 2:
		return tpl % [detail, detail.to_upper()]
	var args: Array[String] = []
	for i in range(count):
		args.append(detail)
	return tpl % args
