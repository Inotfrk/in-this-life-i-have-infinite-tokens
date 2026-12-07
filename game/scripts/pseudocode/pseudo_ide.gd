extends Control
## 编 · PseudoIde (plan §2.2.6, CD-01..08).
## Minimal VS Code-inspired pseudocode IDE adapted to Warm Paper / Soft Graphite.
## Pure-GDScript safe preview interpreter (zero Expression / OS.execute),
## OutputView.bbcode_enabled = false, >=48x44 SymbolBar, FDE/TLS PrincipleSlot,
## and duck-typed `bind_shell(shell)`.

signal program_ran(ok: bool, output: String)
signal principle_toggled(active: bool)
signal progress_changed(ratio: float)

const UI := preload("res://scripts/core/ui_kit.gd")
const ThemeScript := preload("res://scripts/core/theme_manager.gd")
const ContractScript := preload("res://scripts/core/module_contract.gd")
const LESSON_ID := "cd-pseudo-run"
const MAX_EXEC_STEPS := 256

const DEFAULT_FILES := {
	"01_hello.psc": "// 第一课：变量与输出\nname <- \"小机灵\"\nscore <- 10 + 5\nOUTPUT \"你好，\", name\nOUTPUT \"当前得分：\", score\n",
	"02_loop.psc": "// 第二课：WHILE 循环累加\nsum <- 0\ni <- 1\nWHILE i <= 5 DO\n    sum <- sum + i\n    i <- i + 1\nENDWHILE\nOUTPUT \"1 到 5 的和 = \", sum\n",
	"03_branch.psc": "// 第三课：IF 条件判断\ntemp <- 78\nIF temp >= 75 THEN\n    OUTPUT \"CPU 温度偏高：\", temp\nELSE\n    OUTPUT \"散热正常：\", temp\nENDIF\n",
}

const SYMBOL_KEYS := [
	{"label": "<-", "insert": "<- "},
	{"label": "<>", "insert": "<> "},
	{"label": "<=", "insert": "<= "},
	{"label": ">=", "insert": ">= "},
	{"label": "\"", "insert": "\""},
	{"label": "(", "insert": "("},
	{"label": ")", "insert": ")"},
	{"label": "缩进", "insert": "    "},
]

const PRINCIPLES := [
	{
		"id": "fde",
		"title": "CPU 取指-译码-执行 (FDE) 循环",
		"steps": [
			{"stage": "1. Fetch（取指）", "detail": "PC 程序计数器指向下一条指令地址，把 `sum <- sum + i` 读入指令寄存器 IR。"},
			{"stage": "2. Decode（译码）", "detail": "控制单元 CU 拆解操作码与操作数：需要读取变量 sum 与 i，并执行加法。"},
			{"stage": "3. Execute（执行）", "detail": "ALU 算术逻辑单元完成 `sum + i`，结果写回内存单元 sum，PC 自动步进。"},
		],
	},
	{
		"id": "tls",
		"title": "HTTPS / TLS 安全握手预览",
		"steps": [
			{"stage": "1. ClientHello", "detail": "客户端向官网服务器发起连接，附上支持的加密套件与随机数。"},
			{"stage": "2. ServerHello + 证书", "detail": "服务器返回数字证书，浏览器校验证书链，确认这是官方域名而非钓鱼站。"},
			{"stage": "3. 会话密钥加密传输", "detail": "双方协商对称会话密钥，后续请求与响应全部密文传输、防篡改。"},
		],
	},
]

var _files: Dictionary = {}
var _file_order: Array = []
var _active_file: String = "01_hello.psc"
var _lang_en: bool = false
var _principle_open: bool = false
var _principle_idx: int = 0
var _principle_step: int = 0
var _running: bool = false
var _error_line: int = -1
var _has_ran_ok: bool = false
var _shell: Node = null
var _contract: RefCounted = null

var _backdrop: ColorRect
var _main_vbox: VBoxContainer
var _toolbar: HBoxContainer
var _run_btn: Button
var _stop_btn: Button
var _clear_btn: Button
var _reset_btn: Button
var _lang_btn: Button
var _mode_tab_btn: Button

var _body_split: HSplitContainer
var _file_sidebar: PanelContainer
var _new_file_btn: Button
var _file_list: VBoxContainer
var _file_buttons: Dictionary = {}

var _editor_console: VSplitContainer
var _code_editor: CodeEdit
var _console_panel: PanelContainer
var _status_badge: Label
var _error_jump_btn: Button
var _output_view: RichTextLabel

var _principle_slot: PanelContainer
var _principle_title: Label
var _principle_stage: Label
var _principle_detail: Label
var _principle_switch_btn: Button
var _principle_prev_btn: Button
var _principle_next_btn: Button

var _symbol_bar: HBoxContainer
var _symbol_buttons: Array = []


