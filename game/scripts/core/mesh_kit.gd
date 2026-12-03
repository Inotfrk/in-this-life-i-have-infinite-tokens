class_name MeshKit
extends RefCounted
## 程序化几何工厂：网页版用 three.js 的 BoxGeometry / CylinderGeometry 现场拼，
## 这里换成 Godot 的 PrimitiveMesh，思路不变：一个材质 + 一堆盒子就是一台主机。
## 所有位置/旋转都用「父节点局部坐标」，旋转单位是度。
##
## 性能约定（2026-12-03）：
## 1. 同尺寸的基础网格走缓存，别每次都 new BoxMesh；
## 2. 一件「静态模型」搭完就调 merge_static()，把同材质的 MeshInstance3D 烘成一张 ArrayMesh，
##    否则一台整机 500+ 个 draw call、每个才十来个三角形，开销全在提交上；
## 3. 透明件（玻璃 / 幽灵框 / 线框）不投影，否则整块玻璃会把机箱内部遮成黑箱。

## 基础网格缓存：BoxMesh / CylinderMesh / QuadMesh / SphereMesh / CapsuleMesh 都是只读资源，
## 同参数共享一份，省显存也省构造时间。
static var _mesh_cache: Dictionary = {}
const _CACHE_LIMIT := 512

static func _cache(key: String, make: Callable) -> Mesh:
	if _mesh_cache.has(key):
		return _mesh_cache[key]
	var mesh = make.call()
	if _mesh_cache.size() < _CACHE_LIMIT:
		_mesh_cache[key] = mesh
	return mesh

static func box_mesh(size: Vector3) -> BoxMesh:
	return _cache("box|%.3f|%.3f|%.3f" % [size.x, size.y, size.z], func() -> BoxMesh:
		var bm := BoxMesh.new()
		bm.size = size
		return bm) as BoxMesh

static func quad_mesh(size: Vector2) -> QuadMesh:
	return _cache("quad|%.3f|%.3f" % [size.x, size.y], func() -> QuadMesh:
		var qm := QuadMesh.new()
		qm.size = size
		return qm) as QuadMesh

static func cylinder_mesh(radius: float, height: float, segments: int, top_radius: float = -1.0) -> CylinderMesh:
	var top := radius if top_radius < 0.0 else top_radius
	return _cache("cyl|%.3f|%.3f|%d|%.3f" % [radius, height, segments, top], func() -> CylinderMesh:
		var cm := CylinderMesh.new()
		cm.bottom_radius = radius
		cm.top_radius = top
		cm.height = height
		cm.radial_segments = segments
		cm.rings = 1
		return cm) as CylinderMesh

static func sphere_mesh(radius: float, segments: int) -> SphereMesh:
	return _cache("sph|%.3f|%d" % [radius, segments], func() -> SphereMesh:
		var sm := SphereMesh.new()
		sm.radius = radius
		sm.height = radius * 2.0
		sm.radial_segments = segments
		sm.rings = maxi(6, segments / 2)
		return sm) as SphereMesh

static func capsule_mesh(radius: float, height: float) -> CapsuleMesh:
	return _cache("cap|%.3f|%.3f" % [radius, height], func() -> CapsuleMesh:
		var cm := CapsuleMesh.new()
		cm.radius = radius
		cm.height = height
		return cm) as CapsuleMesh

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
	var mi := MeshInstance3D.new()
	mi.mesh = box_mesh(size)
	mi.material_override = mat
	_place(mi, parent, pos, rot_deg)
	return mi

