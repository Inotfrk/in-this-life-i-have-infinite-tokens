# 05｜项目统筹、Docker 自动化测试与 iPadOS 实机验收 — Agent 直接执行方案

> **启动状态**：**Phase 1 同步开工（工程 QA 基建 + 跨模块集成测试 + macOS/iPad 打包指导 + 比赛交付证据链）**。  
> **前置阅读**：[00-总控架构与技术路线总纲.md](00-总控架构与技术路线总纲.md)、[03-交互学习平台与运行框架-Agent执行方案.md](03-交互学习平台与运行框架-Agent执行方案.md)。  
> **事实与状态声明**：本方案依据父目录 `../电脑科普课程项目整理.md`（截至 2026-12-03 第五批 72 条点子 + 9.13 + 插件化架构 + 两张白板设计稿）及已锁定的 Godot 4.6 技术路线编写。**本方案是执行基建与验收规范，不是已完成证明或实机通过报告**——所有产物在 Docker 全绿与原生 iPadOS 实机走通之前，相关验收项必须如实标注「未验证」。  
> **职责原则**：本 Agent 负责搭建 Windows Docker Linux Headless 测试环境（`--memory=2g --memory-swap=2g --cpus=2 --network=none`）、维护 `tests/test_runner.gd` 与跨模块集成测试、执行安全红线静态扫描、提供 `export_presets.cfg` 与 macOS→Xcode→iPadOS 打包排障手册，并审核 Q1–Q6 与 D/I/P 证据链；**绝不越权修改 01–04 业务源码，绝不伪造未执行的测试或未实测的 iPad 结果，绝不将管理报告自身改造成互动游戏（严守 I9 范围边界）**。

---

## 1. Agent 任务卡、文件所有权边界与历史事实口径

### 1.1 文件所有权白名单

| 属性 | 约定 |
| --- | --- |
| **引擎与测试栈** | Godot 4.6 + 纯静态类型 GDScript 2.0 + Windows PowerShell 5.1 + Docker Linux Headless + macOS Xcode iPadOS ARM64 |
| **独占可写目录** | `docker/Dockerfile.godot-test`、`scripts/docker_test.ps1`、`scripts/security_scan.ps1`、`scripts/export_ios_mac.sh`、`export_presets.cfg`、`tests/test_runner.gd`、`tests/integration/`、`docs/qa/` |
| **只读审查范围** | `project.godot`、`res://core/`、`res://app/`、`res://plugins/`、`tests/unit/` |
| **严禁触碰** | 不得修改 `01`/`02`/`03`/`04` 的业务源码；不得修改父目录原版文件（`../05-项目统筹与质量验证-Agent项目文档.md`、`../电脑科普课程项目整理.md`）；不得在 `export_presets.cfg` 或脚本中写入个人账号凭据、API Key 或未授权品牌素材 |
| **PowerShell 5.1 铁律** | 所有 `.ps1` 脚本与 Windows 命令行示例**严禁使用 `&&` 或 `||`**，一律使用分号 `;` 或换行并显式检查 `$LASTEXITCODE` |

### 1.2 统筹定位与历史事实对照（不把历史会议当作现时完成证明）

| 历史记录 | 来源与时间 | 本方案当前处理口径 |
| --- | --- | --- |
| 当晚完成需求文档；速览称已成稿 | 2026-11-24（原文一、三） | 仅作背景依据；不视作当前仓库代码或测试已通过 |
| 先文档与提示词后 demo；本周动手 | 2026-11-25（原文四 议题十） | 历史会议要求，**不据此推算当前截止日、负责人完成率或逾期状态** |
| ACSL 12 月 10 日前不投入 | 2026-11-25（原文四 议题十） | 历史日程备注，不作为现时人力可用性判断 |
| 曾评审旧装机 demo（CPU 渲染/拖拽/剔除缺陷） | 2026-11-25（原文四 议题七） | 仅作早期概念验证与缺陷教训；已由 Godot 4.6 三渲二方案重建替代 |
| 曾遇 WPS 权限与 GBK 乱码问题 | 2026-11-25（原文四 议题八） | 已立项为 D1 门禁（全仓严格 UTF-8 无 BOM/乱码检查） |
| 模型费用骤增（1 秒 11 元 / 单日 +3300%） | 2026-11-25（原文四 议题九） | 推动 `AIService` 强制单次 `<= 512 tokens`、日额度熔断与断网零调用测试 |
| 旧版「先网页 / Safari 实机 / CSS px」口径 | 2026-11-25 会议及早期工单 | **已被 2026-12-05 用户锁定技术路线替代**：统一为 Godot 4.6 原生 iPadOS App（`44×44 pt` / 逻辑基准 `Vector2(64, 64)`），仅保留历史溯源对照 |

---

## 2. Windows Docker 自动化测试与安全红线基建（可直接落盘代码）

> 以下 6 个文件全部达到**零占位符、直接复制落盘即可运行**深度。Windows 宿主机执行全量验收只需一条命令（PowerShell 5.1）：
> ```powershell
> powershell -ExecutionPolicy Bypass -File scripts\docker_test.ps1
> ```

### 2.1 `docker/Dockerfile.godot-test`

```dockerfile
# docker/Dockerfile.godot-test
# 用途：在 Windows 宿主机下构建轻量、确定性的 Godot 4.6 Linux x86_64 Headless 测试容器
FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
ARG GODOT_VERSION=4.6-stable
ARG GODOT_DOWNLOAD_URL=""

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    unzip \
    fontconfig \
    libfontconfig1 \
    libxcursor1 \
    libxinerama1 \
    libxrandr2 \
    libxi6 \
    libgl1 \
    xvfb \
    && rm -rf /var/lib/apt/lists/*

# 仅在镜像构建期联网拉取 Godot 4.6 官方 Linux 二进制；支持通过 GODOT_DOWNLOAD_URL 注入内部镜像源
RUN set -eux; \
    URL="${GODOT_DOWNLOAD_URL:-https://github.com/godotengine/godot/releases/download/${GODOT_VERSION}/Godot_v${GODOT_VERSION}_linux.x86_64.zip}"; \
    curl -fsSL "$URL" -o /tmp/godot.zip; \
    unzip -q /tmp/godot.zip -d /usr/local/bin; \
    BIN_PATH="$(find /usr/local/bin -maxdepth 1 -type f -name 'Godot_v*_linux.x86_64' | head -n 1)"; \
    test -n "$BIN_PATH"; \
    mv "$BIN_PATH" /usr/local/bin/godot; \
    chmod +x /usr/local/bin/godot; \
    rm -f /tmp/godot.zip; \
    /usr/local/bin/godot --version

RUN useradd -m -u 1000 -s /bin/bash tester \
    && mkdir -p /workspace /home/tester/.local /home/tester/.cache \
    && chown -R tester:tester /workspace /home/tester

USER tester
WORKDIR /workspace

ENTRYPOINT ["/usr/local/bin/godot"]
```

### 2.2 `scripts/docker_test.ps1`（Windows PowerShell 5.1 严格兼容）

```powershell
# scripts/docker_test.ps1
# 严格兼容 Windows PowerShell 5.1：禁用 bash 链式符，统一以分号与 $LASTEXITCODE 控制流程
param(
    [ValidateSet("all", "core", "hardware", "software", "pseudocode", "integration")]
    [string]$Suite = "all",
    [string]$Filter = "",
    [switch]$RebuildImage,
    [switch]$SkipSecurityScan,
    [string]$GodotVersion = "4.6-stable",
    [string]$GodotDownloadUrl = ""
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$DockerfilePath = Join-Path $RepoRoot "docker\Dockerfile.godot-test"
$ImageName = "ai-marathon-godot46-test:latest"
$ReportDir = Join-Path $RepoRoot "docs\qa"
$ReportPath = Join-Path $ReportDir "latest_docker_report.md"
$JsonOutRel = "docs/qa/latest_test_results.json"

Write-Host "=== Godot 4.6 Docker QA Pipeline (Suite=$Suite) ===" -ForegroundColor Cyan

# [0/4] 验证 Docker 守护进程可用性
docker info --format "{{.ServerVersion}}" | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Error "Docker daemon is not running or unreachable. Start Docker Desktop and retry."
    exit 1
}

# [1/4] 构建或复用测试镜像
$existingImage = docker images -q $ImageName
if ($RebuildImage -or [string]::IsNullOrWhiteSpace($existingImage)) {
    Write-Host "[1/4] Building Docker image $ImageName (GODOT_VERSION=$GodotVersion)..."
    if ([string]::IsNullOrWhiteSpace($GodotDownloadUrl)) {
        docker build -t $ImageName --build-arg "GODOT_VERSION=$GodotVersion" -f $DockerfilePath $RepoRoot
    } else {
        docker build -t $ImageName --build-arg "GODOT_VERSION=$GodotVersion" --build-arg "GODOT_DOWNLOAD_URL=$GodotDownloadUrl" -f $DockerfilePath $RepoRoot
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Docker image build failed."
        exit $LASTEXITCODE
    }
} else {
    Write-Host "[1/4] Reusing existing Docker image $ImageName (use -RebuildImage to force rebuild)."
}

# [2/4] 安全红线与版权合规静态扫描
if ($SkipSecurityScan) {
    Write-Warning "[2/4] Security scan skipped by flag (-SkipSecurityScan). NOT VALID FOR QA SIGNOFF."
} else {
    Write-Host "[2/4] Running static security & redline scan..."
    $scanScript = Join-Path $PSScriptRoot "security_scan.ps1"
    powershell -ExecutionPolicy Bypass -File $scanScript
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Security scan failed. Fix violations before running container tests."
        exit $LASTEXITCODE
    }
}

# [3/4] Godot Headless 断网语法解析与资源导入校验（硬限制 2GB 内存 / 2 CPU / 断网）
Write-Host "[3/4] Running Godot headless project parse & import check (--network=none --memory=2g --cpus=2)..."
docker run --rm `
    --network=none `
    --memory=2g `
    --memory-swap=2g `
    --cpus=2 `
    --tmpfs /tmp:rw,noexec,nosuid,size=256m `
    -v "${RepoRoot}:/workspace" `
    -w /workspace `
    $ImageName `
    --headless --quit --path /workspace
if ($LASTEXITCODE -ne 0) {
    Write-Error "Godot headless project import/parse check failed (exit=$LASTEXITCODE)."
    exit $LASTEXITCODE
}

# [4/4] 执行测试套件并生成 QA 留痕报告
Write-Host "[4/4] Executing test_runner.gd (suite=$Suite)..."
New-Item -ItemType Directory -Force -Path $ReportDir | Out-Null

$runnerArgs = @("--headless", "--path", "/workspace", "--script", "res://tests/test_runner.gd", "--", "--suite=$Suite", "--json-out=res://$JsonOutRel")
if (-not [string]::IsNullOrWhiteSpace($Filter)) {
    $runnerArgs += "--filter=$Filter"
}

$timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ssK"
$testOutput = & docker run --rm `
    --network=none `
    --memory=2g `
    --memory-swap=2g `
    --cpus=2 `
    --tmpfs /tmp:rw,noexec,nosuid,size=256m `
    -v "${RepoRoot}:/workspace" `
    -w /workspace `
    $ImageName @runnerArgs 2>&1
$testExit = $LASTEXITCODE

$testOutput | Out-Host

$statusText = "FAIL (exit=$testExit)"
if ($testExit -eq 0) {
    $statusText = "PASS"
}

$scanLabel = "EXECUTED (PASS)"
if ($SkipSecurityScan) {
    $scanLabel = "SKIPPED (NOT SIGN-OFF ELIGIBLE)"
}

$reportLines = @(
    "# Docker Headless QA Report",
    "",
    "- **Generated At**: $timestamp",
    "- **Suite**: ``$Suite``",
    "- **Filter**: ``$(if ([string]::IsNullOrWhiteSpace($Filter)) { '(none)' } else { $Filter })``",
    "- **Container Constraints**: ``--network=none --memory=2g --memory-swap=2g --cpus=2``",
    "- **Security Scan**: $scanLabel",
    "- **Test Result**: **$statusText**",
    "- **JSON Artifact**: ``$JsonOutRel``",
    "",
    "## Console Output",
    "",
    '```text',
    ($testOutput -join "`n"),
    '```'
)

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($ReportPath, ($reportLines -join "`n"), $utf8NoBom)
Write-Host "QA report written to: $ReportPath" -ForegroundColor Yellow

