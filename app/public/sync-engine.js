// Motor de sincronização de reprodução (Watch Party)
// Calcula offset de relógio em relação ao servidor, projeta a posição esperada
// e decide entre zona morta, ajuste suave de velocidade ou seek direto.

export const DRIFT_DEADZONE_SEC = 0.25;
export const DRIFT_SEEK_THRESHOLD_SEC = 1.2;
export const RATE_NUDGE_FACTOR = 0.05;

export const computeClockOffset = (samples) => {
  if (!Array.isArray(samples) || samples.length === 0) return 0;
  let best = samples[0];
  let bestRtt = Math.max(0, best.t1 - best.t0);
  for (let i = 1; i < samples.length; i++) {
    const rtt = Math.max(0, samples[i].t1 - samples[i].t0);
    if (rtt < bestRtt) {
      best = samples[i];
      bestRtt = rtt;
    }
  }
  return Math.round(best.serverTime - (best.t0 + bestRtt / 2));
};

export const projectPosition = (playback, serverNow) => {
  if (!playback) return 0;
  const base = Number(playback.positionSec) || 0;
  if (playback.state !== 'playing') return base;
  const rate = Number(playback.rate) || 1;
  const elapsedSec = Math.max(0, (serverNow - playback.updatedAt) / 1000);
  return Math.round((base + elapsedSec * rate) * 1000) / 1000;
};

export const decideSyncCorrection = (localSec, expectedSec, isPlaying, baseRate = 1) => {
  const drift = expectedSec - localSec; // positivo = cliente atrasado
  const absDrift = Math.abs(drift);

  if (absDrift < DRIFT_DEADZONE_SEC) {
    return { type: 'none', rate: baseRate };
  }

  if (!isPlaying || absDrift >= DRIFT_SEEK_THRESHOLD_SEC) {
    return { type: 'seek', targetSec: expectedSec, rate: baseRate };
  }

  const nudge = drift > 0 ? 1 + RATE_NUDGE_FACTOR : 1 - RATE_NUDGE_FACTOR;
  return { type: 'rate', rate: Math.round(baseRate * nudge * 100) / 100 };
};

export const calibrateClock = async (fetchTime, rounds = 3) => {
  const samples = [];
  for (let i = 0; i < rounds; i++) {
    const t0 = Date.now();
    try {
      const serverTime = await fetchTime();
      const t1 = Date.now();
      if (typeof serverTime === 'number' && Number.isFinite(serverTime)) {
        samples.push({ t0, t1, serverTime });
      }
    } catch {
      // ignora falha pontual
    }
  }
  return computeClockOffset(samples);
};
