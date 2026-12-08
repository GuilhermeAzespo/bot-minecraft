import {
  ChannelType,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  GuildMember,
  MessageFlags,
  TextChannel,
} from 'discord.js';
import { loadEnv } from './config/env';
import { CHANNELS } from './config/blueprint';
import { findChannelByName, resolveCoreRoles } from './utils/roles';
import { buildWelcomeEmbed, VERIFY_BUTTON_ID } from './utils/panels';
import { handleSlashCommand, registerGuildCommands } from './commands';
import { startStatusMonitor } from './services/statusMonitor';
import { startUpdatesMonitor } from './services/updatesMonitor';
import { initMusic } from './services/music';
import { ensureBlueprintTextChannel } from './utils/channels';
import { handleMusicButton, isMusicButton } from './commands/music';
import { ANNOUNCE_MODAL_PREFIX, handleAnnounceModal } from './commands/announce';

async function sendServerLog(
  member: GuildMember,
  embed: EmbedBuilder
): Promise<void> {
  const logsChannel = findChannelByName(
    member.guild,
    CHANNELS.LOGS_SERVIDOR,
    ChannelType.GuildText
  ) as TextChannel | null;

  if (!logsChannel) return;
  await logsChannel.send({ embeds: [embed] }).catch(() => undefined);
}

async function main(): Promise<void> {
  const env = loadEnv();

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildVoiceStates,
    ],
  });

  let stopStatusMonitor: (() => void) | null = null;
  let stopUpdatesMonitor: (() => void) | null = null;

  try {
    await initMusic(client, env);
  } catch (err) {
    console.error('[Música] Falha ao inicializar — comandos de música ficarão indisponíveis:', err);
  }

  client.once(Events.ClientReady, async (readyClient) => {
    console.log(`[Bot] Conectado como ${readyClient.user.tag}`);

    const guild = await readyClient.guilds
      .fetch(env.discordGuildId)
      .catch(() => null);

    if (!guild) {
      console.error(
        `[Bot] Servidor ${env.discordGuildId} não encontrado. Verifique DISCORD_GUILD_ID e se o bot foi convidado.`
      );
      return;
    }

    await guild.roles.fetch();
    await guild.channels.fetch();

    try {
      await registerGuildCommands(guild, env);
      console.log(`[Bot] Slash commands registrados em "${guild.name}".`);
    } catch (err) {
      console.error('[Bot] Falha ao registrar slash commands:', err);
    }

    // Garante que os canais novos existam mesmo sem rodar o "npm run sync"
    await ensureBlueprintTextChannel(guild, CHANNELS.MUSICAS, env);

    stopStatusMonitor = startStatusMonitor(readyClient, env);
    stopUpdatesMonitor = startUpdatesMonitor(readyClient, env);
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        await handleSlashCommand(interaction, env);
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith(ANNOUNCE_MODAL_PREFIX)) {
        await handleAnnounceModal(interaction, env);
        return;
      }

      if (interaction.isButton() && isMusicButton(interaction.customId)) {
        await handleMusicButton(interaction);
        return;
      }

      if (interaction.isButton() && interaction.customId === VERIFY_BUTTON_ID) {
        if (!interaction.guild || !interaction.member) return;

        const member =
          interaction.member instanceof GuildMember
            ? interaction.member
            : await interaction.guild.members.fetch(interaction.user.id);

        await interaction.guild.roles.fetch();
        const roles = resolveCoreRoles(interaction.guild, env);

        if (!roles.aldeao) {
          await interaction.reply({
            content: `O cargo **${env.roleAldeaoName}** não foi encontrado no servidor. Avise um administrador.`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        if (member.roles.cache.has(roles.aldeao.id)) {
          await interaction.reply({
            content: `Você já aceitou as regras e possui o cargo **${roles.aldeao.name}**!`,
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        const me = interaction.guild.members.me;
        if (!me || me.roles.highest.position <= roles.aldeao.position) {
          console.warn(
            `[Verify] Cargo do bot precisa estar acima de "${roles.aldeao.name}" para atribuí-lo.`
          );
          await interaction.reply({
            content:
              'Não consegui liberar seu cargo porque o cargo do bot precisa estar acima do cargo Aldeão na hierarquia. Avise o Rei ou Guardião.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }

        await member.roles.add(roles.aldeao, 'Aceitou as regras no painel de verificação');

        await interaction.guild.channels.fetch();
        const infoChannel = findChannelByName(
          interaction.guild,
          CHANNELS.IP_E_INFO,
          ChannelType.GuildText
        );
        const generalChannel = findChannelByName(
          interaction.guild,
          CHANNELS.CHAT_GERAL,
          ChannelType.GuildText
        );
        const welcomeChannel = findChannelByName(
          interaction.guild,
          CHANNELS.BOAS_VINDAS,
          ChannelType.GuildText
        ) as TextChannel | null;

        await interaction.reply({
          content: [
            `✅ Regras aceitas! Você agora é **${roles.aldeao.name}** e todos os canais do **${env.mcServerName}** foram liberados.`,
            infoChannel ? `• Veja o IP em <#${infoChannel.id}>` : '',
            generalChannel ? `• Converse com a galera em <#${generalChannel.id}>` : '',
          ]
            .filter(Boolean)
            .join('\n'),
          flags: MessageFlags.Ephemeral,
        });

        if (welcomeChannel) {
          const welcomeEmbed = buildWelcomeEmbed(
            member,
            env,
            infoChannel?.id,
            generalChannel?.id
          );
          await welcomeChannel.send({ embeds: [welcomeEmbed] }).catch(() => undefined);
        }

        await sendServerLog(
          member,
          new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('✅ Novo Aldeão Verificado')
            .setDescription(`${member.user.tag} (${member}) aceitou as regras e recebeu **${roles.aldeao.name}**.`)
            .setTimestamp()
        );
      }
    } catch (err) {
      console.error('[Bot] Erro ao processar interação:', err);
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction
          .reply({
            content: 'Ocorreu um erro ao processar sua solicitação. Tente novamente.',
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => undefined);
      }
    }
  });

  client.on(Events.GuildMemberAdd, async (member) => {
    if (member.guild.id !== env.discordGuildId) return;
    await sendServerLog(
      member,
      new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle('📥 Membro Entrou no Servidor')
        .setDescription(
          `${member.user.tag} (${member}) entrou no servidor e está aguardando confirmação das regras.`
        )
        .setTimestamp()
    );
  });

  client.on(Events.GuildMemberRemove, async (member) => {
    if (member.guild.id !== env.discordGuildId) return;
    const logsChannel = findChannelByName(
      member.guild,
      CHANNELS.LOGS_SERVIDOR,
      ChannelType.GuildText
    ) as TextChannel | null;

    if (!logsChannel) return;
    await logsChannel
      .send({
        embeds: [
          new EmbedBuilder()
            .setColor(0xe67e22)
            .setTitle('📤 Membro Saiu do Servidor')
            .setDescription(`${member.user.tag} (${member.id}) saiu do servidor.`)
            .setTimestamp(),
        ],
      })
      .catch(() => undefined);
  });

  const shutdown = (signal: string) => {
    console.log(`[Bot] Recebido ${signal}, encerrando...`);
    stopStatusMonitor?.();
    stopUpdatesMonitor?.();
    client.destroy();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await client.login(env.discordToken);
}

main().catch((err) => {
  console.error('[Bot] Erro fatal ao iniciar:', err);
  process.exit(1);
});
