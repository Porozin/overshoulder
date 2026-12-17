// Adaptador HTML5 (<video>) para vídeos diretos MP4, WebM, OGG e áudio.

export const createHtml5Player = (videoEl, { onPlay, onPause, onSeeked, onEnded, onAutoplayBlocked }) => {
  let currentUrl = null;

  const handlePlay = () => onPlay?.(videoEl.currentTime || 0);
  const handlePause = () => onPause?.(videoEl.currentTime || 0);
  const handleSeeked = () => onSeeked?.(videoEl.currentTime || 0);
  const handleEnded = () => onEnded?.();

  videoEl.addEventListener('play', handlePlay);
  videoEl.addEventListener('pause', handlePause);
  videoEl.addEventListener('seeked', handleSeeked);
  videoEl.addEventListener('ended', handleEnded);

  return {
    load(media, startSec = 0) {
      if (!media?.url) {
        currentUrl = null;
        videoEl.removeAttribute('src');
        videoEl.load();
        return;
      }
      if (currentUrl !== media.url) {
        currentUrl = media.url;
        videoEl.src = media.url;
        videoEl.load();
      }
      if (Number.isFinite(startSec) && startSec >= 0) {
        const applyStart = () => {
          try { videoEl.currentTime = startSec; } catch {}
        };
        if (videoEl.readyState >= 1) applyStart();
        else videoEl.addEventListener('loadedmetadata', applyStart, { once: true });
      }
    },

    async play() {
      try {
        await videoEl.play();
        return true;
      } catch (err) {
        if (err?.name === 'NotAllowedError') onAutoplayBlocked?.();
        return false;
      }
    },

    pause() {
      if (!videoEl.paused) videoEl.pause();
    },

    seek(sec) {
      if (!Number.isFinite(sec) || sec < 0) return;
      try {
        videoEl.currentTime = sec;
      } catch {}
    },

    setRate(rate) {
      if (!Number.isFinite(rate) || rate <= 0) return;
      if (videoEl.playbackRate !== rate) videoEl.playbackRate = rate;
    },

    setVolume(vol) {
      videoEl.volume = Math.max(0, Math.min(1, vol));
    },

    getCurrentTime() {
      return Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : 0;
    },

    getDuration() {
      return Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
    },

    isPaused() {
      return videoEl.paused;
    },

    destroy() {
      videoEl.removeEventListener('play', handlePlay);
      videoEl.removeEventListener('pause', handlePause);
      videoEl.removeEventListener('seeked', handleSeeked);
      videoEl.removeEventListener('ended', handleEnded);
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
    },
  };
};