func _ready() -> void:
	name = "PseudoIde"
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_init_files()
	_contract = ContractScript.new("pseudocode", LESSON_ID, {"ran": false},
		func(s: Dictionary) -> bool: return bool(s.get("ran", false)))
	_contract.lesson_completed.connect(_on_lesson_completed)
	_build_ui()
	var tm: Node = _tm()
	if tm != null and tm.has_signal("theme_changed"):
		tm.connect("theme_changed", _on_theme_changed)
	_apply_theme()
	_load_file(_active_file)
	_refresh_principle()


# ------------------------------------------------------------------ theme / store
func _autoload(n: String) -> Node:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		return (loop as SceneTree).root.get_node_or_null(n)
	return null


func _tm() -> Node:
	return _autoload("ThemeManager")


func _tk() -> Dictionary:
	var tm: Node = _tm()
	if tm != null:
		var d: Dictionary = tm.call("tokens")
		return d
	return (ThemeScript.TOKENS["day"] as Dictionary)


func _font_mono() -> Font:
	var tm: Node = _tm()
	if tm != null and tm.has_method("font_mono"):
		return tm.call("font_mono") as Font
	var sf := SystemFont.new()
	sf.font_names = PackedStringArray(ThemeScript.FONT_MONO)
	return sf


func _on_theme_changed(_id: String) -> void:
	_apply_theme()


# ------------------------------------------------------------------ files
func _init_files() -> void:
	_files.clear()
	_file_order.clear()
	for k in ["01_hello.psc", "02_loop.psc", "03_branch.psc"]:
		_files[k] = DEFAULT_FILES[k]
		_file_order.append(k)
	_active_file = "01_hello.psc"


func _save_current_buffer() -> void:
	if _code_editor != null and _active_file != "":
		_files[_active_file] = _code_editor.text


func _load_file(fname: String) -> void:
	if not _files.has(fname):
		return
	_save_current_buffer()
	_active_file = fname
	if _code_editor != null:
		_code_editor.text = String(_files[fname])
	_rebuild_file_list()


func _create_new_file() -> void:
	_save_current_buffer()
	var idx := _file_order.size() + 1
	var fname := "%02d_note.psc" % idx
	while _files.has(fname):
		idx += 1
		fname = "%02d_note.psc" % idx
	_files[fname] = "// 新建伪代码文件\nx <- 1\nOUTPUT x\n"
	_file_order.append(fname)
	_active_file = fname
	if _code_editor != null:
		_code_editor.text = String(_files[fname])
	_rebuild_file_list()


