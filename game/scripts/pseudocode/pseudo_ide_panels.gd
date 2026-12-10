class_name PseudoIdePanels
extends RefCounted
## Helper panel builders & interactive views for PseudoIde:
## - LessonPane (split left pane: Cambridge lesson + CD-07 anti-bypass checklist + narrator chips)
## - ReferencePane (split left pane: 0478 / 9618 syllabus reference cards + narrator chips)
## - PrincipleLab (split left pane: CD-08 interactive FDE & TLS pipeline stepper)
## - BottomPanel renderers: ProblemsPane, TracePane, FilesPane, ArraysPane

const UI := preload("res://scripts/core/ui_kit.gd")
const ThemeScript := preload("res://scripts/core/theme_manager.gd")

const FDE_STAGES := [
	{
		"id": "fetch",
		"node_zh": "1. 取指 Fetch (PC -> MAR -> MDR -> IR)",
		"node_en": "1. Fetch (PC -> MAR -> MDR -> IR)",
		"action_zh": "点击触发取指：从内存读取指令到 IR",
		"action_en": "Step Fetch: Read instruction into IR",
		"detail_zh": "程序计数器 PC 给出下一条指令地址（MAR），经总线从内存读取指令内容（MDR）并存入指令寄存器 IR。",
		"detail_en": "Program Counter (PC) sends the address to MAR, fetches the instruction via MDR, and loads it into IR.",
		"target": "cd.principle.fde",
	},
	{
		"id": "decode",
		"node_zh": "2. 译码 Decode (IR -> CU 控制单元)",
		"node_en": "2. Decode (IR -> Control Unit)",
		"action_zh": "点击触发译码：CU 拆解操作码与操作数",
		"action_en": "Step Decode: CU decodes opcode & operands",
		"detail_zh": "控制单元 CU 解析 IR 中的操作码（例如加法、赋值、条件跳转）以及需要访问的变量/寄存器操作数。",
		"detail_en": "Control Unit (CU) decodes the opcode in IR and identifies the registers or memory operands required.",
		"target": "cd.principle.fde",
	},
	{
		"id": "execute",
		"node_zh": "3. 执行 Execute (ALU 运算 + 写回 + PC+1)",
		"node_en": "3. Execute (ALU + Writeback + PC+1)",
		"action_zh": "点击触发执行：ALU 完成运算并推进 PC",
		"action_en": "Step Execute: ALU computes & advances PC",
		"detail_zh": "算术逻辑单元 ALU 执行运算并写回累加器/内存单元，同时程序计数器 PC 递增指向下一条指令。",
		"detail_en": "ALU performs the operation, writes the result back, and increments PC to the next instruction.",
		"target": "cd.principle.fde",
	},
]

const TLS_STAGES := [
	{
		"id": "client_hello",
		"node_zh": "1. ClientHello（发起安全握手）",
		"node_en": "1. ClientHello (Initiate Handshake)",
		"action_zh": "点击发送 ClientHello：随机数与密码套件",
		"action_en": "Send ClientHello: random & cipher suites",
		"detail_zh": "客户端向服务器发送支持的 TLS 版本、密码套件列表与客户端随机数，请求建立加密连接。",
		"detail_en": "Client sends supported TLS versions, cipher suites, and a client random nonce to start the handshake.",
		"target": "cd.principle.tls",
	},
	{
		"id": "server_cert",
		"node_zh": "2. ServerHello + 数字证书校验",
		"node_en": "2. ServerHello + Certificate Verify",
		"action_zh": "点击校验证书：确认域名与签发链可信",
		"action_en": "Verify Certificate: check domain & CA chain",
		"detail_zh": "服务器返回选定加密套件与数字证书；客户端校验域名匹配与可信 CA 签名链，识别钓鱼假站。",
		"detail_en": "Server replies with its certificate; client validates the CA signature chain and hostname to prevent spoofing.",
		"target": "cd.principle.tls",
	},
	{
		"id": "session_key",
		"node_zh": "3. 会话密钥协商与密文传输",
		"node_en": "3. Session Key & Encrypted Channel",
		"action_zh": "点击建立会话密钥：切换为对称密文传输",
		"action_en": "Derive Session Key: enable encrypted data",
		"detail_zh": "双方基于密钥交换导出共享对称会话密钥，后续应用数据全部加密与防篡改传输。",
		"detail_en": "Both sides derive a shared symmetric session key; subsequent HTTP data is encrypted and integrity-checked.",
		"target": "cd.principle.tls",
	},
]


static func soft_panel(tk: Dictionary, bg: Color, radius: int = 12, margin: int = 10, shadow: bool = false) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = tk["border_subtle"] as Color
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(radius)
	sb.set_content_margin_all(margin)
	sb.anti_aliasing = true
	if shadow:
		sb.shadow_color = tk["shadow_soft"] as Color
		sb.shadow_size = 16
		sb.shadow_offset = Vector2(0, 4)
	return sb


static func _clear_children(node: Node) -> void:
	if node == null:
		return
	for ch in node.get_children():
		node.remove_child(ch)
		ch.queue_free()


static func _t(is_en: bool, zh: String, en: String) -> String:
	return en if is_en else zh


