extends SceneTree
## 3D 模型预算回归：量「一台整机」和「硬件课场景」的节点 / draw call / 三角形 / 独立网格数。
##
## 用法：godot --headless --path game -s res://tests/model_budget.gd
##   加 --strict 时超预算直接退出码 1（CI 用），不带参数只打印（本地体检用）。
##   加场景路径可额外量某个场景：-- res://scenes/pc_builder/pc_builder.tscn --strict
##
## 预算的意义：这两个场景都是「几百个小方块拼出来」的程序化模型，
## 三角形不多，但每个方块一个 MeshInstance3D 就是一次 draw call。
## 2026-12-03 的合并优化把整机从 540 次 draw call 降到 78 次，这里把上限钉住，别让它悄悄涨回去。

const BUDGET := {
	"pc_demo": {"nodes": 400, "surfaces": 160, "triangles": 20000, "meshes": 160},
	"scenes/hardware_course/hardware_course.tscn": {"nodes": 1250, "surfaces": 820, "triangles": 30000, "meshes": 260},
}

var _meshes: Dictionary = {}
var _mats: Dictionary = {}
var _stats := {}

func _initialize() -> void:
	var failed: Array[String] = []
	_measure_demo(failed, false)
	var scene_paths: Array[String] = []
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("res://"):
			scene_paths.append(arg)
	for path in scene_paths:
		await _measure_scene(path, failed, false)
	if failed.is_empty():
		print("model_budget: OK")
		quit(0)
	else:
		for f in failed:
			printerr("model_budget: " + f)
		quit(1 if OS.get_cmdline_user_args().has("--strict") else 0)

func _measure_demo(failed: Array[String], _unused: bool) -> void:
	var world := Node3D.new()
	world.name = "World"
	root.add_child(world)
	for category in PcCatalog.category_ids():
		var list := PcCatalog.parts_filtered(String(category), "")
		if list.is_empty():
			continue
		var node := PcModels.make_part(list[0])
		node.position = PcLayout.mount_point(String(category))
		world.add_child(node)
	_reset()
	_walk(world)
	_report("pc_demo", failed)
	world.queue_free()

func _measure_scene(path: String, failed: Array[String], _unused: bool) -> void:
	var packed := load(path) as PackedScene
	if packed == null:
		failed.append("%s 加载失败" % path)
		return
	var inst := packed.instantiate()
	root.add_child(inst)
	for i in 4:
		await process_frame
	_reset()
	_walk(inst)
	_report(path, failed)
	inst.queue_free()
	await process_frame

func _reset() -> void:
	_meshes.clear()
	_mats.clear()
	_stats = {"nodes": 0, "surfaces": 0, "triangles": 0, "meshes": 0, "materials": 0}

func _walk(node: Node) -> void:
	_stats["nodes"] = int(_stats["nodes"]) + 1
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		var mesh := mi.mesh
		if mesh:
			_meshes[mesh.get_rid()] = true
			for s in mesh.get_surface_count():
				_stats["surfaces"] = int(_stats["surfaces"]) + 1
				var arrays := mesh.surface_get_arrays(s)
				var idx = arrays[Mesh.ARRAY_INDEX]
				var verts = arrays[Mesh.ARRAY_VERTEX]
				if idx is PackedInt32Array and (idx as PackedInt32Array).size() > 0:
					_stats["triangles"] = int(_stats["triangles"]) + int((idx as PackedInt32Array).size() / 3)
				elif verts is PackedVector3Array:
					_stats["triangles"] = int(_stats["triangles"]) + int((verts as PackedVector3Array).size() / 3)
			if mi.material_override:
				_mats[mi.material_override.get_rid()] = true
	elif node is MultiMeshInstance3D:
		var mmi := node as MultiMeshInstance3D
		if mmi.multimesh and mmi.multimesh.mesh:
			_meshes[mmi.multimesh.mesh.get_rid()] = true
	for child in node.get_children():
		_walk(child)

func _report(tag: String, failed: Array[String]) -> void:
	_stats["meshes"] = _meshes.size()
	_stats["materials"] = _mats.size()
	print("model_budget[%s]: nodes=%d surfaces=%d triangles=%d meshes=%d materials=%d" % [
		tag, _stats["nodes"], _stats["surfaces"], _stats["triangles"], _stats["meshes"], _stats["materials"]])
	var budget: Dictionary = BUDGET.get(tag, {})
	for key in budget:
		if int(_stats[key]) > int(budget[key]):
			failed.append("%s: %s %d > 预算 %d" % [tag, key, int(_stats[key]), int(budget[key])])
