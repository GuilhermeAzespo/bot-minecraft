import { ActivityType, ChannelType, Client, EmbedBuilder, TextChannel } from 'discord.js';
import type { AppEnv } from '../config/env';
import { CHANNELS } from '../config/blueprint';
import { findChannelByName } from '../utils/roles';
import {
  buildStatusEmbed,
  queryMinecraftServer,
  STATUS_EMBED_FOOTER,
} from '../utils/minecraft';
import { upsertPanelMessage } from '../utils/panels';

/**
 * Inicia o monitor periodico de status do servidor Minecraft e retorna funcao de parada.
 */
export function startStatusMonitor(client: Client, env: AppEnv): () => void {
  let lastOnlineState: boolean | null = null;
  let running = false;

  const runCheck = async () => {
    if (running) return;
    running = true;

    try {
      const guild = await client.guilds.fetch(env.discordGuildId).catch(() => null);
      if (!guild || !client.user) return;

      await guild.channels.fetch();
      const statusChannel = findChannelByName(
        guild,
        CHANNELS.STATUS_SERVIDOR,
        ChannelType.GuildText
      ) as TextChannel | null;

      if (!statusChannel) return;

      const result = await queryMinecraftServer(env);
      const embed = buildStatusEmbed(env, result);

      // Mostra os jogadores online no "Jogando ..." do perfil do bot
      if (result.configured) {
        client.user.setPresence({
          status: result.online ? 'online' : 'dnd',
          activities: [
            {
              name: result.online
                ? `${result.playersOnline}/${result.playersMax} no ${env.mcServerName}`
                : `${env.mcServerName} offline`,
              type: ActivityType.Playing,
            },
          ],
        });
      }

      await upsertPanelMessage(
        statusChannel,
        client.user.id,
        (msg) =>
          msg.embeds.some((e) => e.footer?.text === STATUS_EMBED_FOOTER),
        { embeds: [embed] }
      );

      if (result.configured) {
        if (lastOnlineState !== null && lastOnlineState !== result.online) {
          const logsChannel = findChannelByName(
            guild,
            CHANNELS.LOGS_SERVIDOR,
            ChannelType.GuildText
          ) as TextChannel | null;

          if (logsChannel) {
            const transitionEmbed = new EmbedBuilder()
              .setColor(result.online ? 0x2ecc71 : 0xe74c3c)
              .setTitle(
                result.online
                  ? `🟢 Servidor Minecraft voltou a ficar ONLINE`
                  : `🔴 Servidor Minecraft ficou OFFLINE`
              )
              .setDescription(
                result.online
                  ? `Endereço: \`${result.host}:${result.port}\` • Jogadores: **${result.playersOnline}/${result.playersMax}**`
                  : `Falha ao consultar \`${result.host}:${result.port}\`${result.error ? `\nErro: \`${result.error}\`` : ''}`
              )
              .setTimestamp();

            await logsChannel.send({ embeds: [transitionEmbed] }).catch(() => undefined);
          }
        }
        lastOnlineState = result.online;
      }
    } catch (err) {
      console.error('[StatusMonitor] Erro ao atualizar status do Minecraft:', err);
    } finally {
      running = false;
    }
  };

  void runCheck();

  if (!env.mcHost) {
    console.log('[StatusMonitor] MC_HOST vazio — exibindo card de aguardando configuracao.');
    return () => undefined;
  }

  const intervalMs = env.mcStatusIntervalSec * 1000;
  console.log(`[StatusMonitor] Monitoramento ativo a cada ${env.mcStatusIntervalSec}s.`);
  const timer = setInterval(() => {
    void runCheck();
  }, intervalMs);

  return () => clearInterval(timer);
}
