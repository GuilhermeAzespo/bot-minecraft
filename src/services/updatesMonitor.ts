import { Client, Guild, TextChannel } from 'discord.js';
import type { AppEnv } from '../config/env';
import { CHANNELS } from '../config/blueprint';
import { ensureBlueprintTextChannel } from '../utils/channels';
import { findRoleByName } from '../utils/roles';
import {
  buildVersionEmbed,
  fetchPatchNote,
  fetchPatchNoteHighlights,
  fetchVersionManifest,
  McVersion,
  UPDATES_EMBED_FOOTER_PREFIX,
} from '../utils/mojang';

/**
 * Lê as últimas mensagens do bot no canal para descobrir quais versões já foram anunciadas.
 * Assim o estado sobrevive a reinícios/deploys sem precisar de banco de dados.
 */
async function loadAnnouncedVersions(channel: TextChannel, botUserId: string): Promise<Set<string>> {
  const announced = new Set<string>();
  const recent = await channel.messages.fetch({ limit: 50 });
  for (const msg of recent.values()) {
    if (msg.author.id !== botUserId) continue;
    for (const embed of msg.embeds) {
      const footer = embed.footer?.text ?? '';
      if (footer.startsWith(UPDATES_EMBED_FOOTER_PREFIX)) {
        announced.add(footer.slice(UPDATES_EMBED_FOOTER_PREFIX.length).trim());
      }
    }
  }
  return announced;
}

/**
 * Publica o anúncio de uma versão no canal informado.
 */
export async function announceVersion(
  channel: TextChannel,
  guild: Guild,
  version: McVersion,
  env: AppEnv
): Promise<void> {
  const note = await fetchPatchNote(version.id);
  const highlights = note?.contentPath ? await fetchPatchNoteHighlights(note.contentPath) : [];
  const embed = buildVersionEmbed(version, note, highlights);

  const mentionRole = env.mcUpdatesMentionRole
    ? findRoleByName(guild, env.mcUpdatesMentionRole)
    : null;

  const message = await channel.send({
    content: mentionRole ? `${mentionRole}` : undefined,
    embeds: [embed],
    allowedMentions: { roles: mentionRole ? [mentionRole.id] : [] },
  });

  await message.react(version.type === 'release' ? '🎉' : '🧪').catch(() => undefined);
}

/**
 * Inicia a verificação periódica de novas versões do Minecraft e retorna função de parada.
 */
export function startUpdatesMonitor(client: Client, env: AppEnv): () => void {
  if (!env.mcUpdatesEnabled) {
    console.log('[UpdatesMonitor] Desativado (MC_UPDATES_ENABLED=false).');
    return () => undefined;
  }

  let running = false;
  let announced: Set<string> | null = null;

  const runCheck = async () => {
    if (running) return;
    running = true;

    try {
      const guild = await client.guilds.fetch(env.discordGuildId).catch(() => null);
      if (!guild || !client.user) return;

      await guild.channels.fetch();
      const channel = await ensureBlueprintTextChannel(guild, CHANNELS.ATUALIZACOES_MC, env);
      if (!channel) return;

      announced ??= await loadAnnouncedVersions(channel, client.user.id);

      const manifest = await fetchVersionManifest();
      const candidateIds = [manifest.latest.release];
      if (env.mcUpdatesIncludeSnapshots && manifest.latest.snapshot !== manifest.latest.release) {
        candidateIds.push(manifest.latest.snapshot);
      }

      const toAnnounce = candidateIds
        .filter((id) => !announced!.has(id))
        .map((id) => manifest.versions.find((v) => v.id === id))
        .filter((v): v is McVersion => Boolean(v))
        .sort((a, b) => a.releaseTime.localeCompare(b.releaseTime));

      for (const version of toAnnounce) {
        await announceVersion(channel, guild, version, env);
        announced.add(version.id);
        console.log(`[UpdatesMonitor] Anunciada nova versão ${version.id} (${version.type}).`);
      }
    } catch (err) {
      console.error('[UpdatesMonitor] Erro ao verificar novas versões:', err);
    } finally {
      running = false;
    }
  };

  void runCheck();
  console.log(`[UpdatesMonitor] Verificando novas versões a cada ${env.mcUpdatesIntervalMin} min.`);
  const timer = setInterval(() => void runCheck(), env.mcUpdatesIntervalMin * 60_000);
  return () => clearInterval(timer);
}
