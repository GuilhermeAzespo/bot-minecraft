<p align="center">
  <img src="assets/banner.png" alt="Herobrine — Bot do Amigos Vanilla" width="100%" />
</p>

Bot em **TypeScript (`discord.js` v14)** criado para gerenciar permissões, verificação por regras, boas-vindas e monitoramento 24/7 de um servidor de **Minecraft Survival Vanilla** no Discord, pronto para rodar no **EasyPanel** via Docker.

---

## ✨ Funcionalidades

- **Portão de Regras (`#📜・regras-vanilla`)**: novos membros entram vendo apenas o canal de regras (sem poder enviar mensagens ou usar `@everyone`) e liberam o restante do servidor ao clicar em **✅ Aceitar Regras e Entrar**.
- **Boas-vindas Temáticas (`#👋・bem-vindo`)**: mensagem automática de boas-vindas com avatar, atalho para IP/chat e contagem de membros após aceitar as regras.
- **IP e Avisos (`#📢・ip-e-avisos`)**: painel fixo com endereço, porta, edição e versão do servidor Minecraft.
- **Monitor 24/7 do Minecraft (`#🟢・status-servidor`)**: consulta periodicamente o servidor Minecraft (Java ou Bedrock), atualiza o card de status com jogadores online e latência, e registra quedas/retornos em `#📋・logs-servidor`.
- **Atualizações do Minecraft (`#🆕・atualizações-mc`)**: o bot verifica o feed oficial da Mojang e anuncia automaticamente cada nova versão (e, se quiser, snapshots), com imagem oficial, resumo e link para o changelog. O canal é criado sozinho se não existir.
- **Avisos Oficiais (`/aviso`)**: a staff escolhe o tipo (Atualização do servidor, Manutenção, Evento, Importante, Geral), quem mencionar e uma imagem opcional; um formulário abre para escrever título, mensagem, versão e data.
- **Música na call**: `/tocar` aceita nome da música ou links do YouTube, Spotify, SoundCloud, Apple Music e Vimeo, com fila, loop, autoplay, volume e botões de controle (⏸️ ⏭️ ⏹️ 📜).
- **Rádio (`/radio`)**: 15 estações (Rock Nacional, Rock Internacional, Metal, Sertanejo, Funk, Pagode, Forró, MPB, Rap, Pop, Eletrônica, Anos 80, Reggae, Lo-fi e Aleatória) que tocam músicas aleatórias sem parar e se reabastecem sozinhas. Um `/tocar` com a rádio ligada entra como próxima música.
- **Canal de músicas (`#🎵・músicas`)**: criado automaticamente em `🌍 MUNDO VANILLA` para a galera compartilhar músicas e usar os comandos.
- **Presença ao vivo**: o perfil do bot mostra "Jogando 3/20 no Amigos Vanilla" com os jogadores online.
- **Área Privada da Staff (`🛡️ ADMINISTRAÇÃO`)**: canais `#🛡️・chat-staff`, `#📋・logs-servidor` e `🔊 Sala do Conselho` visíveis apenas para Rei e Guardiões.
- **Auditoria e Sincronização via CLI**: scripts `npm run audit` e `npm run sync` para inspecionar e padronizar cargos e permissões sem apagar canais existentes.

---

## 🎭 Hierarquia de Cargos e Permissões

| Cargo | Papel | Permissões principais |
| :--- | :--- | :--- |
| `👑・Rei do Overworld` | ADM Master | `Administrator` (acesso total) |
| `⚔️・Guardião` | Sub ADM / Mod | 31 permissões de moderação (kick, ban, timeout, gerenciar mensagens/canais/threads, silenciar/mover em voz, ver auditoria), sem permissões destrutivas de servidor |
| `🏡・Aldeão` | Jogador comum | 18 permissões seguras (texto, anexos, threads, reações, voz, stream, comandos `/`), liberado após aceitar as regras |
| `@everyone` | Novato não verificado | Apenas `ReadMessageHistory` global — vê somente `#📜・regras-vanilla` |

---

## 💬 Comandos Slash no Discord

- `/ajuda` — Lista todos os comandos.
- `/ip` — Exibe o endereço, porta e versão do servidor Minecraft.
- `/status` — Consulta o status ao vivo do servidor e os jogadores online.
- `/versao-mc` — Mostra a última versão oficial e o último snapshot do Minecraft Java.
- `/radio <estilo>` — Liga uma rádio sem parar do gênero escolhido.
- `/tocar <busca>` • `/pausar` • `/pular` • `/parar` • `/fila` • `/tocando` • `/volume` • `/loop` • `/embaralhar` — Música na call.
- `/aviso` *(Staff)* — Publica um aviso oficial (atualização do servidor, manutenção, evento...).
- `/painel-regras` *(Staff)* — Publica ou atualiza o painel de regras com o botão de verificação.
- `/painel-info` *(Staff)* — Publica ou atualiza o painel de IP e informações.
- `/auditar` *(Rei/Admin)* — Verifica rapidamente a hierarquia do bot, cargos e segurança do `@everyone`.

