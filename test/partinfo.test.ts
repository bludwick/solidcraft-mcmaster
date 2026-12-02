import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromeUserAgent, componentName, fromFileName, fromTitle, fromUrl, isMcMasterUrl, resolvePartInfo } from '../src/partinfo.ts';

test('file name: part number, then description', () => {
  assert.deepEqual(fromFileName('91251A542_Socket Head Screw.STEP'), { partNumber: '91251A542', description: 'Socket Head Screw' });
  assert.deepEqual(fromFileName('5972k91_Ball_Bearing.stp'), { partNumber: '5972K91', description: 'Ball Bearing' });
  assert.deepEqual(fromFileName('47065T101.STEP'), { partNumber: '47065T101', description: null });
  assert.deepEqual(fromFileName('download.step'), { partNumber: null, description: null });
  assert.deepEqual(fromFileName('2023_model.step'), { partNumber: null, description: null });
});

test('url: part number path segment or fragment, any McMaster page', () => {
  assert.equal(fromUrl('https://www.mcmaster.com/91251A542/'), '91251A542');
  assert.equal(fromUrl('https://www.mcmaster.com/products/screws/#91251a542'), '91251A542');
  assert.equal(fromUrl('https://www.mcmaster.com/products/screws/'), null);
  assert.equal(fromUrl('not a url'), null);
  assert.equal(fromUrl(null), null);
});

test('title: site name removed, generic title ignored', () => {
  assert.deepEqual(fromTitle('Black-Oxide Alloy Steel Socket Head Screw | McMaster-Carr'), {
    partNumber: null,
    description: 'Black-Oxide Alloy Steel Socket Head Screw',
  });
  assert.deepEqual(fromTitle('McMaster-Carr'), { partNumber: null, description: null });
  assert.deepEqual(fromTitle('6655K15 Hinge - McMaster-Carr'), { partNumber: '6655K15', description: 'Hinge' });
});

test('resolve: file name first, then the page, then the title', () => {
  const page = 'https://www.mcmaster.com/91251A542/';
  const title = 'Socket Head Screw | McMaster-Carr';
  assert.deepEqual(resolvePartInfo({ fileName: '91251A542_M3 Screw.STEP', urls: [page], pageTitle: title }), {
    partNumber: '91251A542',
    description: 'M3 Screw',
  });
  assert.deepEqual(resolvePartInfo({ fileName: '91251A542.STEP', urls: [page], pageTitle: title }), {
    partNumber: '91251A542',
    description: 'Socket Head Screw',
  });
  assert.deepEqual(resolvePartInfo({ fileName: 'model.step', urls: [page, 'https://cdn.example/x.step'], pageTitle: title }), {
    partNumber: '91251A542',
    description: 'Socket Head Screw',
  });
  assert.deepEqual(resolvePartInfo({ fileName: 'Flange Bearing.step', urls: [null], pageTitle: 'McMaster-Carr' }), {
    partNumber: null,
    description: 'Flange Bearing',
  });
});

test('component name', () => {
  assert.equal(componentName({ partNumber: '91251A542', description: 'Socket Head Screw' }, 'x.STEP'), '91251A542 Socket Head Screw');
  assert.equal(componentName({ partNumber: null, description: null }, 'part.STEP'), 'part');
});

test('only https McMaster hosts count as the site', () => {
  assert.ok(isMcMasterUrl('https://www.mcmaster.com/91251A542/'));
  assert.ok(isMcMasterUrl('https://mcmaster.com/'));
  assert.ok(!isMcMasterUrl('https://evilmcmaster.com/'));
  assert.ok(!isMcMasterUrl('http://www.mcmaster.com/'));
  assert.ok(!isMcMasterUrl('https://www.mcmaster.com.example.org/'));
});

test('user agent loses Electron and app tokens, keeps Chrome', () => {
  const ua =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) solidcraft-mcmaster/0.1.0 Chrome/140.0.7339.41 Electron/45.6.0 Safari/537.36';
  assert.equal(chromeUserAgent(ua), 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.7339.41 Safari/537.36');
});
