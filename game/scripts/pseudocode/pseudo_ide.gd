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
const AUTOSAVE_DELAY := 0.8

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

var _run_status := "idle"
var _running: bool:
	get: return _run_status == "running"
var _run_source: Dictionary = {}
var _run_data_baseline: Dictionary = {}
var _last_run_line := 0
var _last_run_steps := 0
var _shown_output_count := 0
var _marked_line := -1
var _error_line: int = -1
var _error_col: int = 1
var _has_ran_ok: bool = false
var _last_problems: Array = []
var _last_trace: Array = []
var _last_variables: Dictionary = {}
var _last_arrays: Dictionary = {}
var _selected_data_file: String = ""
var _last_kb_height: int = -1
var _last_status_kind: String = "ready"
var _last_status_arg: Variant = 0
var _autosave: Timer
var _confirm_dialog: ConfirmationDialog
var _confirm_action: Callable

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
var _step_btn: Button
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
var _run_summary: Label

var _output_pane: VBoxContainer
var _output_view: RichTextLabel
var _input_prompt_bar: VBoxContainer
var _input_prompt_lbl: Label
var _input_line_edit: LineEdit
var _input_submit_btn: Button

var _problems_scroll: ScrollContainer
var _problems_list: VBoxContainer
var _trace_scroll: ScrollContainer
var _trace_box: VBoxContainer
var _files_pane: VBoxContainer
var _files_list_row: HBoxContainer
var _new_txt_edit: LineEdit
var _create_txt_btn: Button
var _open_txt_btn: Button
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
	var store := _autoload("AppStore")
	if store != null:
		_has_ran_ok = bool(store.call("is_completed", "pseudocode", LESSON_ID))
	_autosave = Timer.new()
	_autosave.one_shot = true
	_autosave.wait_time = AUTOSAVE_DELAY
	_autosave.timeout.connect(_save_active_buffer_to_vfs)
	add_child(_autosave)

	_confirm_dialog = ConfirmationDialog.new()
	_confirm_dialog.name = "WorkspaceConfirm"
	_confirm_dialog.get_ok_button().custom_minimum_size = Vector2(92, 44)
	_confirm_dialog.get_cancel_button().custom_minimum_size = Vector2(92, 44)
	_confirm_dialog.confirmed.connect(_confirm_workspace_action)
	add_child(_confirm_dialog)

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
	if bool(_vfs.read_file("workspace", DEFAULT_WORKSPACE_FILE).get("ok", false)):
		open_file("workspace", DEFAULT_WORKSPACE_FILE)
	else:
		_code_editor.editable = false
		_update_breadcrumb()
	_refresh_execution_controls()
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
	_apply_execution_state(_interpreter.tick_budget(STEP_BUDGET_PER_FRAME, false))


