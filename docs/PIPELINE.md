# Pipeline (CI does the heavy checks)
- **Pull request** -> `check` workflow runs two jobs side by side: `sim` (`scripts/check.mjs all`: tsc + every `*Smoke.ts`, one per CPU core, all failures listed) and `boot` (below). The required `check` job passes only when both do.
  Green tick = safe to merge. `docs/CODE-MAP.md` is git-ignored (made at session start / by `npm run check`), so it never conflicts.
- **Merge to main** -> `build` workflow makes `play.html` and publishes it two ways:
  - branch `build` (one commit, only `play.html`): download it from
    github.com/SogMuncher/no-grave-but-the-road/raw/build/play.html
  - Actions run page -> Artifacts -> `play.html` (kept 30 days).
- `play.html` is not in `main` (git-ignored). Never commit it from a PR.
- Local one-liners: `npm run check <area|script|all>` (tsc + checks, failures only, refreshes CODE-MAP),
  `npm run check:sim` (every check, no tsc), `npm run build` (typecheck + play.html). New `*Smoke.ts` files join `all`
  by themselves; add them to an area in `scripts/check.mjs`. Cloud sessions run `npm ci` at start (`.claude/settings.json`).
- Threads: work on a branch, run tsc + the check for your area only, open a PR, let CI run the full check. CI also runs the `play.html` build script (so a broken page build can't merge) and boots the built game in a browser (`npm run check:boot`): a shader that will not build fails the PR. It uses the full Chromium, not the headless shell (whose memory climbs by GBs on a busy page and killed runners).
  Don't rebuild play.html yourself.
- Merging: on a green PR press "Enable auto-merge" (squash); it merges itself when `check` passes.
- One-time repo settings (Sock): Settings -> Actions -> allow actions; Settings -> General -> allow auto-merge;
  Settings -> Rules -> require status check `check` on main.
