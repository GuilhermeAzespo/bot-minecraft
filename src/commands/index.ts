import {
  ChannelType,
  ChatInputCommandInteraction,
  EmbedBuilder,
  Guild,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextChannel,
} from 'discord.js';
import type { AppEnv } from '../config/env';
import { CHANNELS } from '../config/blueprint';
import { findChannelByName, resolveCoreRoles } from '../utils/roles';
import { buildStatusEmbed, queryMinecraftServer } from '../utils/minecraft';
import {
  buildInfoPanel,
  buildRulesPanel,
  INFO_EMBED_FOOTER,
  messageHasButton,
  RULES_EMBED_FOOTER,
  upsertPanelMessage,
  VERIFY_BUTTON_ID,
} from '../utils/panels';
import { fetchVersionManifest, wikiUrl } from '../utils/mojang';
import { buildAnnounceCommand, handleAnnounceCommand } from './announce';
import { buildMusicCommands, handleMusicCommand, MUSIC_COMMAND_NAMES } from './music';

function buildHelpEmbed(env: AppEnv): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle(`📖 Comandos do bot — ${env.mcServerName}`)
    .addFields(
      {
        name: '⛏️ Servidor Minecraft',
        value: [
          '`/ip` — IP, porta e versão do servidor',
          '`/status` — quem está online agora',
          '`/versao-mc` — última versão oficial do Minecraft',
        ].join('\n'),
      }
    );

  if (env.musicEnabled) {
    embed.addFields({
      name: '🎵 Música (entre numa call primeiro)',
      value: [
        '`/tocar <nome ou link>` — toca ou adiciona à fila',
        '`/radio <estilo>` — rádio sem parar (rock, sertanejo, funk, pagode...)',
        '`/pausar` • `/pular` • `/parar`',
        '`/fila` • `/tocando` • `/embaralhar`',
        '`/volume <1-100>` • `/loop <modo>`',
      ].join('\n'),
    });
  }

  embed.addFields({
    name: '🛡️ Staff',
    value: [
      '`/aviso` — publica aviso oficial (atualização, manutenção, evento...)',
      '`/painel-regras` • `/painel-info` • `/auditar`',
    ].join('\n'),
  });

  return embed;
}

export function buildSlashCommands(env: AppEnv) {
  return [
    ...(env.musicEnabled ? buildMusicCommands() : []),
    buildAnnounceCommand(),
    new SlashCommandBuilder()
      .setName('versao-mc')
      .setDescription('Mostra a última versão oficial e o último snapshot do Minecraft Java.'),
    new SlashCommandBuilder().setName('ajuda').setDescription('Lista todos os comandos do bot.'),
    new SlashCommandBuilder()
      .setName('ip')
      .setDescription('Mostra o IP, porta e versão do servidor Minecraft.'),
    new SlashCommandBuilder()
      .setName('status')
      .setDescription('Consulta ao vivo o status do servidor Minecraft e jogadores online.'),
    new SlashCommandBuilder()
      .setName('painel-regras')
      .setDescription('Publica ou atualiza o painel de regras com botão de verificação.')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
    new SlashCommandBuilder()
      .setName('painel-info')
      .setDescription('Publica ou atualiza o painel de IP e informações do servidor.')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
    new SlashCommandBuilder()
      .setName('auditar')
      .setDescription('Verifica rapidamente cargos, hierarquia do bot e bloqueio de @everyone.')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  ];
}

/**
 * Registra os slash commands diretamente na guild alvo (atualizacao instantanea).
 */
export async function registerGuildCommands(guild: Guild, env: AppEnv): Promise<void> {
  const definitions = buildSlashCommands(env).map((cmd) => cmd.toJSON());
  await guild.commands.set(definitions);
}

/**
 * Roteia e executa os slash commands do bot.
 */
