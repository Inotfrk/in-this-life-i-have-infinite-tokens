extends Control
## 编 · PseudoIde (VS Code-style Two-Root IDE, Cambridge 0478 / 9618).
## - Activity Bar + Two-Root Explorer (workspace + learn) + Multi-Tab Header
## - Split Learn/Code & Reference & Interactive PrincipleLab (non-blocking)
## - Keyboard-first CodeEdit (no permanent SymbolBar) + 5-tab BottomPanel + StatusBar
## - Stepped execution (start_stepped / tick_budget / provide_input / cancel)
## - CD-07 anti-bypass via PseudoVfs.check_lesson_completion + ModuleContract

signal program_ran(ok: bool, output: String)
signal principle_toggled(active: bool)
signal progress_changed(ratio: float)
signal narrator_requested(target_id: String)

const UI := preload("res://scripts/core/ui_kit.gd")
const ThemeScript := preload("res://scripts/core/theme_manager.gd")
const ContractScript := preload("res://scripts/core/module_contract.gd")
const VfsScript := preload("res://scripts/pseudocode/pseudo_vfs.gd")
const InterpScript := preload("res://scripts/pseudocode/pseudo_interpreter.gd")
const PanelsScript := preload("res://scripts/pseudocode/pseudo_ide_panels.gd")

const LESSON_ID := "cd-pseudo-run"
const DEFAULT_WORKSPACE_FILE := "playground.psc"
const DEFAULT_LESSON_PATH := "01-基础与变量/01_variables.lesson"
const STEP_BUDGET_PER_FRAME := 250

const KEYWORDS_COMMON := [
	"DECLARE", "CONSTANT", "ARRAY", "OF", "INPUT", "OUTPUT",
	"IF", "THEN", "ELSE", "ENDIF", "CASE", "OTHERWISE", "ENDCASE",
	"FOR", "TO", "STEP", "NEXT", "WHILE", "DO", "ENDWHILE", "REPEAT", "UNTIL",
	"PROCEDURE", "ENDPROCEDURE", "CALL", "FUNCTION", "RETURNS", "RETURN", "ENDFUNCTION",
	"OPENFILE", "READFILE", "WRITEFILE", "CLOSEFILE", "READ", "WRITE", "APPEND",
	"DIV", "MOD", "AND", "OR", "NOT",
	"INTEGER", "REAL", "CHAR", "STRING", "BOOLEAN", "TRUE", "FALSE",
]
const KEYWORDS_9618_EXTRA := ["BYVAL", "BYREF", "DATE"]
const BUILTINS_0478 := ["LENGTH", "SUBSTRING", "LCASE", "UCASE", "ROUND", "RANDOM", "EOF", "NUM_TO_STRING", "STRING_TO_NUM"]
const BUILTINS_9618 := ["LENGTH", "MID", "RIGHT", "LCASE", "UCASE", "INT", "RAND", "EOF", "NUM_TO_STRING", "STRING_TO_NUM", "IS_NUM"]

const KEYWORD_TO_NARRATOR := {
	"DECLARE": "cd.syntax.declare",
	"CONSTANT": "cd.syntax.constant",
	"ARRAY": "cd.syntax.array",
	"INPUT": "cd.syntax.input",
	"OUTPUT": "cd.syntax.output",
	"IF": "cd.syntax.if",
	"THEN": "cd.syntax.if",
	"ELSE": "cd.syntax.if",
	"ENDIF": "cd.syntax.if",
	"CASE": "cd.syntax.case",
	"OTHERWISE": "cd.syntax.case",
	"ENDCASE": "cd.syntax.case",
	"FOR": "cd.syntax.for",
	"TO": "cd.syntax.for",
	"STEP": "cd.syntax.for",
	"NEXT": "cd.syntax.for",
	"WHILE": "cd.syntax.while",
	"DO": "cd.syntax.while",
	"ENDWHILE": "cd.syntax.while",
	"REPEAT": "cd.syntax.repeat",
	"UNTIL": "cd.syntax.repeat",
	"PROCEDURE": "cd.syntax.procedure",
	"ENDPROCEDURE": "cd.syntax.procedure",
	"CALL": "cd.syntax.procedure",
	"FUNCTION": "cd.syntax.function",
	"RETURNS": "cd.syntax.function",
	"RETURN": "cd.syntax.function",
	"ENDFUNCTION": "cd.syntax.function",
	"OPENFILE": "cd.syntax.file_io",
	"READFILE": "cd.syntax.file_io",
	"WRITEFILE": "cd.syntax.file_io",
	"CLOSEFILE": "cd.syntax.file_io",
	"EOF": "cd.syntax.file_io",
	"AND": "cd.syntax.operators",
	"OR": "cd.syntax.operators",
	"NOT": "cd.syntax.operators",
	"DIV": "cd.syntax.operators",
	"MOD": "cd.syntax.operators",
}

var _vfs: PseudoVfs = null
var _interpreter: PseudoInterpreter = null
var _contract: RefCounted = null
var _lesson_contracts: Dictionary = {}
var _lesson_completions: Dictionary = {}
var _shell: Node = null

var _syllabus: String = "igcse_0478"
var _lang_en: bool = false
var _sidebar_open: bool = true
var _left_aux_mode: String = ""  # "", "learn", "reference", "principle"
var _active_bottom_tab: String = "output"  # "output", "problems", "trace", "files", "arrays"
var _active_lesson_path: String = ""

var _tabs: Dictionary = {}
var _tab_order: Array[String] = []
var _active_tab_key: String = ""
var _loading_editor: bool = false
var _selected_node_meta: Dictionary = {}
var _expanded_tree_keys: Dictionary = {"workspace:": true, "learn:": true}
var _pending_inline_op: String = ""  # "new_ws_file", "new_ws_folder", "new_learn_psc", "rename"

var _running: bool = false
var _waiting_input: bool = false
var _error_line: int = -1
var _error_col: int = 1
var _has_ran_ok: bool = false
var _last_problems: Array = []
var _last_trace: Array = []
var _last_arrays: Dictionary = {}
var _selected_data_file: String = ""
var _last_kb_height: int = -1
var _last_status_kind: String = "ready"
var _last_status_arg: Variant = 0

# UI nodes
var _backdrop: ColorRect
var _activity_bar: PanelContainer
var _act_explorer_btn: Button
var _act_learn_btn: Button
var _act_ref_btn: Button
var _act_principle_btn: Button

var _workspace_split: HSplitContainer
var _file_sidebar: PanelContainer
var _sidebar_title: Label
var _sidebar_collapse_btn: Button
var _new_file_btn: Button
var _new_folder_btn: Button
var _new_learn_psc_btn: Button
var _rename_btn: Button
var _delete_btn: Button
var _reset_explorer_btn: Button
var _inline_prompt_bar: VBoxContainer
var _inline_prompt_lbl: Label
var _inline_prompt_input: LineEdit
var _inline_confirm_btn: Button
var _inline_cancel_btn: Button
var _explorer_tree: Tree

var _tab_bar_list: HBoxContainer
var _active_tab_button: Button
var _split_toggle_btn: Button
var _breadcrumb_lbl: Label
var _run_btn: Button
var _stop_btn: Button
var _clear_btn: Button
var _reset_btn: Button
var _syllabus_btn: Button
var _lang_btn: Button

var _editor_split: HSplitContainer
var _left_aux_pane: PanelContainer
var _lesson_pane: PseudoIdePanels.LessonPaneView
var _reference_pane: PseudoIdePanels.ReferencePaneView
var _principle_slot: PseudoIdePanels.PrincipleLabView

var _editor_console: VSplitContainer
var _code_editor: CodeEdit
var _console_panel: PanelContainer
var _tab_output_btn: Button
var _tab_problems_btn: Button
var _tab_trace_btn: Button
var _tab_files_btn: Button
var _tab_arrays_btn: Button
var _error_jump_btn: Button

var _output_pane: VBoxContainer
var _output_view: RichTextLabel
var _input_prompt_bar: HBoxContainer
var _input_prompt_lbl: Label
var _input_line_edit: LineEdit
var _input_submit_btn: Button

var _problems_scroll: ScrollContainer
var _problems_list: VBoxContainer
var _trace_scroll: ScrollContainer
var _trace_box: VBoxContainer
var _files_pane: VBoxContainer
var _files_list_row: HFlowContainer
var _new_txt_edit: LineEdit
var _create_txt_btn: Button
var _save_txt_btn: Button
var _reset_txt_btn: Button
var _txt_preview_edit: TextEdit
var _arrays_scroll: ScrollContainer
var _arrays_box: VBoxContainer

var _status_bar: PanelContainer
var _status_syllabus_lbl: Label
var _status_caret_lbl: Label
var _status_spaces_lbl: Label
var _status_lang_lbl: Label
var _status_badge: Label


func _ready() -> void:
	name = "PseudoIde"
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_vfs = VfsScript.new()
	_vfs.load_all()
	_interpreter = InterpScript.new()
	_contract = ContractScript.new(
		"pseudocode", LESSON_ID, {"ran": false},
		func(s: Dictionary) -> bool: return bool(s.get("ran", false))
	)
	_contract.lesson_completed.connect(_on_lesson_completed)

	var tm: Node = _tm()
	if tm != null:
		if tm.has_method("get_locale"):
			_lang_en = (String(tm.call("get_locale")) == "en")
		if tm.has_signal("theme_changed"):
			tm.connect("theme_changed", _on_theme_changed)
		if tm.has_signal("locale_changed"):
			tm.connect("locale_changed", _on_locale_changed)

	_build_ui()
	_apply_theme()
	_refresh_locale_texts()
	_rebuild_explorer_tree()
	# Clean startup: open playground.psc directly without overwriting buffer!
	open_file("workspace", DEFAULT_WORKSPACE_FILE)
	_refresh_files_pane()
	_refresh_problems_pane()
	_refresh_trace_pane()
	_refresh_arrays_pane()
	_update_caret_status()


func _process(_delta: float) -> void:
	if DisplayServer.has_feature(DisplayServer.FEATURE_VIRTUAL_KEYBOARD):
		var kb_h: int = DisplayServer.virtual_keyboard_get_height()
		if kb_h != _last_kb_height:
			_last_kb_height = kb_h
			if kb_h > 0 and _code_editor != null and _code_editor.has_focus():
				_code_editor.center_viewport_to_caret()

	if not _running or _interpreter == null:
		return
	var st: Dictionary = _interpreter.tick_budget(STEP_BUDGET_PER_FRAME)
	var status: String = String(st.get("status", ""))
	if status == "running":
		_render_live_output(st)
		return
	_finish_or_pause_execution(st)


# ------------------------------------------------------------------ autoload helpers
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
	return (ThemeScript.TOKENS["day"] as Dictionary).duplicate()


func _font_mono() -> Font:
	var tm: Node = _tm()
	if tm != null and tm.has_method("font_mono"):
		return tm.call("font_mono") as Font
	var sf := SystemFont.new()
	sf.font_names = PackedStringArray(ThemeScript.FONT_MONO)
	return sf


func _t(zh: String, en: String) -> String:
	return en if _lang_en else zh


func _on_theme_changed(_id: String) -> void:
	_apply_theme()