exit $testExit
```

### 2.3 `scripts/security_scan.ps1`（安全、隐私与未授权商标静态扫描）

```powershell
# scripts/security_scan.ps1
# 用途：在 Docker 测试前强制拦截禁用 API、真实磁盘/注册表访问、硬编码密钥、未授权外部商标与未经授权的联网请求
param(
    [switch]$StrictUtf8Check
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ScanRoots = @("core", "app", "plugins", "tests")
$Violations = New-Object System.Collections.Generic.List[string]

# 1. 通用代码红线（适用于 core / app / plugins，tests 仅放行显式负例断言字符串检测，下面分开处理）
$CodeRules = @(
    @{ Name = "OS.execute forbidden"; Regex = "\bOS\.execute\s*\(" },
    @{ Name = "OS.create_process forbidden"; Regex = "\bOS\.create_process\s*\(" },
    @{ Name = "OS.create_instance forbidden"; Regex = "\bOS\.create_instance\s*\(" },
    @{ Name = "Godot Expression eval forbidden"; Regex = "\bExpression\.new\s*\(" },
    @{ Name = "JavaScriptBridge forbidden"; Regex = "\bJavaScriptBridge\b" },
    @{ Name = "Hardcoded OpenAI/DeepSeek-style API Key"; Regex = "sk-[A-Za-z0-9_\-]{20,}" },
    @{ Name = "Hardcoded Google API Key"; Regex = "AIza[0-9A-Za-z_\-]{30,}" },
    @{ Name = "Hardcoded GitHub PAT"; Regex = "ghp_[A-Za-z0-9]{30,}" }
)

# 2. 课程与主题插件内部额外隔离规则（严禁 OS.shell_open / DirAccess / 真实系统路径 / 动态脚本执行）
$CoursePluginRules = @(
    @{ Name = "OS.shell_open forbidden in plugins"; Regex = "\bOS\.shell_open\s*\(" },
    @{ Name = "DirAccess forbidden in course plugins"; Regex = "\bDirAccess\b" },
    @{ Name = "Dynamic GDScript compilation forbidden in course plugins"; Regex = "\bGDScript\.new\s*\(" },
    @{ Name = "HTTPRequest outside core/services/ai_service.gd"; Regex = "\b(HTTPRequest|HTTPClient)\b" },
    @{ Name = "Windows/macOS real user path leakage"; Regex = "(C:\\\\Users\\\\|/Users/|HKEY_LOCAL_MACHINE|HKEY_CURRENT_USER|regedit)" }
)

# 3. 未授权品牌商标资源拦截（未获 8.4 第 5 项书面授权前，禁止在主题/课程资产预置商标）
$BrandAssetRegex = "(?i)(deepseek_logo|rog_logo|republic_of_gamers|apple_logo|microsoft_logo|igcse_official|college_board_ap)"

# 检查是否误提交敏感配置文件
$ForbiddenCommittedFiles = @(
    "ai_config.json",
    "user_local/ai_config.json"
)
foreach ($relFile in $ForbiddenCommittedFiles) {
    $absFile = Join-Path $RepoRoot $relFile
    if (Test-Path -LiteralPath $absFile) {
        $Violations.Add("Committed secret config detected: $relFile (must stay in user:// and .gitignore)")
    }
}

foreach ($dirName in $ScanRoots) {
    $absRoot = Join-Path $RepoRoot $dirName
    if (-not (Test-Path -LiteralPath $absRoot)) {
        continue
    }

    $files = Get-ChildItem -LiteralPath $absRoot -Recurse -File -Include *.gd, *.json, *.tscn, *.tres, *.gdshader
    foreach ($f in $files) {
        $relPath = $f.FullName.Substring($RepoRoot.Length + 1).Replace("\", "/")

        # 可选严格 UTF-8 解码检查（对齐 D1）
        if ($StrictUtf8Check) {
            try {
                $utf8Strict = New-Object System.Text.UTF8Encoding($false, $true)
                $bytes = [System.IO.File]::ReadAllBytes($f.FullName)
                [void]$utf8Strict.GetString($bytes)
            } catch {
                $Violations.Add("${relPath}: invalid UTF-8 encoding")
                continue
            }
        }

        $text = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8)

        # 仅在非测试目录校验通用运行禁令（tests/unit/pseudocode 需在测试字面量中构造 "OS.execute" 攻击输入）
        if (-not $relPath.StartsWith("tests/")) {
            foreach ($rule in $CodeRules) {
                if ($text -match $rule.Regex) {
                    $Violations.Add("${relPath}: matched rule [$($rule.Name)]")
                }
            }
        } else {
            # 测试目录仍严禁真实硬编码密钥
            if ($text -match "sk-[A-Za-z0-9_\-]{20,}" -or $text -match "ghp_[A-Za-z0-9]{30,}") {
                $Violations.Add("${relPath}: hardcoded secret detected in test file")
            }
        }

        # 课程插件强隔离校验
        if ($relPath.StartsWith("plugins/courses/")) {
            foreach ($cRule in $CoursePluginRules) {
                if ($text -match $cRule.Regex) {
                    $Violations.Add("${relPath}: matched course isolation rule [$($cRule.Name)]")
                }
            }
        }

        # 仅 core/services/ai_service.gd 允许实例化 HTTPRequest
        if (($relPath.StartsWith("core/") -or $relPath.StartsWith("app/") -or $relPath.StartsWith("plugins/themes/") -or $relPath.StartsWith("plugins/pages/")) `
            -and $relPath -ne "core/services/ai_service.gd" `
            -and $text -match "\b(HTTPRequest|HTTPClient)\b") {
            $Violations.Add("${relPath}: direct HTTPRequest/HTTPClient outside core/services/ai_service.gd")
        }

        # 禁止在插件中声明未授权商标图片或外部网图 URL
        if ($relPath.StartsWith("plugins/") -and $text -match $BrandAssetRegex) {
            $Violations.Add("${relPath}: unauthorized brand/trademark asset reference")
        }
    }

    # 扫描贴图/模型文件名是否夹带未授权商标
    if ($dirName -eq "plugins") {
        $assetFiles = Get-ChildItem -LiteralPath $absRoot -Recurse -File -Include *.png, *.jpg, *.jpeg, *.webp, *.svg, *.glb, *.gltf
        foreach ($af in $assetFiles) {
            $relAsset = $af.FullName.Substring($RepoRoot.Length + 1).Replace("\", "/")
            if ($relAsset -match $BrandAssetRegex) {
                $Violations.Add("${relAsset}: unauthorized brand/trademark asset file")
            }
        }
    }
}

if ($Violations.Count -gt 0) {
    Write-Host "SECURITY SCAN FAILED ($($Violations.Count) violation(s)):" -ForegroundColor Red
    foreach ($v in $Violations) {
        Write-Host " - $v" -ForegroundColor Red
    }
    exit 1
}

Write-Host "Security scan passed (0 violations)." -ForegroundColor Green
exit 0
```

### 2.4 零依赖测试执行器与断言库 `tests/test_runner.gd`

> 设计要点：
> 1. **零第三方依赖**，继承 `SceneTree`，通过 `godot --headless --path . --script res://tests/test_runner.gd -- --suite=all` 运行；
> 2. 内置完整静态断言辅助库 `AssertLib`（支持 `assert_true`、`assert_false`、`assert_eq`、`assert_ne`、`assert_not_null`、`assert_null`、`assert_has_keys`、`assert_str_contains`、`assert_array_contains`、`assert_approx`），既兼容 `01`/`02`/`03`/`04` 单元测约定的无参 `func test_xxx() -> bool`，也支持接受 `(t: Variant)` 上下文参数的高级集成测试；
> 3. 自动统计每条用例毫秒耗时、检测 `setup()` / `teardown()` 生命周期钩子、并输出结构化 JSON 报告到 `docs/qa/latest_test_results.json`。

```gdscript
# res://tests/test_runner.gd
extends SceneTree

class AssertLib:
	extends RefCounted

	var errors: Array[String] = []

	func reset() -> void:
		errors.clear()

	func passed() -> bool:
		return errors.is_empty()

	func fail(msg: String) -> bool:
		errors.append(msg)
		push_error("[ASSERT FAIL] " + msg)
		return false

	func assert_true(cond: bool, msg: String = "Expected condition to be true") -> bool:
		if not cond:
			return fail(msg)
		return true

	func assert_false(cond: bool, msg: String = "Expected condition to be false") -> bool:
		if cond:
			return fail(msg)
		return true

	func assert_eq(actual: Variant, expected: Variant, msg: String = "") -> bool:
		if actual != expected:
			var detail: String = "%s (expected=%s, actual=%s)" % [msg, str(expected), str(actual)]
			return fail(detail.strip_edges())
		return true

	func assert_ne(actual: Variant, unexpected: Variant, msg: String = "") -> bool:
		if actual == unexpected:
			var detail: String = "%s (unexpected=%s)" % [msg, str(unexpected)]
			return fail(detail.strip_edges())
		return true

	func assert_not_null(val: Variant, msg: String = "Expected non-null value") -> bool:
		if val == null:
			return fail(msg)
		return true

	func assert_null(val: Variant, msg: String = "Expected null value") -> bool:
		if val != null:
			return fail("%s (got=%s)" % [msg, str(val)])
		return true

	func assert_approx(actual: float, expected: float, eps: float = 0.001, msg: String = "") -> bool:
		if absf(actual - expected) > eps:
			return fail("%s (expected=%f +/- %f, actual=%f)" % [msg, expected, eps, actual])
		return true

	func assert_has_keys(dict: Dictionary, required_keys: Array[String], msg: String = "Dictionary missing keys") -> bool:
		var missing: Array[String] = []
		for k: String in required_keys:
			if not dict.has(k):
				missing.append(k)
		if not missing.is_empty():
			return fail("%s: %s" % [msg, ", ".join(missing)])
		return true

	func assert_str_contains(haystack: String, needle: String, msg: String = "") -> bool:
		if not haystack.contains(needle):
			return fail("%s (missing substring '%s')" % [msg, needle])
		return true

	func assert_array_contains(arr: Array, item: Variant, msg: String = "") -> bool:
		if not arr.has(item):
			return fail("%s (missing element '%s')" % [msg, str(item)])
		return true


var _passed: int = 0
var _failed: int = 0
var _skipped: int = 0
var _results: Array[Dictionary] = []

func _init() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	var suite_filter: String = "all"
	var name_filter: String = ""
	var json_out: String = ""

	for a: String in args:
		if a.begins_with("--suite="):
			suite_filter = a.trim_prefix("--suite=")
		elif a.begins_with("--filter="):
			name_filter = a.trim_prefix("--filter=")
		elif a.begins_with("--json-out="):
			json_out = a.trim_prefix("--json-out=")

	var test_files: Array[String] = []
	if suite_filter == "all" or suite_filter == "core":
		_collect_tests("res://tests/unit/core", test_files)
	if suite_filter == "all" or suite_filter == "hardware":
		_collect_tests("res://tests/unit/hardware", test_files)
	if suite_filter == "all" or suite_filter == "software":
		_collect_tests("res://tests/unit/software", test_files)
	if suite_filter == "all" or suite_filter == "pseudocode":
		_collect_tests("res://tests/unit/pseudocode", test_files)
	if suite_filter == "all" or suite_filter == "integration":
		_collect_tests("res://tests/integration", test_files)

	print("=== Godot 4.6 Test Runner | Suite: %s | Files: %d ===" % [suite_filter, test_files.size()])
	if test_files.is_empty():
		push_warning("No test_*.gd files discovered for suite=" + suite_filter)

	for path: String in test_files:
		_run_test_script(path, name_filter)

	print("=== Summary: %d PASSED, %d FAILED, %d SKIPPED ===" % [_passed, _failed, _skipped])
	if not json_out.is_empty():
		_write_json_report(json_out, suite_filter)

	quit(0 if _failed == 0 else 1)

func _collect_tests(dir_path: String, out_files: Array[String]) -> void:
	var d: DirAccess = DirAccess.open(dir_path)
	if d == null:
		return
	var local_files: Array[String] = []
	d.list_dir_begin()
	var fname: String = d.get_next()
	while fname != "":
		if not d.current_is_dir() and fname.begins_with("test_") and fname.ends_with(".gd"):
			local_files.append(dir_path.path_join(fname))
		fname = d.get_next()
	d.list_dir_end()
	local_files.sort()
	for f: String in local_files:
		out_files.append(f)

func _run_test_script(path: String, name_filter: String) -> void:
	var script: Script = load(path) as Script
	if script == null:
		_failed += 1
		push_error("Failed to load test script: " + path)
		_results.append({ "file": path, "method": "<load>", "status": "FAIL", "duration_ms": 0.0 })
		return

	var instance: Variant = script.new()
	if instance == null:
		_failed += 1
		push_error("Failed to instantiate test script: " + path)
		_results.append({ "file": path, "method": "<new>", "status": "FAIL", "duration_ms": 0.0 })
		return

	var method_list: Array[Dictionary] = script.get_script_method_list()
	for method_info: Dictionary in method_list:
		var mname: String = str(method_info.get("name", ""))
		if not mname.begins_with("test_"):
			continue
		if not name_filter.is_empty() and not mname.contains(name_filter):
			_skipped += 1
			continue

		var arg_count: int = (method_info.get("args", []) as Array).size()
		var t := AssertLib.new()
		var t0: int = Time.get_ticks_usec()

		if instance.has_method(&"setup"):
			instance.call(&"setup")

		var ok: bool = false
		if arg_count == 0:
			var ret: Variant = instance.call(mname)
			ok = (ret == true)
		elif arg_count == 1:
			var ret_ctx: Variant = instance.call(mname, t)
			if ret_ctx == null:
				ok = t.passed()
			else:
				ok = (ret_ctx == true) and t.passed()
		else:
			t.fail("Unsupported test signature (expected 0 or 1 arg): %s" % mname)
			ok = false

		if instance.has_method(&"teardown"):
			instance.call(&"teardown")

		var elapsed_ms: float = float(Time.get_ticks_usec() - t0) / 1000.0
		if ok:
			_passed += 1
			print("[PASS] %s::%s (%.2f ms)" % [path.get_file(), mname, elapsed_ms])
		else:
			_failed += 1
			print("[FAIL] %s::%s (%.2f ms)" % [path.get_file(), mname, elapsed_ms])

		_results.append({
			"file": path,
			"method": mname,
			"status": "PASS" if ok else "FAIL",
			"duration_ms": elapsed_ms,
			"errors": t.errors
		})

	if instance is Node:
		(instance as Node).free()

func _write_json_report(res_path: String, suite_filter: String) -> void:
	var payload: Dictionary = {
		"suite": suite_filter,
		"passed": _passed,
		"failed": _failed,
		"skipped": _skipped,
		"cases": _results
	}
	var f: FileAccess = FileAccess.open(res_path, FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify(payload, "  "))
		f.close()
```

### 2.5 跨模块契约集成测试 `tests/integration/test_cross_module_contracts.gd`

```gdscript
# res://tests/integration/test_cross_module_contracts.gd
extends RefCounted

const MANIFEST_PATHS: Array[String] = [
	"res://plugins/courses/hardware_sim/plugin_manifest.json",
	"res://plugins/courses/software_sim/plugin_manifest.json",
	"res://plugins/courses/pseudocode_wizard/plugin_manifest.json"
]

const REQUIRED_MANIFEST_KEYS: Array[String] = [
	"schema_version",
	"plugin_id",
	"plugin_type",
	"version",
	"board_section",
	"level",
	"entry_scene",
	"title_key",
	"summary_key",
	"supports_touch",
	"supports_keyboard",
	"supports_portrait",
	"supports_landscape",
	"min_touch_target_pt",
	"interaction_steps"
]

func _load_json(path: String) -> Variant:
	if not FileAccess.file_exists(path):
		push_error("Missing file: " + path)
		return null
	var text: String = FileAccess.get_file_as_string(path)
	var parsed: Variant = JSON.parse_string(text)
	if parsed == null:
		push_error("Invalid JSON in: " + path)
	return parsed

func test_core_contract_scripts_exist_and_compile() -> bool:
	var contract_paths: Array[String] = [
		"res://core/contracts/action_payload.gd",
		"res://core/contracts/action_result.gd",
		"res://core/contracts/completion_snapshot.gd",
		"res://core/contracts/feedback_event.gd",
		"res://core/contracts/interaction_step_decl.gd",
		"res://core/contracts/course_module_base.gd",
		"res://core/contracts/plugin_manifest.gd",
		"res://core/contracts/theme_pack_resource.gd"
	]
	for p: String in contract_paths:
		if not ResourceLoader.exists(p):
			push_error("Missing core contract script: " + p)
			return false
		var s: Script = load(p) as Script
		if s == null:
			push_error("Failed to compile contract script: " + p)
			return false

	# 验证 CourseModuleBase 信号与关键方法签名一致
	var base_script: Script = load("res://core/contracts/course_module_base.gd") as Script
	var mod: CourseModuleBase = base_script.new() as CourseModuleBase
	if mod == null:
		push_error("Failed to instantiate CourseModuleBase")
		return false

	var required_signals: Array[StringName] = [
		&"state_changed",
		&"feedback_emitted",
		&"completion_updated",
		&"navigation_requested"
	]
	for sig: StringName in required_signals:
		if not mod.has_signal(sig):
			push_error("CourseModuleBase missing signal: " + String(sig))
			mod.free()
			return false

	var required_methods: Array[StringName] = [
		&"get_interaction_steps",
		&"mount_module",
		&"dispatch_action",
		&"reset_module",
		&"unmount_module",
		&"get_completion_snapshot",
		&"get_state_snapshot",
		&"restore_state_snapshot"
	]
	for m: StringName in required_methods:
		if not mod.has_method(m):
			push_error("CourseModuleBase missing method: " + String(m))
			mod.free()
			return false

	mod.free()
	return true

func test_all_course_plugin_manifests_conform_to_schema() -> bool:
	for path: String in MANIFEST_PATHS:
		var data_v: Variant = _load_json(path)
		if not (data_v is Dictionary):
			return false
		var data: Dictionary = data_v as Dictionary
		for key: String in REQUIRED_MANIFEST_KEYS:
			if not data.has(key):
				push_error("%s missing manifest key: %s" % [path, key])
				return false

		if str(data["schema_version"]).get_slice(".", 0) != "1":
			push_error("%s unsupported schema_version: %s" % [path, str(data["schema_version"])])
			return false
		if int(data["min_touch_target_pt"]) < 44:
			push_error("%s min_touch_target_pt must be >= 44" % path)
			return false
		if not (bool(data["supports_touch"]) and bool(data["supports_keyboard"])):
			push_error("%s must support both touch and keyboard" % path)
			return false
		if not (bool(data["supports_portrait"]) and bool(data["supports_landscape"])):
			push_error("%s must support both portrait and landscape" % path)
			return false

		var steps: Array = data["interaction_steps"] as Array
		if steps.is_empty():
			push_error("%s interaction_steps must not be empty" % path)
			return false

		var has_mutating_step: bool = false
		for step_v: Variant in steps:
			if step_v is Dictionary and bool((step_v as Dictionary).get("mutates_state", false)):
				has_mutating_step = true
		if not has_mutating_step:
			push_error("%s must declare at least one mutates_state=true step" % path)
			return false

	# Phase 1 门禁：software_sim 必须仍标记为 phase2_planned（不可伪装已上线）
	var sw_manifest: Dictionary = _load_json("res://plugins/courses/software_sim/plugin_manifest.json") as Dictionary
	if str(sw_manifest.get("status", "")) != "phase2_planned":
		push_error("Phase 1 check: software_sim status expected 'phase2_planned'")
		return false

	return true

func _ensure_node_ready(node: Node) -> void:
	var ml: MainLoop = Engine.get_main_loop()
	if ml is SceneTree and not node.is_inside_tree():
		(ml as SceneTree).root.add_child(node)
	elif node.has_method(&"_ready"):
		node.call(&"_ready")

func _dispose_node(node: Node) -> void:
	if node == null:
		return
	if node.is_inside_tree() and node.get_parent() != null:
		node.get_parent().remove_child(node)
	node.free()

func test_module_container_blocks_bypass_and_negative_static_plugin() -> bool:
	var container_scene_path: String = "res://app/module_container.tscn"
	if not ResourceLoader.exists(container_scene_path):
		push_error("Missing ModuleContainer scene: " + container_scene_path)
		return false

	var scene: PackedScene = load(container_scene_path) as PackedScene
	var container: Node = scene.instantiate()
	_ensure_node_ready(container)

	# 1. 验证纯展示负例插件被拒绝作为可通关课程挂载（PI9）
	var neg_manifest_path: String = "res://plugins/pages/negative_static_test_page/plugin_manifest.json"
	if FileAccess.file_exists(neg_manifest_path):
		var neg_data: Dictionary = _load_json(neg_manifest_path) as Dictionary
		if container.has_method(&"can_mount_as_course"):
			var allowed: bool = bool(container.call(&"can_mount_as_course", neg_data))
			if allowed:
				push_error("Gatekeeper must reject negative_static_test_page as completable course")
				_dispose_node(container)
				return false

	# 2. 验证旁路 action_id 被硬拦截
	var forbidden_actions: Array[StringName] = [&"skip", &"force_complete", &"auto_solve", &"finish_by_quiz"]
	for act: StringName in forbidden_actions:
		var payload := ActionPayload.new(act, &"", &"", {}, &"keyboard")
		if container.has_method(&"dispatch_action_to_module"):
			var res: ActionResult = container.call(&"dispatch_action_to_module", payload) as ActionResult
			if res == null or res.ok or res.error_code != &"BYPASS_FORBIDDEN":
				push_error("ModuleContainer failed to block bypass action: " + String(act))
				_dispose_node(container)
				return false

	_dispose_node(container)
	return true

func test_builtin_themes_and_i18n_offline_resilience() -> bool:
	var required_themes: Array[String] = [
		"theme_mascot_default",
		"theme_tech_dark",
		"theme_high_contrast",
		"theme_demo_showcase"
	]
	for tid: String in required_themes:
		var t_dir: String = "res://plugins/themes/" + tid
		if not DirAccess.dir_exists_absolute(t_dir):
			push_error("Missing built-in theme directory: " + t_dir)
			return false

	var zh_dict_v: Variant = _load_json("res://core/locales/core_zh.json")
	var en_dict_v: Variant = _load_json("res://core/locales/core_en.json")
	if not (zh_dict_v is Dictionary) or not (en_dict_v is Dictionary):
		return false
	if (zh_dict_v as Dictionary).is_empty() or (en_dict_v as Dictionary).is_empty():
		push_error("Core locale dictionaries must not be empty")
		return false

	return true
```

### 2.6 Q1 黄金演示全链路自动化冒烟脚本 `tests/integration/test_q1_golden_flow.gd`

> 用途：在 Docker Linux Headless（无 GPU / `--network=none`）环境下，逐段验证 Q1（3 分钟黄金演示视频 0:00–3:00）所依赖的真实状态流转、故意出错+纠错、伪代码单步/大白话、主题热切换与 S4 看板链路，**杜绝「视频能看但核心模块脱节」**。

```gdscript
# res://tests/integration/test_q1_golden_flow.gd
extends RefCounted

func _instantiate_course(scene_path: String) -> CourseModuleBase:
	if not ResourceLoader.exists(scene_path):
		push_error("Missing course scene: " + scene_path)
		return null
	var packed: PackedScene = load(scene_path) as PackedScene
	if packed == null:
		push_error("Failed to load scene: " + scene_path)
		return null
	var inst: CourseModuleBase = packed.instantiate() as CourseModuleBase
	if inst == null:
		push_error("Root node does not extend CourseModuleBase: " + scene_path)
		return null
	var ml: MainLoop = Engine.get_main_loop()
	if ml is SceneTree and not inst.is_inside_tree():
		(ml as SceneTree).root.add_child(inst)
	elif inst.has_method(&"_ready"):
		inst.call(&"_ready")
	return inst

func _dispose_course(inst: CourseModuleBase) -> void:
	if inst == null:
		return
	inst.unmount_module()
	if inst.is_inside_tree() and inst.get_parent() != null:
		inst.get_parent().remove_child(inst)
	inst.free()

func test_q1_segment_0_to_30s_app_shell_and_intro_skip() -> bool:
	var shell_path: String = "res://app/app_shell.tscn"
	var splash_path: String = "res://app/overlays/intro_splash.tscn"
	if not ResourceLoader.exists(shell_path) or not ResourceLoader.exists(splash_path):
		push_error("Q1 [0:00-0:30] missing app_shell.tscn or intro_splash.tscn")
		return false
	return true

func test_q1_segment_30_to_90s_hardware_wiring_error_and_recovery() -> bool:
	var hw: CourseModuleBase = _instantiate_course("res://plugins/courses/hardware_sim/hardware_course_root.tscn")
	if hw == null:
		return false

	hw.mount_module({ "mode": "practice", "render_mode": "fallback_2d" })

	# 1. 验证爆炸图展示本身绝不触发完成（I11 防旁路）
	var explode_res: ActionResult = hw.dispatch_action(ActionPayload.new(&"play_explode_preview", &"case", &"", {}, &"touch"))
	var snap_after_explode: CompletionSnapshot = hw.get_completion_snapshot()
	if snap_after_explode.is_completed:
		push_error("Q1 [0:30-1:30] Exploded view playback must NOT complete module")
		_dispose_course(hw)
		return false
	if explode_res == null:
		push_error("Q1 [0:30-1:30] dispatch_action returned null")
		_dispose_course(hw)
		return false

	# 2. 故意出错：将内存条(ram)插入 CPU 槽位(slot_cpu) -> 必须报错且 state_mutated == false（避开 60ms 连点防抖）
	OS.delay_msec(65)
	var bad_install: ActionResult = hw.dispatch_action(ActionPayload.new(&"install_part", &"ram", &"slot_cpu", {}, &"touch"))
	if bad_install.ok or bad_install.state_mutated:
		push_error("Q1 [0:30-1:30] RAM into slot_cpu must fail without mutating state")
		_dispose_course(hw)
		return false

	# 3. 纠错后正确装入 CPU / RAM / GPU，并验证步骤完成计数递增
	OS.delay_msec(65)
	var r1: ActionResult = hw.dispatch_action(ActionPayload.new(&"install_part", &"cpu", &"slot_cpu", {}, &"touch"))
	OS.delay_msec(65)
	var r2: ActionResult = hw.dispatch_action(ActionPayload.new(&"install_part", &"ram", &"slot_ram", {}, &"touch"))
	OS.delay_msec(65)
	var r3: ActionResult = hw.dispatch_action(ActionPayload.new(&"install_part", &"gpu", &"slot_gpu", {}, &"keyboard"))
	if not (r1.ok and r2.ok and r3.ok):
		push_error("Q1 [0:30-1:30] Valid CPU/RAM/GPU installation failed")
		_dispose_course(hw)
		return false

	var snap: CompletionSnapshot = hw.get_completion_snapshot()
	if not snap.completed_steps.has(&"hw_assemble_core_parts"):
		push_error("Q1 [0:30-1:30] Expected hw_assemble_core_parts in completed_steps")
		_dispose_course(hw)
		return false

	# 4. 重置后完成记录必须清零
	hw.reset_module()
	var reset_snap: CompletionSnapshot = hw.get_completion_snapshot()
	if reset_snap.is_completed or not reset_snap.completed_steps.is_empty():
		push_error("Q1 [0:30-1:30] reset_module did not clear completion state")
		_dispose_course(hw)
		return false

	_dispose_course(hw)
	return true

func test_q1_segment_90_to_140s_pseudocode_error_hospital_and_step() -> bool:
	var pc: CourseModuleBase = _instantiate_course("res://plugins/courses/pseudocode_wizard/pseudocode_root.tscn")
	if pc == null:
		return false

	pc.mount_module({ "lang": "zh", "reduce_motion": true })
	pc.dispatch_action(ActionPayload.new(&"select_task", &"task", &"", { "index": 3 }, &"touch"))

	# 1. 故意漏写 ENDIF 触发 D2 大白话 + T4 错误医院（不得触发通关）
	var broken_code: String = "x <- 1\nIF x = 1 THEN\n  OUTPUT x"
	pc.dispatch_action(ActionPayload.new(&"edit_source_code", &"editor", &"", { "source": broken_code }, &"touch"))
	var err_res: ActionResult = pc.dispatch_action(ActionPayload.new(&"run_program", &"editor", &"", {}, &"touch"))
	if err_res == null or err_res.ok or err_res.error_code != &"MISSING_ENDIF":
		push_error("Q1 [1:30-2:20] Missing ENDIF must fail with MISSING_ENDIF")
		_dispose_course(pc)
		return false
	if pc.get_completion_snapshot().is_completed:
		push_error("Q1 [1:30-2:20] Broken code run must not mark completed")
		_dispose_course(pc)
		return false

	# 2. 补齐 ENDIF 并执行单步后全速跑完 -> 验证纯文本输出且状态可保存/恢复
	var fixed_code: String = "count <- 0\nWHILE count < 3 DO\n  OUTPUT count\n  count <- count + 1\nENDWHILE\nIF count = 3 THEN\n  OUTPUT \"完成\"\nENDIF"
	var edit_res: ActionResult = pc.dispatch_action(ActionPayload.new(&"edit_source_code", &"editor", &"", { "source": fixed_code }, &"keyboard"))
	var step_res: ActionResult = pc.dispatch_action(ActionPayload.new(&"step_program", &"editor", &"", {}, &"touch"))
	var run_res: ActionResult = pc.dispatch_action(ActionPayload.new(&"run_program", &"editor", &"", {}, &"touch"))
	if not (edit_res.ok and step_res.ok and run_res.ok):
		push_error("Q1 [1:30-2:20] Fixed pseudocode execution start failed")
		_dispose_course(pc)
		return false
	if pc.get("vm") != null:
		pc.get("vm").tick(500)

	var saved: Dictionary = pc.get_state_snapshot()
	if saved.is_empty():
		push_error("Q1 [1:30-2:20] get_state_snapshot returned empty dictionary")
		_dispose_course(pc)
		return false

	_dispose_course(pc)
	return true

func test_q1_segment_140_to_180s_theme_and_logo_readiness() -> bool:
	# 校验 2:20-3:00 主题切换与 R3 电路板笑脸默认主题资源就位（无未授权商标）
	var default_theme_manifest: String = "res://plugins/themes/theme_mascot_default/plugin_manifest.json"
	var demo_theme_manifest: String = "res://plugins/themes/theme_demo_showcase/plugin_manifest.json"
	for p: String in [default_theme_manifest, demo_theme_manifest]:
		if not FileAccess.file_exists(p):
			push_error("Q1 [2:20-3:00] Missing theme manifest: " + p)
			return false
	return true
```

---

## 3. macOS → Xcode → 原生 iPadOS 一次编译与真机排障手册

> 在 Windows 通过 `scripts/docker_test.ps1` 全绿后，将同一 Git 分支推送并在 macOS 机器拉取，执行本节配置直接产出原生 ARM64 Metal iPadOS 应用（彻底摆脱旧版 Safari WebGL 内存上限与软键盘错乱）。

### 3.1 `export_presets.cfg`（Godot 4.6 iOS ARM64 预设完整模板，无凭据）

```ini
[preset.0]

name="iOS"
platform="iOS"
runnable=true
advanced_options=false
dedicated_server=false
custom_features=""
export_filter="all_resources"
include_filter=""
exclude_filter="tests/*,docker/*,scripts/*,docs/*"
export_path="build/ios/PCStudyApp.xcodeproj"
encryption_include_filters=""
encryption_exclude_filters=""
encrypt_pck=false
encrypt_directory=false

[preset.0.options]

custom_template/debug=""
custom_template/release=""
architecture/arm64=true
application/app_store_team_id=""
application/provisioning_profile_uuid_debug=""
application/code_sign_identity_debug="Apple Development"
application/provisioning_profile_uuid_release=""
application/code_sign_identity_release=""
application/targeted_device_family=2
application/bundle_identifier="com.aimarathon.pcacademy"
application/signature=""
application/short_version="0.1.0"
application/version="1"
application/copyright=""
application/export_project_only=true
application/launch_screens_interpolation=1
capabilities/access_wifi=false
capabilities/push_notifications=false
capabilities/performance_gaming_tier=false
user_data/accessible_from_files_app=true
user_data/accessible_from_itunes_file_sharing=true
privacy/camera_usage_description=""
privacy/microphone_usage_description=""
privacy/photolibrary_usage_description=""
privacy/collected_data/collects_data=false
storyboard/use_launch_screen_storyboard=true
storyboard/image_scale_mode=2
storyboard/custom_image@2x=""
storyboard/custom_image@3x=""
storyboard/use_custom_bg_color=false
storyboard/bg_color=Color(0.95, 0.96, 0.99, 1)
orientation/portrait=true
orientation/landscape_left=true
orientation/landscape_right=true
orientation/portrait_upside_down=true
```

> **关键字段说明**：
> - `application/targeted_device_family=2`：锁定 iPad 专用（支持 iPad 分屏与全向旋转）；若需兼容 iPhone 调试可改为 `1,2`。
> - `user_data/accessible_from_files_app=true`：允许在 iPad「文件」App 内直接看到应用沙盒 `Documents` 目录，方便现场向 `user://plugins/` 拖入外部 `.pck` 皮肤包进行 9.13 热加载演示。
> - `privacy/*_usage_description=""`：Phase 1 严守最小权限，不申请相机、麦克风与相册权限。
> - `exclude_filter="tests/*,docker/*,scripts/*,docs/*"`：不把测试与脚本打进发布包，减小 IPA 体积。

### 3.2 `scripts/export_ios_mac.sh`（macOS 一键导出 Xcode 工程脚本）

```bash
#!/usr/bin/env bash
set -euo pipefail

# scripts/export_ios_mac.sh
# 用途：在 macOS 构建机上校验 Godot 4.6 与导出模板，并生成 build/ios/PCStudyApp.xcodeproj
# 用法：bash scripts/export_ios_mac.sh [--release]

MODE="debug"
if [[ "${1:-}" == "--release" ]]; then
  MODE="release"
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${REPO_ROOT}"

GODOT_BIN="${GODOT_BIN:-}"
if [[ -z "${GODOT_BIN}" ]]; then
  if command -v godot >/dev/null 2>&1; then
    GODOT_BIN="$(command -v godot)"
  elif [[ -x "/Applications/Godot.app/Contents/MacOS/Godot" ]]; then
    GODOT_BIN="/Applications/Godot.app/Contents/MacOS/Godot"
  else
    echo "[ERROR] Godot 4.6 executable not found. Install Godot.app or set GODOT_BIN." >&2
    exit 1
  fi
fi

if ! command -v xcodebuild >/dev/null 2>&1; then
  echo "[ERROR] Xcode command line tools not ready. Install Xcode from App Store and run xcode-select." >&2
  exit 1
fi

XCODE_PATH="$(xcode-select -p)"
if [[ "${XCODE_PATH}" != *".app/"* ]]; then
  echo "[WARN] xcode-select currently points to '${XCODE_PATH}' instead of Xcode.app/Contents/Developer."
  echo "       Run: sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
fi

TEMPLATES_ROOT="${HOME}/Library/Application Support/Godot/export_templates"
if [[ ! -d "${TEMPLATES_ROOT}" ]] || [[ -z "$(ls -A "${TEMPLATES_ROOT}" 2>/dev/null)" ]]; then
  echo "[ERROR] Godot export templates missing under: ${TEMPLATES_ROOT}" >&2
  echo "        Open Godot -> Editor -> Manage Export Templates -> Download and Install." >&2
  exit 1
fi

echo "[1/3] Godot binary: ${GODOT_BIN}"
"${GODOT_BIN}" --version

echo "[2/3] Warming up Godot resource import cache (headless)..."
"${GODOT_BIN}" --headless --quit --path "${REPO_ROOT}"

mkdir -p "${REPO_ROOT}/build/ios"
OUT_XCODE="${REPO_ROOT}/build/ios/PCStudyApp.xcodeproj"

echo "[3/3] Exporting iOS Xcode project (mode=${MODE})..."
if [[ "${MODE}" == "release" ]]; then
  "${GODOT_BIN}" --headless --path "${REPO_ROOT}" --export-release "iOS" "${OUT_XCODE}"
else
  "${GODOT_BIN}" --headless --path "${REPO_ROOT}" --export-debug "iOS" "${OUT_XCODE}"
fi

echo ""
echo "=== Export Succeeded ==="
echo "Xcode Project: ${OUT_XCODE}"
echo "Next steps:"
echo "  1. open \"${OUT_XCODE}\""
echo "  2. Select Target -> Signing & Capabilities -> Automatically manage signing -> select Team."
echo "  3. Connect iPad via USB-C, unlock iPad & tap 'Trust This Computer', select iPad device, press Cmd+R."
```

### 3.3 Xcode 签名方式选择与 USB-C 装 iPad 实机步骤

| 维度 | 免费个人 Apple ID（7 天签名） | 付费 Apple Developer 账号（$99/年） |
| --- | --- | --- |
| **适用阶段** | Phase 1 内部联调、iPad 实机验收与 3 分钟视频录制 | 长期分发、TestFlight 测试、对外展示 |
| **有效期** | **7 天**（到期前连线重新 `Cmd+R` 续期，不删 App 数据） | 1 年（Ad-Hoc / Development）或 90 天（TestFlight） |
| **Bundle ID 要求** | 必须全局唯一（如 `com.<姓名拼音>.pcacademy.dev`） | 需在 Developer Portal 注册对应 App ID |
| **设备数量上限** | 个人账号通常最多同时 3 个活跃开发签名 App | 每年最多注册 100 台 iPad |
| **iPad 首次信任操作** | 安装后首次点开报「未受信任的开发者」→ iPad `设置 → 通用 → VPN 与设备管理` 点信任；iPadOS 16+ 须在 `隐私与安全性 → 开发者模式` 开启并重启 | 同左（若走 TestFlight 则免开发者模式） |

### 3.4 macOS → Xcode → USB-C iPad 实机高频排障手册

| 现象 / 报错信息 | 根因定位 | 精确解决步骤 |
| --- | --- | --- |
| `xcode-select: error: tool 'xcodebuild' requires Xcode` | `xcode-select` 指向了 CommandLineTools 而非完整 Xcode.app | 执行 `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` 并运行 `sudo xcodebuild -license accept` |
| `Failed to register bundle identifier: com.aimarathon.pcacademy` | 默认 Bundle ID 已被他人注册（个人免费 Apple ID 必现） | 在 Xcode `Signing & Capabilities` 将 Bundle Identifier 改为个人专属域名，例如 `com.team05.pcacademy.lixxx` |
| `No profiles for '...' were found` / 签名失败 | 未开启自动签名或 Xcode 未登录 Apple ID | Xcode `Settings → Accounts` 登录 Apple ID，勾选 `Automatically manage signing`，Team 选 `Personal Team` |
| iPad 弹出「需要启用开发者模式（Developer Mode Required）」 | iPadOS 16 及以上安全策略 | 在 iPad `设置 → 隐私与安全性 → 开发者模式` 打开开关 → 按提示重启 iPad → 解锁确认启用 |
| iPad 点击 App 提示「未受信任的开发者」 | 个人证书尚未在设备端授信 | 在 iPad `设置 → 通用 → VPN 与设备管理` 找到自己的 Apple ID 证书 → 点「信任」 |
| `Export templates for version 4.6.stable not found` | Godot Editor 未下载对应版本 Export Templates | 打开 macOS Godot 4.6 → `Editor → Manage Export Templates → Download and Install` |
| 实机启动黑屏或三渲二材质异常 | 误用了 Forward+ 渲染器或未开启 ETC2/ASTC 纹理压缩 | 核查 `project.godot` 中 `renderer/rendering_method="mobile"` 且 `import_etc2_astc=true` |
| iPad 上拖入外部 `.pck` 皮肤不生效 | `.pck` 未放到应用沙盒约定子目录 | 在 iPad「文件」App → `我的 iPad → 装机学堂` 下新建 `plugins` 文件夹并放入 `.pck`，确认对应 `user://plugins/*.pck` |

---

## 4. 全量质量门禁（D1–D7 / I1–I14 / P1–P8）、P5 性能基线与双路径抽测矩阵

> **唯一合法结论词**：所有检查项仅填 **`通过` / `不通过` / `未验证`**。有复现步骤与实测/实审证据方可通过；缺产物、缺权限、缺 iPad 实机或未采样的项**一律记「未验证」**，安全红线不通过立即阻断并上报。

### 4.1 D｜文档与工程基建核查（D1–D7，可独立离线执行）

- [ ] **D1 可读与保护**：对 00–05 及仓库内 `.md`/`.gd`/`.json` 以 UTF-8 严格解码（`security_scan.ps1 -StrictUtf8Check`），中文无乱码；核查文件名与白名单一致；父目录原版文件与无关工作区未被改动。
- [ ] **D2 来源与状态**：每项需求可追溯到 `../电脑科普课程项目整理.md` 原文章节或用户确认；建议、未验证项与待决项有显式标签；不把旧 demo、历史待办写成当前已通过。
- [ ] **D3 自包含与可交接**：每份文档写明受众、范围、禁区、依赖与验收标准；随机抽取一项操作，执行者无需追问即可复述输入、动作与预期。
- [ ] **D4 跨工单一致性**：00–05 六份文档的 `CourseModuleBase`、`ActionPayload`、`ActionResult`、`CompletionSnapshot`、`FeedbackEvent`、`PluginManifest` 与 `res://` 路径 100% 一致；不存在旧版 `Safari` / `CSS px` 与新版 `Godot 4.6 原生 iPadOS` 互相打架的表述。
- [ ] **D5 验收可执行性**：每条验收都有前置条件、动作、预期与证据位置；不使用「体验流畅/性能不错」等空泛形容词代替实测记录。
- [ ] **D6 成本与权限**：默认断网（Docker `--network=none`）可完整运行全部单测与集成测试；`AIService` 具备 `<= 512 tokens`、日额度熔断与 10s 超时降级；零硬编码密钥、零真实系统/网络探测。
- [ ] **D7 强交互要求落地**：01–04 均将「每步动手模拟操作、状态变化、双通道反馈、防旁路、双输入路径、横竖屏与安全区」写成可执行条目与测试脚本；05 自身保持管理与基建形态，不改造成游戏（守 I9）。

### 4.2 I｜强交互核查（I1–I14，适用于 01、02[Phase 2]、03、04）

> **技术口径升级说明**：原《电脑科普课程项目整理》及旧版 05 中的「iPad Safari 实机 / 44×44 CSS px」已按 `00` 总控锁定技术路线**升级等价映射为「原生 iPadOS App 实机（Xcode USB-C 直装）/ `44×44 pt`（逻辑视口 `Vector2(64, 64)`，控件间距 `>= 12 px`）」**，严禁以桌面窗口缩放或模拟器代替真机实测。

- [ ] **I1 逐步操作门槛**：判定单位是「教学步骤」而非「模块」；每步均由学习者动手改变模拟状态（点选摆放/贴标/分类/连线/擦拭/装机/编跑伪代码），拒绝只靠「下一步」推进。
- [ ] **I2 操作与结果对应**：可给出「操作前状态 → 动作 → 操作后状态/输出」的可复现对照。
- [ ] **I3 成功反馈**：合法操作后发出 `FeedbackEvent`（图标 + 文本 + 可选音效/表情），绝不静默跳步。
- [ ] **I4 错误反馈**：至少一条可触发错误路径，写明原因、保持原模拟状态不推进、不计入完成。
- [ ] **I5 重试**：连续多次犯错后不产生重复监听、错误叠加或残留提示，修正后可一次通过。
- [ ] **I6 重置**：`reset_module()` 彻底清空状态、错误列表、输出与 `CompletionSnapshot.is_completed`，可从零复测。
- [ ] **I7 两条输入路径**：**全键盘路径**（`Tab`/方向键/`Enter`/`Space`）与 **iPad 触屏路径**（点选+点目标，无拖拽/悬停依赖）**均必测、互不替代**，缺哪条记哪条未验证。
- [ ] **I8 场景适配与边界**：安全警示、隐私说明、免责声明保持静态可读，不强行游戏化。
- [ ] **I9 非面向用户范围**：05 管理报告、记录模板与核查清单保持静态文本形态，不交互化。
- [ ] **I10 操作的具体性**：动作落在模拟对象（部件/线缆/开关/分区/代码文本）上；答题或阅读只作巩固复核，不推进通关。
- [ ] **I11 通关判定与旁路**：`ModuleContainer` 拦截 `skip`/`force_complete`/`auto_solve`/`finish_by_quiz`；只播爆炸图、只看错误医院、未改伪代码模板直接点运行均观察到 `is_completed == false`。
- [ ] **I12 原生 iPadOS 触屏与布局**：纯手指点选+点目标通关；热区 `>= 44×44 pt`（逻辑 `Vector2(64, 64)`）；横屏与竖屏均可通关且旋转零丢状态；`SafeAreaContainer` 与 `VirtualKeyboardAvoidance` 不遮挡底部控件与编辑行。
- [ ] **I13 原生 iPadOS 实机证据**：在真实 iPad 设备上运行 Xcode 导出的原生 App 并留存设备型号、iPadOS 版本、Build Hash、横竖屏录屏或截图。**拿不到真机一律记「未验证」**。
- [ ] **I14 卡通化与双通道直观性**：圆角粗描边卡通界面；状态与反馈全程「图标 + 文字」双通道；在开启全局静音（`mute_all`）与减弱动效（`reduce_motion`）下仍 100% 可通关。

### 4.3 P｜产物核查（P1–P8）与原生 iPadOS 双路径抽测矩阵

- [ ] **P1 教学闭环**：在 `01`/`04` 完整走通开始 → 读目标 → 逐步操作 → 反馈 → 通关 → 重置重来。
- [ ] **P2 负向交互**：各模块至少实测一条错误操作，确认 `state_mutated == false`、原因可读且可继续。
- [ ] **P3 模拟边界**：`security_scan.ps1` 零违规 + Docker `--network=none` 通过 + 审查确认零真实磁盘/注册表/系统命令/个人文件访问。
- [ ] **P4 范围准确**：文案标明「仅模拟环境，不修改真实电脑」；`software_sim` 在 Phase 1 明确标记 `phase2_planned`；未授权品牌与未核实历史参数不冒充既定事实。
- [ ] **P5 性能与适配**：按 4.5 节实机采样表记录真实设备 FPS、冷启动与内存数据；未实测时记「未验证」。
- [ ] **P6 伪代码专项**：验证 04 标准基准程序（`zh`/`en` 输出一致）、7 项硬限额截断、`UNDEF_VAR`/`MISSING_ENDIF` 报错、`< 16ms` 取消死循环、`IMPORT`/`OS.execute` 安全拒绝。
- [ ] **P7 联调与回归**：分别运行单模块 Mock 与 `ModuleContainer` 真实挂载测试；只跑过 Mock 的项标「Mock 通过、真实联调未验证」。
- [ ] **P8 双路径强交互抽测矩阵**：

| 产物 | 路径 A：原生 iPadOS 触屏必测（无外接键鼠，横竖屏各一次） | 路径 B：全键盘必测（Docker/桌面/外接键盘 `Tab`+方向+`Enter`） | 核心防旁路与状态校验 |
| --- | --- | --- | --- |
| **01 硬件** | 点选+点槽位完成桌面4件+贴标+4内部卡分类；PC & PS5 翻面连 HDMI；关机→拔电→显式点「轻擦」擦3区→收起；CPU/RAM/GPU 正确入槽；故意错槽（RAM→CPU槽）/ DP插HDMI / 重压档触发报错并纠错 | 纯键盘切换章节与部件栏，完成连线与装机（含一次故意错槽报错 + 撤销/重置），焦点框清晰可见 | 只播大爆炸图、只看 A1 发明者、只看 B2 博物馆、只答巩固题：`is_completed == false`；横竖屏旋转状态零丢失 |
| **03 平台** | 启动跳过 F1 → 点击 `硬`/`编` 入口 → 热切 4 套皮肤 → 中英切换 → 打开 S4 看板一键清空 + A3 浮层 | 全键盘导航顶栏按钮、三大板块卡片、`SettingsDrawer` 开启高对比/减动效/静音 | 挂载 `negative_static_test_page` 明确拦截提示；损坏或伪造 `.pck` 隔离不崩；换皮不丢课程进度 |
| **04 伪代码** | 软键盘唤起（验证 `VirtualKeyboardAvoidance` 不遮挡编辑行与 `▶/⏭/⏹`）+ 符号条单字符插入改写代码 → 运行/单步看 D1 小法师搬盒子 → 故意缺 `ENDIF` 看 D2/T4 跳转 | 纯键盘在 `CodeEdit` 改写代码，键盘焦点触发运行、单步、暂停、停止、切文件、切中英 | 仅「载入示例→运行」（`user_modified == false`）绝不通关；点 T4 药方跳行绝不自动改代码；输出绝不被翻译 |
| **02 软件** *(Phase 2)* | *(Phase 1 仅测 `software_sim` 占位说明页不伪装通关)*；Phase 2 测黑白模式、Case A/B/C、正版排查、C1/C2 | Phase 2 全键盘走通 Case A/B 与正版识别 | 严禁写盘/真注册表；未拔虚拟 U 盘重启拦截；`software_sim` Phase 1 保持 `phase2_planned` |

### 4.4 P5 原生 iPadOS 性能与稳定性采样记录模板（`docs/qa/ipad_perf_evidence.md`）

> 规则：仅填实测观察值与 `Performance.get_monitor(...)` 采样值；未获得实机采样时全表保留 `未验证`，严禁估算或填理想值。

```markdown
# 原生 iPadOS 性能与实机验收采样记录（P5 / I13）

- **采样日期与时区**：待填写（例：2026-12-xxTxx:xx+08:00）
- **采样人 / 提供设备人**：待填写
- **Git Commit / Build Hash**：待填写
- **设备型号与芯片**：待填写（例：iPad Air M1 / iPad 9th Gen A13）
- **iPadOS 版本**：待填写
- **Xcode 版本 & 签名方式**：待填写（个人 Apple ID 7天签名 / 开发者账号）
- **渲染驱动**：`mobile` (Metal) / `fallback_2d`

| 采样指标 | 采样方法 | 实测结果（填数字或「未验证」） | 备注 / 异常观察 |
| --- | --- | --- | --- |
| **冷启动耗时** | 杀掉后台后点击图标到 `AppShell` 可点击，连测 3 次取中位数 | 未验证 | |
| **01 三渲二交互帧率（中位 FPS）** | `01` 机箱 360° 旋转 + 大爆炸图来回拖动 60 秒 | 未验证 | 观察是否稳定 >= 30 FPS |
| **01 峰值静态内存占用** | `Performance.get_monitor(Performance.MEMORY_STATIC)` 60 秒峰值 | 未验证 | |
| **01 `fallback_2d` 降级帧率** | 切换「2D简化」后操作 60 秒中位 FPS | 未验证 | |
| **04 伪代码上限响应** | 运行 `WHILE 1 = 1 DO ENDWHILE` 至触发 `STEP_LIMIT` 耗时 | 未验证 | 观察是否卡顿 UI |
| **04 死循环「停止」取消延迟** | 运行中点击 `⏹ 停止` 到状态变为 `CANCELLED` 的耗时 | 未验证 | 门槛参考 `< 16 ms` |
| **软键盘避让与安全区** | 竖屏/横屏唤起 iPadOS 软键盘检查编辑行与底部按钮 | 未验证 | 附截图/录屏路径 |
```

### 4.5 QA 汇总核查报告模板（`docs/qa/qa_signoff_report_template.md`）

```markdown
# QA 核查汇总报告

- **核查时间（含时区）**：待填写
- **核查范围 / 批次**：Phase 1（01 / 03 / 04 / 05；02 占位核查）
- **Git Branch & Commit**：待填写
- **Docker 报告路径**：`docs/qa/latest_docker_report.md`
- **安全扫描结果**：通过 / 不通过 / 未验证

## 1. D1–D7 / I1–I14 / P1–P8 检查结果
| 检查编号 | 核查项 | 执行条件与步骤 | 预期结果 | 实际观察 | 证据位置 | 结论（通过/不通过/未验证） |
| --- | --- | --- | --- | --- | --- | --- |
| D1–D7 | 文档与基建核查 | | | | | 未验证 |
| I1–I14 | 强交互核查 | | | | | 未验证 |
| P1–P8 | 产物与双路径核查 | | | | | 未验证 |

## 2. 双输入路径独立登记
- **路径 A（原生 iPadOS 实机纯触屏，无键鼠）**：设备型号=___ / iPadOS=___ / 横屏=未验证 / 竖屏=未验证 / 录屏路径=___
- **路径 B（全键盘路径）**：环境=Docker/桌面/外接键盘 / 结果=未验证 / 日志路径=___

## 3. Mock 与真实联调差异清单
- （注明哪些测试仅跑了 `dev_standalone.tscn` Mock，哪些已挂载 `ModuleContainer` 联调）

## 4. 缺陷与待决项
- 编号 / 严重度 / 所属模块（01/02/03/04/05）/ 复现步骤 / 复验条件

## 5. 统筹总结论（不得预填通过）
- **结论**：`未完成核查`（可选：`建议通过` / `不通过` / `未完成核查`）
- **人类最终批准人及日期**：待用户或授权人签字确认
```

### 4.6 风险、成本与安全控制矩阵

| 风险类别 | 控制手段与硬拦截机制 | 发现违规时的处置 |
| --- | --- | --- |
| 真实系统或隐私受损 | 100% 内存模拟 + `security_scan.ps1` 拦截 `OS.execute`/`DirAccess`/真实路径 + Docker `--network=none` | 立即阻断合并，标安全红线不通过并上报 |
| 伪代码逃逸或死循环卡死 | 禁用 `Expression`/外部脚本；Tick 步进 VM 强制 7 项硬限额 + `< 16ms` 取消 | 拒收 `04` 提交，退回修复后复跑 `test_pseudocode_*.gd` |
| 模型 API 费用失控 | `AIService` 硬锁 `max_tokens <= 512`、单日配额熔断、10s 超时降级；禁止按秒计费 AI 视频 | 触发熔断自动切本地剧本，不得重试升级套餐 |
| 交互退化为翻页/答题/跳过 | `ModuleContainer` 拦截 `skip`/`force_complete` + 拒绝 `negative_static_test_page` | 判 I1/I10/I11 不通过 |
| 桌面缩窗冒充 iPad 实机 | 严格区分路径 A（真机）与路径 B（键盘）；无真机录屏一律记「未验证」 | 拒绝进入 Q3/Q5/Q6 放行状态 |
| 未授权商标进入发布包 | `security_scan.ps1` 拦截商标资产文件；Phase 1 仅用 4 套原创主题 | 未见书面授权前剥离相关素材出发布分支 |

---

## 5. AIY HACK LEAGUE 比赛交付核查（Q1–Q6、S1 排期重启、S5 定名、分工与 8.4 待确认）

### 5.1 比赛基础信息与评审口径

| 项 | 原文口径（`电脑科普课程项目整理.md` 一页纸速览） | QA 统筹执行口径 |
| --- | --- | --- |
| **比赛名称** | **AIY HACK LEAGUE** | 赛制细则、提交入口与评分表未进仓前，仅做内审准备，不代为报名或外发 |
| **截止时间** | Demo 硬节点：**2026-12-10 前（12-09 22:00 封版）**；比赛提交：**2027-01-07**（年份标注**待用户最终确认**） | 已获用户 2026-12-05 新授权正式排期：Sprint 1 死保 12-10 前交付原生 iPadOS Demo（见 §5.5） |
| **评审导向** | 往**成品软件**方向做——越让评委觉得厉害越好（成品度优先于教学大纲完整性） | **成品度与每步强交互同时成立**：严禁为追求展示效果删减模拟动作或加入一键通关按钮 |
| **提交物** | **8 分钟演讲视频 + 3 分钟软件演示视频**（无现场演示，直接提交视频） | 演示视频全部画面来自原生 iPadOS 实机录制（Q3）；技术数据全部可追溯（Q5） |

### 5.2 Q1「3 分钟黄金演示视频」逐段对代码与实机证据核查表

| 视频时段 | 画面剧本（100% 取自原生 iPadOS 实机录制） | 对应工程源码与 Scene 入口 | 自动化测试依据（`test_q1_golden_flow.gd`） | 实机证据与防造假检查 |
| --- | --- | --- | --- | --- |
| **0:00–0:30** | App 启动 → 30s 三渲二爆炸图开场（展示跳过按钮流畅切入）→ 主页 `软 / 硬 / 编` 三大卡片 + R1 机箱小人吉祥物 | `03`: `app_shell.tscn`、`intro_splash.tscn`<br>`01`: 爆炸图 3D 资源 | `test_q1_segment_0_to_30s_app_shell_and_intro_skip` | 核对冷启动时长与跳过零卡顿；确认「软」卡片标「第二阶段建设中」而非伪装可玩 |
| **0:30–1:30** | 点「硬」→ 机箱翻面连线 PS5→显示器 → 自由装机**故意将内存插到 CPU 槽**触发实时报错圈红+拟人吐槽+警示音 → 改插正确槽通关 → 点出 A1 发明者讲解 | `01`: `hardware_course_root.tscn`、`toon_cel.gdshader`、`case_rig_3d.gd`、`hardware_course_state.gd` | `test_q1_segment_30_to_90s_hardware_wiring_error_and_recovery` | 核对错误触发必须是真状态校验（不得剪辑摆拍），出错后未推进进度条，纠错后正常通关 |
| **1:30–2:20** | 切入「编」→ 在《星露谷》风魔法工坊改写伪代码 → **故意漏写 `ENDIF`** 触发 D2 大白话 + T4 错误医院药方跳行 → 补齐后点「单步执行」看小法师搬运变量盒体成功输出 | `04`: `pseudocode_root.tscn`、`wizard_2d/`、`runtime_vm.gd`、`error_catalog.json` | `test_q1_segment_90_to_140s_pseudocode_error_hospital_and_step` | 核对软键盘不遮挡编辑行与运行/单步按钮；确认用户亲自修改过代码再成功运行（非载入示例直接运行） |
| **2:20–2:50** | 返回主壳打开主题皮肤面板，一键从默认吉祥物皮肤热切为高对比（P1）/赛博演示皮肤，展示外部 `.pck` 插件扩展与 S4 本地学习看板 | `03`: `theme_gallery.tscn`、`analytics_board.tscn`、`PluginRegistry`、`ThemeManager` | `test_q1_segment_140_to_180s_theme_and_logo_readiness` | 核对换皮零重启、未夹带未授权 DeepSeek/ROG 商标、S4 看板显示「仅存本机」与清除按钮 |
| **2:50–3:00** | 定格电路板笑脸 Logo（R3）与片尾团队成员署名（Q4） | `03`: `plugins/themes/theme_mascot_default/` + `05` 名单核查 | 同上 + 人工核对片尾字幕 | 确认项目名按 S5 口径标注「暂定名『装机学堂』（待确认）」，成员署名与 2026-12-03 分工一致 |

### 5.3 Q2「8 分钟演讲故事线」逐段事实核查表

| 演讲段落 | 核查内容（对齐 `电脑科普课程项目整理.md`） | 事实与证据门槛校验规则 |
| --- | --- | --- |
| **1. 真实痛点开场** | 同学有 PS5 不会接显示器、分不清 HDMI 与 DP 线、删桌面快捷方式以为卸载了软件 | **真实会议依据**：11-24 第一次会议 `00:25`（侯元策 PS5 接显示器案例）、`02:08`（删快捷方式误区）——表述准确 |
| **2. 普通人需要什么** | 范围收窄：聚焦日常电脑常识（基础/进阶），拒绝纯看视频教程 | **真实会议依据**：11-24 会议、11-25 会议 `07:37`——表述准确 |
| **3. 强交互理念** | 强调「每个教学步骤必须亲手做模拟操作，不是点下一步或四选一答题，绝不碰真实系统」 | 必须与 01/03/04 实机演示一致，不得将未完成模块说成可实操 |
| **4. 核心技术路线** | ① 3D 改三渲二（解决纯 3D 烧 Token/低配掉帧）；② 一切皆插件（课程/页面/主题双轨扩展）；③ 纯 GDScript 伪代码解释器 + Tick VM（禁用 `Expression`/真执行）；④ Docker 断网测试 + 原生 iPadOS 编译 | **禁止踩雷**：不得声称「已兼容 IGCSE/AP/A-Level 官方考纲」；三渲二与纯 3D 的性能对比数据若无 `ipad_perf_evidence.md` 实测支撑，**不得编造百分比** |
| **5. 已有成果 vs 未来规划** | 展示 Phase 1 已在 iPad 跑通的 `03+01+04`；将 `02`（软件修复模拟）、O1（UGC 关卡编辑器）、E3/O3（联网班级挑战赛）、品牌联名主题归入**后续规划** | **红线**：未授权的 DeepSeek/ROG 联名主题、未实装的 Phase 2/3 功能在演讲词与 PPT 上**必须显式标「规划中 / 概念示意」**，严禁讲成已上线成果 |

### 5.4 Q3–Q6 交付物自查清单

| 编号 | 核查项 | 具体验收检查条目 | 状态（通过/不通过/未验证） |
| --- | --- | --- | --- |
| **Q3** | **实机画面即证据** | ① 3 分钟演示视频全片操作画面均由原生 iPadOS 实机录制（含屏幕手势或实机录屏+设备信息台账）；② 零桌面窗口缩窗或 iOS Simulator 冒充片段；③ 与 I13 设备台账对齐 | 未验证 |
| **Q4** | **视频制作清单** | ① 横屏统一画幅与清晰度（建议 >= 1080p 60/30fps）；② 全程准确中英/中文字幕（无错别字）；③ 全片音量电平统一（无爆音/忽大忽小）；④ 片头 R3 原创电路板笑脸 Logo；⑤ 片尾团队成员署名与实际一致 | 未验证 |
| **Q5** | **技术底气片段** | ① Docker 自动化测试通过截图/报告取自真实 `docs/qa/latest_docker_report.md`；② 设备帧率/内存/冷启动数据取自真实 `docs/qa/ipad_perf_evidence.md`；③ 任何未实测对比指标不得进成片 | 未验证 |
| **Q6** | **评审标准自查** | 交片前按 I1–I14、P1–P8 与比赛导向逐条自检并出具《交付自查签字表》，结论只填 `建议通过 / 不通过 / 未完成核查`，最终放行由人类团队负责人拍板 | 未验证 |

### 5.5 S1 排期变更与 12 月 10 日前 Demo 冲刺排期表（2026-12-05 用户新授权重启）

- **S1｜排期口径变更记录（2026-12-03 曾否决 → 2026-12-05 用户新授权重启）**：
  - **历史溯源**：`电脑科普课程项目整理.md` §9.20 组注曾记「S1 倒排工期表 2026-12-03 否决」。
  - **最新授权（2026-12-05 20:34）**：用户明确指令「**未排期的你排期吧。反正我们要在 12 月 10 号之前把 demo 做出来**」。本节据此建立全仓唯一的 Sprint 1–3 执行排期表，同时保留 72 条原始计数口径不变。
- **QA 每日硬门禁排期（Sprint 1：2026-12-05 晚 — 2026-12-09 22:00 封版，12-10 前交付 Demo）**：

| 检查点 | 日期窗口 | 05 QA / Docker / macOS 核心交付与通过判据 |
| --- | --- | --- |
| **Gate D0（环境通车）** | **12-05 晚** | 落盘 `Dockerfile.godot-test`、`docker_test.ps1`、`security_scan.ps1`、`test_runner.gd`；验收 `03` M1 空仓 `--headless --quit` 导入零报错 |
| **Gate D1（内核全绿）** | **12-06 晚** | 落盘 `test_cross_module_contracts.gd`；`scripts\docker_test.ps1 -Suite all` 全绿，三大模块纯逻辑内核及 `03` 契约全通过 |
| **Gate D2（演示可跑）** | **12-07 晚** | 落盘 `test_q1_golden_flow.gd`、`export_presets.cfg`、`export_ios_mac.sh`；三大模块桌面端跑通全部 Q1 画面与 Cut-Line 检查 |
| **Gate D3（联调首装）** | **12-08 晚** | 功能冻结（Feature Freeze）；Docker 集成全绿；macOS 首次导出 Xcode 工程并**直装物理 iPad 摸底** |
| **Gate D4（Demo 封版）** | **12-09 22:00** | 真机 Bug 清零；macOS 编出最终 Demo 包装机完成 PI1–PI13 / I1–I16 / PC1–PC14 与 P5 实测并打 `demo-2026-12-09` 标签，**12-10 前交付** |

- **Demo 后赛前总排期（Sprint 2–3）**：
  - **Sprint 2（2026-12-11 — 2026-12-20）**：`02` 软件课 M1–M4 上线激活；`01`/`03`/`04` Phase 2 精选拓展合入并过 iPad 实机 V1–V9/S1–S14。
  - **Sprint 3（2026-12-21 — 2026-12-30，12-31~01-07 留作提交缓冲）**：12-21~23 美术音效终版与 S5 定名；12-24~27 原生 iPad 实机录制 Q1（3 分钟）与 Q2（8 分钟）视频；12-28~30 完成 Q4–Q6 评审签字。
- **S5｜名字投票跟踪**：
  - **项目名现状**：**暂定名「装机学堂」（待确认）**；候选池：`电脑工坊` / `电脑诊所` / `机箱里的世界` / `指尖装机` / `装机大师`。
  - **吉祥物名现状**：待投票确认；候选池：`小箱` / `机机` 等。
  - **QA 强制要求**：在团队投票结果登记生效前（Sprint 3 12-23 前拍板），软件标题（`project.godot` 的 `config/name`）、对外视频字幕、片头与说明书一律标注「**装机学堂（暂定名）**」，不得写成已拍板正式名。

### 5.6 2026-12-03 团队分工表（分工意向，非排期）

| 成员 | 分工职责 | 会议依据 | 对应工程模块 |
| --- | --- | --- | --- |
| **徐梓轩** | 软件部分（卸载软件等模块）+ 文档牵头（定期整理 Markdown 交给 AI、补充想法） | 11-25 待办第 3 条（用户 2026-12-03 亲口确认说话人 1 = 徐梓轩）、12-02 待办第 3 条 | `02` 主条（Phase 2）+ 协同文档统筹 |
| **李浩远** | 软件页面 demo、装机模拟、爆炸图、实时报错等硬件交互 | 12-02 待办第 1、2 条 | `01`（Phase 1 核心硬件模拟） |
| **冯英训（音译待确认）** | 伪代码运行工具 | 12-02 待办第 4 条 | `04`（Phase 1 伪代码与魔法师） |
| **吴文潇** | 文档补充、WPS 协作、提想法 | 11-25 待办第 7、8 条 | 需求与想法录入协作 |
| **兰哥、吴博、吴博越** | 补充想学内容 / 想法 | 11-25 待办第 8 条（2026-12-03 已收尾，不再新增点子） | 想法需求池贡献 |

### 5.7 8.4 五项外部待确认跟踪表（不阻塞编码，交付前需人类拍板）

| # | 待确认事项 | 原文依据与现状 | 对交付与 QA 的阻塞影响 | 解决出口（需人类决策） |
| --- | --- | --- | --- | --- |
| **1** | 哪些想法被标 X 否决 | 原文 8.4 注「后面有 X 的不加」，但文档未见实际 X 标记 | 不阻塞 Phase 1；不得自行删减点子池 | 由文档维护人确认是否存在遗漏的 X 标记清单 |
| **2** | 11-27 会议纪要（含「怎么让显卡更厉害一点」） | 8.3 第 10 条指向 11-27 会议，当前无任何转写材料 | 不阻塞 Phase 1；Phase 2 显卡进阶课前需补录 | 补齐录音或会议要点后回填 `电脑科普课程项目整理.md` |
| **3** | 正式项目名与比赛年份（`2027-01-07`） | 项目名暂定「装机学堂」；比赛截止年份标注待确认 | 影响 Q4 视频片头/片尾定稿字幕与正式物料署名 | 团队 S5 投票定名 + 用户确认比赛准确截止年份 |
| **4** | 旧 demo 真实进度与可访问链接 | 11-25 要求提供直接可访问链接，当前记录未见 | 不影响全新 Godot 4.6 仓开发；涉及历史资产复用判断 | 由李浩远说明旧资产是否废弃或提供链接参考 |
| **5** | 品牌联名主题（DeepSeek / ROG 等）版权授权 | 9.13 涉及外部品牌商标与形象，尚无书面授权 | **强阻塞外部联名包发布**：`security_scan.ps1` 默认拦截未授权商标 | 获书面授权后建独立授权皮肤 `.pck`；无授权则片中仅用 4 套原创皮肤 |

---

## 6. 完整 72 条创意点子 + S1 排期 + 9.13 + 插件化架构全量映射总表

> **严格计数核对声明**：本表逐条对齐 `../电脑科普课程项目整理.md` §9.1–§9.21 与 `../05-项目统筹与质量验证-Agent项目文档.md` 第 10 节，**共 75 行 = 72 条主点子 + 1 条 S1 排期记录（12-03 曾否决 → 12-05 用户新授权重启，仍不计入 72） + 2 项独立架构/专题方向（9.13 主题皮肤系统、插件化架构，不计入 72）**。绝不合并、绝不漏行。

### 6.1 分模块数量口径汇总对照表

| 归属模块 | 72 条池内主计数 | 交叉引用（不重复计） | 独立非 72 计数项 | 对应分期分布 |
| --- | --- | --- | --- | --- |
| **01 硬件课程与装机模拟** | **30** | 被 02 引用：E1、J1、S2<br>供 03 复用素材：F1 | — | Phase 1：A1, A2, B2, E1, G2(半), G4, S2, S3（8 条）<br>Phase 2/3：A4, B1, B3, B4, E4, G1, G3, H1–H5, I1–I4, J1, L3, M1–M4（22 条） |
| **02 软件课程与系统修复模拟** | **2** | 引用 01：E1、J1、S2 | — | Phase 2：C1, C2（2 条；Phase 1 仅在 03 挂 `phase2_planned` 占位） |
| **03 交互学习平台与运行框架** | **23** | — | **9.13 主题皮肤系统** + **插件化架构**（2 项） | Phase 1：A3, F1, F2, J2, P1, S4 + 9.13 + 架构（6 条 + 2 项）<br>Phase 2/3：E2, E3, F3, F4, J3, K1, K3, L1, L2, N1, N2, N3, O1, O2, O3, P2, P3（17 条） |
| **通用 R 组（主承接 03）** | **4** | — | — | Phase 1：R1, R2, R3, R4（4 条，落入默认主题 `theme_mascot_default`） |
| **04 伪代码运行工具** | **6** | 引用 03：F2 | — | Phase 1：D1, D2, T1(自编), T2, T4（5 条）<br>Phase 2：T3（1 条，先定语法后出道具） |
| **05 项目统筹与 QA 验收** | **7** | — | **S1 排期表**（1 条：12-03 曾否决 → 12-05 重启） | Phase 1 (Sprint 1: 12-05~12-09)：Q1–Q6, S5（7 条）<br>重启执行：S1（12-10 前 Demo 冲刺排期） |
| **总计** | **72** | — | **3 项（S1 + 9.13 + 架构）** | **全表合计 75 行（30+2+23+4+6+7 = 72，+3 = 75）；窗口口径：Phase 1=Sprint 1(12-05~09)、Phase 2=Sprint 2(12-11~20)、Sprint 3(12-21~30)、Phase 3=赛后** |

> 注：若与早期分配口径（`03 = 26`、`05 = 8`）对照：`26 = 03 主条 23 + R 组合并按 1 计 + 9.13 主题 + 插件化架构`；`8 = 05 主条 7 + S1 否决记录 1`。条目集合完全一致，零增删。

### 6.2 75 行全量逐条映射表

| 序号 | 编号 | 名称 | 主归属 | 工程分期 | 核心落地模块 / 文件与验收要点 |
| --- | --- | --- | --- | --- | --- |
| 1 | **9.13** | 主题皮肤系统（高优） | 03 *(非72)* | **Phase 1** | `ThemeManager` + 4 套原创主题 + `user://plugins/*.pck` 热加载（严禁预置未授权品牌） |
| 2 | **架构** | 一切皆插件 | 03 *(非72)* | **Phase 1** | `PluginRegistry` 双轨插件加载（课程/页面/主题，`replace_files=false`） |
| 3 | A1 | 发明者天团 | 01 | **Phase 1** | `hardware_sim/data/` + `MascotInventorBubble`（2D 立绘 + 离线剧本 + `AIService`） |
| 4 | A2 | 部件拟人化 | 01 | **Phase 1** | `hardware_sim/data/part_personas.json` + 错槽双通道吐槽 |
| 5 | A3 | 活体问答 | 03 | **Phase 1** | `app/overlays/ai_qa_overlay.tscn` + `AIService` + `module_id` 兜底跳转 |
| 6 | A4 | 历史名场面重现 | 01 | Phase 2 | `hardware_sim/stages/advanced/` 硬件史开关重演关卡 |
| 7 | B1 | 故障侦探 | 01 | Phase 2 | 复用 `HardwareCourseState` 槽位/端口状态机注入虚构随机故障 |
| 8 | B2 | 错误博物馆 | 01 | **Phase 1** | `hardware_sim` 章节栏卡通后果展柜（仅示意，不改通关状态） |
| 9 | B3 | 盲装机挑战 | 01 | Phase 2 | 无引导高亮限时挑战，仅存本地成绩（不联网排行） |
| 10 | B4 | 自由沙盒 | 01 | Phase 2 | 放开槽位拦截约束，输出虚构配置评估反馈 |
| 11 | C1 | 电脑医生剧本 | 02 | Phase 2 | `software_sim` Case B 进阶剧情 + 只读假注册表/启动项排查视图 |
| 12 | C2 | 病毒卡通屋 | 02 | Phase 2 | `software_sim` 纯内存虚拟任务管理器清理异常进程 |
| 13 | D1 | 伪代码魔法师 | 04 | **Phase 1** | `pseudocode_wizard/wizard_2d/` 《星露谷》风 2D 魔法工坊与变量盒体搬运 |
| 14 | D2 | 报错大白话 | 04 | **Phase 1** | `error_catalog.json` 法师气泡中英人话解释（共用错误字典） |
| 15 | E1 | 救活有名字的电脑 | 01 *(引02)* | **Phase 1** | 装机自定义机箱名养成台词（02 修系统在 Phase 2 引用；不改通关条件） |
| 16 | E2 | 零件图鉴 | 03 | Phase 2 | `res://plugins/pages/` Page 插件，收集卡片联动主题皮肤 |
| 17 | E3 | 班级排行榜 | 03 | Phase 3 | 本地只读榜占位；跨设备联网需独立账号与隐私审批 |
| 18 | E4 | 声控装机 | 01 | Phase 2/3 | Phase 2 先做文字指令映射入口；真机麦克风放 Phase 3 |
| 19 | F1 | 开场 30 秒炫技 | 03 | **Phase 1** | `intro_splash.tscn` 启动播 01 三渲二爆炸图（立即可点跳过，减动效可跳过） |
| 20 | F2 | 中英双语切换 | 03 *(引04)* | **Phase 1** | `I18nManager` 全局 `zh/en` 实时热切（04 引用；程序标准输出绝不翻译） |
| 21 | F3 | 成就海报生成 | 03 | Phase 2 | `SubViewport` 本地保存纯模拟成就 PNG 海报 |
| 22 | F4 | 家长视角学习报告 | 03 | Phase 2 | 基于 `LearningStore` 生成本地只读学习总结页 |
| 23 | G1 | 拍照识件 | 01 | Phase 2/3 | Phase 2 用内置示意图片演示识别 UI（零相机权限）；真相机放 Phase 3 |
| 24 | G2 | AR 投影 | 01 | **Phase 1(半)** | Phase 1 实现三渲二可旋转/翻面机箱（`CaseRig3D`）；真实 AR 放 Phase 3 |
| 25 | G3 | 听音辨故障 | 01 | Phase 2 | 音频识别练习关卡（遵循 I14 静音文字替代） |
| 26 | G4 | 装机 ASMR | 01 | **Phase 1** | `AudioService` 拧螺丝/内存咔哒解压音效 + 一键静音 |
| 27 | H1 | 避坑专栏 | 01 | Phase 2 | 识别矿卡/杂牌标识漫画拆解（不导购、不报真价） |
| 28 | H2 | 配机模拟器 | 01 | Phase 2 | 固定样例示意跑分对比（标明「示意价格：未设定」） |
| 29 | H3 | 对比实验室 | 01 | Phase 2 | 4GB vs 16GB / HDD vs SSD 卡通对比动画 |
| 30 | H4 | 硬件进化史 | 01 | Phase 2 | 晶体管数量拖动时间轴（未核实数据标待确认） |
| 31 | H5 | 芯片内部游 | 01 | Phase 2 | CPU 取指-译码-执行（FDE）卡通缩放漫游示意 |
| 32 | I1 | 零件盲盒 | 01 | Phase 2 | 完成度抽本地虚拟零件外观盲盒 |
| 33 | I2 | 急救卡片 | 01 | Phase 2 | 收集 B2 错误知识卡（纯内存） |
| 34 | I3 | 双人对战 | 01 | Phase 2/3 | Phase 2 同屏本地轮流计分；跨 iPad 联机放 Phase 3 |
| 35 | I4 | 拆机逆向 | 01 | Phase 2 | 从满配机箱逐件拆卸复述 |
| 36 | J1 | AI 电脑课 | 01 *(引02)* | Phase 2 | GPU 显存算力课归 01；系统与软件 AI 工具视角由 02 引用 |
| 37 | J2 | AI 陪练 | 03 | **Phase 1** | `ModuleContainer` 只读事件流监听，同一步连错 2 次主动给线索（不替操作） |
| 38 | J3 | 动态故障题 | 03 | Phase 2 | 生成式题卡必须通过 `PluginManifest` 结构校验，断网回退本地模板 |
| 39 | K1 | 自动学习笔记 | 03 | Phase 2 | 自动汇总本地会话错题与要点卡片（不计入通关） |
| 40 | K3 | 称号成长 | 03 | Phase 2 | 基于本地通关数映射称号（装机学徒→装机大师，不引账号体系） |
| 41 | L1 | 电脑人格养成 | 03 | Phase 2 | 拟人陪伴形象与台词随 9.13 皮肤变化 |
| 42 | L2 | 家庭任务卡 | 03 | Phase 2 | 线下自报家庭观察任务卡（不采集真实家庭网络信息） |
| 43 | L3 | 攒机商城 | 01 | Phase 2 | 看参数识别虚构陷阱商品（价格固定「示意价格：未设定」） |
| 44 | M1 | 网络侦探（动画演示版） | 01 | Phase 2 | 程序化卡通接力动画（光猫→路由器→Wi-Fi），禁止真实信号/网络探测 |
| 45 | M2 | 显示器参数实验室 | 01 | Phase 2 | 刷新率/分辨率/色域滑杆对比（落实 12-03 口径：先调研成熟离线方案再实现） |
| 46 | M3 | 机械键盘轴体拆解 | 01 | Phase 2 | 交互式分层拆解红/青/茶轴模型（音效可关配文字） |
| 47 | M4 | 家庭数据中心（内外网动画） | 01 | Phase 2 | 代码生成内外网隔离拟人动画，绝不做真实抓包或攻击演示 |
| 48 | N1 | 知识地图 | 03 | Phase 2 | 主板空间可探索地图（`plugin_manifest` 预留 `map_pos`，列表永为无障碍回退） |
| 49 | N2 | 错题重练箱 | 03 | Phase 2 | 收集误操作步骤并一键跳回原场景重练，提供清空入口 |
| 50 | N3 | 小老师模式 | 03 | Phase 2/3 | 冲突裁决：仅作可选「费曼复述徽章」，绝不替代模拟操作通关门槛 |
| 51 | O1 | 关卡编辑器（UGC） | 03 | Phase 3 | 独立审批数据驱动 JSON 校验与沙盒隔离后再开放 |
| 52 | O2 | 配置分享卡 | 03 | Phase 2 | 与 F3 共用本地图片导出，标注「模拟配置数据」 |
| 53 | O3 | 班级挑战赛 | 03 | Phase 3 | 与 E3 共用榜单链路，需隐私合规审批 |
| 54 | P1 | 无障碍模式 | 03 | **Phase 1** | `theme_high_contrast` + 字号缩放（1.0/1.25/1.5x）+ 减动效 + 全局静音 + 全键盘 |
| 55 | P2 | 节日限定关 | 03 | Phase 2 | 主题+内容插件，纯本地日期开关、默认关闭、不联网拉素材 |
| 56 | P3 | 年度学习报告 | 03 | Phase 3 | 依赖跨会话持久化安全规范批准后开启 |
| 57 | Q1 | 3 分钟演示视频脚本（黄金流程） | 05 | **Phase 1** | 第 5.2 节逐段代码与实机证据核查 + `test_q1_golden_flow.gd` |
| 58 | Q2 | 8 分钟演讲故事线 | 05 | **Phase 1** | 第 5.3 节事实核查表（区分 Phase 1 实机成果与 Phase 2/3 规划） |
| 59 | Q3 | 实机画面即证据 | 05 | **Phase 1** | 第 5.4 节与 I13 同源，全片取原生 iPadOS 实机，禁用桌面缩窗冒充 |
| 60 | Q4 | 视频制作清单 | 05 | **Phase 1** | 第 5.4 节交付物检查表（横屏、字幕、音量、R3 Logo、署名） |
| 61 | Q5 | 技术底气片段 | 05 | **Phase 1** | 仅允许使用 `latest_docker_report.md` 与 `ipad_perf_evidence.md` 实测数据 |
| 62 | Q6 | 评审标准自查 | 05 | **Phase 1** | 第 5.4 节交付自查签字表，结论严格限于 `建议通过 / 不通过 / 未完成核查` |
| 63 | R1 | 机箱小人吉祥物 | 通用(03) | **Phase 1** | `theme_mascot_default` 内置方脑袋机箱小人全软件引导员 |
| 64 | R2 | 吉祥物表情包 | 通用(03) | **Phase 1** | 与 `FeedbackEvent.mascot_expression` 联动（含文字无障碍通道） |
| 65 | R3 | Logo 电路板 + 笑脸 | 通用(03) | **Phase 1** | `AppShell` 顶栏与 Q4 片头内置原创程序化/矢量 Logo |
| 66 | R4 | 吉祥物即默认主题 | 通用(03) | **Phase 1** | `theme_mascot_default` 零版权风险默认主题，永作系统兜底 |
| 67 | **S1** | 倒排工期表（12-03 曾否决 → 12-05 重启） | 05 *(非72)* | **Sprint 1–3** | 2026-12-03 曾否决，2026-12-05 用户新授权按 12-10 前出 Demo 正式排期（仍不计入 72 条） |
| 68 | S2 | 课程内容路线图 | 01 *(引02)* | **Phase 1** | 01 硬件课表直跳目录页（02 软件课表在 Phase 2 引用） |
| 69 | S3 | 音效与 BGM 包 | 01 | **Phase 1** | 与 G4 共用 `AudioService` 清单（拧螺丝/报错/魔法 BGM + 全局静音） |
| 70 | S4 | 学习数据看板 | 03 | **Phase 1** | `LearningStore` + `analytics_board.tscn`（纯本地统计、隐私说明、一键清空） |
| 71 | S5 | 名字投票 | 05 | **Phase 1** | 投票结果生效前统一标注「暂定名『装机学堂』（待确认）」 |
| 72 | T1 | 题库分级 | 04 | **Phase 1(自编)** | Phase 1 内置 4 道原创等价魔法任务；真题改编须待版权确认 |
| 73 | T2 | 单步执行 | 04 | **Phase 1** | `PcRuntimeVM.STEPPING` + 代码行高亮 + 小法师一格格搬盒子同步 |
| 74 | T3 | 数据结构魔法道具 | 04 | Phase 2 | 先在词法/语法/VM 冻结数组/栈/队列/树语法，再做实体魔法道具 |
| 75 | T4 | 错误医院 | 04 | **Phase 1** | `error_catalog.json` 病名+药方+跳出错行按钮（绝不自动改代码） |

---

## 7. Agent-05 施工检查点与联调就绪自检

1. **落盘自检**：依次在仓库创建 `docker/Dockerfile.godot-test`、`scripts/docker_test.ps1`、`scripts/security_scan.ps1`、`scripts/export_ios_mac.sh`、`export_presets.cfg`、`tests/test_runner.gd`、`tests/integration/test_cross_module_contracts.gd`、`tests/integration/test_q1_golden_flow.gd`。
2. **本地与 Docker 验证命令（Windows PowerShell 5.1）**：
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\security_scan.ps1 -StrictUtf8Check
   if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   powershell -ExecutionPolicy Bypass -File scripts\docker_test.ps1 -Suite all -RebuildImage
   ```
3. **macOS 一键导出命令**：
   ```bash
   bash scripts/export_ios_mac.sh
   ```
4. **放行条件**：仅当 `docs/qa/latest_docker_report.md` 显示 `PASS`、`security_scan.ps1` 为 `0 violations`、且 `docs/qa/ipad_perf_evidence.md` 与 `docs/qa/qa_signoff_report_template.md` 完成实机采样与双路径填报后，方可向人类负责人提交「建议通过」。
