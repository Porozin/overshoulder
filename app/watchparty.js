import crypto from 'node:crypto';

export const WATCHPARTY_MODES = ['player', 'screen'];
export const CONTROL_MODES = ['host', 'everyone'];
export const MAX_QUEUE_ITEMS = 50;
export const MAX_URL_LENGTH = 2048;
export const MAX_TITLE_LENGTH = 140;
const MIN_RATE = 0.5;
const MAX_RATE = 2.0;

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID_RE = /^\d{4,15}$/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

const isPrivateOrLocalHost = (host) => {
  if (LOCAL_HOSTS.has(host)) return true;
  return /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host);
};

const extractYouTubeId = (url) => {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  let id = null;
  if (host === 'youtu.be') {
    id = url.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      id = url.searchParams.get('v');
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      if (['embed', 'shorts', 'live'].includes(parts[0])) id = parts[1] ?? null;
    }
  }
  return id && YOUTUBE_ID_RE.test(id) ? id : null;
};

const extractVimeoId = (url) => {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const candidate = parts[0] === 'video' ? parts[1] : parts[0];
  return candidate && VIMEO_ID_RE.test(candidate) ? candidate : null;
};

const cleanTitle = (raw, fallbackUrl) => {
  const trimmed = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (trimmed) return trimmed.slice(0, MAX_TITLE_LENGTH);
  try {
    const u = new URL(fallbackUrl);
    const leaf = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || u.hostname);
    return leaf.slice(0, MAX_TITLE_LENGTH);
  } catch {
    return 'Vídeo';
  }
};

export const parseMediaUrl = (rawUrl, { allowHttpLocal = false } = {}) => {
  if (typeof rawUrl !== 'string') return { ok: false, error: 'URL de mídia inválida.' };
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return { ok: false, error: 'URL de mídia inválida.' };

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'URL de mídia inválida.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL não pode conter credenciais.' };
  }

  if (parsed.protocol === 'bridge:') {
    const sourceId = parsed.hostname;
    const rawItem = trimmed.slice(`bridge://${sourceId}/`.length);
    if (!/^[a-f0-9]{16}$/i.test(sourceId) || !rawItem) {
      return { ok: false, error: 'URL de mídia inválida.' };
    }
    const decodedSegments = rawItem.split('/').map((seg) => {
      try { return decodeURIComponent(seg); } catch { return '..'; }
    });
    if (decodedSegments.some((s) => !s || s === '.' || s === '..')) {
      return { ok: false, error: 'URL de mídia inválida.' };
    }
    return {
      ok: true,
      media: {
        provider: 'bridge',
        url: `bridge://${sourceId}/${rawItem}`,
        mediaId: sourceId,
        bridgeItem: decodedSegments.join('/'),
      },
    };
  }

  const isHttps = parsed.protocol === 'https:';
  const isAllowedHttp = parsed.protocol === 'http:' && allowHttpLocal && isPrivateOrLocalHost(parsed.hostname);
  if (!isHttps && !isAllowedHttp) {
    return { ok: false, error: 'Use uma URL HTTPS válida.' };
  }

  const ytId = extractYouTubeId(parsed);
  if (ytId) {
    return { ok: true, media: { provider: 'youtube', url: parsed.toString(), mediaId: ytId } };
  }

  const vimeoId = extractVimeoId(parsed);
  if (vimeoId) {
    return { ok: true, media: { provider: 'vimeo', url: parsed.toString(), mediaId: vimeoId } };
  }

  const lowerPath = parsed.pathname.toLowerCase();
  if (lowerPath.endsWith('.m3u8')) {
    return { ok: true, media: { provider: 'hls', url: parsed.toString(), mediaId: null } };
  }

  if (/\.(mp4|webm|ogg|ogv|m4v|mp3|wav)$/.test(lowerPath)) {
    return { ok: true, media: { provider: 'html5', url: parsed.toString(), mediaId: null } };
  }

  return { ok: false, error: 'Formato de mídia não suportado. Use link do YouTube, MP4, WebM, HLS (.m3u8) ou Vimeo.' };
};