func _on_locale_changed(locale: String) -> void:
	var next_en := (locale == "en")
	if next_en != _lang_en:
		_lang_en = next_en
		_refresh_locale_texts()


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
	margin.add_theme_constant_override("margin_left", 6)
	margin.add_theme_constant_override("margin_right", 6)
	margin.add_theme_constant_override("margin_top", 6)
	margin.add_theme_constant_override("margin_bottom", 6)
	add_child(margin)

	var main_vbox := VBoxContainer.new()
	main_vbox.name = "MainVBox"
	main_vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	main_vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL
	main_vbox.add_theme_constant_override("separation", 6)
	margin.add_child(main_vbox)

	var main_body := HBoxContainer.new()
	main_body.name = "MainBody"
	main_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	main_body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	main_body.add_theme_constant_override("separation", 6)
	main_vbox.add_child(main_body)

	# 1. Activity Bar (52px wide, 4 buttons >= 44x44)
	_activity_bar = PanelContainer.new()
	_activity_bar.name = "ActivityBar"
	_activity_bar.custom_minimum_size = Vector2(52, 0)
	_activity_bar.size_flags_vertical = Control.SIZE_EXPAND_FILL
	main_body.add_child(_activity_bar)

	var act_vbox := VBoxContainer.new()
	act_vbox.name = "ActivityVBox"
	act_vbox.add_theme_constant_override("separation", 8)
	_activity_bar.add_child(act_vbox)

	_act_explorer_btn = UI.make_button("文件", Vector2(44, 44), "primary", tk)
	_act_explorer_btn.name = "ActExplorerBtn"
	_act_explorer_btn.pressed.connect(_on_act_explorer)
	_act_learn_btn = UI.make_button("学写", Vector2(44, 44), "ghost", tk)
	_act_learn_btn.name = "ActLearnBtn"
	_act_learn_btn.pressed.connect(toggle_learn_split)
	_act_ref_btn = UI.make_button("速查", Vector2(44, 44), "ghost", tk)
	_act_ref_btn.name = "ActReferenceBtn"
	_act_ref_btn.pressed.connect(toggle_reference_pane)
	_act_principle_btn = UI.make_button("原理", Vector2(44, 44), "ghost", tk)
	_act_principle_btn.name = "ActPrinciplesBtn"
	_act_principle_btn.pressed.connect(toggle_principle_slot)
	for ab in [_act_explorer_btn, _act_learn_btn, _act_ref_btn, _act_principle_btn]:
		ab.add_theme_font_size_override("font_size", 13)
		act_vbox.add_child(ab)

	# 2. WorkspaceSplit (FileSidebar | CenterColumn)
	_workspace_split = HSplitContainer.new()
	_workspace_split.name = "WorkspaceSplit"
	_workspace_split.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_workspace_split.size_flags_vertical = Control.SIZE_EXPAND_FILL
	main_body.add_child(_workspace_split)

	_build_sidebar(tk)
	_build_center_column(tk)
	_build_status_bar(main_vbox, tk)


func _build_sidebar(tk: Dictionary) -> void:
	_file_sidebar = PanelContainer.new()
	_file_sidebar.name = "FileSidebar"
	_file_sidebar.custom_minimum_size = Vector2(244, 0)
	_file_sidebar.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_workspace_split.add_child(_file_sidebar)

	var sb_v := VBoxContainer.new()
	sb_v.name = "SidebarVBox"
	sb_v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sb_v.size_flags_vertical = Control.SIZE_EXPAND_FILL
	sb_v.add_theme_constant_override("separation", 6)
	_file_sidebar.add_child(sb_v)

	var header := HBoxContainer.new()
	header.name = "SidebarHeader"
	header.add_theme_constant_override("separation", 6)
	_sidebar_title = UI.make_label("资源管理器", "caption", tk)
	_sidebar_title.name = "SidebarTitle"
	_sidebar_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_sidebar_collapse_btn = UI.make_button("收起", Vector2(56, 44), "ghost", tk)
	_sidebar_collapse_btn.name = "SidebarCollapseBtn"
	_sidebar_collapse_btn.pressed.connect(_toggle_sidebar)
	header.add_child(_sidebar_title)
	header.add_child(_sidebar_collapse_btn)
	sb_v.add_child(header)

	# Inline touch-friendly action buttons (>=44x44)
	var action_row1 := HBoxContainer.new()
	action_row1.name = "ExplorerActionsRow1"
	action_row1.add_theme_constant_override("separation", 4)
	_new_file_btn = UI.make_button("+文件", Vector2(72, 44), "secondary", tk)
	_new_file_btn.name = "NewFileBtn"
	_new_file_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_new_file_btn.pressed.connect(_prompt_new_workspace_file)
	_new_folder_btn = UI.make_button("+文件夹", Vector2(78, 44), "secondary", tk)
	_new_folder_btn.name = "NewFolderBtn"
	_new_folder_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_new_folder_btn.pressed.connect(_prompt_new_workspace_folder)
	_new_learn_psc_btn = UI.make_button("+课旁.psc", Vector2(82, 44), "secondary", tk)
	_new_learn_psc_btn.name = "NewLearnPscBtn"
	_new_learn_psc_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_new_learn_psc_btn.pressed.connect(_prompt_new_learn_file)
	for b1 in [_new_file_btn, _new_folder_btn, _new_learn_psc_btn]:
		b1.add_theme_font_size_override("font_size", 13)
		action_row1.add_child(b1)
	sb_v.add_child(action_row1)

	var action_row2 := HBoxContainer.new()
	action_row2.name = "ExplorerActionsRow2"
	action_row2.add_theme_constant_override("separation", 4)
	_rename_btn = UI.make_button("重命名", Vector2(74, 44), "ghost", tk)
	_rename_btn.name = "RenameBtn"
	_rename_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_rename_btn.pressed.connect(_prompt_rename_selected)
	_delete_btn = UI.make_button("删除", Vector2(64, 44), "danger", tk)
	_delete_btn.name = "DeleteBtn"
	_delete_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_delete_btn.pressed.connect(delete_selected_node)
	_reset_explorer_btn = UI.make_button("重置", Vector2(64, 44), "ghost", tk)
	_reset_explorer_btn.name = "ResetExplorerBtn"
	_reset_explorer_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_reset_explorer_btn.pressed.connect(reset_selected_node)
	for b2 in [_rename_btn, _delete_btn, _reset_explorer_btn]:
		b2.add_theme_font_size_override("font_size", 13)
		action_row2.add_child(b2)
	sb_v.add_child(action_row2)

	# Touch-friendly inline prompt bar (replaces right-click / native modal)
	_inline_prompt_bar = VBoxContainer.new()
	_inline_prompt_bar.name = "InlinePromptBar"
	_inline_prompt_bar.visible = false
	_inline_prompt_bar.add_theme_constant_override("separation", 4)
	_inline_prompt_lbl = UI.make_label("", "caption", tk)
	_inline_prompt_input = LineEdit.new()
	_inline_prompt_input.name = "InlinePromptInput"
	_inline_prompt_input.custom_minimum_size = Vector2(0, 44)
	_inline_prompt_input.text_submitted.connect(func(_txt: String) -> void: _confirm_inline_prompt())
	var p_btns := HBoxContainer.new()
	p_btns.add_theme_constant_override("separation", 6)
	_inline_confirm_btn = UI.make_button("确定", Vector2(88, 44), "primary", tk)
	_inline_confirm_btn.name = "InlineConfirmBtn"
	_inline_confirm_btn.pressed.connect(_confirm_inline_prompt)
	_inline_cancel_btn = UI.make_button("取消", Vector2(88, 44), "secondary", tk)
	_inline_cancel_btn.name = "InlineCancelBtn"
	_inline_cancel_btn.pressed.connect(_cancel_inline_prompt)
	p_btns.add_child(_inline_confirm_btn)
	p_btns.add_child(_inline_cancel_btn)
	_inline_prompt_bar.add_child(_inline_prompt_lbl)
	_inline_prompt_bar.add_child(_inline_prompt_input)
	_inline_prompt_bar.add_child(p_btns)
	sb_v.add_child(_inline_prompt_bar)

	# Two-Root Explorer Tree
	_explorer_tree = Tree.new()
	_explorer_tree.name = "ExplorerTree"
	_explorer_tree.hide_root = true
	_explorer_tree.select_mode = Tree.SELECT_SINGLE
	_explorer_tree.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_explorer_tree.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_explorer_tree.custom_minimum_size = Vector2(210, 180)
	_explorer_tree.item_selected.connect(_on_tree_item_selected)
	_explorer_tree.item_activated.connect(_on_tree_item_activated)
	_explorer_tree.item_collapsed.connect(_on_tree_item_collapsed)
	sb_v.add_child(_explorer_tree)


func _build_center_column(tk: Dictionary) -> void:
	var center := VBoxContainer.new()
	center.name = "CenterColumn"
	center.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	center.size_flags_vertical = Control.SIZE_EXPAND_FILL
	center.add_theme_constant_override("separation", 6)
	_workspace_split.add_child(center)

	# Editor Header: Tab Bar Row + Toolbar Row
	var header := VBoxContainer.new()
	header.name = "EditorHeader"
	header.add_theme_constant_override("separation", 4)
	center.add_child(header)

	var tab_row := HBoxContainer.new()
	tab_row.name = "TabBarRow"
	tab_row.add_theme_constant_override("separation", 6)
	header.add_child(tab_row)

	var tab_scroll := ScrollContainer.new()
	tab_scroll.name = "TabScroll"
	tab_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	tab_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	tab_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	tab_scroll.custom_minimum_size = Vector2(0, 48)
	tab_row.add_child(tab_scroll)

	_tab_bar_list = HBoxContainer.new()
	_tab_bar_list.name = "TabBarList"
	_tab_bar_list.add_theme_constant_override("separation", 4)
	tab_scroll.add_child(_tab_bar_list)

	_split_toggle_btn = UI.make_button("左学右写", Vector2(104, 44), "secondary", tk)
	_split_toggle_btn.name = "SplitToggleBtn"
	_split_toggle_btn.pressed.connect(toggle_learn_split)
	tab_row.add_child(_split_toggle_btn)

	# Single unified toolbar
	var toolbar := HBoxContainer.new()
	toolbar.name = "IdeToolbar"
	toolbar.custom_minimum_size = Vector2(0, 48)
	toolbar.add_theme_constant_override("separation", 6)
	header.add_child(toolbar)

	_breadcrumb_lbl = UI.make_label("", "caption", tk)
	_breadcrumb_lbl.name = "BreadcrumbLabel"
	_breadcrumb_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_breadcrumb_lbl.clip_text = true
	toolbar.add_child(_breadcrumb_lbl)

	_run_btn = UI.make_button("▶ 运行", Vector2(88, 44), "primary", tk)
	_run_btn.name = "RunBtn"
	_run_btn.pressed.connect(run_code)
	_stop_btn = UI.make_button("■ 停止", Vector2(84, 44), "secondary", tk)
	_stop_btn.name = "StopBtn"
	_stop_btn.disabled = true
	_stop_btn.pressed.connect(stop_code)
	_clear_btn = UI.make_button("清空", Vector2(72, 44), "secondary", tk)
	_clear_btn.name = "ClearBtn"
	_clear_btn.pressed.connect(clear_output)
	_reset_btn = UI.make_button("重置", Vector2(72, 44), "ghost", tk)
	_reset_btn.name = "ResetBtn"
	_reset_btn.pressed.connect(reset_code)
	_syllabus_btn = UI.make_button("0478", Vector2(76, 44), "secondary", tk)
	_syllabus_btn.name = "SyllabusBtn"
	_syllabus_btn.pressed.connect(toggle_syllabus)
	_lang_btn = UI.make_button("中 / EN", Vector2(84, 44), "secondary", tk)
	_lang_btn.name = "LangBtn"
	_lang_btn.pressed.connect(toggle_language)
	for tb in [_run_btn, _stop_btn, _clear_btn, _reset_btn, _syllabus_btn, _lang_btn]:
		toolbar.add_child(tb)

	# EditorSplit: LeftAuxPane (Lesson / Reference / PrincipleSlot) | EditorAndConsole
	_editor_split = HSplitContainer.new()
	_editor_split.name = "EditorSplit"
	_editor_split.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_editor_split.size_flags_vertical = Control.SIZE_EXPAND_FILL
	center.add_child(_editor_split)

	_left_aux_pane = PanelContainer.new()
	_left_aux_pane.name = "LeftAuxPane"
	_left_aux_pane.visible = false
	_left_aux_pane.custom_minimum_size = Vector2(310, 0)
	_left_aux_pane.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_editor_split.add_child(_left_aux_pane)

	var left_stack := Control.new()
	left_stack.name = "LeftAuxStack"
	left_stack.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	left_stack.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left_stack.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_left_aux_pane.add_child(left_stack)

	_lesson_pane = PanelsScript.LessonPaneView.new()
	_lesson_pane.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_lesson_pane.visible = false
	_lesson_pane.narrator_requested.connect(_on_narrator_target_clicked)
	_lesson_pane.open_companion_requested.connect(_on_open_companion_requested)
	_lesson_pane.reset_companion_requested.connect(_on_reset_companion_requested)
	left_stack.add_child(_lesson_pane)

	_reference_pane = PanelsScript.ReferencePaneView.new()
	_reference_pane.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_reference_pane.visible = false
	_reference_pane.narrator_requested.connect(_on_narrator_target_clicked)
	left_stack.add_child(_reference_pane)

	_principle_slot = PanelsScript.PrincipleLabView.new()
	_principle_slot.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_principle_slot.visible = false
	_principle_slot.narrator_requested.connect(_on_narrator_target_clicked)
	_principle_slot.lab_completed.connect(_on_principle_lab_completed)
	left_stack.add_child(_principle_slot)

	# Right side: EditorAndConsole (ALWAYS visible — never hidden!)
	_editor_console = VSplitContainer.new()
	_editor_console.name = "EditorAndConsole"
	_editor_console.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_editor_console.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_editor_split.add_child(_editor_console)

	_code_editor = CodeEdit.new()
	_code_editor.name = "CodeEditor"
	_code_editor.gutters_draw_line_numbers = true
	_code_editor.custom_minimum_size = Vector2(0, 210)
	_code_editor.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_code_editor.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_code_editor.indent_automatic = true
	_code_editor.indent_use_spaces = true
	_code_editor.indent_size = 4
	_code_editor.draw_tabs = false
	_code_editor.caret_blink = true
	_code_editor.highlight_current_line = true
	_code_editor.auto_brace_completion_enabled = true
	_code_editor.text_changed.connect(_on_code_text_changed)
	_code_editor.caret_changed.connect(_on_caret_changed)
	_code_editor.gui_input.connect(_on_code_editor_gui_input)
	_editor_console.add_child(_code_editor)

	_build_bottom_panel(tk)


