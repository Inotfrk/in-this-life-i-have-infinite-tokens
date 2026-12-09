# Origin Workshop · Godot 4.6

The [Godot project](game/project.godot) is the only actively developed client. The old Expo web/iPad prototype is preserved in one [maximum-compression RAR archive](archive/README.md); it is not required for Godot development, launch, builds, or tests.

- [Project specification](docs/PROJECT_DESCRIPTION.md) and [Godot plan](docs/GODOT_4_6_DETAILED_PLAN.md).
- [Handover](docs/handover.md), [repository rules](AGENTS.md), [backlog](TODO.md), and [append-only notes](NOTE.md).
- [Expo archive contents, checksum, and restore guide](archive/README.md).

## Run and validate

Open [game/project.godot](game/project.godot) with Godot 4.6-stable. See the [default Windows launch instructions](AGENTS.md#41-默认启动).

Validation requires Node 24+ and Godot 4.6-stable on PATH, the prepared local engine, or GODOT_BIN pointing to its executable.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build.ps1 -Task test
```

```bash
bash scripts/build.sh test
```

Checks cover the archive signature and SHA-256, secret hygiene, Godot import, and all six existing headless test scripts. No Expo extraction, npm dependencies, or RAR software is required. The build task validates/imports rather than exporting a release; clean preserves the engine, editor/user data, and RAR.

## How to use this repository (3-Tier Branch Flow)

There are three branch layers, and changes only flow **upwards**:

| Layer | Branch | What it is |
| --- | --- | --- |
| 1 | `master` | **Released version** — always ready to ship |
| 2 | `develop` | **Development mainline** — where every developer converges |
| 3 | `<account>-<machine>-<suffix>` | **Your account's own branch** — push any time; each account only pushes its own prefix |

```mermaid
flowchart BT
    A["Layer 3: &lt;account&gt;-&lt;machine&gt;-ui<br/>(local work, push freely)"] --> B["Layer 3: &lt;account&gt;-&lt;machine&gt;-Main<br/>(machine integration branch)"]
    B --> C["Layer 2: develop<br/>(development mainline)"]
    C --> D["Layer 1: master<br/>(released version)"]
```

1. **Work in layer 3**: `<account>-<machine>-<suffix>` (e.g., `inotfrk-Fairy-ui`). See [.agents/branch-registry.md](.agents/branch-registry.md).
2. **Merge back into `-Main`** when a sub-branch is green.
3. **Open a PR from `-Main` into `develop`** (`develop` and `master` reject direct pushes). Never force-push on cross-account or mainline conflicts — raise an OA instead.
4. **Promote `develop` → `master`**: run `scripts\release.ps1` (or `scripts/release.sh`), which runs `scripts/build.*` tests before creating the release PR and tag.
5. **Verify before promoting**: run `scripts\build.ps1 -Task test` / `bash scripts/build.sh test` (see [AGENTS.md](AGENTS.md) §4).
