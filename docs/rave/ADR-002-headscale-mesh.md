# ADR-002: Rede Mesh Privada com Headscale Embutido (Acesso Externo no PC e Celular)

- **Status:** Aceito e Implementado (Core Backend + Docker Compose)
- **Data:** 2026-12-17
- **Referência:** [juanfont/headscale](https://github.com/juanfont/headscale)

## Contexto
O objetivo é permitir que o anfitrião rode o servidor Watch Party no próprio PC de casa (Linux/Windows) e permita que amigos **fora da rede local** (no **Android, iOS, Windows, Linux ou macOS**) entrem nas salas com segurança, mediante **solicitação, envio de links/chaves e aprovação ("aceitar")**.

## Decisão

1. **Headscale embutido via Docker Compose (`docker-compose.headscale.yml`):**
   - Sobe o serviço `headscale` junto com o servidor Watch Party, usando configuração versionada em `deploy/headscale/config.yaml`.
   - Cria uma rede privada WireGuard (`100.64.0.0/10`) compatível com o cliente oficial gratuito **Tailscale** em **Android, iOS, Windows, Linux e macOS**.

2. **Fluxo de Solicitação → Aprovação → Convite (`app/headscale.js` + `app/server.js`):**
   - **Convite direto pelo anfitrião:** `POST /api/admin/mesh/invites` gera uma `preauthkey` de uso único com validade configurável (1h a 168h) e devolve instruções prontas para Linux, Windows, macOS, Android e iOS.
   - **Solicitação externa com aprovação:**
     1. O convidado envia `POST /api/mesh/request` (nome, dispositivo, recado) e recebe `{ request, secret }`.
     2. O anfitrião vê a solicitação em `GET /api/admin/mesh/status` e aprova ou recusa via `POST /api/admin/mesh/requests/decide`.
     3. O convidado consulta `POST /api/mesh/poll` com `requestId + secret` e, assim que aprovado, recebe sua chave exclusiva e o comando/passo a passo para conectar no celular ou PC.

## Nota Prática sobre CGNAT / Acesso Inicial
O Headscale coordena túneis WireGuard diretos entre os dispositivos (usando DERP quando ambos estão atrás de NAT/CGNAT). Para que o servidor de coordenação do Headscale em si seja alcançável por quem está fora da sua casa, basta expor a porta HTTP/HTTPS dele (via encaminhamento de porta, IPv6 direto ou um túnel reverso/VPS leve apontando para `HEADSCALE_PUBLIC_URL`).

## Como subir no seu PC

```bash
# 1. Crie um usuário e uma API key no Headscale
docker compose -f docker-compose.yml -f docker-compose.headscale.yml up -d
docker exec watchparty-headscale headscale users create watchparty
docker exec watchparty-headscale headscale apikeys create --expiration 90d

# 2. Coloque a chave gerada no seu .env:
# HEADSCALE_API_KEY=<chave-gerada>
# HEADSCALE_PUBLIC_URL=https://mesh.seudominio.com
```
