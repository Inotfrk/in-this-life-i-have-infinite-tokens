class_name Toon
extends RefCounted
## 材质工厂：3 渲 2 的卡通材质 / 描边 / 自发光 / 玻璃。
## 两个应用统一走这里，换风格只改 shaders/toon_ramp.gdshader 与 outline.gdshader。

const TOON_SHADER := "res://shaders/toon_ramp.gdshader"
const OUTLINE_SHADER := "res://shaders/outline.gdshader"

static var _toon_cache: Dictionary = {}
static var _outline_cache: Dictionary = {}

## 卡通材质。opts: bands / ambient / rim / spec / metallic / roughness / shade（阴影色）
static func material(color: Color, opts: Dictionary = {}) -> ShaderMaterial:
	var key := "%s|%s" % [color.to_html(), str(opts)]
	if _toon_cache.has(key):
		return _toon_cache[key]
	var sh := load(TOON_SHADER) as Shader
	if sh == null:
		return null
	var m := ShaderMaterial.new()
	m.shader = sh
	m.set_shader_parameter("albedo", color)
	m.set_shader_parameter("bands", float(opts.get("bands", 3.0)))
	m.set_shader_parameter("ambient", float(opts.get("ambient", 0.34)))
	m.set_shader_parameter("rim_strength", float(opts.get("rim", 0.25)))
	m.set_shader_parameter("spec_strength", float(opts.get("spec", 0.18)))
	m.set_shader_parameter("metallic_amount", float(opts.get("metallic", 0.0)))
	m.set_shader_parameter("roughness_amount", float(opts.get("roughness", 0.6)))
	var shade: Color = opts.get("shade", Color(0.42, 0.48, 0.60))
	m.set_shader_parameter("shade_tint", Vector3(shade.r, shade.g, shade.b))
	_toon_cache[key] = m
	return m

## 不受光的纯色（贴图占位、屏幕、发光片）
## 注意：这里**故意不做缓存**。屏幕 / 指示灯 / 强度块是拿到材质后直接改 albedo 的
## （HcProps.set_screen / set_glow、hc_stages 的高亮），共享一份材质会让所有同色件一起变色。
static func flat(color: Color, unshaded: bool = true, transparent: bool = false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED if unshaded else BaseMaterial3D.SHADING_MODE_PER_PIXEL
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA if transparent else BaseMaterial3D.TRANSPARENCY_DISABLED
	m.cull_mode = BaseMaterial3D.CULL_DISABLED if transparent else BaseMaterial3D.CULL_BACK
	if transparent:
		m.blend_mode = BaseMaterial3D.BLEND_MODE_MIX
	return m

static func glow(color: Color, energy: float = 1.6) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.emission_enabled = true
	m.emission = color
	m.emission_energy_multiplier = energy
	return m

static func glass(color: Color = Color(0.62, 0.70, 0.78), alpha: float = 0.12) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(color.r, color.g, color.b, alpha)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_PER_PIXEL
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.roughness = 0.08
	m.metallic = 0.1
	m.rim_enabled = true
	m.rim = 0.4
	return m

## 反向外扩描边：给已有 MeshInstance3D 挂一个「放大版」子节点。
static func outline(node: MeshInstance3D, color: Color = Color(0.05, 0.07, 0.09), width: float = 0.35) -> MeshInstance3D:
	if node == null or node.mesh == null:
		return null
	var key := "%s|%s" % [color.to_html(), str(width)]
	if not _outline_cache.has(key):
		var sh := load(OUTLINE_SHADER) as Shader
		if sh == null:
			return null
		var m := ShaderMaterial.new()
		m.shader = sh
		m.set_shader_parameter("outline_color", color)
		m.set_shader_parameter("width", width)
		_outline_cache[key] = m
	var hull := MeshInstance3D.new()
	hull.name = "Outline"
	hull.mesh = node.mesh
	hull.material_override = _outline_cache[key]
	hull.extra_cull_margin = 8.0
	hull.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.add_child(hull)
	return hull