func _exit_tree() -> void:
	if _vfs == null:
		return
	_capture_active_buffer()
	for tab in _tabs.values():
		_save_buffer(tab as Dictionary)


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
		toggle_language()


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
	_delete_btn.pressed.connect(_request_delete_selected_node)
	_reset_explorer_btn = UI.make_button("重置", Vector2(64, 44), "ghost", tk)
	_reset_explorer_btn.name = "ResetExplorerBtn"
	_reset_explorer_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_reset_explorer_btn.pressed.connect(_request_workspace_reset)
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

	var toolbar := HFlowContainer.new()
	toolbar.name = "IdeToolbar"
	toolbar.custom_minimum_size = Vector2(0, 48)
	toolbar.add_theme_constant_override("h_separation", 6)
	toolbar.add_theme_constant_override("v_separation", 4)
	header.add_child(toolbar)

	_breadcrumb_lbl = UI.make_label("", "caption", tk)
	_breadcrumb_lbl.name = "BreadcrumbLabel"
	_breadcrumb_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_breadcrumb_lbl.clip_text = true
	_breadcrumb_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	header.add_child(_breadcrumb_lbl)

	_run_btn = UI.make_button("▶ 运行", Vector2(88, 44), "primary", tk)
	_run_btn.name = "RunBtn"
	_run_btn.pressed.connect(run_code)
	_step_btn = UI.make_button("单步", Vector2(84, 44), "secondary", tk)
	_step_btn.name = "StepBtn"
	_step_btn.pressed.connect(_on_step_pressed)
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
	var execution := HBoxContainer.new()
	execution.add_theme_constant_override("separation", 4)
	toolbar.add_child(execution)
	for tb in [_run_btn, _step_btn, _stop_btn]:
		execution.add_child(tb)
	for tb in [_clear_btn, _reset_btn, _syllabus_btn, _lang_btn]:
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
	_left_aux_pane.custom_minimum_size = Vector2(248, 0)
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
	_code_editor.gutters_draw_executing_lines = true
	_code_editor.custom_minimum_size = Vector2(184, 210)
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

	_run_summary = UI.make_label("", "caption", tk)
	_run_summary.name = "RunSummary"
	_run_summary.visible = false
	_run_summary.clip_text = true
	_run_summary.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	cv.add_child(_run_summary)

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

	_input_prompt_bar = VBoxContainer.new()
	_input_prompt_bar.name = "InputPromptBar"
	_input_prompt_bar.visible = false
	_input_prompt_bar.add_theme_constant_override("separation", 4)
	_input_prompt_lbl = UI.make_label("INPUT >", "body", tk)
	_input_prompt_lbl.name = "InputPromptLabel"
	_input_prompt_lbl.clip_text = true
	var input_row := HBoxContainer.new()
	input_row.add_theme_constant_override("separation", 6)
	_input_line_edit = LineEdit.new()
	_input_line_edit.name = "InputLineEdit"
	_input_line_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_input_line_edit.custom_minimum_size = Vector2(72, 44)
	_input_line_edit.max_length = VfsScript.MAX_FILE_BYTES
	_input_line_edit.text_submitted.connect(_on_input_submitted)
	_input_submit_btn = UI.make_button("提交", Vector2(88, 44), "primary", tk)
	_input_submit_btn.name = "InputSubmitBtn"
	_input_submit_btn.pressed.connect(func() -> void: _on_input_submitted(_input_line_edit.text))
	_input_prompt_bar.add_child(_input_prompt_lbl)
	input_row.add_child(_input_line_edit)
	input_row.add_child(_input_submit_btn)
	_input_prompt_bar.add_child(input_row)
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
	_trace_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_trace_scroll.add_child(_trace_box)

	# 4. FilesPane (Virtual .txt Files)
	_files_pane = VBoxContainer.new()
	_files_pane.name = "FilesPane"
	_files_pane.visible = false
	_files_pane.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_files_pane.add_theme_constant_override("separation", 6)
	stack.add_child(_files_pane)

	var f_top := HFlowContainer.new()
	f_top.name = "FilesToolbar"
	f_top.add_theme_constant_override("h_separation", 6)
	f_top.add_theme_constant_override("v_separation", 4)
	_new_txt_edit = LineEdit.new()
	_new_txt_edit.name = "NewTxtNameEdit"
	_new_txt_edit.placeholder_text = "data.txt"
	_new_txt_edit.custom_minimum_size = Vector2(130, 44)
	_create_txt_btn = UI.make_button("+ 新建 .txt", Vector2(104, 44), "secondary", tk)
	_create_txt_btn.name = "CreateTxtBtn"
	_create_txt_btn.pressed.connect(_on_create_txt_pressed)
	_open_txt_btn = UI.make_button("打开编辑", Vector2(104, 44), "primary", tk)
	_open_txt_btn.name = "OpenTxtBtn"
	_open_txt_btn.pressed.connect(_on_open_txt_pressed)
	for fn in [_new_txt_edit, _create_txt_btn, _open_txt_btn]:
		f_top.add_child(fn)
	_files_pane.add_child(f_top)

	var files_scroll := ScrollContainer.new()
	files_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	files_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	files_scroll.custom_minimum_size.y = 48
	files_scroll.follow_focus = true
	_files_pane.add_child(files_scroll)
	_files_list_row = HBoxContainer.new()
	_files_list_row.name = "FilesListRow"
	_files_list_row.add_theme_constant_override("separation", 6)
	files_scroll.add_child(_files_list_row)

	_txt_preview_edit = TextEdit.new()
	_txt_preview_edit.name = "TxtPreviewEdit"
	_txt_preview_edit.editable = false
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
	_status_badge.clip_text = true
	_status_badge.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS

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

	for lbl in [_sidebar_title, _breadcrumb_lbl, _run_summary, _status_syllabus_lbl, _status_caret_lbl, _status_spaces_lbl, _status_lang_lbl]:
		if lbl != null:
			lbl.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	_update_status_badge_color()

	_refresh_execution_controls()
	_refresh_execution_marker()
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
	UI.style_button(_open_txt_btn, "primary", tk)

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
	if _active_tab_key == tab_key:
		return
	if _tabs.has(_active_tab_key):
		var previous := _tabs[_active_tab_key] as Dictionary
		previous["caret"] = Vector2i(_code_editor.get_caret_column(), _code_editor.get_caret_line())
		_save_active_buffer_to_vfs()

	_active_tab_key = tab_key
	var tab := _tabs[tab_key] as Dictionary
	_selected_node_meta = {"root": tab["root"], "path": tab["path"]}
	_load_editor_buffer(tab)

	var lpath := String(tab.get("lesson_path", ""))
	if lpath != "":
		_active_lesson_path = lpath

	_update_breadcrumb()
	_update_caret_status()
	_rebuild_tab_bar()
	_reveal_active_tab()
	_rebuild_explorer_tree()
	_refresh_left_aux_views()
	_refresh_execution_controls()


