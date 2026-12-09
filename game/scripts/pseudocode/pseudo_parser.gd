class_name PseudoParser
extends RefCounted

## Clean-room recursive descent parser for Cambridge IGCSE 0478 (2026-2028) & A-Level 9618 (2027-2029).

const _Errors = preload("res://scripts/pseudocode/pseudo_errors.gd")
const _Lexer = preload("res://scripts/pseudocode/pseudo_lexer.gd")

const MAX_AST_NODES := 10000
const MAX_NESTING_DEPTH := 32

const _SCALAR_TYPES: Dictionary = {
	"INTEGER": true,
	"REAL": true,
	"CHAR": true,
	"STRING": true,
	"BOOLEAN": true,
	"DATE": true
}

const _TOP_STOPS: Array[String] = []
const _IF_STOPS: Array[String] = ["ELSE", "ENDIF"]
const _ELSE_STOPS: Array[String] = ["ENDIF"]
const _WHILE_STOPS: Array[String] = ["ENDWHILE"]
const _FOR_STOPS: Array[String] = ["NEXT"]
const _REPEAT_STOPS: Array[String] = ["UNTIL"]
const _PROC_STOPS: Array[String] = ["ENDPROCEDURE"]
const _FUNC_STOPS: Array[String] = ["ENDFUNCTION"]

var _tokens: Array[Dictionary] = []
var _pos: int = 0
var _syllabus: String = "igcse_0478"
var _locale: String = "zh"
var _node_count: int = 0
var _depth: int = 0
var _func_depth: int = 0
var _error: Dictionary = {}


static func parse(tokens: Array[Dictionary], syllabus: String = "igcse_0478", locale: String = "zh") -> Dictionary:
	var parser := PseudoParser.new()
	parser._tokens = tokens
	parser._pos = 0
	parser._syllabus = syllabus if (syllabus == "igcse_0478" or syllabus == "alevel_9618") else "igcse_0478"
	parser._locale = locale
	parser._node_count = 0
	parser._depth = 0
	parser._func_depth = 0
	parser._error = {}

	var ast: Array[Dictionary] = parser._parse_block(_TOP_STOPS, true)
	if not parser._error.is_empty():
		return {
			"ok": false,
			"ast": [],
			"node_count": parser._node_count,
			"error": parser._error
		}
	return {
		"ok": true,
		"ast": ast,
		"node_count": parser._node_count,
		"error": {}
	}


func _has_error() -> bool:
	return not _error.is_empty()


func _fail(code: String, line: int, col: int, detail: String = "") -> Dictionary:
	if _error.is_empty():
		_error = _Errors.make(code, _locale, line, col, detail)
	return {}


func _make_node(kind: String, line: int, col: int, fields: Dictionary = {}) -> Dictionary:
	_node_count += 1
	if _node_count > MAX_AST_NODES:
		return _fail("STRUCTURE_LIMIT", line, col, "MAX_AST_NODES=%d" % MAX_AST_NODES)
	var node: Dictionary = fields.duplicate()
	node["kind"] = kind
	node["line"] = line
	node["col"] = col
	return node


func _enter_depth(line: int, col: int) -> bool:
	_depth += 1
	if _depth > MAX_NESTING_DEPTH:
		_fail("STRUCTURE_LIMIT", line, col, "MAX_NESTING_DEPTH=%d" % MAX_NESTING_DEPTH)
		return false
	return true


func _leave_depth() -> void:
	_depth = maxi(0, _depth - 1)


func _cur() -> Dictionary:
	if _pos < _tokens.size():
		return _tokens[_pos]
	if _tokens.size() > 0:
		return _tokens[_tokens.size() - 1]
	return {"type": "EOF", "value": "", "line": 1, "col": 1}


func _peek(offset: int = 1) -> Dictionary:
	var idx: int = _pos + offset
	if idx >= 0 and idx < _tokens.size():
		return _tokens[idx]
	if _tokens.size() > 0:
		return _tokens[_tokens.size() - 1]
	return {"type": "EOF", "value": "", "line": 1, "col": 1}


func _advance() -> Dictionary:
	var tok: Dictionary = _cur()
	if _pos < _tokens.size() - 1:
		_pos += 1
	elif _pos < _tokens.size() and str(tok.get("type", "")) != "EOF":
		_pos += 1
	return tok


func _skip_newlines() -> void:
	while str(_cur().get("type", "")) == "NEWLINE":
		_advance()


func _is_type(tok: Dictionary, t: String) -> bool:
	return str(tok.get("type", "")) == t


func _is_kw(tok: Dictionary, kw: String) -> bool:
	return str(tok.get("type", "")) == "KEYWORD" and str(tok.get("value", "")) == kw


func _is_op(tok: Dictionary, op: String) -> bool:
	return str(tok.get("type", "")) == "OP" and str(tok.get("value", "")) == op


func _expect_type(t: String, expected_label: String) -> Dictionary:
	var tok: Dictionary = _cur()
	if _is_type(tok, t):
		return _advance()
	return _fail("EXPECTED_TOKEN", int(tok.get("line", 1)), int(tok.get("col", 1)), expected_label)