# ==================================================================
# 1. LessonPane (Left Split Pane)
# ==================================================================
class LessonPaneView extends PanelContainer:
	signal narrator_requested(target_id: String)
	signal open_companion_requested(lesson_path: String)
	signal reset_companion_requested(lesson_path: String)

	var _scroll: ScrollContainer
	var _vbox: VBoxContainer
	var _lesson: Dictionary = {}
	var _completion: Dictionary = {}
	var _syllabus: String = "igcse_0478"
	var _is_en: bool = false
	var _tk: Dictionary = {}
	var _font_mono: Font = null

	func _init() -> void:
		name = "LessonPane"
		size_flags_horizontal = Control.SIZE_EXPAND_FILL
		size_flags_vertical = Control.SIZE_EXPAND_FILL

		_scroll = ScrollContainer.new()
		_scroll.name = "LessonScroll"
		_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
		_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		add_child(_scroll)

		_vbox = VBoxContainer.new()
		_vbox.name = "LessonBody"
		_vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_vbox.add_theme_constant_override("separation", 10)
		_scroll.add_child(_vbox)

	func update_view(lesson: Dictionary, completion: Dictionary, syllabus: String, is_en: bool, tk: Dictionary, mono: Font) -> void:
		_lesson = lesson.duplicate(true)
		_completion = completion.duplicate(true)
		_syllabus = syllabus
		_is_en = is_en
		_tk = tk.duplicate()
		_font_mono = mono
		_rebuild()

	func _rebuild() -> void:
		add_theme_stylebox_override("panel", PseudoIdePanels.soft_panel(_tk, _tk["surface_alt"] as Color, 12, 12))
		PseudoIdePanels._clear_children(_vbox)

		if _lesson.is_empty():
			var empty_lbl := UI.make_label(
				PseudoIdePanels._t(_is_en, "在左侧「伪代码学习」点击任意 .lesson 课程文件即可进入左学右写分屏模式。", "Click any .lesson item under Learn Pseudocode to start Split Learn/Code mode."),
				"body", _tk
			)
			_vbox.add_child(empty_lbl)
			return

		var lpath: String = String(_lesson.get("path", ""))
		var title_lbl := UI.make_label(String(_lesson.get("title", lpath)), "section", _tk)
		_vbox.add_child(title_lbl)

		var badge_row := HFlowContainer.new()
		badge_row.add_theme_constant_override("h_separation", 6)
		badge_row.add_theme_constant_override("v_separation", 6)
		var syl_text := "IGCSE 0478 (2026-2028)" if _syllabus == "igcse_0478" else "A-Level 9618 (2027-2029)"
		badge_row.add_child(UI.make_pill(syl_text, "accent", _tk))
		var is_done: bool = bool(_completion.get("completed", false))
		var earned := is_done or bool(_completion.get("earned", false))
		var status_text := PseudoIdePanels._t(_is_en, "已获得完成记录" if earned else "待动手完成", "Completion earned" if earned else "Task pending")
		badge_row.add_child(UI.make_pill(status_text, "success" if earned else "warning", _tk))
		_vbox.add_child(badge_row)

		var summary_lbl := UI.make_label(String(_lesson.get("summary", "")), "body", _tk)
		_vbox.add_child(summary_lbl)

		var evo_lbl := UI.make_label(
			PseudoIdePanels._t(_is_en,
				"考纲说明：2029年起 IGCSE 0478 将转向 Python，A-Level 9618 仍保留官方伪代码。",
				"Syllabus Note: IGCSE 0478 moves to Python from 2029; A-Level 9618 keeps pseudocode."),
			"caption", _tk
		)
		_vbox.add_child(evo_lbl)

		# Action buttons for companion practice file (NO auto-fill / NO skip!)
		var btn_row := HFlowContainer.new()
		btn_row.add_theme_constant_override("h_separation", 8)
		btn_row.add_theme_constant_override("v_separation", 8)
		var open_comp_btn := UI.make_button(
			PseudoIdePanels._t(_is_en, "打开伴随练习 .psc", "Open Practice .psc"),
			Vector2(148, 44), "primary", _tk
		)
		open_comp_btn.name = "LessonOpenPracticeBtn"
		open_comp_btn.pressed.connect(func() -> void: open_companion_requested.emit(lpath))
		var reset_comp_btn := UI.make_button(
			PseudoIdePanels._t(_is_en, "重置本课模板", "Reset Starter"),
			Vector2(128, 44), "ghost", _tk
		)
		reset_comp_btn.name = "LessonResetStarterBtn"
		reset_comp_btn.pressed.connect(func() -> void: reset_companion_requested.emit(lpath))
		btn_row.add_child(open_comp_btn)
		btn_row.add_child(reset_comp_btn)
		_vbox.add_child(btn_row)

		# CD-07 Hands-on Task + Live Assertions
		var task_card := PanelContainer.new()
		task_card.name = "LessonTaskCard"
		task_card.add_theme_stylebox_override("panel", PseudoIdePanels.soft_panel(_tk, _tk["surface"] as Color, 10, 12))
		var tv := VBoxContainer.new()
		tv.add_theme_constant_override("separation", 6)
		task_card.add_child(tv)
		var task_head := UI.make_label(PseudoIdePanels._t(_is_en, "动手任务", "Practice task"), "section", _tk)
		tv.add_child(task_head)
		var task_body := UI.make_label(String(_lesson.get("task_prompt", "")), "body", _tk)
		tv.add_child(task_body)

		var mod_ok: bool = bool(_completion.get("modified", false))
		var check_mod := UI.make_label(
			("%s " % ("✓" if mod_ok else "○")) + PseudoIdePanels._t(_is_en, "已真实修改练习代码（非空且不同于初始模板）", "Practice code modified from starter template"),
			"caption", _tk
		)
		check_mod.add_theme_color_override("font_color", _tk["success"] if mod_ok else _tk["ink_muted"])
		tv.add_child(check_mod)

		var check_done := UI.make_label(
			("%s " % ("✓" if is_done else "○")) + PseudoIdePanels._t(_is_en, "成功运行并通过本课全部输出断言", "Ran successfully and passed all assertions"),
			"caption", _tk
		)
		check_done.add_theme_color_override("font_color", _tk["success"] if is_done else _tk["ink_muted"])
		tv.add_child(check_done)

		var reasons_var: Variant = _completion.get("reasons", [])
		if reasons_var is Array and not (reasons_var as Array).is_empty() and not is_done:
			for r in (reasons_var as Array):
				var rl := UI.make_label("• " + String(r), "caption", _tk)
				rl.add_theme_color_override("font_color", _tk["warning"] as Color)
				tv.add_child(rl)
		_vbox.add_child(task_card)

		# Syntax blocks
		var blocks_var: Variant = _lesson.get("syntax_blocks", [])
		if blocks_var is Array and not (blocks_var as Array).is_empty():
			_vbox.add_child(UI.make_label(PseudoIdePanels._t(_is_en, "官方语法卡片", "Cambridge Syntax Cards"), "section", _tk))
			for blk_v in (blocks_var as Array):
				if not (blk_v is Dictionary):
					continue
				var blk := blk_v as Dictionary
				var card := PanelContainer.new()
				card.add_theme_stylebox_override("panel", PseudoIdePanels.soft_panel(_tk, _tk["surface"] as Color, 10, 10))
				var cv := VBoxContainer.new()
				cv.add_theme_constant_override("separation", 6)
				card.add_child(cv)
				cv.add_child(UI.make_label(String(blk.get("title", "")), "body", _tk))
				var code_lbl := UI.make_label(String(blk.get("code", "")), "code", _tk)
				if _font_mono != null:
					code_lbl.add_theme_font_override("font", _font_mono)
				code_lbl.add_theme_font_size_override("font_size", 14)
				cv.add_child(code_lbl)
				var note_str := String(blk.get("note", ""))
				if note_str != "":
					cv.add_child(UI.make_label(note_str, "caption", _tk))
				var nt := String(blk.get("narrator_target", ""))
				if nt != "":
					var nbtn := UI.make_button(
						PseudoIdePanels._t(_is_en, "讲解此语法 (%s)" % nt.get_slice(".", 2), "Explain (%s)" % nt.get_slice(".", 2)),
						Vector2(130, 44), "ghost", _tk
					)
					nbtn.pressed.connect(func() -> void: narrator_requested.emit(nt))
					cv.add_child(nbtn)
				_vbox.add_child(card)

		# Pitfalls
		var pit_var: Variant = _lesson.get("pitfalls", [])
		if pit_var is Array and not (pit_var as Array).is_empty():
			_vbox.add_child(UI.make_label(PseudoIdePanels._t(_is_en, "常见误区", "Common Pitfalls"), "section", _tk))
			for pv in (pit_var as Array):
				if not (pv is Dictionary):
					continue
				var pit := pv as Dictionary
				var pcard := PanelContainer.new()
				pcard.add_theme_stylebox_override("panel", PseudoIdePanels.soft_panel(_tk, _tk["warning_soft"] as Color, 10, 10))
				var pbox := VBoxContainer.new()
				pbox.add_theme_constant_override("separation", 4)
				pcard.add_child(pbox)
				pbox.add_child(UI.make_label(String(pit.get("title", "")), "body", _tk))
				pbox.add_child(UI.make_label(String(pit.get("detail", "")), "caption", _tk))
				var pnt := String(pit.get("narrator_target", ""))
				if pnt != "":
					var pbtn := UI.make_button(PseudoIdePanels._t(_is_en, "查看避坑讲解", "Explain Pitfall"), Vector2(120, 44), "ghost", _tk)
					pbtn.pressed.connect(func() -> void: narrator_requested.emit(pnt))
					pbox.add_child(pbtn)
				_vbox.add_child(pcard)

		# Narrator keyword chips
		var chips_var: Variant = _lesson.get("narrator_targets", [])
		if chips_var is Array and not (chips_var as Array).is_empty():
			_vbox.add_child(UI.make_label(PseudoIdePanels._t(_is_en, "点词呼出「全部讲解」", "Keyword Explanations"), "caption", _tk))
			var flow := HFlowContainer.new()
			flow.add_theme_constant_override("h_separation", 6)
			flow.add_theme_constant_override("v_separation", 6)
			for ch_v in (chips_var as Array):
				if not (ch_v is Dictionary):
					continue
				var ch := ch_v as Dictionary
				var tid := String(ch.get("id", "cd.overview"))
				var lbl := String(ch.get("label", tid))
				var chip := UI.make_button(lbl, Vector2(88, 44), "secondary", _tk)
				chip.pressed.connect(func() -> void: narrator_requested.emit(tid))
				flow.add_child(chip)
			_vbox.add_child(flow)


