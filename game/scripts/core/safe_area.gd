class_name SafeAreaUtil
extends RefCounted
## 安全区与软键盘避让纯函数（无头可测）。

static func compute_margins(safe_rect: Rect2i, win_size: Vector2i, vp_size: Vector2, min_pad: Vector4 = Vector4(16, 12, 16, 12)) -> Dictionary:
	if win_size.x <= 0 or win_size.y <= 0 or safe_rect.size.x <= 0 or safe_rect.size.y <= 0:
		return {"left": int(min_pad.x), "top": int(min_pad.y), "right": int(min_pad.z), "bottom": int(min_pad.w)}
	var sx: float = vp_size.x / float(win_size.x)
	var sy: float = vp_size.y / float(win_size.y)
	return {
		"left": maxi(int(min_pad.x), ceili(float(safe_rect.position.x) * sx)),
		"top": maxi(int(min_pad.y), ceili(float(safe_rect.position.y) * sy)),
		"right": maxi(int(min_pad.z), ceili(float(win_size.x - safe_rect.end.x) * sx)),
		"bottom": maxi(int(min_pad.w), ceili(float(win_size.y - safe_rect.end.y) * sy)),
	}


static func compute_keyboard_inset(kb_px: int, win_h: int, vp_h: float) -> int:
	if kb_px <= 0 or win_h <= 0:
		return 0
	return ceili(float(kb_px) * (vp_h / float(win_h)))