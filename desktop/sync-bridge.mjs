// Módulo puro de sincronização e validação de navegação do App Desktop.
// Sem dependência do Electron para ser 100% testável via node --test.

export const SERVICE_PRESETS = Object.freeze([
  { id: 'youtube', label: 'YouTube', url: 'https://www.youtube.com' },
  { id: 'netflix', label: 'Netflix', url: 'https://www.netflix.com' },
  { id: 'mubi', label: 'MUBI', url: 'https://mubi.com' },
  { id: 'prime', label: 'Prime Video', url: 'https://www.primevideo.com' },
  { id: 'jellyfin', label: 'Jellyfin', url: 'http://localhost:8096' },
  { id: 'plex', label: 'Plex', url: 'https://app.plex.tv' },
  { id: 'nextcloud', label: 'Nextcloud', url: 'https://cloud.example.com' },
]);

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const isLanHost = (host) =>
  LOCAL_HOSTS.has(host) || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith('.local');

export const normalizeNavigationUrl = (raw) => {
  if (typeof raw !== 'string') return { ok: false, error: 'URL inválida.' };
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return { ok: false, error: 'URL inválida.' };

  const withScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { ok: false, error: 'URL inválida.' };
  }

  if (parsed.protocol === 'https:') {
    return { ok: true, url: parsed.toString() };
  }
  if (parsed.protocol === 'http:' && isLanHost(parsed.hostname)) {
    return { ok: true, url: parsed.toString() };
  }
  return { ok: false, error: 'Apenas URLs HTTPS (ou HTTP na rede local para Jellyfin/Plex/Nextcloud) são permitidas.' };
};

export const DRIFT_DEADZONE_SEC = 0.3;
export const DRIFT_SEEK_SEC = 1.2;

export const projectRemotePosition = (playback, now = Date.now()) => {
  if (!playback) return 0;
  const base = Number(playback.positionSec) || 0;
  if (playback.state !== 'playing') return base;
  const updatedAt = Number(playback.updatedAt);
  if (!Number.isFinite(updatedAt) || !Number.isFinite(now)) return base;
  const rate = Number(playback.rate) || 1;
  const elapsedSec = Math.max(0, (now - updatedAt) / 1000);
  return Math.round((base + elapsedSec * rate) * 1000) / 1000;
};

export const computeRemoteCommand = ({ localSec, localPaused, remoteState, remoteExpectedSec, remoteRate = 1 }) => {
  const actions = [];
  const drift = remoteExpectedSec - localSec;
  const absDrift = Math.abs(drift);

  if (remoteState === 'playing' && localPaused) {
    actions.push({ type: 'seek', targetSec: remoteExpectedSec });
    actions.push({ type: 'rate', rate: remoteRate });
    actions.push({ type: 'play' });
    return actions;
  }

  if (remoteState === 'paused' && !localPaused) {
    actions.push({ type: 'pause' });
    if (absDrift >= DRIFT_DEADZONE_SEC) actions.push({ type: 'seek', targetSec: remoteExpectedSec });
    actions.push({ type: 'rate', rate: remoteRate });
    return actions;
  }

  if (absDrift >= DRIFT_SEEK_SEC || (remoteState === 'paused' && absDrift >= DRIFT_DEADZONE_SEC)) {
    actions.push({ type: 'seek', targetSec: remoteExpectedSec });
    actions.push({ type: 'rate', rate: remoteRate });
  } else if (remoteState === 'playing' && absDrift >= DRIFT_DEADZONE_SEC) {
    const nudge = drift > 0 ? 1.05 : 0.95;
    actions.push({ type: 'rate', rate: Math.round(remoteRate * nudge * 100) / 100 });
  } else {
    actions.push({ type: 'rate', rate: remoteRate });
  }

  return actions;
};

export const shouldEmitLocalEvent = ({ lastRemoteAppliedAt, now, guardMs = 450 }) =>
  now - lastRemoteAppliedAt >= guardMs;
