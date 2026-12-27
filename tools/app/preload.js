const { contextBridge, ipcRenderer } = require('electron'); contextBridge.exposeInMainWorld('hopeApp', { quit: () => ipcRenderer.send('cik') });