func _build_bottom_panel(tk: Dictionary) -> void:
	_console_panel = PanelContainer.new()
	_console_panel.name = "ConsolePanel"
	_console_panel.custom_minimum_size = Vector2(0, 175)
	_console_panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_editor_console.add_child(_console_panel)

	var cv := VBoxContainer.new()
	cv.name = "ConsoleVBox"
	cv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cv.size_flags_vertical = Control.SIZE_EXPAND_FILL
	cv.add_theme_constant_override("separation", 6)
	_console_panel.add_child(cv)

	# Keep all console actions reachable without widening the editor in split mode.
	var tab_scroll := ScrollContainer.new()
	tab_scroll.name = "BottomTabScroll"
	tab_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	tab_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	tab_scroll.follow_focus = true
	cv.add_child(tab_scroll)

	var tab_bar := HBoxContainer.new()
	tab_bar.name = "BottomTabBar"
	tab_bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	tab_bar.add_theme_constant_override("separation", 4)
	tab_scroll.add_child(tab_bar)

	_tab_output_btn = UI.make_button("输出", Vector2(74, 44), "primary", tk)
	_tab_output_btn.name = "TabOutputBtn"
	_tab_output_btn.pressed.connect(select_bottom_tab.bind("output"))
	_tab_problems_btn = UI.make_button("问题", Vector2(74, 44), "ghost", tk)
	_tab_problems_btn.name = "TabProblemsBtn"
	_tab_problems_btn.pressed.connect(select_bottom_tab.bind("problems"))
	_tab_trace_btn = UI.make_button("追踪表", Vector2(78, 44), "ghost", tk)
	_tab_trace_btn.name = "TabTraceBtn"
	_tab_trace_btn.pressed.connect(select_bottom_tab.bind("trace"))
	_tab_files_btn = UI.make_button("虚拟文件", Vector2(88, 44), "ghost", tk)
	_tab_files_btn.name = "TabFilesBtn"
	_tab_files_btn.pressed.connect(select_bottom_tab.bind("files"))
	_tab_arrays_btn = UI.make_button("数组视图", Vector2(88, 44), "ghost", tk)
	_tab_arrays_btn.name = "TabArraysBtn"
	_tab_arrays_btn.pressed.connect(select_bottom_tab.bind("arrays"))
	for bt in [_tab_output_btn, _tab_problems_btn, _tab_trace_btn, _tab_files_btn, _tab_arrays_btn]:
		bt.add_theme_font_size_override("font_size", 14)
		tab_bar.add_child(bt)

	var sp := Control.new()
	sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sp.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tab_bar.add_child(sp)

	_error_jump_btn = UI.make_button("定位错误行", Vector2(108, 44), "ghost", tk)
	_error_jump_btn.name = "ErrorJumpBtn"
	_error_jump_btn.disabled = true
	_error_jump_btn.pressed.connect(func() -> void: jump_to_error())
	tab_bar.add_child(_error_jump_btn)

	var stack := Control.new()
	stack.name = "BottomPanelStack"
	stack.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	stack.size_flags_vertical = Control.SIZE_EXPAND_FILL
	cv.add_child(stack)

	# 1. OutputPane
	_output_pane = VBoxContainer.new()
	_output_pane.name = "OutputPane"
	_output_pane.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_output_pane.add_theme_constant_override("separation", 6)
	stack.add_child(_output_pane)

	_output_view = RichTextLabel.new()
	_output_view.name = "OutputView"
	_output_view.bbcode_enabled = false
	_output_view.selection_enabled = true
	_output_view.scroll_following = true
	_output_view.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_output_view.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_output_view.text = "点击「运行」查看纯文本输出预览。"
	_output_pane.add_child(_output_view)

	_input_prompt_bar = HBoxContainer.new()
	_input_prompt_bar.name = "InputPromptBar"
	_input_prompt_bar.visible = false
	_input_prompt_bar.add_theme_constant_override("separation", 8)
	_input_prompt_lbl = UI.make_label("INPUT >", "body", tk)
	_input_prompt_lbl.name = "InputPromptLabel"
	_input_line_edit = LineEdit.new()
	_input_line_edit.name = "InputLineEdit"
	_input_line_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_input_line_edit.custom_minimum_size = Vector2(140, 44)
	_input_line_edit.text_submitted.connect(_on_input_submitted)
	_input_submit_btn = UI.make_button("提交", Vector2(88, 44), "primary", tk)
	_input_submit_btn.name = "InputSubmitBtn"
	_input_submit_btn.pressed.connect(func() -> void: _on_input_submitted(_input_line_edit.text))
	_input_prompt_bar.add_child(_input_prompt_lbl)
	_input_prompt_bar.add_child(_input_line_edit)
	_input_prompt_bar.add_child(_input_submit_btn)
	_output_pane.add_child(_input_prompt_bar)

	# 2. ProblemsPane
	_problems_scroll = ScrollContainer.new()
	_problems_scroll.name = "ProblemsPane"
	_problems_scroll.visible = false
	_problems_scroll.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_problems_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	stack.add_child(_problems_scroll)
	_problems_list = VBoxContainer.new()
	_problems_list.name = "ProblemsList"
	_problems_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_problems_list.add_theme_constant_override("separation", 6)
	_problems_scroll.add_child(_problems_list)

	# 3. TracePane
	_trace_scroll = ScrollContainer.new()
	_trace_scroll.name = "TracePane"
	_trace_scroll.visible = false
	_trace_scroll.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	stack.add_child(_trace_scroll)
	_trace_box = VBoxContainer.new()
	_trace_box.name = "TraceBox"
	_trace_box.add_theme_constant_override("separation", 6)
	_trace_scroll.add_child(_trace_box)

	# 4. FilesPane (Virtual .txt Files)
	_files_pane = VBoxContainer.new()
	_files_pane.name = "FilesPane"
	_files_pane.visible = false
	_files_pane.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_files_pane.add_theme_constant_override("separation", 6)
	stack.add_child(_files_pane)

	var f_top := HBoxContainer.new()
	f_top.name = "FilesToolbar"
	f_top.add_theme_constant_override("separation", 6)
	_new_txt_edit = LineEdit.new()
	_new_txt_edit.name = "NewTxtNameEdit"
	_new_txt_edit.placeholder_text = "data.txt"
	_new_txt_edit.custom_minimum_size = Vector2(130, 44)
	_create_txt_btn = UI.make_button("+ 新建 .txt", Vector2(104, 44), "secondary", tk)
	_create_txt_btn.name = "CreateTxtBtn"
	_create_txt_btn.pressed.connect(_on_create_txt_pressed)
	_save_txt_btn = UI.make_button("保存文件", Vector2(92, 44), "primary", tk)
	_save_txt_btn.name = "SaveTxtBtn"
	_save_txt_btn.pressed.connect(_on_save_txt_pressed)
	_reset_txt_btn = UI.make_button("重置工作区", Vector2(104, 44), "ghost", tk)
	_reset_txt_btn.name = "ResetTxtBtn"
	_reset_txt_btn.pressed.connect(_on_reset_txt_pressed)
	for fn in [_new_txt_edit, _create_txt_btn, _save_txt_btn, _reset_txt_btn]:
		f_top.add_child(fn)
	_files_pane.add_child(f_top)

	_files_list_row = HFlowContainer.new()
	_files_list_row.name = "FilesListRow"
	_files_list_row.add_theme_constant_override("h_separation", 6)
	_files_list_row.add_theme_constant_override("v_separation", 6)
	_files_pane.add_child(_files_list_row)

	_txt_preview_edit = TextEdit.new()
	_txt_preview_edit.name = "TxtPreviewEdit"
	_txt_preview_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_txt_preview_edit.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_files_pane.add_child(_txt_preview_edit)

	# 5. ArraysPane
	_arrays_scroll = ScrollContainer.new()
	_arrays_scroll.name = "ArraysPane"
	_arrays_scroll.visible = false
	_arrays_scroll.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	stack.add_child(_arrays_scroll)
	_arrays_box = VBoxContainer.new()
	_arrays_box.name = "ArraysBox"
	_arrays_box.add_theme_constant_override("separation", 8)
	_arrays_scroll.add_child(_arrays_box)


func _build_status_bar(main_vbox: VBoxContainer, tk: Dictionary) -> void:
	_status_bar = PanelContainer.new()
	_status_bar.name = "StatusBar"
	_status_bar.custom_minimum_size = Vector2(0, 34)
	main_vbox.add_child(_status_bar)

	var sb_row := HBoxContainer.new()
	sb_row.name = "StatusBarRow"
	sb_row.add_theme_constant_override("separation", 14)
	_status_bar.add_child(sb_row)

	_status_syllabus_lbl = UI.make_label("IGCSE 0478", "caption", tk)
	_status_syllabus_lbl.name = "StatusSyllabusBadge"
	_status_caret_lbl = UI.make_label("Ln 1, Col 1", "caption", tk)
	_status_caret_lbl.name = "StatusCaretBadge"
	_status_spaces_lbl = UI.make_label("Spaces: 4", "caption", tk)
	_status_spaces_lbl.name = "StatusSpacesBadge"
	_status_lang_lbl = UI.make_label("中文", "caption", tk)
	_status_lang_lbl.name = "StatusLangBadge"
	_status_badge = UI.make_label("就绪", "caption", tk)
	_status_badge.name = "StatusBadge"
	_status_badge.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_status_badge.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT

	for sl in [_status_syllabus_lbl, _status_caret_lbl, _status_spaces_lbl, _status_lang_lbl, _status_badge]:
		sl.add_theme_font_size_override("font_size", 13)
		sb_row.add_child(sl)


