const { contextBridge, ipcRenderer } = require('electron');

// Expose Electron APIs to renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimize: () => ipcRenderer.invoke('window-minimize'),
  maximize: () => ipcRenderer.invoke('window-maximize'),
  close: () => ipcRenderer.invoke('window-close'),
  
  // App info
  getVersion: () => ipcRenderer.invoke('app-version'),
  
  // Window expansion after login
  expandWindowAfterLogin: () => ipcRenderer.invoke('expand-window-after-login'),
  
  // Window expansion for already logged in users
  expandWindowForLoggedInUser: () => ipcRenderer.invoke('expand-window-for-logged-in-user'),
  
  // Development mode
  isDev: process.argv.includes('--dev'),
});

// Console log for debugging
console.log('Preload script loaded successfully');