# ------------------------------------------------------------------ build UI
func _build_ui() -> void:
	var tk := _tk()
	_backdrop = ColorRect.new()
	_backdrop.name = "Backdrop"
	_backdrop.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_backdrop.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_backdrop)

	var margin := MarginContainer.new()
	margin.name = "OuterMargin"
	margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	margin.add_theme_constant_override("margin_left", 24)
	margin.add_theme_constant_override("margin_right", 24)
	margin.add_theme_constant_override("margin_top", 16)
	margin.add_theme_constant_override("margin_bottom", 16)
	add_child(margin)

	_main_vbox = VBoxContainer.new()
	_main_vbox.name = "MainVBox"
	_main_vbox.add_theme_constant_override("separation", 12)
	margin.add_child(_main_vbox)

	# --- IdeToolbar (plan §2.2.6)
	_toolbar = HBoxContainer.new()
	_toolbar.name = "IdeToolbar"
	_toolbar.custom_minimum_size = Vector2(0, 52)
	_toolbar.add_theme_constant_override("separation", 8)
	_main_vbox.add_child(_toolbar)

	_run_btn = UI.make_button("运行", Vector2(92, 48), "primary", tk)
	_run_btn.name = "RunBtn"
	_run_btn.pressed.connect(run_code)
	_stop_btn = UI.make_button("停止", Vector2(92, 48), "secondary", tk)
	_stop_btn.name = "StopBtn"
	_stop_btn.disabled = true
	_stop_btn.pressed.connect(stop_code)
	_clear_btn = UI.make_button("清空输出", Vector2(108, 48), "secondary", tk)
	_clear_btn.name = "ClearBtn"
	_clear_btn.pressed.connect(clear_output)
	_reset_btn = UI.make_button("重置", Vector2(88, 48), "ghost", tk)
	_reset_btn.name = "ResetBtn"
	_reset_btn.pressed.connect(reset_code)
	_lang_btn = UI.make_button("中 / EN", Vector2(96, 48), "secondary", tk)
	_lang_btn.name = "LangBtn"
	_lang_btn.pressed.connect(toggle_language)
	var sp := Control.new()
	sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sp.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_mode_tab_btn = UI.make_button("原理动画槽 (P2)", Vector2(156, 48), "secondary", tk)
	_mode_tab_btn.name = "ModeTabBtn"
	_mode_tab_btn.pressed.connect(toggle_principle_slot)
	for n in [_run_btn, _stop_btn, _clear_btn, _reset_btn, _lang_btn, sp, _mode_tab_btn]:
		_toolbar.add_child(n)

	# --- BodySplit
	_body_split = HSplitContainer.new()
	_body_split.name = "BodySplit"
	_body_split.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_body_split.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_main_vbox.add_child(_body_split)

	_file_sidebar = PanelContainer.new()
	_file_sidebar.name = "FileSidebar"
	_file_sidebar.custom_minimum_size = Vector2(196, 0)
	_body_split.add_child(_file_sidebar)
	var sb_v := VBoxContainer.new()
	sb_v.add_theme_constant_override("separation", 10)
	_file_sidebar.add_child(sb_v)
	var sb_title := UI.make_label("工作区文件", "caption", tk)
	sb_v.add_child(sb_title)
	_new_file_btn = UI.make_button("+ 新建文件", Vector2(160, 44), "secondary", tk)
	_new_file_btn.name = "NewFileBtn"
	_new_file_btn.pressed.connect(_create_new_file)
	sb_v.add_child(_new_file_btn)
	_file_list = VBoxContainer.new()
	_file_list.name = "FileList"
	_file_list.add_theme_constant_override("separation", 4)
	sb_v.add_child(_file_list)

	# --- Right side: EditorAndConsole + PrincipleSlot
	var right_host := Control.new()
	right_host.name = "RightHost"
	right_host.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right_host.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_body_split.add_child(right_host)

	_editor_console = VSplitContainer.new()
	_editor_console.name = "EditorAndConsole"
	_editor_console.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_editor_console.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_editor_console.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right_host.add_child(_editor_console)

	_code_editor = CodeEdit.new()
	_code_editor.name = "CodeEditor"
	_code_editor.gutters_draw_line_numbers = true
	_code_editor.custom_minimum_size = Vector2(0, 260)
	_code_editor.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_code_editor.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_code_editor.indent_automatic = true
	_code_editor.draw_tabs = false
	_code_editor.caret_blink = true
	_code_editor.highlight_current_line = true
	_code_editor.auto_brace_completion_enabled = true
	_editor_console.add_child(_code_editor)

	_console_panel = PanelContainer.new()
	_console_panel.name = "ConsolePanel"
	_console_panel.custom_minimum_size = Vector2(0, 160)
	_editor_console.add_child(_console_panel)
	var cv := VBoxContainer.new()
	cv.add_theme_constant_override("separation", 6)
	_console_panel.add_child(cv)

	var status_bar := HBoxContainer.new()
	status_bar.name = "StatusBar"
	status_bar.add_theme_constant_override("separation", 8)
	_status_badge = UI.make_label("就绪", "caption", tk)
	_status_badge.name = "StatusBadge"
	_status_badge.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_status_badge.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_error_jump_btn = UI.make_button("定位错误行", Vector2(118, 44), "ghost", tk)
	_error_jump_btn.name = "ErrorJumpBtn"
	_error_jump_btn.disabled = true
	_error_jump_btn.pressed.connect(jump_to_error)
	status_bar.add_child(_status_badge)
	status_bar.add_child(_error_jump_btn)
	cv.add_child(status_bar)

	_output_view = RichTextLabel.new()
	_output_view.name = "OutputView"
	_output_view.bbcode_enabled = false
	_output_view.selection_enabled = true
	_output_view.scroll_following = true
	_output_view.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_output_view.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_output_view.text = "点击「运行」查看纯文本输出预览。"
	cv.add_child(_output_view)

	# --- Interactive PrincipleSlot view (hidden unless toggled)
	_principle_slot = PanelContainer.new()
	_principle_slot.name = "PrincipleSlot"
	_principle_slot.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_principle_slot.visible = false
	right_host.add_child(_principle_slot)
	var pv := VBoxContainer.new()
	pv.add_theme_constant_override("separation", 12)
	_principle_slot.add_child(pv)
	var phead := HBoxContainer.new()
	phead.add_theme_constant_override("separation", 8)
	_principle_title = UI.make_label("", "title", tk)
	_principle_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_principle_switch_btn = UI.make_button("切换 FDE / TLS", Vector2(148, 44), "secondary", tk)
	_principle_switch_btn.name = "PrincipleSwitchBtn"
	_principle_switch_btn.pressed.connect(_next_principle)
	phead.add_child(_principle_title)
	phead.add_child(_principle_switch_btn)
	pv.add_child(phead)
	var pcard := PanelContainer.new()
	pcard.name = "PrincipleCard"
	pcard.size_flags_vertical = Control.SIZE_EXPAND_FILL
	pcard.add_theme_stylebox_override("panel", UI.make_style("surface", tk))
	var pcv := VBoxContainer.new()
	pcv.add_theme_constant_override("separation", 10)
	_principle_stage = UI.make_label("", "section", tk)
	_principle_detail = UI.make_label("", "body", tk)
	pcv.add_child(_principle_stage)
	pcv.add_child(_principle_detail)
	pcard.add_child(pcv)
	pv.add_child(pcard)
	var pfoot := HBoxContainer.new()
	pfoot.add_theme_constant_override("separation", 8)
	_principle_prev_btn = UI.make_button("上一步", Vector2(108, 44), "secondary", tk)
	_principle_prev_btn.name = "PrinciplePrevBtn"
	_principle_prev_btn.pressed.connect(_prev_principle_step)
	_principle_next_btn = UI.make_button("下一步", Vector2(108, 44), "primary", tk)
	_principle_next_btn.name = "PrincipleNextBtn"
	_principle_next_btn.pressed.connect(_next_principle_step)
	pfoot.add_child(_principle_prev_btn)
	pfoot.add_child(_principle_next_btn)
	pv.add_child(pfoot)

	# --- SymbolBar (plan §2.2.6, >=48x44 keys)
	var sym_panel := PanelContainer.new()
	sym_panel.name = "SymbolBarPanel"
	sym_panel.custom_minimum_size = Vector2(0, 54)
	_main_vbox.add_child(sym_panel)
	_symbol_bar = HBoxContainer.new()
	_symbol_bar.name = "SymbolBar"
	_symbol_bar.add_theme_constant_override("separation", 6)
	sym_panel.add_child(_symbol_bar)
	for sk in SYMBOL_KEYS:
		var kb := UI.make_button(String(sk["label"]), Vector2(56, 44), "secondary", tk)
		kb.name = "Sym_" + String(sk["label"])
		kb.pressed.connect(insert_symbol.bind(String(sk["insert"])))
		_symbol_bar.add_child(kb)
		_symbol_buttons.append(kb)