# ==================================================================
# 2. ReferencePane (Left Split Pane)
# ==================================================================
class ReferencePaneView extends PanelContainer:
	signal narrator_requested(target_id: String)

	var _scroll: ScrollContainer
	var _vbox: VBoxContainer
	var _cards: Array[Dictionary] = []
	var _syllabus: String = "igcse_0478"
	var _is_en: bool = false
	var _tk: Dictionary = {}
	var _font_mono: Font = null

	func _init() -> void:
		name = "ReferencePane"
		size_flags_horizontal = Control.SIZE_EXPAND_FILL
		size_flags_vertical = Control.SIZE_EXPAND_FILL

		_scroll = ScrollContainer.new()
		_scroll.name = "ReferenceScroll"
		_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
		_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		add_child(_scroll)

		_vbox = VBoxContainer.new()
		_vbox.name = "ReferenceBody"
		_vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_vbox.add_theme_constant_override("separation", 10)
		_scroll.add_child(_vbox)

	func update_view(cards: Array[Dictionary], syllabus: String, is_en: bool, tk: Dictionary, mono: Font) -> void:
		_cards = []
		for c in cards:
			_cards.append(c.duplicate(true))
		_syllabus = syllabus
		_is_en = is_en
		_tk = tk.duplicate()
		_font_mono = mono
		_rebuild()

	func _rebuild() -> void:
		add_theme_stylebox_override("panel", PseudoIdePanels.soft_panel(_tk, _tk["surface_alt"] as Color, 12, 12))
		PseudoIdePanels._clear_children(_vbox)

		var head_title := PseudoIdePanels._t(_is_en, "剑桥语法速查", "Cambridge Syntax Reference")
		_vbox.add_child(UI.make_label(head_title, "section", _tk))
		var syl_txt := "IGCSE 0478 (2026-2028)" if _syllabus == "igcse_0478" else "A-Level 9618 (2027-2029)"
		_vbox.add_child(UI.make_pill(syl_txt, "accent", _tk))
		_vbox.add_child(UI.make_label(
			PseudoIdePanels._t(_is_en,
				"键盘直接输入 <-、<>、<=、>=、:、& 与 \"\"；点击卡片按钮联动「全部讲解」。",
				"Type <-, <>, <=, >=, :, & directly on keyboard; tap buttons to open Narrator."),
			"caption", _tk
		))

		for c in _cards:
			var card := PanelContainer.new()
			card.add_theme_stylebox_override("panel", PseudoIdePanels.soft_panel(_tk, _tk["surface"] as Color, 10, 10))
			var cv := VBoxContainer.new()
			cv.add_theme_constant_override("separation", 6)
			card.add_child(cv)
			cv.add_child(UI.make_label(String(c.get("title", "")), "body", _tk))
			var syn := String(c.get("syntax", c.get("code", "")))
			if syn != "":
				var sl := UI.make_label(syn, "code", _tk)
				if _font_mono != null:
					sl.add_theme_font_override("font", _font_mono)
				sl.add_theme_font_size_override("font_size", 14)
				cv.add_child(sl)
			var desc := String(c.get("note", c.get("summary", c.get("description", ""))))
			if desc != "":
				cv.add_child(UI.make_label(desc, "caption", _tk))
			var nt := String(c.get("narrator_target", "cd.overview"))
			var nbtn := UI.make_button(
				PseudoIdePanels._t(_is_en, "详细讲解", "Explain"),
				Vector2(108, 44), "ghost", _tk
			)
			nbtn.pressed.connect(func() -> void: narrator_requested.emit(nt))
			cv.add_child(nbtn)
			_vbox.add_child(card)