func _expect_kw(kw: String) -> Dictionary:
	var tok: Dictionary = _cur()
	if _is_kw(tok, kw):
		return _advance()
	if _is_type(tok, "IDENT") and str(tok.get("value", "")).to_upper() == kw:
		return _fail("LOWERCASE_KEYWORD", int(tok.get("line", 1)), int(tok.get("col", 1)), str(tok.get("value", "")))
	return _fail("EXPECTED_TOKEN", int(tok.get("line", 1)), int(tok.get("col", 1)), kw)


func _expect_stmt_end(stop_keywords: Array[String]) -> void:
	var tok: Dictionary = _cur()
	var t: String = str(tok.get("type", ""))
	if t == "NEWLINE" or t == "EOF":
		if t == "NEWLINE":
			_advance()
		return
	if t == "KEYWORD" and stop_keywords.has(str(tok.get("value", ""))):
		return
	if t == "IDENT":
		var up: String = str(tok.get("value", "")).to_upper()
		if _Lexer.KEYWORDS.has(up) or up == "TRUE" or up == "FALSE":
			_fail("LOWERCASE_KEYWORD", int(tok.get("line", 1)), int(tok.get("col", 1)), str(tok.get("value", "")))
			return
	_fail("UNEXPECTED_TOKEN", int(tok.get("line", 1)), int(tok.get("col", 1)), str(tok.get("value", "")))


func _parse_block(stop_keywords: Array[String], is_top_level: bool) -> Array[Dictionary]:
	var stmts: Array[Dictionary] = []
	while not _has_error():
		_skip_newlines()
		var tok: Dictionary = _cur()
		var t: String = str(tok.get("type", ""))
		if t == "EOF":
			break
		if t == "KEYWORD":
			var kw: String = str(tok.get("value", ""))
			if stop_keywords.has(kw):
				break
			var stray_code: String = _stray_keyword_error(kw)
			if stray_code != "":
				_fail(stray_code, int(tok.get("line", 1)), int(tok.get("col", 1)), kw)
				break
		var stmt_list: Array[Dictionary] = _parse_statement(stop_keywords, is_top_level)
		if _has_error():
			break
		for s in stmt_list:
			stmts.append(s)
	return stmts


func _stray_keyword_error(kw: String) -> String:
	match kw:
		"ELSE":
			return "STRAY_ELSE"
		"ENDIF":
			return "UNMATCHED_ENDIF"
		"ENDWHILE":
			return "UNMATCHED_ENDWHILE"
		"NEXT":
			return "UNMATCHED_NEXT"
		"UNTIL":
			return "UNMATCHED_UNTIL"
		"ENDCASE", "OTHERWISE":
			return "UNMATCHED_ENDCASE"
		"ENDPROCEDURE":
			return "UNMATCHED_ENDPROCEDURE"
		"ENDFUNCTION":
			return "UNMATCHED_ENDFUNCTION"
		_:
			return ""


func _parse_statement(stop_keywords: Array[String], is_top_level: bool) -> Array[Dictionary]:
	var tok: Dictionary = _cur()
	var t: String = str(tok.get("type", ""))
	var line: int = int(tok.get("line", 1))
	var col: int = int(tok.get("col", 1))

	if t == "KEYWORD":
		var kw: String = str(tok.get("value", ""))
		match kw:
			"DECLARE":
				return _parse_declare(stop_keywords)
			"CONSTANT":
				return [_parse_constant(stop_keywords)]
			"INPUT":
				return [_parse_input(stop_keywords)]
			"OUTPUT":
				return [_parse_output(stop_keywords)]
			"IF":
				return [_parse_if()]
			"CASE":
				return [_parse_case()]
			"FOR":
				return [_parse_for()]
			"WHILE":
				return [_parse_while()]
			"REPEAT":
				return [_parse_repeat()]
			"PROCEDURE":
				if not is_top_level:
					_fail("UNEXPECTED_TOKEN", line, col, "PROCEDURE")
					return []
				return [_parse_procedure()]
			"CALL":
				return [_parse_call_stmt(stop_keywords)]
			"FUNCTION":
				if not is_top_level:
					_fail("UNEXPECTED_TOKEN", line, col, "FUNCTION")
					return []
				return [_parse_function()]
			"RETURN":
				return [_parse_return(stop_keywords)]
			"OPENFILE":
				return [_parse_openfile(stop_keywords)]
			"READFILE":
				return [_parse_readfile(stop_keywords)]
			"WRITEFILE":
				return [_parse_writefile(stop_keywords)]
			"CLOSEFILE":
				return [_parse_closefile(stop_keywords)]
			_:
				_fail("UNEXPECTED_TOKEN", line, col, kw)
				return []

	if t == "IDENT":
		var word: String = str(tok.get("value", ""))
		var nxt: Dictionary = _peek(1)
		if _is_type(nxt, "ASSIGN") or _is_type(nxt, "LBRACKET"):
			return [_parse_assign(stop_keywords)]
		if _is_op(nxt, "="):
			_fail("ASSIGN_HINT", int(nxt.get("line", line)), int(nxt.get("col", col)))
			return []
		if _is_type(nxt, "LPAREN"):
			if _syllabus == "alevel_9618":
				_fail("CALL_REQUIRED", line, col, word)
				return []
			return [_parse_bare_proc_call(stop_keywords)]
		var up: String = word.to_upper()
		if _Lexer.KEYWORDS.has(up):
			_fail("LOWERCASE_KEYWORD", line, col, word)
			return []
		_fail("UNEXPECTED_TOKEN", line, col, word)
		return []

	_fail("UNEXPECTED_TOKEN", line, col, str(tok.get("value", t)))
	return []


