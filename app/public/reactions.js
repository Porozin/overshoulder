// Reações flutuantes estilo Rave sobre o palco de vídeo (LiveKit Text Streams)

export const REACTION_EMOJIS = Object.freeze(['🔥', '😂', '❤️', '😮', '👏', '💀']);

const VALID_EMOJIS = new Set(REACTION_EMOJIS);
const WINDOW_MS = 1000;
const FLOAT_LIFETIME_MS = 2300;
const REDUCED_FLOAT_LIFETIME_MS = 1200;
const MAX_ACTIVE_FLOATS = 32;
const MUTE_STORAGE_KEY = 'overshoulder:reactions-muted';
const STYLE_ID = 'os-reactions-style';

const REACTION_CSS = `
.os-reactions-bar {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.os-reaction-btn,
.os-reaction-mute {
  appearance: none;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(15, 23, 42, 0.65);
  color: inherit;
  border-radius: 999px;
  padding: 4px 8px;
  font-size: 16px;
  line-height: 1.2;
  cursor: pointer;
  transition: transform 0.12s ease, background-color 0.12s ease;
}
.os-reaction-btn:hover,
.os-reaction-mute:hover {
  transform: scale(1.12);
  background: rgba(30, 41, 59, 0.85);
}
.os-reaction-btn:active,
.os-reaction-mute:active {
  transform: scale(0.95);
}
.os-reaction-mute[aria-pressed="true"] {
  opacity: 0.65;
  border-color: rgba(248, 113, 113, 0.5);
}
.os-reaction-float {
  position: absolute;
  bottom: 16px;
  pointer-events: none;
  user-select: none;
  font-size: 28px;
  line-height: 1;
  z-index: 20;
  will-change: transform, opacity;
  animation: os-reaction-rise var(--os-dur, 2.2s) cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.os-reaction-float--reduced {
  animation: os-reaction-fade 1.1s ease-out forwards;
}
@keyframes os-reaction-rise {
  0% {
    opacity: 0;
    transform: translate3d(0, 8px, 0) scale(0.6);
  }
  15% {
    opacity: 1;
    transform: translate3d(calc(var(--os-drift, 0px) * 0.25), -24px, 0) scale(1.08);
  }
  80% {
    opacity: 0.9;
  }
  100% {
    opacity: 0;
    transform: translate3d(var(--os-drift, 0px), -190px, 0) scale(0.92);
  }
}
@keyframes os-reaction-fade {
  0% { opacity: 0; }
  20% { opacity: 1; }
  100% { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .os-reaction-float {
    animation: os-reaction-fade 1.1s ease-out forwards;
  }
}
`;

const getDefaultStorage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

