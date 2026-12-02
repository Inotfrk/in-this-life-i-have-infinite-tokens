extends Node
## 全局存档：小 JSON，落在 user://state/<key>.json。
## 网页版用 localStorage，这里换成文件；写失败不抛异常，只返回 false（headless 下也安全）。

const DIR := "user://state"

func _ready() -> void:
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(DIR))

func _path(key: String) -> String:
	return "%s/%s.json" % [DIR, key]

func load_json(key: String, default_value = null) -> Variant:
	var p := _path(key)
	if not FileAccess.file_exists(p):
		return default_value
	var f := FileAccess.open(p, FileAccess.READ)
	if f == null:
		return default_value
	var text := f.get_as_text()
	f.close()
	var parsed = JSON.parse_string(text)
	if parsed == null:
		return default_value
	return parsed

func save_json(key: String, value) -> bool:
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(DIR))
	var f := FileAccess.open(_path(key), FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(value, "\t"))
	f.close()
	return true

func erase(key: String) -> void:
	var p := _path(key)
	if FileAccess.file_exists(p):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(p))
