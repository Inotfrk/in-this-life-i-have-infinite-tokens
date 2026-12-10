class_name PseudoInterpreter
extends RefCounted

## Clean-room stepped interpreter for Cambridge IGCSE 0478 (2026-2028) & A-Level 9618 (2027-2029).

const _Errors = preload("res://scripts/pseudocode/pseudo_errors.gd")
const _Lexer = preload("res://scripts/pseudocode/pseudo_lexer.gd")
const _Parser = preload("res://scripts/pseudocode/pseudo_parser.gd")

const MAX_STEPS := 10000
const MAX_WALL_MS := 2000
const MAX_CALL_DEPTH := 64
const MAX_ARRAY_ELEMENTS := 4096
const MAX_OUTPUT_LINES := 1000
const MAX_OUTPUT_BYTES := 65536
const MAX_TRACE_ROWS := 500
const MAX_TEXT_BYTES := 65536
const MAX_VIRTUAL_FILES := 30

var _status: String = "success"
var _syllabus: String = "igcse_0478"
var _locale: String = "zh"
var _step_limit: int = MAX_STEPS
var _steps_used: int = 0
var _last_line: int = 0
var _start_wall_ms: int = 0
var _paused_wall_ms: int = 0
var _pause_started_ms: int = -1
var _pause_after_input: bool = false
var _cancelled: bool = false
var _sync_mode: bool = false
var _last_tick_budget: int = 250
var _opts: Dictionary = {}

var _output: Array[String] = []
var _output_bytes: int = 0
var _error: Dictionary = {}
var _problems: Array[Dictionary] = []
var _trace: Array[Dictionary] = []

var _globals: Dictionary = {}
var _global_types: Dictionary = {}
var _global_consts: Dictionary = {}
var _global_arrays: Dictionary = {}
var _total_array_elements: int = 0

var _procedures: Dictionary = {}
var _functions: Dictionary = {}
var _call_stack: Array[Dictionary] = []
var _frames: Array[Dictionary] = []

var _input_queue: Array[String] = []
var _pending_input_target: Dictionary = {}
var _input_prompt: String = ""

var _vfs_files: Dictionary = {}
var _file_writes: Dictionary = {}
var _open_files: Dictionary = {}


func run_sync(source: String, opts: Dictionary = {}) -> Dictionary:
	start_stepped(source, opts)
	_sync_mode = true
	if _status != "running":
		return get_state()
	return tick_budget(_step_limit + 1)


func start_stepped(source: String, opts: Dictionary = {}) -> Dictionary:
	_reset_state(opts)

	var lex_res: Dictionary = _Lexer.tokenize(source, _locale)
	if not bool(lex_res.get("ok", false)):
		var lex_err_var: Variant = lex_res.get("error", {})
		var lex_err: Dictionary = lex_err_var if lex_err_var is Dictionary else {}
		_set_error_dict(lex_err)
		return get_state()

	var tokens: Array[Dictionary] = []
	var tok_var: Variant = lex_res.get("tokens", [])
	if tok_var is Array:
		for t_item in tok_var:
			if t_item is Dictionary:
				tokens.append(t_item)

	var parse_res: Dictionary = _Parser.parse(tokens, _syllabus, _locale)
	if not bool(parse_res.get("ok", false)):
		var parse_err_var: Variant = parse_res.get("error", {})
		var parse_err: Dictionary = parse_err_var if parse_err_var is Dictionary else {}
		_set_error_dict(parse_err)
		return get_state()

	var main_stmts: Array[Dictionary] = []
	var ast_var: Variant = parse_res.get("ast", [])
	if ast_var is Array:
		for node_item in ast_var:
			if not (node_item is Dictionary):
				continue
			var node: Dictionary = node_item
			var kind: String = str(node.get("kind", ""))
			if kind == "procedure":
				var pname: String = str(node.get("name", ""))
				if _procedures.has(pname) or _functions.has(pname):
					_set_error("DUPLICATE_DECL", int(node.get("line", 1)), int(node.get("col", 1)), pname)
					return get_state()
				_procedures[pname] = node
			elif kind == "function":
				var fname: String = str(node.get("name", ""))
				if _procedures.has(fname) or _functions.has(fname):
					_set_error("DUPLICATE_DECL", int(node.get("line", 1)), int(node.get("col", 1)), fname)
					return get_state()
				_functions[fname] = node
			else:
				main_stmts.append(node)

	_frames.append({"kind": "block", "stmts": main_stmts, "pc": 0})
	_status = "running"
	_start_wall_ms = Time.get_ticks_msec()
	return get_state()


func tick_budget(max_steps: int = 250, include_running_details: bool = true) -> Dictionary:
	if _status == "running":
		_last_tick_budget = maxi(1, max_steps)
		_execute_budget(_last_tick_budget)
	return get_state(include_running_details)


func pause() -> Dictionary:
	if _status == "running":
		_suspend_execution("paused")
	return get_state()


## Resuming changes the state only; the caller schedules the next tick.
func resume() -> Dictionary:
	if _status == "paused":
		_resume_execution()
	return get_state()


## Advances one VM step. Synchronous function expressions execute as one unit.
func step_once() -> Dictionary:
	if _status == "paused":
		_resume_execution()
		_execute_budget(1)
		_pause_after_input = _status == "waiting_input"
		if _status == "running":
			_suspend_execution("paused")
	return get_state()


func _suspend_execution(status: String) -> void:
	_status = status
	_pause_started_ms = Time.get_ticks_msec()


func _resume_execution() -> void:
	if _pause_started_ms >= 0:
		_paused_wall_ms += Time.get_ticks_msec() - _pause_started_ms
		_pause_started_ms = -1
	_status = "running"


func _execute_budget(budget: int) -> void:
	var ticks_done: int = 0
	while ticks_done < budget and _status == "running":
		if not _check_time_budget():
			break
		_finish_completed_frames()
		if _status == "success":
			break

		var top_idx: int = _frames.size() - 1
		var frame: Dictionary = _frames[top_idx]
		var fkind: String = str(frame.get("kind", ""))

		if fkind == "block" or fkind == "proc":
			var stmts_var: Variant = frame.get("stmts", [])
			var stmts: Array = stmts_var if stmts_var is Array else []
			var pc: int = int(frame.get("pc", 0))
			var stmt_var: Variant = stmts[pc]
			var stmt: Dictionary = stmt_var if stmt_var is Dictionary else {}
			frame["pc"] = pc + 1
			if not _consume_vm_step(int(stmt.get("line", 1)), int(stmt.get("col", 1))):
				break
			ticks_done += 1
			_exec_stmt(stmt)
			continue

		if fkind == "while":
			var pc: int = int(frame.get("pc", -1))
			var body_var: Variant = frame.get("body", [])
			var body: Array = body_var if body_var is Array else []
			if pc == -1 or pc >= body.size():
				var cond_var: Variant = frame.get("cond", {})
				var cond: Dictionary = cond_var if cond_var is Dictionary else {}
				if not _consume_vm_step(int(cond.get("line", 1)), int(cond.get("col", 1))):
					break
				ticks_done += 1
				var cond_res: Dictionary = _eval_expr(cond)
				if not bool(cond_res.get("ok", false)):
					break
				if str(cond_res.get("type", "")) != "BOOLEAN":
					_set_error("TYPE_MISMATCH", int(cond.get("line", 1)), int(cond.get("col", 1)), "WHILE condition must be BOOLEAN")
					break
				if bool(cond_res.get("val", false)):
					frame["pc"] = 0
				else:
					_frames.pop_back()
				continue
			var wstmt_var: Variant = body[pc]
			var wstmt: Dictionary = wstmt_var if wstmt_var is Dictionary else {}
			frame["pc"] = pc + 1
			if not _consume_vm_step(int(wstmt.get("line", 1)), int(wstmt.get("col", 1))):
				break
			ticks_done += 1
			_exec_stmt(wstmt)
			continue

		if fkind == "repeat":
			var pc: int = int(frame.get("pc", 0))
			var body_var: Variant = frame.get("body", [])
			var body: Array = body_var if body_var is Array else []
			if pc >= body.size():
				var cond_var: Variant = frame.get("cond", {})
				var cond: Dictionary = cond_var if cond_var is Dictionary else {}
				if not _consume_vm_step(int(cond.get("line", 1)), int(cond.get("col", 1))):
					break
				ticks_done += 1
				var cond_res: Dictionary = _eval_expr(cond)
				if not bool(cond_res.get("ok", false)):
					break
				if str(cond_res.get("type", "")) != "BOOLEAN":
					_set_error("TYPE_MISMATCH", int(cond.get("line", 1)), int(cond.get("col", 1)), "UNTIL condition must be BOOLEAN")
					break
				if bool(cond_res.get("val", false)):
					_frames.pop_back()
				else:
					frame["pc"] = 0
				continue
			var rstmt_var: Variant = body[pc]
			var rstmt: Dictionary = rstmt_var if rstmt_var is Dictionary else {}
			frame["pc"] = pc + 1
			if not _consume_vm_step(int(rstmt.get("line", 1)), int(rstmt.get("col", 1))):
				break
			ticks_done += 1
			_exec_stmt(rstmt)
			continue

		if fkind == "for":
			var pc: int = int(frame.get("pc", -1))
			var body_var: Variant = frame.get("body", [])
			var body: Array = body_var if body_var is Array else []
			var var_name: String = str(frame.get("var", ""))
			var for_line: int = int(frame.get("line", 1))
			var for_col: int = int(frame.get("col", 1))
			var step_val: Variant = frame.get("step_val", 1)
			var end_val: Variant = frame.get("end_val", 0)

			if pc == -2 or (pc >= 0 and pc >= body.size()):
				var read_cur: Dictionary = _read_var(var_name, for_line, for_col)
				if not bool(read_cur.get("ok", false)):
					break
				var next_val: Variant = _add_numeric(read_cur.get("val"), step_val)
				if not _write_var(var_name, next_val, _infer_type(next_val), for_line, for_col):
					break
				_record_trace(for_line, "for_step", {var_name: _format_value(next_val)}, "")
				frame["pc"] = -1
				pc = -1

			if pc == -1:
				if not _consume_vm_step(for_line, for_col):
					break
				ticks_done += 1
				var cur_res: Dictionary = _read_var(var_name, for_line, for_col)
				if not bool(cur_res.get("ok", false)):
					break
				var cur_num: float = float(cur_res.get("val", 0))
				var end_num: float = float(end_val)
				var step_num: float = float(step_val)
				var keep_going: bool = (cur_num <= end_num) if step_num > 0.0 else (cur_num >= end_num)
				if keep_going:
					frame["pc"] = -2 if body.is_empty() else 0
				else:
					_frames.pop_back()
				continue

			var fstmt_var: Variant = body[pc]
			var fstmt: Dictionary = fstmt_var if fstmt_var is Dictionary else {}
			frame["pc"] = pc + 1
			if not _consume_vm_step(int(fstmt.get("line", 1)), int(fstmt.get("col", 1))):
				break
			ticks_done += 1
			_exec_stmt(fstmt)
			continue

	if _status == "running" and _check_time_budget():
		_finish_completed_frames()


func _check_time_budget() -> bool:
	var elapsed_ms: int = Time.get_ticks_msec() - _start_wall_ms - _paused_wall_ms
	if elapsed_ms <= MAX_WALL_MS:
		return true
	var cur_pos: Array[int] = _current_line_col()
	_set_error("TIME_LIMIT", cur_pos[0], cur_pos[1], str(MAX_WALL_MS))
	return false


func _finish_completed_frames() -> void:
	# Retire exhausted blocks without spending a step (including after the last
	# instruction in a single-step tick). Loop checks still run as real steps.
	while not _frames.is_empty():
		var frame: Dictionary = _frames.back()
		var kind: String = str(frame.get("kind", ""))
		if kind != "block" and kind != "proc":
			return
		var stmts: Array = frame.get("stmts", [])
		if int(frame.get("pc", 0)) < stmts.size():
			return
		_frames.pop_back()
		if kind == "proc":
			_pop_call_scope()
	_status = "success"


