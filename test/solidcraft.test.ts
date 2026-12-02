import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { appPort, controlDir, DEFAULT_CONTROL_PORT, findCli, isListening } from '../src/solidcraft.ts';

const root = await mkdtemp(join(os.tmpdir(), 'mcmaster-sc-unit-'));
after(() => rm(root, { recursive: true, force: true }));

test('control folder per system', () => {
  assert.equal(controlDir('win32', { LOCALAPPDATA: 'C:\\Users\\lucas\\AppData\\Local' }, 'C:\\Users\\lucas'), 'C:\\Users\\lucas\\AppData\\Local\\SolidCraft\\control');
  assert.equal(controlDir('linux', {}, '/home/lucas'), '/home/lucas/.local/share/solidcraft/control');
  assert.equal(controlDir('linux', { XDG_DATA_HOME: '/data' }, '/home/lucas'), '/data/solidcraft/control');
});

test('port: current.port when the app wrote one, else the default', async () => {
  const dir = join(root, 'control');
  assert.equal(await appPort(dir), DEFAULT_CONTROL_PORT);
  await mkdir(dir);
  await writeFile(join(dir, 'current.port'), '27879\n');
  assert.equal(await appPort(dir), 27879);
  await writeFile(join(dir, 'current.port'), 'garbage');
  assert.equal(await appPort(dir), DEFAULT_CONTROL_PORT);
});

test('listening probe', async () => {
  const server = createServer((s) => s.destroy());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  assert.equal(await isListening(port), true);
  await new Promise((resolve) => server.close(resolve));
  assert.equal(await isListening(port), false);
});

test('CLI: configured, then PATH, then install folders, then uvx', { skip: process.platform === 'win32' }, async () => {
  const bin = join(root, 'bin');
  const home = join(root, 'home');
  await mkdir(bin);
  await mkdir(join(home, '.local', 'bin'), { recursive: true });
  const exe = async (p: string) => {
    await writeFile(p, '#!/bin/sh\n');
    await chmod(p, 0o755);
    return p;
  };

  assert.equal(findCli(null, 'linux', { PATH: bin }, home), null);
  const uvx = await exe(join(home, '.local', 'bin', 'uvx'));
  assert.deepEqual(findCli(null, 'linux', { PATH: bin }, home), { command: uvx, args: ['solidcraft'] });
  const local = await exe(join(home, '.local', 'bin', 'solidcraft-cli'));
  assert.deepEqual(findCli(null, 'linux', { PATH: bin }, home), { command: local, args: [] });
  const onPath = await exe(join(bin, 'solidcraft-cli'));
  assert.deepEqual(findCli(null, 'linux', { PATH: bin }, home), { command: onPath, args: [] });
  assert.deepEqual(findCli(null, 'linux', { PATH: bin, SOLIDCRAFT_CLI: uvx }, home), { command: uvx, args: ['solidcraft'] });
  assert.deepEqual(findCli(local, 'linux', { PATH: bin, SOLIDCRAFT_CLI: uvx }, home), { command: local, args: [] });
  assert.deepEqual(findCli(join(root, 'gone'), 'linux', { PATH: bin }, home), { command: onPath, args: [] });
});
