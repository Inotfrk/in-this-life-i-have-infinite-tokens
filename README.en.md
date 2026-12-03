# In this life I have infinite tokens.

> **Current repository state: Unified AIY 27 High School Pro-group cross-platform iPad application (Hardware Basics + 3D-to-2D PC Studio + Software Repair + Pseudocode Lab + Platform Hub) and multi-agent collaboration rules.**
>
> The workspace ships one unified cross-platform app alongside competition documentation and verification scripts:
>
> - [apps/pc-coach-mobile](apps/pc-coach-mobile/package.json): **PC Coach ("装机小机灵") — Unified AIY 27 High School Pro-group Expo Go / iPad App**.
>   - **Unified Learning Platform Hub (`03`)**: basic/advanced filtering, v0.2 manifest & strong-interaction validation, clean module lifecycle isolation, live progress tracking, and reduced-motion toggle.
>   - **Hardware Basics 4-Stage Core (`01`)**: `intro` → `connect` → `care` → `build`, touch-first (`>=44pt` targets), strict hands-on completion gating (zero skip bypasses).
>   - **3D-to-2D ("3渲2") PC Studio & DeepSeek AI Coach (`01` Pro)**: `ATX` / `mATX` / `ITX` case profiles, 8-category catalog, real compatibility errors, paste & airflow thermal physics, 5-stage POST diagnostics linked to tap-to-flip rear case wiring (`0 ↔ π`), plus `DeepSeek V4.1 flash` AI coach with caching, rate budgets, and deterministic offline fallback.
>   - **Software Course & System Repair Simulator (`02`)**: in-memory Case A (Shortcut != Uninstall + Recycle Bin restore), Case B (Startup Repair + unplug USB + help exit), and Case C (Virtual doc save / dirty state tracking).
>   - **Pseudocode Lab (`04` Pilot Syntax)**: pure-TS Lexer + Recursive-Descent AST + Whitelist Interpreter (zero `eval`), up to 10 in-memory virtual files, touch symbol bar, zh/en diagnostics with 1-based line/column, cancellable step-limited execution, and anti-bypass mastery gating.
> - [docs/competition/](docs/competition/PRO_GROUP_PROPOSAL.md): AIY 27 Pro-group proposal, presentation script, process cards, iPad Expo Go guide, and independent evaluation rubric.
>
> Collaboration & handover docs:
> - Full rules: [AGENTS.md](AGENTS.md) (loaded on every conversation)
> - Handover guide: [docs/handover.md](docs/handover.md)
> - Backlog: [TODO.md](TODO.md) (single source of truth)
> - Agent notes: [NOTE.md](NOTE.md) (append-only)
> - Branch registry: [.agents/branch-registry.md](.agents/branch-registry.md)
> - Remote rulesets: [scripts/github-rulesets.ps1](scripts/github-rulesets.ps1)

## Quick Verification & Running

### 1. Unified Verification (Node 24+)

```powershell
# Windows PowerShell
powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task build
powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task test
```

```bash
# macOS / Linux
bash scripts/build.sh build
bash scripts/build.sh test
```

The `test` task runs:
- JSON/JS/TS/TSX syntax validation and `tsc --noEmit` (when `node_modules` is installed)
- `apps/pc-coach-mobile/tests/*.test.ts` (10 offline test suites using Node 24 native TypeScript stripping)
- Workspace secret-hygiene check (fails if any real `sk-` API key literal appears in tracked/source files)

### 2. iPad Expo Go Preview (`apps/pc-coach-mobile`)

```bash
cd apps/pc-coach-mobile
cp .env.example .env.local   # Optional: set EXPO_PUBLIC_DEEPSEEK_API_KEY (offline fallback works without it)
npm install
npm run typecheck
npx expo start               # Scan QR code in Expo Go on iPad
```

See [docs/competition/IPAD_EXPO_GUIDE.md](docs/competition/IPAD_EXPO_GUIDE.md) for physical iPad / offline demo notes.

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