# ------------------------------------------------------------------ styling & syntax highlighter
func _apply_theme() -> void:
	var tk := _tk()
	if _backdrop != null:
		_backdrop.color = tk["bg"] as Color
	if _activity_bar != null:
		_activity_bar.add_theme_stylebox_override("panel", PanelsScript.soft_panel(tk, tk["surface_alt"] as Color, 12, 4))
	if _file_sidebar != null:
		_file_sidebar.add_theme_stylebox_override("panel", PanelsScript.soft_panel(tk, tk["surface_alt"] as Color, 12, 8))
	if _left_aux_pane != null:
		_left_aux_pane.add_theme_stylebox_override("panel", PanelsScript.soft_panel(tk, tk["surface_alt"] as Color, 12, 4))
	if _console_panel != null:
		_console_panel.add_theme_stylebox_override("panel", PanelsScript.soft_panel(tk, tk["surface_alt"] as Color, 12, 8))
	if _status_bar != null:
		_status_bar.add_theme_stylebox_override("panel", PanelsScript.soft_panel(tk, tk["surface_alt"] as Color, 8, 6))

	if _code_editor != null:
		var esb := PanelsScript.soft_panel(tk, tk["surface"] as Color, 12, 10)
		_code_editor.add_theme_stylebox_override("normal", esb)
		var efb := esb.duplicate() as StyleBoxFlat
		efb.border_color = tk["accent"] as Color
		efb.set_border_width_all(2)
		_code_editor.add_theme_stylebox_override("focus", efb)
		_code_editor.add_theme_font_override("font", _font_mono())
		_code_editor.add_theme_font_size_override("font_size", ThemeScript.SIZE_CODE)
		_code_editor.add_theme_constant_override("line_spacing", 5)
		_code_editor.add_theme_color_override("font_color", tk["ink"] as Color)
		_code_editor.add_theme_color_override("caret_color", tk["accent"] as Color)
		_code_editor.add_theme_color_override("line_number_color", tk["ink_muted"] as Color)
		_code_editor.add_theme_color_override("current_line_color", tk["accent_soft"] as Color)
		_code_editor.add_theme_color_override("selection_color", tk["accent_soft"] as Color)
		_code_editor.add_theme_color_override("background_color", Color(0, 0, 0, 0))
		_refresh_editor_highlighting(tk)

	if _txt_preview_edit != null:
		_txt_preview_edit.add_theme_font_override("font", _font_mono())
		_txt_preview_edit.add_theme_font_size_override("font_size", 14)
		_txt_preview_edit.add_theme_color_override("font_color", tk["ink"] as Color)
		_txt_preview_edit.add_theme_stylebox_override("normal", PanelsScript.soft_panel(tk, tk["surface"] as Color, 8, 8))

	if _output_view != null:
		_output_view.add_theme_font_override("normal_font", _font_mono())
		_output_view.add_theme_font_size_override("normal_font_size", 14)
		_output_view.add_theme_color_override("default_color", tk["ink"] as Color)

	if _explorer_tree != null:
		_explorer_tree.add_theme_stylebox_override("panel", PanelsScript.soft_panel(tk, tk["surface"] as Color, 8, 4))
		_explorer_tree.add_theme_color_override("font_color", tk["ink"] as Color)
		_explorer_tree.add_theme_color_override("font_selected_color", tk["accent"] as Color)
		var selected_style := StyleBoxFlat.new()
		selected_style.bg_color = tk["accent_soft"] as Color
		_explorer_tree.add_theme_stylebox_override("selected", selected_style)
		_explorer_tree.add_theme_stylebox_override("selected_focus", selected_style)

	for lbl in [_sidebar_title, _breadcrumb_lbl, _status_syllabus_lbl, _status_caret_lbl, _status_spaces_lbl, _status_lang_lbl]:
		if lbl != null:
			lbl.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	_update_status_badge_color()

	UI.style_button(_run_btn, "primary", tk)
	UI.style_button(_stop_btn, "danger" if (_running or _waiting_input) else "secondary", tk)
	UI.style_button(_clear_btn, "secondary", tk)
	UI.style_button(_reset_btn, "ghost", tk)
	UI.style_button(_syllabus_btn, "secondary", tk)
	UI.style_button(_lang_btn, "secondary", tk)
	UI.style_button(_split_toggle_btn, "primary" if _left_aux_mode == "learn" else "secondary", tk)
	UI.style_button(_sidebar_collapse_btn, "ghost", tk)
	UI.style_button(_new_file_btn, "secondary", tk)
	UI.style_button(_new_folder_btn, "secondary", tk)
	UI.style_button(_new_learn_psc_btn, "secondary", tk)
	UI.style_button(_rename_btn, "ghost", tk)
	UI.style_button(_delete_btn, "danger", tk)
	UI.style_button(_reset_explorer_btn, "ghost", tk)
	UI.style_button(_inline_confirm_btn, "primary", tk)
	UI.style_button(_inline_cancel_btn, "secondary", tk)
	UI.style_button(_error_jump_btn, "ghost", tk)
	UI.style_button(_input_submit_btn, "primary", tk)
	UI.style_button(_create_txt_btn, "secondary", tk)
	UI.style_button(_save_txt_btn, "primary", tk)
	UI.style_button(_reset_txt_btn, "ghost", tk)

	_refresh_activity_buttons()
	_refresh_bottom_tab_buttons()
	_rebuild_tab_bar()
	_rebuild_explorer_tree()
	_refresh_left_aux_views()
	_refresh_problems_pane()
	_refresh_trace_pane()
	_refresh_files_pane()
	_refresh_arrays_pane()


func _refresh_editor_highlighting(tk: Dictionary) -> void:
	var tab: Dictionary = _tabs.get(_active_tab_key, {})
	_code_editor.syntax_highlighter = null if String(tab.get("path", "")).ends_with(".txt") else _make_highlighter(tk)


func _make_highlighter(tk: Dictionary) -> CodeHighlighter:
	var hl := CodeHighlighter.new()
	hl.number_color = tk["warning"] as Color
	hl.symbol_color = tk["ink_muted"] as Color
	hl.function_color = (tk["accent"] as Color).lerp(tk["success"] as Color, 0.35)
	hl.member_variable_color = tk["ink"] as Color
	var kw_col := (tk["accent"] as Color).lerp(tk["danger"] as Color, 0.28)
	for kw in KEYWORDS_COMMON:
		hl.add_keyword_color(kw, kw_col)
	if _syllabus == "alevel_9618":
		for kw9 in KEYWORDS_9618_EXTRA:
			hl.add_keyword_color(kw9, kw_col)
	var builtins: Array = BUILTINS_0478 if _syllabus == "igcse_0478" else BUILTINS_9618
	var fn_col := (tk["accent"] as Color).lerp(tk["success"] as Color, 0.35)
	for fn_name in builtins:
		hl.add_keyword_color(fn_name, fn_col)
	hl.add_color_region("\"", "\"", tk["success"] as Color, true)
	hl.add_color_region("'", "'", tk["success"] as Color, true)
	hl.add_color_region("//", "", tk["ink_muted"] as Color, true)
	return hl


# ------------------------------------------------------------------ Two-Root Explorer Tree
func _rebuild_explorer_tree() -> void:
	if _explorer_tree == null or _vfs == null:
		return
	var tk := _tk()
	_explorer_tree.set_block_signals(true)
	_explorer_tree.clear()
	var hidden_root := _explorer_tree.create_item()

	var ws_data: Dictionary = _vfs.get_tree("workspace")
	var ws_root := _explorer_tree.create_item(hidden_root)
	ws_root.set_text(0, _t("我的工作区", "My Workspace"))
	ws_root.set_metadata(0, {"root": "workspace", "path": "", "kind": "root", "readonly": false})
	ws_root.set_custom_color(0, tk["accent"] as Color)
	ws_root.collapsed = not bool(_expanded_tree_keys.get("workspace:", true))
	_restore_explorer_selection(ws_root)
	_populate_tree_children(ws_root, ws_data.get("children", []) as Array, "workspace", tk)

	var learn_data: Dictionary = _vfs.get_tree("learn")
	var learn_root := _explorer_tree.create_item(hidden_root)
	learn_root.set_text(0, _t("伪代码学习", "Learn Pseudocode"))
	learn_root.set_metadata(0, {"root": "learn", "path": "", "kind": "root", "readonly": true})
	learn_root.set_custom_color(0, tk["accent"] as Color)
	learn_root.collapsed = not bool(_expanded_tree_keys.get("learn:", true))
	_restore_explorer_selection(learn_root)
	_populate_tree_children(learn_root, learn_data.get("children", []) as Array, "learn", tk)
	_explorer_tree.set_block_signals(false)
	if _explorer_tree.get_selected() == null:
		_selected_node_meta.clear()


func _restore_explorer_selection(item: TreeItem) -> void:
	var meta := item.get_metadata(0) as Dictionary
	if meta.get("root") == _selected_node_meta.get("root") and meta.get("path") == _selected_node_meta.get("path"):
		item.select(0)
		_selected_node_meta = meta.duplicate(true)


func _populate_tree_children(parent_item: TreeItem, children: Array, root_id: String, tk: Dictionary) -> void:
	for ch_v in children:
		if not (ch_v is Dictionary):
			continue
		var ch := ch_v as Dictionary
		var item := _explorer_tree.create_item(parent_item)
		var path: String = String(ch.get("path", ""))
		var fname: String = String(ch.get("name", ""))
		var kind: String = String(ch.get("kind", "code"))
		var readonly: bool = bool(ch.get("readonly", false))
		var meta := {
			"root": root_id,
			"path": path,
			"name": fname,
			"kind": kind,
			"readonly": readonly,
			"chapter_id": path.get_base_dir() if root_id == "learn" and kind != "folder" else (path if root_id == "learn" else ""),
		}
		item.set_metadata(0, meta)

		var prefix := "[DIR] "
		var color: Color = tk["ink"] as Color
		if kind == "folder":
			prefix = ""
			var exp_key := "%s:%s" % [root_id, path]
			item.collapsed = not bool(_expanded_tree_keys.get(exp_key, root_id == "learn" and path.begins_with("01")))
		elif kind == ".lesson":
			prefix = "[课] "
			color = tk["accent"] as Color
		elif kind == "data":
			prefix = "[数据] "
			color = tk["warning"] as Color
		elif readonly:
			prefix = "[例] "
			color = tk["ink_muted"] as Color
		else:
			prefix = "[代码] "
			color = tk["ink"] as Color

		item.set_text(0, prefix + fname)
		item.set_custom_color(0, color)

		_restore_explorer_selection(item)

		var sub_children: Variant = ch.get("children", [])
		if sub_children is Array and not (sub_children as Array).is_empty():
			_populate_tree_children(item, sub_children as Array, root_id, tk)


func _on_tree_item_collapsed(item: TreeItem) -> void:
	if item == null:
		return
	var meta: Variant = item.get_metadata(0)
	if meta is Dictionary:
		var m := meta as Dictionary
		var key := "%s:%s" % [String(m.get("root", "")), String(m.get("path", ""))]
		_expanded_tree_keys[key] = not item.collapsed


func _on_tree_item_selected() -> void:
	var item := _explorer_tree.get_selected()
	if item == null:
		return
	var meta: Variant = item.get_metadata(0)
	if not (meta is Dictionary):
		return
	_selected_node_meta = (meta as Dictionary).duplicate(true)
	# Opening a file rebuilds the tree. Let the current TreeItem event finish first.
	_open_explorer_selection.call_deferred(_selected_node_meta)


func _open_explorer_selection(meta: Dictionary) -> void:
	if meta != _selected_node_meta:
		return
	var root_id := String(meta.get("root", ""))
	var path := String(meta.get("path", ""))
	var kind := String(meta.get("kind", ""))

	if kind == ".lesson":
		open_lesson(path)
	elif kind == "code" or kind == "data":
		open_file(root_id, path)
		if root_id == "workspace":
			_set_left_aux_mode("")


func _on_tree_item_activated() -> void:
	var item := _explorer_tree.get_selected()
	if item == null:
		return
	var meta: Variant = item.get_metadata(0)
	if meta is Dictionary and String((meta as Dictionary).get("kind", "")) in ["folder", "root"]:
		item.collapsed = not item.collapsed
		_on_tree_item_collapsed(item)


