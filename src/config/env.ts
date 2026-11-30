import 'dotenv/config';

export type MinecraftEdition = 'java' | 'bedrock';

export interface AppEnv {
  discordToken: string;
  discordClientId: string;
  discordGuildId: string;
  roleReiName: string;
  roleGuardiaoName: string;
  roleAldeaoName: string;
  mcServerName: string;
  mcHost: string;
  mcPort: number;
  mcEdition: MinecraftEdition;
  mcVersion: string;
  mcStatusIntervalSec: number;
  allowAldeaoInvite: boolean;
}

function parseInteger(raw: string | undefined, fallback: number, min = 1): number {
  if (!raw || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return parsed;
}

function parseEdition(raw: string | undefined): MinecraftEdition {
  const normalized = (raw ?? '').trim().toLowerCase();
  return normalized === 'bedrock' ? 'bedrock' : 'java';
}

function parseBoolean(raw: string | undefined, fallback = false): boolean {
  if (!raw) return fallback;
  return ['1', 'true', 'yes', 'sim'].includes(raw.trim().toLowerCase());
}

/**
 * Carrega e valida as variaveis de ambiente obrigatorias do bot.
 */
export function loadEnv(): AppEnv {
  const discordToken = (process.env.DISCORD_TOKEN ?? '').trim();
  if (!discordToken) {
    throw new Error(
      'Variavel DISCORD_TOKEN nao configurada. Preencha o arquivo .env (veja .env.example).'
    );
  }

  const discordGuildId = (process.env.DISCORD_GUILD_ID ?? '').trim();
  if (!discordGuildId) {
    throw new Error(
      'Variavel DISCORD_GUILD_ID nao configurada. Preencha o ID do servidor no arquivo .env.'
    );
  }

  const mcEdition = parseEdition(process.env.MC_EDITION);
  const defaultPort = mcEdition === 'bedrock' ? 19132 : 25565;

  return {
    discordToken,
    discordClientId: (process.env.DISCORD_CLIENT_ID ?? '').trim(),
    discordGuildId,
    roleReiName: (process.env.ROLE_REI_NAME ?? 'Rei do Overworld').trim(),
    roleGuardiaoName: (process.env.ROLE_GUARDIAO_NAME ?? 'Guardião').trim(),
    roleAldeaoName: (process.env.ROLE_ALDEAO_NAME ?? 'Aldeão').trim(),
    mcServerName: (process.env.MC_SERVER_NAME ?? 'Overworld SMP').trim(),
    mcHost: (process.env.MC_HOST ?? '').trim(),
    mcPort: parseInteger(process.env.MC_PORT, defaultPort, 1),
    mcEdition,
    mcVersion: (process.env.MC_VERSION ?? '1.21.x').trim(),
    mcStatusIntervalSec: parseInteger(process.env.MC_STATUS_INTERVAL_SEC, 60, 30),
    allowAldeaoInvite: parseBoolean(process.env.ALLOW_ALDEAO_INVITE, false),
  };
}
