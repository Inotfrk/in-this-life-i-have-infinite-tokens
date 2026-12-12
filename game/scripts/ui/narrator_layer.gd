extends Control
## 「全部讲解」气泡视图层（UI-17 / OP-03）：不遮挡舞台中心点击，支持双向触发与实时切换。

signal target_changed(target_id: String)
signal closed()

const BubbleScene := preload("res://scenes/ui/narrator_bubble.tscn")

const BUILTIN_PERSONAS := {
	"von_neumann": {
		"id": "von_neumann",
		"name": "冯·诺依曼（卡通讲解员）",
		"disclaimer": "AI 扮演的历史人物，非真实言论",
	},
	"os_guide": {
		"id": "os_guide",
		"name": "小智（系统引导员）",
		"disclaimer": "AI 扮演的历史人物，非真实言论",
	},
	"ada_guide": {
		"id": "ada_guide",
		"name": "阿达·洛芙莱斯（卡通讲解员）",
		"disclaimer": "AI 扮演的历史人物，非真实言论",
	},
}

const BUILTIN_ENTRIES := {
	"hw.overview": {
		"title": "整机与硬件总览",
		"persona_id": "von_neumann",
		"offline_text": "一台电脑就像协作团队：CPU 负责思考计算，内存暂存手头任务，硬盘保管资料，主板与电源把大家连在一起。点按任意配件可实时切换讲解。",
		"safety_note": "教学模拟仅供参考，真实装机前请务必断电并核对官方说明书。",
	},
	"hw.part.cpu": {
		"title": "处理器（CPU）",
		"persona_id": "von_neumann",
		"offline_text": "CPU 负责指令运算。安装前要核对主板插槽型号与防呆缺口，涂好硅脂再轻压散热器。",
		"safety_note": "",
	},
	"sw.overview": {
		"title": "CPU、存储与布尔逻辑",
		"persona_id": "von_neumann",
		"offline_text": "计算机按照指令处理数据：PC 给出下一条指令地址，MAR 保存访存地址，MDR 暂存读写内容，CIR 保存当前指令；控制单元 CU 调度数据传送，ALU 执行运算。寻址方式决定操作数如何找到。",
		"safety_note": "遇到真实设备重要数据故障，请停止操作并咨询老师、家长或官方售后。",
	},
	"cd.overview": {
		"title": "伪代码与计算机原理总览",
		"persona_id": "ada_guide",
		"offline_text": "伪代码用清晰稳定的中文规则描述步骤，不依赖某种编程语言。点按关键字或原理节点即可实时讲解。",
		"safety_note": "",
	},
}

var _bubble: PanelContainer = null
var _open: bool = false
var _current_target: String = ""
var _pending_request_id: String = ""
var _explanations_cache: Dictionary = {}
var _personas_cache: Dictionary = {}
var _avatar_cache: Dictionary = {}
var _tween: Tween = null


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_load_data_tables()
	_ensure_bubble()
	_connect_deepseek()
	ThemeManager.theme_changed.connect(_on_theme_changed)
	apply_theme()
	if _bubble != null:
		_bubble.visible = false


func _ensure_bubble() -> void:
	if _bubble != null and is_instance_valid(_bubble):
		return
	_bubble = get_node_or_null("NarratorBubble") as PanelContainer
	if _bubble == null:
		_bubble = BubbleScene.instantiate() as PanelContainer
		_bubble.name = "NarratorBubble"
		add_child(_bubble)
	_bubble.mouse_filter = Control.MOUSE_FILTER_PASS
	var close_btn := _bubble.get_node_or_null("BubbleRow/TextCol/HeaderRow/CloseBtn") as Button
	if close_btn != null:
		close_btn.custom_minimum_size = Vector2(44, 44)
		close_btn.focus_mode = Control.FOCUS_ALL
		close_btn.text = ""
		if close_btn.get_node_or_null("CloseIcon") == null:
			var ic := UIKit.make_icon("cross", ThemeManager.color("ink"), 16.0)
			ic.name = "CloseIcon"
			ic.position = Vector2(14, 14)
			close_btn.add_child(ic)
		if not close_btn.pressed.is_connected(close):
			close_btn.pressed.connect(close)


func _connect_deepseek() -> void:
	var ds: Node = get_node_or_null("/root/DeepSeekClient")
	if ds != null and ds.has_signal("response_ready"):
		if not ds.is_connected("response_ready", _on_deepseek_response):
			ds.connect("response_ready", _on_deepseek_response)


func _load_data_tables() -> void:
	if FileAccess.file_exists("res://data/explanations.json"):
		var f := FileAccess.open("res://data/explanations.json", FileAccess.READ)
		var parsed: Variant = JSON.parse_string(f.get_as_text() if f != null else "")
		if parsed is Dictionary:
			_explanations_cache = (parsed as Dictionary).get("entries", {}) as Dictionary
	if FileAccess.file_exists("res://data/inventors.json"):
		var f2 := FileAccess.open("res://data/inventors.json", FileAccess.READ)
		var parsed2: Variant = JSON.parse_string(f2.get_as_text() if f2 != null else "")
		if parsed2 is Dictionary:
			var list: Variant = (parsed2 as Dictionary).get("inventors", [])
			if list is Array:
				for item in list:
					if item is Dictionary:
						var pid: String = String((item as Dictionary).get("id", ""))
						if pid != "":
							_personas_cache[pid] = item


