// Talking to the running SolidCraft app: find its control port, start `solidcraft-cli mcp` bridged to
// it (never a headless session), insert a STEP file and set the new component's part properties. Opening
// Move/Copy on the new part is a window action the MCP bridge doesn't offer, so that goes straight to the
// app's control channel (docs/control-protocol.md).

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { McpProcess, type McpClient } from './mcp.ts';

export const DEFAULT_CONTROL_PORT = 27878;
const HOST = '127.0.0.1';

/** Where the app writes `current.port` and its token files (docs/control-protocol.md, "Token"). */
export function controlDir(platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string): string {
  if (platform === 'win32') return path.win32.join(env.LOCALAPPDATA ?? path.win32.join(home, 'AppData', 'Local'), 'SolidCraft', 'control');
  if (platform === 'darwin') return path.posix.join(home, 'Library', 'Application Support', 'SolidCraft', 'control');
  return path.posix.join(env.XDG_DATA_HOME || path.posix.join(home, '.local', 'share'), 'solidcraft', 'control');
}

/** The port the app last opened its control channel on, else the default. */
export async function appPort(dir: string): Promise<number> {
  try {
    const port = Number.parseInt((await readFile(path.join(dir, 'current.port'), 'utf8')).trim(), 10);
    if (port > 0 && port < 65536) return port;
  } catch {
    // no app has written one yet
  }
  return DEFAULT_CONTROL_PORT;
}

export function isListening(port: number, timeoutMs = 500): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  const socket = connect({ host: HOST, port });
  const done = (ok: boolean) => {
    socket.destroy();
    resolve(ok);
  };
  socket.setTimeout(timeoutMs, () => done(false));
  socket.once('connect', () => done(true));
  socket.once('error', () => done(false));
  return promise;
}

/** The app's control token: `SOLIDCRAFT_CONTROL_TOKEN`, else the token file it wrote for this port. */
export async function controlToken(dir: string, port: number, env: NodeJS.ProcessEnv): Promise<string> {
  return env.SOLIDCRAFT_CONTROL_TOKEN || (await readFile(path.join(dir, `${port}.token`), 'utf8')).trim();
}

export interface ControlCall {
  method: string;
  params: Record<string, unknown>;
}

/** Requests on one control connection, one after another; the first refusal stops the rest and is thrown. */
export async function controlCalls(port: number, token: string, calls: ControlCall[], timeoutMs = 10_000): Promise<unknown[]> {
  const socket = connect({ host: HOST, port });
  const replies = createInterface({ input: socket, crlfDelay: Infinity })[Symbol.asyncIterator]();
  const results: unknown[] = [];
  const timer = setTimeout(() => socket.destroy(new Error(`SolidCraft did not answer within ${timeoutMs / 1000} s`)), timeoutMs);
  try {
    for (const [i, call] of calls.entries()) {
      socket.write(`${JSON.stringify({ id: i + 1, method: call.method, params: call.params, token })}\n`);
      for (;;) {
        const next = await replies.next();
        if (next.done) throw new Error('SolidCraft closed the connection');
        const reply = JSON.parse(next.value) as { id?: number; ok?: boolean; result?: unknown; error?: string };
        if (reply.id !== i + 1) continue; // an event line, or another request's
        if (!reply.ok) throw new Error(`${call.method}: ${reply.error ?? 'refused'}`);
        results.push(reply.result);
        break;
      }
    }
    return results;
  } finally {
    clearTimeout(timer);
    socket.destroy();
  }
}

/** How to start the MCP server: `solidcraft-cli …`, or `uvx solidcraft …`. */
export interface Cli {
  command: string;
  args: string[];
}

function cliFrom(command: string): Cli {
  return /^uvx(\.exe)?$/i.test(path.basename(command)) ? { command, args: ['solidcraft'] } : { command, args: [] };
}