# ==================================================================
# 3. PrincipleLab (Left Split Pane - CD-08 Interactive Stepper)
# ==================================================================
class PrincipleLabView extends PanelContainer:
	signal narrator_requested(target_id: String)
	signal lab_completed(lab_id: String)

	var _scroll: ScrollContainer
	var _vbox: VBoxContainer
	var _switch_btn: Button
	var _title_lbl: Label
	var _progress_lbl: Label
	var _stages_box: VBoxContainer
	var _stage_lbl: Label
	var _detail_lbl: Label
	var _prev_btn: Button
	var _next_btn: Button

	var _mode_idx: int = 0  # 0 = FDE, 1 = TLS
	var _step_idx: int = 0
	var _visited: Dictionary = {0: {0: false, 1: false, 2: false}, 1: {0: false, 1: false, 2: false}}
	var _completed_labs: Dictionary = {0: false, 1: false}
	var _is_en: bool = false
	var _tk: Dictionary = {}

	func _init() -> void:
		name = "PrincipleSlot"
		size_flags_horizontal = Control.SIZE_EXPAND_FILL
		size_flags_vertical = Control.SIZE_EXPAND_FILL

		_scroll = ScrollContainer.new()
		_scroll.name = "PrincipleScroll"
		_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
		_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		add_child(_scroll)

		_vbox = VBoxContainer.new()
		_vbox.name = "PrincipleVBox"
		_vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_vbox.add_theme_constant_override("separation", 10)
		_scroll.add_child(_vbox)

		var head := HBoxContainer.new()
		head.add_theme_constant_override("separation", 8)
		_title_lbl = UI.make_label("", "section")
		_title_lbl.name = "PrincipleTitle"
		_title_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_switch_btn = UI.make_button("切换 FDE / TLS", Vector2(132, 44), "secondary")
		_switch_btn.name = "PrincipleSwitchBtn"
		_switch_btn.pressed.connect(_on_switch_mode)
		head.add_child(_title_lbl)
		head.add_child(_switch_btn)
		_vbox.add_child(head)

		_progress_lbl = UI.make_label("", "caption")
		_progress_lbl.name = "PrincipleProgressLabel"
		_vbox.add_child(_progress_lbl)

		_stages_box = VBoxContainer.new()
		_stages_box.name = "PrincipleStagesBox"
		_stages_box.add_theme_constant_override("separation", 6)
		_vbox.add_child(_stages_box)

		var card := PanelContainer.new()
		card.name = "PrincipleCard"
		card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var cv := VBoxContainer.new()
		cv.add_theme_constant_override("separation", 6)
		card.add_child(cv)
		_stage_lbl = UI.make_label("", "body")
		_stage_lbl.name = "PrincipleStageLabel"
		_detail_lbl = UI.make_label("", "caption")
		_detail_lbl.name = "PrincipleDetailLabel"
		cv.add_child(_stage_lbl)
		cv.add_child(_detail_lbl)
		_vbox.add_child(card)

		var foot := HBoxContainer.new()
		foot.add_theme_constant_override("separation", 8)
		_prev_btn = UI.make_button("上一步", Vector2(96, 44), "secondary")
		_prev_btn.name = "PrinciplePrevBtn"
		_prev_btn.pressed.connect(_on_prev)
		_next_btn = UI.make_button("下一步", Vector2(96, 44), "primary")
		_next_btn.name = "PrincipleNextBtn"
		_next_btn.pressed.connect(_on_next)
		var guide_btn := UI.make_button("讲解原理", Vector2(100, 44), "ghost")
		guide_btn.name = "PrincipleGuideBtn"
		guide_btn.pressed.connect(_on_guide_pressed)
		foot.add_child(_prev_btn)
		foot.add_child(_next_btn)
		foot.add_child(guide_btn)
		_vbox.add_child(foot)

	func update_view(is_en: bool, tk: Dictionary) -> void:
		_is_en = is_en
		_tk = tk.duplicate()
		_refresh()

	func activate_stage(idx: int) -> void:
		var stages: Array = _current_stages()
		if idx < 0 or idx >= stages.size():
			return
		_step_idx = idx
		var vis: Dictionary = _visited[_mode_idx] as Dictionary
		vis[idx] = true
		var all_done := true
		for i in range(stages.size()):
			if not bool(vis.get(i, false)):
				all_done = false
				break
		if all_done and not bool(_completed_labs.get(_mode_idx, false)):
			_completed_labs[_mode_idx] = true
			lab_completed.emit("CD-LAB-1" if _mode_idx == 0 else "CD-LAB-2")
		var st := stages[idx] as Dictionary
		narrator_requested.emit(String(st.get("target", "cd.principle.fde")))
		_refresh()

	func _current_stages() -> Array:
		return PseudoIdePanels.FDE_STAGES if _mode_idx == 0 else PseudoIdePanels.TLS_STAGES

	func _on_switch_mode() -> void:
		_mode_idx = (_mode_idx + 1) % 2
		_step_idx = 0
		_refresh()

	func _on_prev() -> void:
		_step_idx = maxi(0, _step_idx - 1)
		_refresh()

	func _on_next() -> void:
		var stages: Array = _current_stages()
		_step_idx = mini(stages.size() - 1, _step_idx + 1)
		_refresh()

	func _on_guide_pressed() -> void:
		narrator_requested.emit("cd.principle.fde" if _mode_idx == 0 else "cd.principle.tls")

	func _refresh() -> void:
		if _tk.is_empty():
			return
		add_theme_stylebox_override("panel", PseudoIdePanels.soft_panel(_tk, _tk["surface_alt"] as Color, 12, 12))
		var pcard := get_node_or_null("PrincipleScroll/PrincipleVBox/PrincipleCard") as PanelContainer
		if pcard != null:
			pcard.add_theme_stylebox_override("panel", PseudoIdePanels.soft_panel(_tk, _tk["surface"] as Color, 10, 10))
		UI.style_button(_switch_btn, "secondary", _tk)
		UI.style_button(_prev_btn, "secondary", _tk)
		UI.style_button(_next_btn, "primary", _tk)
		var gbtn := get_node_or_null("PrincipleScroll/PrincipleVBox/HBoxContainer/PrincipleGuideBtn") as Button
		if gbtn != null:
			UI.style_button(gbtn, "ghost", _tk)

		_switch_btn.text = PseudoIdePanels._t(_is_en, "切换 FDE / TLS", "Switch FDE / TLS")
		_prev_btn.text = PseudoIdePanels._t(_is_en, "上一步", "Prev")
		_next_btn.text = PseudoIdePanels._t(_is_en, "下一步", "Next")

		if _mode_idx == 0:
			_title_lbl.text = PseudoIdePanels._t(_is_en, "CPU 取指-译码-执行 (FDE)", "CPU Fetch-Decode-Execute (FDE)")
		else:
			_title_lbl.text = PseudoIdePanels._t(_is_en, "HTTPS / TLS 安全握手", "HTTPS / TLS Handshake")
		_title_lbl.add_theme_color_override("font_color", _tk["ink"] as Color)

		var stages: Array = _current_stages()
		var vis: Dictionary = _visited[_mode_idx] as Dictionary
		var done_count := 0
		for i in range(stages.size()):
			if bool(vis.get(i, false)):
				done_count += 1
		var lab_done: bool = bool(_completed_labs.get(_mode_idx, false))
		_progress_lbl.text = PseudoIdePanels._t(
			_is_en,
			"交互进度：%d/%d 阶段%s（需亲手点击下方阶段节点完成）" % [done_count, stages.size(), " · 已验证" if lab_done else ""],
			"Interactive Progress: %d/%d stages%s (tap stage nodes below)" % [done_count, stages.size(), " · Verified" if lab_done else ""]
		)
		_progress_lbl.add_theme_color_override("font_color", _tk["success"] if lab_done else _tk["ink_muted"])

		PseudoIdePanels._clear_children(_stages_box)
		for i in range(stages.size()):
			var st := stages[i] as Dictionary
			var is_vis := bool(vis.get(i, false))
			var is_cur := (i == _step_idx)
			var prefix := "✓ " if is_vis else ("▶ " if is_cur else "○ ")
			var btn_text := prefix + String(st.get("node_en" if _is_en else "node_zh", ""))
			var variant := "primary" if is_cur else ("secondary" if not is_vis else "ghost")
			var sbtn := UI.make_button(btn_text, Vector2(200, 44), variant, _tk)
			sbtn.name = "PrincipleStageBtn_%d" % i
			sbtn.alignment = HORIZONTAL_ALIGNMENT_LEFT
			sbtn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			if is_vis and not is_cur:
				sbtn.add_theme_color_override("font_color", _tk["success"] as Color)
			sbtn.pressed.connect(activate_stage.bind(i))
			_stages_box.add_child(sbtn)

		var cur_st := stages[_step_idx] as Dictionary
		_stage_lbl.text = String(cur_st.get("action_en" if _is_en else "action_zh", ""))
		_stage_lbl.add_theme_color_override("font_color", _tk["accent"] as Color)
		_detail_lbl.text = String(cur_st.get("detail_en" if _is_en else "detail_zh", ""))
		_detail_lbl.add_theme_color_override("font_color", _tk["ink"] as Color)
		_prev_btn.disabled = _step_idx <= 0
		_next_btn.disabled = _step_idx >= stages.size() - 1