func _rebuild_file_list() -> void:
	if _file_list == null:
		return
	for c in _file_list.get_children():
		_file_list.remove_child(c)
		c.queue_free()
	_file_buttons.clear()
	var tk := _tk()
	for fname in _file_order:
		var b := UI.make_button(String(fname), Vector2(160, 44), "ghost", tk)
		b.name = "File_" + String(fname).replace(".", "_")
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		if fname == _active_file:
			var asb := UI.make_style("ghost_normal", tk) as StyleBoxFlat
			asb.bg_color = tk["accent_soft"] as Color
			asb.border_color = tk["accent"] as Color
			asb.border_width_left = 3
			asb.set_corner_radius_all(10)
			b.add_theme_stylebox_override("normal", asb)
			b.add_theme_stylebox_override("hover", asb)
			b.add_theme_stylebox_override("pressed", asb)
			for ck in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
				b.add_theme_color_override(ck, tk["accent"] as Color)
		b.pressed.connect(_load_file.bind(String(fname)))
		_file_list.add_child(b)
		_file_buttons[fname] = b


func _apply_theme() -> void:
	var tk := _tk()
	if _backdrop != null:
		_backdrop.color = tk["bg"] as Color
	if _file_sidebar != null:
		_file_sidebar.add_theme_stylebox_override("panel", _soft_panel(tk, tk["surface_alt"] as Color, 18, 14))
	if _console_panel != null:
		_console_panel.add_theme_stylebox_override("panel", _soft_panel(tk, tk["surface_alt"] as Color, 18, 14))
	if _principle_slot != null:
		_principle_slot.add_theme_stylebox_override("panel", _soft_panel(tk, tk["surface"] as Color, 24, 22, true))
	if _symbol_bar != null and _symbol_bar.get_parent() != null:
		(_symbol_bar.get_parent() as PanelContainer).add_theme_stylebox_override("panel", _soft_panel(tk, tk["surface_alt"] as Color, 999, 5))
	if _code_editor != null:
		var esb := _soft_panel(tk, tk["surface"] as Color, 18, 14)
		_code_editor.add_theme_stylebox_override("normal", esb)
		var efb := esb.duplicate() as StyleBoxFlat
		efb.border_color = Color(tk["accent"] as Color, 0.55)
		_code_editor.add_theme_stylebox_override("focus", efb)
		_code_editor.add_theme_font_override("font", _font_mono())
		_code_editor.add_theme_font_size_override("font_size", ThemeScript.SIZE_CODE)
		_code_editor.add_theme_constant_override("line_spacing", 6)
		_code_editor.add_theme_color_override("font_color", tk["ink"] as Color)
		_code_editor.add_theme_color_override("caret_color", tk["accent"] as Color)
		_code_editor.add_theme_color_override("line_number_color", Color(tk["ink_muted"] as Color, 0.55))
		_code_editor.add_theme_color_override("current_line_color", tk["accent_soft"] as Color)
		_code_editor.add_theme_color_override("selection_color", Color(tk["accent"] as Color, 0.25))
		_code_editor.add_theme_color_override("background_color", Color(0, 0, 0, 0))
		_code_editor.syntax_highlighter = _make_highlighter(tk)
	if _output_view != null:
		_output_view.add_theme_font_override("normal_font", _font_mono())
		_output_view.add_theme_font_size_override("normal_font_size", ThemeScript.SIZE_CODE)
		_output_view.add_theme_color_override("default_color", tk["ink"] as Color)
	UI.style_button(_run_btn, "primary", tk)
	UI.style_button(_stop_btn, "secondary", tk)
	UI.style_button(_clear_btn, "secondary", tk)
	UI.style_button(_reset_btn, "ghost", tk)
	UI.style_button(_lang_btn, "secondary", tk)
	UI.style_button(_mode_tab_btn, "primary" if _principle_open else "secondary", tk)
	UI.style_button(_new_file_btn, "secondary", tk)
	UI.style_button(_error_jump_btn, "ghost", tk)
	for kb in _symbol_buttons:
		UI.style_button(kb as Button, "secondary", tk)
	_rebuild_file_list()