func _parse_declare(stop_keywords: Array[String]) -> Array[Dictionary]:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))

	var names: Array[Dictionary] = []
	var first_id: Dictionary = _expect_type("IDENT", "identifier")
	if _has_error():
		return []
	names.append(first_id)
	while _is_type(_cur(), "COMMA"):
		_advance()
		var next_id: Dictionary = _expect_type("IDENT", "identifier")
		if _has_error():
			return []
		names.append(next_id)

	_expect_type("COLON", "':'")
	if _has_error():
		return []

	var type_info: Dictionary = _parse_type_spec()
	if _has_error():
		return []
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return []

	var out: Array[Dictionary] = []
	for id_tok in names:
		var node: Dictionary = _make_node("declare", int(id_tok.get("line", line)), int(id_tok.get("col", col)), {
			"name": str(id_tok.get("value", "")),
			"data_type": str(type_info.get("data_type", "INTEGER")),
			"is_array": bool(type_info.get("is_array", false)),
			"bounds": type_info.get("bounds", [])
		})
		if _has_error():
			return []
		out.append(node)
	return out


func _parse_type_spec() -> Dictionary:
	var tok: Dictionary = _cur()
	var line: int = int(tok.get("line", 1))
	var col: int = int(tok.get("col", 1))
	if _is_kw(tok, "ARRAY"):
		_advance()
		var bounds: Array = []
		if _is_type(_cur(), "LBRACKET"):
			_advance()
			var l1: Dictionary = _parse_expr()
			if _has_error():
				return {}
			_expect_type("COLON", "':'")
			if _has_error():
				return {}
			var u1: Dictionary = _parse_expr()
			if _has_error():
				return {}
			bounds.append([l1, u1])
			if _is_type(_cur(), "COMMA"):
				_advance()
				var l2: Dictionary = _parse_expr()
				if _has_error():
					return {}
				_expect_type("COLON", "':'")
				if _has_error():
					return {}
				var u2: Dictionary = _parse_expr()
				if _has_error():
					return {}
				bounds.append([l2, u2])
			_expect_type("RBRACKET", "']'")
			if _has_error():
				return {}
		_expect_kw("OF")
		if _has_error():
			return {}
		var elem_type: String = _parse_scalar_type()
		if _has_error():
			return {}
		return {"is_array": true, "data_type": elem_type, "bounds": bounds}

	var scalar_type: String = _parse_scalar_type()
	if _has_error():
		return {}
	return {"is_array": false, "data_type": scalar_type, "bounds": [], "line": line, "col": col}


func _parse_scalar_type() -> String:
	var tok: Dictionary = _cur()
	var line: int = int(tok.get("line", 1))
	var col: int = int(tok.get("col", 1))
	if _is_type(tok, "KEYWORD"):
		var kw: String = str(tok.get("value", ""))
		if _SCALAR_TYPES.has(kw):
			_advance()
			return kw
	if _is_type(tok, "IDENT") and _SCALAR_TYPES.has(str(tok.get("value", "")).to_upper()):
		_fail("LOWERCASE_KEYWORD", line, col, str(tok.get("value", "")))
		return ""
	_fail("EXPECTED_TOKEN", line, col, "INTEGER | REAL | CHAR | STRING | BOOLEAN | DATE")
	return ""


func _parse_constant(stop_keywords: Array[String]) -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	var id_tok: Dictionary = _expect_type("IDENT", "identifier")
	if _has_error():
		return {}

	var op_tok: Dictionary = _cur()
	var op_line: int = int(op_tok.get("line", line))
	var op_col: int = int(op_tok.get("col", col))
	if _syllabus == "alevel_9618":
		if _is_type(op_tok, "ASSIGN"):
			return _fail("SYLLABUS_CONSTANT_OP", op_line, op_col, str(op_tok.get("value", "<-")))
		if not _is_op(op_tok, "="):
			return _fail("EXPECTED_TOKEN", op_line, op_col, "'='")
		_advance()
	else:
		if _is_op(op_tok, "="):
			return _fail("SYLLABUS_CONSTANT_OP", op_line, op_col, "=")
		if not _is_type(op_tok, "ASSIGN"):
			return _fail("EXPECTED_TOKEN", op_line, op_col, "'<-' / '←'")
		_advance()

	var expr: Dictionary = _parse_expr()
	if _has_error():
		return {}
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("constant", line, col, {
		"name": str(id_tok.get("value", "")),
		"expr": expr
	})


