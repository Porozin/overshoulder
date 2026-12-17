# Planejamento de Produto — Overshoulder Watch Party (Estilo Rave)

## 1. Visão e Objetivo

Transformar o **Overshoulder** em uma plataforma self-hosted completa de **Watch Party híbrida** inspirada no [Rave](https://rave.io/pt), permitindo que grupos de amigos ou comunidades assistam a vídeos, filmes, lives e músicas juntos em tempo real — **com ou sem compartilhamento de tela**.

### Por que um modo híbrido?
- **Sem compartilhamento de tela (Sync Player):** cada espectador reproduz o vídeo diretamente da fonte original (YouTube, Vimeo, links MP4/WebM/HLS, arquivos locais/nuvem), enquanto o servidor sincroniza apenas comandos leves (`play`, `pause`, `seek`, `rate`, fila). Isso garante **qualidade máxima (até 4K)**, **consumo quase zero de banda no servidor** e **funciona perfeitamente no celular (PWA)**.
- **Com compartilhamento de tela (LiveKit SFU):** quando o conteúdo exige login individual ou proteção DRM (Netflix, Disney+, Max, jogos, navegador), o anfitrião ou participante autorizado ativa o compartilhamento de tela de baixa latência já nativo do Overshoulder — tudo dentro da mesma sala, sem trocar de link.

---

## 2. Comparativo: Overshoulder Original vs. Rave vs. Nosso Fork

| Recurso | Overshoulder (Upstream) | Rave (rave.io) | Nosso Fork (Overshoulder Watch Party) |
|---|---|---|---|
| Compartilhamento de tela (WebRTC) | Sim (LiveKit SFU + E2EE) | Não | **Sim (herdado + modo híbrido)** |
| Player sincronizado sem screen share | Não | Sim | **Sim (YouTube, HTML5/HLS, Vimeo, Drive)** |
| Voz em tempo real | Sim (LiveKit) | Sim | **Sim (LiveKit, sempre ativo na sala)** |
| Chat de texto + emojis | Sim | Sim | **Sim (+ reações flutuantes estilo Rave)** |
| Fila de vídeos (Playlist / Queue) | Não | Sim | **Sim (host-only ou colaborativa)** |
| Salas privadas com convite/senha | Sim | Sim | **Sim (herdado)** |
| Descoberta de salas públicas (Lobby) | Não | Sim | **Sim (opcional, configurável no `/admin`)** |
| Self-hosted / Privacidade | Sim (Docker único) | Não (proprietário) | **Sim (Docker único, 100% self-hosted)** |
| Suporte Mobile | PWA (assistir/câmera) | App nativo | **PWA otimizado para Watch Party** |

---

## 3. Escopo de Fontes de Mídia e Realidade Técnica (DRM)

Para evitar expectativas irrealistas no desenvolvimento, as fontes de mídia são divididas em três níveis:

### Nível 1 — Suporte Nativo Direto (MVP)
- **YouTube** (via YouTube IFrame Player API, com sincronização completa de tempo, estado e qualidade).
- **Vídeos Diretos HTML5** (`MP4`, `WebM`, `OGG` via URL HTTPS).
- **Streams HLS** (`.m3u8` via `hls.js` ou nativo no Safari/iOS).

### Nível 2 — Nuvem e Plataformas Abertas (Fase 2)
- **Vimeo / Twitch / Dailymotion** (players embarcáveis com API de controle).
- **Mídia Self-Hosted / Upload temporário ou Google Drive** (links diretos/proxy autenticado opcional para vídeos pessoais).
- **Áudio / Música sincronizada** (sessões de música com fila colaborativa, estilo RaveDJ/Listening Party).

### Nível 3 — Plataformas com DRM (Netflix, Disney+, Prime Video, Max)
- Navegadores web não permitem embutir players protegidos por Widevine/FairPlay DRM dentro de um `<iframe>` de terceiros por política de segurança (CSP / `X-Frame-Options` / EME).
- **Estratégia do fork:**
  1. **Modo Screen Share Integrado (já funciona!):** botão rápido *"Transmitir tela (Netflix/App)"* dentro da sala de Watch Party, mantendo o chat, voz e reações no mesmo layout.
  2. *(Futuro / Fase 4)* **Extensão de Navegador opcional** para sincronizar play/pause/seek diretamente na aba oficial de cada usuário (similar ao Teleparty), conectada à mesma sala do Overshoulder.

---

## 4. Personas e Fluxos Principais

1. **Anfitrião (Host):** cria uma sala no modo **"Assistir juntos"**, cola um link do YouTube ou MP4, envia o link da sala para os amigos e controla a reprodução (ou libera controle colaborativo).
2. **Participante (Viewer):** abre o link no PC ou celular (sem precisar de conta), entra automaticamente no tempo exato do vídeo atual, conversa por voz ou chat e sugere vídeos na fila.
3. **Alternância Híbrida:** no meio da sessão, o grupo decide ver algo fora do YouTube (ex.: um jogo ou filme local). O anfitrião clica em *"Alternar para Tela"*, a sala troca o palco principal para o stream WebRTC do LiveKit e todos continuam ouvindo e conversando sem sair da sala.

---

## 5. Roadmap por Milestones

### Milestone 1 — Fundação & Motor de Sincronização (MVP Core)
- Novo tipo de sala `watchparty` ("Assistir juntos") no servidor e na UI de criação.
- Estado autoritativo da mídia no servidor (`app/server.js`) + protocolo de sincronização em tempo real via LiveKit Text Streams (`topic: 'watchparty'`).
- Algoritmo de compensação de latência e correção suave de drift (evitando "engasgos" constantes).
- Player HTML5 nativo (MP4/WebM) funcionando de ponta a ponta com testes automatizados.

### Milestone 2 — Fontes de Mídia & Fila Compartilhada
- Integração com **YouTube IFrame API** (extração de ID, carregamento, sync de play/pause/seek/velocidade).
- Suporte a **HLS (`.m3u8`)** para transmissões ao vivo e vídeos adaptativos.
- **Fila de reprodução (Queue):** adicionar, reordenar, pular, remover e auto-avanço para o próximo vídeo.
- Permissões de controle: *Somente Anfitrião*, *Todos podem pausar/adicionar* ou *Votação para pular (Skip Vote)*.

### Milestone 3 — Modo Híbrido & Experiência Social (Estilo Rave)
- Alternância fluida entre **Player Sincronizado** e **Compartilhamento de Tela** dentro da mesma sala.
- **Reações flutuantes** sobre o vídeo (emojis animados sincronizados via DataChannel, com opção de silenciar).
- **Voz estilo Rave:** barra de participantes falando com indicador visual discreto sobre o vídeo e controle de volume individual (ducking opcional: baixar o vídeo levemente quando alguém fala).
- **Salas Públicas (Lobby opcional):** diretório de salas abertas com busca e contagem de pessoas (desligado por padrão no `/admin` para manter privacidade).

### Milestone 4 — Mobile PWA, Segurança & Qualidade
- UX Mobile dedicada (modo cinema horizontal, chat sobreposto retrátil, destravar autoplay com 1 toque).
- Hardening de segurança: allowlist/validação de URLs, proteção contra XSS/SSRF, rate limiting nos eventos de sync/fila e testes em `security.test.js`.
- Tradução completa (`pt-BR` e `en`) em `i18n.js` e `i18n-server.js`.
- Suíte de testes Playwright cobrindo dois navegadores sincronizando vídeo em tempo real.

---

## 6. Critérios de Sucesso do MVP

- Dois ou mais navegadores mantêm sincronização com erro médio **< 300 ms**.
- Novo participante que entra com o vídeo no minuto `15:30` começa automaticamente em `15:30` (ajustado pela latência) em menos de 2 segundos.
- Consumo de banda do servidor em modo Watch Party (sem screen share) permanece abaixo de **100 kbps por participante** (apenas voz + sinalização).
- Todos os testes existentes do Overshoulder (`./scripts/test.sh`) continuam 100% verdes.
