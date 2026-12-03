# In this life I have infinite tokens.

> **Current repository state: AIY 27 High School Pro-group cross-platform iPad prototype + desktop learning modules + multi-agent collaboration rules.**
>
> The workspace ships three offline-testable modules and competition documentation:
>
> - [apps/pc-coach-mobile](apps/pc-coach-mobile/package.json): **PC Coach ("装机小机灵") — AIY 27 High School Pro-group Expo Go / iPad Prototype**.
>   - **Pre-group 4-stage core flow**: `intro` (认识电脑) → `connect` (虚拟连线) → `care` (保养判断) → `build` (虚拟装机), touch-first (`>=44pt` targets), strict hands-on completion gating (zero skip bypasses).
>   - **Pro-group advancements**:
>     1. **Pro Build & Compatibility Studio**: `ATX` / `mATX` / `ITX` multi-case profiles, 8-category catalog, real compatibility errors (deliberately permits invalid selections to demonstrate faults), thermal paste & cooler/PSU airflow orientation physics, FPS/bottleneck telemetry, and an interactive **POST Boot Diagnostic Sandbox** linked to **rear-case wiring** (AC cord, PSU rocker switch, GPU vs motherboard display port, front-panel power header).
>     2. **DeepSeek V4.1 flash AI Coach**: beginner-friendly error explanations, build hints, and scene-aware Q&A with in-memory caching, per-minute/session rate limits, and deterministic offline fallback.
>   - **"3渲2" (3D-to-2D Cel-Shading) & Smooth Tap-to-Flip Case**: `MeshToonMaterial` + 4-step `NearestFilter` gradient texture + `BackSide` ink outline + `OrthographicCamera`, paired with instant offline Canvas2D / `react-native-svg` fallback. Tapping the 3D PC case or HUD flip button smoothly rotates the case `0 ↔ π` along the Y-axis to expose the rear wiring face.
> - [apps/hardware-course](apps/hardware-course/README.md): **4-stage Hardware Course** (Electron + Vanilla JS + Three.js cel-shading; 19 offline tests passing).
> - [apps/pc-builder](apps/pc-builder/README.md): **3D PC Builder Demo** (Electron + Three.js; 35 pure-logic offline tests / 74 full tests).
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

### 1. Unified Offline Verification (Node 24+, no network required)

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
- `apps/pc-coach-mobile/tests/*.test.ts` (Node 24 native TypeScript stripping, 100% offline)
- `apps/hardware-course/tests/*.test.js` (19 offline tests)
- `apps/pc-builder` pure non-`three` offline tests (or full `npm test` when `node_modules` is present)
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