func _parse_lvalue() -> Dictionary:
	var id_tok: Dictionary = _expect_type("IDENT", "identifier")
	if _has_error():
		return {}
	var line: int = int(id_tok.get("line", 1))
	var col: int = int(id_tok.get("col", 1))
	var name: String = str(id_tok.get("value", ""))
	if _is_type(_cur(), "LBRACKET"):
		_advance()
		var indices: Array[Dictionary] = []
		var idx1: Dictionary = _parse_expr()
		if _has_error():
			return {}
		indices.append(idx1)
		while _is_type(_cur(), "COMMA"):
			_advance()
			var idxn: Dictionary = _parse_expr()
			if _has_error():
				return {}
			indices.append(idxn)
		_expect_type("RBRACKET", "']'")
		if _has_error():
			return {}
		return _make_node("index", line, col, {"name": name, "indices": indices})
	return _make_node("var", line, col, {"name": name})


func _parse_assign(stop_keywords: Array[String]) -> Dictionary:
	var target: Dictionary = _parse_lvalue()
	if _has_error():
		return {}
	var line: int = int(target.get("line", 1))
	var col: int = int(target.get("col", 1))
	var op_tok: Dictionary = _cur()
	if _is_op(op_tok, "="):
		return _fail("ASSIGN_HINT", int(op_tok.get("line", line)), int(op_tok.get("col", col)))
	_expect_type("ASSIGN", "'<-' / '←'")
	if _has_error():
		return {}
	var expr: Dictionary = _parse_expr()
	if _has_error():
		return {}
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("assign", line, col, {"target": target, "expr": expr})


func _parse_input(stop_keywords: Array[String]) -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	var target: Dictionary = _parse_lvalue()
	if _has_error():
		return {}
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("input", line, col, {"target": target})


func _parse_output(stop_keywords: Array[String]) -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	var exprs: Array[Dictionary] = []
	var first_expr: Dictionary = _parse_expr()
	if _has_error():
		return {}
	exprs.append(first_expr)
	while _is_type(_cur(), "COMMA"):
		_advance()
		var next_expr: Dictionary = _parse_expr()
		if _has_error():
			return {}
		exprs.append(next_expr)
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("output", line, col, {"exprs": exprs})


func _parse_if() -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	if not _enter_depth(line, col):
		return {}

	var cond: Dictionary = _parse_expr()
	if _has_error():
		_leave_depth()
		return {}
	_expect_kw("THEN")
	if _has_error():
		_leave_depth()
		return {}
	if _is_type(_cur(), "NEWLINE"):
		_advance()

	var then_body: Array[Dictionary] = _parse_block(_IF_STOPS, false)
	if _has_error():
		_leave_depth()
		return {}

	var else_body: Array[Dictionary] = []
	if _is_kw(_cur(), "ELSE"):
		_advance()
		if _is_type(_cur(), "NEWLINE"):
			_advance()
		else_body = _parse_block(_ELSE_STOPS, false)
		if _has_error():
			_leave_depth()
			return {}

	if not _is_kw(_cur(), "ENDIF"):
		_leave_depth()
		return _fail("UNMATCHED_ENDIF", line, col)
	_advance()
	_expect_stmt_end(_TOP_STOPS)
	_leave_depth()
	if _has_error():
		return {}

	return _make_node("if", line, col, {
		"cond": cond,
		"then_body": then_body,
		"else_body": else_body
	})


func _parse_case() -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	if not _enter_depth(line, col):
		return {}

	_expect_kw("OF")
	if _has_error():
		_leave_depth()
		return {}
	var expr: Dictionary = _parse_expr()
	if _has_error():
		_leave_depth()
		return {}
	_expect_stmt_end(_TOP_STOPS)
	if _has_error():
		_leave_depth()
		return {}

	var arms: Array[Dictionary] = []
	var otherwise_body: Array[Dictionary] = []

	while not _has_error():
		_skip_newlines()
		var tok: Dictionary = _cur()
		if _is_type(tok, "EOF"):
			_leave_depth()
			return _fail("UNMATCHED_ENDCASE", line, col)
		if _is_kw(tok, "ENDCASE") or _is_kw(tok, "OTHERWISE"):
			break

		var arm_line: int = int(tok.get("line", line))
		var arm_col: int = int(tok.get("col", col))
		var matchers: Array[Dictionary] = []
		while true:
			var low_expr: Dictionary = _parse_expr()
			if _has_error():
				_leave_depth()
				return {}
			if _is_kw(_cur(), "TO"):
				_advance()
				var high_expr: Dictionary = _parse_expr()
				if _has_error():
					_leave_depth()
					return {}
				matchers.append({"kind": "range", "low": low_expr, "high": high_expr})
			else:
				matchers.append({"kind": "value", "expr": low_expr})
			if _is_type(_cur(), "COMMA"):
				_advance()
			else:
				break

		_expect_type("COLON", "':'")
		if _has_error():
			_leave_depth()
			return {}

		var arm_body: Array[Dictionary] = _parse_case_arm_body(line, col)
		if _has_error():
			_leave_depth()
			return {}
		arms.append({
			"matchers": matchers,
			"body": arm_body,
			"line": arm_line,
			"col": arm_col
		})

	if _is_kw(_cur(), "OTHERWISE"):
		_advance()
		if _is_type(_cur(), "COLON"):
			_advance()
		otherwise_body = _parse_case_arm_body(line, col)
		if _has_error():
			_leave_depth()
			return {}

	if not _is_kw(_cur(), "ENDCASE"):
		_leave_depth()
		return _fail("UNMATCHED_ENDCASE", line, col)
	_advance()
	_expect_stmt_end(_TOP_STOPS)
	_leave_depth()
	if _has_error():
		return {}

	return _make_node("case", line, col, {
		"expr": expr,
		"arms": arms,
		"otherwise_body": otherwise_body
	})


