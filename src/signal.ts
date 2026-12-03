// How the McMaster-Carr button inside SolidCraft reaches this app. A SolidCraft plugin can't start a
// program, but it may read and write files in a folder granted at install: the parts folder. The app
// keeps `app.json` there with a heartbeat while it runs, and the plugin writes `open-request.json`,
// which the app watches. The names must match plugin/mcmaster-src/src/lib.rs.

import { readFileSync, rmSync, watch } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const APP_FILE = 'app.json';
export const REQUEST_FILE = 'open-request.json';
export const HEARTBEAT_EVERY_MS = 30_000;

export async function writeHeartbeat(folder: string, pid: number, version: string, now = Date.now()): Promise<void> {
  await mkdir(folder, { recursive: true });
  const path = join(folder, APP_FILE);
  await writeFile(`${path}.tmp`, `${JSON.stringify({ pid, version, heartbeat: Math.floor(now / 1000) })}\n`);
  await rename(`${path}.tmp`, path);
}

/** Removes `app.json` when it is this process's, so a second copy that took over keeps its own. Synchronous: it runs as the app quits. */
export function removeHeartbeat(folder: string, pid: number): void {
  const path = join(folder, APP_FILE);
  try {
    const written: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (written && typeof written === 'object' && 'pid' in written && written.pid === pid) rmSync(path);
  } catch {
    // gone already, or not ours to read
  }
}

/**
 * Calls `onRequest` when the plugin writes `open-request.json`. SolidCraft writes a temporary sibling and
 * renames it, so one click can raise several events: they are folded into one call.
 */
export function watchRequests(folder: string, onRequest: () => void, settleMs = 150): () => void {
  let timer: NodeJS.Timeout | undefined;
  const watcher = watch(folder, (_event, name) => {
    if (name?.toString() !== REQUEST_FILE) return;
    clearTimeout(timer);
    timer = setTimeout(onRequest, settleMs);
  });
  return () => {
    clearTimeout(timer);
    watcher.close();
  };
}

const quote = (arg: string) => `"${arg.replace(/(["`$\\])/g, '\\$1')}"`;

/** A freedesktop autostart entry that starts the app in the tray (Linux; Windows uses login items). */
export function autostartEntry(exec: string, name: string): string {
  return ['[Desktop Entry]', 'Type=Application', `Name=${name}`, `Exec=${quote(exec)} --hidden`, 'X-GNOME-Autostart-enabled=true', ''].join('\n');
}