# ------------------------------------------------------------------ File / Tab / Lesson Opening
func open_file(root_id: String, rel_path: String) -> bool:
	if _vfs == null:
		return false
	var tab_key := "%s:%s" % [root_id, rel_path]
	if _tabs.has(tab_key):
		_switch_to_tab(tab_key)
		return true

	var res: Dictionary = _vfs.read_file(root_id, rel_path)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return false

	var meta: Dictionary = res.get("meta", {}) as Dictionary
	var content: String = String(res.get("content", ""))
	var readonly: bool = bool(res.get("readonly", false))
	var kind: String = String(meta.get("kind", "code"))
	var lesson_path: String = String(meta.get("lesson_path", ""))
	var default_hash: String = String(meta.get("default_source_hash", ""))

	_tabs[tab_key] = {
		"key": tab_key,
		"root": root_id,
		"path": rel_path,
		"name": rel_path.get_file(),
		"kind": kind,
		"readonly": readonly,
		"text": content,
		"saved_text": content,
		"dirty": false,
		"lesson_path": lesson_path,
		"default_source_hash": default_hash,
	}
	_tab_order.append(tab_key)
	_switch_to_tab(tab_key)
	if lesson_path != "":
		_active_lesson_path = lesson_path
		_refresh_left_aux_views()
	return true


func open_lesson(lesson_path: String) -> bool:
	if _vfs == null:
		return false
	var lres: Dictionary = _vfs.get_lesson(lesson_path)
	if not bool(lres.get("ok", false)):
		_set_status("error_msg", String(lres.get("error", "")))
		return false

	_active_lesson_path = lesson_path
	_expanded_tree_keys["learn:" + String(lres.get("chapter_id", ""))] = true

	var comp: Dictionary = _vfs.ensure_companion_file(lesson_path)
	if bool(comp.get("ok", false)):
		var comp_path: String = String(comp.get("path", ""))
		open_file("learn", comp_path)
	else:
		_set_status("error_msg", String(comp.get("error", "")))

	_set_left_aux_mode("learn")
	_set_sidebar_open(false)
	_rebuild_explorer_tree()
	return true


func _switch_to_tab(tab_key: String) -> void:
	if not _tabs.has(tab_key):
		return
	if _active_tab_key != "" and _active_tab_key != tab_key:
		_save_active_buffer_to_vfs()

	_active_tab_key = tab_key
	var tab := _tabs[tab_key] as Dictionary
	_selected_node_meta = {"root": tab["root"], "path": tab["path"]}
	_loading_editor = true
	if _code_editor != null:
		_code_editor.text = String(tab.get("text", ""))
		_code_editor.editable = not bool(tab.get("readonly", false))
		_refresh_editor_highlighting(_tk())
		_code_editor.set_caret_line(0)
		_code_editor.set_caret_column(0)
		_clear_error_highlight()
	_loading_editor = false

	var lpath := String(tab.get("lesson_path", ""))
	if lpath != "":
		_active_lesson_path = lpath

	_update_breadcrumb()
	_update_caret_status()
	_rebuild_tab_bar()
	_reveal_active_tab()
	_rebuild_explorer_tree()
	_refresh_left_aux_views()


func _close_tab(tab_key: String) -> void:
	if not _tabs.has(tab_key):
		return
	if tab_key == _active_tab_key:
		_save_active_buffer_to_vfs()
	_tabs.erase(tab_key)
	var idx := _tab_order.find(tab_key)
	if idx >= 0:
		_tab_order.remove_at(idx)

	if tab_key == _active_tab_key:
		_active_tab_key = ""
		if not _tab_order.is_empty():
			var next_idx := clampi(idx, 0, _tab_order.size() - 1)
			_switch_to_tab(_tab_order[next_idx])
		else:
			_loading_editor = true
			if _code_editor != null:
				_code_editor.text = ""
				_code_editor.editable = false
			_loading_editor = false
			_update_breadcrumb()
	_rebuild_tab_bar()


func _save_active_buffer_to_vfs() -> void:
	if _loading_editor or _active_tab_key == "" or not _tabs.has(_active_tab_key):
		return
	var tab := _tabs[_active_tab_key] as Dictionary
	if bool(tab.get("readonly", false)):
		return
	if _code_editor != null:
		tab["text"] = _code_editor.text
	var content := String(tab.get("text", ""))
	var wres: Dictionary = _vfs.write_file(String(tab["root"]), String(tab["path"]), content)
	if bool(wres.get("ok", false)):
		tab["saved_text"] = content
		tab["dirty"] = false
		if String(tab["path"]).ends_with(".txt"):
			_refresh_files_pane()
	_rebuild_tab_bar()


func _on_code_text_changed() -> void:
	if _loading_editor or _active_tab_key == "" or not _tabs.has(_active_tab_key):
		return
	var tab := _tabs[_active_tab_key] as Dictionary
	if bool(tab.get("readonly", false)):
		return
	var was_dirty := bool(tab.get("dirty", false))
	tab["text"] = _code_editor.text
	tab["dirty"] = (String(tab["text"]) != String(tab["saved_text"]))
	if tab["dirty"] != was_dirty:
		_rebuild_tab_bar()


func _rebuild_tab_bar() -> void:
	if _tab_bar_list == null:
		return
	_active_tab_button = null
	for ch in _tab_bar_list.get_children():
		_tab_bar_list.remove_child(ch)
		ch.queue_free()

	var tk := _tk()
	for tkey in _tab_order:
		if not _tabs.has(tkey):
			continue
		var tab := _tabs[tkey] as Dictionary
		var is_active := (tkey == _active_tab_key)
		var label_txt := String(tab.get("name", ""))
		if bool(tab.get("dirty", false)):
			label_txt = "● " + label_txt
		if bool(tab.get("readonly", false)):
			label_txt += _t(" [只读]", " [RO]")

		var group := HBoxContainer.new()
		group.add_theme_constant_override("separation", 2)

		var tbtn := UI.make_button(label_txt, Vector2(96, 44), "primary" if is_active else "secondary", tk)
		tbtn.name = "Tab_" + String(tab["name"]).replace(".", "_")
		tbtn.add_theme_font_size_override("font_size", 14)
		tbtn.pressed.connect(_switch_to_tab.bind(tkey))
		if is_active:
			_active_tab_button = tbtn

		var cbtn := UI.make_button("×", Vector2(44, 44), "ghost", tk)
		cbtn.name = "TabClose_" + String(tab["name"]).replace(".", "_")
		cbtn.pressed.connect(_close_tab.bind(tkey))

		group.add_child(tbtn)
		group.add_child(cbtn)
		_tab_bar_list.add_child(group)


func _reveal_active_tab() -> void:
	await get_tree().process_frame
	if is_instance_valid(_active_tab_button):
		(_tab_bar_list.get_parent() as ScrollContainer).ensure_control_visible(_active_tab_button)


func _update_breadcrumb() -> void:
	if _breadcrumb_lbl == null:
		return
	if _active_tab_key == "" or not _tabs.has(_active_tab_key):
		_breadcrumb_lbl.text = _t("未打开文件", "No file open")
		return
	var tab := _tabs[_active_tab_key] as Dictionary
	var root_name := _t("我的工作区", "My Workspace") if String(tab["root"]) == "workspace" else _t("伪代码学习", "Learn Pseudocode")
	var rel_parts := String(tab["path"]).split("/")
	_breadcrumb_lbl.text = "%s > %s" % [root_name, " > ".join(rel_parts)]


# ------------------------------------------------------------------ Explorer CRUD (touch-friendly + programmatic)
func _resolve_workspace_target_dir() -> String:
	if String(_selected_node_meta.get("root", "")) == "workspace":
		var kind := String(_selected_node_meta.get("kind", ""))
		var path := String(_selected_node_meta.get("path", ""))
		if kind == "folder":
			return path
		if kind == "code" or kind == "data":
			return path.get_base_dir()
	return ""


func _resolve_learn_target_chapter() -> String:
	if String(_selected_node_meta.get("root", "")) == "learn":
		var cid := String(_selected_node_meta.get("chapter_id", ""))
		if cid != "":
			return cid
		var path := String(_selected_node_meta.get("path", ""))
		if path != "":
			return path.get_base_dir() if path.contains("/") else path
	if _active_lesson_path != "":
		return _active_lesson_path.get_base_dir()
	return "01-基础与变量"


func _prompt_new_workspace_file() -> void:
	var dir := _resolve_workspace_target_dir()
	var idx := 1
	var candidate := "note_%02d.psc" % idx
	var prefix := "" if dir == "" else dir + "/"
	while bool(_vfs.read_file("workspace", prefix + candidate).get("ok", false)):
		idx += 1
		candidate = "note_%02d.psc" % idx
	_open_inline_prompt("new_ws_file", _t("在工作区新建 (.psc / .txt)：", "New Workspace File (.psc / .txt):"), candidate)


func _prompt_new_workspace_folder() -> void:
	var idx := 1
	var candidate := "folder_%02d" % idx
	_open_inline_prompt("new_ws_folder", _t("新建工作区文件夹：", "New Workspace Folder:"), candidate)


func _prompt_new_learn_file() -> void:
	var chap := _resolve_learn_target_chapter()
	var idx := 1
	var candidate := "practice_%02d.psc" % idx
	while bool(_vfs.read_file("learn", "%s/%s" % [chap, candidate]).get("ok", false)):
		idx += 1
		candidate = "practice_%02d.psc" % idx
	_open_inline_prompt("new_learn_psc", _t("在 [%s] 旁新建 .psc：" % chap, "New .psc in [%s]:" % chap), candidate)


func _prompt_rename_selected() -> void:
	if _selected_node_meta.is_empty():
		_set_status("error_msg", _t("请先在资源管理器选中文件或文件夹", "Select a file or folder first"))
		return
	if bool(_selected_node_meta.get("readonly", false)) or String(_selected_node_meta.get("kind", "")) == "root":
		_set_status("error_msg", _t("只读课程文档、官方示例与根目录不可重命名", "Read-only lessons, examples, and roots cannot be renamed"))
		return
	var cur_name := String(_selected_node_meta.get("path", "")).get_file()
	_open_inline_prompt("rename", _t("重命名为：", "Rename to:"), cur_name)


func _open_inline_prompt(op: String, title: String, default_text: String) -> void:
	_pending_inline_op = op
	_inline_prompt_lbl.text = title
	_inline_prompt_input.text = default_text
	_inline_prompt_bar.visible = true
	_inline_prompt_input.grab_focus()
	_inline_prompt_input.select_all()


func _cancel_inline_prompt() -> void:
	_pending_inline_op = ""
	_inline_prompt_bar.visible = false


func _confirm_inline_prompt() -> void:
	var raw_name := _inline_prompt_input.text.strip_edges()
	var op := _pending_inline_op
	_cancel_inline_prompt()
	if raw_name == "":
		return
	match op:
		"new_ws_file":
			create_workspace_file(_resolve_workspace_target_dir(), raw_name)
		"new_ws_folder":
			create_workspace_folder(_resolve_workspace_target_dir(), raw_name)
		"new_learn_psc":
			create_learn_practice_file(_resolve_learn_target_chapter(), raw_name)
		"rename":
			rename_selected_node(raw_name)


func create_workspace_file(parent_dir: String, file_name: String, initial_content: String = "") -> Dictionary:
	var content := initial_content
	if content == "" and file_name.ends_with(".psc"):
		content = "// " + file_name + "\nDECLARE x : INTEGER\nx <- 1\nOUTPUT x\n"
	var res: Dictionary = _vfs.create_file("workspace", parent_dir, file_name, content)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return res
	if parent_dir != "":
		_expanded_tree_keys["workspace:" + parent_dir] = true
	var created_path := String(res.get("path", ""))
	_rebuild_explorer_tree()
	if open_file("workspace", created_path):
		_code_editor.grab_focus()
	if created_path.ends_with(".txt"):
		_refresh_files_pane()
	return res


func create_workspace_folder(parent_dir: String, folder_name: String) -> Dictionary:
	var res: Dictionary = _vfs.create_folder("workspace", parent_dir, folder_name)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return res
	if parent_dir != "":
		_expanded_tree_keys["workspace:" + parent_dir] = true
	_expanded_tree_keys["workspace:" + String(res.get("path", ""))] = true
	_rebuild_explorer_tree()
	return res