func _load_editor_buffer(tab: Dictionary) -> void:
	_clear_execution_marker()
	_loading_editor = true
	_code_editor.text = String(tab.get("text", ""))
	_code_editor.editable = not tab.is_empty() and not bool(tab.get("readonly", false))
	var caret: Vector2i = tab.get("caret", Vector2i.ZERO)
	_code_editor.set_caret_line(clampi(caret.y, 0, _code_editor.get_line_count() - 1))
	_code_editor.set_caret_column(caret.x)
	_loading_editor = false
	_refresh_editor_highlighting(_tk())
	_refresh_execution_marker()


func _close_tab(tab_key: String, save: bool = true) -> void:
	if not _tabs.has(tab_key):
		return
	if save:
		var tab := _tabs[tab_key] as Dictionary
		if tab_key == _active_tab_key:
			_capture_active_buffer()
		var result := _save_buffer(tab)
		if not bool(result.get("ok", false)):
			_set_status("error_msg", _vfs_error(result))
			return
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
			_load_editor_buffer({})
			_update_breadcrumb()
	_rebuild_tab_bar()
	_refresh_execution_controls()


func _capture_active_buffer() -> Dictionary:
	var tab: Dictionary = _tabs.get(_active_tab_key, {})
	if is_instance_valid(_code_editor) and not _loading_editor and not tab.is_empty() and not bool(tab["readonly"]):
		tab["text"] = _code_editor.text
		tab["dirty"] = tab["text"] != tab["saved_text"]
	return tab


func _save_buffer(tab: Dictionary) -> Dictionary:
	if not bool(tab.get("dirty", false)):
		return {"ok": true}
	var content := String(tab.get("text", ""))
	var result := _vfs.write_file(String(tab["root"]), String(tab["path"]), content)
	if bool(result.get("ok", false)):
		tab["saved_text"] = content
		tab["dirty"] = false
	return result


func _save_active_buffer_to_vfs(show_status: bool = false) -> bool:
	var tab := _capture_active_buffer()
	if not bool(tab.get("dirty", false)):
		return true
	_autosave.stop()
	var result := _save_buffer(tab)
	if not bool(result.get("ok", false)):
		_set_status("error_msg", _vfs_error(result))
		return false
	if tab.get("kind") == "data":
		_refresh_txt_preview()
	if show_status and not _execution_active():
		_set_status("saved_file", tab["path"])
	_rebuild_tab_bar()
	return true


func _on_code_text_changed() -> void:
	if _loading_editor or _active_tab_key == "" or not _tabs.has(_active_tab_key):
		return
	var tab := _tabs[_active_tab_key] as Dictionary
	var was_dirty := bool(tab.get("dirty", false))
	_capture_active_buffer()
	if tab["dirty"]:
		_autosave.start()
	_refresh_execution_marker()
	if tab.get("kind") == "data":
		_refresh_txt_preview()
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
		tbtn.clip_text = true
		tbtn.tooltip_text = String(tab["path"])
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
	_breadcrumb_lbl.tooltip_text = _breadcrumb_lbl.text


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
	if new_path == old_path:
		return res
	_capture_active_buffer()
	for old_key in _tab_order.duplicate():
		var tab := _tabs[old_key] as Dictionary
		var tab_path := String(tab["path"])
		if tab["root"] != root_id or not _is_same_or_child_path(tab_path, old_path):
			continue
		_tabs.erase(old_key)
		var moved_path := new_path + tab_path.substr(old_path.length())
		var new_key := "%s:%s" % [root_id, moved_path]
		tab["key"] = new_key
		tab["path"] = moved_path
		tab["name"] = moved_path.get_file()
		var meta: Dictionary = _vfs.read_file(root_id, moved_path).get("meta", {})
		tab["kind"] = meta.get("kind", tab["kind"])
		tab["lesson_path"] = meta.get("lesson_path", "")
		tab["default_source_hash"] = meta.get("default_source_hash", "")
		_tabs[new_key] = tab
		var tidx := _tab_order.find(old_key)
		if tidx >= 0:
			_tab_order[tidx] = new_key
		if _active_tab_key == old_key:
			_active_tab_key = new_key
			_refresh_editor_highlighting(_tk())
	if root_id == "workspace" and _is_same_or_child_path(_selected_data_file, old_path):
		_selected_data_file = new_path + _selected_data_file.substr(old_path.length())
	var old_tree_key := root_id + ":" + old_path
	var new_tree_key := root_id + ":" + new_path
	for key in _expanded_tree_keys.keys():
		if _is_same_or_child_path(String(key), old_tree_key):
			_expanded_tree_keys[new_tree_key + String(key).substr(old_tree_key.length())] = _expanded_tree_keys[key]
			_expanded_tree_keys.erase(key)
	_selected_node_meta["path"] = new_path
	_rebuild_tab_bar()
	_update_breadcrumb()
	_rebuild_explorer_tree()
	_refresh_files_pane()
	_refresh_execution_controls()
	_refresh_execution_marker()
	return res


