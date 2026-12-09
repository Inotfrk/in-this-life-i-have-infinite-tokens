class_name PseudoLexer
extends RefCounted

## Clean-room lexical analyzer for Cambridge IGCSE 0478 (2026-2028) & A-Level 9618 (2027-2029) pseudocode.

const _Errors = preload("res://scripts/pseudocode/pseudo_errors.gd")

const MAX_SOURCE_BYTES := 65536
const MAX_STRING_CHARS := 4096

const KEYWORDS: Dictionary = {
	"DECLARE": true,
	"CONSTANT": true,
	"ARRAY": true,
	"OF": true,
	"INPUT": true,
	"OUTPUT": true,
	"IF": true,
	"THEN": true,
	"ELSE": true,
	"ENDIF": true,
	"CASE": true,
	"OTHERWISE": true,
	"ENDCASE": true,
	"FOR": true,
	"TO": true,
	"STEP": true,
	"NEXT": true,
	"WHILE": true,
	"DO": true,
	"ENDWHILE": true,
	"REPEAT": true,
	"UNTIL": true,
	"PROCEDURE": true,
	"ENDPROCEDURE": true,
	"CALL": true,
	"FUNCTION": true,
	"RETURNS": true,
	"RETURN": true,
	"ENDFUNCTION": true,
	"BYVAL": true,
	"BYREF": true,
	"OPENFILE": true,
	"READFILE": true,
	"WRITEFILE": true,
	"CLOSEFILE": true,
	"READ": true,
	"WRITE": true,
	"APPEND": true,
	"DIV": true,
	"MOD": true,
	"AND": true,
	"OR": true,
	"NOT": true,
	"INTEGER": true,
	"REAL": true,
	"CHAR": true,
	"STRING": true,
	"BOOLEAN": true,
	"DATE": true
}