---

## ⚙️ Variáveis de Ambiente

Use o arquivo [`.env.example`](.env.example) como base para criar o `.env` local ou preencher no EasyPanel:

| Variável | Descrição | Exemplo / Padrão |
| :--- | :--- | :--- |
| `DISCORD_TOKEN` | Token do bot no Discord Developer Portal | *(obrigatório)* |
| `DISCORD_CLIENT_ID` | ID do aplicativo no Discord Developer Portal | *(opcional)* |
| `DISCORD_GUILD_ID` | ID do servidor do Discord | *(obrigatório)* |
| `ROLE_REI_NAME` | Nome base do cargo de ADM Master | `Rei do Overworld` |
| `ROLE_GUARDIAO_NAME` | Nome base do cargo de Sub ADM | `Guardião` |
| `ROLE_ALDEAO_NAME` | Nome base do cargo de jogador comum | `Aldeão` |
| `MC_SERVER_NAME` | Nome exibido nos embeds | `Amigos Vanilla` |
| `MC_HOST` | IP ou domínio do servidor Minecraft | `jogar.azespo.com.br` |
| `MC_PORT` | Porta do servidor Minecraft | `25565` (ou sua porta customizada) |
| `MC_EDITION` | Edição do Minecraft (`java` ou `bedrock`) | `java` |
| `MC_VERSION` | Versão exibida nos painéis | `26.3.0` |
| `MC_STATUS_INTERVAL_SEC` | Intervalo de atualização do status (mínimo `30`) | `60` |
| `ALLOW_ALDEAO_INVITE` | Permite que Aldeões criem convites (`true` / `false`) | `false` |
| `MC_UPDATES_ENABLED` | Anuncia novas versões do Minecraft | `true` |
| `MC_UPDATES_INCLUDE_SNAPSHOTS` | Também anuncia snapshots / pre-releases | `false` |
| `MC_UPDATES_INTERVAL_MIN` | Intervalo de verificação em minutos (mínimo `5`) | `30` |
| `MC_UPDATES_MENTION_ROLE` | Cargo mencionado em versões novas (vazio = nenhum) | `Aldeão` |
| `MUSIC_ENABLED` | Liga os comandos de música | `true` |
| `MUSIC_DEFAULT_VOLUME` | Volume inicial (1–100) | `50` |
| `YOUTUBE_COOKIE` | *(opcional)* Cookie de conta do YouTube para reduzir bloqueios | — |

> O matching de cargos e canais ignora emojis, acentos e pontuação (ex.: `Rei do Overworld` encontra `👑・Rei do Overworld`).

---

## 🛠️ Uso Local (Auditoria, Sync e Desenvolvimento)

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie `.env.example` para `.env` e preencha suas credenciais.
3. **Auditar o servidor (somente leitura)** — gera relatório no terminal e salva `audit-snapshot.json`:
   ```bash
   npm run audit
   ```
4. **Simular sincronização (dry-run, sem alterar nada)**:
   ```bash
   npm run sync
   ```
5. **Aplicar estrutura, permissões e painéis no Discord**:
   ```bash
   npm run sync -- --apply
   ```
6. **Rodar o bot localmente em modo desenvolvimento**:
   ```bash
   npm run dev
   ```
   > Para a música funcionar localmente é preciso ter o **ffmpeg** no PATH (no Windows: `winget install ffmpeg`). No Docker/EasyPanel ele já é instalado automaticamente.

---

## 🚀 Deploy 24/7 no EasyPanel

1. No **Discord Developer Portal** (aba **Bot**), garanta que **Server Members Intent** (*Intent de Membros do Servidor*) está ativada.
2. No Discord (**Configurações do Servidor → Cargos**), garanta que o cargo do bot está **acima** dos cargos que ele gerencia.
3. No **EasyPanel**, crie um novo serviço do tipo **App** conectado a este repositório GitHub (`branch: main`).
4. Em **Build**, selecione **Dockerfile** (o [`Dockerfile`](Dockerfile) da raiz faz build multi-stage com Node 22 Alpine).
5. Em **Environment Variables**, adicione as variáveis da tabela acima (`DISCORD_TOKEN`, `DISCORD_GUILD_ID`, `MC_SERVER_NAME`, `MC_HOST`, `MC_PORT`, `MC_EDITION`, `MC_VERSION`, etc.).
6. Clique em **Deploy**. O bot ficará online 24/7 atendendo o botão de verificação, os comandos `/` e atualizando `#🟢・status-servidor`.
7. O canal `#🆕・atualizações-mc` é criado automaticamente na primeira execução (o bot precisa da permissão **Gerenciar Canais**). Na primeira vez ele anuncia a versão atual; depois, só as novas.