export const createWatchPartyState = ({ controlMode = 'host', now = Date.now } = {}) => ({
  mode: 'player',
  controlMode: CONTROL_MODES.includes(controlMode) ? controlMode : 'host',
  current: null,
  playback: {
    state: 'paused',
    positionSec: 0,
    rate: 1,
    updatedAt: now(),
    seq: 1,
  },
  queue: [],
  skipVotes: new Set(),
});

const projectPlayback = (playback, now) => {
  if (playback.state !== 'playing') return playback.positionSec;
  const elapsedSec = Math.max(0, (now - playback.updatedAt) / 1000);
  return Math.round((playback.positionSec + elapsedSec * playback.rate) * 1000) / 1000;
};

export const getWatchPartySnapshot = (state, now = Date.now()) => ({
  mode: state.mode,
  controlMode: state.controlMode,
  current: state.current ? { ...state.current } : null,
  playback: {
    state: state.playback.state,
    positionSec: projectPlayback(state.playback, now),
    rate: state.playback.rate,
    updatedAt: now,
    seq: state.playback.seq,
  },
  queue: state.queue.map((item) => ({ ...item })),
  skipVotesCount: state.skipVotes.size,
  serverTime: now,
});

const validSec = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 86400;

const makeItem = (media, title, actorName) => ({
  id: crypto.randomBytes(6).toString('hex'),
  provider: media.provider,
  url: media.url,
  mediaId: media.mediaId,
  ...(media.bridgeItem ? { bridgeItem: media.bridgeItem } : {}),
  title: cleanTitle(title, media.url),
  addedBy: typeof actorName === 'string' && actorName.trim() ? actorName.trim().slice(0, 40) : 'Anfitrião',
});

