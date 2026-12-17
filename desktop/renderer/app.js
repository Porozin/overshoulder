import {
  SERVICE_PRESETS,
  computeRemoteCommand,
  normalizeNavigationUrl,
  projectRemotePosition,
} from '../sync-bridge.mjs';

const $ = (id) => document.getElementById(id);
const mediaView = $('media-webview');
const roomView = $('room-webview');
const urlInput = $('url-input');
const syncPill = $('sync-status');
const syncLabel = $('sync-label');
const roomPane = $('room-pane');

let lastVideoState = { currentTime: 0, paused: true, rate: 1, url: '' };

// Injeta os preloads de sincronização nos dois webviews (navegador interno <-> sala)
if (window.desktopBridge?.browserPreloadUrl) {
  mediaView.setAttribute('preload', window.desktopBridge.browserPreloadUrl);
}
if (window.desktopBridge?.roomPreloadUrl) {
  roomView.setAttribute('preload', window.desktopBridge.roomPreloadUrl);
}

// Monta barra de serviços rápidos (Netflix, MUBI, YouTube, Jellyfin, Plex, Nextcloud)
const presetsEl = $('presets');
for (const preset of SERVICE_PRESETS) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'preset-btn';
  btn.textContent = preset.label;
  btn.addEventListener('click', () => navigateMedia(preset.url));
  presetsEl.append(btn);
}

const navigateMedia = (rawUrl) => {
  const parsed = normalizeNavigationUrl(rawUrl);
  if (!parsed.ok) {
    syncLabel.textContent = parsed.error;
    return;
  }
  urlInput.value = parsed.url;
  mediaView.src = parsed.url;
};

$('url-form').addEventListener('submit', (e) => {
  e.preventDefault();
  navigateMedia(urlInput.value);
});

$('btn-back').addEventListener('click', () => { if (mediaView.canGoBack()) mediaView.goBack(); });
$('btn-forward').addEventListener('click', () => { if (mediaView.canGoForward()) mediaView.goForward(); });
$('btn-reload').addEventListener('click', () => mediaView.reload());
$('toggle-room').addEventListener('click', () => roomPane.classList.toggle('collapsed'));

$('room-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const parsed = normalizeNavigationUrl($('room-url').value);
  if (!parsed.ok) {
    syncLabel.textContent = parsed.error;
    return;
  }
  roomView.src = parsed.url;
});

mediaView.addEventListener('did-navigate', (e) => {
  urlInput.value = e.url;
});

mediaView.addEventListener('did-navigate-in-page', (e) => {
  if (e.isMainFrame) urlInput.value = e.url;
});

const updateVideoStatus = (payload) => {
  lastVideoState = payload;
  syncPill.classList.add('active');
  const sec = Math.floor(payload.currentTime || 0);
  syncLabel.textContent = `${payload.paused ? 'Pausado' : 'Tocando'} · ${sec}s`;
};

mediaView.addEventListener('ipc-message', (e) => {
  if (e.channel === 'video-detected') {
    syncPill.classList.add('active');
    syncLabel.textContent = 'Vídeo detectado · Pronto p/ sync';
  } else if (e.channel === 'video-time') {
    const [payload] = e.args;
    if (!payload) return;
    updateVideoStatus(payload);
  } else if (e.channel === 'video-event') {
    const [payload] = e.args;
    if (!payload) return;
    updateVideoStatus(payload);
    // Repassa evento local do navegador interno para a sala Watch Party sincronizar com os amigos
    try { roomView.send('desktop-video-event', payload); } catch {}
  }
});

// Recebe snapshots remotos vindos da sala Watch Party e aplica no <video> do navegador interno
roomView.addEventListener('ipc-message', (e) => {
  if (e.channel !== 'room-snapshot') return;
  const [snap] = e.args;
  if (!snap?.playback) return;
  const commands = computeRemoteCommand({
    localSec: lastVideoState.currentTime || 0,
    localPaused: lastVideoState.paused ?? true,
    remoteState: snap.playback.state,
    remoteExpectedSec: projectRemotePosition(snap.playback),
    remoteRate: snap.playback.rate || 1,
  });
  try { mediaView.send('sync-apply', commands); } catch {}
});