func delete_selected_node() -> Dictionary:
	if _selected_node_meta.is_empty():
		_set_status("error_msg", _t("请先选中要删除的文件或文件夹", "Select a file or folder to delete"))
		return {"ok": false, "error": "No selection"}
	var root_id := String(_selected_node_meta.get("root", ""))
	var path := String(_selected_node_meta.get("path", ""))
	return _delete_node(root_id, path)


func _delete_node(root_id: String, path: String) -> Dictionary:
	var res: Dictionary = _vfs.delete_node(root_id, path)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", String(res.get("error", "")))
		return res
	for tab_key in _tab_order.duplicate():
		var tab := _tabs[tab_key] as Dictionary
		if tab["root"] == root_id and _is_same_or_child_path(String(tab["path"]), path):
			_close_tab(tab_key, false)
	if _selected_node_meta.get("root") == root_id and _is_same_or_child_path(String(_selected_node_meta.get("path", "")), path):
		_selected_node_meta.clear()
	_rebuild_explorer_tree()
	_refresh_files_pane()
	return res


func reset_selected_node() -> void:
	var result := _vfs.reset_workspace()
	if not bool(result.get("ok", false)):
		_set_status("error_msg", _vfs_error(result))
		return
	_autosave.stop()
	# Update surviving buffers first, so closing a removed tab cannot reload old content.
	var removed: Array[String] = []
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
				_load_editor_buffer(tab)
		else:
			removed.append(tkey)
	for tkey in removed:
		_close_tab(tkey, false)
	_rebuild_tab_bar()
	_rebuild_explorer_tree()
	_refresh_files_pane()
	_set_status("reset", 0)


func _request_delete_selected_node() -> void:
	var root_id := String(_selected_node_meta.get("root", ""))
	var path := String(_selected_node_meta.get("path", ""))
	if path.is_empty() or bool(_selected_node_meta.get("readonly", false)):
		return
	var is_folder := String(_selected_node_meta.get("kind", "")) == "folder"
	var message := _t("所有子文件也会被删除。", "All files in this folder will also be deleted.") if is_folder else _t("此文件及其未保存的修改会被删除。", "This file and any unsaved edits will be deleted.")
	_confirm_workspace_change(_t("删除 %s？", "Delete %s?") % path.get_file(), message,
		_t("删除", "Delete"), _delete_node.bind(root_id, path))


func _request_workspace_reset() -> void:
	_confirm_workspace_change(_t("恢复默认工作区？", "Restore default workspace?"),
		_t("将删除自建文件并恢复自带示例。课程练习不受影响。", "Custom files will be removed and built-in examples restored. Lesson practice files are not affected."),
		_t("恢复工作区", "Restore workspace"), reset_selected_node)


func _confirm_workspace_change(title: String, message: String, action_label: String, action: Callable) -> void:
	_confirm_action = action
	_confirm_dialog.title = title
	_confirm_dialog.dialog_text = message
	_confirm_dialog.ok_button_text = action_label
	_confirm_dialog.cancel_button_text = _t("取消", "Cancel")
	_confirm_dialog.popup_centered()
	_confirm_dialog.get_cancel_button().grab_focus()


func _confirm_workspace_action() -> void:
	var action := _confirm_action
	_confirm_action = Callable()
	if action.is_valid():
		action.call()


static func _is_same_or_child_path(path: String, parent_path: String) -> bool:
	return path == parent_path or path.begins_with(parent_path + "/")


func _vfs_error(result: Dictionary) -> String:
	var fallback := String(result.get("error", ""))
	return String(result.get("error_en", fallback)) if _lang_en else fallback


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
		_style_activity_button(_act_explorer_btn, _sidebar_open, tk)
	if _act_learn_btn != null:
		_style_activity_button(_act_learn_btn, _left_aux_mode == "learn", tk)
	if _act_ref_btn != null:
		_style_activity_button(_act_ref_btn, _left_aux_mode == "reference", tk)
	if _act_principle_btn != null:
		_style_activity_button(_act_principle_btn, _left_aux_mode == "principle", tk)


func _style_activity_button(button: Button, active: bool, tk: Dictionary) -> void:
	UI.style_button(button, "primary" if active else "ghost", tk)
	for state in ["normal", "hover", "pressed", "disabled"]:
		var box := button.get_theme_stylebox(state).duplicate() as StyleBoxFlat
		box.content_margin_left = 6
		box.content_margin_right = 6
		button.add_theme_stylebox_override(state, box)


