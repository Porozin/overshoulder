import { calibrateClock, decideSyncCorrection, projectPosition } from '/static/sync-engine.js';
import { createHtml5Player } from '/static/players/html5.js';
import { api } from '/static/ui.js';
import { t } from '/static/i18n.js';

const DRIFT_INTERVAL_MS = 2000;

export const mountWatchParty = ({ room, token, isHost, toast, elements }) => {
  const {
    container,
    videoEl,
    urlInput,
    loadBtn,
    queueBtn,
    nextBtn,
    controlSelect,
    statusEl,
    titleEl,
    queueList,
    unlockBtn,
  } = elements;

  container.hidden = false;

  let clockOffset = 0;
  let lastSeq = 0;
  let snapshot = null;
  let isApplyingRemote = false;
  let syncGuardTimer = null;
  let driftTimer = null;

  const getServerNow = () => Date.now() + clockOffset;

  const canControl = () => isHost || snapshot?.controlMode === 'everyone';

  const withRemoteGuard = (fn) => {
    isApplyingRemote = true;
    clearTimeout(syncGuardTimer);
    try {
      return fn();
    } finally {
      syncGuardTimer = setTimeout(() => { isApplyingRemote = false; }, 350);
    }
  };

  const broadcastSnapshot = async (nextSnap) => {
    try {
      await room.localParticipant.sendText(JSON.stringify(nextSnap), { topic: 'watchparty' });
    } catch {}
  };

  const dispatchAction = async (action, payload = {}) => {
    try {
      const nextSnap = await api('/api/rooms/watchparty/action', { token, action, payload });
      applySnapshot(nextSnap);
      await broadcastSnapshot(nextSnap);
      return true;
    } catch (err) {
      toast?.(err.message);
      return false;
    }
  };

  const player = createHtml5Player(videoEl, {
    onPlay: (sec) => {
      if (isApplyingRemote || !canControl()) return;
      dispatchAction('play', { positionSec: sec });
    },
    onPause: (sec) => {
      if (isApplyingRemote || !canControl()) return;
      dispatchAction('pause', { positionSec: sec });
    },
    onSeeked: (sec) => {
      if (isApplyingRemote || !canControl()) return;
      dispatchAction('seek', { positionSec: sec });
    },
    onEnded: () => {
      if (isApplyingRemote || !isHost) return;
      if (snapshot?.queue?.length > 0) dispatchAction('next', {});
    },
    onAutoplayBlocked: () => {
      if (unlockBtn) unlockBtn.hidden = false;
    },
  });

  const renderQueue = () => {
    if (!queueList) return;
    queueList.innerHTML = '';
    const items = snapshot?.queue ?? [];
    for (const item of items) {
      const li = document.createElement('li');
      li.className = 'wp-queue-item';
      const span = document.createElement('span');
      span.textContent = item.title;
      li.append(span);
      if (canControl()) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'wp-queue-rm';
        rm.textContent = '×';
        rm.title = t('Remover da fila');
        rm.addEventListener('click', () => dispatchAction('queueRemove', { itemId: item.id }));
        li.append(rm);
      }
      queueList.append(li);
    }
  };

  const isPlayableProvider = (provider) => provider === 'html5' || provider === 'bridge';

  const resolvePlaybackUrl = (current) => {
    if (!current) return null;
    if (current.provider === 'bridge') {
      const sourceId = current.mediaId;
      const item = current.bridgeItem || current.url.slice(`bridge://${sourceId}/`.length);
      return `${location.origin}/api/bridge/stream?token=${encodeURIComponent(token)}&sourceId=${encodeURIComponent(sourceId)}&item=${encodeURIComponent(item)}`;
    }
    return current.url;
  };

  const renderControls = () => {
    const editable = canControl();
    if (urlInput) urlInput.disabled = !editable;
    if (loadBtn) loadBtn.disabled = !editable;
    if (queueBtn) queueBtn.disabled = !editable;
    if (nextBtn) nextBtn.disabled = !editable || !(snapshot?.queue?.length > 0);
    if (controlSelect) {
      controlSelect.hidden = !isHost;
      if (snapshot?.controlMode) controlSelect.value = snapshot.controlMode;
    }
    if (titleEl) {
      titleEl.textContent = snapshot?.current?.title || t('Cole um link de vídeo MP4 ou WebM para assistir juntos');
    }
    if (statusEl) {
      if (!snapshot?.current) {
        statusEl.textContent = t('Aguardando vídeo');
      } else if (snapshot.current.provider === 'external') {
        statusEl.textContent = t('Navegador Desktop sincronizado');
      } else if (!isPlayableProvider(snapshot.current.provider)) {
        statusEl.textContent = t('Provedor em breve (use MP4/WebM por enquanto)');
      } else {
        statusEl.textContent = snapshot.playback.state === 'playing' ? t('Sincronizado · Tocando') : t('Sincronizado · Pausado');
      }
    }
    renderQueue();
  };

  const isSafeMediaUrl = (url) => {
    if (typeof url !== 'string') return false;
    try {
      const u = new URL(url);
      return u.protocol === 'https:' || u.protocol === 'bridge:' || (u.protocol === 'http:' && location.protocol === 'http:');
    } catch {
      return false;
    }
  };

  const applySnapshot = (nextSnap) => {
    if (!nextSnap?.playback) return;
    if (nextSnap.playback.seq <= lastSeq) return;
    if (nextSnap.current?.url && !isSafeMediaUrl(nextSnap.current.url)) return;
    lastSeq = nextSnap.playback.seq;

    const prevUrl = snapshot?.current?.url ?? null;
    snapshot = nextSnap;
    renderControls();
    window.postMessage({ source: 'overshoulder-room', type: 'watchparty-snapshot', payload: snapshot }, '*');

    const current = snapshot.current;
    if (!current || !isPlayableProvider(current.provider)) {
      withRemoteGuard(() => player.load(null));
      return;
    }

    const resolvedUrl = resolvePlaybackUrl(current);
    const expectedSec = projectPosition(snapshot.playback, getServerNow());
    withRemoteGuard(() => {
      if (prevUrl !== current.url) {
        player.load({ ...current, url: resolvedUrl }, expectedSec);
      } else {
        const correction = decideSyncCorrection(
          player.getCurrentTime(),
          expectedSec,
          snapshot.playback.state === 'playing',
          snapshot.playback.rate,
        );
        if (correction.type === 'seek') player.seek(correction.targetSec);
        player.setRate(correction.rate);
      }

      if (snapshot.playback.state === 'playing') {
        player.play().then((ok) => {
          if (ok && unlockBtn) unlockBtn.hidden = true;
        });
      } else {
        player.pause();
      }
    });
  };

  // Ponte bidirecional com o App Desktop (navegador interno Netflix/MUBI/YouTube/Jellyfin)
  const onDesktopMessage = (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.source !== 'overshoulder-desktop' || msg.type !== 'video-event') return;
    if (!canControl() || isApplyingRemote) return;
    const p = msg.payload ?? {};
    if (!snapshot?.current || (p.url && snapshot.current.provider === 'external' && snapshot.current.url !== p.url)) {
      if (p.url) {
        dispatchAction('load', {
          external: true,
          url: p.url,
          title: p.title || p.url,
          positionSec: p.currentTime || 0,
          autoplay: !p.paused,
        });
        return;
      }
    }
    if (p.event === 'play') dispatchAction('play', { positionSec: p.currentTime });
    else if (p.event === 'pause') dispatchAction('pause', { positionSec: p.currentTime });
    else if (p.event === 'seeked') dispatchAction('seek', { positionSec: p.currentTime });
    else if (p.event === 'ratechange') dispatchAction('rate', { rate: p.rate });
  };
  window.addEventListener('message', onDesktopMessage);

  // Escuta eventos instantâneos via LiveKit Text Streams (valida remetente contra controlMode)
  room.registerTextStreamHandler('watchparty', async (reader, info) => {
    try {
      const senderIsHost = Boolean(info?.identity?.startsWith('h-'));
      if (!senderIsHost && snapshot?.controlMode !== 'everyone') return;
      const raw = await reader.readAll();
      const parsed = JSON.parse(raw);
      applySnapshot(parsed);
    } catch {}
  });

  // Loop periódico de correção suave de drift
  driftTimer = setInterval(() => {
    if (!snapshot?.current || !isPlayableProvider(snapshot.current.provider)) return;
    if (isApplyingRemote || (unlockBtn && !unlockBtn.hidden)) return;
    const expectedSec = projectPosition(snapshot.playback, getServerNow());
    const correction = decideSyncCorrection(
      player.getCurrentTime(),
      expectedSec,
      snapshot.playback.state === 'playing',
      snapshot.playback.rate,
    );
    if (correction.type === 'none') {
      player.setRate(snapshot.playback.rate);
      return;
    }
    withRemoteGuard(() => {
      if (correction.type === 'seek') player.seek(correction.targetSec);
      player.setRate(correction.rate);
    });
  }, DRIFT_INTERVAL_MS);

  // Eventos de UI
  loadBtn?.addEventListener('click', async () => {
    const url = urlInput?.value.trim();
    if (!url) return;
    if (await dispatchAction('load', { url, autoplay: true })) urlInput.value = '';
  });

  queueBtn?.addEventListener('click', async () => {
    const url = urlInput?.value.trim();
    if (!url) return;
    if (await dispatchAction('queueAdd', { url })) urlInput.value = '';
  });

  nextBtn?.addEventListener('click', () => dispatchAction('next', {}));

  controlSelect?.addEventListener('change', () => {
    if (!isHost) return;
    dispatchAction('controlMode', { controlMode: controlSelect.value });
  });

  unlockBtn?.addEventListener('click', async () => {
    if (!snapshot?.playback) return;
    const expectedSec = projectPosition(snapshot.playback, getServerNow());
    withRemoteGuard(() => {
      player.seek(expectedSec);
      player.play().then((ok) => {
        if (ok) unlockBtn.hidden = true;
      });
    });
  });

  // Inicialização assíncrona: calibra relógio e busca estado autoritativo
  (async () => {
    clockOffset = await calibrateClock(async () => {
      const res = await fetch('/api/time');
      const data = await res.json();
      return data.serverTime;
    });
    try {
      const initial = await api('/api/rooms/watchparty/state', { token });
      applySnapshot(initial);
    } catch {}
  })();

  return {
    loadMedia: (url, title) => dispatchAction('load', { url, title, autoplay: true }),
    queueMedia: (url, title) => dispatchAction('queueAdd', { url, title }),
    destroy() {
      window.removeEventListener('message', onDesktopMessage);
      clearInterval(driftTimer);
      clearTimeout(syncGuardTimer);
      player.destroy();
    },
  };
};
