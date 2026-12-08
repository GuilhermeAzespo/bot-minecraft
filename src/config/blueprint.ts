import {
  ChannelType,
  OverwriteResolvable,
  PermissionFlagsBits,
  PermissionResolvable,
} from 'discord.js';
import type { AppEnv } from './env';
import type { CoreRoles } from '../utils/roles';

export type ChannelPreset =
  | 'rules-gate'
  | 'info-readonly'
  | 'announcements'
  | 'smp-text'
  | 'smp-voice'
  | 'afk-voice'
  | 'staff-text'
  | 'staff-voice';

export interface RoleBlueprintSpec {
  key: 'everyone' | 'rei' | 'guardiao' | 'aldeao';
  displayName: string;
  permissions: PermissionResolvable[];
  hoist?: boolean;
  mentionable?: boolean;
}

export interface ChannelBlueprintSpec {
  name: string;
  type: ChannelType.GuildText | ChannelType.GuildVoice;
  preset: ChannelPreset;
  topic?: string;
}

export interface CategoryBlueprintSpec {
  name: string;
  channels: ChannelBlueprintSpec[];
}

export const CHANNELS = {
  REGRAS: '📜・regras-vanilla',
  BOAS_VINDAS: '👋・bem-vindo',
  IP_E_INFO: '📢・ip-e-avisos',
  STATUS_SERVIDOR: '🟢・status-servidor',
  ATUALIZACOES_MC: '🆕・atualizações-mc',
  CHAT_GERAL: '💬・chat-geral',
  COORDENADAS: '🧭・localizações',
  CONSTRUCOES: '📸・prints-e-builds',
  TROCAS: '💎・trocas-e-lojas',
  MUSICAS: '🎵・músicas',
  LOBBY: '🔊 Lobby',
  JOGANDO: '⛏️-jogos--jogando',
  AFK: '💤-afk',
  CHAT_STAFF: '🛡️・chat-staff',
  LOGS_SERVIDOR: '📋・logs-servidor',
  SALA_CONSELHO: '🔊 Sala do Conselho',
} as const;

/**
 * Define as permissoes base de cada cargo do servidor Minecraft SMP.
 */
export function getRoleBlueprints(env: AppEnv): RoleBlueprintSpec[] {
  const aldeaoPermissions: PermissionResolvable[] = [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.SendMessagesInThreads,
    PermissionFlagsBits.CreatePublicThreads,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.AttachFiles,
    PermissionFlagsBits.AddReactions,
    PermissionFlagsBits.UseExternalEmojis,
    PermissionFlagsBits.UseExternalStickers,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.Connect,
    PermissionFlagsBits.Speak,
    PermissionFlagsBits.Stream,
    PermissionFlagsBits.UseVAD,
    PermissionFlagsBits.UseSoundboard,
    PermissionFlagsBits.UseExternalSounds,
    PermissionFlagsBits.ChangeNickname,
    PermissionFlagsBits.UseApplicationCommands,
  ];

  if (env.allowAldeaoInvite) {
    aldeaoPermissions.push(PermissionFlagsBits.CreateInstantInvite);
  }

  return [
    {
      key: 'everyone',
      displayName: '@everyone',
      // Apenas ReadMessageHistory; sem ViewChannel para restringir novatos ao canal de regras
      permissions: [PermissionFlagsBits.ReadMessageHistory],
    },
    {
      key: 'rei',
      displayName: env.roleReiName,
      permissions: [PermissionFlagsBits.Administrator],
      hoist: true,
      mentionable: false,
    },
    {
      key: 'guardiao',
      displayName: env.roleGuardiaoName,
      permissions: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.ManageThreads,
        PermissionFlagsBits.KickMembers,
        PermissionFlagsBits.BanMembers,
        PermissionFlagsBits.ModerateMembers,
        PermissionFlagsBits.MuteMembers,
        PermissionFlagsBits.DeafenMembers,
        PermissionFlagsBits.MoveMembers,
        PermissionFlagsBits.ManageNicknames,
        PermissionFlagsBits.ViewAuditLog,
        PermissionFlagsBits.MentionEveryone,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.SendMessagesInThreads,
        PermissionFlagsBits.CreatePublicThreads,
        PermissionFlagsBits.CreatePrivateThreads,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.AddReactions,
        PermissionFlagsBits.UseExternalEmojis,
        PermissionFlagsBits.UseExternalStickers,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.Connect,
        PermissionFlagsBits.Speak,
        PermissionFlagsBits.Stream,
        PermissionFlagsBits.UseVAD,
        PermissionFlagsBits.PrioritySpeaker,
        PermissionFlagsBits.UseApplicationCommands,
        PermissionFlagsBits.ChangeNickname,
        PermissionFlagsBits.CreateInstantInvite,
      ],
      hoist: true,
      mentionable: true,
    },
    {
      key: 'aldeao',
      displayName: env.roleAldeaoName,
      permissions: aldeaoPermissions,
      hoist: true,
      mentionable: false,
    },
  ];
}