func create_learn_practice_file(chapter_id: String, file_name: String, initial_content: String = "") -> Dictionary:
	var content := initial_content
	if content == "":
		content = "// %s 课旁自由练习\nDECLARE ans : INTEGER\nans <- 0\nOUTPUT ans\n" % chapter_id
	var res: Dictionary = _vfs.create_file("learn", chapter_id, file_name, content)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return res
	_expanded_tree_keys["learn:" + chapter_id] = true
	_rebuild_explorer_tree()
	open_file("learn", String(res.get("path", "")))
	return res


func rename_selected_node(new_name: String) -> Dictionary:
	if _selected_node_meta.is_empty():
		return {"ok": false, "error": "No selection"}
	var root_id := String(_selected_node_meta.get("root", ""))
	var old_path := String(_selected_node_meta.get("path", ""))
	var res: Dictionary = _vfs.rename_node(root_id, old_path, new_name)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return res

	var new_path := String(res.get("path", ""))
	var old_key := "%s:%s" % [root_id, old_path]
	if _tabs.has(old_key):
		var tab := _tabs[old_key] as Dictionary
		_tabs.erase(old_key)
		var new_key := "%s:%s" % [root_id, new_path]
		tab["key"] = new_key
		tab["path"] = new_path
		tab["name"] = new_path.get_file()
		_tabs[new_key] = tab
		var tidx := _tab_order.find(old_key)
		if tidx >= 0:
			_tab_order[tidx] = new_key
		if _active_tab_key == old_key:
			_active_tab_key = new_key
			_refresh_editor_highlighting(_tk())
	_selected_node_meta["path"] = new_path
	_rebuild_tab_bar()
	_update_breadcrumb()
	_rebuild_explorer_tree()
	_refresh_files_pane()
	return res


func delete_selected_node() -> Dictionary:
	if _selected_node_meta.is_empty():
		_set_status("error_msg", _t("请先选中要删除的文件或文件夹", "Select a file or folder to delete"))
		return {"ok": false, "error": "No selection"}
	var root_id := String(_selected_node_meta.get("root", ""))
	var path := String(_selected_node_meta.get("path", ""))
	var res: Dictionary = _vfs.delete_node(root_id, path)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return res
	var tkey := "%s:%s" % [root_id, path]
	if _tabs.has(tkey):
		_close_tab(tkey)
	_selected_node_meta.clear()
	_rebuild_explorer_tree()
	_refresh_files_pane()
	return res


func reset_selected_node() -> void:
	if String(_selected_node_meta.get("root", "")) == "learn" and _active_lesson_path != "":
		_on_reset_companion_requested(_active_lesson_path)
		return
	_vfs.reset_workspace()
	# Reload any open workspace tabs that still exist
	for tkey in _tab_order.duplicate():
		if not _tabs.has(tkey):
			continue
		var tab := _tabs[tkey] as Dictionary
		if String(tab["root"]) != "workspace":
			continue
		var rres: Dictionary = _vfs.read_file("workspace", String(tab["path"]))
		if bool(rres.get("ok", false)):
			var txt := String(rres.get("content", ""))
			tab["text"] = txt
			tab["saved_text"] = txt
			tab["dirty"] = false
			if tkey == _active_tab_key and _code_editor != null:
				_loading_editor = true
				_code_editor.text = txt
				_loading_editor = false
		else:
			_close_tab(tkey)
	_rebuild_tab_bar()
	_rebuild_explorer_tree()
	_refresh_files_pane()
	_set_status("reset", 0)


# ------------------------------------------------------------------ Split / Aux / Activity Bar
func _toggle_sidebar() -> void:
	_set_sidebar_open(not _sidebar_open)
	if not _sidebar_open:
		_act_explorer_btn.grab_focus()


func _set_sidebar_open(is_open: bool) -> void:
	_sidebar_open = is_open
	if _file_sidebar != null:
		_file_sidebar.visible = _sidebar_open
	_refresh_activity_buttons()


func _on_act_explorer() -> void:
	_toggle_sidebar()


func _set_left_aux_mode(mode: String) -> void:
	_left_aux_mode = mode
	var show_left := (mode != "")
	if _left_aux_pane != null:
		_left_aux_pane.visible = show_left
	if _lesson_pane != null:
		_lesson_pane.visible = (mode == "learn")
	if _reference_pane != null:
		_reference_pane.visible = (mode == "reference")
	if _principle_slot != null:
		_principle_slot.visible = (mode == "principle")
	# NEVER hide _editor_console!
	if _editor_console != null:
		_editor_console.visible = true

	_refresh_activity_buttons()
	_refresh_left_aux_views()
	var tk := _tk()
	if _split_toggle_btn != null:
		UI.style_button(_split_toggle_btn, "primary" if mode == "learn" else "secondary", tk)
	_refresh_split_toggle_text()
	principle_toggled.emit(mode == "principle")
	_push_shell()


func toggle_learn_split() -> void:
	if _left_aux_mode == "learn":
		_set_left_aux_mode("")
	else:
		if _active_lesson_path == "":
			open_lesson(DEFAULT_LESSON_PATH)
		else:
			_set_left_aux_mode("learn")


func toggle_reference_pane() -> void:
	_set_left_aux_mode("" if _left_aux_mode == "reference" else "reference")


func toggle_principle_slot() -> void:
	_set_left_aux_mode("" if _left_aux_mode == "principle" else "principle")


func _refresh_activity_buttons() -> void:
	var tk := _tk()
	if _act_explorer_btn != null:
		_refresh_explorer_button_text()
		UI.style_button(_act_explorer_btn, "primary" if _sidebar_open else "ghost", tk)
	if _act_learn_btn != null:
		UI.style_button(_act_learn_btn, "primary" if _left_aux_mode == "learn" else "ghost", tk)
	if _act_ref_btn != null:
		UI.style_button(_act_ref_btn, "primary" if _left_aux_mode == "reference" else "ghost", tk)
	if _act_principle_btn != null:
		UI.style_button(_act_principle_btn, "primary" if _left_aux_mode == "principle" else "ghost", tk)


func _refresh_left_aux_views() -> void:
	var tk := _tk()
	var mono := _font_mono()
	if _lesson_pane != null and _vfs != null:
		var lesson: Dictionary = _vfs.get_lesson(_active_lesson_path) if _active_lesson_path != "" else {}
		if not bool(lesson.get("ok", false)):
			lesson = {}
		var comp: Dictionary = _lesson_completions.get(_active_lesson_path, {}) as Dictionary
		_lesson_pane.update_view(lesson, comp, _syllabus, _lang_en, tk, mono)
	if _reference_pane != null and _vfs != null:
		var cards: Array[Dictionary] = _vfs.get_reference_cards(_syllabus)
		_reference_pane.update_view(cards, _syllabus, _lang_en, tk, mono)
	if _principle_slot != null:
		_principle_slot.update_view(_lang_en, tk)


func _on_open_companion_requested(lesson_path: String) -> void:
	open_lesson(lesson_path)


func _on_reset_companion_requested(lesson_path: String) -> void:
	var res: Dictionary = _vfs.reset_companion_file(lesson_path)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return
	var comp_path := String(res.get("path", ""))
	var tkey := "learn:%s" % comp_path
	var content := String(res.get("content", ""))
	if _tabs.has(tkey):
		var tab := _tabs[tkey] as Dictionary
		tab["text"] = content
		tab["saved_text"] = content
		tab["dirty"] = false
	open_file("learn", comp_path)
	if tkey == _active_tab_key and _code_editor != null:
		_loading_editor = true
		_code_editor.text = content
		_loading_editor = false
	_lesson_completions.erase(lesson_path)
	_rebuild_tab_bar()
	_refresh_left_aux_views()
	_set_status("reset", 0)


func _on_principle_lab_completed(lab_id: String) -> void:
	var store := _autoload("AppStore")
	if store != null and store.has_method("record_completion"):
		store.call("record_completion", "pseudocode", lab_id, {"interactive_steps": 3})


# ------------------------------------------------------------------ Bottom Panel Tabs
func select_bottom_tab(tab_id: String) -> void:
	_active_bottom_tab = tab_id
	if _output_pane != null:
		_output_pane.visible = (tab_id == "output")
	if _problems_scroll != null:
		_problems_scroll.visible = (tab_id == "problems")
	if _trace_scroll != null:
		_trace_scroll.visible = (tab_id == "trace")
	if _files_pane != null:
		_files_pane.visible = (tab_id == "files")
	if _arrays_scroll != null:
		_arrays_scroll.visible = (tab_id == "arrays")
	_refresh_bottom_tab_buttons()


func _refresh_bottom_tab_buttons() -> void:
	var tk := _tk()
	var mapping := {
		"output": _tab_output_btn,
		"problems": _tab_problems_btn,
		"trace": _tab_trace_btn,
		"files": _tab_files_btn,
		"arrays": _tab_arrays_btn,
	}
	for k in mapping.keys():
		var b := mapping[k] as Button
		if b != null:
			UI.style_button(b, "primary" if k == _active_bottom_tab else "ghost", tk)


func _refresh_problems_pane() -> void:
	if _problems_list == null:
		return
	PanelsScript.populate_problems(
		_problems_list, _last_problems, _lang_en, _tk(),
		func(line_num: int, col_num: int) -> void: jump_to_error(line_num, col_num),
		func(target_id: String) -> void: _on_narrator_target_clicked(target_id)
	)
	if _tab_problems_btn != null:
		var base := _t("问题", "Problems")
		_tab_problems_btn.text = "%s (%d)" % [base, _last_problems.size()] if not _last_problems.is_empty() else base


func _refresh_trace_pane() -> void:
	if _trace_box == null:
		return
	PanelsScript.populate_trace(_trace_box, _last_trace, _lang_en, _tk(), _font_mono())


func _refresh_arrays_pane() -> void:
	if _arrays_box == null:
		return
	PanelsScript.populate_arrays(_arrays_box, _last_arrays, _lang_en, _tk(), _font_mono())


func _refresh_files_pane() -> void:
	if _files_list_row == null or _vfs == null:
		return
	for ch in _files_list_row.get_children():
		_files_list_row.remove_child(ch)
		ch.queue_free()
	var tk := _tk()
	var data_files: Dictionary = _vfs.export_data_files()
	var keys: Array[String] = []
	for k in data_files.keys():
		keys.append(String(k))
	keys.sort()

	if _selected_data_file == "" or not data_files.has(_selected_data_file):
		_selected_data_file = keys[0] if not keys.is_empty() else ""

	for fk in keys:
		var is_sel := (fk == _selected_data_file)
		var b := UI.make_button(fk, Vector2(92, 44), "primary" if is_sel else "secondary", tk)
		b.add_theme_font_size_override("font_size", 13)
		b.pressed.connect(func() -> void:
			_selected_data_file = fk
			_refresh_files_pane()
		)
		_files_list_row.add_child(b)

	if _txt_preview_edit != null:
		if _selected_data_file != "" and data_files.has(_selected_data_file):
			_txt_preview_edit.editable = true
			_txt_preview_edit.text = String(data_files[_selected_data_file])
		else:
			_txt_preview_edit.editable = false
			_txt_preview_edit.text = ""


func _on_create_txt_pressed() -> void:
	if _vfs == null or _new_txt_edit == null:
		return
	var fname := _new_txt_edit.text.strip_edges()
	if fname == "":
		fname = "data.txt"
	elif not fname.ends_with(".txt"):
		fname += ".txt"
	var res: Dictionary = _vfs.create_file("workspace", "", fname, "")
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return
	_selected_data_file = String(res.get("path", fname))
	_new_txt_edit.text = ""
	_rebuild_explorer_tree()
	_refresh_files_pane()


func _on_save_txt_pressed() -> void:
	if _vfs == null or _selected_data_file == "" or _txt_preview_edit == null:
		return
	var res: Dictionary = _vfs.write_file("workspace", _selected_data_file, _txt_preview_edit.text)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return
	_set_status("saved_file", _selected_data_file)


