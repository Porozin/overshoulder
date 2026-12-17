const path = require('node:path');
const { app, BrowserWindow, session } = require('electron');

const ALLOWED_PROTOCOLS = new Set(['https:', 'http:']);

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#07090f',
    title: 'Watch Party Desktop — Cinema Dark',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      sandbox: false,
      preload: path.join(__dirname, 'preload-shell.js'),
    },
  });

  // Segurança: bloqueia navegações para esquemas perigosos dentro do navegador interno
  const mediaSession = session.fromPartition('persist:media-browser');
  mediaSession.webRequest.onBeforeRequest((details, callback) => {
    try {
      const protocol = new URL(details.url).protocol;
      callback({ cancel: !ALLOWED_PROTOCOLS.has(protocol) && protocol !== 'blob:' && protocol !== 'data:' });
    } catch {
      callback({ cancel: true });
    }
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
};

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
