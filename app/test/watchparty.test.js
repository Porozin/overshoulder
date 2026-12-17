import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWatchPartyState,
  parseMediaUrl,
  getWatchPartySnapshot,
  applyWatchPartyAction,
} from '../watchparty.js';

test('parseMediaUrl aceita vídeos diretos MP4/WebM HTTPS e rejeita esquemas perigosos', () => {
  const mp4 = parseMediaUrl('https://cdn.example.com/movies/clip.mp4');
  assert.equal(mp4.ok, true);
  assert.equal(mp4.media.provider, 'html5');
  assert.equal(mp4.media.url, 'https://cdn.example.com/movies/clip.mp4');

  const webm = parseMediaUrl('https://cdn.example.com/video.webm?token=abc');
  assert.equal(webm.ok, true);
  assert.equal(webm.media.provider, 'html5');

  const yt = parseMediaUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(yt.ok, true);
  assert.equal(yt.media.provider, 'youtube');
  assert.equal(yt.media.mediaId, 'dQw4w9WgXcQ');

  const hls = parseMediaUrl('https://live.example.com/stream/master.m3u8');
  assert.equal(hls.ok, true);
  assert.equal(hls.media.provider, 'hls');

  const bridge = parseMediaUrl('bridge://a1b2c3d4e5f60718/Filmes/clip.mp4');
  assert.equal(bridge.ok, true);
  assert.equal(bridge.media.provider, 'bridge');
  assert.equal(bridge.media.mediaId, 'a1b2c3d4e5f60718');

  const badBridge = parseMediaUrl('bridge://a1b2c3d4e5f60718/../etc/passwd');
  assert.equal(badBridge.ok, false);

  for (const bad of [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'http://example.com/video.mp4',
    'https://user:pass@example.com/video.mp4',
    'not-a-url',
  ]) {
    const res = parseMediaUrl(bad);
    assert.equal(res.ok, false, `deveria rejeitar ${bad}`);
  }
});

test('getWatchPartySnapshot projeta a posição do vídeo enquanto está tocando', () => {
  const state = createWatchPartyState({ now: () => 10_000 });
  const loaded = applyWatchPartyAction(state, {
    action: 'load',
    isHost: true,
    actorId: 'host',
    actorName: 'Anfitrião',
    payload: { url: 'https://cdn.example.com/clip.mp4', title: 'Filme 1' },
    now: 10_000,
  });
  assert.equal(loaded.ok, true);

  const played = applyWatchPartyAction(state, {
    action: 'play',
    isHost: true,
    actorId: 'host',
    payload: { positionSec: 12.5 },
    now: 20_000,
  });
  assert.equal(played.ok, true);
  assert.equal(played.snapshot.playback.state, 'playing');

  // 5 segundos depois em 1.0x -> deve projetar 17.5s
  const snap1 = getWatchPartySnapshot(state, 25_000);
  assert.equal(snap1.playback.positionSec, 17.5);
  assert.equal(snap1.serverTime, 25_000);

  // Muda velocidade para 2.0x no instante 25_000 (posição vira 17.5s)
  const rated = applyWatchPartyAction(state, {
    action: 'rate',
    isHost: true,
    actorId: 'host',
    payload: { rate: 2 },
    now: 25_000,
  });
  assert.equal(rated.ok, true);

  // 3 segundos depois em 2.0x -> 17.5 + 6 = 23.5s
  const snap2 = getWatchPartySnapshot(state, 28_000);
  assert.equal(snap2.playback.positionSec, 23.5);

  // Pausa em 28_000 -> congela em 23.5s
  const paused = applyWatchPartyAction(state, {
    action: 'pause',
    isHost: true,
    actorId: 'host',
    payload: {},
    now: 28_000,
  });
  assert.equal(paused.ok, true);
  const snap3 = getWatchPartySnapshot(state, 50_000);
  assert.equal(snap3.playback.positionSec, 23.5);
  assert.equal(snap3.playback.state, 'paused');
});

test('permissões host vs everyone bloqueiam espectadores quando controlMode é host', () => {
  const state = createWatchPartyState({ controlMode: 'host', now: () => 1_000 });
  applyWatchPartyAction(state, {
    action: 'load',
    isHost: true,
    actorId: 'host',
    payload: { url: 'https://cdn.example.com/a.mp4' },
    now: 1_000,
  });

  const denied = applyWatchPartyAction(state, {
    action: 'play',
    isHost: false,
    actorId: 'v-1',
    payload: { positionSec: 0 },
    now: 2_000,
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.status, 403);

  // Anfitrião muda para everyone
  const changed = applyWatchPartyAction(state, {
    action: 'controlMode',
    isHost: true,
    actorId: 'host',
    payload: { controlMode: 'everyone' },
    now: 3_000,
  });
  assert.equal(changed.ok, true);

  // Agora espectador pode dar play
  const allowed = applyWatchPartyAction(state, {
    action: 'play',
    isHost: false,
    actorId: 'v-1',
    payload: { positionSec: 4 },
    now: 4_000,
  });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.snapshot.playback.positionSec, 4);
  assert.equal(allowed.snapshot.playback.state, 'playing');

  // Mas espectador NUNCA pode alterar controlMode
  const deniedMode = applyWatchPartyAction(state, {
    action: 'controlMode',
    isHost: false,
    actorId: 'v-1',
    payload: { controlMode: 'host' },
    now: 5_000,
  });
  assert.equal(deniedMode.ok, false);
  assert.equal(deniedMode.status, 403);
});