func _refresh_left_aux_views() -> void:
	var tk := _tk()
	var mono := _font_mono()
	if _lesson_pane != null and _vfs != null:
		var lesson: Dictionary = _vfs.get_lesson(_active_lesson_path) if _active_lesson_path != "" else {}
		if not bool(lesson.get("ok", false)):
			lesson = {}
		var comp := get_lesson_completion(_active_lesson_path)
		_lesson_pane.update_view(lesson, comp, _syllabus, _lang_en, tk, mono)
	if _reference_pane != null and _vfs != null:
		var cards: Array[Dictionary] = _vfs.get_reference_cards(_syllabus)
		_reference_pane.update_view(cards, _syllabus, _lang_en, tk, mono)
	if _principle_slot != null:
		_principle_slot.update_view(_lang_en, tk)


func _on_open_companion_requested(lesson_path: String) -> void:
	open_lesson(lesson_path)


func _on_reset_companion_requested(lesson_path: String) -> void:
	_confirm_workspace_change(_t("恢复课程模板？", "Restore lesson template?"),
		_t("当前练习代码会被模板替换。已获得的课程完成记录会保留。", "The practice code will be replaced by the starter. Earned lesson completion will be kept."),
		_t("恢复模板", "Restore template"), _reset_companion.bind(lesson_path))


func _reset_companion(lesson_path: String) -> void:
	var res: Dictionary = _vfs.reset_companion_file(lesson_path)
	if not bool(res.get("ok", false)):
		_set_status("error_msg", _vfs_error(res))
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
	if tkey == _active_tab_key:
		_load_editor_buffer(_tabs[tkey])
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
	if tab_id == "trace":
		_refresh_trace_pane()
	elif tab_id == "arrays":
		_refresh_arrays_pane()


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
	PanelsScript.populate_trace(_trace_box, _last_trace, _lang_en, _tk(), _font_mono(), _last_variables)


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

	_refresh_txt_preview()


func _refresh_txt_preview() -> void:
	if _txt_preview_edit == null:
		return
	_open_txt_btn.disabled = _selected_data_file.is_empty()
	var tab: Dictionary = _tabs.get("workspace:" + _selected_data_file, {})
	if not tab.is_empty():
		_txt_preview_edit.text = String(tab["text"])
	elif not _selected_data_file.is_empty():
		_txt_preview_edit.text = String(_vfs.read_file("workspace", _selected_data_file).get("content", ""))
	else:
		_txt_preview_edit.text = ""


func _on_create_txt_pressed() -> void:
	if _vfs == null or _new_txt_edit == null:
		return
	var fname := _new_txt_edit.text.strip_edges()
	if fname == "":
		fname = "data.txt"
	elif not fname.ends_with(".txt"):
		fname += ".txt"
	var res := create_workspace_file("", fname, "")
	if not bool(res.get("ok", false)):
		return
	_selected_data_file = String(res.get("path", fname))
	_new_txt_edit.text = ""
	_refresh_files_pane()


func _on_open_txt_pressed() -> void:
	if not _selected_data_file.is_empty() and open_file("workspace", _selected_data_file):
		_code_editor.grab_focus()


# ------------------------------------------------------------------ CodeEdit caret / shortcuts / Narrator
func _input(event: InputEvent) -> void:
	if not (event is InputEventKey) or _code_editor == null or not is_visible_in_tree() or _confirm_dialog.visible:
		return
	var key := event as InputEventKey
	if not key.pressed or key.echo:
		return
	var modifier := key.ctrl_pressed or key.meta_pressed
	if key.keycode == KEY_ESCAPE and _execution_active():
		stop_code()
	elif key.keycode == KEY_F10:
		_on_step_pressed()
	elif key.keycode == KEY_F5 or (modifier and key.keycode in [KEY_ENTER, KEY_KP_ENTER]):
		run_code()
	elif modifier and key.keycode == KEY_S:
		_save_active_buffer_to_vfs(true)
	else:
		return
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
	if _run_status == "paused":
		_apply_execution_state(_interpreter.resume())
	elif not _execution_active():
		_start_execution(false)


func _on_step_pressed() -> void:
	match _run_status:
		"running":
			_apply_execution_state(_interpreter.pause())
		"paused":
			_apply_execution_state(_interpreter.step_once())
		"waiting_input":
			return
		_:
			_start_execution(true)


func _start_execution(single_step: bool) -> void:
	var tab := _capture_active_buffer()
	if tab.get("kind") != "code":
		_set_status("error_msg", _t("请打开 .psc 程序文件再运行", "Open a .psc program to run it"))
		return
	if not _save_active_buffer_to_vfs():
		return

	_reset_run_views()
	_run_source = tab.duplicate()
	_run_source["syllabus"] = _syllabus
	_run_data_baseline = _vfs.export_data_files()
	select_bottom_tab("output")
	var state := _interpreter.start_stepped(String(_run_source["text"]), {
		"syllabus": _run_source["syllabus"],
		"locale": "en" if _lang_en else "zh",
		"vfs_files": _run_data_baseline,
	})
	if single_step and state.get("status") == "running":
		_interpreter.pause()
		state = _interpreter.step_once()
	_apply_execution_state(state)
	if single_step and _run_status == "success":
		select_bottom_tab("trace")