func provide_input(raw_text: String) -> Dictionary:
	if _status != "waiting_input":
		return get_state()

	var target: Dictionary = _pending_input_target
	var pause_after_input: bool = _pause_after_input
	_pending_input_target = {}
	_input_prompt = ""
	_pause_after_input = false
	_resume_execution()

	if not _assign_input_to_target(target, raw_text):
		return get_state()

	if pause_after_input:
		if _check_time_budget():
			_finish_completed_frames()
			if _status == "running":
				_suspend_execution("paused")
		return get_state()
	if _sync_mode:
		return tick_budget(maxi(1, _step_limit - _steps_used + 1))
	return tick_budget(_last_tick_budget)


func cancel() -> Dictionary:
	_cancelled = true
	_status = "cancelled"
	_pending_input_target = {}
	_input_prompt = ""
	_pause_started_ms = -1
	_pause_after_input = false
	return get_state()


func get_state(include_running_details: bool = true) -> Dictionary:
	var state := {
		"status": _status,
		"output": _output.duplicate(),
		"steps_used": _steps_used,
		"last_line": _last_line,
	}
	if _status == "running" and not include_running_details:
		return state
	state["error"] = _error.duplicate()
	state["problems"] = _problems.duplicate(true)
	state["trace"] = _trace.duplicate(true)
	state["variables"] = _snapshot_variables()
	state["arrays"] = _snapshot_arrays()
	state["vfs_files"] = _vfs_files.duplicate()
	state["file_writes"] = _file_writes.duplicate()
	state["input_prompt"] = _input_prompt
	return state


func _reset_state(opts: Dictionary) -> void:
	_opts = opts.duplicate()
	var syl_str: String = str(opts.get("syllabus", "igcse_0478"))
	_syllabus = syl_str if (syl_str == "igcse_0478" or syl_str == "alevel_9618") else "igcse_0478"
	_locale = str(opts.get("locale", "zh"))
	var req_limit: int = int(opts.get("step_limit", MAX_STEPS))
	_step_limit = clampi(req_limit, 1, MAX_STEPS)
	_steps_used = 0
	_last_line = 0
	_start_wall_ms = Time.get_ticks_msec()
	_paused_wall_ms = 0
	_pause_started_ms = -1
	_pause_after_input = false
	_cancelled = false
	_sync_mode = false
	_last_tick_budget = 250
	_status = "running"

	_output.clear()
	_output_bytes = 0
	_error = {}
	_problems.clear()
	_trace.clear()

	_globals.clear()
	_global_types.clear()
	_global_consts.clear()
	_global_arrays.clear()
	_total_array_elements = 0

	_procedures.clear()
	_functions.clear()
	_call_stack.clear()
	_frames.clear()

	_input_queue.clear()
	var in_var: Variant = opts.get("inputs", [])
	if in_var is Array:
		for item in in_var:
			_input_queue.append(str(item))
	_pending_input_target = {}
	_input_prompt = ""

	_vfs_files.clear()
	_file_writes.clear()
	var vfs_var: Variant = opts.get("vfs_files", {})
	if vfs_var is Dictionary:
		for k in vfs_var.keys():
			_vfs_files[str(k)] = str(vfs_var[k])
	_open_files.clear()


func _set_error(code: String, line: int, col: int, detail: String = "") -> void:
	_set_error_dict(_Errors.make(code, _locale, line, col, detail))


func _set_error_dict(err: Dictionary) -> void:
	_status = "error"
	_error = err.duplicate()
	_problems.clear()
	if not _error.is_empty():
		_problems.append(_error.duplicate())


func _consume_vm_step(line: int, col: int) -> bool:
	if not _consume_step(line, col):
		return false
	_last_line = line
	return true


func _consume_step(line: int, col: int) -> bool:
	_steps_used += 1
	if _steps_used > _step_limit:
		_set_error("STEP_LIMIT", line, col, str(_step_limit))
		return false
	return true


func _current_line_col() -> Array[int]:
	if not _frames.is_empty():
		var top: Dictionary = _frames[_frames.size() - 1]
		return [int(top.get("line", 1)), int(top.get("col", 1))]
	return [1, 1]


func _record_trace(line: int, event_kind: String, changed: Dictionary, out_text: String) -> void:
	if _trace.size() >= MAX_TRACE_ROWS:
		return
	_trace.append({
		"step": _steps_used,
		"line": line,
		"event": event_kind,
		"changed": changed,
		"output": out_text
	})


# --- Statement Execution ---

func _exec_stmt(stmt: Dictionary) -> void:
	var kind: String = str(stmt.get("kind", ""))
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))

	match kind:
		"declare":
			_exec_declare(stmt)
		"constant":
			_exec_constant(stmt)
		"assign":
			_exec_assign(stmt)
		"input":
			_exec_input(stmt)
		"output":
			_exec_output(stmt)
		"if":
			_exec_if(stmt)
		"case":
			_exec_case(stmt)
		"for":
			_exec_for(stmt)
		"while":
			_frames.append({
				"kind": "while",
				"cond": stmt.get("cond", {}),
				"body": stmt.get("body", []),
				"pc": -1,
				"line": line,
				"col": col
			})
		"repeat":
			_frames.append({
				"kind": "repeat",
				"cond": stmt.get("cond", {}),
				"body": stmt.get("body", []),
				"pc": 0,
				"line": line,
				"col": col
			})
		"call":
			_exec_call_stmt(stmt)
		"openfile":
			_exec_openfile(stmt)
		"readfile":
			_exec_readfile(stmt)
		"writefile":
			_exec_writefile(stmt)
		"closefile":
			_exec_closefile(stmt)
		_:
			_set_error("RUNTIME_ERROR", line, col, kind)


func _active_scope() -> Dictionary:
	if not _call_stack.is_empty():
		return _call_stack[_call_stack.size() - 1]
	return {}


func _exec_declare(stmt: Dictionary) -> void:
	var name: String = str(stmt.get("name", ""))
	var data_type: String = str(stmt.get("data_type", "INTEGER"))
	var is_array: bool = bool(stmt.get("is_array", false))
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))

	var scope: Dictionary = _active_scope()
	var vars_dict: Dictionary = scope.get("locals", _globals) if not scope.is_empty() else _globals
	var types_dict: Dictionary = scope.get("local_types", _global_types) if not scope.is_empty() else _global_types
	var consts_dict: Dictionary = scope.get("local_consts", _global_consts) if not scope.is_empty() else _global_consts
	var arrays_dict: Dictionary = scope.get("local_arrays", _global_arrays) if not scope.is_empty() else _global_arrays
	var byref_dict: Dictionary = scope.get("byref", {}) if not scope.is_empty() else {}

	if vars_dict.has(name) or types_dict.has(name) or consts_dict.has(name) or arrays_dict.has(name) or byref_dict.has(name):
		_set_error("DUPLICATE_DECL", line, col, name)
		return

	if not is_array:
		var def_val: Variant = _default_value_for(data_type)
		vars_dict[name] = def_val
		types_dict[name] = data_type
		_record_trace(line, "declare", {name: _format_value(def_val)}, "")
		return

	var bounds_var: Variant = stmt.get("bounds", [])
	var bounds_raw: Array = bounds_var if bounds_var is Array else []
	if bounds_raw.size() < 1 or bounds_raw.size() > 2:
		_set_error("ARRAY_DIM_MISMATCH", line, col, name)
		return

	var eval_bounds: Array = []
	var total_count: int = 1
	for pair_var in bounds_raw:
		var pair: Array = pair_var if pair_var is Array else []
		if pair.size() != 2:
			_set_error("ARRAY_BOUNDS", line, col, name)
			return
		var l_res: Dictionary = _eval_expr(pair[0] if pair[0] is Dictionary else {})
		if not bool(l_res.get("ok", false)):
			return
		var u_res: Dictionary = _eval_expr(pair[1] if pair[1] is Dictionary else {})
		if not bool(u_res.get("ok", false)):
			return
		if str(l_res.get("type", "")) != "INTEGER" or str(u_res.get("type", "")) != "INTEGER":
			_set_error("TYPE_MISMATCH", line, col, "Array bounds must be INTEGER")
			return
		var low: int = int(l_res.get("val", 0))
		var high: int = int(u_res.get("val", 0))
		if low > high:
			_set_error("ARRAY_BOUNDS", line, col, "[%d:%d]" % [low, high])
			return
		var span: int = high - low + 1
		if span > MAX_ARRAY_ELEMENTS or total_count * span > MAX_ARRAY_ELEMENTS:
			_set_error("ARRAY_LIMIT", line, col, name)
			return
		total_count *= span
		eval_bounds.append([low, high])

	if _total_array_elements + total_count > MAX_ARRAY_ELEMENTS:
		_set_error("ARRAY_LIMIT", line, col, name)
		return

	_total_array_elements += total_count
	var def_elem: Variant = _default_value_for(data_type)
	var values: Array = []
	if eval_bounds.size() == 1:
		var b0: Array = eval_bounds[0]
		var len0: int = int(b0[1]) - int(b0[0]) + 1
		for _i in range(len0):
			values.append(def_elem)
	else:
		var b0: Array = eval_bounds[0]
		var b1: Array = eval_bounds[1]
		var rows: int = int(b0[1]) - int(b0[0]) + 1
		var cols: int = int(b1[1]) - int(b1[0]) + 1
		for _r in range(rows):
			var row_arr: Array = []
			for _c in range(cols):
				row_arr.append(def_elem)
			values.append(row_arr)

	arrays_dict[name] = {
		"dims": eval_bounds.size(),
		"type": data_type,
		"bounds": eval_bounds,
		"values": values,
		"last_written": []
	}
	_record_trace(line, "declare_array", {name: "%s[%d]" % [data_type, total_count]}, "")


func _exec_constant(stmt: Dictionary) -> void:
	var name: String = str(stmt.get("name", ""))
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var expr_var: Variant = stmt.get("expr", {})
	var expr: Dictionary = expr_var if expr_var is Dictionary else {}

	var scope: Dictionary = _active_scope()
	var vars_dict: Dictionary = scope.get("locals", _globals) if not scope.is_empty() else _globals
	var types_dict: Dictionary = scope.get("local_types", _global_types) if not scope.is_empty() else _global_types
	var consts_dict: Dictionary = scope.get("local_consts", _global_consts) if not scope.is_empty() else _global_consts
	var arrays_dict: Dictionary = scope.get("local_arrays", _global_arrays) if not scope.is_empty() else _global_arrays

	if vars_dict.has(name) or consts_dict.has(name) or arrays_dict.has(name):
		_set_error("DUPLICATE_DECL", line, col, name)
		return

	var res: Dictionary = _eval_expr(expr)
	if not bool(res.get("ok", false)):
		return
	var val: Variant = res.get("val")
	var val_type: String = str(res.get("type", _infer_type(val)))
	vars_dict[name] = val
	types_dict[name] = val_type
	consts_dict[name] = true
	_record_trace(line, "constant", {name: _format_value(val)}, "")


func _exec_assign(stmt: Dictionary) -> void:
	var target_var: Variant = stmt.get("target", {})
	var target: Dictionary = target_var if target_var is Dictionary else {}
	var expr_var: Variant = stmt.get("expr", {})
	var expr: Dictionary = expr_var if expr_var is Dictionary else {}
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))

	var res: Dictionary = _eval_expr(expr)
	if not bool(res.get("ok", false)):
		return
	_assign_to_target(target, res.get("val"), str(res.get("type", "")), line, col)


func _exec_input(stmt: Dictionary) -> void:
	var target_var: Variant = stmt.get("target", {})
	var target: Dictionary = target_var if target_var is Dictionary else {}
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))

	# Validate target before consuming/waiting for input
	if not _validate_input_target(target, line, col):
		return

	if not _input_queue.is_empty():
		var raw: String = _input_queue.pop_front()
		_assign_input_to_target(target, raw)
		return

	if bool(_opts.get("sync_wait_input_error", false)):
		_set_error("INPUT_REQUIRED", line, col, _format_target_name(target))
		return

	_pending_input_target = target.duplicate(true)
	_input_prompt = _format_target_name(target)
	_suspend_execution("waiting_input")


