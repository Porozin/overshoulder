# Overshoulder — Fork Watch Party (Estilo Rave)

Este repositório é um fork do [Overshoulder](https://github.com/dionatansimioni/overshoulder) (licenciado sob **AGPL-3.0**) evoluído para suportar **sessões de "Assistir Juntos" (Watch Party)** inspiradas no [Rave](https://rave.io/pt), combinando:

1. **Assistir juntos SEM precisar compartilhar tela:** todos carregam a mesma mídia (YouTube, vídeos diretos MP4/WebM/HLS, arquivos próprios/nuvem) com reprodução sincronizada em tempo real (play, pause, seek, velocidade e fila compartilhada), economizando banda do servidor e preservando a qualidade original do vídeo.
2. **Assistir juntos COM compartilhamento de tela (modo híbrido):** quando o conteúdo está em uma plataforma fechada/DRM (ex.: Netflix, Prime Video, jogos, apps locais), qualquer participante autorizado pode alternar ou combinar com o compartilhamento de tela WebRTC/LiveKit já existente no Overshoulder.
3. **Experiência social em tempo real:** chat de texto, emojis, reações flutuantes na tela, voz em tempo real (LiveKit), salas privadas/públicas com convites e suporte mobile via PWA.

## Mapa da Documentação

- [PLANEJAMENTO.md](PLANEJAMENTO.md) — Visão de produto, comparativo com o Rave, escopo, restrições técnicas (DRM) e roadmap por milestones.
- [ARQUITETURA.md](ARQUITETURA.md) — Desenho técnico integrado à stack real do Overshoulder (`app/server.js`, `app/public/room.js`, LiveKit Text Streams, segurança e testes).
- [ADR-001-desktop-browser-and-bridge.md](ADR-001-desktop-browser-and-bridge.md) — Decisão arquitetural: App Desktop com navegador interno estilo Rave (Netflix/MUBI/YouTube) + Media Bridge self-hosted (Jellyfin/Plex/Nextcloud/WebDAV/FTP).
- [ADR-002-headscale-mesh.md](ADR-002-headscale-mesh.md) — Rede Mesh privada com Headscale embutido (`juanfont/headscale`) para hospedar no próprio PC e dar acesso a PC/Celular fora da rede via solicitação e aprovação.
- [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) — Identidade visual própria (**Cinema Dark + Neon sutil**) compartilhada entre Web App e Desktop.
- [GLOSSARY.md](GLOSSARY.md) — Vocabulário oficial do domínio Watch Party.
- [REFERENCE.md](REFERENCE.md) — Referência pública dos módulos (`watchparty.js`, `sync-engine.js`, `players/html5.js`) e endpoints HTTP.
- [ISSUES.md](ISSUES.md) — Índice geral do backlog com 15 issues organizadas por milestone, prioridade e labels.
- [issues/](issues/) — Especificação individual de cada issue (pronta para importação no GitHub).

## Sincronização com GitHub e Upstream

O repositório local está configurado com:

- `upstream`: `https://github.com/dionatansimioni/overshoulder.git` (projeto original)
- `origin`: `git@github.com:Porozin/overshoulder.git` (seu fork no GitHub)

Para sincronizar com o seu GitHub e criar automaticamente labels, milestones e issues:

```bash
./scripts/sync-github.sh
```

Para puxar atualizações futuras do projeto original sem conflitos:

```bash
git fetch upstream
git merge upstream/main
```

## Licença

Mantida a licença original **[AGPL-3.0](../../LICENSE)** do projeto Overshoulder, com devida atribuição ao autor original (`dionatansimioni/overshoulder`).