static func quad(parent: Node3D, size: Vector2, mat: Material, pos: Vector3 = Vector3.ZERO,
		rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = quad_mesh(size)
	mi.material_override = mat
	_place(mi, parent, pos, rot_deg)
	return mi

static func cylinder(parent: Node3D, radius: float, height: float, mat: Material,
		pos: Vector3 = Vector3.ZERO, rot_deg: Vector3 = Vector3.ZERO, segments: int = 24,
		top_radius: float = -1.0) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = cylinder_mesh(radius, height, segments, top_radius)
	mi.material_override = mat
	_place(mi, parent, pos, rot_deg)
	return mi

static func sphere(parent: Node3D, radius: float, mat: Material, pos: Vector3 = Vector3.ZERO,
		segments: int = 16) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = sphere_mesh(radius, segments)
	mi.material_override = mat
	_place(mi, parent, pos, Vector3.ZERO)
	return mi

## 圆环：Godot 没有 TorusMesh，用 CylinderMesh 的薄壁近似（外径 / 内径）。
## 一圈小方块拼完立刻烘成一张网格——一个环只占一次 draw call。
static func ring(parent: Node3D, radius: float, tube: float, mat: Material,
		pos: Vector3 = Vector3.ZERO, rot_deg: Vector3 = Vector3.ZERO, segments: int = 32) -> Node3D:
	var holder := group(parent, "Ring", pos, rot_deg)
	for i in segments:
		var a := TAU * float(i) / float(segments)
		var seg := box(holder, Vector3(tube * 2.4, tube * 2.0, tube * 0.9), mat,
			Vector3(cos(a) * radius, 0, sin(a) * radius), Vector3(0, -rad_to_deg(a), 0))
		seg.name = "Seg%d" % i
	if segments > 1:
		merge_static(holder)
	return holder

## 圆盘（风扇叶片用）
static func disc(parent: Node3D, radius: float, thickness: float, mat: Material,
		pos: Vector3 = Vector3.ZERO, rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	return cylinder(parent, radius, thickness, mat, pos, rot_deg, 28)

static func capsule(parent: Node3D, radius: float, height: float, mat: Material,
		pos: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = capsule_mesh(radius, height)
	mi.material_override = mat
	_place(mi, parent, pos, Vector3.ZERO)
	return mi

# ---------------------------------------------------------------- 静态合并

const OUTLINE_NODE := "Outline"      # Toon.outline() 挂在网格下的外扩壳，不参与合并

## 这个材质是不是「看得到后面」的（玻璃 / 幽灵框 / 线框）：这类面不投影。
static func is_see_through(mat: Material) -> bool:
	if mat is BaseMaterial3D:
		return (mat as BaseMaterial3D).transparency != BaseMaterial3D.TRANSPARENCY_DISABLED
	return false

## 能不能把这个网格烘进合并网格：只收「叶子」MeshInstance3D + 有独立材质 + 三角形 + 没贴图。
static func _mergeable(mi: MeshInstance3D) -> bool:
	if mi == null or mi.mesh == null or mi.material_override == null:
		return false
	if String(mi.name) == OUTLINE_NODE or mi.get_child_count() > 0:
		return false
	var mat := mi.material_override
	if mat is BaseMaterial3D and (mat as BaseMaterial3D).albedo_texture != null:
		return false      # 合并会丢掉 UV 以外的属性，带贴图的先别动
	return mi.mesh.get_surface_count() > 0

## 把 root 下所有静态网格按「材质 + 阴影开关」烘成 ArrayMesh：
## 每个材质只剩一个 MeshInstance3D（≈ 一次 draw call），节点数也一起降下来。
## 只合并 TRIANGLES 图元，顶点/法线之外的东西（UV、切线）不保留 —— 项目里的材质都不用贴图。
## 返回被合并掉的网格数量。
static func merge_static(root: Node3D) -> int:
	if root == null:
		return 0
	var buckets: Dictionary = {}     # key -> {mat, shadow, verts: Array, normals: Array}
	var victims: Array[MeshInstance3D] = []
	var xforms: Dictionary = {root: Transform3D.IDENTITY}
	var stack: Array[Node] = [root]
	while not stack.is_empty():
		var node: Node = stack.pop_back()
		var xform: Transform3D = xforms[node]
		for child in node.get_children():
			if not (child is Node3D):
				continue
			var c3 := child as Node3D
			var cx := xform * c3.transform
			if child is MultiMeshInstance3D:
				continue
			if child is MeshInstance3D:
				var mi := child as MeshInstance3D
				if _mergeable(mi):
					_collect_into(mi, cx, buckets)
					victims.append(mi)
				continue
			xforms[child] = cx
			stack.append(child)
	if victims.is_empty():
		return 0
	for mi in victims:
		if mi.get_parent():
			mi.get_parent().remove_child(mi)
		mi.queue_free()
	var index := 0
	for key in buckets.keys():
		var bucket: Dictionary = buckets[key]
		var verts: Array = bucket["verts"]
		if verts.is_empty():
			continue
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = PackedVector3Array(verts)
		arrays[Mesh.ARRAY_NORMAL] = PackedVector3Array(bucket["normals"])
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		var out := MeshInstance3D.new()
		out.name = "Baked%d" % index
		out.mesh = mesh
		out.material_override = bucket["mat"]
		out.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if bool(bucket["shadow"]) \
			else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(out)
		index += 1
	return victims.size()

static func _collect_into(mi: MeshInstance3D, xform: Transform3D, buckets: Dictionary) -> void:
	var mat := mi.material_override
	var shadow := mi.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF and not is_see_through(mat)
	var key := "%d|%s" % [mat.get_instance_id(), "1" if shadow else "0"]
	if not buckets.has(key):
		buckets[key] = {"mat": mat, "shadow": shadow, "verts": [], "normals": []}
	var bucket: Dictionary = buckets[key]
	var verts: Array = bucket["verts"]
	var normals: Array = bucket["normals"]
	var basis := xform.basis
	var n_basis := basis.inverse().transposed()
	var mesh := mi.mesh
	for s in mesh.get_surface_count():
		if mesh is ArrayMesh and (mesh as ArrayMesh).surface_get_primitive_type(s) != Mesh.PRIMITIVE_TRIANGLES:
			continue
		var arrays := mesh.surface_get_arrays(s)
		var src_v: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		if src_v.is_empty():
			continue
		var src_n = arrays[Mesh.ARRAY_NORMAL]
		var src_i = arrays[Mesh.ARRAY_INDEX]
		var has_n: bool = src_n is PackedVector3Array and (src_n as PackedVector3Array).size() == src_v.size()
		if src_i is PackedInt32Array and (src_i as PackedInt32Array).size() > 0:
			for idx in src_i:
				verts.append(xform * src_v[idx])
				normals.append((n_basis * (src_n as PackedVector3Array)[idx]).normalized() if has_n else Vector3.UP)
		else:
			for i in src_v.size():
				verts.append(xform * src_v[i])
				normals.append((n_basis * (src_n as PackedVector3Array)[i]).normalized() if has_n else Vector3.UP)
	bucket["verts"] = verts
	bucket["normals"] = normals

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