/**
 * Estrutura recomendada de categorias e canais para um servidor Survival SMP.
 */
export const SERVER_BLUEPRINT: CategoryBlueprintSpec[] = [
  {
    name: '📌 INFORMAÇÕES',
    channels: [
      {
        name: CHANNELS.BOAS_VINDAS,
        type: ChannelType.GuildText,
        preset: 'info-readonly',
        topic: 'Boas-vindas aos novos Aldeões do Amigos Vanilla!',
      },
      {
        name: CHANNELS.REGRAS,
        type: ChannelType.GuildText,
        preset: 'rules-gate',
        topic: 'Leia as regras e clique no botão abaixo para liberar acesso ao servidor.',
      },
      {
        name: CHANNELS.IP_E_INFO,
        type: ChannelType.GuildText,
        preset: 'announcements',
        topic: 'IP do servidor, avisos oficiais, atualizações e eventos.',
      },
      {
        name: CHANNELS.STATUS_SERVIDOR,
        type: ChannelType.GuildText,
        preset: 'info-readonly',
        topic: 'Status ao vivo do servidor Minecraft Amigos Vanilla.',
      },
      {
        name: CHANNELS.ATUALIZACOES_MC,
        type: ChannelType.GuildText,
        preset: 'announcements',
        topic: 'Novas versões e snapshots do Minecraft, postadas automaticamente pelo bot.',
      },
    ],
  },
  {
    name: '🌍 MUNDO VANILLA',
    channels: [
      {
        name: CHANNELS.CHAT_GERAL,
        type: ChannelType.GuildText,
        preset: 'smp-text',
        topic: 'Conversa livre sobre o servidor e Minecraft.',
      },
      {
        name: CHANNELS.COORDENADAS,
        type: ChannelType.GuildText,
        preset: 'smp-text',
        topic: 'Compartilhe coordenadas de bases, vilas, portais e farms.',
      },
      {
        name: CHANNELS.CONSTRUCOES,
        type: ChannelType.GuildText,
        preset: 'smp-text',
        topic: 'Prints e ideias das suas construções no Overworld.',
      },
      {
        name: CHANNELS.TROCAS,
        type: ChannelType.GuildText,
        preset: 'smp-text',
        topic: 'Negocie itens, minérios e serviços com outros Aldeões.',
      },
      {
        name: CHANNELS.MUSICAS,
        type: ChannelType.GuildText,
        preset: 'smp-text',
        topic: 'Compartilhe suas músicas! Use /tocar para ouvir na call ou /radio para uma rádio sem parar.',
      },
    ],
  },
  {
    name: '🔊 CANAIS DE VOZ',
    channels: [
      {
        name: CHANNELS.LOBBY,
        type: ChannelType.GuildVoice,
        preset: 'smp-voice',
      },
      {
        name: CHANNELS.JOGANDO,
        type: ChannelType.GuildVoice,
        preset: 'smp-voice',
      },
      {
        name: CHANNELS.AFK,
        type: ChannelType.GuildVoice,
        preset: 'afk-voice',
      },
    ],
  },
  {
    name: '🛡️ ADMINISTRAÇÃO',
    channels: [
      {
        name: CHANNELS.CHAT_STAFF,
        type: ChannelType.GuildText,
        preset: 'staff-text',
        topic: 'Coordenação entre Rei e Guardiões.',
      },
      {
        name: CHANNELS.LOGS_SERVIDOR,
        type: ChannelType.GuildText,
        preset: 'staff-text',
        topic: 'Registros automáticos de entradas, verificações e status.',
      },
      {
        name: CHANNELS.SALA_CONSELHO,
        type: ChannelType.GuildVoice,
        preset: 'staff-voice',
      },
    ],
  },
];

/**
 * Constroi os PermissionOverwrites para um preset de canal considerando os cargos existentes.
 */