func stop_code() -> void:
	if _execution_active():
		_apply_execution_state(_interpreter.cancel())


func _on_input_submitted(raw_text: String) -> void:
	if _run_status != "waiting_input":
		return
	_input_line_edit.text = ""
	_apply_execution_state(_interpreter.provide_input(raw_text))


func _execution_active() -> bool:
	return _run_status in ["running", "paused", "waiting_input"]


func _refresh_execution_controls() -> void:
	if _run_btn == null:
		return
	var tk := _tk()
	var has_program: bool = (_tabs.get(_active_tab_key, {}) as Dictionary).get("kind") == "code"
	_run_btn.disabled = _running or _run_status == "waiting_input" or (_run_status != "paused" and not has_program)
	_run_btn.text = _t("继续", "Continue") if _run_status == "paused" else _t("▶ 运行", "▶ Run")
	_run_btn.tooltip_text = _t("运行或继续 · F5 / Ctrl(⌘)+Enter", "Run or continue · F5 / Ctrl(⌘)+Enter")
	_step_btn.disabled = _run_status == "waiting_input" or (not _execution_active() and not has_program)
	_step_btn.text = _t("暂停", "Pause") if _running else _t("单步", "Step")
	_step_btn.tooltip_text = _t("暂停或执行下一步 · F10", "Pause or execute one step · F10")
	_stop_btn.disabled = not _execution_active()
	_stop_btn.tooltip_text = _t("停止本次运行 · Esc", "Stop this run · Esc")
	_clear_btn.disabled = _execution_active()
	_reset_btn.disabled = _active_tab_key.is_empty()
	UI.style_button(_run_btn, "primary", tk)
	UI.style_button(_step_btn, "secondary", tk)
	UI.style_button(_stop_btn, "danger" if _execution_active() else "secondary", tk)


func _apply_execution_state(state: Dictionary) -> void:
	var previous := _run_status
	_run_status = String(state["status"])
	_last_run_line = int(state.get("last_line", 0))
	_last_run_steps = int(state.get("steps_used", 0))
	var output: Array = state.get("output", [])
	if output.size() != _shown_output_count:
		_shown_output_count = output.size()
		_output_view.text = "\n".join(output)
	_refresh_run_summary()
	if previous != _run_status:
		_refresh_execution_controls()
	if _running:
		if previous != "running":
			_input_prompt_bar.hide()
			_refresh_execution_marker()
			_set_status("running")
		return

	_last_trace = state.get("trace", [])
	_last_variables = state.get("variables", {})
	_last_arrays = state.get("arrays", {})
	_input_prompt_bar.visible = _run_status == "waiting_input"
	match _run_status:
		"paused":
			select_bottom_tab("trace")
			_set_status("paused", _last_run_line)
		"waiting_input":
			select_bottom_tab("output")
			var prompt := String(state.get("input_prompt", ""))
			_input_prompt_lbl.text = "INPUT %s >" % prompt
			_input_prompt_lbl.tooltip_text = _input_prompt_lbl.text
			_input_line_edit.grab_focus()
			_set_status("waiting_input", prompt)
		"cancelled":
			_run_data_baseline.clear()
			_set_status("stopped")
		"success":
			var commit_result := _commit_run_files(state.get("file_writes", {}))
			var written := bool(commit_result.get("ok", false))
			if output.is_empty():
				_output_view.text = _t("(无输出)", "(no output)")
			if written:
				_set_status("ok", output.size())
			else:
				var message := _t("虚拟文件未保存：", "Virtual files were not saved: ") + _vfs_error(commit_result)
				_output_view.text += "\n" + message
				_set_status("error_msg", message)
			_evaluate_lesson_completion(state, output.size(), written)
			program_ran.emit(true, "\n".join(output))
		"error":
			_run_data_baseline.clear()
			var err: Dictionary = state.get("error", {})
			_last_problems = state.get("problems", [])
			_error_line = maxi(1, int(err.get("line", 1)))
			_error_col = maxi(1, int(err.get("column", err.get("col", 1))))
			_error_jump_btn.disabled = false
			var message := InterpScript._Errors.format_short(err, "en" if _lang_en else "zh")
			var hint := String(err.get("hint", ""))
			_output_view.text += ("\n" if not output.is_empty() else "") + message
			if not hint.is_empty():
				_output_view.text += "\n" + _t("提示：", "Hint: ") + hint
			select_bottom_tab("problems" if output.is_empty() else "output")
			_set_status("err_line", [_error_line, _error_col])
			_evaluate_lesson_completion(state, 0, false)
			program_ran.emit(false, message)
	_refresh_execution_marker()
	_refresh_problems_pane()
	if _active_bottom_tab == "trace" and _run_status != "paused":
		_refresh_trace_pane()
	if _active_bottom_tab == "arrays":
		_refresh_arrays_pane()


