#!/usr/bin/env bash
# 离屏截图：weston headless 合成器 + Godot 渲染后端，用于没有显示器时验收画面。
# 用法：scripts/capture-godot.sh [场景路径] [输出 PNG] [等待帧数]
#   例：scripts/capture-godot.sh res://scenes/app/home.tscn /tmp/home.png 20
# 需要：weston（headless-backend）与能跑 Vulkan 的驱动；Windows 上直接用编辑器/导出的包截图。
# 说明：截图走的是真实的 Forward+ 管线（本机为 lavapipe 软渲染），所以材质、glow、描边都能验。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GODOT="${GODOT:-$HOME/Apps/Godot_v4.7.2-stable_linux.x86_64}"
SCENE="${1:-res://scenes/app/home.tscn}"
FRAMES="${3:-20}"
OUT="${2:-$ROOT/.capture/shot.png}"
case "$OUT" in
	/*) ;;
	*) OUT="$ROOT/$OUT" ;;
esac
RT="$ROOT/.capture/rt"
mkdir -p "$RT" "$(dirname "$OUT")" "$ROOT/.capture/home"

XDG_RUNTIME_DIR="$RT" weston --backend=headless-backend.so --socket=wl-capture \
	--width=1024 --height=768 --idle-time=0 >"$RT/weston.log" 2>&1 &
WPID=$!
trap 'kill "$WPID" 2>/dev/null || true' EXIT

for _ in $(seq 1 60); do
	[ -S "$RT/wl-capture" ] && break
	sleep 0.2
done

cd "$ROOT/game"
WAYLAND_DISPLAY=wl-capture XDG_RUNTIME_DIR="$RT" HOME="$ROOT/.capture/home" \
	"$GODOT" --path . -s res://scripts/tools/capture.gd -- "$SCENE" "$OUT" "$FRAMES" 2>&1 \
	| grep -v -E 'audio_driver_alsa|all audio drivers|audio_server.cpp|dummy driver' || true