# ==================================================================
# 4. Bottom Panel Helpers (Problems / Trace / Files / Arrays)
# ==================================================================
static func populate_problems(container: VBoxContainer, problems: Array, is_en: bool, tk: Dictionary, on_jump: Callable, on_explain: Callable) -> void:
	_clear_children(container)
	if problems.is_empty():
		var ok_lbl := UI.make_label(
			_t(is_en, "暂无语法或运行时问题。", "No syntax or runtime problems."),
			"caption", tk
		)
		container.add_child(ok_lbl)
		return

	for i in range(problems.size()):
		var p_v: Variant = problems[i]
		if not (p_v is Dictionary):
			continue
		var p := p_v as Dictionary
		var line_num: int = maxi(1, int(p.get("line", 1)))
		var col_num: int = maxi(1, int(p.get("column", p.get("col", 1))))
		var code_str: String = String(p.get("code", "ERROR"))
		var msg_str: String = String(p.get("message", ""))
		var hint_str: String = String(p.get("hint", ""))

		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", soft_panel(tk, tk["surface"] as Color, 8, 8))
		var vbox := VBoxContainer.new()
		vbox.add_theme_constant_override("separation", 6)
		card.add_child(vbox)

		var heading := UI.make_label(code_str, "caption", tk)
		heading.add_theme_color_override("font_color", tk["danger"] as Color)
		vbox.add_child(heading)
		if not msg_str.is_empty():
			var message := UI.make_label(msg_str, "body", tk)
			message.name = "ProblemMessage_%d" % i
			vbox.add_child(message)
		if not hint_str.is_empty():
			var hint := UI.make_label(_t(is_en, "建议：", "Hint: ") + hint_str, "caption", tk)
			hint.name = "ProblemHint_%d" % i
			vbox.add_child(hint)

		var row := HFlowContainer.new()
		row.add_theme_constant_override("h_separation", 6)
		row.add_theme_constant_override("v_separation", 4)
		var jump_label := _t(is_en, "定位 %d:%d", "Go to %d:%d") % [line_num, col_num]
		var jump_btn := UI.make_button(jump_label, Vector2(96, 44), "secondary", tk)
		jump_btn.name = "ProblemItem_%d" % i
		jump_btn.tooltip_text = _t(is_en, "前往第 %d 行、第 %d 列", "Go to line %d, column %d") % [line_num, col_num]
		jump_btn.pressed.connect(on_jump.bind(line_num, col_num))
		row.add_child(jump_btn)

		var exp_btn := UI.make_button(_t(is_en, "讲解", "Explain"), Vector2(88, 44), "ghost", tk)
		exp_btn.name = "ProblemExplain_%d" % i
		exp_btn.pressed.connect(on_explain.bind("cd.error." + code_str))
		row.add_child(exp_btn)
		vbox.add_child(row)
		container.add_child(card)


