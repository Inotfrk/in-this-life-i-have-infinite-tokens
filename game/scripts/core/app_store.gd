extends Node
## 全局状态持久化（autoload AppStore，不写 class_name）。
## 落盘 user://state/app_state.json；损坏 JSON 备份后回退默认快照。

signal state_changed(section: String, value: Variant)

const SCHEMA_VERSION := 1
const STATE_DIR := "user://state"
const STATE_PATH := "user://state/app_state.json"

var _memory_only: bool = false
var _state: Dictionary = {}
var _loaded: bool = false


func _ready() -> void:
	load_state()


func use_memory_backend(enabled: bool) -> void:
	_memory_only = enabled
	_state = _default_state()
	_loaded = true


static func _default_state() -> Dictionary:
	return {
		"schema_version": SCHEMA_VERSION,
		"settings": {
			"theme": "day",
			"os_skin": "",
			"locale": "zh",
			"rail_collapsed": false,
			"labels_enabled": true,
			"error_ring_enabled": true,
			"ai_enabled": true,
			"ai_mode": "offline_only",
			"ai_daily_limit": 40,
			"muted": false,
			"alarm_muted": false,
			"reduce_motion": false,
		},
		"progress": {
			"hardware": {"HW-B1": false, "HW-B2": false, "HW-B3": false, "HW-B4": false},
			"software": {"SW-01": false, "SW-02": false, "SW-03": false, "SW-04": false, "SW-05": false, "SW-06": false},
			"pseudocode": {"CD-LAB-1": false, "CD-LAB-2": false},
		},
		"ai_usage": {"date_iso": "", "daily_count": 0},
	}


func _migrate(data: Dictionary) -> Dictionary:
	var out: Dictionary = _default_state()
	for key in data.keys():
		if key == "settings" or key == "progress" or key == "ai_usage":
			if typeof(data[key]) == TYPE_DICTIONARY:
				if key == "progress":
					for mod in data[key].keys():
						if typeof(data[key][mod]) == TYPE_DICTIONARY:
							var base: Dictionary = out["progress"].get(mod, {})
							for lid in data[key][mod].keys():
								base[lid] = data[key][mod][lid]
							out["progress"][mod] = base
				else:
					for k in data[key].keys():
						out[key][k] = data[key][k]
		elif key != "schema_version":
			out[key] = data[key]
	out["schema_version"] = SCHEMA_VERSION
	return out


func load_state() -> Dictionary:
	if _memory_only:
		if _state.is_empty():
			_state = _default_state()
		_loaded = true
		return _state.duplicate(true)
	_state = _default_state()
	if FileAccess.file_exists(STATE_PATH):
		var f := FileAccess.open(STATE_PATH, FileAccess.READ)
		var text: String = f.get_as_text() if f != null else ""
		if f != null:
			f.close()
		var parsed: Variant = JSON.parse_string(text)
		if typeof(parsed) == TYPE_DICTIONARY:
			var version: int = int(parsed.get("schema_version", 0))
			if version < SCHEMA_VERSION:
				_state = _migrate(parsed)
			else:
				_state = _migrate(parsed) if version == SCHEMA_VERSION else parsed
		else:
			_backup_corrupt()
	_loaded = true
	return _state.duplicate(true)


func _backup_corrupt() -> void:
	var bak := "%s.corrupt-%d.bak" % [STATE_PATH, int(Time.get_unix_time_from_system())]
	DirAccess.copy_absolute(ProjectSettings.globalize_path(STATE_PATH), ProjectSettings.globalize_path(bak))
	push_warning("AppStore: corrupt state backed up to " + bak)


func save_state() -> bool:
	if _memory_only:
		return true
	if DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(STATE_DIR)) != OK:
		return false
	var f := FileAccess.open(STATE_PATH, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(_state, "\t"))
	f.close()
	return true


func _ensure() -> void:
	if not _loaded:
		load_state()


func get_section(section: String, fallback: Dictionary = {}) -> Dictionary:
	_ensure()
	var v: Variant = _state.get(section, null)
	if typeof(v) == TYPE_DICTIONARY:
		return (v as Dictionary).duplicate(true)
	return fallback.duplicate(true)


func set_section(section: String, value: Dictionary) -> bool:
	_ensure()
	if section == "" or section == "schema_version":
		return false
	_state[section] = value.duplicate(true)
	var ok := save_state()
	state_changed.emit(section, value)
	return ok


func get_setting(key: String, default_val: Variant = null) -> Variant:
	_ensure()
	return (_state.get("settings", {}) as Dictionary).get(key, default_val)


func set_setting(key: String, value: Variant) -> bool:
	_ensure()
	var s: Dictionary = _state.get("settings", {})
	s[key] = value
	_state["settings"] = s
	var ok := save_state()
	state_changed.emit("settings", s.duplicate(true))
	return ok


func record_completion(module_id: String, lesson_id: String, evidence: Dictionary) -> bool:
	_ensure()
	if module_id == "" or lesson_id == "":
		return false
	var p: Dictionary = _state.get("progress", {})
	var m: Dictionary = p.get(module_id, {})
	m[lesson_id] = true
	p[module_id] = m
	_state["progress"] = p
	var ev: Dictionary = _state.get("evidence", {})
	ev["%s/%s" % [module_id, lesson_id]] = evidence.duplicate(true)
	_state["evidence"] = ev
	var ok := save_state()
	state_changed.emit("progress", p.duplicate(true))
	return ok


func is_completed(module_id: String, lesson_id: String) -> bool:
	_ensure()
	var m: Variant = (_state.get("progress", {}) as Dictionary).get(module_id, {})
	return typeof(m) == TYPE_DICTIONARY and bool((m as Dictionary).get(lesson_id, false))


func reset_module_progress(module_id: String) -> bool:
	_ensure()
	var p: Dictionary = _state.get("progress", {})
	if not p.has(module_id):
		return false
	var m: Dictionary = p[module_id]
	for lid in m.keys():
		m[lid] = false
	p[module_id] = m
	var ev: Dictionary = _state.get("evidence", {})
	for k in ev.keys():
		if String(k).begins_with(module_id + "/"):
			ev.erase(k)
	_state["evidence"] = ev
	var ok := save_state()
	state_changed.emit("progress", p.duplicate(true))
	return ok


func reset_all() -> bool:
	_ensure()
	_state = _default_state()
	var ok := save_state()
	state_changed.emit("all", _state.duplicate(true))
	return ok