func _parse_case_arm_body(case_line: int, case_col: int) -> Array[Dictionary]:
	var body: Array[Dictionary] = []
	var case_stops: Array[String] = ["OTHERWISE", "ENDCASE"]
	while not _has_error():
		if _is_type(_cur(), "NEWLINE"):
			_skip_newlines()
			if _is_type(_cur(), "EOF"):
				_fail("UNMATCHED_ENDCASE", case_line, case_col)
				return []
			if _is_kw(_cur(), "ENDCASE") or _is_kw(_cur(), "OTHERWISE"):
				break
			if _looks_like_case_label():
				break
		elif _is_type(_cur(), "EOF"):
			_fail("UNMATCHED_ENDCASE", case_line, case_col)
			return []
		elif _is_kw(_cur(), "ENDCASE") or _is_kw(_cur(), "OTHERWISE"):
			break

		var stmts: Array[Dictionary] = _parse_statement(case_stops, false)
		if _has_error():
			return []
		for s in stmts:
			body.append(s)
		# After one statement on the label line (or block), next iteration checks NEWLINE / label
		if not _is_type(_cur(), "NEWLINE") and not _is_kw(_cur(), "ENDCASE") and not _is_kw(_cur(), "OTHERWISE"):
			# _parse_statement already consumed trailing NEWLINE via _expect_stmt_end!
			if _is_type(_cur(), "EOF"):
				_fail("UNMATCHED_ENDCASE", case_line, case_col)
				return []
			if _looks_like_case_label():
				break
	return body


func _looks_like_case_label() -> bool:
	var tok: Dictionary = _cur()
	if _is_kw(tok, "DECLARE") or _is_kw(tok, "CONSTANT") or _is_kw(tok, "IF") or _is_kw(tok, "FOR") or _is_kw(tok, "WHILE") or _is_kw(tok, "REPEAT") or _is_kw(tok, "CASE") or _is_kw(tok, "OUTPUT") or _is_kw(tok, "INPUT") or _is_kw(tok, "CALL") or _is_kw(tok, "RETURN") or _is_kw(tok, "OPENFILE") or _is_kw(tok, "READFILE") or _is_kw(tok, "WRITEFILE") or _is_kw(tok, "CLOSEFILE"):
		return false
	var idx: int = _pos
	var paren_d: int = 0
	var bracket_d: int = 0
	while idx < _tokens.size():
		var t_tok: Dictionary = _tokens[idx]
		var tt: String = str(t_tok.get("type", ""))
		if tt == "NEWLINE" or tt == "EOF":
			return false
		if tt == "LPAREN":
			paren_d += 1
		elif tt == "RPAREN":
			paren_d = maxi(0, paren_d - 1)
		elif tt == "LBRACKET":
			bracket_d += 1
		elif tt == "RBRACKET":
			bracket_d = maxi(0, bracket_d - 1)
		elif tt == "COLON" and paren_d == 0 and bracket_d == 0:
			return true
		idx += 1
	return false


func _parse_for() -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	if not _enter_depth(line, col):
		return {}

	var id_tok: Dictionary = _expect_type("IDENT", "loop variable")
	if _has_error():
		_leave_depth()
		return {}
	var var_name: String = str(id_tok.get("value", ""))

	if _is_op(_cur(), "="):
		_leave_depth()
		return _fail("ASSIGN_HINT", int(_cur().get("line", line)), int(_cur().get("col", col)))
	_expect_type("ASSIGN", "'<-' / '←'")
	if _has_error():
		_leave_depth()
		return {}

	var start_expr: Dictionary = _parse_expr()
	if _has_error():
		_leave_depth()
		return {}
	_expect_kw("TO")
	if _has_error():
		_leave_depth()
		return {}
	var end_expr: Dictionary = _parse_expr()
	if _has_error():
		_leave_depth()
		return {}

	var step_expr: Dictionary = {}
	if _is_kw(_cur(), "STEP"):
		_advance()
		step_expr = _parse_expr()
		if _has_error():
			_leave_depth()
			return {}

	if _is_type(_cur(), "NEWLINE"):
		_advance()

	var body: Array[Dictionary] = _parse_block(_FOR_STOPS, false)
	if _has_error():
		_leave_depth()
		return {}

	if not _is_kw(_cur(), "NEXT"):
		_leave_depth()
		return _fail("UNMATCHED_NEXT", line, col)
	_advance()

	var next_id: Dictionary = _expect_type("IDENT", "loop variable '%s'" % var_name)
	if _has_error():
		_leave_depth()
		return {}
	var next_name: String = str(next_id.get("value", ""))
	if next_name != var_name:
		_leave_depth()
		return _fail("NEXT_VAR_MISMATCH", int(next_id.get("line", line)), int(next_id.get("col", col)), "%s != %s" % [next_name, var_name])

	_expect_stmt_end(_TOP_STOPS)
	_leave_depth()
	if _has_error():
		return {}

	return _make_node("for", line, col, {
		"var": var_name,
		"start": start_expr,
		"end": end_expr,
		"step": step_expr,
		"body": body
	})


