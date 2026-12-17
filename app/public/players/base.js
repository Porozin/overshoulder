// Contrato comum dos adaptadores de player do modo Assistir juntos (Watch Party).
// Qualquer novo provedor (YouTube, HLS, Vimeo) implementa a mesma interface.

export const createNoopPlayer = () => ({
  load: () => {},
  play: async () => true,
  pause: () => {},
  seek: () => {},
  setRate: () => {},
  setVolume: () => {},
  getCurrentTime: () => 0,
  getDuration: () => 0,
  isPaused: () => true,
  destroy: () => {},
});
