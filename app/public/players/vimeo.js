// Adaptador Vimeo via protocolo postMessage nativo (sem SDK externo).

const VIMEO_ID_RE = /^\d{4,15}$/;
const VIMEO_ORIGIN = 'https://player.vimeo.com';
const VIMEO_EVENTS = ['play', 'pause', 'seeked', 'ended', 'timeupdate', 'loaded'];

/**
 * Monta e valida a URL de embed Vimeo com DNT e playsinline.
 * @param {string} videoId
 * @returns {string}
 */
export const buildVimeoEmbedUrl = (videoId) => {
  if (typeof videoId !== 'string' || !VIMEO_ID_RE.test(videoId)) {
    throw new Error('Invalid Vimeo video ID');
  }
  return `${VIMEO_ORIGIN}/video/${videoId}?dnt=1&playsinline=1`;
};

const createEmbedIframe = (embedUrl) => {
  const iframe = globalThis.document.createElement('iframe');
  iframe.src = embedUrl;
  iframe.title = 'Vimeo video player';
  iframe.allow = 'autoplay; fullscreen; picture-in-picture';
  iframe.setAttribute('allowfullscreen', '');
  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = '0';
  return iframe;
};

/**
 * Cria um adaptador de player Vimeo compatível com o contrato WatchParty.
 * @param {HTMLElement} mountEl
 * @param {{ onPlay?: Function, onPause?: Function, onSeeked?: Function, onEnded?: Function, onAutoplayBlocked?: Function }} [callbacks]
 */
export const createVimeoPlayer = (mountEl, { onPlay, onPause, onSeeked, onEnded, onAutoplayBlocked } = {}) => {
  let iframe = null;
  let currentVideoId = null;
  let ready = false;
  let destroyed = false;
  let paused = true;
  let currentTime = 0;
  let duration = 0;
  let pendingStartSec = null;
  let pendingPlay = false;
  let pendingRate = null;
  let pendingVolume = null;
  let listening = false;

  const postCommand = (method, value) => {
    const target = iframe?.contentWindow;
    if (!target) return;
    const payload = value === undefined ? { method } : { method, value };
    target.postMessage(JSON.stringify(payload), VIMEO_ORIGIN);
  };

  const onMessage = (event) => {
    if (destroyed || event.origin !== VIMEO_ORIGIN) return;
    if (iframe?.contentWindow && event.source !== iframe.contentWindow) return;

    let msg;
    try {
      msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (msg.event === 'ready') {
      ready = true;
      for (const ev of VIMEO_EVENTS) postCommand('addEventListener', ev);
      if (pendingStartSec !== null && pendingStartSec > 0) {
        postCommand('setCurrentTime', pendingStartSec);
        pendingStartSec = null;
      }
      if (pendingVolume !== null) postCommand('setVolume', pendingVolume);
      if (pendingRate !== null) postCommand('setPlaybackRate', pendingRate);
      if (pendingPlay) {
        pendingPlay = false;
        postCommand('play');
      }
      return;
    }

    const payload = msg.data ?? {};
    if (Number.isFinite(payload.seconds)) currentTime = payload.seconds;
    if (Number.isFinite(payload.duration)) duration = payload.duration;

    if (msg.event === 'play') {
      paused = false;
      onPlay?.(currentTime);
    } else if (msg.event === 'pause') {
      paused = true;
      onPause?.(currentTime);
    } else if (msg.event === 'seeked') {
      onSeeked?.(currentTime);
    } else if (msg.event === 'ended') {
      paused = true;
      onEnded?.();
    } else if (msg.event === 'error' && /NotAllowedError|autoplay/i.test(String(payload.name || payload.message || ''))) {
      paused = true;
      onAutoplayBlocked?.();
    }
  };

  const attachListener = () => {
    if (listening || !globalThis.window?.addEventListener) return;
    globalThis.window.addEventListener('message', onMessage);
    listening = true;
  };

  const detachListener = () => {
    if (!listening || !globalThis.window?.removeEventListener) return;
    globalThis.window.removeEventListener('message', onMessage);
    listening = false;
  };

  const resetPlayer = () => {
    ready = false;
    currentVideoId = null;
    paused = true;
    currentTime = 0;
    duration = 0;
    pendingStartSec = null;
    pendingPlay = false;
    iframe = null;
    detachListener();
    mountEl?.replaceChildren?.();
  };

  return {
    load(media, startSec = 0) {
      if (destroyed) return;
      const videoId = media?.mediaId || media?.videoId;
      if (!media || !videoId) {
        resetPlayer();
        return;
      }

      const embedUrl = buildVimeoEmbedUrl(videoId);
      const safeStart = Number.isFinite(startSec) && startSec >= 0 ? startSec : 0;

      if (iframe && currentVideoId === videoId) {
        if (ready) postCommand('setCurrentTime', safeStart);
        else pendingStartSec = safeStart;
        currentTime = safeStart;
        return;
      }

      resetPlayer();
      currentVideoId = videoId;
      currentTime = safeStart;
      pendingStartSec = safeStart > 0 ? safeStart : null;
      attachListener();
      iframe = createEmbedIframe(embedUrl);
      mountEl?.replaceChildren?.(iframe);
    },

    async play() {
      if (destroyed || !currentVideoId) return false;
      if (!ready) {
        pendingPlay = true;
        return true;
      }
      postCommand('play');
      paused = false;
      return true;
    },

    pause() {
      pendingPlay = false;
      paused = true;
      if (ready) postCommand('pause');
    },

    seek(sec) {
      if (!Number.isFinite(sec) || sec < 0) return;
      currentTime = sec;
      if (ready) postCommand('setCurrentTime', sec);
      else pendingStartSec = sec;
    },

    setRate(rate) {
      if (!Number.isFinite(rate) || rate <= 0) return;
      pendingRate = rate;
      if (ready) postCommand('setPlaybackRate', rate);
    },

    setVolume(vol) {
      if (!Number.isFinite(vol)) return;
      const clamped = Math.max(0, Math.min(1, vol));
      pendingVolume = clamped;
      if (ready) postCommand('setVolume', clamped);
    },

    getCurrentTime() {
      return currentTime;
    },

    getDuration() {
      return duration;
    },

    isPaused() {
      return paused;
    },

    destroy() {
      destroyed = true;
      resetPlayer();
    },
  };
};
