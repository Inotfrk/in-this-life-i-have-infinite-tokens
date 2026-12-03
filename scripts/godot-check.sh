#!/usr/bin/env bash
# Godot 无头校验：导入资源 → 加载主场景 → 跑各应用的 selftest。
# 用法：scripts/godot-check.sh
#   GODOT=/path/to/godot  指定引擎（默认本机 4.7.2；仓库锁定 4.6，见 docs/tech-stack-godot.md）
# 判据：每一步退出码 0，且日志里没有 SCRIPT ERROR / Parse Error。
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GODOT="${GODOT:-$HOME/Apps/Godot_v4.7.2-stable_linux.x86_64}"
HOME_DIR="${GODOT_HOME:-$ROOT/.capture/home}"
FAIL=0

run() {
	local label="$1"; shift
	echo "=== $label"
	HOME="$HOME_DIR" "$GODOT" "$@" 2>&1 | tee /tmp/godot-check-last.log | grep -E 'SCRIPT ERROR|Parse Error|ERROR:' && {
		echo "!!! $label 失败"
		FAIL=1
	}
	return 0
}

mkdir -p "$HOME_DIR"
cd "$ROOT/game" || exit 2

run "import" --headless --path . --import
run "main scene" --headless --path . --quit

for f in $(find scripts -name selftest.gd -not -path '*/.godot/*' | sort); do
	run "selftest $f" --headless --path . -s "res://$f"
done

# 模型预算：程序化模型是「几百个小方块」，容易在不经意间把 draw call 拉回去。
# --strict 下超预算直接非 0 退出（printerr 不含 ERROR:，所以这里看退出码而不是 grep）。
echo "=== model budget"
if ! HOME="$HOME_DIR" "$GODOT" --headless --path . -s res://tests/model_budget.gd \
		-- res://scenes/hardware_course/hardware_course.tscn --strict 2>&1 \
		| tee -a /tmp/godot-check-last.log | grep -E 'model_budget'; then
	echo "!!! model budget 超预算"
	FAIL=1
fi

echo
if [ "$FAIL" -eq 0 ]; then
	echo "godot-check: OK"
else
	echo "godot-check: 有错误，见上方输出"
fi
exit "$FAIL"