func _parse_while() -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	if not _enter_depth(line, col):
		return {}

	var cond: Dictionary = _parse_expr()
	if _has_error():
		_leave_depth()
		return {}
	if _is_kw(_cur(), "DO"):
		_advance()
	if _is_type(_cur(), "NEWLINE"):
		_advance()

	var body: Array[Dictionary] = _parse_block(_WHILE_STOPS, false)
	if _has_error():
		_leave_depth()
		return {}

	if not _is_kw(_cur(), "ENDWHILE"):
		_leave_depth()
		return _fail("UNMATCHED_ENDWHILE", line, col)
	_advance()
	_expect_stmt_end(_TOP_STOPS)
	_leave_depth()
	if _has_error():
		return {}

	return _make_node("while", line, col, {
		"cond": cond,
		"body": body
	})


func _parse_repeat() -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	if not _enter_depth(line, col):
		return {}

	if _is_type(_cur(), "NEWLINE"):
		_advance()

	var body: Array[Dictionary] = _parse_block(_REPEAT_STOPS, false)
	if _has_error():
		_leave_depth()
		return {}

	if not _is_kw(_cur(), "UNTIL"):
		_leave_depth()
		return _fail("UNMATCHED_UNTIL", line, col)
	_advance()

	var cond: Dictionary = _parse_expr()
	if _has_error():
		_leave_depth()
		return {}
	_expect_stmt_end(_TOP_STOPS)
	_leave_depth()
	if _has_error():
		return {}

	return _make_node("repeat", line, col, {
		"body": body,
		"cond": cond
	})


func _parse_param_list() -> Array[Dictionary]:
	var params: Array[Dictionary] = []
	if not _is_type(_cur(), "LPAREN"):
		return params
	_advance()
	if _is_type(_cur(), "RPAREN"):
		_advance()
		return params

	while true:
		var mode: String = "BYVAL"
		if _is_kw(_cur(), "BYVAL"):
			mode = "BYVAL"
			_advance()
		elif _is_kw(_cur(), "BYREF"):
			mode = "BYREF"
			_advance()

		var pnames: Array[Dictionary] = []
		var first_p: Dictionary = _expect_type("IDENT", "parameter name")
		if _has_error():
			return []
		pnames.append(first_p)
		while _is_type(_cur(), "COMMA"):
			_advance()
			var next_p: Dictionary = _expect_type("IDENT", "parameter name")
			if _has_error():
				return []
			pnames.append(next_p)

		_expect_type("COLON", "':'")
		if _has_error():
			return []
		var tspec: Dictionary = _parse_type_spec()
		if _has_error():
			return []

		for pt in pnames:
			params.append({
				"name": str(pt.get("value", "")),
				"mode": mode,
				"type": tspec
			})

		if _is_type(_cur(), "COMMA"):
			_advance()
		else:
			break

	_expect_type("RPAREN", "')'")
	if _has_error():
		return []
	return params


func _parse_procedure() -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	if not _enter_depth(line, col):
		return {}

	var id_tok: Dictionary = _expect_type("IDENT", "procedure name")
	if _has_error():
		_leave_depth()
		return {}
	var proc_name: String = str(id_tok.get("value", ""))

	var params: Array[Dictionary] = _parse_param_list()
	if _has_error():
		_leave_depth()
		return {}
	_expect_stmt_end(_TOP_STOPS)
	if _has_error():
		_leave_depth()
		return {}

	var body: Array[Dictionary] = _parse_block(_PROC_STOPS, false)
	if _has_error():
		_leave_depth()
		return {}

	if not _is_kw(_cur(), "ENDPROCEDURE"):
		_leave_depth()
		return _fail("UNMATCHED_ENDPROCEDURE", line, col)
	_advance()
	_expect_stmt_end(_TOP_STOPS)
	_leave_depth()
	if _has_error():
		return {}

	return _make_node("procedure", line, col, {
		"name": proc_name,
		"params": params,
		"body": body
	})


func _parse_call_stmt(stop_keywords: Array[String]) -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	var id_tok: Dictionary = _expect_type("IDENT", "procedure name")
	if _has_error():
		return {}
	var proc_name: String = str(id_tok.get("value", ""))
	var args: Array[Dictionary] = []
	if _is_type(_cur(), "LPAREN"):
		args = _parse_arg_list()
		if _has_error():
			return {}
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("call", line, col, {
		"name": proc_name,
		"args": args
	})


func _parse_bare_proc_call(stop_keywords: Array[String]) -> Dictionary:
	var id_tok: Dictionary = _advance()
	var line: int = int(id_tok.get("line", 1))
	var col: int = int(id_tok.get("col", 1))
	var proc_name: String = str(id_tok.get("value", ""))
	var args: Array[Dictionary] = _parse_arg_list()
	if _has_error():
		return {}
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("call", line, col, {
		"name": proc_name,
		"args": args
	})


