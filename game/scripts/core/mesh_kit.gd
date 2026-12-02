class_name MeshKit
extends RefCounted
## 程序化几何工厂：网页版用 three.js 的 BoxGeometry / CylinderGeometry 现场拼，
## 这里换成 Godot 的 PrimitiveMesh，思路不变：一个材质 + 一堆盒子就是一台主机。
## 所有位置/旋转都用「父节点局部坐标」，旋转单位是度。

static func group(parent: Node3D, node_name: String, pos: Vector3 = Vector3.ZERO, rot_deg: Vector3 = Vector3.ZERO) -> Node3D:
	var n := Node3D.new()
	n.name = node_name
	n.position = pos
	n.rotation = Vector3(deg_to_rad(rot_deg.x), deg_to_rad(rot_deg.y), deg_to_rad(rot_deg.z))
	if parent:
		parent.add_child(n)
	return n

static func _place(node: Node3D, parent: Node3D, pos: Vector3, rot_deg: Vector3) -> void:
	node.position = pos
	node.rotation = Vector3(deg_to_rad(rot_deg.x), deg_to_rad(rot_deg.y), deg_to_rad(rot_deg.z))
	if parent:
		parent.add_child(node)

static func box(parent: Node3D, size: Vector3, mat: Material, pos: Vector3 = Vector3.ZERO,
		rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var bm := BoxMesh.new()
	bm.size = size
	var mi := MeshInstance3D.new()
	mi.mesh = bm
	mi.material_override = mat
	_place(mi, parent, pos, rot_deg)
	return mi

static func quad(parent: Node3D, size: Vector2, mat: Material, pos: Vector3 = Vector3.ZERO,
		rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var qm := QuadMesh.new()
	qm.size = size
	var mi := MeshInstance3D.new()
	mi.mesh = qm
	mi.material_override = mat
	_place(mi, parent, pos, rot_deg)
	return mi

static func cylinder(parent: Node3D, radius: float, height: float, mat: Material,
		pos: Vector3 = Vector3.ZERO, rot_deg: Vector3 = Vector3.ZERO, segments: int = 24,
		top_radius: float = -1.0) -> MeshInstance3D:
	var cm := CylinderMesh.new()
	cm.bottom_radius = radius
	cm.top_radius = radius if top_radius < 0.0 else top_radius
	cm.height = height
	cm.radial_segments = segments
	cm.rings = 1
	var mi := MeshInstance3D.new()
	mi.mesh = cm
	mi.material_override = mat
	_place(mi, parent, pos, rot_deg)
	return mi

static func sphere(parent: Node3D, radius: float, mat: Material, pos: Vector3 = Vector3.ZERO,
		segments: int = 16) -> MeshInstance3D:
	var sm := SphereMesh.new()
	sm.radius = radius
	sm.height = radius * 2.0
	sm.radial_segments = segments
	sm.rings = maxi(6, segments / 2)
	var mi := MeshInstance3D.new()
	mi.mesh = sm
	mi.material_override = mat
	_place(mi, parent, pos, Vector3.ZERO)
	return mi

## 圆环：Godot 没有 TorusMesh，用 CylinderMesh 的薄壁近似（外径 / 内径）
static func ring(parent: Node3D, radius: float, tube: float, mat: Material,
		pos: Vector3 = Vector3.ZERO, rot_deg: Vector3 = Vector3.ZERO, segments: int = 32) -> MeshInstance3D:
	var holder := group(parent, "Ring", pos, rot_deg)
	for i in segments:
		var a := TAU * float(i) / float(segments)
		var seg := box(holder, Vector3(tube * 2.4, tube * 2.0, tube * 0.9), mat,
			Vector3(cos(a) * radius, 0, sin(a) * radius), Vector3(0, -rad_to_deg(a), 0))
		seg.name = "Seg%d" % i
	return holder as MeshInstance3D

## 圆盘（风扇叶片用）
static func disc(parent: Node3D, radius: float, thickness: float, mat: Material,
		pos: Vector3 = Vector3.ZERO, rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	return cylinder(parent, radius, thickness, mat, pos, rot_deg, 28)

static func capsule(parent: Node3D, radius: float, height: float, mat: Material,
		pos: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var cm := CapsuleMesh.new()
	cm.radius = radius
	cm.height = height
	var mi := MeshInstance3D.new()
	mi.mesh = cm
	mi.material_override = mat
	_place(mi, parent, pos, Vector3.ZERO)
	return mi

## 递归设置「只在编辑器里」不需要的属性：统一阴影开关 + 名字前缀
static func with_shadows(node: Node3D, on: bool = true) -> void:
	for child in node.get_children():
		if child is GeometryInstance3D:
			(child as GeometryInstance3D).cast_shadow = (
				GeometryInstance3D.SHADOW_CASTING_SETTING_ON if on
				else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF)
		if child is Node3D:
			with_shadows(child as Node3D, on)

## 清空子树（重建场景用）
static func clear(node: Node) -> void:
	if node == null:
		return
	for child in node.get_children():
		child.queue_free()