func _exec_output(stmt: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var exprs_var: Variant = stmt.get("exprs", [])
	var exprs: Array = exprs_var if exprs_var is Array else []
	var parts: Array[String] = []
	for e_item in exprs:
		var e: Dictionary = e_item if e_item is Dictionary else {}
		var res: Dictionary = _eval_expr(e)
		if not bool(res.get("ok", false)):
			return
		parts.append(_format_value(res.get("val")))

	var out_line: String = "".join(parts)
	var line_bytes: int = out_line.to_utf8_buffer().size() + 1
	if _output.size() >= MAX_OUTPUT_LINES or _output_bytes + line_bytes > MAX_OUTPUT_BYTES:
		_set_error("OUTPUT_LIMIT", line, col)
		return

	_output.append(out_line)
	_output_bytes += line_bytes
	_record_trace(line, "output", {}, out_line)


func _exec_if(stmt: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var cond_var: Variant = stmt.get("cond", {})
	var cond: Dictionary = cond_var if cond_var is Dictionary else {}
	var res: Dictionary = _eval_expr(cond)
	if not bool(res.get("ok", false)):
		return
	if str(res.get("type", "")) != "BOOLEAN":
		_set_error("TYPE_MISMATCH", line, col, "IF condition must be BOOLEAN")
		return

	var branch: Variant = stmt.get("then_body", []) if bool(res.get("val", false)) else stmt.get("else_body", [])
	var stmts: Array = branch if branch is Array else []
	if not stmts.is_empty():
		_frames.append({"kind": "block", "stmts": stmts, "pc": 0, "line": line, "col": col})


func _exec_case(stmt: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var expr_var: Variant = stmt.get("expr", {})
	var expr: Dictionary = expr_var if expr_var is Dictionary else {}
	var sel_res: Dictionary = _eval_expr(expr)
	if not bool(sel_res.get("ok", false)):
		return
	var sel_val: Variant = sel_res.get("val")
	var sel_type: String = str(sel_res.get("type", ""))

	var arms_var: Variant = stmt.get("arms", [])
	var arms: Array = arms_var if arms_var is Array else []
	for arm_item in arms:
		var arm: Dictionary = arm_item if arm_item is Dictionary else {}
		var matchers_var: Variant = arm.get("matchers", [])
		var matchers: Array = matchers_var if matchers_var is Array else []
		var matched: bool = false
		for m_item in matchers:
			var matcher: Dictionary = m_item if m_item is Dictionary else {}
			var mkind: String = str(matcher.get("kind", "value"))
			if mkind == "value":
				var mv_res: Dictionary = _eval_expr(matcher.get("expr", {}))
				if not bool(mv_res.get("ok", false)):
					return
				var cmp_res: Dictionary = _compare_values("=", sel_val, sel_type, mv_res.get("val"), str(mv_res.get("type", "")), line, col)
				if not bool(cmp_res.get("ok", false)):
					return
				if bool(cmp_res.get("val", false)):
					matched = true
					break
			elif mkind == "range":
				var lo_res: Dictionary = _eval_expr(matcher.get("low", {}))
				if not bool(lo_res.get("ok", false)):
					return
				var hi_res: Dictionary = _eval_expr(matcher.get("high", {}))
				if not bool(hi_res.get("ok", false)):
					return
				var ge_res: Dictionary = _compare_values(">=", sel_val, sel_type, lo_res.get("val"), str(lo_res.get("type", "")), line, col)
				if not bool(ge_res.get("ok", false)):
					return
				var le_res: Dictionary = _compare_values("<=", sel_val, sel_type, hi_res.get("val"), str(hi_res.get("type", "")), line, col)
				if not bool(le_res.get("ok", false)):
					return
				if bool(ge_res.get("val", false)) and bool(le_res.get("val", false)):
					matched = true
					break
		if matched:
			var arm_body_var: Variant = arm.get("body", [])
			var arm_body: Array = arm_body_var if arm_body_var is Array else []
			if not arm_body.is_empty():
				_frames.append({"kind": "block", "stmts": arm_body, "pc": 0, "line": int(arm.get("line", line)), "col": int(arm.get("col", col))})
			return

	var ow_var: Variant = stmt.get("otherwise_body", [])
	var ow_body: Array = ow_var if ow_var is Array else []
	if not ow_body.is_empty():
		_frames.append({"kind": "block", "stmts": ow_body, "pc": 0, "line": line, "col": col})


func _exec_for(stmt: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var var_name: String = str(stmt.get("var", ""))

	var start_res: Dictionary = _eval_expr(stmt.get("start", {}))
	if not bool(start_res.get("ok", false)):
		return
	var end_res: Dictionary = _eval_expr(stmt.get("end", {}))
	if not bool(end_res.get("ok", false)):
		return
	var step_val: Variant = 1
	var step_dict_var: Variant = stmt.get("step", {})
	var step_dict: Dictionary = step_dict_var if step_dict_var is Dictionary else {}
	if not step_dict.is_empty():
		var step_res: Dictionary = _eval_expr(step_dict)
		if not bool(step_res.get("ok", false)):
			return
		step_val = step_res.get("val")
		if not _is_numeric_type(str(step_res.get("type", ""))):
			_set_error("TYPE_MISMATCH", line, col, "FOR STEP must be numeric")
			return
		if float(step_val) == 0.0:
			_set_error("INVALID_STEP", line, col)
			return

	var start_type: String = str(start_res.get("type", ""))
	var end_type: String = str(end_res.get("type", ""))
	if not _is_numeric_type(start_type) or not _is_numeric_type(end_type):
		_set_error("TYPE_MISMATCH", line, col, "FOR bounds must be numeric")
		return

	# Assign initial value (allow loop counter auto-binding if undeclared)
	var existing_type: String = _find_var_type(var_name)
	if existing_type == "":
		var scope: Dictionary = _active_scope()
		var vars_dict: Dictionary = scope.get("locals", _globals) if not scope.is_empty() else _globals
		var types_dict: Dictionary = scope.get("local_types", _global_types) if not scope.is_empty() else _global_types
		vars_dict[var_name] = start_res.get("val")
		types_dict[var_name] = start_type
		_record_trace(line, "for_init", {var_name: _format_value(start_res.get("val"))}, "")
	else:
		if not _write_var(var_name, start_res.get("val"), start_type, line, col):
			return
		_record_trace(line, "for_init", {var_name: _format_value(start_res.get("val"))}, "")

	_frames.append({
		"kind": "for",
		"var": var_name,
		"end_val": end_res.get("val"),
		"step_val": step_val,
		"body": stmt.get("body", []),
		"pc": -1,
		"line": line,
		"col": col
	})


func _exec_call_stmt(stmt: Dictionary) -> void:
	var proc_name: String = str(stmt.get("name", ""))
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))

	if _functions.has(proc_name):
		_set_error("CALL_ON_FUNCTION", line, col, proc_name)
		return
	if not _procedures.has(proc_name):
		_set_error("UNDEFINED_SUBPROGRAM", line, col, proc_name)
		return

	if _call_stack.size() >= MAX_CALL_DEPTH:
		_set_error("STACK_LIMIT", line, col, str(MAX_CALL_DEPTH))
		return

	var proc_var: Variant = _procedures.get(proc_name, {})
	var proc_node: Dictionary = proc_var if proc_var is Dictionary else {}
	var params_var: Variant = proc_node.get("params", [])
	var params: Array = params_var if params_var is Array else []
	var args_var: Variant = stmt.get("args", [])
	var args: Array = args_var if args_var is Array else []

	if args.size() != params.size():
		_set_error("ARG_COUNT_MISMATCH", line, col, "%s(%d != %d)" % [proc_name, args.size(), params.size()])
		return

	var new_scope: Dictionary = _build_subprogram_scope(params, args, line, col)
	if _status == "error":
		return

	_call_stack.append(new_scope)
	var body_var: Variant = proc_node.get("body", [])
	var body: Array = body_var if body_var is Array else []
	_frames.append({"kind": "proc", "name": proc_name, "stmts": body, "pc": 0, "line": line, "col": col})


func _build_subprogram_scope(params: Array, args: Array, call_line: int, call_col: int) -> Dictionary:
	var locals: Dictionary = {}
	var local_types: Dictionary = {}
	var local_consts: Dictionary = {}
	var local_arrays: Dictionary = {}
	var byref: Dictionary = {}

	for i in range(params.size()):
		var p_var: Variant = params[i]
		var param: Dictionary = p_var if p_var is Dictionary else {}
		var pname: String = str(param.get("name", ""))
		var mode: String = str(param.get("mode", "BYVAL"))
		var tinfo_var: Variant = param.get("type", {})
		var tinfo: Dictionary = tinfo_var if tinfo_var is Dictionary else {}
		var expected_type: String = str(tinfo.get("data_type", "INTEGER"))
		var expected_is_array: bool = bool(tinfo.get("is_array", false))
		var arg_var: Variant = args[i]
		var arg_node: Dictionary = arg_var if arg_var is Dictionary else {}

		if mode == "BYREF":
			var ref_target: Dictionary = _resolve_byref_target(arg_node, call_line, call_col)
			if ref_target.is_empty():
				return {}
			byref[pname] = ref_target
			local_types[pname] = expected_type
			continue

		if expected_is_array:
			if str(arg_node.get("kind", "")) != "var":
				_set_error("TYPE_MISMATCH", call_line, call_col, pname)
				return {}
			var arr_name: String = str(arg_node.get("name", ""))
			var arr_dict: Dictionary = _find_array_dict(arr_name)
			if arr_dict.is_empty():
				_set_error("NOT_AN_ARRAY", call_line, call_col, arr_name)
				return {}
			local_arrays[pname] = arr_dict.duplicate(true)
			continue

		var val_res: Dictionary = _eval_expr(arg_node)
		if not bool(val_res.get("ok", false)):
			return {}
		var coerced: Dictionary = _coerce_for_type(val_res.get("val"), str(val_res.get("type", "")), expected_type, call_line, call_col)
		if not bool(coerced.get("ok", false)):
			return {}
		locals[pname] = coerced.get("val")
		local_types[pname] = expected_type

	return {
		"locals": locals,
		"local_types": local_types,
		"local_consts": local_consts,
		"local_arrays": local_arrays,
		"byref": byref
	}


func _resolve_byref_target(arg_node: Dictionary, line: int, col: int) -> Dictionary:
	var kind: String = str(arg_node.get("kind", ""))
	if kind == "var":
		var vname: String = str(arg_node.get("name", ""))
		# Follow existing BYREF if inside a subprogram
		if not _call_stack.is_empty():
			var top: Dictionary = _call_stack[_call_stack.size() - 1]
			var top_byref: Dictionary = top.get("byref", {})
			if top_byref.has(vname):
				var existing_var: Variant = top_byref[vname]
				if existing_var is Dictionary:
					return existing_var
			var top_locals: Dictionary = top.get("locals", {})
			var top_arrays: Dictionary = top.get("local_arrays", {})
			var top_consts: Dictionary = top.get("local_consts", {})
			if top_consts.has(vname):
				_set_error("CONSTANT_REASSIGN", line, col, vname)
				return {}
			if top_locals.has(vname):
				return {"scope": top, "name": vname, "is_index": false, "is_array": false}
			if top_arrays.has(vname):
				return {"scope": top, "name": vname, "is_index": false, "is_array": true}
		if _global_consts.has(vname):
			_set_error("CONSTANT_REASSIGN", line, col, vname)
			return {}
		if _globals.has(vname):
			return {"scope": {}, "name": vname, "is_index": false, "is_array": false}
		if _global_arrays.has(vname):
			return {"scope": {}, "name": vname, "is_index": false, "is_array": true}
		_set_error("UNDEFINED_VAR", line, col, vname)
		return {}

	if kind == "index":
		var aname: String = str(arg_node.get("name", ""))
		var indices_eval: Array[int] = _eval_indices(arg_node.get("indices", []), line, col)
		if _status == "error":
			return {}
		var arr_owner: Dictionary = _find_array_owner(aname)
		if arr_owner.is_empty():
			_set_error("NOT_AN_ARRAY", line, col, aname)
			return {}
		var arr_obj: Dictionary = arr_owner.get("array", {})
		if not _validate_array_indices(arr_obj, indices_eval, aname, line, col):
			return {}
		return {"scope": arr_owner.get("scope", {}), "name": aname, "is_index": true, "indices": indices_eval}

	_set_error("BYREF_NOT_LVALUE", line, col, kind)
	return {}


# --- Virtual File I/O ---

func _exec_openfile(stmt: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var mode: String = str(stmt.get("mode", "READ"))
	var fn_res: Dictionary = _eval_expr(stmt.get("filename", {}))
	if not bool(fn_res.get("ok", false)):
		return
	if str(fn_res.get("type", "")) != "STRING":
		_set_error("TYPE_MISMATCH", line, col, "OPENFILE filename must be STRING")
		return
	var fname: String = str(fn_res.get("val", ""))
	if _open_files.has(fname):
		_set_error("FILE_ALREADY_OPEN", line, col, fname)
		return
	if _open_files.size() >= MAX_VIRTUAL_FILES:
		_set_error("FILE_COUNT_LIMIT", line, col, str(MAX_VIRTUAL_FILES))
		return

	if mode == "READ":
		if not _vfs_files.has(fname):
			_set_error("FILE_NOT_FOUND", line, col, fname)
			return
		var raw: String = str(_vfs_files[fname]).replace("\r\n", "\n").replace("\r", "\n")
		var lines: Array[String] = _split_file_lines(raw)
		_open_files[fname] = {"mode": "READ", "lines": lines, "cursor": 0}
	elif mode == "WRITE":
		if not _check_virtual_file_capacity(fname, line, col):
			return
		_write_virtual_file(fname, "")
		_open_files[fname] = {"mode": "WRITE", "content": "", "bytes": 0, "has_line": false}
	elif mode == "APPEND":
		var existing: String = str(_vfs_files.get(fname, "")).replace("\r\n", "\n").replace("\r", "\n")
		var content: String = existing.substr(0, existing.length() - 1) if existing.ends_with("\n") else existing
		_open_files[fname] = {
			"mode": "APPEND", "content": content,
			"bytes": _bounded_text_size(content), "has_line": not content.is_empty(),
		}


func _exec_readfile(stmt: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var fn_res: Dictionary = _eval_expr(stmt.get("filename", {}))
	if not bool(fn_res.get("ok", false)):
		return
	if str(fn_res.get("type", "")) != "STRING":
		_set_error("TYPE_MISMATCH", line, col, "READFILE filename must be STRING")
		return
	var fname: String = str(fn_res.get("val", ""))
	if not _open_files.has(fname):
		_set_error("FILE_NOT_OPEN", line, col, fname)
		return
	var handle: Dictionary = _open_files[fname]
	if str(handle.get("mode", "")) != "READ":
		_set_error("FILE_MODE_ERROR", line, col, fname)
		return
	var lines_var: Variant = handle.get("lines", [])
	var lines: Array = lines_var if lines_var is Array else []
	var cursor: int = int(handle.get("cursor", 0))
	if cursor >= lines.size():
		_set_error("FILE_EOF", line, col, fname)
		return
	var line_text: String = str(lines[cursor])
	handle["cursor"] = cursor + 1

	var target_var: Variant = stmt.get("target", {})
	var target: Dictionary = target_var if target_var is Dictionary else {}
	if not _validate_input_target(target, line, col):
		return
	_assign_input_to_target(target, line_text)


func _exec_writefile(stmt: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var fn_res: Dictionary = _eval_expr(stmt.get("filename", {}))
	if not bool(fn_res.get("ok", false)):
		return
	if str(fn_res.get("type", "")) != "STRING":
		_set_error("TYPE_MISMATCH", line, col, "WRITEFILE filename must be STRING")
		return
	var fname: String = str(fn_res.get("val", ""))
	if not _open_files.has(fname):
		_set_error("FILE_NOT_OPEN", line, col, fname)
		return
	var handle: Dictionary = _open_files[fname]
	var mode: String = str(handle.get("mode", ""))
	if mode != "WRITE" and mode != "APPEND":
		_set_error("FILE_MODE_ERROR", line, col, fname)
		return

	var val_res: Dictionary = _eval_expr(stmt.get("expr", {}))
	if not bool(val_res.get("ok", false)):
		return
	if not _check_virtual_file_capacity(fname, line, col):
		return
	var text: String = _format_value(val_res.get("val"))
	var separator: String = "\n" if bool(handle["has_line"]) else ""
	var bytes_after: int = int(handle["bytes"]) + separator.length() + _bounded_text_size(text)
	if bytes_after > MAX_TEXT_BYTES:
		_set_error("FILE_SIZE_LIMIT", line, col, fname)
		return
	var content: String = str(handle["content"]) + separator + text
	handle["content"] = content
	handle["bytes"] = bytes_after
	handle["has_line"] = true
	_write_virtual_file(fname, content)
	_record_trace(line, "writefile", {fname: text}, "")


func _check_virtual_file_capacity(path: String, line: int, col: int) -> bool:
	if _vfs_files.has(path) or _vfs_files.size() < MAX_VIRTUAL_FILES:
		return true
	_set_error("FILE_COUNT_LIMIT", line, col, str(MAX_VIRTUAL_FILES))
	return false


func _write_virtual_file(path: String, content: String) -> void:
	_vfs_files[path] = content
	_file_writes[path] = content


func _exec_closefile(stmt: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var fn_res: Dictionary = _eval_expr(stmt.get("filename", {}))
	if not bool(fn_res.get("ok", false)):
		return
	if str(fn_res.get("type", "")) != "STRING":
		_set_error("TYPE_MISMATCH", line, col, "CLOSEFILE filename must be STRING")
		return
	var fname: String = str(fn_res.get("val", ""))
	if not _open_files.has(fname):
		_set_error("FILE_NOT_OPEN", line, col, fname)
		return
	_open_files.erase(fname)


func _split_file_lines(raw: String) -> Array[String]:
	var out: Array[String] = []
	if raw == "":
		return out
	var trimmed: String = raw.substr(0, raw.length() - 1) if raw.ends_with("\n") else raw
	if trimmed == "":
		return out
	var parts: PackedStringArray = trimmed.split("\n")
	for p in parts:
		out.append(p)
	return out


# --- Expression Evaluator & Functions ---

func _eval_expr(node: Dictionary) -> Dictionary:
	var kind: String = str(node.get("kind", ""))
	var line: int = int(node.get("line", 1))
	var col: int = int(node.get("col", 1))

	match kind:
		"literal":
			return {
				"ok": true,
				"val": node.get("value"),
				"type": str(node.get("lit_type", "INTEGER"))
			}
		"var":
			return _read_var(str(node.get("name", "")), line, col)
		"index":
			return _read_array_elem(node, line, col)
		"unary":
			return _eval_unary(node, line, col)
		"binary":
			return _eval_binary(node, line, col)
		"call":
			return _eval_call_expr(node, line, col)
		"member":
			_set_error("RUNTIME_ERROR", line, col, "Record member access '.' is not declared")
			return {"ok": false}
		_:
			_set_error("RUNTIME_ERROR", line, col, "Invalid expression")
			return {"ok": false}


func _eval_unary(node: Dictionary, line: int, col: int) -> Dictionary:
	var op: String = str(node.get("op", ""))
	var inner_res: Dictionary = _eval_expr(node.get("operand", {}))
	if not bool(inner_res.get("ok", false)):
		return {"ok": false}
	var val: Variant = inner_res.get("val")
	var t: String = str(inner_res.get("type", ""))

	if op == "NOT":
		if t != "BOOLEAN":
			_set_error("TYPE_MISMATCH", line, col, "NOT requires BOOLEAN")
			return {"ok": false}
		return {"ok": true, "val": not bool(val), "type": "BOOLEAN"}

	if not _is_numeric_type(t):
		_set_error("TYPE_MISMATCH", line, col, "Unary '%s' requires numeric operand" % op)
		return {"ok": false}

	if op == "-":
		if t == "INTEGER":
			return {"ok": true, "val": -int(val), "type": "INTEGER"}
		return {"ok": true, "val": -float(val), "type": "REAL"}

	return {"ok": true, "val": val, "type": t}


func _eval_binary(node: Dictionary, line: int, col: int) -> Dictionary:
	var op: String = str(node.get("op", ""))
	var left_node: Dictionary = node.get("left", {})
	var right_node: Dictionary = node.get("right", {})

	var left_res: Dictionary = _eval_expr(left_node)
	if not bool(left_res.get("ok", false)):
		return {"ok": false}
	var lval: Variant = left_res.get("val")
	var ltype: String = str(left_res.get("type", ""))

	# Short-circuit boolean operators
	if op == "AND":
		if ltype != "BOOLEAN":
			_set_error("TYPE_MISMATCH", line, col, "AND requires BOOLEAN")
			return {"ok": false}
		if not bool(lval):
			return {"ok": true, "val": false, "type": "BOOLEAN"}
		var r_and: Dictionary = _eval_expr(right_node)
		if not bool(r_and.get("ok", false)):
			return {"ok": false}
		if str(r_and.get("type", "")) != "BOOLEAN":
			_set_error("TYPE_MISMATCH", line, col, "AND requires BOOLEAN")
			return {"ok": false}
		return {"ok": true, "val": bool(r_and.get("val", false)), "type": "BOOLEAN"}

	if op == "OR":
		if ltype != "BOOLEAN":
			_set_error("TYPE_MISMATCH", line, col, "OR requires BOOLEAN")
			return {"ok": false}
		if bool(lval):
			return {"ok": true, "val": true, "type": "BOOLEAN"}
		var r_or: Dictionary = _eval_expr(right_node)
		if not bool(r_or.get("ok", false)):
			return {"ok": false}
		if str(r_or.get("type", "")) != "BOOLEAN":
			_set_error("TYPE_MISMATCH", line, col, "OR requires BOOLEAN")
			return {"ok": false}
		return {"ok": true, "val": bool(r_or.get("val", false)), "type": "BOOLEAN"}

	var right_res: Dictionary = _eval_expr(right_node)
	if not bool(right_res.get("ok", false)):
		return {"ok": false}
	var rval: Variant = right_res.get("val")
	var rtype: String = str(right_res.get("type", ""))

	if op == "&":
		var left_is_text: bool = ltype == "STRING" or ltype == "CHAR"
		var right_is_text: bool = rtype == "STRING" or rtype == "CHAR"
		var both_text: bool = left_is_text and right_is_text
		var implicit_conversion: bool = _syllabus == "igcse_0478" and (left_is_text or right_is_text)
		if not (both_text or implicit_conversion):
			_set_error("TYPE_MISMATCH", line, col, "'&' requires STRING or CHAR operands")
			return {"ok": false}
		var left_text: String = _format_value(lval)
		var right_text: String = _format_value(rval)
		if _bounded_text_size(left_text) + _bounded_text_size(right_text) > MAX_TEXT_BYTES:
			_set_error("STRING_SIZE_LIMIT", line, col)
			return {"ok": false}
		return {"ok": true, "val": left_text + right_text, "type": "STRING"}

	if op == "+" and (ltype == "STRING" or ltype == "CHAR" or rtype == "STRING" or rtype == "CHAR"):
		_set_error("STRING_PLUS_HINT", line, col, "%s + %s" % [ltype, rtype])
		return {"ok": false}

	if op == "+" or op == "-" or op == "*" or op == "/":
		if not _is_numeric_type(ltype) or not _is_numeric_type(rtype):
			_set_error("TYPE_MISMATCH", line, col, "'%s' requires numeric operands" % op)
			return {"ok": false}
		if op == "/":
			if float(rval) == 0.0:
				_set_error("DIV_ZERO", line, col, "/")
				return {"ok": false}
			return {"ok": true, "val": float(lval) / float(rval), "type": "REAL"}
		var is_real: bool = (ltype == "REAL" or rtype == "REAL")
		if op == "+":
			return {"ok": true, "val": (float(lval) + float(rval)) if is_real else (int(lval) + int(rval)), "type": "REAL" if is_real else "INTEGER"}
		if op == "-":
			return {"ok": true, "val": (float(lval) - float(rval)) if is_real else (int(lval) - int(rval)), "type": "REAL" if is_real else "INTEGER"}
		return {"ok": true, "val": (float(lval) * float(rval)) if is_real else (int(lval) * int(rval)), "type": "REAL" if is_real else "INTEGER"}

	if op == "DIV" or op == "MOD":
		if ltype != "INTEGER" or rtype != "INTEGER":
			_set_error("TYPE_MISMATCH", line, col, "%s requires INTEGER operands" % op)
			return {"ok": false}
		var b_int: int = int(rval)
		if b_int == 0:
			_set_error("DIV_ZERO", line, col, op)
			return {"ok": false}
		var a_int: int = int(lval)
		@warning_ignore("integer_division")
		var div_res: int = a_int / b_int
		return {"ok": true, "val": div_res if op == "DIV" else (a_int % b_int), "type": "INTEGER"}

	if op == "=" or op == "<>" or op == "<" or op == "<=" or op == ">" or op == ">=":
		return _compare_values(op, lval, ltype, rval, rtype, line, col)

	_set_error("RUNTIME_ERROR", line, col, op)
	return {"ok": false}


func _compare_values(op: String, lval: Variant, ltype: String, rval: Variant, rtype: String, line: int, col: int) -> Dictionary:
	if _is_numeric_type(ltype) and _is_numeric_type(rtype):
		var a: float = float(lval)
		var b: float = float(rval)
		var res: bool = false
		match op:
			"=": res = a == b
			"<>": res = a != b
			"<": res = a < b
			"<=": res = a <= b
			">": res = a > b
			">=": res = a >= b
		return {"ok": true, "val": res, "type": "BOOLEAN"}

	if (ltype == "STRING" or ltype == "CHAR" or ltype == "DATE") and (rtype == "STRING" or rtype == "CHAR" or rtype == "DATE"):
		var sa: String = str(lval)
		var sb: String = str(rval)
		var res: bool = false
		match op:
			"=": res = sa == sb
			"<>": res = sa != sb
			"<": res = sa < sb
			"<=": res = sa <= sb
			">": res = sa > sb
			">=": res = sa >= sb
		return {"ok": true, "val": res, "type": "BOOLEAN"}

	if ltype == "BOOLEAN" and rtype == "BOOLEAN":
		if op == "=":
			return {"ok": true, "val": bool(lval) == bool(rval), "type": "BOOLEAN"}
		if op == "<>":
			return {"ok": true, "val": bool(lval) != bool(rval), "type": "BOOLEAN"}
		_set_error("TYPE_MISMATCH", line, col, "Cannot order BOOLEAN with '%s'" % op)
		return {"ok": false}

	_set_error("TYPE_MISMATCH", line, col, "Cannot compare %s and %s" % [ltype, rtype])
	return {"ok": false}


func _eval_call_expr(node: Dictionary, line: int, col: int) -> Dictionary:
	var fn_name: String = str(node.get("name", ""))
	var args_var: Variant = node.get("args", [])
	var args: Array = args_var if args_var is Array else []

	if _is_builtin(fn_name):
		return _eval_builtin(fn_name, args, line, col)

	if _procedures.has(fn_name):
		_set_error("PROC_IN_EXPR", line, col, fn_name)
		return {"ok": false}

	if not _functions.has(fn_name):
		_set_error("UNDEFINED_SUBPROGRAM", line, col, fn_name)
		return {"ok": false}

	if _call_stack.size() >= MAX_CALL_DEPTH:
		_set_error("STACK_LIMIT", line, col, str(MAX_CALL_DEPTH))
		return {"ok": false}

	var fn_var: Variant = _functions.get(fn_name, {})
	var fn_node: Dictionary = fn_var if fn_var is Dictionary else {}
	var params_var: Variant = fn_node.get("params", [])
	var params: Array = params_var if params_var is Array else []
	if args.size() != params.size():
		_set_error("ARG_COUNT_MISMATCH", line, col, "%s(%d != %d)" % [fn_name, args.size(), params.size()])
		return {"ok": false}

	var scope: Dictionary = _build_subprogram_scope(params, args, line, col)
	if _status == "error":
		return {"ok": false}

	_call_stack.append(scope)
	var fn_ctx: Dictionary = {"has_return": false, "return_val": null, "return_type": str(fn_node.get("return_type", "INTEGER"))}
	var body_var: Variant = fn_node.get("body", [])
	var body: Array = body_var if body_var is Array else []
	_exec_func_block(body, fn_ctx)
	_pop_call_scope()

	if _status == "error" or _cancelled:
		return {"ok": false}
	if not bool(fn_ctx.get("has_return", false)):
		_set_error("MISSING_RETURN", line, col, fn_name)
		return {"ok": false}
	return {"ok": true, "val": fn_ctx.get("return_val"), "type": str(fn_ctx.get("return_type", "INTEGER"))}


func _exec_func_block(stmts: Array, fn_ctx: Dictionary) -> void:
	for s_item in stmts:
		if _status != "running" or _cancelled or bool(fn_ctx.get("has_return", false)):
			return
		var elapsed_ms: int = Time.get_ticks_msec() - _start_wall_ms - _paused_wall_ms
		if elapsed_ms > MAX_WALL_MS:
			var s_dict: Dictionary = s_item if s_item is Dictionary else {}
			_set_error("TIME_LIMIT", int(s_dict.get("line", 1)), int(s_dict.get("col", 1)), str(MAX_WALL_MS))
			return
		var stmt: Dictionary = s_item if s_item is Dictionary else {}
		var line: int = int(stmt.get("line", 1))
		var col: int = int(stmt.get("col", 1))
		if not _consume_step(line, col):
			return

		var kind: String = str(stmt.get("kind", ""))
		match kind:
			"return":
				var r_res: Dictionary = _eval_expr(stmt.get("expr", {}))
				if not bool(r_res.get("ok", false)):
					return
				var expected: String = str(fn_ctx.get("return_type", "INTEGER"))
				var coerced: Dictionary = _coerce_for_type(r_res.get("val"), str(r_res.get("type", "")), expected, line, col)
				if not bool(coerced.get("ok", false)):
					return
				fn_ctx["has_return"] = true
				fn_ctx["return_val"] = coerced.get("val")
				fn_ctx["return_type"] = expected
				return
			"if":
				var cond_res: Dictionary = _eval_expr(stmt.get("cond", {}))
				if not bool(cond_res.get("ok", false)):
					return
				if str(cond_res.get("type", "")) != "BOOLEAN":
					_set_error("TYPE_MISMATCH", line, col, "IF condition must be BOOLEAN")
					return
				var branch_var: Variant = stmt.get("then_body", []) if bool(cond_res.get("val", false)) else stmt.get("else_body", [])
				var branch: Array = branch_var if branch_var is Array else []
				_exec_func_block(branch, fn_ctx)
			"while":
				var wbody_var: Variant = stmt.get("body", [])
				var wbody: Array = wbody_var if wbody_var is Array else []
				while _status == "running" and not _cancelled and not bool(fn_ctx.get("has_return", false)):
					if not _consume_step(line, col):
						return
					var wcond: Dictionary = _eval_expr(stmt.get("cond", {}))
					if not bool(wcond.get("ok", false)):
						return
					if str(wcond.get("type", "")) != "BOOLEAN":
						_set_error("TYPE_MISMATCH", line, col, "WHILE condition must be BOOLEAN")
						return
					if not bool(wcond.get("val", false)):
						break
					_exec_func_block(wbody, fn_ctx)
			"repeat":
				var rbody_var: Variant = stmt.get("body", [])
				var rbody: Array = rbody_var if rbody_var is Array else []
				while _status == "running" and not _cancelled and not bool(fn_ctx.get("has_return", false)):
					_exec_func_block(rbody, fn_ctx)
					if _status != "running" or _cancelled or bool(fn_ctx.get("has_return", false)):
						break
					if not _consume_step(line, col):
						return
					var rcond: Dictionary = _eval_expr(stmt.get("cond", {}))
					if not bool(rcond.get("ok", false)):
						return
					if str(rcond.get("type", "")) != "BOOLEAN":
						_set_error("TYPE_MISMATCH", line, col, "UNTIL condition must be BOOLEAN")
						return
					if bool(rcond.get("val", false)):
						break
			"for":
				_exec_for_in_func(stmt, fn_ctx)
			"case":
				_exec_case_in_func(stmt, fn_ctx)
			"input":
				if _input_queue.is_empty():
					_set_error("INPUT_REQUIRED", line, col, _format_target_name(stmt.get("target", {})))
					return
				_exec_input(stmt)
			"call":
				_exec_proc_sync(stmt)
			_:
				_exec_stmt(stmt)


func _exec_for_in_func(stmt: Dictionary, fn_ctx: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var var_name: String = str(stmt.get("var", ""))
	var start_res: Dictionary = _eval_expr(stmt.get("start", {}))
	if not bool(start_res.get("ok", false)):
		return
	var end_res: Dictionary = _eval_expr(stmt.get("end", {}))
	if not bool(end_res.get("ok", false)):
		return
	var step_val: Variant = 1
	var step_dict_var: Variant = stmt.get("step", {})
	var step_dict: Dictionary = step_dict_var if step_dict_var is Dictionary else {}
	if not step_dict.is_empty():
		var step_res: Dictionary = _eval_expr(step_dict)
		if not bool(step_res.get("ok", false)):
			return
		step_val = step_res.get("val")
		if not _is_numeric_type(str(step_res.get("type", ""))) or float(step_val) == 0.0:
			_set_error("INVALID_STEP", line, col)
			return
	var start_type: String = str(start_res.get("type", ""))
	if not _is_numeric_type(start_type) or not _is_numeric_type(str(end_res.get("type", ""))):
		_set_error("TYPE_MISMATCH", line, col, "FOR bounds must be numeric")
		return

	if _find_var_type(var_name) == "":
		var scope: Dictionary = _active_scope()
		var vars_dict: Dictionary = scope.get("locals", _globals) if not scope.is_empty() else _globals
		var types_dict: Dictionary = scope.get("local_types", _global_types) if not scope.is_empty() else _global_types
		vars_dict[var_name] = start_res.get("val")
		types_dict[var_name] = start_type
	else:
		if not _write_var(var_name, start_res.get("val"), start_type, line, col):
			return

	var end_num: float = float(end_res.get("val", 0))
	var step_num: float = float(step_val)
	var fbody_var: Variant = stmt.get("body", [])
	var fbody: Array = fbody_var if fbody_var is Array else []
	while _status == "running" and not _cancelled and not bool(fn_ctx.get("has_return", false)):
		if not _consume_step(line, col):
			return
		var cur_res: Dictionary = _read_var(var_name, line, col)
		if not bool(cur_res.get("ok", false)):
			return
		var cur_num: float = float(cur_res.get("val", 0))
		var keep: bool = (cur_num <= end_num) if step_num > 0.0 else (cur_num >= end_num)
		if not keep:
			break
		_exec_func_block(fbody, fn_ctx)
		if _status != "running" or _cancelled or bool(fn_ctx.get("has_return", false)):
			break
		var cur_after: Dictionary = _read_var(var_name, line, col)
		if not bool(cur_after.get("ok", false)):
			return
		var nxt_v: Variant = _add_numeric(cur_after.get("val"), step_val)
		if not _write_var(var_name, nxt_v, _infer_type(nxt_v), line, col):
			return


func _exec_case_in_func(stmt: Dictionary, fn_ctx: Dictionary) -> void:
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	var sel_res: Dictionary = _eval_expr(stmt.get("expr", {}))
	if not bool(sel_res.get("ok", false)):
		return
	var sel_val: Variant = sel_res.get("val")
	var sel_type: String = str(sel_res.get("type", ""))
	var arms_var: Variant = stmt.get("arms", [])
	var arms: Array = arms_var if arms_var is Array else []
	for arm_item in arms:
		var arm: Dictionary = arm_item if arm_item is Dictionary else {}
		var matchers_var: Variant = arm.get("matchers", [])
		var matchers: Array = matchers_var if matchers_var is Array else []
		var matched: bool = false
		for m_item in matchers:
			var matcher: Dictionary = m_item if m_item is Dictionary else {}
			if str(matcher.get("kind", "value")) == "value":
				var mv_res: Dictionary = _eval_expr(matcher.get("expr", {}))
				if not bool(mv_res.get("ok", false)):
					return
				var cmp_res: Dictionary = _compare_values("=", sel_val, sel_type, mv_res.get("val"), str(mv_res.get("type", "")), line, col)
				if not bool(cmp_res.get("ok", false)):
					return
				if bool(cmp_res.get("val", false)):
					matched = true
					break
			else:
				var lo_res: Dictionary = _eval_expr(matcher.get("low", {}))
				if not bool(lo_res.get("ok", false)):
					return
				var hi_res: Dictionary = _eval_expr(matcher.get("high", {}))
				if not bool(hi_res.get("ok", false)):
					return
				var ge_res: Dictionary = _compare_values(">=", sel_val, sel_type, lo_res.get("val"), str(lo_res.get("type", "")), line, col)
				if not bool(ge_res.get("ok", false)):
					return
				var le_res: Dictionary = _compare_values("<=", sel_val, sel_type, hi_res.get("val"), str(hi_res.get("type", "")), line, col)
				if not bool(le_res.get("ok", false)):
					return
				if bool(ge_res.get("val", false)) and bool(le_res.get("val", false)):
					matched = true
					break
		if matched:
			var ab_var: Variant = arm.get("body", [])
			var ab: Array = ab_var if ab_var is Array else []
			_exec_func_block(ab, fn_ctx)
			return
	var ow_var: Variant = stmt.get("otherwise_body", [])
	var ow: Array = ow_var if ow_var is Array else []
	_exec_func_block(ow, fn_ctx)


func _exec_proc_sync(stmt: Dictionary) -> void:
	var proc_name: String = str(stmt.get("name", ""))
	var line: int = int(stmt.get("line", 1))
	var col: int = int(stmt.get("col", 1))
	if _functions.has(proc_name):
		_set_error("CALL_ON_FUNCTION", line, col, proc_name)
		return
	if not _procedures.has(proc_name):
		_set_error("UNDEFINED_SUBPROGRAM", line, col, proc_name)
		return
	if _call_stack.size() >= MAX_CALL_DEPTH:
		_set_error("STACK_LIMIT", line, col, str(MAX_CALL_DEPTH))
		return
	var proc_var: Variant = _procedures.get(proc_name, {})
	var proc_node: Dictionary = proc_var if proc_var is Dictionary else {}
	var params_var: Variant = proc_node.get("params", [])
	var params: Array = params_var if params_var is Array else []
	var args_var: Variant = stmt.get("args", [])
	var args: Array = args_var if args_var is Array else []
	if args.size() != params.size():
		_set_error("ARG_COUNT_MISMATCH", line, col, "%s(%d != %d)" % [proc_name, args.size(), params.size()])
		return
	var scope: Dictionary = _build_subprogram_scope(params, args, line, col)
	if _status == "error":
		return
	_call_stack.append(scope)
	var dummy_ctx: Dictionary = {"has_return": false, "return_val": null, "return_type": "VOID"}
	var pbody_var: Variant = proc_node.get("body", [])
	var pbody: Array = pbody_var if pbody_var is Array else []
	_exec_func_block(pbody, dummy_ctx)
	_pop_call_scope()


# --- Built-in Functions ---

const _BUILTINS: Dictionary = {
	"LENGTH": true,
	"SUBSTRING": true,
	"MID": true,
	"RIGHT": true,
	"LCASE": true,
	"UCASE": true,
	"ROUND": true,
	"INT": true,
	"RANDOM": true,
	"RAND": true,
	"DIV": true,
	"MOD": true,
	"EOF": true,
	"NUM_TO_STRING": true,
	"STRING_TO_NUM": true,
	"IS_NUM": true
}


func _is_builtin(name: String) -> bool:
	return _BUILTINS.has(name)


func _eval_builtin(name: String, args: Array, line: int, col: int) -> Dictionary:
	var evaled: Array[Dictionary] = []
	for a_item in args:
		var a_node: Dictionary = a_item if a_item is Dictionary else {}
		var res: Dictionary = _eval_expr(a_node)
		if not bool(res.get("ok", false)):
			return {"ok": false}
		evaled.append(res)

	match name:
		"LENGTH":
			if evaled.size() != 1:
				_set_error("ARG_COUNT_MISMATCH", line, col, "LENGTH expects 1 argument")
				return {"ok": false}
			var t0: String = str(evaled[0].get("type", ""))
			if t0 != "STRING" and t0 != "CHAR":
				_set_error("TYPE_MISMATCH", line, col, "LENGTH expects STRING")
				return {"ok": false}
			return {"ok": true, "val": str(evaled[0].get("val", "")).length(), "type": "INTEGER"}

		"SUBSTRING", "MID":
			if evaled.size() != 3:
				_set_error("ARG_COUNT_MISMATCH", line, col, "%s expects 3 arguments" % name)
				return {"ok": false}
			var s_type: String = str(evaled[0].get("type", ""))
			var st_type: String = str(evaled[1].get("type", ""))
			var ln_type: String = str(evaled[2].get("type", ""))
			if (s_type != "STRING" and s_type != "CHAR") or st_type != "INTEGER" or ln_type != "INTEGER":
				_set_error("TYPE_MISMATCH", line, col, "%s(STRING, INTEGER, INTEGER)" % name)
				return {"ok": false}
			var s: String = str(evaled[0].get("val", ""))
			var start_idx: int = int(evaled[1].get("val", 0))
			var sub_len: int = int(evaled[2].get("val", 0))
			if start_idx < 1 or sub_len < 0 or start_idx - 1 + sub_len > s.length():
				_set_error("INDEX_OUT_OF_RANGE", line, col, "%s(%d, %d)" % [name, start_idx, sub_len])
				return {"ok": false}
			return {"ok": true, "val": s.substr(start_idx - 1, sub_len), "type": "STRING"}

		"RIGHT":
			if evaled.size() != 2:
				_set_error("ARG_COUNT_MISMATCH", line, col, "RIGHT expects 2 arguments")
				return {"ok": false}
			var rs_type: String = str(evaled[0].get("type", ""))
			var rl_type: String = str(evaled[1].get("type", ""))
			if (rs_type != "STRING" and rs_type != "CHAR") or rl_type != "INTEGER":
				_set_error("TYPE_MISMATCH", line, col, "RIGHT(STRING, INTEGER)")
				return {"ok": false}
			var rs: String = str(evaled[0].get("val", ""))
			var rlen: int = int(evaled[1].get("val", 0))
			if rlen < 0 or rlen > rs.length():
				_set_error("INDEX_OUT_OF_RANGE", line, col, "RIGHT(%d)" % rlen)
				return {"ok": false}
			return {"ok": true, "val": rs.substr(rs.length() - rlen, rlen), "type": "STRING"}

		"LCASE":
			if evaled.size() != 1:
				_set_error("ARG_COUNT_MISMATCH", line, col, "LCASE expects 1 argument")
				return {"ok": false}
			var lt: String = str(evaled[0].get("type", ""))
			if lt != "STRING" and lt != "CHAR":
				_set_error("TYPE_MISMATCH", line, col, "LCASE expects CHAR or STRING")
				return {"ok": false}
			return {"ok": true, "val": str(evaled[0].get("val", "")).to_lower(), "type": lt}

		"UCASE":
			if evaled.size() != 1:
				_set_error("ARG_COUNT_MISMATCH", line, col, "UCASE expects 1 argument")
				return {"ok": false}
			var ut: String = str(evaled[0].get("type", ""))
			if ut != "STRING" and ut != "CHAR":
				_set_error("TYPE_MISMATCH", line, col, "UCASE expects CHAR or STRING")
				return {"ok": false}
			return {"ok": true, "val": str(evaled[0].get("val", "")).to_upper(), "type": ut}

		"ROUND":
			if evaled.size() != 2:
				_set_error("ARG_COUNT_MISMATCH", line, col, "ROUND expects 2 arguments")
				return {"ok": false}
			if not _is_numeric_type(str(evaled[0].get("type", ""))) or str(evaled[1].get("type", "")) != "INTEGER":
				_set_error("TYPE_MISMATCH", line, col, "ROUND(REAL, INTEGER)")
				return {"ok": false}
			var rx: float = float(evaled[0].get("val", 0.0))
			var places: int = int(evaled[1].get("val", 0))
			if places < 0:
				_set_error("INDEX_OUT_OF_RANGE", line, col, "ROUND places < 0")
				return {"ok": false}
			var factor: float = pow(10.0, float(places))
			var rounded: float = round(rx * factor) / factor
			return {"ok": true, "val": rounded, "type": "REAL"}

		"INT":
			if evaled.size() != 1:
				_set_error("ARG_COUNT_MISMATCH", line, col, "INT expects 1 argument")
				return {"ok": false}
			if not _is_numeric_type(str(evaled[0].get("type", ""))):
				_set_error("TYPE_MISMATCH", line, col, "INT expects numeric argument")
				return {"ok": false}
			return {"ok": true, "val": int(float(evaled[0].get("val", 0.0))), "type": "INTEGER"}

		"RANDOM":
			if evaled.size() != 0:
				_set_error("ARG_COUNT_MISMATCH", line, col, "RANDOM expects 0 arguments")
				return {"ok": false}
			return {"ok": true, "val": randf(), "type": "REAL"}

		"RAND":
			if evaled.size() != 1:
				_set_error("ARG_COUNT_MISMATCH", line, col, "RAND expects 1 argument")
				return {"ok": false}
			if not _is_numeric_type(str(evaled[0].get("type", ""))):
				_set_error("TYPE_MISMATCH", line, col, "RAND expects numeric argument")
				return {"ok": false}
			var lim: float = float(evaled[0].get("val", 0.0))
			if lim <= 0.0:
				_set_error("INDEX_OUT_OF_RANGE", line, col, "RAND(x) requires x > 0")
				return {"ok": false}
			var r_val: float = randf() * lim
			if r_val >= lim:
				r_val = lim * 0.999999
			return {"ok": true, "val": r_val, "type": "REAL"}

		"DIV", "MOD":
			if evaled.size() != 2:
				_set_error("ARG_COUNT_MISMATCH", line, col, "%s expects 2 arguments" % name)
				return {"ok": false}
			if str(evaled[0].get("type", "")) != "INTEGER" or str(evaled[1].get("type", "")) != "INTEGER":
				_set_error("TYPE_MISMATCH", line, col, "%s(INTEGER, INTEGER)" % name)
				return {"ok": false}
			var da: int = int(evaled[0].get("val", 0))
			var db: int = int(evaled[1].get("val", 0))
			if db == 0:
				_set_error("DIV_ZERO", line, col, name)
				return {"ok": false}
			@warning_ignore("integer_division")
			var q: int = da / db
			return {"ok": true, "val": q if name == "DIV" else (da % db), "type": "INTEGER"}

		"EOF":
			if evaled.size() != 1:
				_set_error("ARG_COUNT_MISMATCH", line, col, "EOF expects 1 argument")
				return {"ok": false}
			if str(evaled[0].get("type", "")) != "STRING":
				_set_error("TYPE_MISMATCH", line, col, "EOF expects STRING filename")
				return {"ok": false}
			var fname: String = str(evaled[0].get("val", ""))
			if not _open_files.has(fname):
				_set_error("FILE_NOT_OPEN", line, col, fname)
				return {"ok": false}
			var handle: Dictionary = _open_files[fname]
			if str(handle.get("mode", "")) != "READ":
				_set_error("FILE_MODE_ERROR", line, col, fname)
				return {"ok": false}
			var lines_var: Variant = handle.get("lines", [])
			var lines: Array = lines_var if lines_var is Array else []
			var cursor: int = int(handle.get("cursor", 0))
			return {"ok": true, "val": cursor >= lines.size(), "type": "BOOLEAN"}

		"NUM_TO_STRING":
			if evaled.size() != 1:
				_set_error("ARG_COUNT_MISMATCH", line, col, "NUM_TO_STRING expects 1 argument")
				return {"ok": false}
			if not _is_numeric_type(str(evaled[0].get("type", ""))):
				_set_error("TYPE_MISMATCH", line, col, "NUM_TO_STRING expects INTEGER or REAL")
				return {"ok": false}
			return {"ok": true, "val": _format_value(evaled[0].get("val")), "type": "STRING"}

		"STRING_TO_NUM":
			if evaled.size() != 1:
				_set_error("ARG_COUNT_MISMATCH", line, col, "STRING_TO_NUM expects 1 argument")
				return {"ok": false}
			var st: String = str(evaled[0].get("type", ""))
			if st != "STRING" and st != "CHAR":
				_set_error("TYPE_MISMATCH", line, col, "STRING_TO_NUM expects STRING")
				return {"ok": false}
			var raw: String = str(evaled[0].get("val", "")).strip_edges()
			if raw.is_valid_int():
				return {"ok": true, "val": raw.to_int(), "type": "INTEGER"}
			if raw.is_valid_float():
				return {"ok": true, "val": raw.to_float(), "type": "REAL"}
			_set_error("INVALID_CONVERSION", line, col, raw)
			return {"ok": false}

		"IS_NUM":
			if evaled.size() != 1:
				_set_error("ARG_COUNT_MISMATCH", line, col, "IS_NUM expects 1 argument")
				return {"ok": false}
			var it: String = str(evaled[0].get("type", ""))
			if it != "STRING" and it != "CHAR":
				_set_error("TYPE_MISMATCH", line, col, "IS_NUM expects STRING")
				return {"ok": false}
			var iraw: String = str(evaled[0].get("val", "")).strip_edges()
			return {"ok": true, "val": iraw.is_valid_int() or iraw.is_valid_float(), "type": "BOOLEAN"}

	_set_error("UNDEFINED_SUBPROGRAM", line, col, name)
	return {"ok": false}


# --- Scope, Variable, and Array Helpers ---

func _read_var(name: String, line: int, col: int) -> Dictionary:
	if not _call_stack.is_empty():
		var top: Dictionary = _call_stack[_call_stack.size() - 1]
		var byref_dict: Dictionary = top.get("byref", {})
		if byref_dict.has(name):
			var ref: Dictionary = byref_dict[name]
			if bool(ref.get("is_index", false)):
				return _read_ref_index(ref, line, col)
			var ref_scope: Dictionary = ref.get("scope", {})
			var ref_name: String = str(ref.get("name", ""))
			var rvars: Dictionary = ref_scope.get("locals", _globals) if not ref_scope.is_empty() else _globals
			var rtypes: Dictionary = ref_scope.get("local_types", _global_types) if not ref_scope.is_empty() else _global_types
			if rvars.has(ref_name):
				var rv: Variant = rvars[ref_name]
				var rt: String = str(rtypes.get(ref_name, _infer_type(rv)))
				return {"ok": true, "val": rv, "type": rt}

		var locals: Dictionary = top.get("locals", {})
		var local_types: Dictionary = top.get("local_types", {})
		if locals.has(name):
			var lv: Variant = locals[name]
			var lt: String = str(local_types.get(name, _infer_type(lv)))
			return {"ok": true, "val": lv, "type": lt}

	if _globals.has(name):
		var gv: Variant = _globals[name]
		var gt: String = str(_global_types.get(name, _infer_type(gv)))
		return {"ok": true, "val": gv, "type": gt}

	_set_error("UNDEFINED_VAR", line, col, name)
	return {"ok": false}


func _write_var(name: String, val: Variant, val_type: String, line: int, col: int) -> bool:
	if not _call_stack.is_empty():
		var top: Dictionary = _call_stack[_call_stack.size() - 1]
		var byref_dict: Dictionary = top.get("byref", {})
		if byref_dict.has(name):
			var ref: Dictionary = byref_dict[name]
			if bool(ref.get("is_index", false)):
				return _write_ref_index(ref, val, val_type, line, col)
			var ref_scope: Dictionary = ref.get("scope", {})
			var ref_name: String = str(ref.get("name", ""))
			var rvars: Dictionary = ref_scope.get("locals", _globals) if not ref_scope.is_empty() else _globals
			var rtypes: Dictionary = ref_scope.get("local_types", _global_types) if not ref_scope.is_empty() else _global_types
			var rconsts: Dictionary = ref_scope.get("local_consts", _global_consts) if not ref_scope.is_empty() else _global_consts
			if rconsts.has(ref_name):
				_set_error("CONSTANT_REASSIGN", line, col, ref_name)
				return false
			var expected: String = str(rtypes.get(ref_name, ""))
			if expected != "":
				var coerced: Dictionary = _coerce_for_type(val, val_type, expected, line, col)
				if not bool(coerced.get("ok", false)):
					return false
				rvars[ref_name] = coerced.get("val")
			else:
				rvars[ref_name] = val
				rtypes[ref_name] = val_type
			return true

		var local_consts: Dictionary = top.get("local_consts", {})
		if local_consts.has(name):
			_set_error("CONSTANT_REASSIGN", line, col, name)
			return false

		var locals: Dictionary = top.get("locals", {})
		var local_types: Dictionary = top.get("local_types", {})
		if locals.has(name) or local_types.has(name):
			var lexp: String = str(local_types.get(name, ""))
			if lexp != "":
				var lcoerced: Dictionary = _coerce_for_type(val, val_type, lexp, line, col)
				if not bool(lcoerced.get("ok", false)):
					return false
				locals[name] = lcoerced.get("val")
			else:
				locals[name] = val
				local_types[name] = val_type
			return true

	if _global_consts.has(name):
		_set_error("CONSTANT_REASSIGN", line, col, name)
		return false

	if _globals.has(name) or _global_types.has(name):
		var gexp: String = str(_global_types.get(name, ""))
		if gexp != "":
			var gcoerced: Dictionary = _coerce_for_type(val, val_type, gexp, line, col)
			if not bool(gcoerced.get("ok", false)):
				return false
			_globals[name] = gcoerced.get("val")
		else:
			_globals[name] = val
			_global_types[name] = val_type
		return true

	# Undeclared variable assignment
	if _syllabus == "alevel_9618":
		_set_error("UNDEFINED_VAR", line, col, name)
		return false

	if not _call_stack.is_empty():
		var top: Dictionary = _call_stack[_call_stack.size() - 1]
		var locals: Dictionary = top.get("locals", {})
		var local_types: Dictionary = top.get("local_types", {})
		locals[name] = val
		local_types[name] = val_type
	else:
		_globals[name] = val
		_global_types[name] = val_type
	return true


func _find_var_type(name: String) -> String:
	if not _call_stack.is_empty():
		var top: Dictionary = _call_stack[_call_stack.size() - 1]
		var byref_dict: Dictionary = top.get("byref", {})
		if byref_dict.has(name):
			var ref: Dictionary = byref_dict[name]
			if bool(ref.get("is_index", false)):
				var owner: Dictionary = _find_array_owner(str(ref.get("name", "")))
				var arr_obj: Dictionary = owner.get("array", {})
				return str(arr_obj.get("type", ""))
			var ref_scope: Dictionary = ref.get("scope", {})
			var ref_name: String = str(ref.get("name", ""))
			var rtypes: Dictionary = ref_scope.get("local_types", _global_types) if not ref_scope.is_empty() else _global_types
			return str(rtypes.get(ref_name, ""))
		var local_types: Dictionary = top.get("local_types", {})
		if local_types.has(name):
			return str(local_types.get(name, ""))
	return str(_global_types.get(name, ""))


func _find_array_dict(name: String) -> Dictionary:
	var owner: Dictionary = _find_array_owner(name)
	if owner.is_empty():
		return {}
	return owner.get("array", {})


func _find_array_owner(name: String) -> Dictionary:
	if not _call_stack.is_empty():
		var top: Dictionary = _call_stack[_call_stack.size() - 1]
		var byref_dict: Dictionary = top.get("byref", {})
		if byref_dict.has(name):
			var ref: Dictionary = byref_dict[name]
			if bool(ref.get("is_array", false)):
				var ref_scope: Dictionary = ref.get("scope", {})
				var ref_name: String = str(ref.get("name", ""))
				var rarrays: Dictionary = ref_scope.get("local_arrays", _global_arrays) if not ref_scope.is_empty() else _global_arrays
				if rarrays.has(ref_name):
					return {"scope": ref_scope, "array": rarrays[ref_name]}
		var local_arrays: Dictionary = top.get("local_arrays", {})
		if local_arrays.has(name):
			return {"scope": top, "array": local_arrays[name]}
	if _global_arrays.has(name):
		return {"scope": {}, "array": _global_arrays[name]}
	return {}


func _eval_indices(idx_nodes_var: Variant, line: int, col: int) -> Array[int]:
	var idx_nodes: Array = idx_nodes_var if idx_nodes_var is Array else []
	var out: Array[int] = []
	for idx_item in idx_nodes:
		var res: Dictionary = _eval_expr(idx_item if idx_item is Dictionary else {})
		if not bool(res.get("ok", false)):
			return []
		if str(res.get("type", "")) != "INTEGER":
			_set_error("TYPE_MISMATCH", line, col, "Array index must be INTEGER")
			return []
		out.append(int(res.get("val", 0)))
	return out


func _validate_array_indices(arr_obj: Dictionary, indices: Array[int], name: String, line: int, col: int) -> bool:
	var dims: int = int(arr_obj.get("dims", 1))
	if indices.size() != dims:
		_set_error("ARRAY_DIM_MISMATCH", line, col, "%s expects %d index(es), got %d" % [name, dims, indices.size()])
		return false
	var bounds_var: Variant = arr_obj.get("bounds", [])
	var bounds: Array = bounds_var if bounds_var is Array else []
	for d in range(dims):
		var b_pair: Array = bounds[d]
		var lo: int = int(b_pair[0])
		var hi: int = int(b_pair[1])
		var idx: int = indices[d]
		if idx < lo or idx > hi:
			_set_error("ARRAY_BOUNDS", line, col, "%s[%d] outside [%d:%d]" % [name, idx, lo, hi])
			return false
	return true


func _read_array_elem(node: Dictionary, line: int, col: int) -> Dictionary:
	var name: String = str(node.get("name", ""))
	var indices: Array[int] = _eval_indices(node.get("indices", []), line, col)
	if _status == "error":
		return {"ok": false}
	var owner: Dictionary = _find_array_owner(name)
	if owner.is_empty():
		_set_error("NOT_AN_ARRAY", line, col, name)
		return {"ok": false}
	var arr_obj: Dictionary = owner.get("array", {})
	if not _validate_array_indices(arr_obj, indices, name, line, col):
		return {"ok": false}
	var elem_type: String = str(arr_obj.get("type", "INTEGER"))
	var bounds: Array = arr_obj.get("bounds", [])
	var values: Array = arr_obj.get("values", [])
	if int(arr_obj.get("dims", 1)) == 1:
		var b0: Array = bounds[0]
		var off0: int = indices[0] - int(b0[0])
		return {"ok": true, "val": values[off0], "type": elem_type}
	var b0: Array = bounds[0]
	var b1: Array = bounds[1]
	var r_off: int = indices[0] - int(b0[0])
	var c_off: int = indices[1] - int(b1[0])
	var row_arr: Array = values[r_off]
	return {"ok": true, "val": row_arr[c_off], "type": elem_type}


func _write_array_elem(name: String, indices: Array[int], val: Variant, val_type: String, line: int, col: int) -> bool:
	var owner: Dictionary = _find_array_owner(name)
	if owner.is_empty():
		_set_error("NOT_AN_ARRAY", line, col, name)
		return false
	var arr_obj: Dictionary = owner.get("array", {})
	if not _validate_array_indices(arr_obj, indices, name, line, col):
		return false
	var elem_type: String = str(arr_obj.get("type", "INTEGER"))
	var coerced: Dictionary = _coerce_for_type(val, val_type, elem_type, line, col)
	if not bool(coerced.get("ok", false)):
		return false
	var cval: Variant = coerced.get("val")
	var bounds: Array = arr_obj.get("bounds", [])
	var values: Array = arr_obj.get("values", [])
	if int(arr_obj.get("dims", 1)) == 1:
		var b0: Array = bounds[0]
		values[indices[0] - int(b0[0])] = cval
		arr_obj["last_written"] = [indices[0]]
	else:
		var b0: Array = bounds[0]
		var b1: Array = bounds[1]
		var row_arr: Array = values[indices[0] - int(b0[0])]
		row_arr[indices[1] - int(b1[0])] = cval
		arr_obj["last_written"] = [indices[0], indices[1]]
	return true


func _read_ref_index(ref: Dictionary, line: int, col: int) -> Dictionary:
	var ref_scope: Dictionary = ref.get("scope", {})
	var rname: String = str(ref.get("name", ""))
	var rarrays: Dictionary = ref_scope.get("local_arrays", _global_arrays) if not ref_scope.is_empty() else _global_arrays
	var arr_obj: Dictionary = rarrays.get(rname, {})
	var indices_var: Variant = ref.get("indices", [])
	var indices: Array = indices_var if indices_var is Array else []
	var elem_type: String = str(arr_obj.get("type", "INTEGER"))
	var bounds: Array = arr_obj.get("bounds", [])
	var values: Array = arr_obj.get("values", [])
	if int(arr_obj.get("dims", 1)) == 1:
		var b0: Array = bounds[0]
		return {"ok": true, "val": values[int(indices[0]) - int(b0[0])], "type": elem_type}
	var b0: Array = bounds[0]
	var b1: Array = bounds[1]
	var row_arr: Array = values[int(indices[0]) - int(b0[0])]
	return {"ok": true, "val": row_arr[int(indices[1]) - int(b1[0])], "type": elem_type}


func _write_ref_index(ref: Dictionary, val: Variant, val_type: String, line: int, col: int) -> bool:
	var ref_scope: Dictionary = ref.get("scope", {})
	var rname: String = str(ref.get("name", ""))
	var rarrays: Dictionary = ref_scope.get("local_arrays", _global_arrays) if not ref_scope.is_empty() else _global_arrays
	var arr_obj: Dictionary = rarrays.get(rname, {})
	var indices_var: Variant = ref.get("indices", [])
	var indices: Array = indices_var if indices_var is Array else []
	var elem_type: String = str(arr_obj.get("type", "INTEGER"))
	var coerced: Dictionary = _coerce_for_type(val, val_type, elem_type, line, col)
	if not bool(coerced.get("ok", false)):
		return false
	var cval: Variant = coerced.get("val")
	var bounds: Array = arr_obj.get("bounds", [])
	var values: Array = arr_obj.get("values", [])
	if int(arr_obj.get("dims", 1)) == 1:
		var b0: Array = bounds[0]
		values[int(indices[0]) - int(b0[0])] = cval
		arr_obj["last_written"] = [int(indices[0])]
	else:
		var b0: Array = bounds[0]
		var b1: Array = bounds[1]
		var row_arr: Array = values[int(indices[0]) - int(b0[0])]
		row_arr[int(indices[1]) - int(b1[0])] = cval
		arr_obj["last_written"] = [int(indices[0]), int(indices[1])]
	return true


func _assign_to_target(target: Dictionary, val: Variant, val_type: String, line: int, col: int) -> bool:
	var tkind: String = str(target.get("kind", "var"))
	var name: String = str(target.get("name", ""))
	if tkind == "var":
		if not _write_var(name, val, val_type, line, col):
			return false
		_record_trace(line, "assign", {name: _format_value(val)}, "")
		return true

	var indices: Array[int] = _eval_indices(target.get("indices", []), line, col)
	if _status == "error":
		return false
	if not _write_array_elem(name, indices, val, val_type, line, col):
		return false
	var idx_str: String = "%s[%s]" % [name, ", ".join(PackedStringArray(indices.map(func(x: int) -> String: return str(x))))]
	_record_trace(line, "assign_array", {idx_str: _format_value(val)}, "")
	return true


func _pop_call_scope() -> void:
	if _call_stack.is_empty():
		return
	var scope_var: Variant = _call_stack.pop_back()
	if not (scope_var is Dictionary):
		return
	var scope: Dictionary = scope_var
	var local_arrays_var: Variant = scope.get("local_arrays", {})
	if local_arrays_var is Dictionary:
		for k in local_arrays_var.keys():
			var arr_var: Variant = local_arrays_var[k]
			if arr_var is Dictionary:
				var bounds_var: Variant = arr_var.get("bounds", [])
				if bounds_var is Array:
					var count: int = 1
					for pair_var in bounds_var:
						if pair_var is Array and pair_var.size() == 2:
							count *= maxi(0, int(pair_var[1]) - int(pair_var[0]) + 1)
					_total_array_elements = maxi(0, _total_array_elements - count)


func _validate_input_target(target: Dictionary, line: int, col: int) -> bool:
	var tkind: String = str(target.get("kind", "var"))
	var name: String = str(target.get("name", ""))
	if tkind == "var":
		var scope: Dictionary = _active_scope()
		if not scope.is_empty():
			var lconsts_var: Variant = scope.get("local_consts", {})
			if lconsts_var is Dictionary and lconsts_var.has(name):
				_set_error("CONSTANT_REASSIGN", line, col, name)
				return false
		if _global_consts.has(name):
			_set_error("CONSTANT_REASSIGN", line, col, name)
			return false
		if _syllabus == "alevel_9618" and _find_var_type(name) == "":
			_set_error("UNDEFINED_VAR", line, col, name)
			return false
		return true
	var owner: Dictionary = _find_array_owner(name)
	if owner.is_empty():
		_set_error("NOT_AN_ARRAY", line, col, name)
		return false
	return true


func _assign_input_to_target(target: Dictionary, raw_text: String) -> bool:
	var line: int = int(target.get("line", 1))
	var col: int = int(target.get("col", 1))
	var tkind: String = str(target.get("kind", "var"))
	var name: String = str(target.get("name", ""))

	var declared_type: String = ""
	if tkind == "var":
		declared_type = _find_var_type(name)
	else:
		var owner: Dictionary = _find_array_owner(name)
		var arr_obj: Dictionary = owner.get("array", {})
		declared_type = str(arr_obj.get("type", ""))

	var parsed_val: Variant = raw_text
	var parsed_type: String = "STRING"
	var trimmed: String = raw_text.strip_edges()

	if declared_type == "INTEGER":
		if not trimmed.is_valid_int():
			_set_error("TYPE_MISMATCH", line, col, "INPUT expected INTEGER, got '%s'" % raw_text)
			return false
		parsed_val = trimmed.to_int()
		parsed_type = "INTEGER"
	elif declared_type == "REAL":
		if not (trimmed.is_valid_float() or trimmed.is_valid_int()):
			_set_error("TYPE_MISMATCH", line, col, "INPUT expected REAL, got '%s'" % raw_text)
			return false
		parsed_val = trimmed.to_float()
		parsed_type = "REAL"
	elif declared_type == "BOOLEAN":
		var up: String = trimmed.to_upper()
		if up != "TRUE" and up != "FALSE":
			_set_error("TYPE_MISMATCH", line, col, "INPUT expected BOOLEAN (TRUE/FALSE), got '%s'" % raw_text)
			return false
		parsed_val = (up == "TRUE")
		parsed_type = "BOOLEAN"
	elif declared_type == "CHAR":
		if raw_text.length() != 1:
			_set_error("TYPE_MISMATCH", line, col, "INPUT expected single CHAR, got '%s'" % raw_text)
			return false
		parsed_val = raw_text
		parsed_type = "CHAR"
	elif declared_type == "STRING" or declared_type == "DATE":
		parsed_val = raw_text
		parsed_type = declared_type
	else:
		# Undeclared variable in igcse_0478: smart literal inference
		var up: String = trimmed.to_upper()
		if up == "TRUE":
			parsed_val = true
			parsed_type = "BOOLEAN"
		elif up == "FALSE":
			parsed_val = false
			parsed_type = "BOOLEAN"
		elif trimmed.is_valid_int():
			parsed_val = trimmed.to_int()
			parsed_type = "INTEGER"
		elif trimmed.is_valid_float():
			parsed_val = trimmed.to_float()
			parsed_type = "REAL"
		else:
			parsed_val = raw_text
			parsed_type = "STRING"

	return _assign_to_target(target, parsed_val, parsed_type, line, col)


func _format_target_name(target: Dictionary) -> String:
	var name: String = str(target.get("name", ""))
	if str(target.get("kind", "var")) == "index":
		return "%s[...]" % name
	return name


func _coerce_for_type(val: Variant, actual_type: String, expected_type: String, line: int, col: int) -> Dictionary:
	if expected_type == "" or actual_type == expected_type:
		return {"ok": true, "val": val}
	if expected_type == "REAL" and actual_type == "INTEGER":
		return {"ok": true, "val": float(val)}
	if expected_type == "STRING" and actual_type == "CHAR":
		return {"ok": true, "val": str(val)}
	if expected_type == "CHAR" and actual_type == "STRING":
		var s: String = str(val)
		if s.length() == 1:
			return {"ok": true, "val": s}
	if expected_type == "DATE" and actual_type == "STRING":
		return {"ok": true, "val": str(val)}
	_set_error("TYPE_MISMATCH", line, col, "expected %s, got %s" % [expected_type, actual_type])
	return {"ok": false}


func _default_value_for(data_type: String) -> Variant:
	match data_type:
		"INTEGER":
			return 0
		"REAL":
			return 0.0
		"BOOLEAN":
			return false
		"CHAR", "STRING", "DATE":
			return ""
		_:
			return 0


func _is_numeric_type(t: String) -> bool:
	return t == "INTEGER" or t == "REAL"


func _infer_type(val: Variant) -> String:
	match typeof(val):
		TYPE_INT:
			return "INTEGER"
		TYPE_FLOAT:
			return "REAL"
		TYPE_BOOL:
			return "BOOLEAN"
		TYPE_STRING:
			return "STRING"
		_:
			return "INTEGER"


func _add_numeric(a: Variant, b: Variant) -> Variant:
	if typeof(a) == TYPE_FLOAT or typeof(b) == TYPE_FLOAT:
		return float(a) + float(b)
	return int(a) + int(b)


func _format_value(val: Variant) -> String:
	if typeof(val) == TYPE_BOOL:
		return "TRUE" if bool(val) else "FALSE"
	return str(val)


func _bounded_text_size(value: String) -> int:
	# A codepoint takes at least one UTF-8 byte; don't encode an already oversize buffer.
	if value.length() > MAX_TEXT_BYTES:
		return MAX_TEXT_BYTES + 1
	return value.to_utf8_buffer().size()


func _snapshot_variables() -> Dictionary:
	var out: Dictionary = {}
	for k in _globals.keys():
		out[str(k)] = _globals[k]
	return out


func _snapshot_arrays() -> Dictionary:
	var out: Dictionary = {}
	for k in _global_arrays.keys():
		var arr_var: Variant = _global_arrays[k]
		if arr_var is Dictionary:
			out[str(k)] = arr_var.duplicate(true)
	return out