func _soft_panel(tk: Dictionary, bg: Color, radius: int, margin: int, shadow: bool = false) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = tk["border_subtle"] as Color
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(radius)
	sb.set_content_margin_all(margin)
	sb.anti_aliasing = true
	if shadow:
		sb.shadow_color = tk["shadow_soft"] as Color
		sb.shadow_size = 24
		sb.shadow_offset = Vector2(0, 8)
	return sb


func _make_highlighter(tk: Dictionary) -> CodeHighlighter:
	var hl := CodeHighlighter.new()
	hl.number_color = tk["warning"] as Color
	hl.symbol_color = Color(tk["ink_muted"] as Color, 0.9)
	hl.function_color = (tk["accent"] as Color).lerp(tk["success"] as Color, 0.35)
	hl.member_variable_color = tk["ink"] as Color
	var kw_col := (tk["accent"] as Color).lerp(tk["danger"] as Color, 0.3)
	for kw in ["OUTPUT", "INPUT", "IF", "THEN", "ELSE", "ENDIF", "WHILE", "DO", "ENDWHILE", "FOR", "TO", "NEXT", "AND", "OR", "NOT", "MOD"]:
		hl.add_keyword_color(kw, kw_col)
	hl.add_color_region("\"", "\"", tk["success"] as Color)
	hl.add_color_region("//", "", tk["ink_muted"] as Color, true)
	return hl


# ------------------------------------------------------------------ toolbar actions
func insert_symbol(txt: String) -> void:
	if _code_editor == null:
		return
	_code_editor.insert_text_at_caret(txt)
	_code_editor.grab_focus()


func clear_output() -> void:
	_error_line = -1
	_error_jump_btn.disabled = true
	_output_view.text = ""
	_status_badge.text = "Ready" if _lang_en else "已清空"


func reset_code() -> void:
	if DEFAULT_FILES.has(_active_file):
		_files[_active_file] = DEFAULT_FILES[_active_file]
		_code_editor.text = String(_files[_active_file])
	clear_output()
	_status_badge.text = "Reset" if _lang_en else "已重置示例"


func stop_code() -> void:
	_running = false
	_stop_btn.disabled = true
	_run_btn.disabled = false
	_status_badge.text = "Stopped" if _lang_en else "已停止"


func toggle_language() -> void:
	_lang_en = not _lang_en
	_run_btn.text = "Run" if _lang_en else "运行"
	_stop_btn.text = "Stop" if _lang_en else "停止"
	_clear_btn.text = "Clear" if _lang_en else "清空输出"
	_reset_btn.text = "Reset" if _lang_en else "重置"
	_new_file_btn.text = "+ New File" if _lang_en else "+ 新建文件"
	_mode_tab_btn.text = "Principle Slot (P2)" if _lang_en else "原理动画槽 (P2)"
	_error_jump_btn.text = "Jump to Error" if _lang_en else "定位错误行"


func toggle_principle_slot() -> void:
	_principle_open = not _principle_open
	_principle_slot.visible = _principle_open
	_editor_console.visible = not _principle_open
	UI.style_button(_mode_tab_btn, "primary" if _principle_open else "secondary", _tk())
	_refresh_principle()
	principle_toggled.emit(_principle_open)
	_push_shell()


func _next_principle() -> void:
	_principle_idx = (_principle_idx + 1) % PRINCIPLES.size()
	_principle_step = 0
	_refresh_principle()


func _prev_principle_step() -> void:
	_principle_step = maxi(0, _principle_step - 1)
	_refresh_principle()


func _next_principle_step() -> void:
	var steps: Array = (PRINCIPLES[_principle_idx] as Dictionary)["steps"]
	_principle_step = mini(steps.size() - 1, _principle_step + 1)
	_refresh_principle()


func _refresh_principle() -> void:
	if _principle_title == null:
		return
	var p: Dictionary = PRINCIPLES[_principle_idx]
	var steps: Array = p["steps"]
	var st: Dictionary = steps[_principle_step]
	_principle_title.text = String(p["title"])
	_principle_stage.text = String(st["stage"])
	_principle_detail.text = String(st["detail"])
	_principle_prev_btn.disabled = _principle_step <= 0
	_principle_next_btn.disabled = _principle_step >= steps.size() - 1


func jump_to_error() -> void:
	if _error_line < 0 or _code_editor == null:
		return
	_code_editor.set_caret_line(_error_line)
	_code_editor.center_viewport_to_caret()
	_code_editor.grab_focus()


