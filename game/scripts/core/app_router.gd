extends Node
## 面包屑路由栈（autoload AppRouter，不写 class_name）。
## 栈为空表示首页；栈底元素为模块，其后为子页面。仅发信号，场景切换由 UI 层订阅处理。

signal route_changed(route_stack: Array[Dictionary])

const MODULES := {"software": "软", "hardware": "硬", "pseudocode": "编"}

var _stack: Array[Dictionary] = []


func go_home() -> void:
	_stack.clear()
	_emit()


func open_module(module_id: String, subpage: String = "") -> bool:
	if not MODULES.has(module_id):
		return false
	_stack.clear()
	_stack.append({"id": module_id, "label": MODULES[module_id], "subpage": "", "sub_label": ""})
	if subpage != "":
		_stack.append({"id": module_id, "label": MODULES[module_id], "subpage": subpage, "sub_label": subpage})
	_emit()
	return true


func push_subpage(subpage_id: String, label: String) -> void:
	if _stack.is_empty():
		return
	var mid: String = _stack[0]["id"]
	_stack.append({"id": mid, "label": MODULES[mid], "subpage": subpage_id, "sub_label": label})
	_emit()


func pop_to_depth(depth: int) -> void:
	if depth < 0:
		return
	if depth == 0 and not _stack.is_empty():
		# 点击根层面包屑：停留在模块根
		_stack = _stack.slice(0, 1)
		_emit()
		return
	if depth >= _stack.size():
		return
	_stack = _stack.slice(0, depth + 1)
	_emit()


func back() -> bool:
	if _stack.is_empty():
		return false
	if _stack.size() == 1:
		_stack.clear()
	else:
		_stack.pop_back()
	_emit()
	return true


func current_module() -> String:
	return "" if _stack.is_empty() else String(_stack[0]["id"])


func current_subpage() -> String:
	return "" if _stack.is_empty() else String(_stack[-1]["subpage"])


func get_breadcrumbs() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for i in _stack.size():
		var e: Dictionary = _stack[i]
		out.append({"depth": i, "label": e["label"] if i == 0 else e["sub_label"]})
	return out


func _emit() -> void:
	route_changed.emit(_stack.duplicate(true))