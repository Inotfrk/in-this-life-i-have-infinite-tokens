extends SceneTree

var _failures: int = 0


func _check(cond: bool, msg: String) -> void:
	if not cond:
		_failures += 1
		printerr("FAIL: " + msg)


func _initialize() -> void:
	await process_frame
	var store: Node = root.get_node("AppStore")
	var router: Node = root.get_node("AppRouter")
	var tm: Node = root.get_node("ThemeManager")
	var audio: Node = root.get_node("AudioManager")
	store.use_memory_backend(true)
	store.reset_all()
	tm.set_reduce_motion(true)
	tm.set_theme_id("day")
	audio.set_muted(true)

	await _test_home(router, tm)
	await _test_workspace_shell(store, router, tm, audio)
	await _test_safe_area_keyboard()

	if _failures == 0:
		print("PASS test_ui_shell")
		quit(0)
	else:
		printerr("FAILED test_ui_shell count=%d" % _failures)
		quit(1)


func _check_buttons_accessible(node: Node, scope: String) -> void:
	if node is BaseButton:
		var b := node as BaseButton
		var ms: Vector2 = b.custom_minimum_size
		_check(ms.x >= 44.0 and ms.y >= 44.0, "%s button %s min_size=%s >= (44,44)" % [scope, b.name, str(ms)])
		_check(b.focus_mode == Control.FOCUS_ALL, "%s button %s focus_mode=FOCUS_ALL" % [scope, b.name])
	for ch in node.get_children():
		_check_buttons_accessible(ch, scope)


func _test_home(router: Node, tm: Node) -> void:
	var home_scene := load("res://scenes/app/home.tscn") as PackedScene
	_check(home_scene != null, "home.tscn loads")
	var home: Control = home_scene.instantiate() as Control
	root.add_child(home)
	await process_frame
	await process_frame
	await process_frame
	_check_buttons_accessible(home, "Home")

	var content := "SafeAreaRoot/Layout/ContentScroll/ContentMargin/ContentColumn/"
	var sidebar := "SafeAreaRoot/Layout/Sidebar/SidebarContent/"
	var soft := home.get_node(content + "CoursePanel/Courses/CardSoft") as Button
	var hard := home.get_node(content + "CoursePanel/Courses/CardHard") as Button
	var code := home.get_node(content + "CoursePanel/Courses/CardCode") as Button
	_check(soft != null and hard != null and code != null, "3 module cards exist")
	_check(soft.size.x >= 120.0 and soft.size.y >= 104.0, "course row preserves accessible touch area")
	_check(is_equal_approx(soft.size.x, hard.size.x), "course rows equal width")
	_check(soft.get_global_rect().end.y <= hard.global_position.y, "software above hardware")
	_check(hard.get_global_rect().end.y <= code.global_position.y, "hardware above programming")
	_check(code.get_global_rect().end.x <= home.size.x, "course rows fit viewport")
	_check((home.get_node(sidebar + "Brand/BrandCol/BrandTitle") as Label).text == "原点工坊", "reference brand displayed")

	var about_btn := home.get_node(sidebar + "Footer/AboutBtn") as Button
	var about_modal := home.get_node("DisclaimerModal") as Control
	_check(not about_modal.visible, "disclaimer modal initially hidden")
	about_btn.pressed.emit()
	_check(about_modal.visible, "disclaimer modal opens without gating (PR-11)")
	(about_modal.get_node("Center/AboutCard/AboutVBox/OkBtn") as Button).pressed.emit()
	_check(not about_modal.visible, "about dialog closes")

	var settings := home.get_node("SettingsModal")
	(home.get_node(sidebar + "Footer/SettingsBtn") as Button).pressed.emit()
	_check(settings.visible, "sidebar settings opens")
	(settings.get_node("Center/ModalCard/CardVBox/Scroll/Sections/ThemeRow/NightBtn") as Button).pressed.emit()
	_check(tm.get_theme_id() == "night", "settings switches home to night")
	_check((home.get_node("Background") as ColorRect).color == tm.color("home_bg"), "home follows theme tokens")
	tm.set_theme_id("day")
	settings.close_modal()
	var store: Node = root.get_node("AppStore")
	var chip := home.get_node(content + "Header/AiStatusChip") as Button
	var status := chip.get_node("Pad/Row/Caption") as Label
	_check(status.text == "离线就绪", "offline status matches reference")
	_check(status.size.x >= status.get_minimum_size().x, "status caption does not wrap")
	var settings_caption := home.get_node(sidebar + "Footer/SettingsBtn/Pad/Row/Caption") as Label
	_check(settings_caption.size.x >= settings_caption.get_minimum_size().x, "sidebar caption does not wrap")
	if DisplayServer.get_name() in ["Windows", "macOS", "X11", "Wayland"] and DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_WINDOWED:
		_check(is_zero_approx((home.get_node("SafeAreaRoot/Layout/Sidebar") as Control).global_position.x), "desktop sidebar flush with window edge")
	store.set_setting("ai_mode", "online")
	_check(status.text == "在线可用", "online setting updates status")
	store.set_setting("ai_enabled", false)
	_check(status.text == "助教已关闭", "disabled setting updates status")
	store.set_setting("ai_enabled", true)
	store.set_setting("ai_mode", "offline_only")
	chip.pressed.emit()
	_check(settings.visible, "status chip still opens settings")
	settings.close_modal()
	# 窄屏转为顶部品牌栏，课程与底部导航不得水平溢出。
	home.size = Vector2(390, 844)
	for i in range(4):
		await process_frame
	_check((home.get_node("SafeAreaRoot/Layout") as BoxContainer).vertical, "narrow layout stacks sidebar above content")
	_check(code.get_global_rect().end.x <= home.size.x, "narrow course row stays in viewport")
	_check(about_btn.get_global_rect().end.x <= home.size.x, "narrow about button stays in viewport")
	_check(code.get_global_rect().end.y <= home.size.y, "narrow three courses remain visible")
	home.size = Vector2(1024, 768)
	for i in range(4):
		await process_frame
	_check(not (home.get_node("SafeAreaRoot/Layout") as BoxContainer).vertical, "wide layout restores sidebar")

	# 测路由进入硬件模块（在移除前先测试，防止触发真实场景切换干扰后续）
	router.go_home()
	hard.pressed.emit()
	_check(router.current_module() == "hardware", "clicking CardHard opens hardware route")

	home.queue_free()
	await process_frame


