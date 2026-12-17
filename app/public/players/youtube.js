// Adaptador YouTube (youtube-nocookie.com + IFrame Player API sob demanda).

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_API_SRC = 'https://www.youtube.com/iframe_api';

let ytApiPromise = null;

/**
 * Monta e valida uma URL de embed YouTube nocookie a partir de um ID de 11 caracteres.
 * @param {string} videoId
 * @param {number} [startSec=0]
 * @returns {string}
 */
export const buildYouTubeEmbedUrl = (videoId, startSec = 0) => {
  if (typeof videoId !== 'string' || !YOUTUBE_ID_RE.test(videoId)) {
    throw new Error('Invalid YouTube video ID');
  }
  const params = new URLSearchParams({
    enablejsapi: '1',
    rel: '0',
    playsinline: '1',
  });
  if (Number.isFinite(startSec) && startSec > 0) {
    params.set('start', String(Math.floor(startSec)));
  }
  const origin = globalThis.location?.origin;
  if (typeof origin === 'string' && /^https?:\/\//.test(origin)) {
    params.set('origin', origin);
  }
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
};

const loadYouTubeIframeApi = () => {
  const win = globalThis.window;
  if (win?.YT?.Player) return Promise.resolve(win.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const doc = globalThis.document;
    if (!win || !doc) {
      ytApiPromise = null;
      reject(new Error('YouTube IFrame API requires a browser environment'));
      return;
    }

    const prevReady = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      try { prevReady?.(); } catch {}
      if (win.YT?.Player) resolve(win.YT);
      else {
        ytApiPromise = null;
        reject(new Error('YouTube IFrame API loaded without YT.Player'));
      }
    };

    if (!doc.querySelector?.(`script[src="${YOUTUBE_API_SRC}"]`)) {
      const script = doc.createElement('script');
      script.src = YOUTUBE_API_SRC;
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API'));
      };
      (doc.head || doc.documentElement)?.appendChild(script);
    }
  });

  return ytApiPromise;
};

const createEmbedIframe = (embedUrl) => {
  const iframe = globalThis.document.createElement('iframe');
  iframe.src = embedUrl;
  iframe.title = 'YouTube video player';
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  iframe.setAttribute('allowfullscreen', '');
  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = '0';
  return iframe;
};

/**
 * Cria um adaptador de player YouTube compatível com o contrato WatchParty.
 * @param {HTMLElement} mountEl
 * @param {{ onPlay?: Function, onPause?: Function, onSeeked?: Function, onEnded?: Function, onAutoplayBlocked?: Function }} [callbacks]
 */
export const createYouTubePlayer = (mountEl, { onPlay, onPause, onSeeked: _onSeeked, onEnded, onAutoplayBlocked } = {}) => {
  let ytPlayer = null;
  let ready = false;
  let destroyed = false;
  let currentVideoId = null;
  let paused = true;
  let pendingPlay = false;
  let pendingVolume = null;
  let pendingRate = null;
  let loadSeq = 0;

  const getPlayerStates = () => globalThis.window?.YT?.PlayerState ?? { ENDED: 0, PLAYING: 1, PAUSED: 2 };

  const teardownPlayer = () => {
    ready = false;
    currentVideoId = null;
    paused = true;
    pendingPlay = false;
    try { ytPlayer?.destroy?.(); } catch {}
    ytPlayer = null;
    mountEl?.replaceChildren?.();
  };

  const getCurrentTime = () => {
    const t = ytPlayer?.getCurrentTime?.();
    return Number.isFinite(t) ? t : 0;
  };

  const mountWithYT = (YT, iframe) => {
    if (destroyed) return;
    ytPlayer = new YT.Player(iframe, {
      events: {
        onReady: () => {
          if (destroyed) return;
          ready = true;
          if (pendingVolume !== null) ytPlayer.setVolume?.(Math.round(pendingVolume * 100));
          if (pendingRate !== null) ytPlayer.setPlaybackRate?.(pendingRate);
          if (pendingPlay) {
            pendingPlay = false;
            ytPlayer.playVideo?.();
          }
        },
        onStateChange: (event) => {
          if (destroyed) return;
          const states = getPlayerStates();
          const state = event?.data;
          if (state === states.PLAYING) {
            paused = false;
            onPlay?.(getCurrentTime());
          } else if (state === states.PAUSED) {
            paused = true;
            onPause?.(getCurrentTime());
          } else if (state === states.ENDED) {
            paused = true;
            onEnded?.();
          }
        },
        onAutoplayBlocked: () => {
          if (destroyed) return;
          paused = true;
          onAutoplayBlocked?.();
        },
      },
    });
  };

  return {
    async load(media, startSec = 0) {
      if (destroyed) return;
      const seq = ++loadSeq;
      const videoId = media?.mediaId || media?.videoId;
      if (!media || !videoId) {
        teardownPlayer();
        return;
      }

      const safeStart = Number.isFinite(startSec) && startSec >= 0 ? startSec : 0;
      const embedUrl = buildYouTubeEmbedUrl(videoId, safeStart);

      if (ytPlayer && ready && currentVideoId === videoId) {
        ytPlayer.seekTo?.(safeStart, true);
        return;
      }

      if (ytPlayer && ready && typeof ytPlayer.cueVideoById === 'function') {
        currentVideoId = videoId;
        paused = true;
        ytPlayer.cueVideoById({ videoId, startSeconds: safeStart });
        return;
      }

      teardownPlayer();
      currentVideoId = videoId;
      const iframe = createEmbedIframe(embedUrl);
      mountEl?.replaceChildren?.(iframe);

      const syncYT = globalThis.window?.YT;
      if (syncYT?.Player) {
        mountWithYT(syncYT, iframe);
        return;
      }

      try {
        const YT = await loadYouTubeIframeApi();
        if (destroyed || seq !== loadSeq) return;
        mountWithYT(YT, iframe);
      } catch {
        if (seq === loadSeq) teardownPlayer();
      }
    },

    async play() {
      if (destroyed || !currentVideoId) return false;
      if (!ytPlayer || !ready) {
        pendingPlay = true;
        return true;
      }
      try {
        ytPlayer.playVideo?.();
        paused = false;
        return true;
      } catch {
        onAutoplayBlocked?.();
        return false;
      }
    },

    pause() {
      pendingPlay = false;
      paused = true;
      if (ytPlayer && ready) {
        try { ytPlayer.pauseVideo?.(); } catch {}
      }
    },

    seek(sec) {
      if (!Number.isFinite(sec) || sec < 0) return;
      if (ytPlayer && ready) {
        try { ytPlayer.seekTo?.(sec, true); } catch {}
      }
    },

    setRate(rate) {
      if (!Number.isFinite(rate) || rate <= 0) return;
      pendingRate = rate;
      if (ytPlayer && ready) {
        try { ytPlayer.setPlaybackRate?.(rate); } catch {}
      }
    },

    setVolume(vol) {
      if (!Number.isFinite(vol)) return;
      const clamped = Math.max(0, Math.min(1, vol));
      pendingVolume = clamped;
      if (ytPlayer && ready) {
        try { ytPlayer.setVolume?.(Math.round(clamped * 100)); } catch {}
      }
    },

    getCurrentTime,

    getDuration() {
      const d = ytPlayer?.getDuration?.();
      return Number.isFinite(d) ? d : 0;
    },

    isPaused() {
      const states = getPlayerStates();
      const s = ytPlayer?.getPlayerState?.();
      if (typeof s === 'number') return s !== states.PLAYING;
      return paused;
    },

    destroy() {
      destroyed = true;
      loadSeq += 1;
      teardownPlayer();
    },
  };
};
