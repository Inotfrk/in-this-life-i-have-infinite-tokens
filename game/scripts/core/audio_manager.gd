extends Node
## AudioManager (autoload, NO class_name). Fully procedural 22050 Hz 16-bit mono SFX.

const MAX_ALARM_DB := -10.0
const MIX_RATE := 22050

const CLICK_PEAK_DB := -16.0
const SUCCESS_PEAK_DB := -12.0
const ALARM_PEAK_DB := -12.0  # must stay <= MAX_ALARM_DB
const FLIP_PEAK_DB := -18.0

var _muted: bool = false
var _alarm_muted: bool = false
var _last_event: String = ""
var _streams: Dictionary = {}
var _players: Dictionary = {}


func _ready() -> void:
	var store: Node = get_node_or_null("/root/AppStore")
	if store != null:
		_muted = bool(store.get_setting("muted", false))
		_alarm_muted = bool(store.get_setting("alarm_muted", false))
	_build_streams()
	for ev in _streams.keys():
		var p := AudioStreamPlayer.new()
		p.stream = _streams[ev] as AudioStream
		p.volume_db = 0.0
		p.bus = "Master"
		add_child(p)
		_players[ev] = p


func _build_streams() -> void:
	if not _streams.is_empty():
		return
	_streams["click"] = _make_wav(_click_samples())
	_streams["success"] = _make_wav(_success_samples())
	_streams["alarm"] = _make_wav(_alarm_samples())
	_streams["flip"] = _make_wav(_flip_samples())


## Exposed for tests.
func get_stream(event: String) -> AudioStreamWAV:
	_build_streams()
	return _streams.get(event) as AudioStreamWAV


# ------------------------------------------------------------------ playback
func play_click() -> void:
	_play("click")


func play_success() -> void:
	_play("success")


func play_alarm() -> void:
	if _muted or _alarm_muted:
		return
	_play("alarm")


func play_flip() -> void:
	_play("flip")


func _play(event: String) -> void:
	if _muted:
		return
	_last_event = event
	var p: AudioStreamPlayer = _players.get(event) as AudioStreamPlayer
	if p != null and p.is_inside_tree():
		p.play()


func set_muted(enabled: bool) -> void:
	_muted = enabled
	if enabled:
		_stop_all()
	_persist("muted", enabled)


func set_alarm_muted(enabled: bool) -> void:
	_alarm_muted = enabled
	if enabled:
		var p: AudioStreamPlayer = _players.get("alarm") as AudioStreamPlayer
		if p != null:
			p.stop()
	_persist("alarm_muted", enabled)


func is_muted() -> bool:
	return _muted


func is_alarm_muted() -> bool:
	return _alarm_muted


func get_last_played_event() -> String:
	return _last_event


func _stop_all() -> void:
	for ev in _players.keys():
		var p: AudioStreamPlayer = _players[ev] as AudioStreamPlayer
		if p != null:
			p.stop()


func _persist(key: String, value: Variant) -> void:
	if not is_inside_tree():
		return
	var store: Node = get_node_or_null("/root/AppStore")
	if store != null:
		store.set_setting(key, value)


# ------------------------------------------------------------------ synthesis
static func _db_to_amp(db: float) -> float:
	return pow(10.0, db / 20.0)


static func _make_wav(samples: PackedFloat32Array) -> AudioStreamWAV:
	var bytes := PackedByteArray()
	bytes.resize(samples.size() * 2)
	for i in range(samples.size()):
		var v: int = clampi(int(round(samples[i] * 32767.0)), -32768, 32767)
		bytes[i * 2] = v & 0xFF
		bytes[i * 2 + 1] = (v >> 8) & 0xFF
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = MIX_RATE
	wav.stereo = false
	wav.data = bytes
	return wav


## Smooth attack (3 ms) + exponential decay envelope, 0..1.
static func _env(t: float, dur: float, decay: float) -> float:
	var attack: float = minf(t / 0.003, 1.0)
	var tail: float = clampf((dur - t) / 0.008, 0.0, 1.0)
	return attack * tail * exp(-decay * t / dur)


static func _tri(phase: float) -> float:
	return 4.0 * absf(fposmod(phase, 1.0) - 0.5) - 1.0


static func _tone(freq: float, dur: float, peak_db: float, triangle: bool, decay: float) -> PackedFloat32Array:
	var n: int = int(dur * MIX_RATE)
	var out := PackedFloat32Array()
	out.resize(n)
	var amp: float = _db_to_amp(peak_db)
	for i in range(n):
		var t: float = float(i) / MIX_RATE
		var ph: float = freq * t
		var s: float = _tri(ph) if triangle else sin(TAU * ph)
		out[i] = s * amp * _env(t, dur, decay)
	return out


static func _silence(dur: float) -> PackedFloat32Array:
	var out := PackedFloat32Array()
	out.resize(int(dur * MIX_RATE))
	return out


static func _click_samples() -> PackedFloat32Array:
	return _tone(660.0, 0.045, CLICK_PEAK_DB, false, 4.0)


static func _success_samples() -> PackedFloat32Array:
	var out := _tone(523.0, 0.070, SUCCESS_PEAK_DB, false, 1.5)
	out.append_array(_tone(659.0, 0.110, SUCCESS_PEAK_DB, false, 2.0))
	return out


static func _alarm_samples() -> PackedFloat32Array:
	var out := _tone(330.0, 0.090, minf(ALARM_PEAK_DB, MAX_ALARM_DB), true, 1.2)
	out.append_array(_silence(0.030))
	out.append_array(_tone(260.0, 0.110, minf(ALARM_PEAK_DB, MAX_ALARM_DB), true, 1.2))
	return out


static func _flip_samples() -> PackedFloat32Array:
	var dur := 0.180
	var n: int = int(dur * MIX_RATE)
	var out := PackedFloat32Array()
	out.resize(n)
	var amp: float = _db_to_amp(FLIP_PEAK_DB)
	var phase := 0.0
	for i in range(n):
		var t: float = float(i) / MIX_RATE
		var f: float = lerpf(180.0, 240.0, t / dur)
		phase += f / MIX_RATE
		var swell: float = sin(PI * t / dur)  # soft in/out
		out[i] = sin(TAU * phase) * amp * swell
	return out
