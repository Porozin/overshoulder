import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeClockOffset,
  projectPosition,
  decideSyncCorrection,
} from '../public/sync-engine.js';

test('computeClockOffset escolhe a amostra de menor RTT e compensa metade da latência', () => {
  // Relógio do servidor está 500ms adiantado em relação ao cliente
  const offset = computeClockOffset([
    { t0: 1000, t1: 1200, serverTime: 1600 }, // rtt 200 -> offset 500
    { t0: 2000, t1: 2040, serverTime: 2520 }, // rtt 40  -> offset 500 (menor RTT)
    { t0: 3000, t1: 3500, serverTime: 3900 }, // rtt 500 -> offset 650 (ruído)
  ]);
  assert.equal(offset, 500);
});

test('projectPosition calcula posição esperada quando tocando e congela quando pausado', () => {
  const playing = { state: 'playing', positionSec: 30, rate: 1.5, updatedAt: 10_000 };
  assert.equal(projectPosition(playing, 14_000), 36);

  const paused = { state: 'paused', positionSec: 30, rate: 1.5, updatedAt: 10_000 };
  assert.equal(projectPosition(paused, 20_000), 30);
});

test('decideSyncCorrection aplica zona morta (<0.25s), ajuste de velocidade (0.25-1.2s) e seek (>=1.2s)', () => {
  // Zona morta
  assert.deepEqual(decideSyncCorrection(10.1, 10.2, true, 1), { type: 'none', rate: 1 });

  // Atrasado em 0.6s tocando -> acelera suavemente (+5%)
  assert.deepEqual(decideSyncCorrection(10.0, 10.6, true, 1), { type: 'rate', rate: 1.05 });

  // Adiantado em 0.6s tocando -> desacelera suavemente (-5%)
  assert.deepEqual(decideSyncCorrection(10.6, 10.0, true, 1), { type: 'rate', rate: 0.95 });

  // Deriva grande (>= 1.2s) -> seek direto
  assert.deepEqual(decideSyncCorrection(10.0, 12.5, true, 1), { type: 'seek', targetSec: 12.5, rate: 1 });

  // Pausado com diferença > 0.25s -> seek direto (sem mudar rate)
  assert.deepEqual(decideSyncCorrection(10.0, 10.5, false, 1), { type: 'seek', targetSec: 10.5, rate: 1 });
});
