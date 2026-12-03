# Handoff: solidcraft-mcmaster (2026-12-03)

Read `README.md` (usage, install, dev commands) and `PLAN.md` (design, what was checked where) first. Workspace notes:
`/config/workspace/AGENTS.md` (environment, `ws-publish`, memrun, electron-headless).

## Goal
Lucas wants the Fusion 360 "Insert McMaster-Carr component" flow in SolidCraft 0.53: a button inside SolidCraft opens a
McMaster window, he saves a part's 3-D STEP, it is inserted into the open design (part number + description + BOM type
purchased), Move/Copy arrows open on it, and the McMaster window closes. Windows (his laptop) + Linux.

## Pieces (all in this repo, branch `work`, public repo luwi8011/solidcraft-mcmaster)
- **App** (Electron, TypeScript in `src/`): `main.ts` (window, tray, downloads, toolbar actions), `solidcraft.ts` (CLI discovery,
  MCP insert, control-channel `startMove`), `signal.ts` (heartbeat `app.json` + watch `open-request.json`), `library.ts`,
  `partinfo.ts`, `mcp.ts`, `update.ts` (auto-update), `toolbar/` + `static/toolbar.html`.
- **Plugin** (Rust to WebAssembly, `plugin/mcmaster-src/`, package in `plugin/mcmaster/`): ribbon button "McMaster-Carr" on the Insert
  tab; entry `open` writes `open-request.json` into the granted parts folder; refuses ("isn't running") when `app.json` heartbeat
  is older than 120 s. SolidCraft plugins cannot start programs, hence the tray app that waits.
- **CI** `.github/workflows/release.yml`: builds Windows + Linux apps and `plugin` job (`mcmaster.zip`). Tag `v*` publishes a release.

## State
Done and verified (unit tests 28 pass, `npm run check`, `npm run test:solidcraft`, plugin `check`/`test` 3 cases):
- Button -> window -> real 3-D STEP download -> insert with metadata, tested on the Windows VM (win11-kinect) in a real SolidCraft GUI.
- After insert: part is ungrounded (`occurrence.ground grounded:false`; Move/Copy refuses grounded parts, and the first part in an
  empty design is grounded), `select.set` occurrence + `ui.start solid.move` via control channel opens Move/Copy with arrows
  (screenshot confirmed), then `win.hide()`. `startMove` throws if `ui.start` answers with no dialog/tool.
- Tray app: starts with the computer (`--hidden`, login item named "McMaster for SolidCraft"), closing hides it.
- Laptop (`cad-laptop`): app **0.2.0 newest CI build installed** (run 47017763955, includes Move/Copy + hide), plugin 0.1.0 installed
  in his running SolidCraft with grant `C:\Users\lucas\OneDrive\Documents\SolidCraft\McMaster` (note OneDrive Documents).
  The silent installer closed his running app; **he must start "McMaster for SolidCraft" from the Start menu once**.

Not verified: behaviour on the laptop's own screen; keyboard focus handoff to SolidCraft after hide; multi-part assemblies
(Move/Copy may refuse a rigid group; toolbar then shows the reason); tray icon on a real desktop (headless only).

## Next steps
1. Wait for Lucas's feedback from the laptop. Fix what he reports.
2. When he's happy: tag and release. Bump nothing (package.json is 0.2.0, plugin 0.1.0 in `plugin.json` + `Cargo.toml`);
   `git push origin HEAD:main` is also needed after a release (ws-publish pushes `work`; GitHub shows `main`), then
   `git tag v0.2.0 && git push origin v0.2.0`. Then tell agent `1126734` (it updates WP posts 3866/3867 and docs/screenshots; it was
   told v0.1.0 is "latest" and lacks mcmaster.zip until the tag).
3. Optional: assembly (hinge) insert test; `flashFrame(false)` / focus polish; replace tray waiting with SolidCraft's "Send to App
   launch" once SolidCraft ships it (RFC 0018, held for security review).

## Gotchas
- `ws-publish -m "..."` from the repo commits the whole tree and pushes `work`; another session also edits `docs/screenshots` and README images.
- Plugin dialog: SolidCraft always shows an entry dialog ("Run") first; it previews the entry with no grants, so the plugin calls
  `plugin.preview` and returns early. `engine.execute mcmaster.open` needs `{approval}` from `plugin.install dry_run`.
- Plugin ribbon slot `label` is what the button shows; schema `title` only fills the dialog. Error variant `InvalidInput` reads
  "McMaster-Carr: <reason>"; `Unsupported` adds "does not support this".
- ui.* methods are control-channel only (token in `%LOCALAPPDATA%\SolidCraft\control\<port>.token` or `SOLIDCRAFT_CONTROL_TOKEN`);
  MCP has no `ui.start`. New tabs' sessions didn't know `mcmaster.open` via `engine.execute`; the button itself is fine.
- Starting apps in Lucas's desktop session over SSH: scheduled task with `/it` works on win11-kinect via a `wscript` hidden `.vbs`
  wrapper; on the laptop it failed twice (locked session?). Stop after two failures; ask Lucas to start the app.
- VM focus: clicks only register when the target window is foreground (KiCad was in front once); an Alt tap + SetForegroundWindow
  script (`front.ps1`) raised it. `ui.screenshot` fails for minimized/covered windows.
- Windows packaging: `electron-builder --win dir -c.win.signAndEditExecutable=false` works on Linux for a test folder; the real
  installer comes from GitHub Actions (`gh workflow run release.yml --ref work`, ~5 min, `gh run download <id> -n windows-latest -n plugin`).
- Plugin build here needs zig as linker: `export CC=/config/.local/share/zig/zig-cc CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER=...zig-cc`
  then `npm run build:plugin` (under `memrun`). Headless Electron: `electron-headless` and `memrun`, never `prlimit --as`. Tray is skipped
  under `--ozone-platform=headless` (GTK abort).
- Do not touch `C:\Users\lucas\scs-test` or the sendcutsend plugin on the VM/laptop (other session). Lucas's laptop SolidCraft has an
  open "CZ75 Trigger" design with unsaved changes: never close or switch it.
- Files left on the laptop: `Downloads\mcmaster-install\` (installer + mcmaster.zip). VM test files were all removed.

## Lucas's preferences
Terse results, evidence first; wants it to work on the laptop he tests; wants buttons inside SolidCraft; ok with the tray-app design.
He calls the McMaster window "solidworks window" at times.
