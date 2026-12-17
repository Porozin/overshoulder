// Preload injetado no <webview> da sala (painel direito do App Desktop).
// Faz a ponte segura entre os eventos de vídeo do navegador interno e a sala Watch Party.
const { ipcRenderer } = require('electron');

// Recebe ações do navegador interno (play/pause/seek) e repassa para a página da sala
ipcRenderer.on('desktop-video-event', (_event, payload) => {
  window.postMessage({ source: 'overshoulder-desktop', type: 'video-event', payload }, '*');
});

// Escuta snapshots remotos recebidos pela sala Watch Party e devolve ao shell do App Desktop
window.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || msg.source !== 'overshoulder-room') return;
  if (msg.type === 'watchparty-snapshot') {
    ipcRenderer.sendToHost('room-snapshot', msg.payload);
  }
});
