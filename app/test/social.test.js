import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REACTION_EMOJIS,
  createReactionLimiter,
  mountReactions,
} from '../public/reactions.js';
import { createAudioDucker } from '../public/audio-ducking.js';

const createFakeTimers = () => {
  let nextId = 1;
  const tasks = new Map();
  return {
    setTimer(fn, ms) {
      const id = nextId++;
      tasks.set(id, { fn, ms });
      return id;
    },
    clearTimer(id) {
      tasks.delete(id);
    },
    flushAll() {
      for (const [id, task] of [...tasks.entries()]) {
        tasks.delete(id);
        task.fn();
      }
    },
    pendingCount() {
      return tasks.size;
    },
    lastDelay() {
      const entries = [...tasks.values()];
      return entries.length ? entries[entries.length - 1].ms : null;
    },
  };
};

const createFakeDom = () => {
  const createEl = (tag) => {
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      type: '',
      className: '',
      textContent: '',
      title: '',
      style: {
        position: 'relative',
        setProperty(k, v) { el.style[k] = v; },
      },
      children: [],
      parentNode: null,
      classList: {
        _set: new Set(),
        add(...cls) { cls.forEach((c) => this._set.add(c)); },
        contains(c) { return this._set.has(c); },
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      append(...nodes) {
        for (const node of nodes) {
          node.parentNode = el;
          el.children.push(node);
        }
      },
      remove() {
        if (!el.parentNode) return;
        const idx = el.parentNode.children.indexOf(el);
        if (idx >= 0) el.parentNode.children.splice(idx, 1);
        el.parentNode = null;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatch(type) {
        for (const fn of [...(listeners.get(type) ?? [])]) {
          fn({ type, currentTarget: el, target: el });
        }
      },
    };
    return el;
  };

  const head = createEl('head');
  const doc = {
    head,
    createElement: createEl,
    getElementById(id) {
      return head.children.find((c) => c.id === id) ?? null;
    },
  };
  return { doc, createEl };
};

test('REACTION_EMOJIS contém os 6 emojis esperados', () => {
  assert.deepEqual([...REACTION_EMOJIS], ['🔥', '😂', '❤️', '😮', '👏', '💀']);
});

test('createReactionLimiter permite 3 por segundo, bloqueia o 4º e reseta após 1000ms', () => {
  let nowMs = 10_000;
  const limiter = createReactionLimiter({ maxPerSec: 3, now: () => nowMs });

  assert.equal(limiter.allow(), true);
  nowMs += 200;
  assert.equal(limiter.allow(), true);
  nowMs += 200;
  assert.equal(limiter.allow(), true);

  // 4º dentro da janela de 1000ms deve ser bloqueado
  nowMs += 100; // 10_500
  assert.equal(limiter.allow(), false);

  // Ainda dentro de 1000ms do primeiro (10_000)
  nowMs = 10_999;
  assert.equal(limiter.allow(), false);

  // Exatamente 1000ms após o primeiro (11_000): libera 1 vaga (deslizante)
  nowMs = 11_000;
  assert.equal(limiter.allow(), true);
  assert.equal(limiter.allow(), false);

  // Após 1000ms desde todos os anteriores, reseta completamente
  nowMs = 12_500;
  assert.equal(limiter.allow(), true);
  assert.equal(limiter.allow(), true);
  assert.equal(limiter.allow(), true);
  assert.equal(limiter.allow(), false);
});

test('mountReactions envia emojis válidos com rate limit, valida entrada, respeita mudo e limpa no destroy', async () => {
  const { doc, createEl } = createFakeDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.document = doc;
  globalThis.window = { matchMedia: () => ({ matches: false }) };

  try {
    const container = createEl('div');
    const barEl = createEl('div');
    const sent = [];
    const handlers = new Map();
    const storeMap = new Map();
    const storage = {
      getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
      setItem: (k, v) => storeMap.set(k, String(v)),
    };
    const room = {
      localParticipant: {
        async sendText(text, opts) {
          sent.push({ text, opts });
        },
      },
      registerTextStreamHandler(topic, fn) {
        handlers.set(topic, fn);
      },
      unregisterTextStreamHandler(topic) {
        handlers.delete(topic);
      },
    };

    const mounted = mountReactions({ container, barEl, room, storage });
    const buttons = barEl.children.filter((c) => c.tagName === 'BUTTON');
    assert.equal(buttons.length, REACTION_EMOJIS.length + 1);

    // 4 cliques rápidos no primeiro emoji -> envia 3, bloqueia 4º
    const fireBtn = buttons[0];
    fireBtn.dispatch('click');
    fireBtn.dispatch('click');
    fireBtn.dispatch('click');
    fireBtn.dispatch('click');
    assert.equal(sent.length, 3);
    assert.deepEqual(sent[0], { text: '🔥', opts: { topic: 'reaction' } });
    assert.equal(container.children.length, 3);

    // Recebe reação válida e reação inválida pelo stream
    const streamHandler = handlers.get('reaction');
    assert.equal(typeof streamHandler, 'function');
    await streamHandler({ readAll: async () => '💀' }, { identity: 'p-1' });
    await streamHandler({ readAll: async () => '<script>xss</script>' }, { identity: 'p-2' });
    assert.equal(container.children.length, 4);
    assert.equal(container.children[3].textContent, '💀');

    // Ativa mudo: persiste, limpa reações ativas e não cria novo span ao receber reação
    const muteBtn = buttons[buttons.length - 1];
    muteBtn.dispatch('click');
    assert.equal(muteBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(storeMap.get('overshoulder:reactions-muted'), '1');
    assert.equal(container.children.length, 0);
    await streamHandler({ readAll: async () => '👏' }, { identity: 'p-3' });
    assert.equal(container.children.length, 0);

    // Desativa mudo e verifica respeito a prefers-reduced-motion
    muteBtn.dispatch('click');
    globalThis.window = { matchMedia: () => ({ matches: true }) };
    await streamHandler({ readAll: async () => '😮' }, { identity: 'p-4' });
    assert.equal(container.children.length, 1);
    assert.ok(container.children[0].className.includes('os-reaction-float--reduced'));

    // destroy limpa DOM e desregistra stream
    mounted.destroy();
    assert.equal(container.children.length, 0);
    assert.equal(barEl.children.length, 0);
    assert.equal(handlers.has('reaction'), false);
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test('createAudioDucker reduz volume ao detectar falante e restaura após releaseMs', () => {
  const timers = createFakeTimers();
  let volume = 0.8;
  const history = [];

  const ducker = createAudioDucker({
    getBaseVolume: () => 0.8,
    setVolume: (v) => {
      volume = v;
      history.push(v);
    },
    duckFactor: 0.4,
    releaseMs: 1000,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  assert.equal(ducker.isEnabled(), true);

  ducker.onSpeakersChanged(1);
  assert.equal(volume, 0.32);
  assert.equal(timers.pendingCount(), 0);

  // Silêncio inicia temporizador de release sem restaurar imediatamente
  ducker.onSpeakersChanged(0);
  assert.equal(volume, 0.32);
  assert.equal(timers.pendingCount(), 1);
  assert.equal(timers.lastDelay(), 1000);

  // Após releaseMs, restaura para o volume base
  timers.flushAll();
  assert.equal(volume, 0.8);
  assert.deepEqual(history, [0.32, 0.8]);
});

test('createAudioDucker cancela restauração se alguém voltar a falar antes de releaseMs', () => {
  const timers = createFakeTimers();
  let volume = 1;

  const ducker = createAudioDucker({
    getBaseVolume: () => 1,
    setVolume: (v) => { volume = v; },
    duckFactor: 0.4,
    releaseMs: 1000,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  ducker.onSpeakersChanged(1);
  assert.equal(volume, 0.4);

  ducker.onSpeakersChanged(0);
  assert.equal(timers.pendingCount(), 1);

  // Falante retoma antes do timeout expirar
  ducker.onSpeakersChanged(2);
  assert.equal(timers.pendingCount(), 0);
  assert.equal(volume, 0.4);

  timers.flushAll();
  assert.equal(volume, 0.4);
});

test('createAudioDucker restaura imediatamente ao desabilitar e reaplica ao reabilitar', () => {
  const timers = createFakeTimers();
  let volume = 0.5;

  const ducker = createAudioDucker({
    getBaseVolume: () => 0.5,
    setVolume: (v) => { volume = v; },
    duckFactor: 0.4,
    releaseMs: 1000,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  ducker.onSpeakersChanged(1);
  assert.equal(volume, 0.2);

  // Mesmo durante a contagem de release, desabilitar restaura na hora e cancela timer
  ducker.onSpeakersChanged(0);
  assert.equal(timers.pendingCount(), 1);

  ducker.setEnabled(false);
  assert.equal(ducker.isEnabled(), false);
  assert.equal(timers.pendingCount(), 0);
  assert.equal(volume, 0.5);

  // Com ducking desabilitado, novos falantes não reduzem o volume
  ducker.onSpeakersChanged(1);
  assert.equal(volume, 0.5);

  // Ao reabilitar com falante ativo, volta a reduzir
  ducker.setEnabled(true);
  assert.equal(volume, 0.2);

  // setBaseVolume ajusta mantendo proporção enquanto reduzido e valor cheio no destroy
  ducker.setBaseVolume(1);
  assert.equal(volume, 0.4);

  ducker.destroy();
  assert.equal(volume, 1);
});