static func populate_trace(container: VBoxContainer, trace_rows: Array, is_en: bool, tk: Dictionary, mono: Font, variables: Dictionary = {}) -> void:
	_clear_children(container)
	container.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if variables.is_empty() and trace_rows.is_empty():
		container.add_child(UI.make_label(
			_t(is_en, "运行或单步后，可在这里查看全局变量和执行记录。", "Run or step through a program to inspect globals and execution history."),
			"caption", tk
		))
		return

	if not variables.is_empty():
		var snapshot := PanelContainer.new()
		snapshot.name = "VariablesSnapshot"
		snapshot.add_theme_stylebox_override("panel", soft_panel(tk, tk["surface"] as Color, 8, 8))
		var body := VBoxContainer.new()
		body.add_theme_constant_override("separation", 4)
		snapshot.add_child(body)
		body.add_child(UI.make_label(_t(is_en, "全局变量（%d）", "Globals (%d)") % variables.size(), "caption", tk))
		var names := variables.keys()
		names.sort()
		var values: Array[String] = []
		for variable in names:
			var value: Variant = variables[variable]
			var display: String = str(value)
			if value is String:
				display = JSON.stringify(value)
			elif value is bool:
				display = "TRUE" if value else "FALSE"
			values.append("%s = %s" % [variable, _value_preview(display)])
		var global_values := UI.make_label("\n".join(values), "code", tk)
		global_values.name = "GlobalValues"
		global_values.add_theme_font_size_override("font_size", 14)
		body.add_child(global_values)
		container.add_child(snapshot)

	if not trace_rows.is_empty():
		container.add_child(TraceHistoryView.new(trace_rows, is_en, tk, mono))