func _refresh_run_summary() -> void:
	if _run_summary == null:
		return
	_run_summary.visible = not _run_source.is_empty()
	if _run_source.is_empty():
		return
	var level := "9618" if _run_source.get("syllabus") == "alevel_9618" else "0478"
	_run_summary.text = _t("%s · %s · %d 步", "%s · %s · %d steps") % [String(_run_source["name"]), level, _last_run_steps]
	if _last_run_line > 0:
		_run_summary.text += _t(" · 最近执行第 %d 行", " · Last step on line %d") % _last_run_line
	_run_summary.tooltip_text = String(_run_source["path"]) + "\n" + _run_summary.text


func _commit_run_files(writes: Dictionary) -> Dictionary:
	_capture_active_buffer()
	var pending_paths: Array[String] = []
	for tab: Dictionary in _tabs.values():
		if tab["root"] == "workspace" and tab["kind"] == "data" and tab["dirty"]:
			pending_paths.append(String(tab["path"]))
	var result := _vfs.commit_run_data_files(_run_data_baseline, writes, pending_paths)
	_run_data_baseline.clear()
	var changed: Array = result.get("changed", [])
	for path in changed:
		var key := "workspace:" + String(path)
		if _tabs.has(key):
			var tab := _tabs[key] as Dictionary
			var content := String(_vfs.read_file("workspace", path).get("content", ""))
			tab["text"] = content
			tab["saved_text"] = content
			tab["dirty"] = false
			if key == _active_tab_key:
				_load_editor_buffer(tab)
	if not changed.is_empty():
		_rebuild_explorer_tree()
		_refresh_files_pane()
	return result


func _evaluate_lesson_completion(run_result: Dictionary, out_count: int, files_committed: bool) -> void:
	var lesson_path := String(_run_source.get("lesson_path", ""))
	if lesson_path.is_empty():
		return
	var src := String(_run_source["text"])
	var check_result := run_result
	if not files_committed:
		# The lesson must not receive credit for uncommitted virtual writes.
		check_result = run_result.duplicate()
		check_result["file_writes"] = {}
	var chk: Dictionary = _vfs.check_lesson_completion(lesson_path, src, check_result)
	_lesson_completions[lesson_path] = chk
	_refresh_left_aux_views()
	if not bool(chk.get("completed", false)):
		return

	if not _lesson_contracts.has(lesson_path):
		var lesson_contract := ContractScript.new(
			"pseudocode", lesson_path, {"completed": false},
			func(state: Dictionary) -> bool: return bool(state.get("completed", false))
		)
		lesson_contract.lesson_completed.connect(_on_lesson_completed)
		_lesson_contracts[lesson_path] = lesson_contract
	var lcon := _lesson_contracts[lesson_path] as RefCounted
	var digest := src.sha256_text()
	lcon.call("record_simulated_action", &"run_lesson",
		{"completed": false, "hash": String(_run_source.get("default_source_hash", ""))},
		{"completed": true, "hash": digest, "lesson": lesson_path}
	)
	_has_ran_ok = true
	_contract.record_simulated_action(&"run_code", {"ran": false}, {
		"ran": true, "lines": out_count, "lesson": lesson_path, "hash": digest
	})
	_push_shell()


func clear_output() -> void:
	if _execution_active():
		return
	_reset_run_views()
	_set_status("cleared")


func _reset_run_views() -> void:
	_run_status = "idle"
	_run_source = {}
	_last_run_steps = 0
	_last_run_line = 0
	_shown_output_count = 0
	_error_line = -1
	_error_col = 1
	_clear_execution_marker()
	_last_problems = []
	_last_trace = []
	_last_variables = {}
	_last_arrays = {}
	_error_jump_btn.disabled = true
	_output_view.text = ""
	_input_prompt_bar.hide()
	_refresh_run_summary()
	_refresh_problems_pane()
	_refresh_trace_pane()
	_refresh_arrays_pane()


func reset_code() -> void:
	var tab := _capture_active_buffer()
	if tab.is_empty() or bool(tab["readonly"]):
		return
	var lesson := String(tab["lesson_path"])
	if not lesson.is_empty():
		_on_reset_companion_requested(lesson)
		return
	var path := String(tab["path"])
	if tab["root"] == "workspace" and VfsScript.DEFAULT_WORKSPACE_FILES.has(path):
		_confirm_workspace_change(_t("恢复示例？", "Restore example?"),
			_t("此文件的内容会替换为初始示例。", "This file will be replaced with the original example."),
			_t("恢复示例", "Restore example"), _restore_example.bind(path))
	elif tab["dirty"]:
		tab["text"] = tab["saved_text"]
		tab["dirty"] = false
		_load_editor_buffer(tab)
		_rebuild_tab_bar()
		_refresh_txt_preview()
		_set_status("reset")


