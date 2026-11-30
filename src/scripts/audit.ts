import fs from 'node:fs';
import path from 'node:path';
import {
  ChannelType,
  Client,
  GatewayIntentBits,
  NonThreadGuildBasedChannel,
  PermissionFlagsBits,
} from 'discord.js';
import { loadEnv } from '../config/env';
import { resolveCoreRoles } from '../utils/roles';

function channelTypeLabel(type: ChannelType): string {
  switch (type) {
    case ChannelType.GuildCategory:
      return 'Categoria';
    case ChannelType.GuildText:
      return 'Texto';
    case ChannelType.GuildVoice:
      return 'Voz';
    case ChannelType.GuildAnnouncement:
      return 'Anúncios';
    case ChannelType.GuildForum:
      return 'Fórum';
    case ChannelType.GuildStageVoice:
      return 'Palco';
    default:
      return `Tipo(${type})`;
  }
}

async function runAudit(): Promise<void> {
  const env = loadEnv();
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
    const coreRoles = resolveCoreRoles(guild, env);

    console.log('\n============================================================');
    console.log(`AUDITORIA DO SERVIDOR: ${guild.name} (${guild.id})`);
    console.log('============================================================');
    console.log(`Membros: ${guild.memberCount}`);
    console.log(
      `Canal do sistema: ${guild.systemChannel ? `#${guild.systemChannel.name}` : 'Nenhum'}`
    );
    console.log(
      `Canal AFK: ${guild.afkChannel ? `#${guild.afkChannel.name} (${guild.afkTimeout}s)` : 'Nenhum'}`
    );
    console.log(
      `Cargo mais alto do bot: ${me ? `${me.roles.highest.name} (pos ${botPos})` : 'Desconhecido'}`
    );

    console.log('\n--- HIERARQUIA DE CARGOS PRINCIPAIS ---');
    for (const [label, role] of [
      ['Rei', coreRoles.rei],
      ['Guardião', coreRoles.guardiao],
      ['Aldeão', coreRoles.aldeao],
    ] as const) {
      if (!role) {
        console.log(`[FALTA] ${label}: não encontrado`);
      } else {
        const manageable = botPos > role.position;
        console.log(
          `[${manageable ? 'OK' : 'AVISO'}] ${label}: "${role.name}" (id=${role.id}, pos=${role.position})${
            manageable ? '' : ' -> Bot está ABAIXO ou IGUAL a este cargo!'
          }`
        );
      }
    }

    console.log('\n--- TODOS OS CARGOS (por posição) ---');
    const sortedRoles = [...guild.roles.cache.values()].sort(
      (a, b) => b.position - a.position
    );
    for (const role of sortedRoles) {
      const perms = role.permissions.toArray();
      console.log(
        `• [pos ${role.position}] ${role.name} (${role.id}) | hoist=${role.hoist} | mentionable=${role.mentionable}`
      );
      console.log(`  Permissões (${perms.length}): ${perms.join(', ') || 'Nenhuma'}`);
    }

    console.log('\n--- CANAIS E SOBRESCRITAS DE PERMISSÃO ---');
    const allChannels = [...guild.channels.cache.values()].filter(
      (ch): ch is NonThreadGuildBasedChannel => !ch.isThread()
    );

    const resolveTargetName = (id: string, type: number): string => {
      if (type === 0) {
        return guild.roles.cache.get(id)?.name ?? `Role(${id})`;
      }
      return `Member(${id})`;
    };

    const categories = allChannels
      .filter((c) => c.type === ChannelType.GuildCategory)
      .sort((a, b) => a.rawPosition - b.rawPosition);
    const uncategorized = allChannels
      .filter((c) => c.type !== ChannelType.GuildCategory && !c.parentId)
      .sort((a, b) => a.rawPosition - b.rawPosition);

    const printChannel = (ch: NonThreadGuildBasedChannel, indent = '') => {
      console.log(
        `${indent}• [${channelTypeLabel(ch.type)}] ${ch.name} (${ch.id})`
      );
      for (const ow of ch.permissionOverwrites.cache.values()) {
        const target = resolveTargetName(ow.id, ow.type);
        const allow = ow.allow.toArray();
        const deny = ow.deny.toArray();
        if (allow.length === 0 && deny.length === 0) continue;
        console.log(
          `${indent}    ↳ ${target}: ALLOW=[${allow.join(', ')}] | DENY=[${deny.join(', ')}]`
        );
      }
    };

    if (uncategorized.length > 0) {
      console.log('[Sem categoria]');
      for (const ch of uncategorized) printChannel(ch, '  ');
    }

    for (const cat of categories) {
      printChannel(cat);
      const children = allChannels
        .filter((c) => c.parentId === cat.id)
        .sort((a, b) => a.rawPosition - b.rawPosition);
      for (const child of children) {
        printChannel(child, '  ');
      }
    }

    console.log('\n--- DIAGNÓSTICO DE SEGURANÇA / REGRAS ---');
    const diagnostics: string[] = [];
    if (coreRoles.everyone.permissions.has(PermissionFlagsBits.ViewChannel)) {
      diagnostics.push(
        '⚠️ @everyone possui ViewChannel global: novos membros conseguem ver canais antes de aceitar as regras.'
      );
    }
    if (coreRoles.everyone.permissions.has(PermissionFlagsBits.MentionEveryone)) {
      diagnostics.push('⚠️ @everyone possui MentionEveryone global.');
    }
    if (coreRoles.everyone.permissions.has(PermissionFlagsBits.SendMessages)) {
      diagnostics.push(
        '⚠️ @everyone possui SendMessages global: qualquer canal sem overwrite explícito permite mensagens.'
      );
    }
    if (coreRoles.missing.length > 0) {
      diagnostics.push(`⚠️ Cargos não encontrados: ${coreRoles.missing.join(', ')}`);
    }
    if (uncategorized.length > 0) {
      diagnostics.push(
        `ℹ️ Há ${uncategorized.length} canal(is) fora de categorias.`
      );
    }
    if (diagnostics.length === 0) {
      console.log('✅ Nenhum problema crítico detectado.');
    } else {
      for (const d of diagnostics) console.log(d);
    }

    const snapshot = {
      generatedAt: new Date().toISOString(),
      guild: {
        id: guild.id,
        name: guild.name,
        memberCount: guild.memberCount,
        afkChannelId: guild.afkChannelId,
        systemChannelId: guild.systemChannelId,
      },
      botRolePosition: botPos,
      roles: sortedRoles.map((r) => ({
        id: r.id,
        name: r.name,
        position: r.position,
        hoist: r.hoist,
        mentionable: r.mentionable,
        permissions: r.permissions.toArray(),
      })),
      channels: allChannels.map((c) => ({
        id: c.id,
        name: c.name,
        type: channelTypeLabel(c.type),
        parentId: c.parentId,
        position: c.rawPosition,
        overwrites: c.permissionOverwrites.cache.map((ow) => ({
          id: ow.id,
          target: resolveTargetName(ow.id, ow.type),
          allow: ow.allow.toArray(),
          deny: ow.deny.toArray(),
        })),
      })),
      diagnostics,
    };

    const snapshotPath = path.resolve(process.cwd(), 'audit-snapshot.json');
    fs.writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2), 'utf-8');
    console.log(`\nSnapshot salvo em: ${snapshotPath}\n`);
  } finally {
    client.destroy();
  }
}

runAudit().catch((err) => {
  console.error('[Audit] Erro:', err);
  process.exit(1);
});
