import test from 'node:test';
import assert from 'node:assert/strict';
import { buildYouTubeEmbedUrl, createYouTubePlayer } from '../public/players/youtube.js';
import { buildVimeoEmbedUrl, createVimeoPlayer } from '../public/players/vimeo.js';
import { supportsNativeHls, createHlsPlayer } from '../public/players/hls.js';

test('buildYouTubeEmbedUrl gera URL nocookie segura com parâmetros esperados', () => {
  const url = buildYouTubeEmbedUrl('dQw4w9WgXcQ');
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://www.youtube-nocookie.com');
  assert.equal(parsed.pathname, '/embed/dQw4w9WgXcQ');
  assert.equal(parsed.searchParams.get('enablejsapi'), '1');
  assert.equal(parsed.searchParams.get('rel'), '0');
  assert.equal(parsed.searchParams.get('playsinline'), '1');
  assert.equal(parsed.searchParams.get('start'), null);

  const withStart = new URL(buildYouTubeEmbedUrl('abc_123-XYZ', 42.9));
  assert.equal(withStart.pathname, '/embed/abc_123-XYZ');
  assert.equal(withStart.searchParams.get('start'), '42');
});

test('buildYouTubeEmbedUrl rejeita IDs inválidos e tentativas de injeção', () => {
  const badIds = [
    '',
    null,
    undefined,
    12345678901,
    'short',
    'too_long_1234',
    'dQw4w9WgXcQ?autoplay=1',
    'dQw4w9WgXcQ&list=PL1',
    '../etc/pass',
    'abc/def/ghi',
    '<script>123',
    'dQw4w9WgXc!',
  ];
  for (const bad of badIds) {
    assert.throws(() => buildYouTubeEmbedUrl(bad), /Invalid YouTube video ID/);
  }
});

test('buildVimeoEmbedUrl gera URL DNT válida e rejeita IDs inválidos', () => {
  assert.equal(
    buildVimeoEmbedUrl('123456789'),
    'https://player.vimeo.com/video/123456789?dnt=1&playsinline=1',
  );
  assert.equal(
    buildVimeoEmbedUrl('1234'),
    'https://player.vimeo.com/video/1234?dnt=1&playsinline=1',
  );

  const badIds = [
    '',
    null,
    undefined,
    123456,
    '123',
    '1'.repeat(16),
    '12345abc',
    '123456?autoplay=1',
    '../123456',
    '123/456',
    '<img src=x>',
  ];
  for (const bad of badIds) {
    assert.throws(() => buildVimeoEmbedUrl(bad), /Invalid Vimeo video ID/);
  }
});

test('supportsNativeHls detecta suporte nativo via canPlayType com segurança', () => {
  assert.equal(supportsNativeHls(null), false);
  assert.equal(supportsNativeHls({}), false);
  assert.equal(supportsNativeHls({ canPlayType: () => '' }), false);
  assert.equal(supportsNativeHls({ canPlayType: (mime) => (mime === 'application/vnd.apple.mpegurl' ? 'maybe' : '') }), true);
  assert.equal(supportsNativeHls({ canPlayType: () => 'probably' }), true);
});

const createFakeVideoEl = (canPlay = '') => {
  const listeners = new Map();
  return {
    src: '',
    currentTime: 0,
    duration: 120,
    playbackRate: 1,
    volume: 1,
    paused: true,
    readyState: 1,
    canPlayType: (type) => (type === 'application/vnd.apple.mpegurl' ? canPlay : ''),
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      listeners.get(ev)?.delete(fn);
    },
    removeAttribute(attr) {
      if (attr === 'src') this.src = '';
    },
    load() {},
    async play() {
      this.paused = false;
      for (const fn of listeners.get('play') ?? []) fn();
    },
    pause() {
      this.paused = true;
      for (const fn of listeners.get('pause') ?? []) fn();
    },
  };
};

test('createHlsPlayer usa modo nativo quando suportado e faz fallback gracioso sem /vendor/hls.mjs', async () => {
  const statusesNative = [];
  const nativeVideo = createFakeVideoEl('maybe');
  const nativePlayer = createHlsPlayer(nativeVideo, {
    onStatus: (s) => statusesNative.push(s),
  });
  await nativePlayer.load({ url: 'https://cdn.example.com/live/master.m3u8' }, 15);
  assert.equal(nativeVideo.src, 'https://cdn.example.com/live/master.m3u8');
  assert.equal(nativeVideo.currentTime, 15);
  assert.equal(statusesNative[0]?.mode, 'native');
  nativePlayer.destroy();

  const statusesFallback = [];
  const fallbackVideo = createFakeVideoEl('');
  const fallbackPlayer = createHlsPlayer(fallbackVideo, {
    onStatus: (s) => statusesFallback.push(s),
  });
  await fallbackPlayer.load({ url: 'https://cdn.example.com/live/master.m3u8' }, 5);
  assert.equal(fallbackVideo.src, 'https://cdn.example.com/live/master.m3u8');
  assert.equal(fallbackVideo.currentTime, 5);
  assert.equal(statusesFallback[0]?.mode, 'fallback');
  fallbackPlayer.destroy();
});