func _restore_example(path: String) -> void:
	var content := String(VfsScript.DEFAULT_WORKSPACE_FILES[path])
	var result := _vfs.write_file("workspace", path, content)
	if not bool(result.get("ok", false)):
		_set_status("error_msg", _vfs_error(result))
		return
	var key := "workspace:" + path
	var tab: Dictionary = _tabs.get(key, {})
	if not tab.is_empty():
		tab["text"] = content
		tab["saved_text"] = content
		tab["dirty"] = false
		if key == _active_tab_key:
			_load_editor_buffer(tab)
	_rebuild_tab_bar()
	_refresh_txt_preview()
	_set_status("reset")


func jump_to_error(line_1based: int = -1, col_1based: int = -1) -> void:
	var target_line := line_1based if line_1based > 0 else _error_line
	var target_col := col_1based if col_1based > 0 else _error_col
	if target_line <= 0 or _run_source.is_empty():
		return
	_capture_active_buffer()
	var key := String(_run_source["key"])
	var source: Dictionary = _tabs.get(key, {})
	if source.is_empty():
		var from_disk := _vfs.read_file(String(_run_source["root"]), String(_run_source["path"]))
		if not bool(from_disk.get("ok", false)):
			_set_status("source_missing")
			return
		source = {"text": from_disk["content"]}
	if source["text"] != _run_source["text"]:
		_set_status("source_changed")
		return
	if not open_file(String(_run_source["root"]), String(_run_source["path"])):
		return
	_code_editor.set_caret_line(clampi(target_line - 1, 0, _code_editor.get_line_count() - 1))
	_code_editor.set_caret_column(maxi(0, target_col - 1))
	_code_editor.center_viewport_to_caret()
	_code_editor.grab_focus()
	_update_caret_status()


func _refresh_execution_marker() -> void:
	_clear_execution_marker()
	if _run_source.is_empty() or _active_tab_key != _run_source["key"] or _code_editor.text != _run_source["text"]:
		return
	if _run_status == "error":
		_marked_line = _error_line - 1
		if _marked_line >= 0 and _marked_line < _code_editor.get_line_count():
			_code_editor.set_line_background_color(_marked_line, _tk()["danger_soft"])
	elif _run_status in ["paused", "waiting_input"] and _last_run_line > 0:
		_marked_line = _last_run_line - 1
		if _marked_line < _code_editor.get_line_count():
			_code_editor.set_line_as_executing(_marked_line, true)


func _clear_execution_marker() -> void:
	if _marked_line < 0:
		return
	_code_editor.clear_executing_lines()
	# TextEdit can move a decorated line when preceding lines are inserted.
	for line in range(_code_editor.get_line_count()):
		_code_editor.set_line_background_color(line, Color.TRANSPARENT)
	_marked_line = -1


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
	_refresh_execution_controls()
	_refresh_run_summary()
	if _stop_btn != null:
		_stop_btn.text = _t("■ 停止", "■ Stop")
	if _clear_btn != null:
		_clear_btn.text = _t("清空", "Clear")
	if _reset_btn != null:
		_reset_btn.text = _t("还原", "Restore")
		_reset_btn.tooltip_text = _t("恢复当前文件的示例或模板", "Restore the current example or lesson starter")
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
	if _open_txt_btn != null:
		_open_txt_btn.text = _t("打开编辑", "Edit File")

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
			_status_badge.text = _t("运行中", "Running")
		"paused":
			_status_badge.text = _t("已暂停", "Paused")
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
		"source_changed":
			_status_badge.text = _t("源码已更改，请重新运行后定位", "Source changed. Run again to locate the error.")
		"source_missing":
			_status_badge.text = _t("原文件已移动或删除", "The run's source file was moved or deleted.")
		"error_msg":
			_status_badge.text = String(_last_status_arg)
	_status_badge.tooltip_text = _status_badge.text


func _update_status_badge_color() -> void:
	if _status_badge == null:
		return
	var tk := _tk()
	var col: Color = tk["ink_muted"] as Color
	if _last_status_kind == "ok":
		col = tk["success"] as Color
	elif _last_status_kind in ["err_line", "error_msg", "source_changed", "source_missing"]:
		col = tk["danger"] as Color
	elif _last_status_kind in ["running", "paused", "waiting_input"]:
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
	var latest := (_lesson_completions.get(lesson_path, {}) as Dictionary).duplicate(true)
	if lesson_path.is_empty():
		return latest
	var store := _autoload("AppStore")
	if store != null and bool(store.call("is_completed", "pseudocode", lesson_path)):
		latest["earned"] = true
		if not latest.has("completed"):
			latest["completed"] = true
			latest["modified"] = true
	return latest


func _on_lesson_completed(lesson_id: String, evidence: Dictionary) -> void:
	var store := _autoload("AppStore")
	if store != null and store.has_method("record_completion"):
		store.call("record_completion", "pseudocode", lesson_id, evidence)
	if lesson_id == LESSON_ID:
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
