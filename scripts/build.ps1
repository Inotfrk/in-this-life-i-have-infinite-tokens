# Godot validation (PowerShell 5.1+, Node 24+, Godot 4.6-stable).
param(
    [ValidateSet('build', 'test', 'clean', 'hygiene')]
    [string]$Task = 'build'
)
$ErrorActionPreference = 'Stop'
& node (Join-Path $PSScriptRoot 'build.mjs') $Task
if ($LASTEXITCODE -ne 0) { throw "Godot $Task failed with exit code $LASTEXITCODE" }