const ensureStyles = (doc) => {
  if (!doc?.head || doc.getElementById?.(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = REACTION_CSS;
  doc.head.append(style);
};

const prefersReducedMotion = () => {
  try {
    return Boolean(globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
};

const readMutedPref = (storage) => {
  try {
    return storage?.getItem?.(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

const writeMutedPref = (storage, muted) => {
  try {
    storage?.setItem?.(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {}
};

/**
 * Cria um limitador de taxa por janela deslizante de 1 segundo.
 */
export const createReactionLimiter = ({ maxPerSec = 3, now = Date.now } = {}) => {
  const limit = Math.max(0, Math.floor(Number(maxPerSec) || 0));
  const timestamps = [];

  return {
    allow() {
      if (limit <= 0) return false;
      const current = now();
      while (timestamps.length > 0 && current - timestamps[0] >= WINDOW_MS) {
        timestamps.shift();
      }
      if (timestamps.length >= limit) return false;
      timestamps.push(current);
      return true;
    },
  };
};

/**
 * Monta barra de reações rápidas, controle de mudo e overlay flutuante sobre o vídeo.
 */
export const mountReactions = ({ container, barEl, room, storage = getDefaultStorage() } = {}) => {
  const doc = globalThis.document;
  ensureStyles(doc);

  const limiter = createReactionLimiter({ maxPerSec: 3 });
  const activeFloats = new Set();
  const activeTimers = new Set();
  const mountedNodes = [];
  const cleanups = [];
  let muted = readMutedPref(storage);
  let destroyed = false;

  if (container?.style && !container.style.position && typeof globalThis.getComputedStyle === 'function') {
    try {
      if (globalThis.getComputedStyle(container).position === 'static') {
        container.style.position = 'relative';
      }
    } catch {}
  }

  const removeFloat = (span, timerId) => {
    if (timerId !== undefined) {
      clearTimeout(timerId);
      activeTimers.delete(timerId);
    }
    if (activeFloats.has(span)) {
      activeFloats.delete(span);
      span.remove();
    }
  };

  const spawnFloat = (emoji) => {
    if (destroyed || muted || !container || !doc) return;
    if (!VALID_EMOJIS.has(emoji)) return;

    while (activeFloats.size >= MAX_ACTIVE_FLOATS) {
      const oldest = activeFloats.values().next().value;
      if (!oldest) break;
      removeFloat(oldest);
    }

    const reduced = prefersReducedMotion();
    const span = doc.createElement('span');
    span.className = reduced ? 'os-reaction-float os-reaction-float--reduced' : 'os-reaction-float';
    span.setAttribute('aria-hidden', 'true');
    span.textContent = emoji;

    const leftPct = 12 + Math.random() * 76;
    const driftPx = Math.round((Math.random() - 0.5) * 48);
    const durSec = (1.9 + Math.random() * 0.6).toFixed(2);
    span.style.left = `${leftPct.toFixed(1)}%`;
    span.style.setProperty?.('--os-drift', `${driftPx}px`);
    span.style.setProperty?.('--os-dur', `${durSec}s`);

    container.append(span);
    activeFloats.add(span);

    const lifetime = reduced ? REDUCED_FLOAT_LIFETIME_MS : FLOAT_LIFETIME_MS;
    const timerId = setTimeout(() => removeFloat(span, timerId), lifetime);
    activeTimers.add(timerId);

    span.addEventListener('animationend', () => removeFloat(span, timerId));
  };

  const sendReaction = async (emoji) => {
    if (destroyed || !VALID_EMOJIS.has(emoji)) return;
    if (!limiter.allow()) return;
    spawnFloat(emoji);
    try {
      await room?.localParticipant?.sendText?.(emoji, { topic: 'reaction' });
    } catch {}
  };

  if (barEl && doc) {
    for (const emoji of REACTION_EMOJIS) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'os-reaction-btn';
      btn.textContent = emoji;
      btn.setAttribute('aria-label', emoji);
      const onClick = () => { sendReaction(emoji); };
      btn.addEventListener('click', onClick);
      cleanups.push(() => btn.removeEventListener('click', onClick));
      barEl.append(btn);
      mountedNodes.push(btn);
    }

    const muteBtn = doc.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'os-reaction-mute';
    const syncMuteBtn = () => {
      muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      muteBtn.textContent = muted ? '🔕' : '🔔';
      muteBtn.title = muted ? 'Mostrar reações' : 'Silenciar reações';
      muteBtn.setAttribute('aria-label', muteBtn.title);
    };
    syncMuteBtn();

    const onToggleMute = () => {
      muted = !muted;
      writeMutedPref(storage, muted);
      syncMuteBtn();
      if (muted) {
        for (const span of [...activeFloats]) removeFloat(span);
      }
    };
    muteBtn.addEventListener('click', onToggleMute);
    cleanups.push(() => muteBtn.removeEventListener('click', onToggleMute));
    barEl.append(muteBtn);
    mountedNodes.push(muteBtn);
  }

  room?.registerTextStreamHandler?.('reaction', async (reader) => {
    if (destroyed) return;
    try {
      const raw = typeof reader?.readAll === 'function' ? await reader.readAll() : String(reader ?? '');
      if (destroyed) return;
      const emoji = raw.trim();
      if (!VALID_EMOJIS.has(emoji)) return;
      spawnFloat(emoji);
    } catch {}
  });

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      try {
        room?.unregisterTextStreamHandler?.('reaction');
      } catch {}
      for (const cleanup of cleanups) cleanup();
      cleanups.length = 0;
      for (const node of mountedNodes) node.remove();
      mountedNodes.length = 0;
      for (const timerId of activeTimers) clearTimeout(timerId);
      activeTimers.clear();
      for (const span of [...activeFloats]) {
        activeFloats.delete(span);
        span.remove();
      }
    },
  };
};