## Pages keep a paused run responsive even when its trace has hundreds of events.
class TraceHistoryView extends VBoxContainer:
	const PAGE_SIZE := 16
	const EVENT_LABELS := {
		"declare": ["声明", "Declare"],
		"declare_array": ["声明数组", "Array declaration"],
		"constant": ["定义常量", "Constant"],
		"assign": ["赋值", "Assign"],
		"assign_array": ["写入数组", "Array write"],
		"output": ["输出", "Output"],
		"for_init": ["进入循环", "Loop start"],
		"for_step": ["循环递进", "Loop advance"],
		"writefile": ["写入文件", "File write"],
	}

	var _rows: Array
	var _is_en: bool
	var _tk: Dictionary
	var _mono: Font
	var _first: int
	var _page_range: Label
	var _previous: Button
	var _next: Button
	var _grid: GridContainer

	func _init(rows: Array, is_en: bool, tk: Dictionary, mono: Font) -> void:
		name = "TraceHistory"
		_rows = rows.duplicate()
		_is_en = is_en
		_tk = tk
		_mono = mono
		_first = floori(float(rows.size() - 1) / PAGE_SIZE) * PAGE_SIZE
		add_theme_constant_override("separation", 6)
		var navigation := HFlowContainer.new()
		navigation.add_theme_constant_override("h_separation", 6)
		_page_range = UI.make_label("", "caption", tk)
		_page_range.name = "TracePageRange"
		_page_range.custom_minimum_size.x = 118
		navigation.add_child(_page_range)
		if _rows.size() > PAGE_SIZE:
			_previous = UI.make_button("‹", Vector2(44, 44), "secondary", tk)
			_previous.name = "TracePreviousPage"
			_previous.tooltip_text = PseudoIdePanels._t(is_en, "较早的记录", "Older events")
			_previous.pressed.connect(_change_page.bind(-PAGE_SIZE))
			navigation.add_child(_previous)
			_next = UI.make_button("›", Vector2(44, 44), "secondary", tk)
			_next.name = "TraceNextPage"
			_next.tooltip_text = PseudoIdePanels._t(is_en, "较新的记录", "Newer events")
			_next.pressed.connect(_change_page.bind(PAGE_SIZE))
			navigation.add_child(_next)
		add_child(navigation)

		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", PseudoIdePanels.soft_panel(tk, tk["surface"] as Color, 8, 8))
		_grid = GridContainer.new()
		_grid.name = "TraceGrid"
		_grid.columns = 2
		_grid.add_theme_constant_override("h_separation", 12)
		_grid.add_theme_constant_override("v_separation", 8)
		card.add_child(_grid)
		add_child(card)
		_render_page()

	func _change_page(delta: int) -> void:
		var first := _first + delta
		if first >= 0 and first < _rows.size():
			_first = first
			_render_page()

	func _render_page() -> void:
		PseudoIdePanels._clear_children(_grid)
		var end := mini(_first + PAGE_SIZE, _rows.size())
		_page_range.text = PseudoIdePanels._t(_is_en, "记录 %d–%d / %d", "Events %d–%d of %d") % [_first + 1, end, _rows.size()]
		if _previous != null:
			_previous.disabled = _first == 0
			_next.disabled = end == _rows.size()
		for index in range(_first, end):
			if not (_rows[index] is Dictionary):
				continue
			var entry: Dictionary = _rows[index]
			var event := String(entry.get("event", ""))
			var event_names: Array = EVENT_LABELS.get(event, [event, event])
			var location := PseudoIdePanels._t(_is_en, "步 %d · 行 %d", "Step %d · Ln %d") % [entry.get("step", 0), entry.get("line", 0)]
			var marker := UI.make_label(location + "\n" + str(event_names[1 if _is_en else 0]), "caption", _tk)
			marker.custom_minimum_size.x = 88
			marker.add_theme_font_size_override("font_size", 13)
			_grid.add_child(marker)

			var changes: Dictionary = entry.get("changed", {})
			var details: Array[String] = []
			for variable in changes:
				details.append("%s = %s" % [variable, PseudoIdePanels._value_preview(str(changes[variable]))])
			if event == "output":
				var output := str(entry.get("output", ""))
				details.append("OUTPUT %s" % PseudoIdePanels._value_preview(JSON.stringify(output)))
			var value := UI.make_label("\n".join(details), "code", _tk)
			value.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			value.add_theme_font_size_override("font_size", 14)
			if _mono != null:
				value.add_theme_font_override("font", _mono)
			_grid.add_child(value)


static func _value_preview(value: String) -> String:
	const PREVIEW_LENGTH := 240
	var preview := value.left(PREVIEW_LENGTH).replace("\n", "\\n").replace("\r", "\\r")
	return preview + "…" if value.length() > PREVIEW_LENGTH else preview


