extends SceneTree
## 离屏截图工具（开发用，不参与游戏逻辑）。
## 用法：
##   godot --path game -s res://scripts/tools/capture.gd -- res://scenes/app/home.tscn /abs/out.png 20
## 参数：场景路径 / 输出 PNG / 等待帧数。
## 需要真实渲染后端（本机用 weston headless + lavapipe），--headless 下截不出画面。

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	var scene_path: String = args[0] if args.size() > 0 else "res://scenes/app/home.tscn"
	var out_path: String = args[1] if args.size() > 1 else "user://capture.png"
	var frames: int = int(args[2]) if args.size() > 2 else 12
	var packed: PackedScene = load(scene_path)
	if packed == null:
		printerr("capture: 场景加载失败 ", scene_path)
		quit(2)
		return
	var inst := packed.instantiate()
	root.add_child(inst)
	for i in frames:
		await process_frame
	await RenderingServer.frame_post_draw
	var img := root.get_texture().get_image()
	var err := img.save_png(out_path)
	print("capture: %s -> %s (%dx%d) err=%d" % [scene_path, out_path, img.get_width(), img.get_height(), err])
	quit(0)
