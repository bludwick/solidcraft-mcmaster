# McMaster-Carr for SolidCraft

Search mcmaster.com in a window next to SolidCraft, click Save on a part's 3D STEP, and the part is
inserted into the open SolidCraft design with its part number and description. Windows and Linux.

Status: phases 1–2 built, not yet run on the laptop. See [PLAN.md](PLAN.md).

## Using it

- SolidCraft must be open with **Preferences → Assistant → Agents through MCP → Let AI agents connect** on.
  The toolbar dot turns green when it is.
- Save a STEP (3-D STEP) from any McMaster part. It goes to `Documents/SolidCraft/McMaster/` and, with
  **Insert into design** on, into the open design at the origin, named `<part number> <description>`, with
  part number, description and BOM type "purchased" set.
- Other downloads (PDF, DWG) go to the normal Downloads folder.
- `parts.json` in the parts folder lists every saved part. **Recent parts → Insert again** reuses the saved file.
- SolidCraft closed or switch off: the part is still saved; drag it in from SolidCraft's Parts Library panel
  pointed at the same folder.
- `solidcraft-cli` is found on PATH, in SolidCraft's install folder, through `SOLIDCRAFT_CLI`, or `uvx solidcraft`;
  else **Locate CLI…** appears. Settings live in the app's user-data folder (`settings.json`).

## Development

```sh
npm ci
npm run check            # TypeScript, sources and tests
npm test                 # unit tests (node --test)
npm run test:solidcraft  # against a real headless SolidCraft (uvx solidcraft)
npm run dist             # installers into release/ (build machines do this: .github/workflows/release.yml)
```

Releases: push a `v*` tag; GitHub Actions builds the Windows NSIS installer + portable .exe and the Linux
AppImage + .deb and attaches them to a release.

In this container (no display) the app runs only headless, for smoke tests:
`electron-headless node_modules/electron/dist/electron . --remote-debugging-port=9333`, then inspect the views
over CDP. Window sizes are 1×1 there, so screenshots of the app itself are blank. Download Electron's binary
first with `node node_modules/electron/install.js`. McMaster's product pages stay empty in this
headless browser, so real downloads are tested on the laptop.

Layout: `src/main.ts` (window, downloads, toolbar actions), `src/partinfo.ts` (part number and description),
`src/library.ts` (folder + `parts.json`), `src/mcp.ts` (MCP client), `src/solidcraft.ts` (finding the app and
CLI, inserting), `src/toolbar/` + `static/toolbar.html` (toolbar).
