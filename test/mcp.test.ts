import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { McpClient, ToolError } from '../src/mcp.ts';
import { insertPart } from '../src/solidcraft.ts';

// Replies recorded from `uvx solidcraft mcp --headless --compact` (SolidCraft 0.53.0).
const INSERTED =
  '{"component":1,"component_name":"91251A542 Socket Head Screw","content_sha256":"fd9e","created_bodies":["p"],"feature":3,"name":"91251A542 Socket Head Screw","occurrence":2,"path":"/tmp/mcfx/p.step","warnings":[]}';
const METADATA_SET = '{"changed":["part_number","bom_type"],"component":1,"metadata":{"bom_type":"purchased","part_number":"91251A542"},"properties":{}}';
const MISSING = '/tmp/mcfx/missing.step: No such file or directory (os error 2)';

type Request = { id?: number; method: string; params?: { name?: string; arguments?: { id?: string; params?: Record<string, unknown> } } };

/** A scripted server: `answer` returns the reply for each request (undefined: never answer). */
function fakeServer(answer: (req: Request) => object | undefined) {
  const toClient = new PassThrough();
  const fromClient = new PassThrough();
  const seen: Request[] = [];
  createInterface({ input: fromClient }).on('line', (line) => {
    const req = JSON.parse(line) as Request;
    seen.push(req);
    const reply = answer(req);
    if (reply && req.id !== undefined) toClient.write(`${JSON.stringify({ jsonrpc: '2.0', id: req.id, ...reply })}\n`);
  });
  return { client: new McpClient(toClient, fromClient), toClient, seen };
}

const text = (t: string, isError = false) => ({ result: { content: [{ type: 'text', text: t }], ...(isError ? { isError } : {}) } });

test('insertPart: insert_step, metadata.set as a purchased part, then the new placement is freed to move', async () => {
  const { client, seen } = fakeServer((req) => {
    const cmd = req.params?.arguments?.id;
    if (cmd === 'file.insert_step') return text(INSERTED);
    return text(cmd === 'occurrence.ground' ? '{"grounded":false,"occurrence":2}' : METADATA_SET);
  });
  const done = await insertPart(client, '/lib/91251A542_Socket Head Screw.STEP', {
    name: '91251A542 Socket Head Screw',
    partNumber: '91251A542',
    description: 'Socket Head Screw',
  });
  assert.deepEqual(done, { component: 1, componentName: '91251A542 Socket Head Screw', occurrence: 2 });
  assert.deepEqual(
    seen.map((r) => [r.method, r.params?.name, r.params?.arguments]),
    [
      ['tools/call', 'call_command', { id: 'file.insert_step', params: { path: '/lib/91251A542_Socket Head Screw.STEP', name: '91251A542 Socket Head Screw' } }],
      [
        'tools/call',
        'call_command',
        { id: 'component.metadata.set', params: { component: 1, bom_type: 'purchased', part_number: '91251A542', description: 'Socket Head Screw' } },
      ],
      ['tools/call', 'call_command', { id: 'occurrence.ground', params: { occurrence: 2, grounded: false } }],
    ],
  );
});

test('insertPart: a refused insert throws the server text; a refused metadata.set is a warning', async () => {
  const refused = fakeServer(() => text(MISSING, true));
  await assert.rejects(insertPart(refused.client, '/tmp/mcfx/missing.step', { name: 'x', partNumber: null, description: null }), (e: Error) => {
    assert.ok(e instanceof ToolError);
    assert.equal(e.message, MISSING);
    return true;
  });
  assert.equal(refused.seen.length, 1);

  const half = fakeServer((req) => (req.params?.arguments?.id === 'file.insert_step' ? text(INSERTED) : text('no component `1`', true)));
  const done = await insertPart(half.client, '/x.step', { name: 'x', partNumber: null, description: null });
  assert.equal(done.warning, 'part properties not set: no component `1`; could not unground it: no component `1`');
  assert.deepEqual(half.seen[1]?.params?.arguments?.params, { component: 1, bom_type: 'purchased' });
  assert.equal(done.occurrence, 2);
});

test('client: answers ping, ignores notifications and noise, matches replies by id', async () => {
  const { client, toClient, seen } = fakeServer(() => undefined);
  const pending = client.request('slow', {}, 5000);
  toClient.write('not json\n');
  toClient.write('{"jsonrpc":"2.0","method":"notifications/message","params":{}}\n');
  toClient.write('{"jsonrpc":"2.0","id":"s1","method":"ping"}\n');
  toClient.write('{"jsonrpc":"2.0","id":"s2","method":"roots/list"}\n');
  toClient.write('{"jsonrpc":"2.0","id":99,"result":"stray"}\n');
  toClient.write('{"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n');
  assert.deepEqual(await pending, { ok: true });
  assert.deepEqual(
    seen.filter((m) => m.method === undefined),
    [
      { jsonrpc: '2.0', id: 's1', result: {} },
      { jsonrpc: '2.0', id: 's2', error: { code: -32601, message: 'method not supported: roots/list' } },
    ],
  );
});

test('client: JSON-RPC errors, timeouts and a closed server reject', async () => {
  const { client, toClient } = fakeServer((req) => (req.method === 'bad' ? { error: { code: -32602, message: 'nope' } } : undefined));
  await assert.rejects(client.request('bad', {}, 1000), /MCP error -32602: nope/);
  await assert.rejects(client.request('silent', {}, 20), /silent got no answer/);
  const waiting = client.request('silent', {}, 5000);
  toClient.end();
  await assert.rejects(waiting, /closed its output/);
  await assert.rejects(client.request('after', {}, 1000), /closed its output/);
  assert.ok(client.closed);
});
