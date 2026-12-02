import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { INDEX_FILE, Library, safeFileName, uniquePath, type PartRecord } from '../src/library.ts';

const root = await mkdtemp(join(os.tmpdir(), 'mcmaster-lib-'));
after(() => rm(root, { recursive: true, force: true }));

const part = (file: string, savedAt: string): PartRecord => ({ file, partNumber: null, description: null, sourceUrl: null, savedAt });

test('records: newest first, a re-save replaces, concurrent saves all land, missing files hidden', async () => {
  const lib = new Library(join(root, 'nested', 'McMaster'));
  await Promise.all(['a.STEP', 'b.STEP', 'c.STEP'].map((f, i) => lib.record(part(f, `2026-12-0${i + 1}`))));
  await lib.record(part('a.STEP', '2026-12-09'));
  for (const f of ['a.STEP', 'c.STEP']) await writeFile(lib.pathOf(f), 'ISO-10303-21;');

  const index = JSON.parse(await readFile(join(lib.folder, INDEX_FILE), 'utf8')) as { parts: PartRecord[] };
  assert.deepEqual(
    index.parts.map((p) => p.file).sort(),
    ['a.STEP', 'b.STEP', 'c.STEP'],
  );
  assert.equal(index.parts[0]?.file, 'a.STEP');
  assert.equal(index.parts[0]?.savedAt, '2026-12-09');
  assert.deepEqual(
    (await lib.recent(10)).map((p) => p.file),
    index.parts.map((p) => p.file).filter((f) => f !== 'b.STEP'),
  );
  assert.equal((await lib.find('c.STEP'))?.savedAt, '2026-12-03');
});

test('an empty folder has no parts; a broken index is an error, not a silent reset', async () => {
  const lib = new Library(join(root, 'empty'));
  assert.deepEqual(await lib.recent(5), []);
  await lib.ensureFolder();
  await writeFile(join(lib.folder, INDEX_FILE), '{not json');
  await assert.rejects(lib.recent(5));
  await assert.rejects(lib.record(part('x.STEP', 'now')));
  assert.equal(await readFile(join(lib.folder, INDEX_FILE), 'utf8'), '{not json');
});

test('safe file names', () => {
  assert.equal(safeFileName('91251A542_Socket Head Screw.STEP'), '91251A542_Socket Head Screw.STEP');
  assert.equal(safeFileName('../../etc/passwd'), 'passwd');
  assert.equal(safeFileName('C:\\Windows\\a.step'), 'a.step');
  assert.equal(safeFileName('a:b?.step'), 'a_b_.step');
  assert.equal(safeFileName('CON.step'), '_CON.step');
  assert.equal(safeFileName('.hidden.step'), '_.hidden.step');
  assert.equal(safeFileName('name. '), 'name');
});

test('unique paths count up', async () => {
  await writeFile(join(root, 'doc.pdf'), '');
  await writeFile(join(root, 'doc (2).pdf'), '');
  assert.equal(uniquePath(root, 'doc.pdf'), join(root, 'doc (3).pdf'));
  assert.equal(uniquePath(root, 'new.pdf'), join(root, 'new.pdf'));
});
