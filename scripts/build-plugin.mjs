#!/usr/bin/env node
// Builds the SolidCraft plugin (the McMaster-Carr button): the Rust crate to a WebAssembly component,
// `solidcraft-cli plugin check` + `plugin test`, then dist-plugin/mcmaster.zip.
// Needs: Rust with the wasm32-unknown-unknown target, wasm-tools, solidcraft-cli (or uvx).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'plugin', 'mcmaster-src');
const pkg = join(root, 'plugin', 'mcmaster');
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });

const manifest = await readFile(join(pkg, 'plugin.json'));
const { version } = JSON.parse(manifest.toString());
const crateVersion = /^version = "(.+)"$/m.exec(await readFile(join(src, 'Cargo.toml'), 'utf8'))?.[1];
if (crateVersion !== version) throw new Error(`plugin.json is ${version} but Cargo.toml is ${crateVersion}: raise both`);

run('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '--quiet'], { cwd: src });
run('wasm-tools', ['component', 'new', join(src, 'target/wasm32-unknown-unknown/release/mcmaster_src.wasm'), '-o', join(pkg, 'mcmaster.wasm')]);

const cli = await findCli();
run(cli.command, [...cli.args, 'plugin', 'check', pkg]);
run(cli.command, [...cli.args, 'plugin', 'test', pkg, '--require-cases']);

// The installable package, without tests: a stored zip with a fixed name, so a release links stay put.
const files = [
  ['plugin.json', manifest],
  ['mcmaster.wasm', await readFile(join(pkg, 'mcmaster.wasm'))],
  ['icons/mcmaster.svg', await readFile(join(pkg, 'icons', 'mcmaster.svg'))],
];
const zipPath = join(root, 'dist-plugin', 'mcmaster.zip');
await mkdir(dirname(zipPath), { recursive: true });
await writeFile(zipPath, storedZip(files));
console.log(`wrote ${zipPath} (plugin ${version})`);

/** $SOLIDCRAFT_CLI, solidcraft-cli on PATH, else uvx solidcraft. */
async function findCli() {
  if (process.env.SOLIDCRAFT_CLI) return { command: process.env.SOLIDCRAFT_CLI, args: [] };
  for (const [command, args] of [['solidcraft-cli', []], ['uvx', ['solidcraft']]]) {
    try {
      execFileSync(command, [...args, '--version'], { stdio: 'ignore' });
      return { command, args };
    } catch {}
  }
  const cache = join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'solidcraft', 'cli');
  const latest = (await readdir(cache).catch(() => [])).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
  if (latest && existsSync(join(cache, latest, 'solidcraft-cli'))) return { command: join(cache, latest, 'solidcraft-cli'), args: [] };
  throw new Error('solidcraft-cli not found: set SOLIDCRAFT_CLI, or install uv');
}

function storedZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const n = Buffer.from(name);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, n, data);
    centrals.push(central, n);
    offset += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}
