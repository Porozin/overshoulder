# Arquitetura Técnica — Watch Party no Overshoulder

Este documento detalha como os recursos de Watch Party (estilo Rave) se integram à arquitetura atual do **Overshoulder** sem quebrar nenhum recurso existente nem dificultar futuros merges com o `upstream`.

---

## 1. Visão Geral da Arquitetura Existente

O Overshoulder roda em container único com três componentes gerenciados por `app/supervisor.js`:
- **Caddy:** HTTPS automático / proxy reverso.
- **LiveKit SFU:** WebRTC (vídeo de tela, webcam, microfone) e **Text Streams** (`topic: 'chat'`, `topic: 'highlight'`).
- **App Node (`app/server.js`):** HTTP puro (ESM, sem Express), gerenciamento de contas, salas em memória (`liveRooms`), tokens LiveKit e arquivos estáticos (`app/public/`).

---

## 2. Extensão do Modelo de Sala (`app/server.js`)

### 2.1 Novo Tipo de Sala
Em `app/server.js`:
```js
const ROOM_TYPES = ['together', 'live', 'watchparty'];
```

Cada objeto de sala em `liveRooms` ganha um campo opcional `watchParty` (ativo quando `type === 'watchparty'`, ou ativável sob demanda):

```js
watchParty: {
  mode: 'player',           // 'player' | 'screen' (alternância híbrida)
  controlMode: 'host',      // 'host' | 'everyone'
  current: {
    id: 'item-uuid',
    provider: 'youtube',    // 'youtube' | 'html5' | 'hls' | 'vimeo'
    url: 'https://www.youtube.com/watch?v=...',
    mediaId: 'dQw4w9WgXcQ', // normalizado por provedor
    title: 'Título do vídeo',
    addedBy: 'Anfitrião',
  }, // ou null se nada carregado
  playback: {
    state: 'paused',        // 'playing' | 'paused'
    positionSec: 0,         // posição no instante updatedAt
    rate: 1.0,              // 0.5 a 2.0
    updatedAt: 1765936000000, // Date.now() do servidor
    seq: 1,                 // contador monotônico anti-out-of-order
  },
  queue: [
    // { id, provider, url, mediaId, title, addedBy }
  ],
  skipVotes: new Set(),     // identidades que votaram para pular
}
```

### 2.2 Cálculo da Posição Atual (Server-Anchored Clock)
Quando um novo participante entra na sala ou solicita resync, o servidor (ou o cliente com offset calibrado) calcula a posição real:

```text
Se state === 'playing':
  expectedPosition = positionSec + ((now - updatedAt) / 1000) * rate
Senão:
  expectedPosition = positionSec
```

---

## 3. Protocolo de Sincronização em Tempo Real

### 3.1 Transporte Duplo (Confiabilidade + Baixa Latência)
1. **HTTP REST (`app/server.js`) — Fonte da Verdade:**
   - `GET /api/rooms/:id/watchparty` — Retorna o estado completo + `serverTime: Date.now()` para calibração inicial do relógio do cliente.
   - `POST /api/rooms/:id/watchparty/control` — Ações de playback (`play`, `pause`, `seek`, `rate`, `mode`). Valida permissão (`isHost` ou `controlMode === 'everyone'`), atualiza `seq++` e `updatedAt = Date.now()`.
   - `POST /api/rooms/:id/watchparty/queue` — Adiciona mídia validada à fila (ou inicia imediatamente se a fila estiver vazia).
   - `DELETE /api/rooms/:id/watchparty/queue/:itemId` — Remove item da fila.
   - `POST /api/rooms/:id/watchparty/next` — Avança para o próximo vídeo (anfitrião ou maioria em `skipVotes`).

2. **LiveKit Text Streams (`topic: 'watchparty'` e `topic: 'reaction'`) — Broadcast Instantâneo:**
   - Aproveita a infraestrutura já usada em `room.js` (`registerTextStreamHandler` / `sendText`).
   - Quando o controlador executa uma ação validada pelo servidor, o payload JSON com `{ seq, action, playback, current, queue }` é propagado em milissegundos para todos os participantes da sala.
   - Reações flutuantes usam `topic: 'reaction'` com rate-limit no cliente (ex.: máximo 3 reações/segundo por usuário) sem persistência no servidor.

