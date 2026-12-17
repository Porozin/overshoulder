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

## Módulos Frontend: Players, Reações e Audio Ducking
- `app/public/players/html5.js` — `createHtml5Player(videoEl, callbacks)` (MP4, WebM, OGG, Media Bridge).
- `app/public/players/youtube.js` — `buildYouTubeEmbedUrl` e `createYouTubePlayer` (`youtube-nocookie.com` IFrame API).
- `app/public/players/vimeo.js` — `buildVimeoEmbedUrl` e `createVimeoPlayer` (protocolo `postMessage`, sem SDK externo).
- `app/public/players/hls.js` — `supportsNativeHls` e `createHlsPlayer` (HLS nativo Safari/iOS + lazy `/vendor/hls.mjs`).
- `app/public/reactions.js` — `REACTION_EMOJIS`, `createReactionLimiter`, `mountReactions` (reações flutuantes via `topic: 'reaction'`).
- `app/public/audio-ducking.js` — `createAudioDucker` (reduz volume do vídeo suavemente quando alguém fala no LiveKit).

## Conectores Media Bridge (`app/connectors/` + `app/media-bridge.js`)
- `app/connectors/plex.js` — `browsePlex`, `resolvePlexStream` (`X-Plex-Token`, validação `/library/parts/` e anti-SSRF).
- `app/connectors/ftp.js` — `browseFtp`, `openFtpStream`, `parseFtpList`, `parsePasvResponse`, `sanitizeFtpPath` (FTP passivo em Node puro com suporte a `REST` / `Range`).

---

## Módulo Backend: `app/media-bridge.js` (Jellyfin, Nextcloud/WebDAV, HTTP)

### `createMediaBridge({ fetchImpl })`
Gerencia fontes de mídia autenticadas **somente no servidor** (sem nunca expor API keys ou senhas aos espectadores):
- `registerSource({ ownerId, kind, label, baseUrl, token, username, password })`
- `listSources(ownerId)` / `removeSource(sourceId, ownerId)`
- `browse(sourceId, ownerId, { path, parentId })`
- `resolveStreamRequest(sourceId, itemPathOrId)` (com proteção contra Path Traversal `..`)

### Endpoints Media Bridge (`app/server.js`)
- `GET /api/bridge/sources` — Lista fontes do usuário logado (sem credenciais).
- `POST /api/bridge/sources` — Registra nova fonte Jellyfin / Nextcloud WebDAV / HTTP.
- `POST /api/bridge/sources/delete` — Remove uma fonte.
- `POST /api/bridge/browse` — Navega pastas/filmes da fonte.
- `GET /api/bridge/stream?token=...&sourceId=...&item=...` — Proxy HTTP Range (`206 Partial Content`) validado pelo token da sala LiveKit para Android, iOS, Linux e Windows.
- **URI compartilhada sem token (`bridge://<sourceId>/<item>`):** armazenada no estado da Watch Party; cada espectador resolve localmente com o **próprio** token LiveKit, impedindo vazamento do token do anfitrião ou das credenciais do Jellyfin/Nextcloud.
- **Interface:** `app/public/bridge-ui.js` (`mountBridgeExplorer`) acessível pelo botão **Minha Mídia** dentro da sala `watchparty`.

---

## Módulo Backend: `app/headscale.js` (Rede Mesh Privada)

### `createHeadscaleManager({ apiUrl, apiKey, publicUrl, defaultUser, fetchImpl, now })`
Integra o servidor [Headscale](https://github.com/juanfont/headscale) embutido (`docker-compose.headscale.yml`):
- `listNodes()` — Lista dispositivos conectados na malha WireGuard.
- `createInviteKey({ ttlHours, reusable })` — Gera `preauthkey` + comandos prontos para Linux, Windows, macOS, Android e iOS.
- `submitAccessRequest({ name, device, note })` / `approveAccessRequest(id)` / `rejectAccessRequest(id)` / `pollAccessRequest(id, secret)` — Fluxo completo de solicitação e aprovação.

### Endpoints Headscale (`app/server.js`)
- `GET /api/admin/mesh/status` — Dispositivos conectados e solicitações pendentes (admin).
- `POST /api/admin/mesh/invites` — Gera link/chave de convite (admin).
- `POST /api/admin/mesh/requests/decide` — Aceita ou recusa solicitação externa (admin).
- `POST /api/mesh/request` — Convidado solicita entrada na rede mesh (com rate-limit).
- `POST /api/mesh/poll` — Convidado consulta aprovação usando `requestId + secret`.
- **Páginas UI:** `/mesh` (`app/public/mesh.html` + `mesh.js`) para convidados solicitarem acesso e receberem a chave automaticamente ao serem aprovados; aba **Rede Mesh** em `/admin` (`admin.html` + `admin.js`) para aprovar/recusar, gerar convites e ver dispositivos online.
