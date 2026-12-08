import {
  ActionRowBuilder,
  AttachmentBuilder,
  ChannelType,
  ChatInputCommandInteraction,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  ModalSubmitInteraction,
  NewsChannel,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextChannel,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import type { AppEnv } from '../config/env';
import { CHANNELS } from '../config/blueprint';
import { findChannelByName, resolveCoreRoles } from '../utils/roles';

export const ANNOUNCE_MODAL_PREFIX = 'aviso_modal:';

const ANNOUNCE_TYPES = {
  atualizacao: { label: 'Atualização do servidor', emoji: '🔧', color: 0x3498db },
  manutencao: { label: 'Manutenção', emoji: '🛠️', color: 0xe67e22 },
  evento: { label: 'Evento', emoji: '🎉', color: 0x9b59b6 },
  importante: { label: 'Importante', emoji: '⚠️', color: 0xe74c3c },
  geral: { label: 'Aviso', emoji: '📢', color: 0x2ecc71 },
} as const;

type AnnounceType = keyof typeof ANNOUNCE_TYPES;
type MentionMode = 'ninguem' | 'aldeoes' | 'everyone';

interface PendingAnnouncement {
  type: AnnounceType;
  channelId: string;
  mention: MentionMode;
  imageUrl: string | null;
  imageName: string | null;
  createdAt: number;
}

// Guarda as opções do /aviso enquanto o staff preenche o formulário (modal).
const pending = new Map<string, PendingAnnouncement>();
const PENDING_TTL_MS = 15 * 60_000;

function cleanupPending(): void {
  const now = Date.now();
  for (const [key, value] of pending) {
    if (now - value.createdAt > PENDING_TTL_MS) pending.delete(key);
  }
}

export function buildAnnounceCommand() {
  return new SlashCommandBuilder()
    .setName('aviso')
    .setDescription('Publica um aviso oficial (atualização do servidor, manutenção, evento...).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((o) =>
      o
        .setName('tipo')
        .setDescription('Tipo do aviso')
        .setRequired(true)
        .addChoices(
          ...Object.entries(ANNOUNCE_TYPES).map(([value, t]) => ({
            name: `${t.emoji} ${t.label}`,
            value,
          }))
        )
    )
    .addStringOption((o) =>
      o
        .setName('mencionar')
        .setDescription('Quem deve ser notificado (padrão: ninguém)')
        .addChoices(
          { name: 'Ninguém', value: 'ninguem' },
          { name: 'Aldeões', value: 'aldeoes' },
          { name: '@everyone', value: 'everyone' }
        )
    )
    .addChannelOption((o) =>
      o
        .setName('canal')
        .setDescription('Canal onde publicar (padrão: #ip-e-avisos)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    )
    .addAttachmentOption((o) =>
      o.setName('imagem').setDescription('Imagem opcional para o aviso (print, banner...)')
    );
}

/**
 * Passo 1: recebe as opções do /aviso e abre o formulário para escrever o texto.
 */
export async function handleAnnounceCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.guild) return;
  cleanupPending();

  const type = interaction.options.getString('tipo', true) as AnnounceType;
  const mention = (interaction.options.getString('mencionar') ?? 'ninguem') as MentionMode;
  const image = interaction.options.getAttachment('imagem');

  const chosenChannel = interaction.options.getChannel('canal');
  const defaultChannel = findChannelByName(interaction.guild, CHANNELS.IP_E_INFO, ChannelType.GuildText);
  const channelId = chosenChannel?.id ?? defaultChannel?.id ?? interaction.channelId;

  if (image && !image.contentType?.startsWith('image/')) {
    await interaction.reply({
      content: 'O anexo precisa ser uma imagem (png, jpg, gif, webp).',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  pending.set(interaction.id, {
    type,
    channelId,
    mention,
    imageUrl: image?.url ?? null,
    imageName: image?.name ?? null,
    createdAt: Date.now(),
  });

  const info = ANNOUNCE_TYPES[type];
  const modal = new ModalBuilder()
    .setCustomId(`${ANNOUNCE_MODAL_PREFIX}${interaction.id}`)
    .setTitle(`${info.emoji} ${info.label}`.slice(0, 45))
    .addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('titulo')
          .setLabel('Título')
          .setStyle(TextInputStyle.Short)
          .setMaxLength(200)
          .setPlaceholder(
            type === 'atualizacao' ? 'Servidor atualizado para a 26.4!' : 'Título do aviso'
          )
          .setRequired(true)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('mensagem')
          .setLabel('Mensagem (aceita **negrito**, listas, links)')
          .setStyle(TextInputStyle.Paragraph)
          .setMaxLength(3800)
          .setRequired(true)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('versao')
          .setLabel('Versão do servidor (opcional)')
          .setStyle(TextInputStyle.Short)
          .setMaxLength(40)
          .setPlaceholder('Ex.: 26.4')
          .setRequired(false)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('quando')
          .setLabel('Quando? (opcional)')
          .setStyle(TextInputStyle.Short)
          .setMaxLength(100)
          .setPlaceholder('Ex.: Sábado às 20h / Hoje das 14h às 15h')
          .setRequired(false)
      )
    );

  await interaction.showModal(modal);
}

/**
 * Passo 2: recebe o formulário preenchido e publica o aviso no canal escolhido.
 */
export async function handleAnnounceModal(
  interaction: ModalSubmitInteraction,
  env: AppEnv
): Promise<void> {
  if (!interaction.guild) return;

  const key = interaction.customId.slice(ANNOUNCE_MODAL_PREFIX.length);
  const state = pending.get(key);
  pending.delete(key);

  if (!state) {
    await interaction.reply({
      content: 'Esse formulário expirou. Use `/aviso` novamente.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const channel = (await interaction.guild.channels.fetch(state.channelId).catch(() => null)) as
    | TextChannel
    | NewsChannel
    | null;
  if (!channel || !channel.isTextBased()) {
    await interaction.editReply('Não encontrei o canal de destino do aviso.');
    return;
  }

  const title = interaction.fields.getTextInputValue('titulo').trim();
  const body = interaction.fields.getTextInputValue('mensagem').trim();
  const version = interaction.fields.getTextInputValue('versao').trim();
  const when = interaction.fields.getTextInputValue('quando').trim();
  const info = ANNOUNCE_TYPES[state.type];

  const embed = new EmbedBuilder()
    .setColor(info.color)
    .setAuthor({
      name: `${info.label} • ${env.mcServerName}`,
      iconURL: interaction.guild.iconURL() ?? undefined,
    })
    .setTitle(`${info.emoji} ${title}`.slice(0, 256))
    .setDescription(body)
    .setFooter({
      text: `Publicado por ${interaction.user.displayName}`,
      iconURL: interaction.user.displayAvatarURL(),
    })
    .setTimestamp();

  if (version) embed.addFields({ name: '📦 Versão do servidor', value: `\`${version}\``, inline: true });
  if (when) embed.addFields({ name: '🗓️ Quando', value: when, inline: true });
  // URLs de anexos do Discord expiram; reenviamos a imagem como arquivo próprio da mensagem.
  const files: AttachmentBuilder[] = [];
  if (state.imageUrl) {
    try {
      const res = await fetch(state.imageUrl, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ext = (state.imageName?.split('.').pop() ?? 'png').toLowerCase();
      const fileName = `aviso.${ext}`;
      files.push(new AttachmentBuilder(Buffer.from(await res.arrayBuffer()), { name: fileName }));
      embed.setImage(`attachment://${fileName}`);
    } catch (err) {
      console.warn('[Aviso] Não foi possível baixar a imagem anexada:', err);
    }
  }

  let content: string | undefined;
  let allowedMentions: { roles?: string[]; parse?: ('everyone')[] } = { roles: [] };
  if (state.mention === 'everyone') {
    content = '@everyone';
    allowedMentions = { parse: ['everyone'] };
  } else if (state.mention === 'aldeoes') {
    const aldeao = resolveCoreRoles(interaction.guild, env).aldeao;
    if (aldeao) {
      content = `${aldeao}`;
      allowedMentions = { roles: [aldeao.id] };
    }
  }

  try {
    const message = await channel.send({ content, embeds: [embed], files, allowedMentions });
    if (channel.type === ChannelType.GuildAnnouncement) {
      await message.crosspost().catch(() => undefined);
    }
    await interaction.editReply(`✅ Aviso publicado em <#${channel.id}>: ${message.url}`);
  } catch (err) {
    console.error('[Aviso] Falha ao publicar:', err);
    await interaction.editReply(
      `❌ Não consegui publicar em <#${channel.id}>. Verifique se o bot pode enviar mensagens lá.`
    );
  }
}
