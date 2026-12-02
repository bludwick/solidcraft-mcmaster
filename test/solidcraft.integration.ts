// Against a real headless SolidCraft (`npm run test:solidcraft`; needs `uvx` or solidcraft-cli):
// insert a STEP file and check the new component's part properties.

import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { McpProcess } from '../src/mcp.ts';
import { findCli, insertPart } from '../src/solidcraft.ts';

const cli = findCli(null, process.platform, process.env, os.homedir());
const dir = await mkdtemp(join(os.tmpdir(), 'mcmaster-sc-'));
const server = cli && new McpProcess(cli.command, [...cli.args, 'mcp', '--headless', '--allow-path', dir, '--compact']);
after(async () => {
  server?.close();
  await rm(dir, { recursive: true, force: true });
});

test('insert a STEP part with its McMaster properties', { skip: !cli && 'solidcraft-cli / uvx not found', timeout: 180_000 }, async () => {
  const client = server!.client;
  await client.initialize('solidcraft-mcmaster-test', '0', 120_000);

  const step = join(dir, '91251A542_Socket Head Screw.STEP');
  await client.callTool('call_command', { id: 'solid.box', params: { length: 20, width: 10, height: 5 } });
  await client.callTool('export', { path: step });
  await client.callTool('new_design', { name: 'Assembly' });

  const inserted = await insertPart(client, step, { name: '91251A542 Socket Head Screw', partNumber: '91251A542', description: 'Socket Head Screw' });
  assert.equal(inserted.warning, undefined);
  assert.equal(inserted.componentName, '91251A542 Socket Head Screw');

  const meta = (await client.callTool('call_command', { id: 'component.metadata', params: { component: inserted.component } })) as Record<string, unknown>;
  assert.equal(meta.part_number, '91251A542');
  assert.equal(meta.description, 'Socket Head Screw');
  assert.equal(meta.bom_type, 'purchased');
});