# ------------------------------------------------------------------ safe pure-GDScript runner
func run_code() -> void:
	_save_current_buffer()
	_running = true
	_run_btn.disabled = true
	_stop_btn.disabled = false
	_error_line = -1
	_error_jump_btn.disabled = true

	var res := _execute_pseudocode(_code_editor.text)
	_running = false
	_run_btn.disabled = false
	_stop_btn.disabled = true

	if bool(res["ok"]):
		var out_lines: Array = res["output"]
		_output_view.text = "\n".join(out_lines) if not out_lines.is_empty() else "(无输出)"
		_status_badge.text = ("OK (%d lines)" if _lang_en else "运行成功（%d 行输出）") % out_lines.size()
		_has_ran_ok = true
		_contract.record_simulated_action(&"run_code", {"ran": false}, {"ran": true, "lines": out_lines.size()})
		program_ran.emit(true, _output_view.text)
	else:
		_error_line = int(res["line"])
		_error_jump_btn.disabled = _error_line < 0
		var msg := "第 %d 行错误：%s" % [_error_line + 1, String(res["error"])]
		_output_view.text = msg
		_status_badge.text = "Error on line %d" % (_error_line + 1) if _lang_en else "第 %d 行语法错误" % (_error_line + 1)
		program_ran.emit(false, msg)
	_push_shell()


func _execute_pseudocode(src: String) -> Dictionary:
	var raw_lines := src.split("\n")
	var lines: Array = []
	for l in raw_lines:
		var s := String(l)
		var cpos := s.find("//")
		if cpos >= 0:
			s = s.substr(0, cpos)
		lines.append(s.strip_edges())

	var env: Dictionary = {}
	var output: Array = []
	var steps := 0
	var ip := 0
	var while_stack: Array = []

	while ip < lines.size():
		steps += 1
		if steps > MAX_EXEC_STEPS:
			return {"ok": false, "line": ip, "error": "循环次数超过安全上限 (%d 步)" % MAX_EXEC_STEPS, "output": output}
		var line := String(lines[ip])
		if line == "":
			ip += 1
			continue
		if line.begins_with("OUTPUT "):
			var expr_list := _split_top_commas(line.substr(7).strip_edges())
			var parts: Array = []
			for ex in expr_list:
				var ev := _eval_expr(String(ex), env, ip)
				if not bool(ev["ok"]):
					return {"ok": false, "line": ip, "error": ev["error"], "output": output}
				parts.append(str(ev["val"]))
			output.append("".join(parts))
			ip += 1
			continue
		if line.begins_with("WHILE "):
			if not line.ends_with(" DO"):
				return {"ok": false, "line": ip, "error": "WHILE 语句末尾缺少 DO", "output": output}
			var cond_str := line.substr(6, line.length() - 9).strip_edges()
			var cev := _eval_cond(cond_str, env, ip)
			if not bool(cev["ok"]):
				return {"ok": false, "line": ip, "error": cev["error"], "output": output}
			if bool(cev["val"]):
				while_stack.append(ip)
				ip += 1
			else:
				var end_ip := _find_matching(lines, ip, "WHILE ", "ENDWHILE")
				if end_ip < 0:
					return {"ok": false, "line": ip, "error": "缺少匹配的 ENDWHILE", "output": output}
				ip = end_ip + 1
			continue
		if line == "ENDWHILE":
			if while_stack.is_empty():
				return {"ok": false, "line": ip, "error": "多余的 ENDWHILE", "output": output}
			ip = int(while_stack.pop_back())
			continue
		if line.begins_with("IF "):
			if not line.ends_with(" THEN"):
				return {"ok": false, "line": ip, "error": "IF 语句末尾缺少 THEN", "output": output}
			var icond := line.substr(3, line.length() - 8).strip_edges()
			var iev := _eval_cond(icond, env, ip)
			if not bool(iev["ok"]):
				return {"ok": false, "line": ip, "error": iev["error"], "output": output}
			if bool(iev["val"]):
				ip += 1
			else:
				var else_or_end := _find_else_or_endif(lines, ip)
				if else_or_end < 0:
					return {"ok": false, "line": ip, "error": "缺少匹配的 ENDIF", "output": output}
				ip = else_or_end + 1
			continue
		if line == "ELSE":
			var endif_ip := _find_matching(lines, ip, "IF ", "ENDIF")
			if endif_ip < 0:
				return {"ok": false, "line": ip, "error": "缺少匹配的 ENDIF", "output": output}
			ip = endif_ip + 1
			continue
		if line == "ENDIF":
			ip += 1
			continue
		var arrow := line.find("<-")
		if arrow > 0:
			var var_name := line.substr(0, arrow).strip_edges()
			if not _is_ident(var_name):
				return {"ok": false, "line": ip, "error": "非法变量名: " + var_name, "output": output}
			var rhs := line.substr(arrow + 2).strip_edges()
			var rev := _eval_expr(rhs, env, ip)
			if not bool(rev["ok"]):
				return {"ok": false, "line": ip, "error": rev["error"], "output": output}
			env[var_name] = rev["val"]
			ip += 1
			continue
		return {"ok": false, "line": ip, "error": "无法识别的语句: " + line, "output": output}

	if not while_stack.is_empty():
		return {"ok": false, "line": int(while_stack.back()), "error": "WHILE 缺少 ENDWHILE", "output": output}
	return {"ok": true, "line": -1, "error": "", "output": output}


