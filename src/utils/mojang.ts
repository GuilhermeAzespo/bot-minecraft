import { EmbedBuilder } from 'discord.js';

const VERSION_MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const PATCH_NOTES_BASE = 'https://launchercontent.mojang.com';
const PATCH_NOTES_URL = `${PATCH_NOTES_BASE}/v2/javaPatchNotes.json`;

export const UPDATES_EMBED_FOOTER_PREFIX = 'Minecraft Java Edition • Versão ';

export type McVersionType = 'release' | 'snapshot';

export interface McVersion {
  id: string;
  type: McVersionType;
  releaseTime: string;
}

export interface McManifest {
  latest: { release: string; snapshot: string };
  versions: McVersion[];
}

export interface McPatchNote {
  title: string;
  version: string;
  type: string;
  imageUrl: string | null;
  shortText: string | null;
  contentPath: string | null;
}

interface RawPatchNotesFeed {
  entries?: Array<{
    title?: string;
    version?: string;
    type?: string;
    image?: { url?: string };
    shortText?: string;
    contentPath?: string;
  }>;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'amigos-vanilla-discord-bot' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ao buscar ${url}`);
  return (await res.json()) as T;
}

/**
 * Busca o manifesto oficial de versões do Minecraft Java Edition.
 */
export async function fetchVersionManifest(): Promise<McManifest> {
  const raw = await fetchJson<McManifest>(VERSION_MANIFEST_URL);
  return {
    latest: raw.latest,
    versions: raw.versions
      .filter((v) => v.type === 'release' || v.type === 'snapshot')
      .map((v) => ({ id: v.id, type: v.type, releaseTime: v.releaseTime })),
  };
}

/**
 * Busca as notas de atualização (patch notes) de uma versão específica. Retorna null se não houver.
 */
export async function fetchPatchNote(versionId: string): Promise<McPatchNote | null> {
  try {
    const feed = await fetchJson<RawPatchNotesFeed>(PATCH_NOTES_URL);
    const entry = feed.entries?.find((e) => e.version === versionId);
    if (!entry) return null;
    return {
      title: entry.title ?? `Minecraft ${versionId}`,
      version: versionId,
      type: entry.type ?? 'release',
      imageUrl: entry.image?.url ? `${PATCH_NOTES_BASE}${entry.image.url}` : null,
      shortText: entry.shortText?.trim() || null,
      contentPath: entry.contentPath ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Busca o corpo completo da patch note e extrai os títulos de seção (h1) como destaques.
 */
export async function fetchPatchNoteHighlights(contentPath: string): Promise<string[]> {
  try {
    const content = await fetchJson<{ body?: string }>(`${PATCH_NOTES_BASE}/v2/${contentPath}`);
    const body = content.body ?? '';
    const headings = [...body.matchAll(/<h1[^>]*>(.*?)<\/h1>/gi)]
      .map((m) => stripHtml(m[1]))
      .filter(Boolean);
    return [...new Set(headings)].slice(0, 8);
  } catch {
    return [];
  }
}

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function wikiUrl(versionId: string): string {
  return `https://minecraft.wiki/w/Java_Edition_${encodeURIComponent(versionId)}`;
}

/**
 * Monta o embed de anúncio de uma nova versão do Minecraft.
 */
export function buildVersionEmbed(
  version: McVersion,
  note: McPatchNote | null,
  highlights: string[]
): EmbedBuilder {
  const isRelease = version.type === 'release';
  const releasedAt = Math.floor(new Date(version.releaseTime).getTime() / 1000);

  const embed = new EmbedBuilder()
    .setColor(isRelease ? 0x57f287 : 0xf1c40f)
    .setTitle(
      isRelease
        ? `🆕 Nova versão do Minecraft: ${version.id}`
        : `🧪 Novo snapshot/prévia: ${version.id}`
    )
    .setURL(wikiUrl(version.id))
    .setDescription(
      isRelease
        ? 'Uma nova versão **oficial** do Minecraft Java Edition foi lançada!'
        : 'Uma nova versão de **teste** (snapshot / pre-release / release candidate) foi publicada. Pode conter bugs!'
    )
    .addFields(
      { name: '📦 Versão', value: `\`${version.id}\``, inline: true },
      { name: '🏷️ Tipo', value: isRelease ? 'Release (estável)' : 'Snapshot (teste)', inline: true },
      { name: '📅 Lançada', value: `<t:${releasedAt}:R>`, inline: true }
    )
    .setFooter({ text: `${UPDATES_EMBED_FOOTER_PREFIX}${version.id}` })
    .setTimestamp(new Date(version.releaseTime));

  if (note?.shortText) {
    embed.addFields({
      name: '📝 Resumo oficial (em inglês)',
      value: truncate(note.shortText.replace(/\r\n/g, '\n'), 1000),
    });
  }

  if (highlights.length > 0) {
    embed.addFields({
      name: '✨ Seções das notas de atualização',
      value: truncate(highlights.map((h) => `• ${h}`).join('\n'), 1000),
    });
  }

  embed.addFields({
    name: '🔗 Saiba mais',
    value: `[Changelog completo na Minecraft Wiki](${wikiUrl(version.id)})`,
  });

  if (note?.imageUrl) embed.setImage(note.imageUrl);

  return embed;
}
