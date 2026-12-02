extends Node
## 应用路由：启动器 ↔ 各应用场景之间切换。场景路径统一注册在这里，避免散落各处的字符串。

const HOME := "res://scenes/app/home.tscn"
const APPS := {
	"builder": "res://scenes/pc_builder/pc_builder.tscn",
	"course": "res://scenes/hardware_course/hardware_course.tscn",
	"skeleton": "res://scenes/app/skeleton.tscn",
}

func go(app_id: String) -> void:
	var path: String = APPS.get(app_id, "")
	if path == "":
		push_warning("Router: 未知应用 %s" % app_id)
		return
	go_path(path)

func go_path(path: String) -> void:
	if not ResourceLoader.exists(path):
		push_error("Router: 场景不存在 %s" % path)
		return
	get_tree().change_scene_to_file(path)

func home() -> void:
	get_tree().change_scene_to_file(HOME)
