# Referência Técnica — Watch Party (Milestone 1)

Uma entrada por exportação pública e endpoint HTTP. Para o porquê de cada conceito, consulte [ARQUITETURA.md](ARQUITETURA.md) e [GLOSSARY.md](GLOSSARY.md).

---

## Módulo Backend: `app/watchparty.js`

### `createWatchPartyState({ controlMode, now })`
Cria o estado inicial de uma sala `watchparty` (`mode: 'player'`, `controlMode: 'host' | 'everyone'`, `current: null`, `playback.seq: 1`, `queue: []`).

### `parseMediaUrl(rawUrl, { allowHttpLocal })`
Valida estritamente a URL de mídia e detecta o provedor (`html5`, `youtube`, `hls`, `vimeo`). Rejeita esquemas inseguros (`javascript:`, `data:`, `file:`), credenciais embutidas e HTTP fora de rede local quando `allowHttpLocal` é falso.

### `getWatchPartySnapshot(state, now)`
Retorna uma projeção pura do estado no instante `now`, avançando `playback.positionSec` proporcionalmente a `(now - updatedAt) * rate` quando `state === 'playing'`.

### `applyWatchPartyAction(state, { action, isHost, actorId, actorName, payload, now, allowHttpLocal })`
Aplica uma mutação validada ao estado (`load`, `play`, `pause`, `seek`, `rate`, `mode`, `controlMode`, `queueAdd`, `queueRemove`, `next`), aplicando regras de permissão (`host` vs `everyone`) e incrementando `seq`. Retorna `{ ok: true, snapshot }` ou `{ ok: false, status, error }`.

---

## Endpoints HTTP (`app/server.js`)

### `GET /api/time`
Retorna `{ serverTime: number }` para calibração de `clockOffset` nos clientes.

### `POST /api/rooms/watchparty/state`
- **Autenticação:** `body.token` (JWT LiveKit validado via `participantFromToken`).
- **Retorno:** `WatchPartySnapshot` atual da sala.

### `POST /api/rooms/watchparty/action`
- **Autenticação:** `body.token` (JWT LiveKit; `isHost` derivado de `identity.startsWith('h-')`).
- **Rate limit:** 60 ações/minuto por IP + identidade.
- **Corpo:** `{ token, action, payload }`.
- **Retorno:** novo `WatchPartySnapshot` atualizado (ou `400`/`403`/`429`).

---

## Módulo Frontend: `app/public/sync-engine.js`

### `computeClockOffset(samples)`
Recebe `[{ t0, t1, serverTime }]`, seleciona a amostra com menor RTT e devolve `serverTime - (t0 + rtt / 2)`.

### `projectPosition(playback, serverNow)`
Calcula a posição esperada em segundos do vídeo no instante `serverNow`.

### `decideSyncCorrection(localSec, expectedSec, isPlaying, baseRate)`
Retorna:
- `{ type: 'none', rate: baseRate }` se `|drift| < 0.25s`;
- `{ type: 'rate', rate }` (`±5%`) se tocando e `0.25s <= |drift| < 1.2s`;
- `{ type: 'seek', targetSec, rate: baseRate }` se pausado ou `|drift| >= 1.2s`.

### `calibrateClock(fetchTime, rounds = 3)`
Executa `rounds` amostras contra `/api/time` e retorna o `clockOffset` calculado.

---

## Módulos Frontend: `app/public/watchparty.js` e `app/public/players/html5.js`

### `mountWatchParty({ room, token, isHost, toast, elements })`
Orquestra o palco `#wp-stage`, calibra relógio, busca o snapshot inicial, escuta o LiveKit Text Stream `topic: 'watchparty'`, protege contra eco de eventos locais e executa a checagem periódica de drift a cada 2 segundos.

### `createHtml5Player(videoEl, callbacks)`
Adaptador `<video>` nativo para vídeos diretos MP4/WebM/OGG com recuperação de bloqueio de autoplay (`onAutoplayBlocked`).
