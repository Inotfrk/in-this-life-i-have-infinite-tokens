extends SceneTree
## Run: godot --headless --path game --import  then  godot --headless --path game -s res://tests/test_theme_audio.gd

const ThemeScript := preload("res://scripts/core/theme_manager.gd")
const AudioScript := preload("res://scripts/core/audio_manager.gd")
const UIKitScript := preload("res://scripts/core/ui_kit.gd")

const REQUIRED := ["bg", "surface", "surface_alt", "ink", "ink_muted", "outline_3d", "accent", "accent_hover",
	"success", "warning", "danger", "select_ring", "disabled_bg", "disabled_ink", "shadow_hard"]

var _fails: int = 0


func _check(cond: bool, msg: String) -> void:
	if cond:
		print("  ok   ", msg)
	else:
		_fails += 1
		printerr("  FAIL ", msg)


func _init() -> void:
	var tm: Node = ThemeScript.new()
	var am: Node = AudioScript.new()
	var tokens_all: Dictionary = ThemeScript.TOKENS

	# --- tokens
	for theme_id in ["day", "night"]:
		var t: Dictionary = tokens_all[theme_id]
		for k in REQUIRED:
			_check(t.has(k), "%s has token %s" % [theme_id, k])
	var day: Dictionary = tokens_all["day"]
	var night: Dictionary = tokens_all["night"]
	_check((day["bg"] as Color).to_html(false).to_upper() == "FAF5E8", "day bg")
	_check((day["surface"] as Color).to_html(false).to_upper() == "FFFDF7", "day surface")
	_check((day["ink"] as Color).to_html(false).to_upper() == "2A2721", "day ink")
	_check((night["bg"] as Color).to_html(false).to_upper() == "1C1F26", "night bg")
	_check((night["surface"] as Color).to_html(false).to_upper() == "252A34", "night surface")
	_check((night["ink"] as Color).to_html(false).to_upper() == "DCE1EA", "night ink")
	for k in night.keys():
		var c: Color = night[k] as Color
		var hex: String = c.to_html(false).to_upper()
		_check(hex != "000000" and hex != "FFFFFF", "night %s not pure black/white" % k)

	# --- ThemeManager API (standalone, not in tree)
	_check(tm.call("get_theme_id") == "day", "default theme day")
	tm.call("toggle_theme")
	_check(tm.call("get_theme_id") == "night", "toggle -> night")
	_check((tm.call("color", "bg") as Color) == (night["bg"] as Color), "color() follows theme")
	tm.call("set_theme_id", "day")
	_check(tm.call("get_theme_id") == "day", "set_theme_id day")
	tm.call("set_reduce_motion", true)
	_check(tm.call("is_reduce_motion") == true, "reduce motion on")
	_check(is_zero_approx(float(tm.call("motion_duration", 0.2))), "reduce motion zeroes duration")
	tm.call("set_locale", "en")
	_check(tm.call("get_locale") == "en", "locale en")

	# --- Audio
	_check(float(AudioScript.MAX_ALARM_DB) <= -10.0, "MAX_ALARM_DB <= -10")
	_check(float(AudioScript.ALARM_PEAK_DB) <= float(AudioScript.MAX_ALARM_DB), "alarm peak under cap")
	am.call("_build_streams")
	var alarm_wav: AudioStreamWAV = am.call("get_stream", "alarm") as AudioStreamWAV
	_check(alarm_wav != null and alarm_wav.mix_rate == 22050, "alarm wav 22050Hz")
	var peak := 0
	var d: PackedByteArray = alarm_wav.data
	for i in range(0, d.size() - 1, 2):
		var v: int = d[i] | (d[i + 1] << 8)
		if v >= 32768:
			v -= 65536
		peak = maxi(peak, absi(v))
	var peak_db: float = 20.0 * log(float(peak) / 32767.0) / log(10.0)
	_check(peak_db <= -10.0, "alarm sample peak %.2f dB <= -10" % peak_db)
	am.call("play_click")
	_check(am.call("get_last_played_event") == "click", "click event recorded")
	am.call("set_alarm_muted", true)
	am.set("_last_event", "")
	am.call("play_alarm")
	_check(am.call("get_last_played_event") == "", "alarm_muted emits no event")
	am.call("set_alarm_muted", false)
	am.call("set_muted", true)
	am.call("play_alarm")
	_check(am.call("get_last_played_event") == "", "muted emits no event")
	am.call("set_muted", false)
	am.call("play_alarm")
	_check(am.call("get_last_played_event") == "alarm", "alarm plays when unmuted")
	for ev in ["success", "flip"]:
		_check(am.call("get_stream", ev) != null, "stream " + ev)

	# --- UIKit
	var b: Button = UIKitScript.make_button("x", Vector2(20, 20))
	_check(b.custom_minimum_size >= Vector2(44, 44), "button lifted to >=44x44")
	var big: Button = UIKitScript.make_button("y", Vector2(120, 60))
	_check(big.custom_minimum_size == Vector2(120, 60), "large button keeps size")
	for kind in ["card", "panel", "surface", "glass", "flat", "input", "input_focus", "tooltip", "progress_bg",
			"progress_fill", "button_normal", "button_hover", "button_pressed", "button_disabled", "button_focus",
			"primary_normal", "ghost_hover", "danger_normal", "pill_success", "badge", "divider"]:
		var sb: StyleBox = UIKitScript.make_style(kind, day)
		_check(sb != null, "style " + kind)
	var card_sb: StyleBoxFlat = UIKitScript.make_style("card", day) as StyleBoxFlat
	_check(card_sb.corner_radius_top_left >= 12 and card_sb.corner_radius_top_left <= 16, "card radius 12-16")
	var focus_sb: StyleBoxFlat = UIKitScript.make_style("button_focus", day) as StyleBoxFlat
	_check(focus_sb.border_color == (day["accent"] as Color), "focus ring uses accent")
	var card: PanelContainer = UIKitScript.make_card("Title", "Sub", day)
	_check(card.get_node_or_null("Content/Title") != null and card.get_node_or_null("Content/Subtitle") != null, "card title+subtitle")
	var pill: PanelContainer = UIKitScript.make_pill("ok", "success", night)
	_check(pill.get_child_count() == 1, "pill built")
	var badge: PanelContainer = UIKitScript.make_icon_badge("check", "success", night)
	_check(badge.custom_minimum_size >= Vector2(44, 44), "icon badge >=44")
	_check(UIKitScript.make_divider(day) != null, "divider")

	b.free()
	big.free()
	card.free()
	pill.free()
	badge.free()
	tm.free()
	am.free()

	print("test_theme_audio: %s (%d failures)" % ["PASS" if _fails == 0 else "FAIL", _fails])
	quit(1 if _fails > 0 else 0)
