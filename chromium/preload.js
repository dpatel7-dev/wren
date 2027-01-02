// The one line between the interface and the program around it. Only the interface gets this; pages get nothing.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nerdiumHost', { send: text => ipcRenderer.send('do', String(text)), hear: f => ipcRenderer.on('on', (_, m) => f(m)) });
