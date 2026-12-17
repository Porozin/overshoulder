const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('desktopBridge', {
  browserPreloadUrl: pathToFileURL(path.join(__dirname, 'preload-browser.js')).toString(),
  roomPreloadUrl: pathToFileURL(path.join(__dirname, 'preload-room.js')).toString(),
});
