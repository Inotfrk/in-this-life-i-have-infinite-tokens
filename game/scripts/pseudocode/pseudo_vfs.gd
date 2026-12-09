class_name PseudoVfs
extends RefCounted
## 沙盒双根虚拟文件系统（CD-02 / CD-07 / CD-09）：
## - "workspace"（我的工作区）：user://pseudocode_workspace/manifest.json，自由建目录与 .psc/.txt 文件
## - "learn"（伪代码学习）：合并只读 res://data/pseudocode_lessons.json 与课旁自建 .psc（user://pseudocode_learn_notes/manifest.json）

const Lexer := preload("res://scripts/pseudocode/pseudo_lexer.gd")
const Interpreter := preload("res://scripts/pseudocode/pseudo_interpreter.gd")

const MAX_FILE_BYTES := 65536
const MAX_WORKSPACE_FILES := 30
const MAX_LEARN_USER_FILES_PER_CHAPTER := 10
const MAX_FOLDER_DEPTH := 6

const WORKSPACE_DIR := "user://pseudocode_workspace"
const WORKSPACE_MANIFEST_PATH := WORKSPACE_DIR + "/manifest.json"
const LEARN_NOTES_DIR := "user://pseudocode_learn_notes"
const LEARN_NOTES_MANIFEST_PATH := LEARN_NOTES_DIR + "/manifest.json"
const LESSONS_DATA_PATH := "res://data/pseudocode_lessons.json"

const DEFAULT_WORKSPACE_FOLDERS: Array[String] = ["examples"]
const DEFAULT_WORKSPACE_FILES := {
	"playground.psc": "// 自由练习区（Cambridge IGCSE 0478 规范）\nDECLARE userName : STRING\nDECLARE score : INTEGER\nuserName <- \"小机灵\"\nscore <- 10 + 5\nOUTPUT \"你好，\", userName\nOUTPUT \"当前得分：\", score\n",
	"notes.txt": "PC Coach 伪代码工作区笔记\n- 直接使用键盘输入 <-、<>、<=、>=、:、\" 等符号（词法器亦兼容粘贴的 ←）\n- 使用 // 编写行注释\n- 可在我的工作区自由建立文件夹、.psc 源码与 .txt 数据文件\n",
	"examples/hello.psc": "// 示例：FOR 循环累加与 IF 条件分支\nDECLARE i : INTEGER\nDECLARE total : INTEGER\ntotal <- 0\nFOR i <- 1 TO 5\n    total <- total + i\nNEXT i\nIF total >= 15 THEN\n    OUTPUT \"1 到 5 的累加和 = \", total\nELSE\n    OUTPUT \"计算异常\"\nENDIF\n",
	"examples/scores.txt": "Alice,92\nBob,85\nCharlie,96\n",
}

const ILLEGAL_CHARS := ["\\", ":", "*", "?", "\"", "<", ">", "|"]

var _memory_only: bool = false
var _loaded: bool = false
var _mem_workspace_json: String = ""
var _mem_learn_json: String = ""
var _manifest_revisions: Dictionary = {}
var _manifest_errors: Dictionary = {}

var _ws_folders: Array[String] = []
var _ws_files: Dictionary = {}

var _learn_chapters: Array[Dictionary] = []
var _learn_chapter_ids: Array[String] = []
var _learn_lessons_by_path: Dictionary = {}
var _learn_examples_by_path: Dictionary = {}
var _learn_companion_to_lesson: Dictionary = {}
var _learn_user_files: Dictionary = {}
var _reference_cards: Dictionary = {}


func _init() -> void:
	_load_builtin_lessons()
	_reset_workspace_memory()


func use_memory_only(enabled: bool) -> void:
	_memory_only = enabled


func load_all() -> void:
	_load_builtin_lessons()
	_load_workspace_manifest()
	_load_learn_notes_manifest()
	_loaded = true


func _commit_workspace(files: Dictionary, folders: Array[String], result: Dictionary) -> Dictionary:
	var saved := _store_manifest(WORKSPACE_MANIFEST_PATH, {
		"schema_version": 1,
		"folders": folders,
		"files": files,
	})
	if not bool(saved["ok"]):
		return saved
	_ws_files = files
	_ws_folders = folders
	return result


func _commit_learn_notes(files: Dictionary, result: Dictionary) -> Dictionary:
	var saved := _store_manifest(LEARN_NOTES_MANIFEST_PATH, {
		"schema_version": 1,
		"files": files,
	})
	if not bool(saved["ok"]):
		return saved
	_learn_user_files = files
	return result


func _store_manifest(path: String, document: Dictionary) -> Dictionary:
	var json := JSON.stringify(document, "\t")
	if _memory_only:
		if path == WORKSPACE_MANIFEST_PATH:
			_mem_workspace_json = json
		else:
			_mem_learn_json = json
		return {"ok": true}

	if _manifest_errors.has(path):
		return _manifest_errors[path]
	var current := _read_manifest_text(path)
	if not bool(current["ok"]):
		return current
	if current["revision"] != _manifest_revisions.get(path, ""):
		return _err_op(
			"文件清单被另一工作区修改；请重新打开工作区后再保存。",
			"The file list changed in another workspace. Reopen this workspace before saving."
		)

	var err := DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	if err != OK:
		return _manifest_io_error(err)

	# Write beside the destination so a failed write never truncates the saved manifest.
	var temporary := "%s.%d.%d.tmp" % [path, OS.get_process_id(), get_instance_id()]
	var file := FileAccess.open(temporary, FileAccess.WRITE)
	if file == null:
		return _manifest_io_error(FileAccess.get_open_error())
	if not file.store_string(json):
		err = ERR_FILE_CANT_WRITE
	else:
		file.flush()
		err = file.get_error()
	file.close()
	if err == OK:
		err = DirAccess.rename_absolute(temporary, path)
	if err != OK:
		DirAccess.remove_absolute(temporary)
		return _manifest_io_error(err)
	_manifest_revisions[path] = json.sha256_text()
	return {"ok": true}


