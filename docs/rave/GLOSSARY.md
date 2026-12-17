# Glossário — Overshoulder Watch Party (Estilo Rave)

Cada conceito abaixo tem uma única definição oficial usada no código, nos testes e na documentação.

- **Watch Party (`watchparty`)**: tipo de sala do Overshoulder onde participantes assistem a uma mídia sincronizada (sem precisar compartilhar tela) com voz e chat em tempo real, podendo alternar para compartilhamento de tela quando necessário.
- **Estado Autoritativo (`watchParty` state)**: estrutura mantida em memória no servidor (`app/server.js`) que guarda a fonte da verdade da reprodução (`current`, `playback`, `queue`, `mode`, `controlMode`, `seq`).
- **Snapshot (`WatchPartySnapshot`)**: projeção serializável do Estado Autoritativo em um instante `serverTime`, com `positionSec` já avançado caso `state === 'playing'`.
- **Clock Offset (`clockOffset`)**: diferença estimada em milissegundos entre o relógio do servidor e o relógio local do navegador, calibrada via `/api/time` escolhendo a amostra de menor RTT.
- **Drift**: diferença (`expectedSec - localSec`) entre a posição esperada do vídeo e a posição atual do player local.
- **Zona Morta (`DRIFT_DEADZONE_SEC`)**: margem de tolerância (`0.25s`) abaixo da qual nenhuma correção é aplicada para evitar micro-engasgos.
- **Modo de Controle (`controlMode`)**: política de quem pode controlar a reprodução e a fila na sala — `host` (somente anfitrião) ou `everyone` (todos os participantes).
- **Modo de Exibição (`mode`)**: alternância híbrida da sala entre `player` (vídeo sincronizado) e `screen` (compartilhamento de tela WebRTC/LiveKit).
- **Adaptador de Player**: módulo em `app/public/players/` que implementa o contrato comum (`load`, `play`, `pause`, `seek`, `setRate`, `setVolume`, `getCurrentTime`, `getDuration`, `isPaused`, `destroy`).