static func populate_arrays(container: VBoxContainer, arrays_map: Dictionary, is_en: bool, tk: Dictionary, mono: Font) -> void:
	_clear_children(container)
	container.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if arrays_map.is_empty():
		container.add_child(UI.make_label(
			_t(is_en, "声明 ARRAY 并运行后，可查看元素和最后一次写入的位置。", "Declare an ARRAY and run to inspect its elements and the last write."),
			"caption", tk
		))
		return

	var names: Array[String] = []
	for k in arrays_map.keys():
		names.append(String(k))
	names.sort()

	for arr_name in names:
		var meta_v: Variant = arrays_map[arr_name]
		if not (meta_v is Dictionary):
			continue
		var meta := meta_v as Dictionary
		var dims: int = int(meta.get("dims", 1))
		var dtype: String = String(meta.get("type", ""))
		var bounds: Array = meta.get("bounds", []) as Array
		var values: Array = meta.get("values", []) as Array
		var last_written: Array = meta.get("last_written", []) as Array

		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", soft_panel(tk, tk["surface"] as Color, 10, 10))
		var cv := VBoxContainer.new()
		cv.add_theme_constant_override("separation", 6)
		card.add_child(cv)

		var bound_labels: Array[String] = []
		for b in bounds:
			if b is Array and (b as Array).size() == 2:
				bound_labels.append("%d:%d" % [int(b[0]), int(b[1])])
		cv.add_child(UI.make_label("%s : ARRAY[%s] OF %s" % [arr_name, ", ".join(bound_labels), dtype], "body", _tk_or_default(tk)))

		if dims == 1 and bounds.size() == 1:
			var b0 := bounds[0] as Array
			var lo0 := int(b0[0])
			var cols := mini(values.size(), 64)
			if cols < values.size():
				cv.add_child(UI.make_label(_t(is_en, "预览前 %d 项，共 %d 项。", "Previewing the first %d of %d elements.") % [cols, values.size()], "caption", tk))
			var grid := GridContainer.new()
			grid.columns = maxi(1, cols)
			grid.add_theme_constant_override("h_separation", 4)
			grid.add_theme_constant_override("v_separation", 4)
			for i in range(cols):
				grid.add_child(_make_grid_cell("[%d]" % (lo0 + i), tk["surface_alt"] as Color, tk["accent"] as Color, tk, mono, 68))
			for i in range(cols):
				var idx_val := lo0 + i
				var is_hot := last_written.size() == 1 and int(last_written[0]) == idx_val
				var bg: Color = tk["accent_soft"] if is_hot else tk["surface"]
				var fg: Color = tk["accent"] if is_hot else tk["ink"]
				grid.add_child(_make_grid_cell(str(values[i]), bg, fg, tk, mono, 68))
			_add_array_grid(cv, grid)
		elif dims == 2 and bounds.size() == 2:
			var b0 := bounds[0] as Array
			var b1 := bounds[1] as Array
			var lo0 := int(b0[0])
			var lo1 := int(b1[0])
			var rows := mini(values.size(), 32)
			var total_cols := 0
			if rows > 0 and values[0] is Array:
				total_cols = (values[0] as Array).size()
			var cols := mini(total_cols, 32)
			if rows < values.size() or cols < total_cols:
				cv.add_child(UI.make_label(_t(is_en, "预览 %d × %d，完整尺寸 %d × %d。", "Previewing %d × %d of %d × %d.") % [rows, cols, values.size(), total_cols], "caption", tk))
			var grid := GridContainer.new()
			grid.columns = cols + 1
			grid.add_theme_constant_override("h_separation", 4)
			grid.add_theme_constant_override("v_separation", 4)
			grid.add_child(_make_grid_cell("r\\c", tk["surface_alt"] as Color, tk["ink_muted"] as Color, tk, mono, 56))
			for c_i in range(cols):
				grid.add_child(_make_grid_cell("[%d]" % (lo1 + c_i), tk["surface_alt"] as Color, tk["accent"] as Color, tk, mono, 64))
			for r_i in range(rows):
				var row_idx := lo0 + r_i
				grid.add_child(_make_grid_cell("[%d]" % row_idx, tk["surface_alt"] as Color, tk["accent"] as Color, tk, mono, 56))
				var row_arr: Array = values[r_i] as Array if values[r_i] is Array else []
				for c_i in range(cols):
					var col_idx := lo1 + c_i
					var is_hot := last_written.size() == 2 and int(last_written[0]) == row_idx and int(last_written[1]) == col_idx
					var bg: Color = tk["accent_soft"] if is_hot else tk["surface"]
					var fg: Color = tk["accent"] if is_hot else tk["ink"]
					var cell_val := str(row_arr[c_i]) if c_i < row_arr.size() else ""
					grid.add_child(_make_grid_cell(cell_val, bg, fg, tk, mono, 64))
			_add_array_grid(cv, grid)
		container.add_child(card)


static func _add_array_grid(container: VBoxContainer, grid: GridContainer) -> void:
	var scroll := ScrollContainer.new()
	scroll.name = "ArrayGridScroll"
	scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	scroll.add_child(grid)
	container.add_child(scroll)


static func _tk_or_default(tk: Dictionary) -> Dictionary:
	if not tk.is_empty():
		return tk
	return (ThemeScript.TOKENS["day"] as Dictionary).duplicate()


static func _make_grid_cell(text: String, bg: Color, fg: Color, tk: Dictionary, mono: Font, min_w: int) -> PanelContainer:
	var cell := PanelContainer.new()
	var sb := soft_panel(tk, bg, 4, 6)
	cell.add_theme_stylebox_override("panel", sb)
	cell.custom_minimum_size = Vector2(min_w, 30)
	var lbl := Label.new()
	lbl.text = text
	if mono != null:
		lbl.add_theme_font_override("font", mono)
	lbl.add_theme_font_size_override("font_size", 13)
	lbl.add_theme_color_override("font_color", fg)
	cell.add_child(lbl)
	return cell
