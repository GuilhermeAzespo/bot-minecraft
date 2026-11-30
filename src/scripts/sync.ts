import {
  CategoryChannel,
  ChannelType,
  Client,
  GatewayIntentBits,
  GuildBasedChannel,
  PermissionsBitField,
  Role,
  TextChannel,
  VoiceChannel,
} from 'discord.js';
import { loadEnv } from '../config/env';
import {
  buildCategoryOverwrites,
  buildOverwritesForPreset,
  CHANNELS,
  getRoleBlueprints,
  SERVER_BLUEPRINT,
} from '../config/blueprint';
import {
  findChannelByName,
  normalizeName,
  resolveCoreRoles,
} from '../utils/roles';
import {
  buildStatusEmbed,
  queryMinecraftServer,
  STATUS_EMBED_FOOTER,
} from '../utils/minecraft';
import {
  buildInfoPanel,
  buildRulesPanel,
  INFO_EMBED_FOOTER,
  messageHasButton,
  RULES_EMBED_FOOTER,
  upsertPanelMessage,
  VERIFY_BUTTON_ID,
} from '../utils/panels';

function samePermissions(role: Role, expected: PermissionsBitField): boolean {
  return role.permissions.bitfield === expected.bitfield;
}

async function runSync(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const env = loadEnv();

  console.log('\n============================================================');
  console.log(
    apply
      ? 'SYNC DE SERVIDOR (MODO --apply: ALTERAÇÕES SERÃO APLICADAS)'
      : 'SYNC DE SERVIDOR (MODO DRY-RUN: APENAS SIMULAÇÃO, NADA SERÁ ALTERADO)'
  );
  console.log('============================================================\n');

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  try {
    await client.login(env.discordToken);
    const guild = await client.guilds.fetch(env.discordGuildId);
    await guild.roles.fetch();
    await guild.channels.fetch();
    if (client.user) {
      await guild.members.fetch(client.user.id).catch(() => null);
    }

    const me = guild.members.me;
    const botPos = me?.roles.highest.position ?? -1;
    const botMemberId = me?.id;

    let coreRoles = resolveCoreRoles(guild, env);

    // 1. Sincronizar cargos
    console.log('--- 1. CARGOS ---');
    const roleSpecs = getRoleBlueprints(env);

    for (const spec of roleSpecs) {
      const expectedPerms = new PermissionsBitField(spec.permissions);
      let role: Role | null =
        spec.key === 'everyone'
          ? coreRoles.everyone
          : coreRoles[spec.key];

      if (!role) {
        if (apply) {
          const created = await guild.roles.create({
            name: spec.displayName,
            permissions: expectedPerms,
            hoist: spec.hoist ?? false,
            mentionable: spec.mentionable ?? false,
            reason: 'Sync Overworld SMP',
          });
          console.log(`[CRIAR] Cargo "${created.name}" criado.`);
          role = created;
          await guild.roles.fetch();
          coreRoles = resolveCoreRoles(guild, env);
        } else {
          console.log(`[DRY-RUN CRIAR] Cargo "${spec.displayName}" seria criado.`);
        }
        continue;
      }

      if (spec.key !== 'everyone' && botPos <= role.position) {
        console.log(
          `[IGNORADO] Cargo "${role.name}" (pos ${role.position}) está acima ou igual ao bot (pos ${botPos}). Mova o cargo do bot para cima se quiser gerenciá-lo.`
        );
        continue;
      }

      const needsPermUpdate = !samePermissions(role, expectedPerms);
      const needsHoistUpdate =
        spec.hoist !== undefined && role.hoist !== spec.hoist;
      const needsMentionUpdate =
        spec.mentionable !== undefined && role.mentionable !== spec.mentionable;

      if (!needsPermUpdate && !needsHoistUpdate && !needsMentionUpdate) {
        console.log(`[OK] Cargo "${role.name}" já está alinhado.`);
        continue;
      }

      if (apply) {
        await role.edit({
          permissions: expectedPerms,
          ...(spec.hoist !== undefined ? { hoist: spec.hoist } : {}),
          ...(spec.mentionable !== undefined
            ? { mentionable: spec.mentionable }
            : {}),
          reason: 'Sync Overworld SMP',
        });
        console.log(`[ATUALIZADO] Cargo "${role.name}" atualizado.`);
      } else {
        console.log(
          `[DRY-RUN ATUALIZAR] Cargo "${role.name}" teria permissões/opções atualizadas.`
        );
      }
    }

    // 2. Sincronizar categorias e canais
    console.log('\n--- 2. CATEGORIAS E CANAIS ---');
    const touchedChannelIds = new Set<string>();
    let afkChannel: VoiceChannel | null = null;
    let rulesChannel: TextChannel | null = null;
    let infoChannel: TextChannel | null = null;
    let statusChannel: TextChannel | null = null;

    for (const catSpec of SERVER_BLUEPRINT) {
      let category = findChannelByName(
        guild,
        catSpec.name,
        ChannelType.GuildCategory
      ) as CategoryChannel | null;

      const catOverwrites = buildCategoryOverwrites(catSpec, coreRoles, botMemberId);

      if (!category) {
        if (apply) {
          category = await guild.channels.create({
            name: catSpec.name,
            type: ChannelType.GuildCategory,
            permissionOverwrites: catOverwrites,
            reason: 'Sync Overworld SMP',
          });
          console.log(`[CRIAR CATEGORIA] ${category.name}`);
        } else {
          console.log(`[DRY-RUN CRIAR CATEGORIA] ${catSpec.name}`);
        }
      } else {
        touchedChannelIds.add(category.id);
        if (apply) {
          await category.permissionOverwrites.set(
            catOverwrites,
            'Sync Overworld SMP'
          );
          console.log(`[ATUALIZAR CATEGORIA] ${category.name}`);
        } else {
          console.log(
            `[DRY-RUN ATUALIZAR CATEGORIA] Reaproveitaria "${category.name}"`
          );
        }
      }

      if (category) touchedChannelIds.add(category.id);

      for (const chSpec of catSpec.channels) {
        const existing = findChannelByName(
          guild,
          chSpec.name,
          chSpec.type,
          category?.id
        ) as GuildBasedChannel | null;

        const overwrites = buildOverwritesForPreset(
          chSpec.preset,
          coreRoles,
          botMemberId
        );

        if (!existing) {
          if (apply) {
            const created = await guild.channels.create({
              name: chSpec.name,
              type: chSpec.type,
              parent: category?.id,
              topic: chSpec.type === ChannelType.GuildText ? chSpec.topic : undefined,
              permissionOverwrites: overwrites,
              reason: 'Sync Overworld SMP',
            });
            touchedChannelIds.add(created.id);
            console.log(`  [CRIAR CANAL] ${created.name} (${chSpec.preset})`);

            if (normalizeName(chSpec.name) === normalizeName(CHANNELS.AFK)) {
              afkChannel = created as VoiceChannel;
            }
            if (normalizeName(chSpec.name) === normalizeName(CHANNELS.REGRAS)) {
              rulesChannel = created as TextChannel;
            }
            if (normalizeName(chSpec.name) === normalizeName(CHANNELS.IP_E_INFO)) {
              infoChannel = created as TextChannel;
            }
            if (normalizeName(chSpec.name) === normalizeName(CHANNELS.STATUS_SERVIDOR)) {
              statusChannel = created as TextChannel;
            }
          } else {
            console.log(
              `  [DRY-RUN CRIAR CANAL] ${chSpec.name} (${chSpec.preset}) em ${catSpec.name}`
            );
          }
          continue;
        }

        touchedChannelIds.add(existing.id);

        if (apply) {
          if (existing.type === ChannelType.GuildText) {
            const textCh = existing as TextChannel;
            await textCh.edit({
              parent: category?.id ?? textCh.parentId,
              topic: chSpec.topic ?? textCh.topic ?? undefined,
              permissionOverwrites: overwrites,
              reason: 'Sync Overworld SMP',
            });
            if (normalizeName(chSpec.name) === normalizeName(CHANNELS.REGRAS)) {
              rulesChannel = textCh;
            }
            if (normalizeName(chSpec.name) === normalizeName(CHANNELS.IP_E_INFO)) {
              infoChannel = textCh;
            }
            if (normalizeName(chSpec.name) === normalizeName(CHANNELS.STATUS_SERVIDOR)) {
              statusChannel = textCh;
            }
          } else if (existing.type === ChannelType.GuildVoice) {
            const voiceCh = existing as VoiceChannel;
            await voiceCh.edit({
              parent: category?.id ?? voiceCh.parentId,
              permissionOverwrites: overwrites,
              reason: 'Sync Overworld SMP',
            });
            if (normalizeName(chSpec.name) === normalizeName(CHANNELS.AFK)) {
              afkChannel = voiceCh;
            }
          }
          console.log(
            `  [ATUALIZAR CANAL] ${existing.name} -> preset=${chSpec.preset}`
          );
        } else {
          console.log(
            `  [DRY-RUN ATUALIZAR CANAL] Reaproveitaria "${existing.name}" (preset=${chSpec.preset})`
          );
        }
      }
    }

    // 3. Configurar canal AFK e paineis quando em --apply
    if (apply) {
      if (afkChannel && guild.afkChannelId !== afkChannel.id) {
        await guild
          .edit({ afkChannel: afkChannel.id, afkTimeout: 900 })
          .catch((err) =>
            console.warn('[AVISO] Não foi possível definir canal AFK:', err.message)
          );
        console.log(`\n[SERVIDOR] Canal AFK definido para "${afkChannel.name}" (15 min).`);
      }

      if (rulesChannel && client.user) {
        const res = await upsertPanelMessage(
          rulesChannel,
          client.user.id,
          (msg) =>
            msg.embeds.some((e) => e.footer?.text === RULES_EMBED_FOOTER) ||
            messageHasButton(msg, VERIFY_BUTTON_ID),
          buildRulesPanel(env)
        );
        console.log(
          `[PAINEL] Painel de regras ${res === 'created' ? 'criado' : 'atualizado'} em #${rulesChannel.name}.`
        );
      }

      if (infoChannel && client.user) {
        const res = await upsertPanelMessage(
          infoChannel,
          client.user.id,
          (msg) => msg.embeds.some((e) => e.footer?.text === INFO_EMBED_FOOTER),
          buildInfoPanel(env)
        );
        console.log(
          `[PAINEL] Painel de IP/Info ${res === 'created' ? 'criado' : 'atualizado'} em #${infoChannel.name}.`
        );
      }

      if (statusChannel && client.user) {
        const mcStatus = await queryMinecraftServer(env);
        const statusEmbed = buildStatusEmbed(env, mcStatus);
        const res = await upsertPanelMessage(
          statusChannel,
          client.user.id,
          (msg) => msg.embeds.some((e) => e.footer?.text === STATUS_EMBED_FOOTER),
          { embeds: [statusEmbed] }
        );
        console.log(
          `[PAINEL] Painel de status ${res === 'created' ? 'criado' : 'atualizado'} em #${statusChannel.name} (online=${mcStatus.online}).`
        );
      }
    }

    // 4. Listar canais existentes que nao fazem parte do blueprint (nunca deleta automaticamente)
    await guild.channels.fetch();
    const extraChannels = [...guild.channels.cache.values()].filter(
      (ch) => !touchedChannelIds.has(ch.id)
    );

    console.log('\n--- 3. CANAIS EXTRAS NÃO ALTERADOS ---');
    if (extraChannels.length === 0) {
      console.log('Nenhum canal extra fora do blueprint.');
    } else {
      console.log(
        'Os canais abaixo já existiam e NÃO foram removidos nem alterados automaticamente:'
      );
      for (const ch of extraChannels) {
        console.log(`  • ${ch.name} (${ch.id})`);
      }
    }

    if (!apply) {
      console.log(
        '\nSimulação concluída! Para aplicar essas mudanças no Discord, rode:\n  npm run sync -- --apply\n'
      );
    } else {
      console.log('\nSincronização concluída com sucesso!\n');
    }
  } finally {
    client.destroy();
  }
}

runSync().catch((err) => {
  console.error('[Sync] Erro:', err);
  process.exit(1);
});