func _find_matching(lines: Array, start: int, open_prefix: String, close_tok: String) -> int:
	var depth := 1
	for i in range(start + 1, lines.size()):
		var l := String(lines[i])
		if l.begins_with(open_prefix):
			depth += 1
		elif l == close_tok:
			depth -= 1
			if depth == 0:
				return i
	return -1


func _find_else_or_endif(lines: Array, start: int) -> int:
	var depth := 1
	for i in range(start + 1, lines.size()):
		var l := String(lines[i])
		if l.begins_with("IF "):
			depth += 1
		elif l == "ELSE" and depth == 1:
			return i
		elif l == "ENDIF":
			depth -= 1
			if depth == 0:
				return i
	return -1


func _split_top_commas(s: String) -> Array:
	var out: Array = []
	var cur := ""
	var in_q := false
	var depth := 0
	for i in range(s.length()):
		var ch := s.substr(i, 1)
		if ch == "\"":
			in_q = not in_q
			cur += ch
		elif not in_q:
			if ch == "(":
				depth += 1
			elif ch == ")":
				depth = maxi(0, depth - 1)
			if ch == "," and depth == 0:
				out.append(cur.strip_edges())
				cur = ""
				continue
			cur += ch
		else:
			cur += ch
	if cur.strip_edges() != "":
		out.append(cur.strip_edges())
	return out


func _eval_cond(s: String, env: Dictionary, line_idx: int) -> Dictionary:
	for op in ["<=", ">=", "<>", "=", "<", ">"]:
		var pos := _find_op_outside_quotes(s, op)
		if pos > 0:
			var lhs := _eval_expr(s.substr(0, pos).strip_edges(), env, line_idx)
			if not bool(lhs["ok"]):
				return lhs
			var rhs := _eval_expr(s.substr(pos + op.length()).strip_edges(), env, line_idx)
			if not bool(rhs["ok"]):
				return rhs
			var a: Variant = lhs["val"]
			var b: Variant = rhs["val"]
			match op:
				"=":
					return {"ok": true, "val": a == b}
				"<>":
					return {"ok": true, "val": a != b}
				"<":
					return {"ok": true, "val": float(a) < float(b)}
				"<=":
					return {"ok": true, "val": float(a) <= float(b)}
				">":
					return {"ok": true, "val": float(a) > float(b)}
				">=":
					return {"ok": true, "val": float(a) >= float(b)}
	return {"ok": false, "error": "无效条件表达式: " + s}


func _eval_expr(s: String, env: Dictionary, _line_idx: int) -> Dictionary:
	var t := s.strip_edges()
	if t == "":
		return {"ok": false, "error": "空表达式"}
	if t.begins_with("\"") and t.ends_with("\"") and t.length() >= 2:
		return {"ok": true, "val": t.substr(1, t.length() - 2)}
	for op in ["+", "-"]:
		var pos := _find_op_outside_quotes(t, op, true)
		if pos > 0:
			var l := _eval_expr(t.substr(0, pos), env, _line_idx)
			if not bool(l["ok"]):
				return l
			var r := _eval_expr(t.substr(pos + 1), env, _line_idx)
			if not bool(r["ok"]):
				return r
			if op == "+":
				if typeof(l["val"]) == TYPE_STRING or typeof(r["val"]) == TYPE_STRING:
					return {"ok": true, "val": str(l["val"]) + str(r["val"])}
				return {"ok": true, "val": _num_add(l["val"], r["val"])}
			return {"ok": true, "val": _num_sub(l["val"], r["val"])}
	for op2 in ["*", "/"]:
		var pos2 := _find_op_outside_quotes(t, op2, true)
		if pos2 > 0:
			var l2 := _eval_expr(t.substr(0, pos2), env, _line_idx)
			if not bool(l2["ok"]):
				return l2
			var r2 := _eval_expr(t.substr(pos2 + 1), env, _line_idx)
			if not bool(r2["ok"]):
				return r2
			if op2 == "*":
				return {"ok": true, "val": int(l2["val"]) * int(r2["val"]) if typeof(l2["val"]) == TYPE_INT and typeof(r2["val"]) == TYPE_INT else float(l2["val"]) * float(r2["val"])}
			if float(r2["val"]) == 0.0:
				return {"ok": false, "error": "除数不能为 0"}
			return {"ok": true, "val": float(l2["val"]) / float(r2["val"])}
	if t.is_valid_int():
		return {"ok": true, "val": t.to_int()}
	if t.is_valid_float():
		return {"ok": true, "val": t.to_float()}
	if _is_ident(t):
		if env.has(t):
			return {"ok": true, "val": env[t]}
		return {"ok": false, "error": "未定义的变量: " + t}
	return {"ok": false, "error": "无法求值: " + t}


