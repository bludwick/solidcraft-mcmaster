import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export interface Settings {
  /** null: Documents/SolidCraft/McMaster. */
  libraryFolder: string | null;
  /** Insert each saved STEP into the open design (the toolbar switch). */
  autoInsert: boolean;
  /** solidcraft-cli (or uvx) to use; null: found on its own. */
  cliPath: string | null;
  /** Start with the computer, hidden in the tray, so the button inside SolidCraft always finds the app. */
  startAtLogin: boolean;
}

const DEFAULTS: Settings = { libraryFolder: null, autoInsert: true, cliPath: null, startAtLogin: true };

export async function loadSettings(file: string): Promise<Settings> {
  try {
    return { ...DEFAULTS, ...(JSON.parse(await readFile(file, 'utf8')) as Partial<Settings>) };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { ...DEFAULTS };
    throw new Error(`${file}: ${(e as Error).message}`);
  }
}

export async function saveSettings(file: string, settings: Settings): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(settings, null, 2)}\n`);
}