export const applyWatchPartyAction = (
  state,
  { action, isHost = false, actorId = '', actorName = '', payload = {}, now = Date.now(), allowHttpLocal = false },
) => {
  const hostOnlyActions = new Set(['controlMode']);
  if (hostOnlyActions.has(action) && !isHost) {
    return { ok: false, status: 403, error: 'Só o anfitrião pode mudar o modo de controle.' };
  }

  const viewerAllowedActions = new Set(['skipVote']);
  if (!isHost && state.controlMode !== 'everyone' && !viewerAllowedActions.has(action)) {
    return { ok: false, status: 403, error: 'Só o anfitrião controla a reprodução nesta sala.' };
  }

  const bump = () => {
    state.playback.seq += 1;
    state.playback.updatedAt = now;
  };

  switch (action) {
    case 'controlMode': {
      if (!CONTROL_MODES.includes(payload.controlMode)) {
        return { ok: false, status: 400, error: 'Modo de controle inválido.' };
      }
      state.controlMode = payload.controlMode;
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'mode': {
      if (!WATCHPARTY_MODES.includes(payload.mode)) {
        return { ok: false, status: 400, error: 'Modo de exibição inválido.' };
      }
      if (payload.mode === 'screen' && state.playback.state === 'playing') {
        state.playback.positionSec = projectPlayback(state.playback, now);
        state.playback.state = 'paused';
      }
      state.mode = payload.mode;
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'load': {
      let media;
      if (payload.external === true) {
        if (typeof payload.url !== 'string' || !/^https?:\/\//i.test(payload.url.trim())) {
          return { ok: false, status: 400, error: 'URL de mídia inválida.' };
        }
        media = { provider: 'external', url: payload.url.trim().slice(0, MAX_URL_LENGTH), mediaId: null };
      } else {
        const parsed = parseMediaUrl(payload.url, { allowHttpLocal });
        if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
        media = parsed.media;
      }
      state.current = makeItem(media, payload.title, actorName);
      state.mode = 'player';
      state.skipVotes.clear();
      state.playback.state = payload.autoplay ? 'playing' : 'paused';
      state.playback.positionSec = validSec(payload.positionSec) ? payload.positionSec : 0;
      state.playback.rate = 1;
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'play': {
      if (!state.current) return { ok: false, status: 400, error: 'Nenhum vídeo carregado.' };
      if (payload.positionSec !== undefined && !validSec(payload.positionSec)) {
        return { ok: false, status: 400, error: 'Posição de tempo inválida.' };
      }
      const pos = payload.positionSec !== undefined ? payload.positionSec : projectPlayback(state.playback, now);
      state.playback.positionSec = pos;
      state.playback.state = 'playing';
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'pause': {
      if (!state.current) return { ok: false, status: 400, error: 'Nenhum vídeo carregado.' };
      if (payload.positionSec !== undefined && !validSec(payload.positionSec)) {
        return { ok: false, status: 400, error: 'Posição de tempo inválida.' };
      }
      const pos = payload.positionSec !== undefined ? payload.positionSec : projectPlayback(state.playback, now);
      state.playback.positionSec = pos;
      state.playback.state = 'paused';
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'seek': {
      if (!state.current) return { ok: false, status: 400, error: 'Nenhum vídeo carregado.' };
      if (!validSec(payload.positionSec)) return { ok: false, status: 400, error: 'Posição de tempo inválida.' };
      state.playback.positionSec = payload.positionSec;
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'rate': {
      if (!state.current) return { ok: false, status: 400, error: 'Nenhum vídeo carregado.' };
      const rate = Number(payload.rate);
      if (!Number.isFinite(rate) || rate < MIN_RATE || rate > MAX_RATE) {
        return { ok: false, status: 400, error: 'Velocidade inválida.' };
      }
      state.playback.positionSec = projectPlayback(state.playback, now);
      state.playback.rate = rate;
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'queueAdd': {
      if (state.queue.length >= MAX_QUEUE_ITEMS) {
        return { ok: false, status: 400, error: 'A fila está cheia.' };
      }
      const parsed = parseMediaUrl(payload.url, { allowHttpLocal });
      if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
      const item = makeItem(parsed.media, payload.title, actorName);
      if (!state.current) {
        state.current = item;
        state.mode = 'player';
        state.playback.state = 'paused';
        state.playback.positionSec = 0;
        state.playback.rate = 1;
      } else {
        state.queue.push(item);
      }
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'queueRemove': {
      const idx = state.queue.findIndex((i) => i.id === payload.itemId);
      if (idx === -1) return { ok: false, status: 404, error: 'Item não encontrado na fila.' };
      state.queue.splice(idx, 1);
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'next': {
      const upcoming = state.queue.shift() ?? null;
      state.current = upcoming;
      state.skipVotes.clear();
      state.playback.positionSec = 0;
      state.playback.rate = 1;
      state.playback.state = upcoming ? 'playing' : 'paused';
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    case 'skipVote': {
      if (!state.current) return { ok: false, status: 400, error: 'Nenhum vídeo carregado.' };
      if (!actorId) return { ok: false, status: 400, error: 'Ação de reprodução inválida.' };
      const total = Math.max(1, Number.isInteger(payload.totalParticipants) ? payload.totalParticipants : 1);
      state.skipVotes.add(actorId);
      const needed = Math.floor(total / 2) + 1;
      if (state.skipVotes.size >= needed) {
        const upcoming = state.queue.shift() ?? null;
        state.current = upcoming;
        state.skipVotes.clear();
        state.playback.positionSec = 0;
        state.playback.rate = 1;
        state.playback.state = upcoming ? 'playing' : 'paused';
      }
      bump();
      return { ok: true, snapshot: getWatchPartySnapshot(state, now) };
    }

    default:
      return { ok: false, status: 400, error: 'Ação de reprodução inválida.' };
  }
};