func _num_add(a: Variant, b: Variant) -> Variant:
	if typeof(a) == TYPE_INT and typeof(b) == TYPE_INT:
		return int(a) + int(b)
	return float(a) + float(b)


func _num_sub(a: Variant, b: Variant) -> Variant:
	if typeof(a) == TYPE_INT and typeof(b) == TYPE_INT:
		return int(a) - int(b)
	return float(a) - float(b)


func _find_op_outside_quotes(s: String, op: String, from_right: bool = false) -> int:
	var in_q := false
	var depth := 0
	var last := -1
	var oplen := op.length()
	for i in range(s.length() - oplen + 1):
		var ch := s.substr(i, 1)
		if ch == "\"":
			in_q = not in_q
			continue
		if in_q:
			continue
		if ch == "(":
			depth += 1
		elif ch == ")":
			depth = maxi(0, depth - 1)
		if depth == 0 and s.substr(i, oplen) == op:
			if not from_right:
				return i
			last = i
	return last


func _is_ident(s: String) -> bool:
	if s.is_empty():
		return false
	for i in range(s.length()):
		var c := s.unicode_at(i)
		var is_alpha := (c >= 65 and c <= 90) or (c >= 97 and c <= 122) or c == 95
		var is_digit := c >= 48 and c <= 57
		if i == 0 and not is_alpha:
			return false
		if not is_alpha and not is_digit:
			return false
	return true


func _on_lesson_completed(lesson_id: String, evidence: Dictionary) -> void:
	var store := _autoload("AppStore")
	if store != null and store.has_method("record_completion"):
		store.call("record_completion", "pseudocode", lesson_id, evidence)
	progress_changed.emit(1.0)


# ------------------------------------------------------------------ shell binding
func rail_items() -> Array:
	return [
		{"id": "run", "key": "1", "num": "1", "label": "运行代码", "active": false, "important": true},
		{"id": "principle", "key": "2", "num": "2", "label": "原理动画", "active": _principle_open, "toggle": true, "on": _principle_open, "important": true},
		{"id": "clear", "key": "3", "num": "3", "label": "清空输出", "active": false},
		{"id": "reset", "key": "4", "num": "4", "label": "重置示例", "active": false},
	]


func handle_rail(id: String) -> void:
	match id:
		"run":
			run_code()
		"principle":
			toggle_principle_slot()
		"clear":
			clear_output()
		"reset":
			reset_code()


func _on_shell_hint_requested() -> void:
	if _shell != null and is_instance_valid(_shell) and _shell.has_method("show_hint_toast"):
		_shell.call("show_hint_toast", "提示：点击「运行」执行伪代码，或切换「原理动画槽 (P2)」查看 FDE / TLS 步骤。")


func bind_shell(shell: Node) -> void:
	if shell == null or not is_instance_valid(shell):
		return
	_shell = shell
	if shell.has_signal("rail_item_selected") and not shell.is_connected("rail_item_selected", handle_rail):
		shell.connect("rail_item_selected", handle_rail)
	if shell.has_signal("rail_item_pressed") and not shell.is_connected("rail_item_pressed", handle_rail):
		shell.connect("rail_item_pressed", handle_rail)
	if shell.has_signal("hint_requested") and not shell.is_connected("hint_requested", _on_shell_hint_requested):
		shell.connect("hint_requested", _on_shell_hint_requested)
	_push_shell()


func unbind_shell() -> void:
	if _shell != null and is_instance_valid(_shell):
		if _shell.has_signal("rail_item_selected") and _shell.is_connected("rail_item_selected", handle_rail):
			_shell.disconnect("rail_item_selected", handle_rail)
		if _shell.has_signal("rail_item_pressed") and _shell.is_connected("rail_item_pressed", handle_rail):
			_shell.disconnect("rail_item_pressed", handle_rail)
		if _shell.has_signal("hint_requested") and _shell.is_connected("hint_requested", _on_shell_hint_requested):
			_shell.disconnect("hint_requested", _on_shell_hint_requested)
	_shell = null


func _push_shell() -> void:
	if _shell == null or not is_instance_valid(_shell):
		return
	var typed_rail: Array[Dictionary] = []
	for x in rail_items():
		typed_rail.append(x as Dictionary)
	var empty_tray: Array[Dictionary] = []
	if _shell.has_method("set_rail_items"):
		if _shell.get_method_argument_count(&"set_rail_items") >= 2:
			_shell.call("set_rail_items", typed_rail, "principle" if _principle_open else "")
		else:
			_shell.call("set_rail_items", typed_rail)
	if _shell.has_method("set_tray_items"):
		_shell.call("set_tray_items", empty_tray)
	if _shell.has_method("set_tray_visible"):
		_shell.call("set_tray_visible", false)
	if _shell.has_method("set_progress"):
		var val: float = 1.0 if _has_ran_ok else 0.0
		if _shell.get_method_argument_count(&"set_progress") >= 4:
			_shell.call("set_progress", val, "点击「运行」测试当前伪代码文件", "编程 · 伪代码 IDE", false)
		else:
			_shell.call("set_progress", val)
