shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

// 卡通分色：把 N·L 量化成几档，再用阴影色到白色的渐变混出赛璐璐感。
uniform vec4 albedo : source_color = vec4(0.8, 0.8, 0.8, 1.0);
uniform float bands = 3.0;
uniform vec3 shade_tint : source_color = vec3(0.42, 0.48, 0.60);
uniform float ambient = 0.34;
uniform float spec_strength = 0.18;
uniform float rim_strength = 0.25;
uniform vec3 rim_color : source_color = vec3(1.0, 0.97, 0.90);
uniform float metallic_amount = 0.0;
uniform float roughness_amount = 0.6;

void fragment() {
	ALBEDO = albedo.rgb;
	METALLIC = metallic_amount;
	ROUGHNESS = roughness_amount;
	// 环境补光：没有直射光也别全黑。
	// 注：Godot 4 的 fragment() 里没有 AMBIENT_LIGHT（写成它会编译报 Unknown identifier），
	// 这里用 EMISSION 垫一层，效果等价且无头/Forward+ 都能过。
	EMISSION += albedo.rgb * ambient;
	float rim = pow(clamp(1.0 - dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0), 3.0);
	EMISSION += rim_color * rim * rim_strength;
}

void light() {
	float ndl = clamp(dot(normalize(NORMAL), normalize(LIGHT)), 0.0, 1.0);
	float steps = max(bands, 1.0);
	float q = floor(ndl * steps) / steps;
	vec3 tint = mix(shade_tint, vec3(1.0), q);
	DIFFUSE_LIGHT += tint * ATTENUATION * LIGHT_COLOR / PI;
	// 高光也压成硬边缘
	float spec = pow(clamp(dot(normalize(NORMAL), normalize(mix(LIGHT, VIEW, 0.5))), 0.0, 1.0), 24.0);
	float spec_q = step(0.55, spec) * spec_strength;
	SPECULAR_LIGHT += vec3(spec_q) * ATTENUATION * LIGHT_COLOR;
}