func _parse_function() -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	if not _enter_depth(line, col):
		return {}

	var id_tok: Dictionary = _expect_type("IDENT", "function name")
	if _has_error():
		_leave_depth()
		return {}
	var func_name: String = str(id_tok.get("value", ""))

	var params: Array[Dictionary] = _parse_param_list()
	if _has_error():
		_leave_depth()
		return {}

	_expect_kw("RETURNS")
	if _has_error():
		_leave_depth()
		return {}
	var ret_type: String = _parse_scalar_type()
	if _has_error():
		_leave_depth()
		return {}
	_expect_stmt_end(_TOP_STOPS)
	if _has_error():
		_leave_depth()
		return {}

	_func_depth += 1
	var body: Array[Dictionary] = _parse_block(_FUNC_STOPS, false)
	_func_depth -= 1
	if _has_error():
		_leave_depth()
		return {}

	if not _is_kw(_cur(), "ENDFUNCTION"):
		_leave_depth()
		return _fail("UNMATCHED_ENDFUNCTION", line, col)
	_advance()
	_expect_stmt_end(_TOP_STOPS)
	_leave_depth()
	if _has_error():
		return {}

	return _make_node("function", line, col, {
		"name": func_name,
		"params": params,
		"return_type": ret_type,
		"body": body
	})


func _parse_return(stop_keywords: Array[String]) -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	if _func_depth <= 0:
		return _fail("RETURN_OUTSIDE_FUNC", line, col)
	var expr: Dictionary = _parse_expr()
	if _has_error():
		return {}
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("return", line, col, {"expr": expr})


func _parse_openfile(stop_keywords: Array[String]) -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	var filename: Dictionary = _parse_expr()
	if _has_error():
		return {}
	_expect_kw("FOR")
	if _has_error():
		return {}
	var mode_tok: Dictionary = _cur()
	var mode: String = ""
	if _is_kw(mode_tok, "READ") or _is_kw(mode_tok, "WRITE") or _is_kw(mode_tok, "APPEND"):
		mode = str(mode_tok.get("value", ""))
		_advance()
	else:
		return _fail("EXPECTED_TOKEN", int(mode_tok.get("line", line)), int(mode_tok.get("col", col)), "READ | WRITE | APPEND")
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("openfile", line, col, {"filename": filename, "mode": mode})


func _parse_readfile(stop_keywords: Array[String]) -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	var filename: Dictionary = _parse_expr()
	if _has_error():
		return {}
	_expect_type("COMMA", "','")
	if _has_error():
		return {}
	var target: Dictionary = _parse_lvalue()
	if _has_error():
		return {}
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("readfile", line, col, {"filename": filename, "target": target})


func _parse_writefile(stop_keywords: Array[String]) -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	var filename: Dictionary = _parse_expr()
	if _has_error():
		return {}
	_expect_type("COMMA", "','")
	if _has_error():
		return {}
	var expr: Dictionary = _parse_expr()
	if _has_error():
		return {}
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("writefile", line, col, {"filename": filename, "expr": expr})


func _parse_closefile(stop_keywords: Array[String]) -> Dictionary:
	var kw_tok: Dictionary = _advance()
	var line: int = int(kw_tok.get("line", 1))
	var col: int = int(kw_tok.get("col", 1))
	var filename: Dictionary = _parse_expr()
	if _has_error():
		return {}
	_expect_stmt_end(stop_keywords)
	if _has_error():
		return {}
	return _make_node("closefile", line, col, {"filename": filename})


func _parse_arg_list() -> Array[Dictionary]:
	var args: Array[Dictionary] = []
	_expect_type("LPAREN", "'('")
	if _has_error():
		return []
	if _is_type(_cur(), "RPAREN"):
		_advance()
		return args
	while true:
		var arg_expr: Dictionary = _parse_expr()
		if _has_error():
			return []
		args.append(arg_expr)
		if _is_type(_cur(), "COMMA"):
			_advance()
		else:
			break
	_expect_type("RPAREN", "')'")
	if _has_error():
		return []
	return args


# --- Expression Parser (Precedence: OR < AND < comparisons < +,-,& < *,/,DIV,MOD < unary -,+,NOT < primary/postfix) ---

func _parse_expr() -> Dictionary:
	return _parse_or()


func _parse_or() -> Dictionary:
	var left: Dictionary = _parse_and()
	while not _has_error() and _is_kw(_cur(), "OR"):
		var op_tok: Dictionary = _advance()
		var right: Dictionary = _parse_and()
		if _has_error():
			return {}
		left = _make_node("binary", int(op_tok.get("line", 1)), int(op_tok.get("col", 1)), {
			"op": "OR",
			"left": left,
			"right": right
		})
	return left


func _parse_and() -> Dictionary:
	var left: Dictionary = _parse_cmp()
	while not _has_error() and _is_kw(_cur(), "AND"):
		var op_tok: Dictionary = _advance()
		var right: Dictionary = _parse_cmp()
		if _has_error():
			return {}
		left = _make_node("binary", int(op_tok.get("line", 1)), int(op_tok.get("col", 1)), {
			"op": "AND",
			"left": left,
			"right": right
		})
	return left


func _parse_cmp() -> Dictionary:
	var left: Dictionary = _parse_add()
	while not _has_error() and _is_type(_cur(), "OP"):
		var op: String = str(_cur().get("value", ""))
		if op != "=" and op != "<>" and op != "<" and op != "<=" and op != ">" and op != ">=":
			break
		var op_tok: Dictionary = _advance()
		var right: Dictionary = _parse_add()
		if _has_error():
			return {}
		left = _make_node("binary", int(op_tok.get("line", 1)), int(op_tok.get("col", 1)), {
			"op": op,
			"left": left,
			"right": right
		})
	return left