func _test_workspace_shell(store: Node, router: Node, tm: Node, audio: Node) -> void:
	router.open_module("hardware")
	var shell_scene := load("res://scenes/app/workspace_shell.tscn") as PackedScene
	_check(shell_scene != null, "workspace_shell.tscn loads")
	var shell: Control = shell_scene.instantiate() as Control
	root.add_child(shell)
	await process_frame
	_check_buttons_accessible(shell, "WorkspaceShell")

	# BreadcrumbBar
	router.push_subpage("builder", "装机工坊")
	var crumbs: Array[Dictionary] = router.get_breadcrumbs()
	_check(crumbs.size() == 2, "breadcrumbs pushed to depth 2")
	var crumb_bar := shell.get_node("SafeAreaRoot/RootColumn/TopBar/BreadcrumbBar")
	_check(crumb_bar.get_node_or_null("Crumb_1") != null, "Crumb_1 rendered")

	# RailPanel collapse & persistence
	var rail := shell.get_node("SafeAreaRoot/RootColumn/MiddleRow/RailPanel")
	var items: Array[Dictionary] = [
		{"id": "HW-B1", "num": "1", "label": "认设备", "important": false},
		{"id": "HW-B2", "num": "2", "label": "认线材", "important": false},
		{"id": "HW-05", "num": "5", "label": "标签", "toggle": true, "on": true, "important": true},
		{"id": "HW-07", "num": "7", "label": "爆炸图", "toggle": true, "on": false, "important": true},
	]
	shell.set_rail_items(items, "HW-B1")
	_check(rail.get_visible_item_count() == 4, "expanded rail shows all 4 items")
	shell.set_rail_collapsed(true, false)
	_check(is_equal_approx(rail.custom_minimum_size.x, 48.0), "collapsed rail width == 48")
	_check(rail.get_visible_item_count() == 2, "collapsed rail keeps only important items (5, 7)")
	_check(bool(store.get_setting("rail_collapsed", false)), "rail_collapsed saved in AppStore")
	shell.set_rail_collapsed(false, false)
	_check(is_equal_approx(rail.custom_minimum_size.x, 76.0), "expanded rail width == 76")

	# HintBulbBtn only emits signal, never alters progress
	var hint_seen := {"count": 0}
	shell.hint_requested.connect(func() -> void: hint_seen["count"] += 1)
	var bulb := rail.get_node("RailVBox/HintBulbBtn") as Button
	bulb.pressed.emit()
	_check(hint_seen["count"] == 1, "hint_requested emitted once")
	_check(not store.is_completed("hardware", "HW-B1"), "hint never alters completion state")

	# PartsTray 6 slots + pagination
	var tray := shell.get_node("SafeAreaRoot/RootColumn/TrayBar/PartsTray")
	var parts: Array[Dictionary] = []
	for i in range(8):
		parts.append({"id": "part_%d" % i, "name": "配件%d" % i})
	shell.set_tray_items(parts, "part_1")
	_check(tray.get_visible_slot_count() == 6, "PartsTray always renders 6 visible slots")
	_check(tray.get_page_count() == 2, "8 items produce 2 pages")
	tray.next_page()
	_check(tray.get_page() == 1, "next_page switches to page 1")
	tray.prev_page()
	_check(tray.get_page() == 0, "prev_page switches back to page 0")

	var slot_hit := {"id": ""}
	shell.tray_slot_selected.connect(func(_idx: int, data: Dictionary) -> void: slot_hit["id"] = String(data.get("id", "")))
	var slot0 := tray.get_node("SlotsRow").get_child(0) as Button
	slot0.pressed.emit()
	_check(slot_hit["id"] == "part_0", "tray_slot_selected emits selected item")

	# HatchedProgress scrubbable
	var prog := shell.get_node("SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/BottomOverlay/HatchedProgress")
	var scrub_val := {"v": -1.0}
	shell.progress_scrubbed.connect(func(nv: float) -> void: scrub_val["v"] = nv)
	shell.set_progress(0.25, "提示", "硬件 · 工坊", false)
	prog.scrub_to(80.0)
	_check(scrub_val["v"] < 0.0, "non-scrubbable progress ignores scrub_to")
	shell.set_progress(0.25, "拖动看爆炸图", "硬件 · 工坊", true)
	prog.size = Vector2(200, 26)
	prog.scrub_to(100.0)
	_check(is_equal_approx(scrub_val["v"], 0.5), "scrubbable progress emits normalized value")

	# NarratorLayer bidirectional & non-blocking
	var nl := shell.get_node("SafeAreaRoot/RootColumn/MiddleRow/StageOverlay/NarratorLayer")
	_check(nl.mouse_filter == Control.MOUSE_FILTER_IGNORE, "NarratorLayer does not block stage pointer")
	_check(not nl.is_open(), "narrator initially closed")
	shell.update_narrator_target("hw.part.cpu")
	_check(not nl.is_open(), "update_narrator_target ignored while closed")
	shell.open_narrator_overview("hardware")
	_check(nl.is_open(), "open_narrator_overview opens narrator")
	shell.update_narrator_target("hw.part.cpu")
	var body_lbl := nl.get_node("NarratorBubble/BubbleRow/TextCol/BodyLabel") as Label
	_check(body_lbl.text.contains("CPU"), "update_narrator_target updates content live")
	shell.hide_narrator()
	_check(not nl.is_open(), "hide_narrator closes narrator")

	# AiChatDrawer
	var drawer := shell.get_node("AiChatDrawer")
	var log := drawer.get_node("DrawerSafeArea/DrawerPanel/DrawerVBox/MessageLog") as RichTextLabel
	_check(not log.bbcode_enabled, "AiChatDrawer RichTextLabel disables BBCode")
	shell.open_ai_drawer("CPU 是什么？")
	_check(drawer.is_open(), "open_ai_drawer opens drawer")
	_check(not paused, "AiChatDrawer never pauses scene tree")
	var send_btn := drawer.get_node("DrawerSafeArea/DrawerPanel/DrawerVBox/InputRow/SendBtn") as Button
	var ai_req := {"txt": ""}
	shell.ai_chat_requested.connect(func(p: String) -> void: ai_req["txt"] = p)
	send_btn.pressed.emit()
	_check(ai_req["txt"] == "CPU 是什么？", "AiChatDrawer submits prompt")
	drawer.close_drawer()
	_check(not drawer.is_open(), "AiChatDrawer closes cleanly")

	# SettingsModal
	var settings := shell.get_node("SettingsModal")
	settings.open_modal()
	_check(settings.visible, "SettingsModal opens")
	var os_ios := settings.get_node("Center/ModalCard/CardVBox/Scroll/Sections/OsRow/OsIosBtn") as Button
	os_ios.pressed.emit()
	_check(String(store.get_setting("os_skin", "")) == "ios", "SettingsModal updates os_skin=ios")
	var night_btn := settings.get_node("Center/ModalCard/CardVBox/Scroll/Sections/ThemeRow/NightBtn") as Button
	night_btn.pressed.emit()
	_check(tm.get_theme_id() == "night", "SettingsModal switches theme to night")
	var en_btn := settings.get_node("Center/ModalCard/CardVBox/Scroll/Sections/LocaleRow/EnBtn") as Button
	en_btn.pressed.emit()
	_check(tm.get_locale() == "en", "SettingsModal switches locale to en")
	var ai_off := settings.get_node("Center/ModalCard/CardVBox/Scroll/Sections/AiToggleRow/AiEnableBtn") as Button
	ai_off.pressed.emit()
	_check(not bool(store.get_setting("ai_enabled", true)), "SettingsModal toggles ai_enabled off")
	var alarm_btn := settings.get_node("Center/ModalCard/CardVBox/Scroll/Sections/AudioRow/AlarmMuteBtn") as Button
	alarm_btn.pressed.emit()
	_check(audio.is_alarm_muted(), "SettingsModal toggles alarm_muted")
	settings.close_modal()
	_check(not settings.visible, "SettingsModal closes")

	shell.queue_free()
	await process_frame


func _test_safe_area_keyboard() -> void:
	var SafeScript := load("res://scripts/ui/safe_area_root.gd") as GDScript
	var sr := SafeScript.new() as MarginContainer
	sr.avoid_virtual_keyboard = true
	root.add_child(sr)
	await process_frame
	var m: Dictionary = sr.apply_insets(Rect2i(44, 0, 1192, 734), Vector2i(1280, 768), 300)
	_check(int(m["left"]) >= 30, "SafeAreaRoot scales left inset from notch")
	_check(int(m["bottom"]) >= 280, "SafeAreaRoot applies virtual keyboard inset")
	sr.queue_free()
	await process_frame
