import { EmbedBuilder } from 'discord.js';
import { status, statusBedrock } from 'minecraft-server-util';
import type { AppEnv, MinecraftEdition } from '../config/env';

export interface MinecraftStatusResult {
  configured: boolean;
  online: boolean;
  host: string;
  port: number;
  edition: MinecraftEdition;
  version: string;
  motd: string;
  playersOnline: number;
  playersMax: number;
  playerSample: string[];
  latencyMs: number | null;
  checkedAt: Date;
  error?: string;
}

/**
 * Consulta o status ao vivo do servidor Minecraft (Java ou Bedrock).
 */
export async function queryMinecraftServer(env: AppEnv): Promise<MinecraftStatusResult> {
  const checkedAt = new Date();

  if (!env.mcHost) {
    return {
      configured: false,
      online: false,
      host: 'Não configurado',
      port: env.mcPort,
      edition: env.mcEdition,
      version: env.mcVersion,
      motd: 'Defina MC_HOST nas variáveis de ambiente para ativar o monitor.',
      playersOnline: 0,
      playersMax: 0,
      playerSample: [],
      latencyMs: null,
      checkedAt,
    };
  }

  const startedAt = Date.now();
  try {
    if (env.mcEdition === 'bedrock') {
      const res = await statusBedrock(env.mcHost, env.mcPort, { timeout: 5000 });
      return {
        configured: true,
        online: true,
        host: env.mcHost,
        port: env.mcPort,
        edition: 'bedrock',
        version: res.version.name || env.mcVersion,
        motd: res.motd.clean || env.mcServerName,
        playersOnline: res.players.online,
        playersMax: res.players.max,
        playerSample: [],
        latencyMs: Date.now() - startedAt,
        checkedAt,
      };
    }

    const res = await status(env.mcHost, env.mcPort, { timeout: 5000 });
    return {
      configured: true,
      online: true,
      host: env.mcHost,
      port: env.mcPort,
      edition: 'java',
      version: res.version.name || env.mcVersion,
      motd: res.motd.clean || env.mcServerName,
      playersOnline: res.players.online,
      playersMax: res.players.max,
      playerSample: (res.players.sample ?? []).map((p) => p.name).filter(Boolean),
      latencyMs: res.roundTripLatency ?? Date.now() - startedAt,
      checkedAt,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      configured: true,
      online: false,
      host: env.mcHost,
      port: env.mcPort,
      edition: env.mcEdition,
      version: env.mcVersion,
      motd: 'Servidor indisponível no momento.',
      playersOnline: 0,
      playersMax: 0,
      playerSample: [],
      latencyMs: null,
      checkedAt,
      error: message,
    };
  }
}

export const STATUS_EMBED_FOOTER = 'Monitor Overworld SMP • Atualizado automaticamente';

/**
 * Monta o embed de status do servidor Minecraft para o Discord.
 */
export function buildStatusEmbed(env: AppEnv, result: MinecraftStatusResult): EmbedBuilder {
  const address = result.configured
    ? result.port === 25565 && result.edition === 'java'
      ? `\`${result.host}\``
      : `\`${result.host}:${result.port}\``
    : '`Pendente (configure MC_HOST no .env)`';

  if (!result.configured) {
    return new EmbedBuilder()
      .setColor(0x95a5a6)
      .setTitle(`⛏️ ${env.mcServerName} — Aguardando Configuração`)
      .setDescription(
        'O monitoramento automático está pronto, mas o endereço do servidor (`MC_HOST`) ainda não foi definido.'
      )
      .addFields(
        { name: '🌐 Endereço', value: address, inline: true },
        { name: '🎮 Edição', value: env.mcEdition.toUpperCase(), inline: true },
        { name: '📦 Versão', value: `\`${env.mcVersion}\``, inline: true }
      )
      .setFooter({ text: STATUS_EMBED_FOOTER })
      .setTimestamp(result.checkedAt);
  }

  if (!result.online) {
    return new EmbedBuilder()
      .setColor(0xe74c3c)
      .setTitle(`🔴 ${env.mcServerName} — OFFLINE`)
      .setDescription('Não foi possível conectar ao servidor Minecraft nesta verificação.')
      .addFields(
        { name: '🌐 Endereço', value: address, inline: true },
        { name: '🎮 Edição', value: result.edition.toUpperCase(), inline: true },
        { name: '📦 Versão', value: `\`${result.version}\``, inline: true }
      )
      .setFooter({ text: STATUS_EMBED_FOOTER })
      .setTimestamp(result.checkedAt);
  }

  const playersList =
    result.playerSample.length > 0
      ? result.playerSample.slice(0, 15).join(', ') +
        (result.playersOnline > result.playerSample.length ? ' ...' : '')
      : result.playersOnline > 0
        ? 'Jogadores conectados (lista oculta pelo servidor)'
        : 'Nenhum jogador online no momento';

  return new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle(`🟢 ${env.mcServerName} — ONLINE`)
    .setDescription(result.motd ? `> ${result.motd}` : null)
    .addFields(
      { name: '🌐 Endereço', value: address, inline: true },
      {
        name: '👥 Jogadores',
        value: `**${result.playersOnline}** / ${result.playersMax}`,
        inline: true,
      },
      {
        name: '📶 Latência',
        value: result.latencyMs !== null ? `${result.latencyMs} ms` : 'N/A',
        inline: true,
      },
      { name: '🎮 Edição', value: result.edition.toUpperCase(), inline: true },
      { name: '📦 Versão', value: `\`${result.version}\``, inline: true },
      { name: '🧑‍🌾 Online agora', value: playersList, inline: false }
    )
    .setFooter({ text: STATUS_EMBED_FOOTER })
    .setTimestamp(result.checkedAt);
}
