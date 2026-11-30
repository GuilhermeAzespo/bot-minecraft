import { ChannelType, Guild, GuildBasedChannel, Role } from 'discord.js';
import type { AppEnv } from '../config/env';

export interface CoreRoles {
  everyone: Role;
  rei: Role | null;
  guardiao: Role | null;
  aldeao: Role | null;
  missing: string[];
}

/**
 * Normaliza nomes de cargos e canais removendo emojis, pontuacao, acentos e espacos extras.
 * Exemplo: "👑 · Rei do Overworld" -> "rei do overworld".
 */
export function normalizeName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Localiza um cargo por nome exato, normalizado ou correspondencia parcial normalizada.
 */
export function findRoleByName(guild: Guild, targetName: string): Role | null {
  const exact = guild.roles.cache.find((r) => r.name === targetName);
  if (exact) return exact;

  const targetNorm = normalizeName(targetName);
  if (!targetNorm) return null;

  const normalizedExact = guild.roles.cache.find(
    (r) => normalizeName(r.name) === targetNorm
  );
  if (normalizedExact) return normalizedExact;

  return (
    guild.roles.cache.find((r) => {
      const roleNorm = normalizeName(r.name);
      return roleNorm.includes(targetNorm) || targetNorm.includes(roleNorm);
    }) ?? null
  );
}

/**
 * Resolve os cargos principais do servidor (@everyone, Rei, Guardiao e Aldeao).
 */
export function resolveCoreRoles(guild: Guild, env: AppEnv): CoreRoles {
  const everyone = guild.roles.everyone;
  const rei = findRoleByName(guild, env.roleReiName);
  const guardiao = findRoleByName(guild, env.roleGuardiaoName);
  const aldeao = findRoleByName(guild, env.roleAldeaoName);

  const missing: string[] = [];
  if (!rei) missing.push(env.roleReiName);
  if (!guardiao) missing.push(env.roleGuardiaoName);
  if (!aldeao) missing.push(env.roleAldeaoName);

  return { everyone, rei, guardiao, aldeao, missing };
}

/**
 * Localiza um canal ou categoria de forma flexivel usando normalizacao de nome.
 */
export function findChannelByName(
  guild: Guild,
  name: string,
  type?: ChannelType,
  parentId?: string
): GuildBasedChannel | null {
  const targetNorm = normalizeName(name);
  const candidates = guild.channels.cache.filter((ch) => {
    if (type !== undefined && ch.type !== type) return false;
    if (parentId !== undefined && ch.parentId !== parentId) return false;
    return true;
  });

  const exact = candidates.find((ch) => ch.name === name);
  if (exact) return exact;

  const normMatch = candidates.find((ch) => normalizeName(ch.name) === targetNorm);
  if (normMatch) return normMatch;

  // Fallback sem filtrar por categoria para reaproveitar canais ja existentes fora da categoria alvo
  if (parentId !== undefined) {
    const anyParentCandidates = guild.channels.cache.filter(
      (ch) => type === undefined || ch.type === type
    );
    return (
      anyParentCandidates.find((ch) => ch.name === name) ??
      anyParentCandidates.find((ch) => normalizeName(ch.name) === targetNorm) ??
      null
    );
  }

  return null;
}
