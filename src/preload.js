const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    stopSpeech: () => ipcRenderer.invoke('stop-speech'),
});