### 3.2 Calibração de Relógio e Correção de Drift (`app/public/sync-engine.js`)
Para evitar que diferenças de relógio entre dispositivos causem dessincronização:
- Ao entrar na sala, o cliente faz 3 pings leves (`GET /api/time` ou headers do `/watchparty`) calculando `clockOffset = serverTime - (t0 + rtt/2)`.
- A cada `2s`, um loop de verificação compara `player.getCurrentTime()` com `expectedPosition`:
  - `|drift| < 0.25s`: não faz nada (zona morta).
  - `0.25s <= |drift| < 1.2s`: ajusta temporariamente `playbackRate` (`1.05x` ou `0.95x`) por 1–2 segundos para convergir suavemente sem travar o áudio.
  - `|drift| >= 1.2s`: executa `seek(expectedPosition)` direto.
- **Proteção contra eco (loop de eventos):** enquanto o motor aplica uma correção programática (`isApplyingRemoteSync = true`), eventos nativos `onPlay`/`onPause`/`onSeeked` do player local são ignorados e não reenviados à sala.

---

## 4. Arquitetura Modular do Frontend (`app/public/`)

Mantendo a filosofia zero-build ESM do Overshoulder, criaremos módulos pequenos e desacoplados:

```text
app/public/
├── watchparty.js          # Orquestrador da UI de Watch Party (fila, barra de controles, modo híbrido)
├── sync-engine.js         # Cálculo de clockOffset, drift correction e state machine de sync
├── reactions.js           # Overlay de reações flutuantes (canvas/DOM leve)
└── players/
    ├── base.js            # Interface comum: load(), play(), pause(), seek(), getTime(), setRate(), destroy()
    ├── html5.js           # Adaptador <video> para MP4 / WebM / OGG
    ├── youtube.js         # Adaptador YouTube IFrame Player API
    └── hls.js             # Adaptador HLS (.m3u8)
```

### Interface Unificada de Player (`players/base.js`)
Todos os adaptadores implementam o mesmo contrato, permitindo adicionar novos provedores (Vimeo, Twitch, áudio) sem mexer no motor de sincronização:

```js
// Contrato esperado de qualquer player
{
  load(media, startSec),
  play(),
  pause(),
  seek(sec),
  setRate(rate),
  setVolume(vol),
  getCurrentTime(),
  getDuration(),
  isPaused(),
  destroy(),
}
```

---

## 5. Modo Híbrido (Player Sincronizado ↔ Screen Share)

Na tela da sala (`app/public/room.html` e `room.js`):
- O palco principal (`.stage`) pode exibir:
  - **Camada Player (`#wp-stage`)**: visível quando `watchParty.mode === 'player'`.
  - **Camada WebRTC (`#video` / `#pip`)**: visível quando `watchParty.mode === 'screen'` ou quando alguém inicia um compartilhamento de tela.
- Ao iniciar um compartilhamento de tela em uma sala `watchparty`:
  - O player sincronizado é pausado automaticamente (evitando áudio duplicado) e a sala entra em `mode: 'screen'`.
  - Ao encerrar a transmissão de tela, o anfitrião pode retomar o player sincronizado exatamente de onde parou.
- **Voz e Chat** permanecem contínuos durante toda a transição!

---

## 6. Segurança, Privacidade e Testes

Seguindo rigorosamente as diretrizes do `CLAUDE.md`:

1. **Validação Estrita de URLs (Anti-XSS / Anti-SSRF):**
   - Aceitar apenas protocolos `https:` (e `http:` somente em `localhost`/LAN se habilitado).
   - Bloquear `javascript:`, `data:`, `file:`, IPs privados/loopback se houver qualquer fetch de metadados no servidor.
   - Sanitizar títulos exibidos usando sempre `textContent` (nunca `innerHTML`).
2. **CSP (Content-Security-Policy):**
   - Atualizar cabeçalhos CSP no `server.js` / Caddy apenas para os domínios estritamente necessários quando embeds estiverem ativos (ex.: `https://www.youtube-nocookie.com`).
3. **Permissões e Rate Limiting:**
   - Controle de playback/fila respeita `controlMode` (`host` vs `everyone`).
   - Limite de requisições por IP/participante para evitar flood de `seek` ou spam na fila (máximo de itens na fila configurável, padrão 50).
4. **Cobertura de Testes:**
   - `app/test/watchparty.test.js` — testes de API, fila, permissões e cálculo de estado.
   - `app/test/security.test.js` — testes de URLs maliciosas, bypass de permissão e rate limit.
   - `app/test/browser.test.js` — teste Playwright com 2 abas verificando sincronização real de um vídeo fixture local (`app/test/fixtures/fragmented.mp4` já existe no repositório!).