function onPath(name: string, platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string | null {
  const sep = platform === 'win32' ? ';' : ':';
  const exts = platform === 'win32' ? (env.PATHEXT ?? '.EXE;.CMD;.BAT').split(';') : [''];
  for (const dir of (env.PATH ?? env.Path ?? '').split(sep).filter(Boolean)) {
    for (const ext of exts) {
      const file = path.join(dir, name + ext.toLowerCase());
      if (existsSync(file)) return file;
    }
  }
  return null;
}

/**
 * The configured CLI, `SOLIDCRAFT_CLI`, `solidcraft-cli` on PATH or in SolidCraft's install folders,
 * else `uvx solidcraft`. An app started from a desktop menu may have a shorter PATH than a terminal,
 * hence the install folders.
 */
export function findCli(configured: string | null | undefined, platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string): Cli | null {
  for (const given of [configured, env.SOLIDCRAFT_CLI]) if (given && existsSync(given)) return cliFrom(given);
  const exe = platform === 'win32' ? 'solidcraft-cli.exe' : 'solidcraft-cli';
  const installed =
    platform === 'win32'
      ? [
          env.ProgramFiles && path.join(env.ProgramFiles, 'SolidCraft', exe),
          env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs', 'SolidCraft', exe),
        ]
      : [path.join(home, '.local', 'bin', exe), path.join('/usr/bin', exe), path.join('/usr/local/bin', exe)];
  const cli = onPath('solidcraft-cli', platform, env) ?? installed.find((p): p is string => !!p && existsSync(p));
  if (cli) return cliFrom(cli);
  const uvxName = platform === 'win32' ? 'uvx.exe' : 'uvx';
  const uvx = onPath('uvx', platform, env) ?? [path.join(home, '.local', 'bin', uvxName), path.join(home, '.cargo', 'bin', uvxName)].find(existsSync);
  return uvx ? cliFrom(uvx) : null;
}

export interface PartProperties {
  /** The component's name. */
  name: string;
  partNumber: string | null;
  description: string | null;
}

export interface Inserted {
  component: number | string;
  componentName: string;
  /** The new placement's occurrence id. */
  occurrence?: number;
  /** Set when the part went in but its properties could not be set. */
  warning?: string;
}

/**
 * `file.insert_step`, then `component.metadata.set` on the new component (a purchased part), then free it: the first
 * part in an empty design comes in grounded, and Move/Copy refuses a grounded placement.
 */
export async function insertPart(client: McpClient, file: string, part: PartProperties): Promise<Inserted> {
  const reply = (await client.callTool('call_command', { id: 'file.insert_step', params: { path: file, name: part.name } })) as {
    component?: number | string;
    component_name?: string;
    occurrence?: number;
  };
  if (reply.component === undefined) throw new Error(`SolidCraft inserted ${path.basename(file)} but named no component`);
  const inserted: Inserted = { component: reply.component, componentName: reply.component_name ?? part.name, occurrence: reply.occurrence };
  const params: Record<string, unknown> = { component: reply.component, bom_type: 'purchased' };
  if (part.partNumber) params.part_number = part.partNumber;
  if (part.description) params.description = part.description;
  try {
    await client.callTool('call_command', { id: 'component.metadata.set', params });
  } catch (e) {
    inserted.warning = `part properties not set: ${(e as Error).message}`;
  }
  if (reply.occurrence !== undefined) {
    try {
      await client.callTool('call_command', { id: 'occurrence.ground', params: { occurrence: reply.occurrence, grounded: false } });
    } catch (e) {
      inserted.warning = [inserted.warning, `could not unground it: ${(e as Error).message}`].filter(Boolean).join('; ');
    }
  }
  return inserted;
}

/** The app isn't accepting connections: Preferences → Assistant → Agents through MCP is off, or it isn't open. */
export class NotRunning extends Error {}
export class CliMissing extends Error {}

export interface LinkOptions {
  controlDir: string;
  cli: () => Cli | null;
  /** For `SOLIDCRAFT_CONTROL_TOKEN`. */
  env: NodeJS.ProcessEnv;
  clientName: string;
  clientVersion: string;
}

export class SolidCraftLink {
  private readonly opts: LinkOptions;
  private proc: McpProcess | null = null;
  private key = '';
  private ready: Promise<McpClient> | null = null;

  constructor(opts: LinkOptions) {
    this.opts = opts;
  }

  async status(): Promise<{ running: boolean; port: number }> {
    const port = await appPort(this.opts.controlDir);
    return { running: await isListening(port), port };
  }

  /** One server per port, CLI and library folder; a changed one, or a dead server, starts a new one. */
  private client(cli: Cli, port: number, allowFolder: string): Promise<McpClient> {
    const args = [...cli.args, 'mcp', '--connect', `${HOST}:${port}`, '--allow-path', allowFolder, '--compact'];
    const key = JSON.stringify([cli.command, args]);
    if (this.ready && this.proc?.alive && key === this.key) return this.ready;
    this.close();
    const proc = new McpProcess(cli.command, args);
    this.proc = proc;
    this.key = key;
    const ready = proc.client.initialize(this.opts.clientName, this.opts.clientVersion).then(() => proc.client);
    ready.catch(() => {
      if (this.proc === proc) this.close();
    });
    this.ready = ready;
    return ready;
  }

  async insert(file: string, allowFolder: string, part: PartProperties): Promise<Inserted> {
    const cli = this.opts.cli();
    if (!cli) throw new CliMissing('solidcraft-cli not found');
    const { running, port } = await this.status();
    if (!running) throw new NotRunning(`no SolidCraft app is listening on ${HOST}:${port}`);
    return insertPart(await this.client(cli, port, allowFolder), file, part);
  }

  /**
   * Selects the new placement and opens Move/Copy on it, with its arrows, as Fusion does after an insert. `ui.start`
   * answers without an error when it opens nothing (a grounded or locked placement), so the answer is checked.
   */
  async startMove(occurrence: number): Promise<void> {
    const port = await appPort(this.opts.controlDir);
    const token = await controlToken(this.opts.controlDir, port, this.opts.env);
    const [, started] = await controlCalls(port, token, [
      { method: 'engine.execute', params: { command: 'select.set', params: { items: [{ type: 'occurrence', path: [occurrence] }] } } },
      { method: 'ui.start', params: { command: 'solid.move' } },
    ]);
    const open = started as { dialog?: unknown; tool?: unknown; status?: string | null } | null;
    if (!open?.dialog && !open?.tool) throw new Error(open?.status || 'Move/Copy did not open (is the part grounded or locked?)');
  }

  close(): void {
    this.proc?.close();
    this.proc = null;
    this.ready = null;
    this.key = '';
  }
}