test('createYouTubePlayer monta iframe nocookie, mapeia YT.PlayerState e escala volume 0..1 -> 0..100', async () => {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const createdIframes = [];
  let ytInstance = null;

  class FakeYTPlayer {
    constructor(el, opts) {
      this.el = el;
      this.opts = opts;
      this.calls = [];
      this.state = -1;
      this.time = 0;
      ytInstance = this;
      opts.events?.onReady?.({ target: this });
    }
    playVideo() { this.calls.push(['playVideo']); this.state = 1; }
    pauseVideo() { this.calls.push(['pauseVideo']); this.state = 2; }
    seekTo(sec, allow) { this.calls.push(['seekTo', sec, allow]); this.time = sec; }
    setPlaybackRate(rate) { this.calls.push(['setPlaybackRate', rate]); }
    setVolume(vol) { this.calls.push(['setVolume', vol]); }
    getCurrentTime() { return this.time; }
    getDuration() { return 240; }
    getPlayerState() { return this.state; }
    destroy() { this.calls.push(['destroy']); }
  }

  globalThis.window = {
    YT: { Player: FakeYTPlayer, PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2 } },
  };
  globalThis.document = {
    createElement(tag) {
      const node = { tagName: tag.toUpperCase(), style: {}, setAttribute() {} };
      if (tag === 'iframe') createdIframes.push(node);
      return node;
    },
  };

  try {
    const events = [];
    const mountEl = {
      children: [],
      replaceChildren(...nodes) { this.children = nodes; },
    };
    const player = createYouTubePlayer(mountEl, {
      onPlay: (t) => events.push(['play', t]),
      onPause: (t) => events.push(['pause', t]),
      onEnded: () => events.push(['ended']),
    });

    await player.load({ mediaId: 'dQw4w9WgXcQ' }, 10);
    assert.equal(createdIframes.length, 1);
    assert.match(createdIframes[0].src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);

    player.setVolume(0.45);
    player.setRate(1.5);
    player.seek(33);
    await player.play();
    assert.equal(player.isPaused(), false);
    assert.equal(player.getDuration(), 240);

    ytInstance.time = 35;
    ytInstance.opts.events.onStateChange({ data: 1 });
    ytInstance.opts.events.onStateChange({ data: 2 });
    ytInstance.opts.events.onStateChange({ data: 0 });

    assert.deepEqual(events, [
      ['play', 35],
      ['pause', 35],
      ['ended'],
    ]);
    assert.deepEqual(ytInstance.calls, [
      ['setVolume', 45],
      ['setPlaybackRate', 1.5],
      ['seekTo', 33, true],
      ['playVideo'],
    ]);

    player.destroy();
    assert.equal(mountEl.children.length, 0);
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDocument;
  }
});

test('createVimeoPlayer usa protocolo postMessage e valida origem https://player.vimeo.com', async () => {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const listeners = new Map();
  const posted = [];
  const fakeContentWindow = {
    postMessage(msg, targetOrigin) {
      posted.push({ msg: JSON.parse(msg), targetOrigin });
    },
  };

  globalThis.window = {
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      listeners.get(ev)?.delete(fn);
    },
  };
  globalThis.document = {
    createElement(tag) {
      return {
        tagName: tag.toUpperCase(),
        style: {},
        contentWindow: fakeContentWindow,
        setAttribute() {},
      };
    },
  };

  try {
    const events = [];
    const mountEl = {
      children: [],
      replaceChildren(...nodes) { this.children = nodes; },
    };
    const player = createVimeoPlayer(mountEl, {
      onPlay: (t) => events.push(['play', t]),
      onPause: (t) => events.push(['pause', t]),
      onSeeked: (t) => events.push(['seeked', t]),
      onEnded: () => events.push(['ended']),
    });

    player.load({ mediaId: '76979871' }, 12);
    assert.equal(mountEl.children[0].src, 'https://player.vimeo.com/video/76979871?dnt=1&playsinline=1');

    const emitMsg = (origin, source, data) => {
      for (const fn of listeners.get('message') ?? []) {
        fn({ origin, source, data: JSON.stringify(data) });
      }
    };

    // Origem não confiável deve ser ignorada
    emitMsg('https://evil.example.com', fakeContentWindow, { event: 'play', data: { seconds: 99 } });
    assert.equal(events.length, 0);

    // Ready registra listeners e aplica startSec inicial
    emitMsg('https://player.vimeo.com', fakeContentWindow, { event: 'ready' });
    assert.ok(posted.some((p) => p.msg.method === 'addEventListener' && p.msg.value === 'play'));
    assert.ok(posted.some((p) => p.msg.method === 'setCurrentTime' && p.msg.value === 12));
    assert.ok(posted.every((p) => p.targetOrigin === 'https://player.vimeo.com'));

    await player.play();
    player.setVolume(0.7);
    player.setRate(1.25);
    player.seek(20);
    player.pause();

    assert.ok(posted.some((p) => p.msg.method === 'play'));
    assert.ok(posted.some((p) => p.msg.method === 'setVolume' && p.msg.value === 0.7));
    assert.ok(posted.some((p) => p.msg.method === 'setPlaybackRate' && p.msg.value === 1.25));
    assert.ok(posted.some((p) => p.msg.method === 'setCurrentTime' && p.msg.value === 20));
    assert.ok(posted.some((p) => p.msg.method === 'pause'));

    emitMsg('https://player.vimeo.com', fakeContentWindow, { event: 'play', data: { seconds: 20, duration: 100 } });
    emitMsg('https://player.vimeo.com', fakeContentWindow, { event: 'seeked', data: { seconds: 25 } });
    emitMsg('https://player.vimeo.com', fakeContentWindow, { event: 'pause', data: { seconds: 25 } });
    emitMsg('https://player.vimeo.com', fakeContentWindow, { event: 'ended' });

    assert.equal(player.getCurrentTime(), 25);
    assert.equal(player.getDuration(), 100);
    assert.equal(player.isPaused(), true);
    assert.deepEqual(events, [
      ['play', 20],
      ['seeked', 25],
      ['pause', 25],
      ['ended'],
    ]);

    player.destroy();
    assert.equal(listeners.get('message')?.size ?? 0, 0);
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDocument;
  }
});