func _on_theme_changed(_id: String) -> void:
	_avatar_cache.clear()
	apply_theme()


func apply_theme() -> void:
	if _bubble == null:
		return
	var tk: Dictionary = ThemeManager.tokens()
	_bubble.add_theme_stylebox_override("panel", UIKit.make_style("glass", tk))
	var avatar_frame := _bubble.get_node_or_null("BubbleRow/AvatarFrame") as PanelContainer
	if avatar_frame != null:
		avatar_frame.add_theme_stylebox_override("panel", UIKit.make_style("badge", tk))
	var name_lbl := _bubble.get_node_or_null("BubbleRow/TextCol/HeaderRow/NameLabel") as Label
	if name_lbl != null:
		name_lbl.add_theme_color_override("font_color", tk["ink"] as Color)
	var badge := _bubble.get_node_or_null("BubbleRow/TextCol/HeaderRow/OfflineBadge") as PanelContainer
	if badge != null:
		badge.add_theme_stylebox_override("panel", UIKit.make_style("pill_neutral", tk))
		var bt := badge.get_node_or_null("OfflineText") as Label
		if bt != null:
			bt.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	var close_btn := _bubble.get_node_or_null("BubbleRow/TextCol/HeaderRow/CloseBtn") as Button
	if close_btn != null:
		UIKit.style_button(close_btn, "ghost", tk)
		var ic := close_btn.get_node_or_null("CloseIcon")
		if ic != null:
			ic.set("icon_color", tk["ink_muted"])
			ic.queue_redraw()
	var disc := _bubble.get_node_or_null("BubbleRow/TextCol/RoleDisclaimerLabel") as Label
	if disc != null:
		disc.add_theme_color_override("font_color", tk["ink_muted"] as Color)
	var body := _bubble.get_node_or_null("BubbleRow/TextCol/BodyLabel") as Label
	if body != null:
		body.add_theme_color_override("font_color", tk["ink"] as Color)
	var safety := _bubble.get_node_or_null("BubbleRow/TextCol/SafetyLabel") as Label
	if safety != null:
		safety.add_theme_color_override("font_color", tk["warning"] as Color)


## 双向触发①：先选物体 → 点讲解。
func open_for_target(target_id: String) -> void:
	_open = true
	_apply_target(target_id)


## 双向触发②：先点讲解 → 模块/整机总览并保持开启态。
func open_overview(module_id: String) -> void:
	var prefix := "hw"
	match module_id:
		"software":
			prefix = "sw"
		"pseudocode":
			prefix = "cd"
		_:
			prefix = "hw"
	open_for_target("%s.overview" % prefix)


## 仅在讲解开启期间响应舞台点击，实时切换对象。
func set_target(target_id: String) -> void:
	if not _open:
		return
	_apply_target(target_id)


func is_open() -> bool:
	return _open


func close() -> void:
	if not _open:
		return
	_open = false
	_pending_request_id = ""
	if _bubble != null:
		_bubble.visible = false
	closed.emit()


## 由 WorkspaceShell.show_narrator 直接推送已拼装的内容。
func show_content(persona_data: Dictionary, text: String, is_offline: bool) -> void:
	_ensure_bubble()
	_open = true
	var tk: Dictionary = ThemeManager.tokens()
	var pid: String = String(persona_data.get("id", "von_neumann"))
	var pname: String = String(persona_data.get("name", "智能讲解员"))
	var disclaimer: String = String(persona_data.get("disclaimer", "AI 扮演的历史人物，非真实言论"))
	var safety_note: String = String(persona_data.get("safety_note", ""))
	var name_lbl := _bubble.get_node_or_null("BubbleRow/TextCol/HeaderRow/NameLabel") as Label
	var badge := _bubble.get_node_or_null("BubbleRow/TextCol/HeaderRow/OfflineBadge") as PanelContainer
	var badge_lbl := _bubble.get_node_or_null("BubbleRow/TextCol/HeaderRow/OfflineBadge/OfflineText") as Label
	var disc := _bubble.get_node_or_null("BubbleRow/TextCol/RoleDisclaimerLabel") as Label
	var body := _bubble.get_node_or_null("BubbleRow/TextCol/BodyLabel") as Label
	var safety := _bubble.get_node_or_null("BubbleRow/TextCol/SafetyLabel") as Label
	var avatar := _bubble.get_node_or_null("BubbleRow/AvatarFrame/AvatarRect") as TextureRect
	if name_lbl != null:
		name_lbl.text = pname
	if badge != null and badge_lbl != null:
		badge.visible = true
		badge_lbl.text = "离线讲解" if is_offline else "在线讲解"
		badge.add_theme_stylebox_override("panel", UIKit.make_style("pill_neutral" if is_offline else "pill_accent", tk))
		badge_lbl.add_theme_color_override("font_color", tk["ink_muted"] if is_offline else tk["accent"])
	if disc != null:
		disc.text = disclaimer
	if body != null:
		body.text = text
	if safety != null:
		safety.visible = (safety_note != "")
		safety.text = safety_note
	if avatar != null:
		avatar.texture = _avatar_texture(pid, tk)
	_reveal_bubble()