func _on_reset_txt_pressed() -> void:
	_vfs.reset_workspace()
	_rebuild_explorer_tree()
	_refresh_files_pane()
	_set_status("reset", 0)


# ------------------------------------------------------------------ CodeEdit caret / shortcuts / Narrator
func _on_code_editor_gui_input(event: InputEvent) -> void:
	if event is InputEventKey:
		var ke := event as InputEventKey
		if ke.pressed and not ke.echo:
			var is_run := (ke.keycode == KEY_F5) or ((ke.ctrl_pressed or ke.meta_pressed) and (ke.keycode == KEY_ENTER or ke.keycode == KEY_KP_ENTER))
			if is_run:
				run_code()
				get_viewport().set_input_as_handled()


func _on_caret_changed() -> void:
	_update_caret_status()
	var word := _word_under_caret()
	if word != "" and KEYWORD_TO_NARRATOR.has(word):
		_update_narrator_if_open(String(KEYWORD_TO_NARRATOR[word]))


func _update_caret_status() -> void:
	if _status_caret_lbl == null or _code_editor == null:
		return
	var ln := _code_editor.get_caret_line() + 1
	var col := _code_editor.get_caret_column() + 1
	_status_caret_lbl.text = "Ln %d, Col %d" % [ln, col]


func _word_under_caret() -> String:
	if _code_editor == null:
		return ""
	var line_idx := _code_editor.get_caret_line()
	var col_idx := _code_editor.get_caret_column()
	if line_idx < 0 or line_idx >= _code_editor.get_line_count():
		return ""
	var line_txt := _code_editor.get_line(line_idx)
	if line_txt.is_empty():
		return ""
	var p := clampi(col_idx, 0, line_txt.length())
	if p == line_txt.length() and p > 0:
		p -= 1
	var start := p
	while start > 0 and _is_ident_char(line_txt.unicode_at(start - 1)):
		start -= 1
	var end := p
	while end < line_txt.length() and _is_ident_char(line_txt.unicode_at(end)):
		end += 1
	return line_txt.substr(start, end - start).to_upper()


static func _is_ident_char(cp: int) -> bool:
	return (cp >= 65 and cp <= 90) or (cp >= 97 and cp <= 122) or (cp >= 48 and cp <= 57) or cp == 95


func _on_narrator_target_clicked(target_id: String) -> void:
	narrator_requested.emit(target_id)
	if _shell != null and is_instance_valid(_shell):
		if _shell.has_method("open_narrator_for_target"):
			_shell.call("open_narrator_for_target", target_id)
		elif _shell.has_method("update_narrator_target"):
			_shell.call("update_narrator_target", target_id)


func _update_narrator_if_open(target_id: String) -> void:
	if _shell != null and is_instance_valid(_shell) and _shell.has_method("update_narrator_target"):
		_shell.call("update_narrator_target", target_id)


# ------------------------------------------------------------------ Execution (Stepped + Interactive INPUT + CD-07)
func run_code() -> void:
	if _code_editor == null or _interpreter == null:
		return
	if _running or _waiting_input:
		_interpreter.cancel()
		_running = false
		_waiting_input = false

	_save_active_buffer_to_vfs()

	if _active_tab_key != "" and _tabs.has(_active_tab_key):
		var tab := _tabs[_active_tab_key] as Dictionary
		if String(tab.get("kind", "")) == "data":
			_set_status("error_msg", _t("当前打开的是 .txt 数据文件，请切换到 .psc 程序文件运行", "Cannot run a .txt data file; switch to a .psc file"))
			return

	_clear_error_highlight()
	_last_problems.clear()
	_last_trace.clear()
	_last_arrays.clear()
	_error_line = -1
	_error_col = 1
	if _error_jump_btn != null:
		_error_jump_btn.disabled = true
	if _input_prompt_bar != null:
		_input_prompt_bar.visible = false
	if _output_view != null:
		_output_view.text = ""

	var opts := {
		"syllabus": _syllabus,
		"locale": "en" if _lang_en else "zh",
		"vfs_files": _vfs.export_data_files() if _vfs != null else {},
	}
	var st: Dictionary = _interpreter.start_stepped(_code_editor.text, opts)
	var status := String(st.get("status", ""))
	if status == "running":
		_running = true
		_waiting_input = false
		_run_btn.disabled = true
		_stop_btn.disabled = false
		UI.style_button(_stop_btn, "danger", _tk())
		_set_status("running", 0)
	else:
		_finish_or_pause_execution(st)


func stop_code() -> void:
	if _interpreter != null and (_running or _waiting_input):
		var st: Dictionary = _interpreter.cancel()
		_finish_or_pause_execution(st)
		return
	_running = false
	_waiting_input = false
	if _input_prompt_bar != null:
		_input_prompt_bar.visible = false
	_run_btn.disabled = false
	_stop_btn.disabled = true
	UI.style_button(_stop_btn, "secondary", _tk())
	_set_status("stopped", 0)


func _on_input_submitted(raw_text: String) -> void:
	if not _waiting_input or _interpreter == null:
		return
	_waiting_input = false
	if _input_prompt_bar != null:
		_input_prompt_bar.visible = false
	if _input_line_edit != null:
		_input_line_edit.text = ""

	var st: Dictionary = _interpreter.provide_input(raw_text)
	var status := String(st.get("status", ""))
	if status == "running":
		_running = true
		_run_btn.disabled = true
		_stop_btn.disabled = false
		UI.style_button(_stop_btn, "danger", _tk())
		_set_status("running", 0)
	else:
		_finish_or_pause_execution(st)


func _render_live_output(st: Dictionary) -> void:
	if _output_view == null:
		return
	var out_raw: Variant = st.get("output", [])
	if out_raw is Array:
		var lines: Array[String] = []
		for item in (out_raw as Array):
			lines.append(String(item))
		_output_view.text = "\n".join(lines)


func _finish_or_pause_execution(st: Dictionary) -> void:
	var status := String(st.get("status", ""))
	_last_trace = st.get("trace", []) as Array if st.get("trace", []) is Array else []
	_last_arrays = st.get("arrays", {}) as Dictionary if st.get("arrays", {}) is Dictionary else {}
	_refresh_trace_pane()
	_refresh_arrays_pane()

	if status == "waiting_input":
		_running = false
		_waiting_input = true
		_run_btn.disabled = true
		_stop_btn.disabled = false
		UI.style_button(_stop_btn, "danger", _tk())
		_render_live_output(st)
		select_bottom_tab("output")
		var pname := String(st.get("input_prompt", "value"))
		if _input_prompt_lbl != null:
			_input_prompt_lbl.text = "INPUT %s >" % pname
		if _input_prompt_bar != null:
			_input_prompt_bar.visible = true
		if _input_line_edit != null:
			_input_line_edit.text = ""
			_input_line_edit.grab_focus()
		_set_status("waiting_input", pname)
		return

	_running = false
	_waiting_input = false
	_run_btn.disabled = false
	_stop_btn.disabled = true
	UI.style_button(_stop_btn, "secondary", _tk())
	if _input_prompt_bar != null:
		_input_prompt_bar.visible = false

	# Sync virtual .txt files produced/modified during execution
	if _vfs != null:
		var vfs_out: Variant = st.get("vfs_files", {})
		if vfs_out is Dictionary:
			_vfs.import_data_files(vfs_out as Dictionary)
			_rebuild_explorer_tree()
			_refresh_files_pane()

	if status == "cancelled":
		_render_live_output(st)
		_set_status("stopped", 0)
		return

	if status == "success":
		var out_lines: Array[String] = []
		var out_raw: Variant = st.get("output", [])
		if out_raw is Array:
			for item in (out_raw as Array):
				out_lines.append(String(item))
		var joined := "\n".join(out_lines)
		if _output_view != null:
			_output_view.text = joined if not out_lines.is_empty() else _t("(无输出)", "(no output)")
		_last_problems.clear()
		_refresh_problems_pane()
		_set_status("ok", out_lines.size())
		_evaluate_lesson_completion(st, out_lines.size())
		program_ran.emit(true, joined)
		_push_shell()
		return

	# status == "error"
	var err_dict: Dictionary = st.get("error", {}) as Dictionary
	var probs_raw: Variant = st.get("problems", [])
	_last_problems = (probs_raw as Array).duplicate(true) if (probs_raw is Array and not (probs_raw as Array).is_empty()) else ([err_dict] if not err_dict.is_empty() else [])
	_error_line = maxi(1, int(err_dict.get("line", 1)))
	_error_col = maxi(1, int(err_dict.get("column", err_dict.get("col", 1))))
	if _error_jump_btn != null:
		_error_jump_btn.disabled = false
	_highlight_error_line(_error_line - 1)

	var err_short: String = InterpScript._Errors.format_short(err_dict, "en" if _lang_en else "zh")
	var hint_str: String = String(err_dict.get("hint", ""))
	var full_msg := err_short if hint_str == "" else "%s\n%s%s" % [err_short, _t("提示：", "Hint: "), hint_str]
	if _output_view != null:
		var prev := _render_output_lines_str(st)
		_output_view.text = (prev + "\n" + full_msg) if prev != "" else full_msg
	_refresh_problems_pane()
	_set_status("err_line", [_error_line, _error_col])
	_evaluate_lesson_completion(st, 0)
	program_ran.emit(false, full_msg)
	_push_shell()


func _render_output_lines_str(st: Dictionary) -> String:
	var out_raw: Variant = st.get("output", [])
	if not (out_raw is Array):
		return ""
	var lines: Array[String] = []
	for item in (out_raw as Array):
		lines.append(String(item))
	return "\n".join(lines)


func _evaluate_lesson_completion(run_result: Dictionary, out_count: int) -> void:
	if _vfs == null or _active_tab_key == "" or not _tabs.has(_active_tab_key):
		return
	var tab := _tabs[_active_tab_key] as Dictionary
	var lesson_path := String(tab.get("lesson_path", ""))
	if lesson_path == "":
		return
	var src := _code_editor.text if _code_editor != null else String(tab.get("text", ""))
	var chk: Dictionary = _vfs.check_lesson_completion(lesson_path, src, run_result)
	_lesson_completions[lesson_path] = chk
	_refresh_left_aux_views()

	if bool(chk.get("completed", false)):
		if not _lesson_contracts.has(lesson_path):
			_lesson_contracts[lesson_path] = ContractScript.new(
				"pseudocode", lesson_path, {"completed": false},
				func(s: Dictionary) -> bool: return bool(s.get("completed", false))
			)
		var lcon := _lesson_contracts[lesson_path] as RefCounted
		lcon.call("record_simulated_action", &"run_lesson",
			{"completed": false, "hash": String(tab.get("default_source_hash", ""))},
			{"completed": true, "hash": src.sha256_text(), "lesson": lesson_path}
		)
		_has_ran_ok = true
		_contract.record_simulated_action(&"run_code", {"ran": false}, {
			"ran": true, "lines": out_count, "lesson": lesson_path, "hash": src.sha256_text()
		})


func clear_output() -> void:
	_error_line = -1
	_error_col = 1
	_clear_error_highlight()
	_last_problems.clear()
	_last_trace.clear()
	_last_arrays.clear()
	if _error_jump_btn != null:
		_error_jump_btn.disabled = true
	if _output_view != null:
		_output_view.text = ""
	if _input_prompt_bar != null:
		_input_prompt_bar.visible = false
	_refresh_problems_pane()
	_refresh_trace_pane()
	_refresh_arrays_pane()
	_set_status("cleared", 0)