export function buildOverwritesForPreset(
  preset: ChannelPreset,
  roles: CoreRoles,
  botMemberId?: string
): OverwriteResolvable[] {
  const overwrites: OverwriteResolvable[] = [];
  const everyoneId = roles.everyone.id;
  const aldeaoId = roles.aldeao?.id;
  const guardiaoId = roles.guardiao?.id;

  const addBotAccess = (isVoice: boolean) => {
    if (!botMemberId) return;
    overwrites.push({
      id: botMemberId,
      allow: isVoice
        ? [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak]
        : [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.EmbedLinks,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.ManageMessages,
          ],
    });
  };

  switch (preset) {
    case 'rules-gate':
      overwrites.push({
        id: everyoneId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.AddReactions,
          PermissionFlagsBits.CreatePublicThreads,
          PermissionFlagsBits.CreatePrivateThreads,
        ],
      });
      if (guardiaoId) {
        overwrites.push({
          id: guardiaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ManageMessages,
          ],
        });
      }
      addBotAccess(false);
      break;

    case 'info-readonly':
      overwrites.push({
        id: everyoneId,
        deny: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.AddReactions,
          PermissionFlagsBits.CreatePublicThreads,
          PermissionFlagsBits.CreatePrivateThreads,
        ],
      });
      if (aldeaoId) {
        overwrites.push({
          id: aldeaoId,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
          deny: [
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.AddReactions,
            PermissionFlagsBits.CreatePublicThreads,
            PermissionFlagsBits.CreatePrivateThreads,
          ],
        });
      }
      if (guardiaoId) {
        overwrites.push({
          id: guardiaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ManageMessages,
          ],
        });
      }
      addBotAccess(false);
      break;

    case 'announcements':
      overwrites.push({
        id: everyoneId,
        deny: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.AddReactions,
          PermissionFlagsBits.CreatePublicThreads,
          PermissionFlagsBits.CreatePrivateThreads,
        ],
      });
      if (aldeaoId) {
        overwrites.push({
          id: aldeaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AddReactions,
          ],
          deny: [
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.CreatePublicThreads,
            PermissionFlagsBits.CreatePrivateThreads,
          ],
        });
      }
      if (guardiaoId) {
        overwrites.push({
          id: guardiaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ManageMessages,
          ],
        });
      }
      addBotAccess(false);
      break;

    case 'smp-text':
      overwrites.push({
        id: everyoneId,
        deny: [PermissionFlagsBits.ViewChannel],
      });
      if (aldeaoId) {
        overwrites.push({
          id: aldeaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        });
      }
      if (guardiaoId) {
        overwrites.push({
          id: guardiaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ManageMessages,
          ],
        });
      }
      addBotAccess(false);
      break;

    case 'smp-voice':
      overwrites.push({
        id: everyoneId,
        deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
      });
      if (aldeaoId) {
        overwrites.push({
          id: aldeaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.Connect,
            PermissionFlagsBits.Speak,
            PermissionFlagsBits.Stream,
          ],
        });
      }
      if (guardiaoId) {
        overwrites.push({
          id: guardiaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.Connect,
            PermissionFlagsBits.Speak,
            PermissionFlagsBits.MoveMembers,
            PermissionFlagsBits.MuteMembers,
          ],
        });
      }
      addBotAccess(true);
      break;

    case 'afk-voice':
      overwrites.push({
        id: everyoneId,
        deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
      });
      if (aldeaoId) {
        overwrites.push({
          id: aldeaoId,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
          deny: [PermissionFlagsBits.Speak, PermissionFlagsBits.Stream],
        });
      }
      if (guardiaoId) {
        overwrites.push({
          id: guardiaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.Connect,
            PermissionFlagsBits.MoveMembers,
          ],
        });
      }
      addBotAccess(true);
      break;

    case 'staff-text':
      overwrites.push({
        id: everyoneId,
        deny: [PermissionFlagsBits.ViewChannel],
      });
      if (aldeaoId) {
        overwrites.push({
          id: aldeaoId,
          deny: [PermissionFlagsBits.ViewChannel],
        });
      }
      if (guardiaoId) {
        overwrites.push({
          id: guardiaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.ManageMessages,
          ],
        });
      }
      addBotAccess(false);
      break;

    case 'staff-voice':
      overwrites.push({
        id: everyoneId,
        deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
      });
      if (aldeaoId) {
        overwrites.push({
          id: aldeaoId,
          deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
        });
      }
      if (guardiaoId) {
        overwrites.push({
          id: guardiaoId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.Connect,
            PermissionFlagsBits.Speak,
            PermissionFlagsBits.Stream,
          ],
        });
      }
      addBotAccess(true);
      break;
  }

  return overwrites;
}

/**
 * Resolve o preset predominante para uma categoria com base em seu primeiro canal.
 */
export function buildCategoryOverwrites(
  category: CategoryBlueprintSpec,
  roles: CoreRoles,
  botMemberId?: string
): OverwriteResolvable[] {
  const nameLower = category.name.toLowerCase();
  if (nameLower.includes('admin')) {
    return buildOverwritesForPreset('staff-text', roles, botMemberId);
  }
  if (
    nameLower.includes('inform') ||
    nameLower.includes('início') ||
    nameLower.includes('inicio')
  ) {
    // Categoria visivel para @everyone para que o canal de regras apareca dentro dela;
    // os demais canais da categoria bloqueiam @everyone explicitamente.
    return [
      {
        id: roles.everyone.id,
        allow: [PermissionFlagsBits.ViewChannel],
        deny: [PermissionFlagsBits.SendMessages],
      },
      ...(roles.aldeao
        ? [{ id: roles.aldeao.id, allow: [PermissionFlagsBits.ViewChannel] }]
        : []),
      ...(roles.guardiao
        ? [
            {
              id: roles.guardiao.id,
              allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
            },
          ]
        : []),
    ];
  }
  if (nameLower.includes('voz')) {
    return buildOverwritesForPreset('smp-voice', roles, botMemberId);
  }
  return buildOverwritesForPreset('smp-text', roles, botMemberId);
}
