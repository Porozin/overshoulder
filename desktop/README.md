# App Desktop — Navegador Interno Estilo Rave (Cinema Dark)

App Desktop open-source em Electron que combina um **navegador interno persistente** (onde cada usuário loga na sua própria conta de **Netflix, MUBI, YouTube, Prime Video, Jellyfin, Plex ou Nextcloud** localmente) com a sala de voz, chat e sincronização do seu servidor self-hosted.

## Como rodar em desenvolvimento

```bash
cd desktop
npm install
npm start
```

## Privacidade das suas contas

- O navegador interno usa uma partição local isolada (`persist:media-browser`) no seu computador.
- Seus cookies, senhas e sessões da Netflix, MUBI, Jellyfin, Plex ou Nextcloud **nunca são enviados ao servidor**.
- Apenas metadados leves de sincronização (`play`, `pause`, `currentTime`, `rate`) trafegam pela sala.

## Suporte a DRM Widevine (Netflix, MUBI, Prime Video, Disney+)

O binário padrão do Electron não inclui o módulo proprietário Widevine CDM. Para assistir serviços com DRM dentro do navegador interno:

1. Use o fork open-source da comunidade [castlabs/electron-releases](https://github.com/castlabs/electron-releases) (compatível com Widevine CDM) no `package.json`:
   ```bash
   npm install --save-dev electron@npm:electron-releases
   ```
2. Para fontes **open-source / self-hosted** (Jellyfin, Plex direto, Nextcloud, YouTube, HLS/MP4), o Electron padrão já funciona imediatamente sem Widevine.

## Testes automatizados

```bash
cd desktop
npm test
```