test('fila compartilhada inicia o primeiro vídeo e avança para o próximo com next', () => {
  const state = createWatchPartyState({ now: () => 1_000 });

  const first = applyWatchPartyAction(state, {
    action: 'queueAdd',
    isHost: true,
    actorId: 'host',
    actorName: 'Host',
    payload: { url: 'https://cdn.example.com/1.mp4', title: 'Primeiro' },
    now: 1_000,
  });
  assert.equal(first.ok, true);
  assert.equal(first.snapshot.current.title, 'Primeiro');
  assert.equal(first.snapshot.queue.length, 0);

  const second = applyWatchPartyAction(state, {
    action: 'queueAdd',
    isHost: true,
    actorId: 'host',
    actorName: 'Host',
    payload: { url: 'https://cdn.example.com/2.mp4', title: 'Segundo' },
    now: 2_000,
  });
  assert.equal(second.ok, true);
  assert.equal(second.snapshot.queue.length, 1);
  assert.equal(second.snapshot.queue[0].title, 'Segundo');

  const next = applyWatchPartyAction(state, {
    action: 'next',
    isHost: true,
    actorId: 'host',
    payload: {},
    now: 3_000,
  });
  assert.equal(next.ok, true);
  assert.equal(next.snapshot.current.title, 'Segundo');
  assert.equal(next.snapshot.queue.length, 0);
  assert.equal(next.snapshot.playback.positionSec, 0);
});

test('modo external do App Desktop permite sincronizar sites como Netflix e MUBI', () => {
  const state = createWatchPartyState({ now: () => 1_000 });
  const loaded = applyWatchPartyAction(state, {
    action: 'load',
    isHost: true,
    actorId: 'h-1',
    payload: { external: true, url: 'https://www.netflix.com/watch/12345', title: 'Filme Netflix', positionSec: 10, autoplay: true },
    now: 1_000,
  });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.snapshot.current.provider, 'external');
  assert.equal(loaded.snapshot.playback.state, 'playing');

  const paused = applyWatchPartyAction(state, {
    action: 'pause',
    isHost: true,
    actorId: 'h-1',
    payload: { positionSec: 25 },
    now: 5_000,
  });
  assert.equal(paused.ok, true);
  assert.equal(paused.snapshot.playback.positionSec, 25);
});

test('skipVote permite votação de espectadores mesmo em modo host e pula com maioria', () => {
  const state = createWatchPartyState({ controlMode: 'host', now: () => 1_000 });
  applyWatchPartyAction(state, {
    action: 'queueAdd',
    isHost: true,
    actorId: 'h-1',
    payload: { url: 'https://cdn.example.com/1.mp4', title: 'Vídeo 1' },
    now: 1_000,
  });
  applyWatchPartyAction(state, {
    action: 'queueAdd',
    isHost: true,
    actorId: 'h-1',
    payload: { url: 'https://cdn.example.com/2.mp4', title: 'Vídeo 2' },
    now: 2_000,
  });

  // 3 pessoas na sala -> maioria = 2 votos
  const v1 = applyWatchPartyAction(state, {
    action: 'skipVote',
    isHost: false,
    actorId: 'v-1',
    payload: { totalParticipants: 3 },
    now: 3_000,
  });
  assert.equal(v1.ok, true);
  assert.equal(v1.snapshot.skipVotesCount, 1);
  assert.equal(v1.snapshot.current.title, 'Vídeo 1');

  // Mesmo usuário votando de novo não conta em dobro
  const v1Dup = applyWatchPartyAction(state, {
    action: 'skipVote',
    isHost: false,
    actorId: 'v-1',
    payload: { totalParticipants: 3 },
    now: 3_500,
  });
  assert.equal(v1Dup.snapshot.skipVotesCount, 1);

  // Segundo voto atinge maioria -> pula para Vídeo 2 e zera votos
  const v2 = applyWatchPartyAction(state, {
    action: 'skipVote',
    isHost: false,
    actorId: 'v-2',
    payload: { totalParticipants: 3 },
    now: 4_000,
  });
  assert.equal(v2.ok, true);
  assert.equal(v2.snapshot.current.title, 'Vídeo 2');
  assert.equal(v2.snapshot.skipVotesCount, 0);
});