func _read_manifest_text(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {"ok": true, "text": "", "revision": ""}
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null:
		return _manifest_io_error(FileAccess.get_open_error())
	var raw := file.get_as_text()
	file.close()
	return {"ok": true, "text": raw, "revision": raw.sha256_text()}


func _manifest_io_error(err: Error) -> Dictionary:
	var detail := error_string(err)
	return _err_op("无法读写伪代码文件清单：%s" % detail, "Could not read or save the pseudocode file list: %s" % detail)


func get_tree(root_id: String) -> Dictionary:
	_ensure_loaded()
	if root_id == "workspace":
		return _build_workspace_tree()
	if root_id == "learn":
		return _build_learn_tree()
	return {
		"path": "",
		"name": "",
		"kind": "folder",
		"readonly": true,
		"children": [],
	}


func read_file(root_id: String, rel_path: String) -> Dictionary:
	_ensure_loaded()
	if root_id != "workspace" and root_id != "learn":
		return _err_read("未知根目录：%s" % root_id)
	var pcheck: Dictionary = _sanitize_rel_path(rel_path, false)
	if not bool(pcheck["ok"]):
		return _err_read(String(pcheck["error"]))
	var clean_path: String = String(pcheck["path"])

	if root_id == "workspace":
		if not _ws_files.has(clean_path):
			return _err_read("文件不存在：%s" % clean_path)
		var content: String = String(_ws_files[clean_path])
		var kind: String = "data" if clean_path.ends_with(".txt") else "code"
		return {
			"ok": true,
			"content": content,
			"readonly": false,
			"meta": {
				"root": "workspace",
				"path": clean_path,
				"kind": kind,
				"bytes": content.to_utf8_buffer().size(),
			},
			"error": "",
		}

	# root_id == "learn"
	if _learn_lessons_by_path.has(clean_path):
		var lesson: Dictionary = (_learn_lessons_by_path[clean_path] as Dictionary).duplicate(true)
		return {
			"ok": true,
			"content": _format_lesson_preview(lesson),
			"readonly": true,
			"meta": {
				"root": "learn",
				"path": clean_path,
				"kind": ".lesson",
				"chapter_id": String(lesson.get("chapter_id", "")),
				"lesson": lesson,
			},
			"error": "",
		}
	if _learn_examples_by_path.has(clean_path):
		var ex_content: String = String(_learn_examples_by_path[clean_path])
		var ex_chap: String = clean_path.get_base_dir()
		return {
			"ok": true,
			"content": ex_content,
			"readonly": true,
			"meta": {
				"root": "learn",
				"path": clean_path,
				"kind": "code",
				"chapter_id": ex_chap,
				"example": true,
			},
			"error": "",
		}
	if _learn_user_files.has(clean_path):
		var u_content: String = String(_learn_user_files[clean_path])
		var u_chap: String = clean_path.get_base_dir()
		var meta: Dictionary = {
			"root": "learn",
			"path": clean_path,
			"kind": "code",
			"chapter_id": u_chap,
			"bytes": u_content.to_utf8_buffer().size(),
		}
		if _learn_companion_to_lesson.has(clean_path):
			var lpath: String = String(_learn_companion_to_lesson[clean_path])
			meta["lesson_path"] = lpath
			var ldata: Dictionary = _learn_lessons_by_path.get(lpath, {}) as Dictionary
			meta["default_source_hash"] = String(ldata.get("starter_code", "")).sha256_text()
		return {
			"ok": true,
			"content": u_content,
			"readonly": false,
			"meta": meta,
			"error": "",
		}
	return _err_read("学习文件不存在：%s" % clean_path)


func write_file(root_id: String, rel_path: String, content: String) -> Dictionary:
	_ensure_loaded()
	if root_id != "workspace" and root_id != "learn":
		return _err_op("未知根目录：%s" % root_id)
	var pcheck: Dictionary = _sanitize_rel_path(rel_path, false)
	if not bool(pcheck["ok"]):
		return _err_op(String(pcheck["error"]))
	var clean_path: String = String(pcheck["path"])
	if content.to_utf8_buffer().size() > MAX_FILE_BYTES:
		return _err_op("文件大小超过上限（%d 字节）" % MAX_FILE_BYTES)

	if root_id == "workspace":
		if not _ws_files.has(clean_path):
			return _err_op("工作区文件不存在：%s" % clean_path)
		return _put_file(root_id, clean_path, content)

	# root_id == "learn"
	if _learn_lessons_by_path.has(clean_path) or _learn_examples_by_path.has(clean_path):
		return _err_op("只读课程文档与官方示例不可修改：%s" % clean_path)
	if not _learn_user_files.has(clean_path):
		return _err_op("学习练习文件不存在：%s" % clean_path)
	return _put_file(root_id, clean_path, content)


func create_file(root_id: String, parent_dir: String, file_name: String, content: String = "") -> Dictionary:
	_ensure_loaded()
	if root_id != "workspace" and root_id != "learn":
		return _err_op("未知根目录：%s" % root_id)
	var dcheck: Dictionary = _sanitize_rel_path(parent_dir, true)
	if not bool(dcheck["ok"]):
		return _err_op(String(dcheck["error"]))
	var clean_dir: String = String(dcheck["path"])
	var ncheck: Dictionary = _validate_node_name(file_name)
	if not bool(ncheck["ok"]):
		return _err_op(String(ncheck["error"]))
	var clean_name: String = String(ncheck["name"])
	if content.to_utf8_buffer().size() > MAX_FILE_BYTES:
		return _err_op("文件大小超过上限（%d 字节）" % MAX_FILE_BYTES)

	var full_path: String = clean_name if clean_dir == "" else "%s/%s" % [clean_dir, clean_name]

	if root_id == "workspace":
		if not _is_allowed_workspace_file(clean_name):
			return _err_op("工作区仅允许创建 .psc 或 .txt 文件：%s" % clean_name)
		if clean_dir != "" and not _ws_folders.has(clean_dir):
			return _err_op("目标文件夹不存在：%s" % clean_dir)
		if _ws_files.size() >= MAX_WORKSPACE_FILES:
			return _err_op("工作区文件数已达上限（%d 个）" % MAX_WORKSPACE_FILES)
		if _ws_files.has(full_path) or _ws_folders.has(full_path):
			return _err_op("同名文件或文件夹已存在：%s" % full_path)
		return _put_file(root_id, full_path, content)

	# root_id == "learn"
	if clean_dir == "" or not _learn_chapter_ids.has(clean_dir):
		return _err_op("请在有效的学习章节目录下新建练习文件：%s" % clean_dir)
	if not _is_allowed_learn_user_file(clean_name):
		return _err_op("学习目录旁仅允许新建个人 .psc 练习文件（不可使用 .lesson 或 .example.psc）")
	if _count_learn_user_files_in_chapter(clean_dir) >= MAX_LEARN_USER_FILES_PER_CHAPTER:
		return _err_op("当前章节自建练习文件已达上限（%d 个）" % MAX_LEARN_USER_FILES_PER_CHAPTER)
	if _learn_lessons_by_path.has(full_path) or _learn_examples_by_path.has(full_path) or _learn_user_files.has(full_path):
		return _err_op("同名课程或练习文件已存在：%s" % full_path)
	return _put_file(root_id, full_path, content)


func create_folder(root_id: String, parent_dir: String, folder_name: String) -> Dictionary:
	_ensure_loaded()
	if root_id != "workspace":
		return _err_op("仅「我的工作区」支持新建文件夹")
	var dcheck: Dictionary = _sanitize_rel_path(parent_dir, true)
	if not bool(dcheck["ok"]):
		return _err_op(String(dcheck["error"]))
	var clean_dir: String = String(dcheck["path"])
	if clean_dir != "" and not _ws_folders.has(clean_dir):
		return _err_op("父文件夹不存在：%s" % clean_dir)
	var ncheck: Dictionary = _validate_node_name(folder_name)
	if not bool(ncheck["ok"]):
		return _err_op(String(ncheck["error"]))
	var clean_name: String = String(ncheck["name"])
	var full_path: String = clean_name if clean_dir == "" else "%s/%s" % [clean_dir, clean_name]
	if full_path.split("/").size() > MAX_FOLDER_DEPTH:
		return _err_op("文件夹嵌套深度超过上限（%d 层）" % MAX_FOLDER_DEPTH)
	if _ws_folders.has(full_path) or _ws_files.has(full_path):
		return _err_op("同名文件夹或文件已存在：%s" % full_path)
	var folders := _ws_folders.duplicate()
	folders.append(full_path)
	folders.sort()
	return _commit_workspace(_ws_files, folders, {"ok": true, "path": full_path, "error": ""})


func rename_node(root_id: String, rel_path: String, new_name: String) -> Dictionary:
	_ensure_loaded()
	if root_id != "workspace" and root_id != "learn":
		return _err_op("未知根目录：%s" % root_id)
	var pcheck: Dictionary = _sanitize_rel_path(rel_path, false)
	if not bool(pcheck["ok"]):
		return _err_op(String(pcheck["error"]))
	var old_path: String = String(pcheck["path"])
	var ncheck: Dictionary = _validate_node_name(new_name)
	if not bool(ncheck["ok"]):
		return _err_op(String(ncheck["error"]))
	var clean_name: String = String(ncheck["name"])
	var parent: String = old_path.get_base_dir()
	var new_path: String = clean_name if parent == "" else "%s/%s" % [parent, clean_name]

	if old_path == new_path:
		return {"ok": true, "path": new_path, "old_path": old_path, "error": ""}
	var result := {"ok": true, "path": new_path, "old_path": old_path, "error": ""}

	if root_id == "workspace":
		if _ws_files.has(old_path):
			if not _is_allowed_workspace_file(clean_name):
				return _err_op("工作区文件必须保持 .psc 或 .txt 后缀：%s" % clean_name)
			if _ws_files.has(new_path) or _ws_folders.has(new_path):
				return _err_op("目标名称已存在：%s" % new_path)
			var files := _ws_files.duplicate()
			files[new_path] = files[old_path]
			files.erase(old_path)
			return _commit_workspace(files, _ws_folders, result)
		if _ws_folders.has(old_path):
			if _ws_folders.has(new_path) or _ws_files.has(new_path):
				return _err_op("目标文件夹或文件已存在：%s" % new_path)
			return _rename_workspace_folder(old_path, new_path, result)
		return _err_op("工作区节点不存在：%s" % old_path)

	# root_id == "learn"
	if _learn_chapter_ids.has(old_path) or _learn_lessons_by_path.has(old_path) or _learn_examples_by_path.has(old_path):
		return _err_op("只读章节、课程文档与官方示例不可重命名：%s" % old_path)
	if not _learn_user_files.has(old_path):
		return _err_op("学习练习文件不存在：%s" % old_path)
	if not _is_allowed_learn_user_file(clean_name):
		return _err_op("学习练习文件必须使用 .psc 后缀（且不可为 .example.psc）")
	if _learn_lessons_by_path.has(new_path) or _learn_examples_by_path.has(new_path) or _learn_user_files.has(new_path):
		return _err_op("目标文件名已存在：%s" % new_path)
	var files := _learn_user_files.duplicate()
	files[new_path] = files[old_path]
	files.erase(old_path)
	return _commit_learn_notes(files, result)


func delete_node(root_id: String, rel_path: String) -> Dictionary:
	_ensure_loaded()
	if root_id != "workspace" and root_id != "learn":
		return _err_op("未知根目录：%s" % root_id)
	var pcheck: Dictionary = _sanitize_rel_path(rel_path, false)
	if not bool(pcheck["ok"]):
		return _err_op(String(pcheck["error"]))
	var clean_path: String = String(pcheck["path"])
	var result := {"ok": true, "path": clean_path, "error": ""}

	if root_id == "workspace":
		if _ws_files.has(clean_path):
			var files := _ws_files.duplicate()
			files.erase(clean_path)
			return _commit_workspace(files, _ws_folders, result)
		if _ws_folders.has(clean_path):
			return _delete_workspace_folder(clean_path, result)
		return _err_op("工作区节点不存在：%s" % clean_path)

	# root_id == "learn"
	if _learn_chapter_ids.has(clean_path) or _learn_lessons_by_path.has(clean_path) or _learn_examples_by_path.has(clean_path):
		return _err_op("只读章节、课程文档与官方示例不可删除：%s" % clean_path)
	if not _learn_user_files.has(clean_path):
		return _err_op("学习练习文件不存在：%s" % clean_path)
	var files := _learn_user_files.duplicate()
	files.erase(clean_path)
	return _commit_learn_notes(files, result)


func get_lesson(lesson_path: String) -> Dictionary:
	_ensure_loaded()
	var pcheck: Dictionary = _sanitize_rel_path(lesson_path, false)
	if not bool(pcheck["ok"]):
		return {"ok": false, "error": String(pcheck["error"])}
	var clean_path: String = String(pcheck["path"])
	if not _learn_lessons_by_path.has(clean_path):
		return {"ok": false, "error": "课程不存在：%s" % clean_path}
	var out: Dictionary = (_learn_lessons_by_path[clean_path] as Dictionary).duplicate(true)
	out["ok"] = true
	return out


func ensure_companion_file(lesson_path: String) -> Dictionary:
	_ensure_loaded()
	var lesson: Dictionary = get_lesson(lesson_path)
	if not bool(lesson.get("ok", false)):
		return {
			"ok": false,
			"root": "learn",
			"path": "",
			"content": "",
			"default_source_hash": "",
			"error": String(lesson.get("error", "课程不存在")),
		}
	var chapter_id: String = String(lesson.get("chapter_id", ""))
	var starter_file: String = String(lesson.get("starter_file", "practice.psc"))
	var companion_path: String = "%s/%s" % [chapter_id, starter_file]
	var starter_code: String = String(lesson.get("starter_code", ""))
	var default_hash: String = starter_code.sha256_text()

	if not _learn_user_files.has(companion_path):
		if _count_learn_user_files_in_chapter(chapter_id) >= MAX_LEARN_USER_FILES_PER_CHAPTER:
			return {
				"ok": false,
				"root": "learn",
				"path": companion_path,
				"content": "",
				"default_source_hash": default_hash,
				"error": "当前章节自建练习文件已达上限（%d 个）" % MAX_LEARN_USER_FILES_PER_CHAPTER,
			}
		var saved := _put_file("learn", companion_path, starter_code)
		if not bool(saved["ok"]):
			return saved

	return {
		"ok": true,
		"root": "learn",
		"path": companion_path,
		"content": String(_learn_user_files[companion_path]),
		"default_source_hash": default_hash,
		"error": "",
	}


func reset_companion_file(lesson_path: String) -> Dictionary:
	_ensure_loaded()
	var lesson: Dictionary = get_lesson(lesson_path)
	if not bool(lesson.get("ok", false)):
		return {
			"ok": false,
			"root": "learn",
			"path": "",
			"content": "",
			"default_source_hash": "",
			"error": String(lesson.get("error", "课程不存在")),
		}
	var chapter_id: String = String(lesson.get("chapter_id", ""))
	var starter_file: String = String(lesson.get("starter_file", "practice.psc"))
	var companion_path: String = "%s/%s" % [chapter_id, starter_file]
	var starter_code: String = String(lesson.get("starter_code", ""))
	var default_hash: String = starter_code.sha256_text()

	if not _learn_user_files.has(companion_path) and _count_learn_user_files_in_chapter(chapter_id) >= MAX_LEARN_USER_FILES_PER_CHAPTER:
		return {
			"ok": false,
			"root": "learn",
			"path": companion_path,
			"content": "",
			"default_source_hash": default_hash,
			"error": "当前章节自建练习文件已达上限（%d 个）" % MAX_LEARN_USER_FILES_PER_CHAPTER,
		}
	var saved := _put_file("learn", companion_path, starter_code)
	if not bool(saved["ok"]):
		return saved
	return {
		"ok": true,
		"root": "learn",
		"path": companion_path,
		"content": starter_code,
		"default_source_hash": default_hash,
		"error": "",
	}


func reset_workspace() -> Dictionary:
	_ensure_loaded()
	return _commit_workspace(DEFAULT_WORKSPACE_FILES.duplicate(), DEFAULT_WORKSPACE_FOLDERS.duplicate(), {
		"ok": true, "error": "",
	})


func export_data_files() -> Dictionary:
	_ensure_loaded()
	var out: Dictionary = {}
	for k in _ws_files.keys():
		var path_str: String = String(k)
		if path_str.ends_with(".txt"):
			out[path_str] = String(_ws_files[path_str])
	return out


func commit_run_data_files(baseline: Dictionary, file_writes: Dictionary, pending_paths: Array[String] = []) -> Dictionary:
	_ensure_loaded()
	var changed: Array[String] = []
	if file_writes.is_empty():
		return {"ok": true, "changed": changed, "error": ""}
	var files := _ws_files.duplicate()
	for raw_key in file_writes:
		var raw_path := String(raw_key)
		var pcheck: Dictionary = _sanitize_rel_path(raw_path, false)
		if not bool(pcheck["ok"]):
			return _err_op(String(pcheck["error"]), "The program wrote an invalid virtual file path.")
		# The interpreter resolves filenames literally, so do not normalize aliases on save.
		if raw_path != pcheck["path"] or not raw_path.ends_with(".txt"):
			return _err_op("程序只能写入有效的 .txt 路径：%s" % raw_path, "Programs can only write valid .txt paths: %s" % raw_path)
		var content := String(file_writes[raw_key])
		if content.to_utf8_buffer().size() > MAX_FILE_BYTES:
			return _err_op("虚拟文件超过 %d 字节：%s" % [MAX_FILE_BYTES, raw_path], "Virtual file exceeds %d bytes: %s" % [MAX_FILE_BYTES, raw_path])
		if pending_paths.has(raw_path):
			return _err_op("虚拟文件有未保存的编辑：%s" % raw_path, "This virtual file has unsaved edits: %s" % raw_path)
		var exists := _ws_files.has(raw_path)
		if exists and _ws_files[raw_path] == content:
			continue
		if exists != baseline.has(raw_path) or (exists and _ws_files[raw_path] != baseline[raw_path]):
			return _err_op("虚拟文件在运行期间已更改：%s" % raw_path, "This virtual file changed while the program was running: %s" % raw_path)
		if _ws_folders.has(raw_path):
			return _err_op("虚拟文件与文件夹同名：%s" % raw_path, "A folder already has this virtual file's name: %s" % raw_path)
		var parent := raw_path.get_base_dir()
		if parent != "" and not _ws_folders.has(parent):
			return _err_op("虚拟文件的父目录不存在：%s" % parent, "The virtual file's parent folder does not exist: %s" % parent)
		if not exists and files.size() >= MAX_WORKSPACE_FILES:
			return _err_op("工作区文件数已达上限（%d 个）" % MAX_WORKSPACE_FILES, "The workspace already holds %d files." % MAX_WORKSPACE_FILES)
		files[raw_path] = content
		changed.append(raw_path)
	var result := {"ok": true, "changed": changed, "error": ""}
	if changed.is_empty():
		return result
	return _commit_workspace(files, _ws_folders, result)


func get_reference_cards(syllabus: String) -> Array[Dictionary]:
	_ensure_loaded()
	var key: String = syllabus if _reference_cards.has(syllabus) else "igcse_0478"
	var raw: Variant = _reference_cards.get(key, [])
	var out: Array[Dictionary] = []
	if raw is Array:
		for item in (raw as Array):
			if item is Dictionary:
				out.append((item as Dictionary).duplicate(true))
	return out


func check_lesson_completion(lesson_path: String, current_source: String, run_result: Dictionary) -> Dictionary:
	_ensure_loaded()
	var reasons: Array[String] = []
	var lesson: Dictionary = get_lesson(lesson_path)
	if not bool(lesson.get("ok", false)):
		reasons.append(String(lesson.get("error", "课程不存在")))
		return {"completed": false, "modified": false, "reasons": reasons}

	var source_lex := Lexer.tokenize(current_source)
	var source_tokens: Array[Dictionary] = source_lex["tokens"]
	var source_signature := _lesson_token_signature(source_tokens)
	var starter_lex := Lexer.tokenize(String(lesson.get("starter_code", "")))
	var valid_source := bool(source_lex["ok"])
	var modified := valid_source and not source_signature.is_empty() and source_signature != _lesson_token_signature(starter_lex["tokens"])

	if not valid_source:
		reasons.append("请先修正练习代码中的语法标记错误")
	elif source_signature.is_empty():
		reasons.append("代码为空，请先编写或修改本课练习代码")
	elif not modified:
		reasons.append("代码尚未实际修改：仅更改注释、空白或赋值符号不会完成练习")

	var status: String = String(run_result.get("status", ""))
	if status != "success":
		reasons.append("程序未成功运行结束（当前状态：%s）" % (status if status != "" else "未运行"))

	var output_lines: Array[String] = []
	var raw_out: Variant = run_result.get("output", [])
	if raw_out is Array:
		for item in (raw_out as Array):
			output_lines.append(String(item))
	var joined_output: String = "\n".join(output_lines)

	var assertions: Dictionary = lesson.get("assertions", {}) as Dictionary
	var min_lines: int = int(assertions.get("min_output_lines", 0))
	if min_lines > 0 and output_lines.size() < min_lines:
		reasons.append("输出行数不足：至少需要 %d 行，当前仅 %d 行" % [min_lines, output_lines.size()])

	var contains_raw: Variant = assertions.get("contains_lines", [])
	if contains_raw is Array:
		var numeric_fragments := _output_number_fragments(joined_output)
		for needle_v in (contains_raw as Array):
			var needle: String = String(needle_v)
			if needle.is_empty():
				continue
			var is_number := needle.is_valid_int() or needle.is_valid_float()
			var found := numeric_fragments.has(needle.trim_prefix("+")) if is_number else joined_output.contains(needle)
			if not found:
				reasons.append("输出未包含要求的内容：%s" % needle)

	var exact_raw: Variant = assertions.get("exact_lines", [])
	if exact_raw is Array and (exact_raw as Array).size() > 0:
		var expected_arr: Array = exact_raw as Array
		if output_lines.size() != expected_arr.size():
			reasons.append("输出行数与预期不一致（需要 %d 行，实际 %d 行）" % [expected_arr.size(), output_lines.size()])
		else:
			for idx in expected_arr.size():
				if output_lines[idx] != String(expected_arr[idx]):
					reasons.append("第 %d 行输出与预期不符" % (idx + 1))

	var req_kw_raw: Variant = assertions.get("required_keywords", [])
	if req_kw_raw is Array:
		var terms := _lesson_language_terms(source_tokens)
		for kw_v in (req_kw_raw as Array):
			var kw: String = String(kw_v).to_upper()
			if kw != "" and not terms.has(kw):
				reasons.append("代码未使用本课要求的关键字：%s" % kw)

	var req_vfs_file: String = String(assertions.get("requires_vfs_file", ""))
	if req_vfs_file != "":
		var writes: Variant = run_result.get("file_writes", {})
		if not (writes is Dictionary) or String(writes.get(req_vfs_file, "")).strip_edges().is_empty():
			reasons.append("本次运行未向虚拟文件 %s 写入非空内容" % req_vfs_file)

	var completed: bool = modified and (status == "success") and reasons.is_empty()
	return {
		"completed": completed,
		"modified": modified,
		"reasons": reasons,
	}


static func _lesson_token_signature(tokens: Array[Dictionary]) -> Array:
	var signature: Array = []
	for token in tokens:
		var kind: String = token["type"]
		if kind not in ["NEWLINE", "EOF"]:
			var value: Variant = "<-" if kind == "ASSIGN" else token["value"]
			signature.append([kind, value])
	return signature


static func _lesson_language_terms(tokens: Array[Dictionary]) -> Dictionary:
	var terms: Dictionary = {}
	for i in tokens.size():
		var token: Dictionary = tokens[i]
		var kind: String = token["type"]
		if kind == "KEYWORD":
			terms[token["value"]] = true
			continue
		if kind != "IDENT" or not Interpreter._BUILTINS.has(token["value"]):
			continue
		if i + 1 == tokens.size() or tokens[i + 1]["type"] != "LPAREN":
			continue
		if i > 0 and tokens[i - 1]["type"] == "KEYWORD" and tokens[i - 1]["value"] in ["FUNCTION", "PROCEDURE", "CALL"]:
			continue
		terms[token["value"]] = true
	return terms


static func _output_number_fragments(output: String) -> Dictionary:
	var numbers: Dictionary = {}
	var regex := RegEx.new()
	# A caption may surround a number, but a larger number, decimal, exponent,
	# or ASCII identifier must not satisfy an assertion with a substring.
	regex.compile("(?<![A-Za-z0-9_.+-])[+-]?(?:[0-9]+(?:\\.[0-9]+)?|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?(?![A-Za-z0-9_]|\\.[0-9])")
	for hit in regex.search_all(output):
		numbers[hit.get_string().trim_prefix("+")] = true
	return numbers


# ------------------------------------------------------------------ private helpers
func _ensure_loaded() -> void:
	if not _loaded:
		load_all()


func _put_file(root_id: String, path: String, content: String) -> Dictionary:
	var current := _ws_files if root_id == "workspace" else _learn_user_files
	var result := {"ok": true, "path": path, "error": ""}
	if current.has(path) and current[path] == content:
		return result
	var files := current.duplicate()
	files[path] = content
	if root_id == "workspace":
		return _commit_workspace(files, _ws_folders, result)
	return _commit_learn_notes(files, result)


func _reset_workspace_memory() -> void:
	_ws_folders = []
	for f in DEFAULT_WORKSPACE_FOLDERS:
		_ws_folders.append(f)
	_ws_folders.sort()
	_ws_files = DEFAULT_WORKSPACE_FILES.duplicate(true)


func _load_builtin_lessons() -> void:
	_learn_chapters = []
	_learn_chapter_ids = []
	_learn_lessons_by_path = {}
	_learn_examples_by_path = {}
	_learn_companion_to_lesson = {}
	_reference_cards = {}

	if not FileAccess.file_exists(LESSONS_DATA_PATH):
		return
	var f := FileAccess.open(LESSONS_DATA_PATH, FileAccess.READ)
	if f == null:
		return
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	f.close()
	if not (parsed is Dictionary):
		return
	var root_dict: Dictionary = parsed as Dictionary

	var raw_chapters: Variant = root_dict.get("chapters", [])
	if raw_chapters is Array:
		for ch_v in (raw_chapters as Array):
			if not (ch_v is Dictionary):
				continue
			var ch: Dictionary = (ch_v as Dictionary).duplicate(true)
			var cid: String = String(ch.get("id", ""))
			if cid == "":
				continue
			_learn_chapters.append(ch)
			_learn_chapter_ids.append(cid)

			var lessons_v: Variant = ch.get("lessons", [])
			if lessons_v is Array:
				for l_v in (lessons_v as Array):
					if not (l_v is Dictionary):
						continue
					var ldict: Dictionary = (l_v as Dictionary).duplicate(true)
					var lfile: String = String(ldict.get("file_name", ""))
					var lpath: String = String(ldict.get("path", "%s/%s" % [cid, lfile]))
					ldict["chapter_id"] = cid
					ldict["path"] = lpath
					_learn_lessons_by_path[lpath] = ldict
					var sfile: String = String(ldict.get("starter_file", ""))
					if sfile != "":
						_learn_companion_to_lesson["%s/%s" % [cid, sfile]] = lpath

			var examples_v: Variant = ch.get("examples", [])
			if examples_v is Array:
				for ex_v in (examples_v as Array):
					if not (ex_v is Dictionary):
						continue
					var exdict: Dictionary = ex_v as Dictionary
					var efile: String = String(exdict.get("file_name", ""))
					var epath: String = String(exdict.get("path", "%s/%s" % [cid, efile]))
					_learn_examples_by_path[epath] = String(exdict.get("content", ""))

	var raw_cards: Variant = root_dict.get("reference_cards", {})
	if raw_cards is Dictionary:
		_reference_cards = (raw_cards as Dictionary).duplicate(true)


func _load_manifest(path: String, memory_text: String) -> Variant:
	var raw := memory_text
	if _memory_only:
		if raw == "":
			return {}
	else:
		_manifest_errors.erase(path)
		var snapshot := _read_manifest_text(path)
		if not bool(snapshot["ok"]):
			_manifest_errors[path] = snapshot
			return null
		var revision := String(snapshot["revision"])
		_manifest_revisions[path] = revision
		if revision == "":
			return {}
		raw = String(snapshot["text"])

	var json := JSON.new()
	if json.parse(raw) == OK and json.data is Dictionary:
		var parsed: Dictionary = json.data
		var supported: bool = parsed.get("schema_version", 1) == 1
		var valid_folders := path != WORKSPACE_MANIFEST_PATH or parsed.get("folders", []) is Array
		if supported and valid_folders and parsed.get("files") is Dictionary:
			return parsed
	if not _memory_only:
		# Keep a damaged or unsupported manifest on disk for recovery, rather than
		# replacing it with defaults on the next edit.
		_manifest_errors[path] = _err_op(
			"文件清单损坏或版本不受支持，原始数据已保留，未保存任何改动。",
			"The file list is damaged or unsupported. The original remains on disk; changes were not saved."
		)
	return null


func _load_workspace_manifest() -> void:
	var manifest: Variant = _load_manifest(WORKSPACE_MANIFEST_PATH, _mem_workspace_json)
	if not (manifest is Dictionary):
		return
	var doc: Dictionary = manifest
	if doc.is_empty():
		_reset_workspace_memory()
		return

	var new_folders: Array[String] = []
	var raw_folders: Variant = doc.get("folders", [])
	if raw_folders is Array:
		for fv in (raw_folders as Array):
			var pcheck: Dictionary = _sanitize_rel_path(String(fv), false)
			if bool(pcheck["ok"]):
				var fp: String = String(pcheck["path"])
				if not new_folders.has(fp):
					new_folders.append(fp)

	var new_files: Dictionary = {}
	var raw_files: Variant = doc.get("files", {})
	if raw_files is Dictionary:
		var rdict: Dictionary = raw_files as Dictionary
		for fk in rdict.keys():
			if new_files.size() >= MAX_WORKSPACE_FILES:
				break
			var pcheck: Dictionary = _sanitize_rel_path(String(fk), false)
			if not bool(pcheck["ok"]):
				continue
			var clean_p: String = String(pcheck["path"])
			if not _is_allowed_workspace_file(clean_p.get_file()):
				continue
			var content: String = String(rdict[fk])
			if content.to_utf8_buffer().size() > MAX_FILE_BYTES:
				continue
			var pdir: String = clean_p.get_base_dir()
			if pdir != "" and not new_folders.has(pdir):
				_add_folder_chain(new_folders, pdir)
			new_files[clean_p] = content

	new_folders.sort()
	_ws_folders = new_folders
	_ws_files = new_files


func _load_learn_notes_manifest() -> void:
	var manifest: Variant = _load_manifest(LEARN_NOTES_MANIFEST_PATH, _mem_learn_json)
	if not (manifest is Dictionary):
		return
	_learn_user_files = {}
	var doc: Dictionary = manifest
	var raw_files: Variant = doc.get("files", {})
	if not (raw_files is Dictionary):
		return
	var rdict: Dictionary = raw_files as Dictionary
	for fk in rdict.keys():
		var pcheck: Dictionary = _sanitize_rel_path(String(fk), false)
		if not bool(pcheck["ok"]):
			continue
		var clean_p: String = String(pcheck["path"])
		var chap: String = clean_p.get_base_dir()
		var fname: String = clean_p.get_file()
		if chap == "" or not _learn_chapter_ids.has(chap):
			continue
		if not _is_allowed_learn_user_file(fname):
			continue
		if _learn_lessons_by_path.has(clean_p) or _learn_examples_by_path.has(clean_p):
			continue
		if _count_learn_user_files_in_chapter(chap) >= MAX_LEARN_USER_FILES_PER_CHAPTER:
			continue
		var content: String = String(rdict[fk])
		if content.to_utf8_buffer().size() > MAX_FILE_BYTES:
			continue
		_learn_user_files[clean_p] = content


func _build_workspace_tree() -> Dictionary:
	return {
		"path": "",
		"name": "我的工作区",
		"kind": "folder",
		"readonly": false,
		"children": _build_ws_children(""),
	}


func _build_ws_children(parent_path: String) -> Array:
	var child_folders: Array[String] = []
	for fp in _ws_folders:
		if fp.get_base_dir() == parent_path:
			child_folders.append(fp)
	child_folders.sort()

	var child_files: Array[String] = []
	for fk in _ws_files.keys():
		var fpath: String = String(fk)
		if fpath.get_base_dir() == parent_path:
			child_files.append(fpath)
	child_files.sort()

	var out: Array = []
	for fp in child_folders:
		out.append({
			"path": fp,
			"name": fp.get_file(),
			"kind": "folder",
			"readonly": false,
			"children": _build_ws_children(fp),
		})
	for fpath in child_files:
		var fname: String = fpath.get_file()
		var kind: String = "data" if fname.ends_with(".txt") else "code"
		out.append({
			"path": fpath,
			"name": fname,
			"kind": kind,
			"readonly": false,
			"children": [],
		})
	return out


func _build_learn_tree() -> Dictionary:
	var chapter_nodes: Array = []
	for ch in _learn_chapters:
		var cid: String = String(ch.get("id", ""))
		var children: Array = []

		var lessons_v: Variant = ch.get("lessons", [])
		if lessons_v is Array:
			for l_v in (lessons_v as Array):
				if not (l_v is Dictionary):
					continue
				var ld: Dictionary = l_v as Dictionary
				var lfile: String = String(ld.get("file_name", ""))
				var lpath: String = String(ld.get("path", "%s/%s" % [cid, lfile]))
				children.append({
					"path": lpath,
					"name": lfile,
					"kind": ".lesson",
					"readonly": true,
					"children": [],
				})

		var examples_v: Variant = ch.get("examples", [])
		if examples_v is Array:
			for ex_v in (examples_v as Array):
				if not (ex_v is Dictionary):
					continue
				var exd: Dictionary = ex_v as Dictionary
				var efile: String = String(exd.get("file_name", ""))
				var epath: String = String(exd.get("path", "%s/%s" % [cid, efile]))
				children.append({
					"path": epath,
					"name": efile,
					"kind": "code",
					"readonly": true,
					"children": [],
				})

		var user_paths: Array[String] = []
		for uk in _learn_user_files.keys():
			var upath: String = String(uk)
			if upath.get_base_dir() == cid:
				user_paths.append(upath)
		user_paths.sort()
		for upath in user_paths:
			children.append({
				"path": upath,
				"name": upath.get_file(),
				"kind": "code",
				"readonly": false,
				"children": [],
			})

		chapter_nodes.append({
			"path": cid,
			"name": cid,
			"kind": "folder",
			"readonly": true,
			"children": children,
		})

	return {
		"path": "",
		"name": "伪代码学习",
		"kind": "folder",
		"readonly": true,
		"children": chapter_nodes,
	}


func _sanitize_rel_path(raw_path: String, allow_empty: bool) -> Dictionary:
	var p: String = raw_path.strip_edges()
	if p == "":
		if allow_empty:
			return {"ok": true, "path": "", "error": ""}
		return {"ok": false, "path": "", "error": "路径不能为空"}
	if p.begins_with("/") or p.begins_with("\\"):
		return {"ok": false, "path": "", "error": "禁止使用绝对路径或前导斜杠"}
	if p.contains("://") or p.contains("res://") or p.contains("user://"):
		return {"ok": false, "path": "", "error": "禁止包含协议前缀 res:// 或 user://"}
	if p.contains(".."):
		return {"ok": false, "path": "", "error": "禁止使用 .. 进行路径穿越"}
	if p.ends_with("/"):
		p = p.substr(0, p.length() - 1)
		if p == "":
			return {"ok": false, "path": "", "error": "非法路径"}
	for ch in ILLEGAL_CHARS:
		if p.contains(ch):
			return {"ok": false, "path": "", "error": "路径包含非法字符：%s" % ch}
	var segs: PackedStringArray = p.split("/")
	for seg in segs:
		var s: String = String(seg)
		if s == "" or s == "." or s == "..":
			return {"ok": false, "path": "", "error": "路径包含非法目录段"}
		for i in s.length():
			if s.unicode_at(i) < 32:
				return {"ok": false, "path": "", "error": "路径包含控制字符"}
	return {"ok": true, "path": p, "error": ""}


func _validate_node_name(raw_name: String) -> Dictionary:
	var n: String = raw_name.strip_edges()
	if n == "" or n == "." or n == "..":
		return {"ok": false, "name": "", "error": "名称不能为空或为 . / .."}
	if n.contains("/"):
		return {"ok": false, "name": "", "error": "名称不能包含 /"}
	if n.contains(".."):
		return {"ok": false, "name": "", "error": "名称不能包含 .."}
	for ch in ILLEGAL_CHARS:
		if n.contains(ch):
			return {"ok": false, "name": "", "error": "名称包含非法字符：%s" % ch}
	for i in n.length():
		if n.unicode_at(i) < 32:
			return {"ok": false, "name": "", "error": "名称包含控制字符"}
	return {"ok": true, "name": n, "error": ""}


func _is_allowed_workspace_file(file_name: String) -> bool:
	return file_name.ends_with(".psc") or file_name.ends_with(".txt")


func _is_allowed_learn_user_file(file_name: String) -> bool:
	if file_name.ends_with(".lesson") or file_name.ends_with(".example.psc"):
		return false
	return file_name.ends_with(".psc") and file_name.length() > 4


func _count_learn_user_files_in_chapter(chapter_id: String) -> int:
	var count := 0
	for k in _learn_user_files.keys():
		if String(k).get_base_dir() == chapter_id:
			count += 1
	return count


func _add_folder_chain(folders: Array[String], dir_path: String) -> void:
	var parts: PackedStringArray = dir_path.split("/")
	var acc := ""
	for i in parts.size():
		if i >= MAX_FOLDER_DEPTH:
			break
		var part: String = String(parts[i])
		acc = part if acc == "" else "%s/%s" % [acc, part]
		if not folders.has(acc):
			folders.append(acc)


func _rename_workspace_folder(old_prefix: String, new_prefix: String, result: Dictionary) -> Dictionary:
	var updated_folders: Array[String] = []
	for fp in _ws_folders:
		if fp == old_prefix:
			updated_folders.append(new_prefix)
		elif fp.begins_with(old_prefix + "/"):
			updated_folders.append(new_prefix + fp.substr(old_prefix.length()))
		else:
			updated_folders.append(fp)
	updated_folders.sort()

	var updated_files: Dictionary = {}
	for fk in _ws_files.keys():
		var fpath: String = String(fk)
		if fpath.begins_with(old_prefix + "/"):
			var np: String = new_prefix + fpath.substr(old_prefix.length())
			updated_files[np] = _ws_files[fk]
		else:
			updated_files[fpath] = _ws_files[fk]
	return _commit_workspace(updated_files, updated_folders, result)


func _delete_workspace_folder(prefix: String, result: Dictionary) -> Dictionary:
	var kept_folders: Array[String] = []
	for fp in _ws_folders:
		if fp != prefix and not fp.begins_with(prefix + "/"):
			kept_folders.append(fp)

	var kept_files: Dictionary = {}
	for fk in _ws_files.keys():
		var fpath: String = String(fk)
		if not fpath.begins_with(prefix + "/"):
			kept_files[fpath] = _ws_files[fk]
	return _commit_workspace(kept_files, kept_folders, result)


func _format_lesson_preview(lesson: Dictionary) -> String:
	var lines: Array[String] = []
	lines.append(String(lesson.get("title", "")))
	lines.append(String(lesson.get("summary", "")))
	var task: String = String(lesson.get("task_prompt", ""))
	if task != "":
		lines.append("")
		lines.append("动手任务：" + task)
	return "\n".join(lines)


func _err_read(msg: String) -> Dictionary:
	return {
		"ok": false,
		"content": "",
		"readonly": true,
		"meta": {},
		"error": msg,
	}


func _err_op(msg: String, msg_en: String = "") -> Dictionary:
	var result := {
		"ok": false,
		"path": "",
		"error": msg,
	}
	if msg_en != "":
		result["error_en"] = msg_en
	return result
