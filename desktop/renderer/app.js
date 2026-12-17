import { SERVICE_PRESETS, normalizeNavigationUrl } from '../sync-bridge.mjs';

const $ = (id) => document.getElementById(id);
const mediaView = $('media-webview');
const roomView = $('room-webview');
const urlInput = $('url-input');
const syncPill = $('sync-status');
const syncLabel = $('sync-label');
const roomPane = $('room-pane');

// Injeta o preload de sincronização universal no navegador interno
if (window.desktopBridge?.browserPreloadUrl) {
  mediaView.setAttribute('preload', window.desktopBridge.browserPreloadUrl);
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
  if (!parsed.ok) return;
  roomView.src = parsed.url;
});

mediaView.addEventListener('did-navigate', (e) => {
  urlInput.value = e.url;
});

mediaView.addEventListener('did-navigate-in-page', (e) => {
  if (e.isMainFrame) urlInput.value = e.url;
});

mediaView.addEventListener('ipc-message', (e) => {
  if (e.channel === 'video-detected') {
    syncPill.classList.add('active');
    syncLabel.textContent = 'Vídeo detectado · Pronto p/ sync';
  } else if (e.channel === 'video-event') {
    const [payload] = e.args;
    syncPill.classList.add('active');
    const sec = Math.floor(payload?.currentTime || 0);
    syncLabel.textContent = `${payload?.paused ? 'Pausado' : 'Tocando'} · ${sec}s`;
  }
});
