import assert from 'node:assert/strict';
import { test } from 'node:test';
import { updateKind } from '../src/update.ts';

test('only the installed NSIS app and the AppImage check for updates', () => {
  assert.equal(updateKind('win32', {}, true), 'nsis');
  assert.equal(updateKind('linux', { APPIMAGE: '/home/lucas/McMaster-for-SolidCraft.AppImage' }, true), 'appimage');
});

test('portable .exe, .deb and dev runs never update', () => {
  assert.equal(updateKind('win32', { PORTABLE_EXECUTABLE_FILE: 'C:\\Users\\lucas\\McMaster-for-SolidCraft-Portable.exe' }, true), null);
  assert.equal(updateKind('linux', {}, true), null);
  assert.equal(updateKind('win32', {}, false), null);
  assert.equal(updateKind('linux', { APPIMAGE: '/x.AppImage' }, false), null);
  assert.equal(updateKind('darwin', {}, true), null);
});