func _parse_add() -> Dictionary:
	var left: Dictionary = _parse_mul()
	while not _has_error() and _is_type(_cur(), "OP"):
		var op: String = str(_cur().get("value", ""))
		if op != "+" and op != "-" and op != "&":
			break
		var op_tok: Dictionary = _advance()
		var right: Dictionary = _parse_mul()
		if _has_error():
			return {}
		left = _make_node("binary", int(op_tok.get("line", 1)), int(op_tok.get("col", 1)), {
			"op": op,
			"left": left,
			"right": right
		})
	return left


func _parse_mul() -> Dictionary:
	var left: Dictionary = _parse_unary()
	while not _has_error():
		var tok: Dictionary = _cur()
		var op: String = ""
		if _is_type(tok, "OP"):
			var v: String = str(tok.get("value", ""))
			if v == "*" or v == "/":
				op = v
		elif _is_type(tok, "KEYWORD"):
			var kw: String = str(tok.get("value", ""))
			if kw == "DIV" or kw == "MOD":
				op = kw
		if op == "":
			break
		var op_tok: Dictionary = _advance()
		var right: Dictionary = _parse_unary()
		if _has_error():
			return {}
		left = _make_node("binary", int(op_tok.get("line", 1)), int(op_tok.get("col", 1)), {
			"op": op,
			"left": left,
			"right": right
		})
	return left


func _parse_unary() -> Dictionary:
	var tok: Dictionary = _cur()
	if _is_op(tok, "-") or _is_op(tok, "+") or _is_kw(tok, "NOT"):
		var op_tok: Dictionary = _advance()
		var op: String = str(op_tok.get("value", ""))
		var line: int = int(op_tok.get("line", 1))
		var col: int = int(op_tok.get("col", 1))
		if not _enter_depth(line, col):
			return {}
		var operand: Dictionary = _parse_unary()
		_leave_depth()
		if _has_error():
			return {}
		return _make_node("unary", line, col, {"op": op, "operand": operand})
	return _parse_postfix()


func _parse_postfix() -> Dictionary:
	var node: Dictionary = _parse_primary()
	while not _has_error() and _is_type(_cur(), "DOT"):
		var dot_tok: Dictionary = _advance()
		var field_tok: Dictionary = _expect_type("IDENT", "field name")
		if _has_error():
			return {}
		node = _make_node("member", int(dot_tok.get("line", 1)), int(dot_tok.get("col", 1)), {
			"object": node,
			"field": str(field_tok.get("value", ""))
		})
	return node


func _parse_primary() -> Dictionary:
	var tok: Dictionary = _cur()
	var t: String = str(tok.get("type", ""))
	var line: int = int(tok.get("line", 1))
	var col: int = int(tok.get("col", 1))

	if t == "INTEGER" or t == "REAL" or t == "STRING" or t == "CHAR":
		_advance()
		return _make_node("literal", line, col, {
			"lit_type": t,
			"value": tok.get("value")
		})

	if t == "BOOL":
		_advance()
		return _make_node("literal", line, col, {
			"lit_type": "BOOLEAN",
			"value": bool(tok.get("value", false))
		})

	if t == "LPAREN":
		_advance()
		if not _enter_depth(line, col):
			return {}
		var inner: Dictionary = _parse_expr()
		_leave_depth()
		if _has_error():
			return {}
		_expect_type("RPAREN", "')'")
		if _has_error():
			return {}
		return inner

	if (_is_kw(tok, "DIV") or _is_kw(tok, "MOD")) and _is_type(_peek(1), "LPAREN"):
		var fn_tok: Dictionary = _advance()
		var args: Array[Dictionary] = _parse_arg_list()
		if _has_error():
			return {}
		return _make_node("call", line, col, {
			"name": str(fn_tok.get("value", "")),
			"args": args
		})

	if t == "IDENT":
		var id_tok: Dictionary = _advance()
		var name: String = str(id_tok.get("value", ""))
		if _is_type(_cur(), "LPAREN"):
			if not _enter_depth(line, col):
				return {}
			var args: Array[Dictionary] = _parse_arg_list()
			_leave_depth()
			if _has_error():
				return {}
			return _make_node("call", line, col, {
				"name": name,
				"args": args
			})
		if _is_type(_cur(), "LBRACKET"):
			_advance()
			var indices: Array[Dictionary] = []
			var idx1: Dictionary = _parse_expr()
			if _has_error():
				return {}
			indices.append(idx1)
			while _is_type(_cur(), "COMMA"):
				_advance()
				var idxn: Dictionary = _parse_expr()
				if _has_error():
					return {}
				indices.append(idxn)
			_expect_type("RBRACKET", "']'")
			if _has_error():
				return {}
			return _make_node("index", line, col, {
				"name": name,
				"indices": indices
			})
		return _make_node("var", line, col, {"name": name})

	return _fail("UNEXPECTED_TOKEN", line, col, str(tok.get("value", t)))
