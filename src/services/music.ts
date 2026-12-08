import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  GuildTextBasedChannel,
} from 'discord.js';
import { DependencyReportGenerator, GuildQueue, Player, Track } from 'discord-player';
import { DefaultExtractors } from '@discord-player/extractor';
import { YoutubeExtractor } from 'discord-player-youtubei';
import type { AppEnv } from '../config/env';
import { getRadioState, refillRadioIfNeeded, stopRadio } from './radio';

export interface MusicMetadata {
  channel: GuildTextBasedChannel;
}

export const MUSIC_BUTTONS = {
  PAUSE: 'music_pause',
  SKIP: 'music_skip',
  STOP: 'music_stop',
  QUEUE: 'music_queue',
} as const;

let player: Player | null = null;

export function getMusicPlayer(): Player | null {
  return player;
}

export function buildMusicControls(paused = false): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(MUSIC_BUTTONS.PAUSE)
      .setEmoji(paused ? '▶️' : '⏸️')
      .setLabel(paused ? 'Retomar' : 'Pausar')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(MUSIC_BUTTONS.SKIP)
      .setEmoji('⏭️')
      .setLabel('Pular')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(MUSIC_BUTTONS.STOP)
      .setEmoji('⏹️')
      .setLabel('Parar')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(MUSIC_BUTTONS.QUEUE)
      .setEmoji('📜')
      .setLabel('Fila')
      .setStyle(ButtonStyle.Secondary)
  );
}

export function buildNowPlayingEmbed(queue: GuildQueue, track: Track): EmbedBuilder {
  const radio = getRadioState(queue.guild.id);
  const embed = new EmbedBuilder()
    .setColor(radio ? 0xe67e22 : 0x1db954)
    .setAuthor({
      name: radio ? `📻 Rádio ${radio.station.emoji} ${radio.station.name} • Tocando agora` : '🎵 Tocando agora',
    })
    .setTitle(track.title.slice(0, 256))
    .setURL(track.url || null)
    .addFields(
      { name: '🎤 Artista', value: track.author || 'Desconhecido', inline: true },
      { name: '⏱️ Duração', value: track.duration || 'Ao vivo', inline: true },
      {
        name: '🙋 Pedido por',
        value: track.requestedBy ? `${track.requestedBy}` : 'Desconhecido',
        inline: true,
      },
      { name: '📜 Na fila', value: `${queue.tracks.size} música(s)`, inline: true },
      { name: '🔊 Volume', value: `${queue.node.volume}%`, inline: true }
    );
  if (track.thumbnail) embed.setThumbnail(track.thumbnail);
  return embed;
}

/**
 * Cria o player de música, registra os extractors e os eventos de fila.
 */
export async function initMusic(client: Client, env: AppEnv): Promise<Player | null> {
  if (!env.musicEnabled) {
    console.log('[Música] Desativada (MUSIC_ENABLED=false).');
    return null;
  }

  player = new Player(client);

  await player.extractors.loadMulti(DefaultExtractors);
  try {
    await player.extractors.register(YoutubeExtractor, {
      ...(env.youtubeCookie ? { cookie: env.youtubeCookie } : {}),
    });
  } catch (err) {
    console.warn('[Música] Não foi possível registrar o extractor do YouTube:', err);
  }

  player.events.on('playerStart', async (queue: GuildQueue<MusicMetadata>, track) => {
    if (player) {
      void refillRadioIfNeeded(player, queue).catch((err) =>
        console.error('[Rádio] Falha ao buscar mais músicas:', err)
      );
    }
    await queue.metadata?.channel
      .send({ embeds: [buildNowPlayingEmbed(queue, track)], components: [buildMusicControls()] })
      .catch(() => undefined);
  });

  player.events.on('audioTrackAdd', async (queue: GuildQueue<MusicMetadata>, track) => {
    if (!queue.isPlaying()) return;
    await queue.metadata?.channel
      .send({
        embeds: [
          new EmbedBuilder()
            .setColor(0x3498db)
            .setDescription(
              `➕ **[${track.title}](${track.url})** entrou na fila (posição ${queue.tracks.size}).`
            ),
        ],
      })
      .catch(() => undefined);
  });

  player.events.on('queueDelete', (queue) => stopRadio(queue.guild.id));
  player.events.on('disconnect', (queue) => stopRadio(queue.guild.id));

  player.events.on('emptyQueue', async (queue: GuildQueue<MusicMetadata>) => {
    if (getRadioState(queue.guild.id)) {
      stopRadio(queue.guild.id);
      await queue.metadata?.channel
        .send('📻 A rádio ficou sem músicas novas para tocar. Use `/radio` para ligar de novo.')
        .catch(() => undefined);
      return;
    }
    await queue.metadata?.channel
      .send('✅ A fila acabou! Use `/tocar` para adicionar mais músicas.')
      .catch(() => undefined);
  });

  player.events.on('emptyChannel', async (queue: GuildQueue<MusicMetadata>) => {
    await queue.metadata?.channel
      .send('👋 Todo mundo saiu da call, então eu também saí.')
      .catch(() => undefined);
  });

  player.events.on('playerError', async (queue: GuildQueue<MusicMetadata>, error, track) => {
    console.error(`[Música] Erro ao tocar "${track.title}":`, error);
    await queue.metadata?.channel
      .send(`⚠️ Não consegui tocar **${track.title}**. Pulando para a próxima...`)
      .catch(() => undefined);
  });

  player.events.on('error', (_queue, error) => {
    console.error('[Música] Erro na fila:', error);
  });

  // ---- Diagnóstico: ajuda a descobrir por que o áudio não sai ----
  player.events.on('connection', (queue: GuildQueue<MusicMetadata>) => {
    console.log(`[Música] Conectado na call "${queue.channel?.name}".`);
    queue.connection?.on('stateChange', (oldState, newState) => {
      console.log(`[Música][voz] ${oldState.status} -> ${newState.status}`);
    });
    queue.connection?.on('error', (err) => console.error('[Música][voz] Erro na conexão:', err));
  });

  player.events.on('playerSkip', async (queue: GuildQueue<MusicMetadata>, track, reason, description) => {
    console.warn(`[Música] "${track.title}" foi pulada: ${reason} ${description ?? ''}`);
    if (String(reason) !== 'Manual') {
      await queue.metadata?.channel
        .send(`⚠️ **${track.title}** não pôde ser reproduzida (${description || reason}).`)
        .catch(() => undefined);
    }
  });

  player.events.on('playerFinish', (_queue, track) => {
    console.log(`[Música] Terminou: "${track.title}"`);
  });

  if (env.musicDebug) {
    player.on('debug', (msg) => console.log('[Música][debug]', msg));
    player.events.on('debug', (_queue, msg) => console.log('[Música][fila]', msg));
  }

  console.log(`[Música] Dependências de áudio:\n${DependencyReportGenerator.generateString()}`);
  console.log('[Música] Player inicializado.');
  return player;
}