func reset_code() -> void:
	if _active_tab_key != "" and _tabs.has(_active_tab_key):
		var tab := _tabs[_active_tab_key] as Dictionary
		var lpath := String(tab.get("lesson_path", ""))
		if lpath != "":
			_on_reset_companion_requested(lpath)
			clear_output()
			_set_status("reset", 0)
			return
		var saved := String(tab.get("saved_text", ""))
		if String(tab.get("root", "")) == "workspace" and VfsScript.DEFAULT_WORKSPACE_FILES.has(String(tab.get("path", ""))):
			saved = String(VfsScript.DEFAULT_WORKSPACE_FILES[String(tab["path"])])
			_vfs.write_file("workspace", String(tab["path"]), saved)
		tab["text"] = saved
		tab["saved_text"] = saved
		tab["dirty"] = false
		if _code_editor != null:
			_loading_editor = true
			_code_editor.text = saved
			_loading_editor = false
		_rebuild_tab_bar()
	clear_output()
	_set_status("reset", 0)


func jump_to_error(line_1based: int = -1, col_1based: int = -1) -> void:
	var target_line := line_1based if line_1based > 0 else _error_line
	var target_col := col_1based if col_1based > 0 else _error_col
	if target_line <= 0 or _code_editor == null:
		return
	var line_idx := clampi(target_line - 1, 0, maxi(0, _code_editor.get_line_count() - 1))
	var col_idx := maxi(0, target_col - 1)
	_code_editor.set_caret_line(line_idx)
	_code_editor.set_caret_column(col_idx)
	_code_editor.center_viewport_to_caret()
	_code_editor.grab_focus()
	_update_caret_status()


func _highlight_error_line(line_0: int) -> void:
	if _code_editor == null or line_0 < 0 or line_0 >= _code_editor.get_line_count():
		return
	var tk := _tk()
	_code_editor.set_line_background_color(line_0, tk["danger_soft"] as Color)


func _clear_error_highlight() -> void:
	if _code_editor == null:
		return
	for i in range(_code_editor.get_line_count()):
		_code_editor.set_line_background_color(i, Color(0, 0, 0, 0))


# ------------------------------------------------------------------ Language & Syllabus Switching
func toggle_language() -> void:
	_lang_en = not _lang_en
	_refresh_locale_texts()
	_rebuild_explorer_tree()
	_rebuild_tab_bar()
	_update_breadcrumb()
	_refresh_left_aux_views()
	_refresh_problems_pane()
	_refresh_trace_pane()
	_refresh_arrays_pane()
	_push_shell()


func toggle_syllabus() -> void:
	_syllabus = "alevel_9618" if _syllabus == "igcse_0478" else "igcse_0478"
	if _code_editor != null:
		_code_editor.indent_size = 3 if _syllabus == "alevel_9618" else 4
		_refresh_editor_highlighting(_tk())
	_refresh_locale_texts()
	_refresh_left_aux_views()


func _refresh_split_toggle_text() -> void:
	if _split_toggle_btn != null:
		_split_toggle_btn.text = _t("仅代码", "Code Only") if _left_aux_mode == "learn" else _t("左学右写", "Split Learn")


func _refresh_explorer_button_text() -> void:
	if _act_explorer_btn != null:
		_act_explorer_btn.text = _t("文件", "Files") if _sidebar_open else _t("展开", "Show")
		_act_explorer_btn.tooltip_text = _t("收起资源管理器", "Hide Explorer") if _sidebar_open else _t("展开资源管理器", "Show Explorer")


func _refresh_locale_texts() -> void:
	_refresh_explorer_button_text()
	if _act_learn_btn != null:
		_act_learn_btn.text = _t("学写", "Learn")
	if _act_ref_btn != null:
		_act_ref_btn.text = _t("速查", "Ref")
	if _act_principle_btn != null:
		_act_principle_btn.text = _t("原理", "Lab")

	if _sidebar_title != null:
		_sidebar_title.text = _t("资源管理器", "EXPLORER")
	if _sidebar_collapse_btn != null:
		_sidebar_collapse_btn.text = _t("收起", "Hide")
	if _new_file_btn != null:
		_new_file_btn.text = _t("+文件", "+File")
	if _new_folder_btn != null:
		_new_folder_btn.text = _t("+文件夹", "+Dir")
	if _new_learn_psc_btn != null:
		_new_learn_psc_btn.text = _t("+课旁.psc", "+Practice")
	if _rename_btn != null:
		_rename_btn.text = _t("重命名", "Rename")
	if _delete_btn != null:
		_delete_btn.text = _t("删除", "Delete")
	if _reset_explorer_btn != null:
		_reset_explorer_btn.text = _t("重置", "Reset")
	if _inline_confirm_btn != null:
		_inline_confirm_btn.text = _t("确定", "OK")
	if _inline_cancel_btn != null:
		_inline_cancel_btn.text = _t("取消", "Cancel")

	_refresh_split_toggle_text()
	if _run_btn != null:
		_run_btn.text = _t("▶ 运行", "▶ Run")
	if _stop_btn != null:
		_stop_btn.text = _t("■ 停止", "■ Stop")
	if _clear_btn != null:
		_clear_btn.text = _t("清空", "Clear")
	if _reset_btn != null:
		_reset_btn.text = _t("重置", "Reset")
	if _syllabus_btn != null:
		_syllabus_btn.text = "0478" if _syllabus == "igcse_0478" else "9618"
	if _lang_btn != null:
		_lang_btn.text = "EN" if _lang_en else "中文"

	if _tab_output_btn != null:
		_tab_output_btn.text = _t("输出", "Output")
	if _tab_problems_btn != null:
		var pbase := _t("问题", "Problems")
		_tab_problems_btn.text = "%s (%d)" % [pbase, _last_problems.size()] if not _last_problems.is_empty() else pbase
	if _tab_trace_btn != null:
		_tab_trace_btn.text = _t("追踪表", "Trace")
	if _tab_files_btn != null:
		_tab_files_btn.text = _t("虚拟文件", "Files")
	if _tab_arrays_btn != null:
		_tab_arrays_btn.text = _t("数组视图", "Arrays")
	if _error_jump_btn != null:
		_error_jump_btn.text = _t("定位错误行", "Jump Error")
	if _input_submit_btn != null:
		_input_submit_btn.text = _t("提交", "Submit")
	if _create_txt_btn != null:
		_create_txt_btn.text = _t("+ 新建 .txt", "+ New .txt")
	if _save_txt_btn != null:
		_save_txt_btn.text = _t("保存文件", "Save")
	if _reset_txt_btn != null:
		_reset_txt_btn.text = _t("重置工作区", "Reset WS")

	if _status_syllabus_lbl != null:
		_status_syllabus_lbl.text = "IGCSE 0478" if _syllabus == "igcse_0478" else "A-Level 9618"
	if _status_spaces_lbl != null:
		_status_spaces_lbl.text = "Spaces: %d" % (4 if _syllabus == "igcse_0478" else 3)
	if _status_lang_lbl != null:
		_status_lang_lbl.text = "EN" if _lang_en else "中文"
	_render_status_text()


func _set_status(kind: String, arg: Variant = 0) -> void:
	_last_status_kind = kind
	_last_status_arg = arg
	_render_status_text()
	_update_status_badge_color()


func _render_status_text() -> void:
	if _status_badge == null:
		return
	match _last_status_kind:
		"ready":
			_status_badge.text = _t("就绪", "Ready")
		"running":
			_status_badge.text = _t("运行中...", "Running...")
		"waiting_input":
			_status_badge.text = _t("等待输入：%s" % String(_last_status_arg), "Waiting INPUT: %s" % String(_last_status_arg))
		"stopped":
			_status_badge.text = _t("已停止", "Stopped")
		"cleared":
			_status_badge.text = _t("已清空", "Cleared")
		"reset":
			_status_badge.text = _t("已重置", "Reset")
		"saved_file":
			_status_badge.text = _t("已保存：%s" % String(_last_status_arg), "Saved: %s" % String(_last_status_arg))
		"ok":
			_status_badge.text = (_t("运行成功（%d 行输出）", "OK (%d lines)")) % int(_last_status_arg)
		"err_line":
			var pair := _last_status_arg as Array
			var lnum := int(pair[0]) if pair.size() > 0 else 1
			var cnum := int(pair[1]) if pair.size() > 1 else 1
			_status_badge.text = (_t("第 %d 行第 %d 列错误", "Error Ln %d, Col %d")) % [lnum, cnum]
		"error_msg":
			_status_badge.text = String(_last_status_arg)


func _update_status_badge_color() -> void:
	if _status_badge == null:
		return
	var tk := _tk()
	var col: Color = tk["ink_muted"] as Color
	if _last_status_kind == "ok":
		col = tk["success"] as Color
	elif _last_status_kind in ["err_line", "error_msg"]:
		col = tk["danger"] as Color
	elif _last_status_kind in ["running", "waiting_input"]:
		col = tk["accent"] as Color
	_status_badge.add_theme_color_override("font_color", col)


# ------------------------------------------------------------------ Testing / Helper Accessors
func get_vfs() -> PseudoVfs:
	return _vfs


func use_vfs_memory_only(enabled: bool) -> void:
	if _vfs != null:
		_vfs.use_memory_only(enabled)


func get_contract() -> RefCounted:
	return _contract


func get_lesson_completion(lesson_path: String) -> Dictionary:
	return (_lesson_completions.get(lesson_path, {}) as Dictionary).duplicate(true)


func _on_lesson_completed(lesson_id: String, evidence: Dictionary) -> void:
	var store := _autoload("AppStore")
	if store != null and store.has_method("record_completion"):
		store.call("record_completion", "pseudocode", lesson_id, evidence)
	progress_changed.emit(1.0)


# ------------------------------------------------------------------ Shell Binding (Deduplicated Rail)
func rail_items() -> Array:
	return [
		{"id": "learn_split", "key": "1", "num": "1", "label": _t("学写分屏", "Learn"), "active": _left_aux_mode == "learn", "toggle": true, "on": _left_aux_mode == "learn", "important": true},
		{"id": "reference", "key": "2", "num": "2", "label": _t("语法速查", "Ref"), "active": _left_aux_mode == "reference", "toggle": true, "on": _left_aux_mode == "reference", "important": true},
		{"id": "principle", "key": "3", "num": "3", "label": _t("原理动画", "FDE/TLS"), "active": _left_aux_mode == "principle", "toggle": true, "on": _left_aux_mode == "principle", "important": true},
		{"id": "narrator", "key": "4", "num": "4", "label": _t("全部讲解", "Guide"), "active": false, "important": true},
	]


func handle_rail(id: String) -> void:
	match id:
		"learn_split":
			toggle_learn_split()
		"reference":
			toggle_reference_pane()
		"principle":
			toggle_principle_slot()
		"narrator":
			_on_narrator_target_clicked("cd.overview")


func _on_shell_hint_requested() -> void:
	if _shell != null and is_instance_valid(_shell) and _shell.has_method("show_hint_toast"):
		_shell.call("show_hint_toast", _t(
			"提示：在左侧点击 .lesson 进入左学右写，用键盘直接输入 <- 与代码后点击「▶ 运行」。",
			"Hint: Select a .lesson for Split Learn/Code, type <- directly, and press Run."
		))


func bind_shell(shell: Node) -> void:
	if shell == null or not is_instance_valid(shell):
		unbind_shell()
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
	var active_rail := _left_aux_mode if _left_aux_mode != "" else ""
	if active_rail == "learn":
		active_rail = "learn_split"
	if _shell.has_method("set_rail_items"):
		if _shell.get_method_argument_count(&"set_rail_items") >= 2:
			_shell.call("set_rail_items", typed_rail, active_rail)
		else:
			_shell.call("set_rail_items", typed_rail)
	if _shell.has_method("set_tray_items"):
		_shell.call("set_tray_items", empty_tray)
	if _shell.has_method("set_tray_visible"):
		_shell.call("set_tray_visible", false)
	if _shell.has_method("set_progress"):
		var val: float = 1.0 if _has_ran_ok else 0.0
		if _shell.get_method_argument_count(&"set_progress") >= 4:
			_shell.call("set_progress", val, _t("完成课程练习并运行通过所有断言", "Complete a lesson task & pass assertions"), _t("编程 · 剑桥伪代码 IDE", "Code · Cambridge Pseudocode IDE"), false)
		else:
			_shell.call("set_progress", val)