export async function handleSlashCommand(
  interaction: ChatInputCommandInteraction,
  env: AppEnv
): Promise<void> {
  if (!interaction.guild) {
    await interaction.reply({
      content: 'Este comando só pode ser usado dentro do servidor.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (MUSIC_COMMAND_NAMES.has(interaction.commandName)) {
    await handleMusicCommand(interaction, env);
    return;
  }

  switch (interaction.commandName) {
    case 'aviso': {
      await handleAnnounceCommand(interaction);
      return;
    }

    case 'ajuda': {
      await interaction.reply({ embeds: [buildHelpEmbed(env)], flags: MessageFlags.Ephemeral });
      return;
    }

    case 'versao-mc': {
      await interaction.deferReply();
      try {
        const manifest = await fetchVersionManifest();
        const release = manifest.versions.find((v) => v.id === manifest.latest.release);
        const snapshot = manifest.versions.find((v) => v.id === manifest.latest.snapshot);
        const ts = (iso?: string) => (iso ? `<t:${Math.floor(new Date(iso).getTime() / 1000)}:D>` : '');

        const embed = new EmbedBuilder()
          .setColor(0x57f287)
          .setTitle('📦 Versões do Minecraft Java Edition')
          .addFields(
            {
              name: '✅ Última versão oficial',
              value: `[\`${manifest.latest.release}\`](${wikiUrl(manifest.latest.release)}) ${ts(release?.releaseTime)}`,
              inline: true,
            },
            {
              name: '🧪 Último snapshot',
              value: `[\`${manifest.latest.snapshot}\`](${wikiUrl(manifest.latest.snapshot)}) ${ts(snapshot?.releaseTime)}`,
              inline: true,
            },
            {
              name: `🏡 Versão do ${env.mcServerName}`,
              value: `\`${env.mcVersion}\``,
              inline: true,
            }
          )
          .setTimestamp();
        await interaction.editReply({ embeds: [embed] });
      } catch (err) {
        console.error('[versao-mc] Falha ao consultar Mojang:', err);
        await interaction.editReply('Não consegui consultar a Mojang agora. Tente novamente em instantes.');
      }
      return;
    }

    case 'ip': {
      const panel = buildInfoPanel(env);
      await interaction.reply({ embeds: panel.embeds });
      return;
    }

    case 'status': {
      await interaction.deferReply();
      const result = await queryMinecraftServer(env);
      const embed = buildStatusEmbed(env, result);
      await interaction.editReply({ embeds: [embed] });
      return;
    }

    case 'painel-regras': {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await interaction.guild.channels.fetch();
      const rulesChannel =
        (findChannelByName(
          interaction.guild,
          CHANNELS.REGRAS,
          ChannelType.GuildText
        ) as TextChannel | null) ??
        (interaction.channel?.type === ChannelType.GuildText
          ? (interaction.channel as TextChannel)
          : null);

      if (!rulesChannel) {
        await interaction.editReply('Não encontrei um canal de texto para publicar as regras.');
        return;
      }

      const panel = buildRulesPanel(env);
      const action = await upsertPanelMessage(
        rulesChannel,
        interaction.client.user.id,
        (msg) =>
          msg.embeds.some((e) => e.footer?.text === RULES_EMBED_FOOTER) ||
          messageHasButton(msg, VERIFY_BUTTON_ID),
        panel
      );

      await interaction.editReply(
        `Painel de regras ${action === 'created' ? 'publicado' : 'atualizado'} em <#${rulesChannel.id}>.`
      );
      return;
    }

    case 'painel-info': {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await interaction.guild.channels.fetch();
      const infoChannel =
        (findChannelByName(
          interaction.guild,
          CHANNELS.IP_E_INFO,
          ChannelType.GuildText
        ) as TextChannel | null) ??
        (interaction.channel?.type === ChannelType.GuildText
          ? (interaction.channel as TextChannel)
          : null);

      if (!infoChannel) {
        await interaction.editReply('Não encontrei um canal de texto para publicar o IP e info.');
        return;
      }

      const panel = buildInfoPanel(env);
      const action = await upsertPanelMessage(
        infoChannel,
        interaction.client.user.id,
        (msg) => msg.embeds.some((e) => e.footer?.text === INFO_EMBED_FOOTER),
        panel
      );

      await interaction.editReply(
        `Painel de IP/Info ${action === 'created' ? 'publicado' : 'atualizado'} em <#${infoChannel.id}>.`
      );
      return;
    }

    case 'auditar': {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await interaction.guild.roles.fetch();
      await interaction.guild.channels.fetch();

      const roles = resolveCoreRoles(interaction.guild, env);
      const me = interaction.guild.members.me;
      const botPos = me?.roles.highest.position ?? 0;

      const everyoneHasView = roles.everyone.permissions.has(
        PermissionFlagsBits.ViewChannel
      );
      const everyoneHasMention = roles.everyone.permissions.has(
        PermissionFlagsBits.MentionEveryone
      );

      const formatRoleLine = (label: string, role: typeof roles.rei) => {
        if (!role) return `❌ **${label}**: não encontrado`;
        const canManage = botPos > role.position;
        return `${canManage ? '✅' : '⚠️'} **${label}**: ${role.name} (pos ${role.position}${
          canManage ? '' : ' — acima ou igual ao bot'
        })`;
      };

      const rulesChannel = findChannelByName(
        interaction.guild,
        CHANNELS.REGRAS,
        ChannelType.GuildText
      );

      const embed = new EmbedBuilder()
        .setColor(everyoneHasView || roles.missing.length > 0 ? 0xf39c12 : 0x2ecc71)
        .setTitle('🛡️ Auditoria Rápida de Permissões')
        .addFields(
          {
            name: '🤖 Posição do Bot',
            value: me ? `${me.roles.highest.name} (pos ${botPos})` : 'Desconhecido',
            inline: false,
          },
          {
            name: '🎭 Cargos Principais',
            value: [
              formatRoleLine('Rei', roles.rei),
              formatRoleLine('Guardião', roles.guardiao),
              formatRoleLine('Aldeão', roles.aldeao),
            ].join('\n'),
            inline: false,
          },
          {
            name: '🔒 Segurança do @everyone',
            value: [
              `${everyoneHasView ? '⚠️' : '✅'} ViewChannel global: **${
                everyoneHasView ? 'ATIVADO (novatos veem canais antes das regras)' : 'Desativado'
              }**`,
              `${everyoneHasMention ? '⚠️' : '✅'} MentionEveryone global: **${
                everyoneHasMention ? 'ATIVADO' : 'Desativado'
              }**`,
            ].join('\n'),
            inline: false,
          },
          {
            name: '📜 Canal de Regras',
            value: rulesChannel
              ? `✅ Encontrado: <#${rulesChannel.id}>`
              : '❌ Canal de regras não encontrado (rode `npm run sync -- --apply`).',
            inline: false,
          }
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    default:
      await interaction.reply({
        content: 'Comando não reconhecido.',
        flags: MessageFlags.Ephemeral,
      });
  }
}