static func tokenize(source: String, locale: String = "zh") -> Dictionary:
	var tokens: Array[Dictionary] = []
	if source.to_utf8_buffer().size() > MAX_SOURCE_BYTES:
		return {
			"ok": false,
			"tokens": tokens,
			"error": _Errors.make("SOURCE_LIMIT", locale, 1, 1)
		}

	var n: int = source.length()
	var i: int = 0
	var line: int = 1
	var col: int = 1

	while i < n:
		var ch: String = source[i]

		# Handle CRLF / CR / LF uniformly
		if ch == "\r":
			if i + 1 < n and source[i + 1] == "\n":
				i += 1
			tokens.append({"type": "NEWLINE", "value": "\n", "line": line, "col": col})
			line += 1
			col = 1
			i += 1
			continue

		if ch == "\n":
			tokens.append({"type": "NEWLINE", "value": "\n", "line": line, "col": col})
			line += 1
			col = 1
			i += 1
			continue

		if ch == " " or ch == "\t":
			col += 1
			i += 1
			continue

		# Line comments: // ... until end of line (only outside quotes)
		if ch == "/" and i + 1 < n and source[i + 1] == "/":
			i += 2
			col += 2
			while i < n and source[i] != "\n" and source[i] != "\r":
				i += 1
				col += 1
			continue

		# String literals "..."
		if ch == "\"":
			var start_line: int = line
			var start_col: int = col
			i += 1
			col += 1
			var buf: String = ""
			var closed: bool = false
			while i < n:
				var sc: String = source[i]
				if sc == "\n" or sc == "\r":
					break
				if sc == "\"":
					closed = true
					i += 1
					col += 1
					break
				if sc == "\\":
					if i + 1 >= n or source[i + 1] == "\n" or source[i + 1] == "\r":
						break
					var esc: String = source[i + 1]
					var mapped: String = _unescape_char(esc)
					buf += mapped
					i += 2
					col += 2
				else:
					buf += sc
					i += 1
					col += 1
				if buf.length() > MAX_STRING_CHARS:
					return {
						"ok": false,
						"tokens": tokens,
						"error": _Errors.make("STRING_LIMIT", locale, start_line, start_col)
					}
			if not closed:
				return {
					"ok": false,
					"tokens": tokens,
					"error": _Errors.make("UNTERMINATED_STRING", locale, start_line, start_col)
				}
			tokens.append({"type": "STRING", "value": buf, "line": start_line, "col": start_col})
			continue

		# Single-char literals '...'
		if ch == "'":
			var start_line: int = line
			var start_col: int = col
			i += 1
			col += 1
			var cbuf: String = ""
			var cclosed: bool = false
			while i < n:
				var cc: String = source[i]
				if cc == "\n" or cc == "\r":
					break
				if cc == "'":
					cclosed = true
					i += 1
					col += 1
					break
				if cc == "\\":
					if i + 1 >= n or source[i + 1] == "\n" or source[i + 1] == "\r":
						break
					var cesc: String = source[i + 1]
					cbuf += _unescape_char(cesc)
					i += 2
					col += 2
				else:
					cbuf += cc
					i += 1
					col += 1
				if cbuf.length() > MAX_STRING_CHARS:
					break
			if not cclosed:
				return {
					"ok": false,
					"tokens": tokens,
					"error": _Errors.make("INVALID_CHAR_LITERAL", locale, start_line, start_col, "unclosed")
				}
			if cbuf.length() != 1:
				return {
					"ok": false,
					"tokens": tokens,
					"error": _Errors.make("INVALID_CHAR_LITERAL", locale, start_line, start_col, "'%s'" % cbuf)
				}
			tokens.append({"type": "CHAR", "value": cbuf, "line": start_line, "col": start_col})
			continue

		# Unicode assignment arrow ←
		if ch == "←":
			tokens.append({"type": "ASSIGN", "value": "←", "line": line, "col": col})
			i += 1
			col += 1
			continue

		# Multi-character and single-character operators starting with < or >
		if ch == "<":
			if i + 1 < n and source[i + 1] == "-":
				tokens.append({"type": "ASSIGN", "value": "<-", "line": line, "col": col})
				i += 2
				col += 2
				continue
			if i + 1 < n and source[i + 1] == ">":
				tokens.append({"type": "OP", "value": "<>", "line": line, "col": col})
				i += 2
				col += 2
				continue
			if i + 1 < n and source[i + 1] == "=":
				tokens.append({"type": "OP", "value": "<=", "line": line, "col": col})
				i += 2
				col += 2
				continue
			tokens.append({"type": "OP", "value": "<", "line": line, "col": col})
			i += 1
			col += 1
			continue

		if ch == ">":
			if i + 1 < n and source[i + 1] == "=":
				tokens.append({"type": "OP", "value": ">=", "line": line, "col": col})
				i += 2
				col += 2
				continue
			tokens.append({"type": "OP", "value": ">", "line": line, "col": col})
			i += 1
			col += 1
			continue

		# Single-character operators & punctuation
		if ch == "=" or ch == "&" or ch == "+" or ch == "-" or ch == "*" or ch == "/":
			tokens.append({"type": "OP", "value": ch, "line": line, "col": col})
			i += 1
			col += 1
			continue
		if ch == "(":
			tokens.append({"type": "LPAREN", "value": "(", "line": line, "col": col})
			i += 1
			col += 1
			continue
		if ch == ")":
			tokens.append({"type": "RPAREN", "value": ")", "line": line, "col": col})
			i += 1
			col += 1
			continue
		if ch == "[":
			tokens.append({"type": "LBRACKET", "value": "[", "line": line, "col": col})
			i += 1
			col += 1
			continue
		if ch == "]":
			tokens.append({"type": "RBRACKET", "value": "]", "line": line, "col": col})
			i += 1
			col += 1
			continue
		if ch == ",":
			tokens.append({"type": "COMMA", "value": ",", "line": line, "col": col})
			i += 1
			col += 1
			continue
		if ch == ":":
			tokens.append({"type": "COLON", "value": ":", "line": line, "col": col})
			i += 1
			col += 1
			continue
		if ch == ".":
			tokens.append({"type": "DOT", "value": ".", "line": line, "col": col})
			i += 1
			col += 1
			continue

		# Numeric literals (INTEGER / REAL)
		if _is_digit(ch):
			var start_col: int = col
			var num_str: String = ""
			while i < n and _is_digit(source[i]):
				num_str += source[i]
				i += 1
				col += 1
			if i + 1 < n and source[i] == "." and _is_digit(source[i + 1]):
				num_str += "."
				i += 1
				col += 1
				while i < n and _is_digit(source[i]):
					num_str += source[i]
					i += 1
					col += 1
				tokens.append({"type": "REAL", "value": num_str.to_float(), "line": line, "col": start_col})
			else:
				tokens.append({"type": "INTEGER", "value": num_str.to_int(), "line": line, "col": start_col})
			continue

		# Identifiers and keywords
		if _is_alpha(ch):
			var start_col: int = col
			var word: String = ""
			while i < n and _is_ident_char(source[i]):
				word += source[i]
				i += 1
				col += 1
			if word == "TRUE":
				tokens.append({"type": "BOOL", "value": true, "line": line, "col": start_col})
			elif word == "FALSE":
				tokens.append({"type": "BOOL", "value": false, "line": line, "col": start_col})
			elif KEYWORDS.has(word):
				tokens.append({"type": "KEYWORD", "value": word, "line": line, "col": start_col})
			else:
				tokens.append({"type": "IDENT", "value": word, "line": line, "col": start_col})
			continue

		return {
			"ok": false,
			"tokens": tokens,
			"error": _Errors.make("UNEXPECTED_CHAR", locale, line, col, ch)
		}

	tokens.append({"type": "EOF", "value": "", "line": line, "col": col})
	return {
		"ok": true,
		"tokens": tokens,
		"error": {}
	}


static func _unescape_char(esc: String) -> String:
	match esc:
		"n":
			return "\n"
		"t":
			return "\t"
		"r":
			return "\r"
		"\\":
			return "\\"
		"\"":
			return "\""
		"'":
			return "'"
		_:
			return "\\" + esc


static func _is_digit(ch: String) -> bool:
	var code: int = ch.unicode_at(0)
	return code >= 48 and code <= 57


static func _is_alpha(ch: String) -> bool:
	var code: int = ch.unicode_at(0)
	return (code >= 65 and code <= 90) or (code >= 97 and code <= 122)


static func _is_ident_char(ch: String) -> bool:
	var code: int = ch.unicode_at(0)
	return _is_alpha(ch) or _is_digit(ch) or code == 95
