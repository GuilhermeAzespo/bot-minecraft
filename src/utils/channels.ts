import { CategoryChannel, ChannelType, Guild, TextChannel } from 'discord.js';
import type { AppEnv } from '../config/env';
import { buildOverwritesForPreset, SERVER_BLUEPRINT } from '../config/blueprint';
import { findChannelByName, normalizeName, resolveCoreRoles } from './roles';

/**
 * Localiza um canal de texto do blueprint; se não existir, cria-o na categoria correta
 * com as permissões do preset. Retorna null se o bot não tiver permissão para criar.
 */
export async function ensureBlueprintTextChannel(
  guild: Guild,
  channelName: string,
  env: AppEnv
): Promise<TextChannel | null> {
  const existing = findChannelByName(guild, channelName, ChannelType.GuildText) as TextChannel | null;
  if (existing) return existing;

  const targetNorm = normalizeName(channelName);
  const categorySpec = SERVER_BLUEPRINT.find((cat) =>
    cat.channels.some((ch) => normalizeName(ch.name) === targetNorm)
  );
  const channelSpec = categorySpec?.channels.find((ch) => normalizeName(ch.name) === targetNorm);
  if (!categorySpec || !channelSpec) return null;

  try {
    await guild.roles.fetch();
    const category = findChannelByName(
      guild,
      categorySpec.name,
      ChannelType.GuildCategory
    ) as CategoryChannel | null;

    const created = await guild.channels.create({
      name: channelSpec.name,
      type: ChannelType.GuildText,
      parent: category?.id,
      topic: channelSpec.topic,
      permissionOverwrites: buildOverwritesForPreset(
        channelSpec.preset,
        resolveCoreRoles(guild, env),
        guild.members.me?.id
      ),
      reason: 'Canal criado automaticamente pelo bot',
    });
    console.log(`[Canais] Canal "${created.name}" criado automaticamente.`);
    return created;
  } catch (err) {
    console.warn(
      `[Canais] Não foi possível criar "${channelName}" (o bot precisa de "Gerenciar Canais"):`,
      err instanceof Error ? err.message : err
    );
    return null;
  }
}
