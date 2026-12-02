# McMaster for SolidCraft

Browse mcmaster.com in a window next to [SolidCraft](https://solidcraft.io), click Save on a part's 3D STEP, and the
part is inserted into the open SolidCraft design with its part number and description filled in. Every saved part is also
kept in a folder, so you can insert it again later. Windows and Linux.

![The app: a toolbar above mcmaster.com](docs/screenshots/app-window.png)

*The toolbar after saving a part, with the Recent parts list and the saved status:*

![Toolbar after a STEP save](docs/screenshots/toolbar-after-save.png)

> **Early version (0.x).** It is covered by automated tests but has not yet been tried on many machines. Expect rough edges,
> and please [open an issue](https://github.com/luwi8011/solidcraft-mcmaster/issues) if something breaks.

## Download

| System | File | Updates itself |
|---|---|---|
| Windows installer (recommended) | [McMaster-for-SolidCraft-Setup.exe](https://github.com/luwi8011/solidcraft-mcmaster/releases/latest/download/McMaster-for-SolidCraft-Setup.exe) | yes |
| Windows, no install | [McMaster-for-SolidCraft-Portable.exe](https://github.com/luwi8011/solidcraft-mcmaster/releases/latest/download/McMaster-for-SolidCraft-Portable.exe) | no |
| Linux AppImage (recommended) | [McMaster-for-SolidCraft.AppImage](https://github.com/luwi8011/solidcraft-mcmaster/releases/latest/download/McMaster-for-SolidCraft.AppImage) | yes |
| Linux .deb (Debian, Ubuntu) | [McMaster-for-SolidCraft.deb](https://github.com/luwi8011/solidcraft-mcmaster/releases/latest/download/McMaster-for-SolidCraft.deb) | no |

All versions are on the [releases page](https://github.com/luwi8011/solidcraft-mcmaster/releases).

### Install

- **Windows:** run `McMaster-for-SolidCraft-Setup.exe` (or just double-click the portable .exe). The app is **not code
  signed**, so Windows SmartScreen shows "Windows protected your PC". Click **More info → Run anyway**.
- **Linux AppImage:** make it executable (`chmod +x McMaster-for-SolidCraft.AppImage`) and run it.
- **Linux .deb:** `sudo apt install ./McMaster-for-SolidCraft.deb`.

The installer and AppImage check GitHub for a newer version when they start, download it in the background, and the
toolbar then shows "Update x.y.z ready, restart to install". It is also installed when you quit.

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
AppImage + .deb and attaches them to a GitHub release together with `latest.yml`, `latest-linux.yml` and the
`.blockmap` files the in-app updater reads. File names are fixed (no version number) so the `releases/latest/download/`
links above keep working.

No display? `electron-headless` (a workspace wrapper) runs the app with Ozone's headless backend for smoke tests, and
the screenshots in `docs/screenshots/` were captured that way with `webContents.capturePage()` on the real windows.

Layout: `src/main.ts` (window, downloads, toolbar actions), `src/partinfo.ts` (part number and description),
`src/update.ts` (self-update), `src/library.ts` (folder + `parts.json`), `src/mcp.ts` (MCP client), `src/solidcraft.ts` (finding the app and
CLI, inserting), `src/toolbar/` + `static/toolbar.html` (toolbar).

## License and credits

[MIT](LICENSE), Copyright (c) 2026 Lucas Wilson.

This project is independent. It is not affiliated with or endorsed by McMaster-Carr Supply Company or by Tangency Labs
(the makers of SolidCraft). McMaster-Carr and SolidCraft are trademarks of their owners. The app only shows
mcmaster.com in a browser window; it does not scrape the site or use any McMaster API.
