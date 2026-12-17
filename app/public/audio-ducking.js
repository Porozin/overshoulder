// Atenuação automática (ducking) do áudio do vídeo durante conversa por voz

const clamp01 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 1;
  return Math.min(1, Math.max(0, num));
};

const roundVolume = (value) => Math.round(clamp01(value) * 10_000) / 10_000;

/**
 * Cria controlador de ducking de áudio orientado a eventos de falantes ativos.
 */
export const createAudioDucker = ({
  getBaseVolume,
  setVolume,
  duckFactor = 0.4,
  releaseMs = 1000,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) => {
  const factor = clamp01(duckFactor);
  const releaseDelay = Math.max(0, Number(releaseMs) || 0);

  let lastGetterBase = typeof getBaseVolume === 'function' ? clamp01(getBaseVolume()) : 1;
  let baseVolume = lastGetterBase;
  let enabled = true;
  let isDucked = false;
  let speakerCount = 0;
  let releaseTimer = null;
  let lastAppliedVolume = null;
  let destroyed = false;

  const readBaseVolume = () => {
    if (typeof getBaseVolume === 'function') {
      const currentGetter = clamp01(getBaseVolume());
      if (currentGetter !== lastGetterBase) {
        lastGetterBase = currentGetter;
        baseVolume = currentGetter;
      }
    }
    return baseVolume;
  };

  const applyVolume = (vol) => {
    const next = roundVolume(vol);
    if (next === lastAppliedVolume) return;
    lastAppliedVolume = next;
    if (typeof setVolume === 'function') setVolume(next);
  };

  const cancelRelease = () => {
    if (releaseTimer === null) return;
    clearTimer(releaseTimer);
    releaseTimer = null;
  };

  const duckNow = () => {
    cancelRelease();
    isDucked = true;
    applyVolume(readBaseVolume() * factor);
  };

  const restoreNow = () => {
    cancelRelease();
    if (!isDucked) return;
    isDucked = false;
    applyVolume(readBaseVolume());
  };

  return {
    setEnabled(bool) {
      if (destroyed) return;
      const next = Boolean(bool);
      if (next === enabled) return;
      enabled = next;
      if (!enabled) {
        restoreNow();
      } else if (speakerCount > 0) {
        duckNow();
      }
    },

    isEnabled() {
      return enabled;
    },

    onSpeakersChanged(nextCount) {
      if (destroyed) return;
      speakerCount = Math.max(0, Number(nextCount) || 0);
      if (!enabled) return;

      if (speakerCount > 0) {
        duckNow();
        return;
      }

      if (!isDucked || releaseTimer !== null) return;
      if (releaseDelay <= 0) {
        restoreNow();
        return;
      }

      releaseTimer = setTimer(() => {
        releaseTimer = null;
        if (destroyed || !enabled || speakerCount > 0) return;
        isDucked = false;
        applyVolume(readBaseVolume());
      }, releaseDelay);
    },

    setBaseVolume(vol) {
      if (destroyed) return;
      baseVolume = clamp01(vol);
      if (enabled && isDucked) {
        applyVolume(baseVolume * factor);
      } else {
        applyVolume(baseVolume);
      }
    },

    destroy() {
      if (destroyed) return;
      restoreNow();
      destroyed = true;
    },
  };
};