func _apply_target(target_id: String) -> void:
	_current_target = target_id
	var entry: Dictionary = _resolve_entry(target_id)
	var pid: String = String(entry.get("persona_id", "von_neumann"))
	var persona: Dictionary = _resolve_persona(pid)
	persona["safety_note"] = String(entry.get("safety_note", ""))
	var title: String = String(entry.get("title", target_id))
	var offline_text: String = String(entry.get("offline_text", ""))
	var display_text: String = "%s：%s" % [title, offline_text] if title != "" else offline_text
	show_content(persona, display_text, true)
	target_changed.emit(target_id)

	var ds: Node = get_node_or_null("/root/DeepSeekClient")
	if ds != null and ds.has_method("request_target_explain"):
		_pending_request_id = String(ds.call("request_target_explain", target_id, ""))


func _on_deepseek_response(request_id: String, result: Dictionary) -> void:
	if not _open or request_id != _pending_request_id or request_id == "":
		return
	var text: String = String(result.get("text", ""))
	if text == "":
		return
	var source: String = String(result.get("source", "offline_fallback"))
	var entry: Dictionary = _resolve_entry(_current_target)
	var persona: Dictionary = _resolve_persona(String(entry.get("persona_id", "von_neumann")))
	persona["disclaimer"] = String(result.get("disclaimer", persona.get("disclaimer", "AI 扮演的历史人物，非真实言论")))
	persona["safety_note"] = String(entry.get("safety_note", ""))
	show_content(persona, text, source != "online")


func _resolve_entry(target_id: String) -> Dictionary:
	if _explanations_cache.has(target_id):
		return (_explanations_cache[target_id] as Dictionary).duplicate(true)
	if BUILTIN_ENTRIES.has(target_id):
		return (BUILTIN_ENTRIES[target_id] as Dictionary).duplicate(true)
	var fallback_key := "hw.overview"
	if target_id.begins_with("sw."):
		fallback_key = "sw.overview"
	elif target_id.begins_with("cd."):
		fallback_key = "cd.overview"
	if _explanations_cache.has(fallback_key):
		return (_explanations_cache[fallback_key] as Dictionary).duplicate(true)
	return (BUILTIN_ENTRIES[fallback_key] as Dictionary).duplicate(true)


func _resolve_persona(persona_id: String) -> Dictionary:
	if _personas_cache.has(persona_id):
		return (_personas_cache[persona_id] as Dictionary).duplicate(true)
	if BUILTIN_PERSONAS.has(persona_id):
		return (BUILTIN_PERSONAS[persona_id] as Dictionary).duplicate(true)
	return (BUILTIN_PERSONAS["von_neumann"] as Dictionary).duplicate(true)


func _reveal_bubble() -> void:
	if _bubble == null:
		return
	var was_visible: bool = _bubble.visible
	_bubble.visible = true
	if was_visible or not is_inside_tree():
		_bubble.modulate.a = 1.0
		return
	var dur: float = ThemeManager.motion_duration(0.16)
	if _tween != null and _tween.is_valid() and _tween.is_running():
		_tween.kill()
	if dur <= 0.0:
		_bubble.modulate.a = 1.0
	else:
		_bubble.modulate.a = 0.0
		_tween = create_tween()
		_tween.tween_property(_bubble, "modulate:a", 1.0, dur)


func _avatar_texture(persona_id: String, tk: Dictionary) -> Texture2D:
	var key := "%s_%s" % [persona_id, ThemeManager.get_theme_id()]
	if _avatar_cache.has(key):
		return _avatar_cache[key] as Texture2D
	var sz := 56
	var img := Image.create(sz, sz, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	var coat: Color = tk["accent"] as Color
	if persona_id == "os_guide":
		coat = tk["success"] as Color
	elif persona_id == "ada_guide":
		coat = tk["warning"] as Color
	var skin := Color("#F3D2B3")
	var hair: Color = tk["ink"] as Color
	var center := Vector2(28.0, 24.0)
	for y in sz:
		for x in sz:
			var p := Vector2(x + 0.5, y + 0.5)
			var d_head: float = p.distance_to(center)
			var d_body: float = Vector2((p.x - 28.0) * 0.72, p.y - 52.0).length()
			if d_body < 16.0 and p.y >= 37.0:
				img.set_pixel(x, y, coat)
			elif d_head < 14.0:
				if p.y < 18.0:
					img.set_pixel(x, y, hair)
				else:
					img.set_pixel(x, y, skin)
	# 眼睛点缀
	for ey in [24, 25]:
		for ex in [23, 24, 32, 33]:
			img.set_pixel(ex, ey, hair)
	var tex := ImageTexture.create_from_image(img)
	_avatar_cache[key] = tex
	return tex
