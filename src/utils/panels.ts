import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  EmbedBuilder,
  GuildMember,
  Message,
  MessageCreateOptions,
  MessageEditOptions,
  TextChannel,
} from 'discord.js';
import type { AppEnv } from '../config/env';

export const VERIFY_BUTTON_ID = 'verify_accept_rules';
export const RULES_EMBED_FOOTER = 'Overworld SMP • Verificação de Regras';
export const INFO_EMBED_FOOTER = 'Overworld SMP • Dados de Conexão';

export interface PanelPayload {
  embeds: EmbedBuilder[];
  components?: ActionRowBuilder<ButtonBuilder>[];
}

/**
 * Monta o painel de regras + botao de verificacao que libera o cargo Aldeao.
 */
export function buildRulesPanel(env: AppEnv): PanelPayload {
  const embed = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle(`📜 Regras da Vila — ${env.mcServerName}`)
    .setDescription(
      [
        'Bem-vindo(a)! Para manter nosso Survival SMP divertido e justo para todos, leia e concorde com as regras abaixo antes de acessar os demais canais:',
        '',
        '**1. Respeito acima de tudo** — Nada de ofensas, preconceito, assédio ou brigas tóxicas no Discord ou no jogo.',
        '**2. Sem Griefing ou Roubo** — Não destrua construções, não mexa em baús alheios e não roube itens sem permissão.',
        '**3. Jogo Limpo (Sem Hacks/X-Ray)** — Proibido uso de cheats, X-Ray, dupes ou mods que deem vantagem injusta.',
        '**4. PvP apenas combinado** — Combates entre jogadores só quando ambos concordarem.',
        '**5. Preserve o mapa** — Evite lag machines, replante árvores próximas à vila e tape buracos de Creeper.',
        '**6. Respeite os canais** — Use coordenadas, trocas e construções nos canais corretos.',
        '',
        `Clique no botão abaixo para confirmar que leu as regras e receber o cargo **${env.roleAldeaoName}**.`,
      ].join('\n')
    )
    .setFooter({ text: RULES_EMBED_FOOTER });

  const verifyButton = new ButtonBuilder()
    .setCustomId(VERIFY_BUTTON_ID)
    .setLabel('Aceitar Regras e Entrar')
    .setEmoji('✅')
    .setStyle(ButtonStyle.Success);

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(verifyButton);

  return {
    embeds: [embed],
    components: [row],
  };
}

/**
 * Monta o painel com IP, porta, versao e dicas de conexao ao Minecraft.
 */
export function buildInfoPanel(env: AppEnv): PanelPayload {
  const hostDisplay = env.mcHost
    ? env.mcPort === 25565 && env.mcEdition === 'java'
      ? `\`${env.mcHost}\``
      : `\`${env.mcHost}:${env.mcPort}\``
    : '`Em breve — o Rei definirá o IP aqui`';

  const embed = new EmbedBuilder()
    .setColor(0x3498db)
    .setTitle(`🌐 Como Entrar — ${env.mcServerName}`)
    .setDescription(
      'Abaixo estão as informações oficiais para se conectar ao nosso servidor Survival:'
    )
    .addFields(
      { name: '🖥️ IP do Servidor', value: hostDisplay, inline: true },
      { name: '🔌 Porta', value: `\`${env.mcPort}\``, inline: true },
      { name: '🎮 Edição', value: env.mcEdition.toUpperCase(), inline: true },
      { name: '📦 Versão Recomendada', value: `\`${env.mcVersion}\``, inline: true },
      {
        name: '💡 Comandos Úteis no Discord',
        value:
          'Use `/ip` para copiar o endereço, `/status` para ver quem está online, `/tocar` para ouvir música na call e `/ajuda` para ver todos os comandos.',
        inline: false,
      }
    )
    .setFooter({ text: INFO_EMBED_FOOTER });

  return { embeds: [embed] };
}

/**
 * Monta o embed tematico de boas-vindas postado apos o jogador aceitar as regras.
 */
export function buildWelcomeEmbed(
  member: GuildMember,
  env: AppEnv,
  infoChannelId?: string,
  generalChannelId?: string
): EmbedBuilder {
  const infoMention = infoChannelId ? `<#${infoChannelId}>` : '`#ip-e-avisos`';
  const generalMention = generalChannelId ? `<#${generalChannelId}>` : '`#chat-geral`';

  return new EmbedBuilder()
    .setColor(0x57f287)
    .setTitle(`🏠 Um novo Aldeão chegou ao ${env.mcServerName}!`)
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .setDescription(
      [
        `Seja muito bem-vindo(a), ${member}!`,
        '',
        `• Pegue o IP e a versão do servidor em ${infoMention}`,
        `• Dê um oi para a galera em ${generalMention}`,
        '• Use `/status` a qualquer momento para checar o servidor!',
      ].join('\n')
    )
    .setFooter({ text: `Membro #${member.guild.memberCount}` })
    .setTimestamp();
}

/**
 * Verifica se uma mensagem contem um botao com o customId especificado.
 */
export function messageHasButton(msg: Message, customId: string): boolean {
  return msg.components.some(
    (row) =>
      row.type === ComponentType.ActionRow &&
      row.components.some((c) => 'customId' in c && c.customId === customId)
  );
}

/**
 * Atualiza uma mensagem existente do bot que corresponda ao predicado, ou envia uma nova.
 */
export async function upsertPanelMessage(
  channel: TextChannel,
  botUserId: string,
  matchPredicate: (msg: Message) => boolean,
  payload: PanelPayload
): Promise<'updated' | 'created'> {
  const recent = await channel.messages.fetch({ limit: 30 });
  const existing = recent.find(
    (msg) => msg.author.id === botUserId && matchPredicate(msg)
  );

  if (existing) {
    const editOptions: MessageEditOptions = {
      embeds: payload.embeds,
      components: payload.components ?? [],
    };
    await existing.edit(editOptions);
    return 'updated';
  }

  const createOptions: MessageCreateOptions = {
    embeds: payload.embeds,
    components: payload.components ?? [],
  };
  await channel.send(createOptions);
  return 'created';
}
