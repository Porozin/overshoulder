import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeNavigationUrl,
  computeRemoteCommand,
  projectRemotePosition,
  shouldEmitLocalEvent,
  SERVICE_PRESETS,
} from '../sync-bridge.mjs';

test('normalizeNavigationUrl aceita HTTPS, adiciona esquema e libera HTTP apenas na LAN (Jellyfin/Plex/Nextcloud)', () => {
  const yt = normalizeNavigationUrl('youtube.com/watch?v=abc');
  assert.equal(yt.ok, true);
  assert.equal(yt.url, 'https://youtube.com/watch?v=abc');

  const jellyfinLan = normalizeNavigationUrl('http://192.168.1.50:8096');
  assert.equal(jellyfinLan.ok, true);
  assert.equal(jellyfinLan.url, 'http://192.168.1.50:8096/');

  const jellyfinLocal = normalizeNavigationUrl('http://localhost:8096');
  assert.equal(jellyfinLocal.ok, true);

  for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'http://netflix.com', '']) {
    const res = normalizeNavigationUrl(bad);
    assert.equal(res.ok, false, `deveria rejeitar ${bad}`);
  }
});

test('computeRemoteCommand calcula play/pause/seek/rate respeitando zona morta e limiar de seek', () => {
  // Remoto tocando, local pausado -> seek + rate + play
  assert.deepEqual(
    computeRemoteCommand({ localSec: 5, localPaused: true, remoteState: 'playing', remoteExpectedSec: 42, remoteRate: 1 }),
    [
      { type: 'seek', targetSec: 42 },
      { type: 'rate', rate: 1 },
      { type: 'play' },
    ],
  );

  // Remoto pausado, local tocando -> pause + seek + rate
  assert.deepEqual(
    computeRemoteCommand({ localSec: 40, localPaused: false, remoteState: 'paused', remoteExpectedSec: 41, remoteRate: 1 }),
    [
      { type: 'pause' },
      { type: 'seek', targetSec: 41 },
      { type: 'rate', rate: 1 },
    ],
  );

  // Drift pequeno (0.6s) tocando -> nudge de velocidade (+5%)
  assert.deepEqual(
    computeRemoteCommand({ localSec: 10, localPaused: false, remoteState: 'playing', remoteExpectedSec: 10.6, remoteRate: 1 }),
    [{ type: 'rate', rate: 1.05 }],
  );

  // Drift dentro da zona morta (<0.3s) -> mantém rate base
  assert.deepEqual(
    computeRemoteCommand({ localSec: 10, localPaused: false, remoteState: 'playing', remoteExpectedSec: 10.1, remoteRate: 1 }),
    [{ type: 'rate', rate: 1 }],
  );
});

test('shouldEmitLocalEvent suprime eco dentro da janela de guarda', () => {
  assert.equal(shouldEmitLocalEvent({ lastRemoteAppliedAt: 1000, now: 1200, guardMs: 450 }), false);
  assert.equal(shouldEmitLocalEvent({ lastRemoteAppliedAt: 1000, now: 1500, guardMs: 450 }), true);
});

test('SERVICE_PRESETS inclui Netflix, MUBI, YouTube, Jellyfin, Plex e Nextcloud', () => {
  const ids = new Set(SERVICE_PRESETS.map((p) => p.id));
  for (const id of ['netflix', 'mubi', 'youtube', 'jellyfin', 'plex', 'nextcloud']) {
    assert.equal(ids.has(id), true, `faltando preset ${id}`);
  }
});

test('projectRemotePosition projeta posição ancorada em updatedAt e trata pausado/borda', () => {
  assert.equal(projectRemotePosition(null, 5000), 0);
  assert.equal(projectRemotePosition(undefined, 5000), 0);

  // Pausado mantém positionSec exato
  assert.equal(
    projectRemotePosition({ state: 'paused', positionSec: 42.5, rate: 1.5, updatedAt: 1000 }, 5000),
    42.5,
  );

  // Tocando projeta positionSec + elapsed * rate
  assert.equal(
    projectRemotePosition({ state: 'playing', positionSec: 10, rate: 1.5, updatedAt: 1000 }, 3000),
    13,
  );

  // Arredonda para milissegundos sem drift de ponto flutuante
  assert.equal(
    projectRemotePosition({ state: 'playing', positionSec: 1, rate: 1, updatedAt: 1000 }, 1333),
    1.333,
  );

  // Clamp quando relógio local está atrás de updatedAt
  assert.equal(
    projectRemotePosition({ state: 'playing', positionSec: 20, rate: 1, updatedAt: 5000 }, 4000),
    20,
  );

  // Sem updatedAt válido retorna positionSec sem gerar NaN
  assert.equal(
    projectRemotePosition({ state: 'playing', positionSec: 15, rate: 1 }, 5000),
    15,
  );
});
