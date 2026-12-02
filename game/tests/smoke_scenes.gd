extends SceneTree
## 场景冒烟：把 game/scenes 下每个 .tscn 都实例化一遍、跑几帧、再释放。
## 用法：godot --headless --path game -s res://tests/smoke_scenes.gd
## 目的：确保任何场景（含应用场景）在无头环境下 _ready 不炸、能被切换过去。

const SCENE_DIRS := ["res://scenes/app", "res://scenes/pc_builder", "res://scenes/hardware_course"]

func _initialize() -> void:
	var paths := _collect()
	var failed: Array[String] = []
	var ok := 0
	for path in paths:
		var packed := load(path) as PackedScene
		if packed == null:
			failed.append(path + " （加载失败）")
			continue
		var inst := packed.instantiate()
		if inst == null:
			failed.append(path + " （实例化失败）")
			continue
		root.add_child(inst)
		for i in 3:
			await process_frame
		inst.queue_free()
		await process_frame
		ok += 1
		print("  [ok] %s" % path)
	print("smoke_scenes: %d 个场景通过，%d 个失败" % [ok, failed.size()])
	for f in failed:
		printerr("  [fail] " + f)
	quit(0 if failed.is_empty() else 1)

func _collect() -> Array[String]:
	var out: Array[String] = []
	for dir_path in SCENE_DIRS:
		if not DirAccess.dir_exists_absolute(dir_path):
			continue
		var dir := DirAccess.open(dir_path)
		for f in dir.get_files():
			if f.ends_with(".tscn"):
				out.append(dir_path + "/" + f)
	out.sort()
	return out
