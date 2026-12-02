// The toolbar's only door to the main process: state in, named actions out.
const { contextBridge, ipcRenderer } = require('electron') as typeof import('electron');

contextBridge.exposeInMainWorld('mcmaster', {
  onState: (callback: (state: unknown) => void) => ipcRenderer.on('state', (_e, state: unknown) => callback(state)),
  act: (action: string, arg?: unknown) => ipcRenderer.send('action', action, arg),
});
