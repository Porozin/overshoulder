// Adaptador HLS (.m3u8) com suporte nativo (Safari/iOS), /vendor/hls.mjs sob demanda e fallback HTML5.

import { createHtml5Player } from './html5.js';

const HLS_MIME = 'application/vnd.apple.mpegurl';
const HLS_VENDOR_PATH = '/vendor/hls.mjs';

let cachedHlsCtorPromise = null;

/**
 * Verifica se o elemento <video> reproduz HLS nativamente (ex.: Safari/iOS).
 * @param {HTMLVideoElement|null|undefined} videoEl
 * @returns {boolean}
 */
export const supportsNativeHls = (videoEl) => Boolean(
  videoEl && typeof videoEl.canPlayType === 'function' && videoEl.canPlayType(HLS_MIME),
);

const loadHlsConstructor = () => {
  if (!cachedHlsCtorPromise) {
    cachedHlsCtorPromise = import(HLS_VENDOR_PATH)
      .then((mod) => mod?.default ?? mod?.Hls ?? null)
      .catch(() => null);
  }
  return cachedHlsCtorPromise;
};

/**
 * Cria um adaptador de player HLS compatível com o contrato WatchParty.
 * @param {HTMLVideoElement} videoEl
 * @param {{ onPlay?: Function, onPause?: Function, onSeeked?: Function, onEnded?: Function, onAutoplayBlocked?: Function, onStatus?: Function }} [callbacks]
 */
export const createHlsPlayer = (videoEl, callbacks = {}) => {
  const { onStatus, ...html5Callbacks } = callbacks;
  const html5 = createHtml5Player(videoEl, html5Callbacks);

  let hlsInstance = null;
  let currentUrl = null;
  let loadSeq = 0;
  let destroyed = false;

  const destroyHlsInstance = () => {
    if (!hlsInstance) return;
    try { hlsInstance.destroy?.(); } catch {}
    hlsInstance = null;
  };

  return {
    async load(media, startSec = 0) {
      if (destroyed) return;
      const seq = ++loadSeq;

      if (!media?.url) {
        currentUrl = null;
        destroyHlsInstance();
        html5.load(null);
        return;
      }

      if (supportsNativeHls(videoEl)) {
        destroyHlsInstance();
        currentUrl = media.url;
        onStatus?.({ mode: 'native', message: 'HLS nativo ativo' });
        html5.load(media, startSec);
        return;
      }

      if (hlsInstance && currentUrl === media.url) {
        if (Number.isFinite(startSec) && startSec >= 0) html5.seek(startSec);
        return;
      }

      destroyHlsInstance();
      const Hls = await loadHlsConstructor();
      if (destroyed || seq !== loadSeq) return;

      if (Hls && typeof Hls.isSupported === 'function' && Hls.isSupported()) {
        currentUrl = media.url;
        const instance = new Hls();
        hlsInstance = instance;

        const manifestEvent = Hls.Events?.MANIFEST_PARSED ?? 'hlsManifestParsed';
        const errorEvent = Hls.Events?.ERROR ?? 'hlsError';

        if (typeof instance.on === 'function') {
          instance.on(manifestEvent, () => {
            if (destroyed || seq !== loadSeq) return;
            if (Number.isFinite(startSec) && startSec > 0) html5.seek(startSec);
          });
          instance.on(errorEvent, (_ev, data) => {
            if (destroyed || seq !== loadSeq) return;
            if (data?.fatal) {
              onStatus?.({ mode: 'error', message: `Erro fatal no stream HLS (${data.details || 'desconhecido'})` });
            }
          });
        }

        instance.loadSource(media.url);
        instance.attachMedia(videoEl);
        onStatus?.({ mode: 'hls.js', message: 'Reprodução HLS via hls.js' });
        return;
      }

      currentUrl = media.url;
      onStatus?.({ mode: 'fallback', message: 'hls.js indisponível; usando reprodução HTML5 padrão' });
      html5.load(media, startSec);
    },

    play: () => html5.play(),
    pause: () => html5.pause(),
    seek: (sec) => html5.seek(sec),
    setRate: (rate) => html5.setRate(rate),
    setVolume: (vol) => html5.setVolume(vol),
    getCurrentTime: () => html5.getCurrentTime(),
    getDuration: () => html5.getDuration(),
    isPaused: () => html5.isPaused(),

    destroy() {
      destroyed = true;
      loadSeq += 1;
      currentUrl = null;
      destroyHlsInstance();
      html5.destroy();
    },
  };
};
