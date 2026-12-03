# Plan: McMaster-Carr for SolidCraft

Status: **phases 1–3 built** (2026-12-03): app, releases, and the McMaster-Carr button inside SolidCraft (a plugin); not yet tried on the laptop.
What changed from this plan while building is listed at the end ("Built").

Goal: the Fusion 360 "Insert McMaster-Carr Component" experience for SolidCraft. Browse and search
mcmaster.com in a window next to SolidCraft, click Save on a part's 3D STEP, and the part lands in
the open design with its part number and description filled in. Works on **Windows and Linux**.

Sister project: [`solidcraft-sendcutsend`](https://github.com/luwi8011/solidcraft-sendcutsend)
(SendCutSend sheet metal rules, materials and checks).

## What limits the design

Checked in SolidCraft 0.53.0 source (`_upstream/solidcraft`) and McMaster's docs:

- **SolidCraft plugins can't reach the internet or show a web page.** They are sandboxed
  WebAssembly (`docs/plugin-runtime.md`: `net: true` is refused) and draw only host widgets
  (tables, forms, buttons). The McMaster site therefore can't live inside a plugin.
- **McMaster's official API has no search.** The [Product Information API](https://www.mcmaster.com/help/api/)
  is for approved business accounts only (client certificate, 24 h tokens, subscription limits) and
  looks up known part numbers. Fusion shows McMaster's own website instead, and so do we.
- **Scraping mcmaster.com is out**: bot protection, against their terms, breaks on site changes.
  Showing the site in a browser window that Lucas uses himself is just browsing.
- SolidCraft can be driven from outside through its MCP server, `solidcraft-cli mcp`. On Windows and
  Linux it bridges to the running app on `127.0.0.1:27878`. This requires **Preferences → Assistant →
  Agents through MCP → Let AI agents connect**. The useful engine commands are:
  - `file.insert_step`: STEP/IGES into a new component; assemblies become nested components.
  - `component.metadata.set`: part_number, description, revision for the BOM.
- SolidCraft's **Parts Library panel** shows a folder of STEP files with pictures. Dragging one in
  inserts it, which gives a fallback with no app at all.

## Decision: a companion window built with Electron

Option B from the first review, McMaster inside SolidCraft's own window, was dropped. It needs a
modified copy of SolidCraft that would be rebased every release. Its Linux side, a WebKitGTK view
inside SolidCraft's wgpu window, is the hardest part of it. Fusion's McMaster feature is also a
separate window, so a companion window gives the same experience.

The browser engine is **Electron**, which bundles its own Chromium. Lucas asked for something other
than Edge that also runs on Linux.

| Engine | Windows | Linux | Why not / why |
|---|---|---|---|
| WebView2 (WPF/.NET) | Edge | none | Windows only |
| Tauri / wry | Edge (WebView2) | WebKitGTK | still Edge on Windows; two engines to test against McMaster's site |
| Qt WebEngine (PySide6) | Chromium | Chromium | works, but heavier packaging (Python + Qt) for no gain |
| **Electron** | **Chromium** | **Chromium** | same engine everywhere, mature download API, one-command installers |

Cost of Electron: an installer around 100 MB.

## How it works

1. **Window.** `BrowserWindow` opens `https://www.mcmaster.com/`.
   - Session partition `persist:mcmaster`, so the McMaster login is remembered.
   - The site view gets `contextIsolation: true`, no Node integration, and a plain Chrome user agent
     with the `Electron/x` token removed, in case the site treats it as a bot.
   - Navigation stays on mcmaster.com domains; other links open in the system browser.
   - A thin toolbar (a second `WebContentsView`) shows:
     - SolidCraft connection status
     - an "Insert into design" on/off switch
     - "Open McMaster folder"
     - a list of recent parts, each with "Insert again"
2. **Catch the download.** `session.on('will-download')` puts every STEP/STP the user saves into the
   library folder:
   - Windows: `Documents\SolidCraft\McMaster\`
   - Linux: `~/Documents/SolidCraft/McMaster/`
   - The folder can be changed in settings.
   - Other formats (PDF datasheets, DWG) go to the normal Downloads folder.
3. **Part metadata.** The part number comes from the file name, else from the page URL
   (`mcmaster.com/<part number>/`). The description comes from the file name, else from the page
   title. A `parts.json` index in the folder keeps the part number, description, source URL and date.
   - McMaster names downloads `<part number>_<description>.STEP` (confirmed 2026-12-03:
     `91251A542_Black-Oxide Alloy Steel Socket Head Screw.STEP`, no login needed).
4. **Insert into SolidCraft.** The app keeps one `solidcraft-cli mcp --compact` child process and
   speaks MCP (JSON-RPC over stdio):
   - `call_command file.insert_step {path}`
   - `call_command component.metadata.set {component, part_number, description}` on the new
     component, and the component is named `<part number> <description>`.
   - Before inserting, it checks that the desktop app is listening on `127.0.0.1:27878`. If not,
     the part is only saved to the folder and the toolbar says so. It never inserts into a hidden
     headless session.
   - The CLI is found on `PATH` or through a setting / `SOLIDCRAFT_CLI`. On Linux `uvx solidcraft mcp`
     also works (PyPI package `solidcraft`).
5. **Fallback.** Every part is already in the library folder, so with the app closed or the switch
   off, it can be dragged in from SolidCraft's Parts Library panel. Point the panel at that folder
   once.

Placement: parts insert at the origin, as in Fusion; Lucas moves them into place. Inserting the
same part again reuses the cached file. Updating that file in a later version needs no new download.

## Build and release

- Project: Electron and TypeScript, built with `electron-builder`.
  - Windows: NSIS installer and a portable `.exe`.
  - Linux: AppImage and `.deb`.
- GitHub Actions builds both on tagged releases (`windows-latest`, `ubuntu-latest`), as
  `kinect-fusion-scanner` does for Windows. The code-server container can't run a GUI, so the
  build machines do the packaging.
- No installs on the laptop beyond the app itself. SolidCraft and `solidcraft-cli` are already there.

## Tests

- Unit tests (Vitest, run here):
  - part number and description parsing from file names and URLs
  - the `parts.json` index
  - the MCP client's request/response handling against recorded replies
- Integration test here: a headless `uvx solidcraft mcp` on Linux inserts a sample STEP and sets
  metadata; the test checks the reply through `inspect_design`.
- End-to-end on the laptop by Lucas: download three parts (a screw, a bearing, an assembly such as a
  hinge) and check that they appear in the design and the BOM.

## Phases

1. Window, download catching, library folder and `parts.json`. Usable with Parts Library drag-in.
2. Auto-insert through MCP, with metadata and the toolbar.
3. Release builds for Windows and Linux, and first run on the laptop.
4. Optional, not planned: McMaster API part-number lookup (`insert 91251A542`) if Lucas gets a
   business account approved; this would add specs and price as well.

Effort: about 1–2 days for phases 1–3.

## Open questions

- Insert parts copied into each design (default; `file.insert_step`) or as linked library parts?
  Lucas left this unset; copying is the default.

## Built (2026-12-02)

Phases 1 and 2, as planned, with these details settled in code:

- The server is started as `solidcraft-cli mcp --connect 127.0.0.1:<port> --allow-path <library folder> --compact`.
  `--connect` never falls back to a headless session; `--allow-path` is needed because the library folder is not
  beside the open design. The port is read from SolidCraft's `control/current.port` (27878 when missing).
- Inserting is `call_command {id: "file.insert_step", params: {path, name}}`, then
  `component.metadata.set {component, part_number, description, bom_type: "purchased"}`.
- Tests use Node's own runner (`node --test`, TypeScript run directly) instead of Vitest: no extra dependency.
- McMaster's product pages stay empty in the container's headless browser; they work in the app on Windows.

## The button inside SolidCraft (2026-12-03)

Lucas wants to click a button in SolidCraft, pick a part, and have it inserted. SolidCraft 0.53 plugins can't start
programs or open links (RFC 0018 "Send to App" would allow it; its plugin `launch` permission is held for security
review), and a ribbon button can only run plugin code. So:

- A command plugin (`plugin/`, Rust → WebAssembly) puts **McMaster-Carr** on the Insert tab. Its entry reads
  `app.json` in the granted parts folder and writes `open-request.json` there.
- The app runs in the tray (starts with the computer, `--hidden`; closing the window hides it), keeps the heartbeat in
  `app.json`, and shows its window when `open-request.json` changes. mcmaster.com loads on first show.
- A ribbon click opens SolidCraft's entry dialog ("no inputs") first, so it is button + **Run**: SolidCraft always
  shows that dialog for plugin entries.
- Checked here: plugin `check` + test cases, the entry run on a real headless SolidCraft (writes the file; no undo step,
  design not marked unsaved), and that request raising the hidden app headless.
- Checked on Windows (win11-kinect, 2026-12-03, SolidCraft 0.53.0 GUI in Lucas's session, own data folder and port):
  the button on the Insert tab, its dialog (the preview does nothing: the entry asks `plugin.preview` and returns),
  Run brings the hidden window up in front of SolidCraft (keyboard focus stays with SolidCraft and the taskbar button
  flashes; one click into the window takes it), a real 3-D STEP download from mcmaster.com inserted as
  `91251A542 Black-Oxide Alloy Steel Socket Head Screw` with part number, description and BOM type purchased.
- Installed on the laptop 2026-12-03 (app 0.2.0 from a workflow_dispatch build, plugin 0.1.0, grant
  `OneDrive\Documents\SolidCraft\McMaster`). A scheduled task couldn't start the app in Lucas's session there (tasks
  don't run while his session is locked or the display is off), so he starts it once from the Start menu.
- Replace with the host's Send to App `launch` once SolidCraft ships it: then the app needn't wait in the tray.
