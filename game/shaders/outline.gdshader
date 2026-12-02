shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled;

// 反向外扩描边（inverted hull）：把网格沿法线放大一圈、只画背面。
uniform vec4 outline_color : source_color = vec4(0.05, 0.07, 0.09, 1.0);
uniform float width : hint_range(0.0, 6.0) = 0.35;
uniform bool scale_with_distance = true;

void vertex() {
	vec3 n = normalize(NORMAL);
	float w = width;
	if (scale_with_distance) {
		float d = length(MODELVIEW_MATRIX[3].xyz - CAMERA_POSITION_WORLD);
		w *= clamp(d / 40.0, 0.35, 3.0);
	}
	VERTEX += n * w;
}

void fragment() {
	ALBEDO = outline_color.rgb;
}
