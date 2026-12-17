// Preload injetado no navegador interno (<webview>) para sincronizar qualquer <video>
// (Netflix, MUBI, YouTube, Jellyfin Web, Plex Web, Nextcloud, etc.) sem sair da conta local.
const { ipcRenderer } = require('electron');

let activeVideo = null;
let lastRemoteAppliedAt = 0;
let lastTimeEmitAt = 0;
const GUARD_MS = 800;
const TIME_THROTTLE_MS = 1000;

const isGuarded = () => Date.now() - lastRemoteAppliedAt < GUARD_MS;

const pickPrimaryVideo = () => {
  const videos = [...document.querySelectorAll('video')];
  if (!videos.length) return null;
  return videos.sort((a, b) => {
    const areaA = (a.clientWidth || 0) * (a.clientHeight || 0);
    const areaB = (b.clientWidth || 0) * (b.clientHeight || 0);
    return areaB - areaA;
  })[0];
};

const buildTelemetry = () => ({
  currentTime: Number.isFinite(activeVideo.currentTime) ? activeVideo.currentTime : 0,
  paused: activeVideo.paused,
  rate: Number.isFinite(activeVideo.playbackRate) ? activeVideo.playbackRate : 1,
  url: location.href,
  title: document.title,
});

const emit = (eventName) => {
  if (!activeVideo || isGuarded()) return;
  ipcRenderer.sendToHost('video-event', {
    event: eventName,
    ...buildTelemetry(),
  });
};

const onPlay = () => emit('play');
const onPause = () => emit('pause');
const onSeeked = () => emit('seeked');
const onRateChange = () => emit('ratechange');
const onTimeUpdate = () => {
  if (!activeVideo) return;
  const now = Date.now();
  if (now - lastTimeEmitAt < TIME_THROTTLE_MS) return;
  lastTimeEmitAt = now;
  ipcRenderer.sendToHost('video-time', buildTelemetry());
};

const attachVideo = (video) => {
  if (activeVideo === video) return;
  if (activeVideo) {
    activeVideo.removeEventListener('play', onPlay);
    activeVideo.removeEventListener('pause', onPause);
    activeVideo.removeEventListener('seeked', onSeeked);
    activeVideo.removeEventListener('ratechange', onRateChange);
    activeVideo.removeEventListener('timeupdate', onTimeUpdate);
  }
  activeVideo = video;
  if (!activeVideo) return;
  lastTimeEmitAt = 0;
  activeVideo.addEventListener('play', onPlay);
  activeVideo.addEventListener('pause', onPause);
  activeVideo.addEventListener('seeked', onSeeked);
  activeVideo.addEventListener('ratechange', onRateChange);
  activeVideo.addEventListener('timeupdate', onTimeUpdate);
  ipcRenderer.sendToHost('video-detected', { url: location.href, title: document.title });
};

const scan = () => {
  const candidate = pickPrimaryVideo();
  if (candidate) attachVideo(candidate);
};

window.addEventListener('DOMContentLoaded', () => {
  scan();
  const observer = new MutationObserver(scan);
  observer.observe(document.documentElement, { childList: true, subtree: true });
});

ipcRenderer.on('sync-apply', (_event, commands) => {
  const video = activeVideo ?? pickPrimaryVideo();
  if (!video || !Array.isArray(commands)) return;
  lastRemoteAppliedAt = Date.now();
  for (const cmd of commands) {
    if (cmd.type === 'seek' && Number.isFinite(cmd.targetSec)) {
      try { video.currentTime = cmd.targetSec; } catch {}
    } else if (cmd.type === 'rate' && Number.isFinite(cmd.rate)) {
      if (video.playbackRate !== cmd.rate) video.playbackRate = cmd.rate;
    } else if (cmd.type === 'play') {
      video.play().catch(() => {});
    } else if (cmd.type === 'pause') {
      if (!video.paused) video.pause();
    }
  }
});
