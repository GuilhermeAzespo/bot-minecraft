import {
  ButtonInteraction,
  ChatInputCommandInteraction,
  EmbedBuilder,
  GuildMember,
  MessageFlags,
  SlashCommandBuilder,
  VoiceBasedChannel,
} from 'discord.js';
import { GuildQueue, Player, QueueRepeatMode } from 'discord-player';
import { createRadio, getRadioState, RADIO_STATIONS, stopRadio } from '../services/radio';
import type { AppEnv } from '../config/env';
import {
  buildMusicControls,
  buildNowPlayingEmbed,
  getMusicPlayer,
  MUSIC_BUTTONS,
  MusicMetadata,
} from '../services/music';

export const MUSIC_COMMAND_NAMES = new Set([
  'radio',
  'tocar',
  'pular',
  'pausar',
  'parar',
  'fila',
  'tocando',
  'volume',
  'loop',
  'embaralhar',
]);

export function buildMusicCommands() {
  return [
    new SlashCommandBuilder()
      .setName('radio')
      .setDescription('Liga uma rádio que toca músicas aleatórias do gênero sem parar.')
      .addStringOption((o) =>
        o
          .setName('estacao')
          .setDescription('Escolha o estilo da rádio')
          .setRequired(true)
          .addChoices(
            ...Object.entries(RADIO_STATIONS).map(([value, s]) => ({
              name: `${s.emoji} ${s.name}`,
              value,
            }))
          )
      ),
    new SlashCommandBuilder()
      .setName('tocar')
      .setDescription('Toca uma música na sua call (nome, link do YouTube, Spotify ou SoundCloud).')
      .addStringOption((o) =>
        o.setName('busca').setDescription('Nome da música ou link').setRequired(true)
      ),
    new SlashCommandBuilder().setName('pular').setDescription('Pula a música atual.'),
    new SlashCommandBuilder().setName('pausar').setDescription('Pausa ou retoma a música atual.'),
    new SlashCommandBuilder()
      .setName('parar')
      .setDescription('Para a música, limpa a fila e sai da call.'),
    new SlashCommandBuilder().setName('fila').setDescription('Mostra a fila de músicas.'),
    new SlashCommandBuilder().setName('tocando').setDescription('Mostra a música que está tocando.'),
    new SlashCommandBuilder()
      .setName('volume')
      .setDescription('Ajusta o volume da música.')
      .addIntegerOption((o) =>
        o
          .setName('nivel')
          .setDescription('Volume de 1 a 100')
          .setMinValue(1)
          .setMaxValue(100)
          .setRequired(true)
      ),
    new SlashCommandBuilder()
      .setName('loop')
      .setDescription('Define o modo de repetição.')
      .addStringOption((o) =>
        o
          .setName('modo')
          .setDescription('Modo de repetição')
          .setRequired(true)
          .addChoices(
            { name: 'Desligado', value: 'off' },
            { name: 'Música atual', value: 'track' },
            { name: 'Fila inteira', value: 'queue' },
            { name: 'Autoplay (músicas parecidas)', value: 'autoplay' }
          )
      ),
    new SlashCommandBuilder().setName('embaralhar').setDescription('Embaralha a fila de músicas.'),
  ];
}

type MusicInteraction = ChatInputCommandInteraction | ButtonInteraction;

async function replyEphemeral(interaction: MusicInteraction, content: string): Promise<void> {
  if (interaction.deferred || interaction.replied) {
    await interaction.editReply({ content });
  } else {
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
  }
}

async function getMemberVoiceChannel(interaction: MusicInteraction): Promise<VoiceBasedChannel | null> {
  if (!interaction.guild) return null;
  const member =
    interaction.member instanceof GuildMember
      ? interaction.member
      : await interaction.guild.members.fetch(interaction.user.id);
  return member.voice.channel;
}

/**
 * Garante que o usuário está na mesma call do bot e que existe uma fila tocando.
 */
async function requireActiveQueue(
  interaction: MusicInteraction
): Promise<GuildQueue<MusicMetadata> | null> {
  const player = getMusicPlayer();
  if (!player || !interaction.guild) {
    await replyEphemeral(interaction, '🎵 O módulo de música está desativado.');
    return null;
  }

  const queue = player.nodes.get<MusicMetadata>(interaction.guild.id);
  if (!queue || !queue.currentTrack) {
    await replyEphemeral(interaction, '🔇 Não tem nenhuma música tocando agora.');
    return null;
  }

  const voice = await getMemberVoiceChannel(interaction);
  if (!voice || voice.id !== queue.channel?.id) {
    await replyEphemeral(interaction, '🎧 Você precisa estar na mesma call que eu para fazer isso.');
    return null;
  }

  return queue;
}

function buildNodeOptions(interaction: ChatInputCommandInteraction, env: AppEnv) {
  return {
    metadata: { channel: interaction.channel } as MusicMetadata,
    volume: env.musicDefaultVolume,
    selfDeaf: false,
    leaveOnEmpty: true,
    leaveOnEmptyCooldown: 60_000,
    leaveOnEnd: true,
    leaveOnEndCooldown: 180_000,
    maxSize: 200,
  };
}

/**
 * Validações comuns antes de tocar: módulo ligado, usuário na call, mesma call do bot, permissões.
 */
async function prepareVoice(
  interaction: ChatInputCommandInteraction
): Promise<{ player: Player; voice: VoiceBasedChannel } | null> {
  const player = getMusicPlayer();
  if (!player || !interaction.guild || !interaction.channel) {
    await replyEphemeral(interaction, '🎵 O módulo de música está desativado.');
    return null;
  }

  const voice = await getMemberVoiceChannel(interaction);
  if (!voice) {
    await replyEphemeral(interaction, '🎧 Entre em um canal de voz primeiro!');
    return null;
  }

  const existing = player.nodes.get(interaction.guild.id);
  if (existing?.channel && existing.channel.id !== voice.id) {
    await replyEphemeral(
      interaction,
      `🎧 Já estou tocando em <#${existing.channel.id}>. Entre lá para pedir músicas.`
    );
    return null;
  }

  const me = interaction.guild.members.me;
  const perms = me ? voice.permissionsFor(me) : null;
  if (!perms?.has(['Connect', 'Speak'])) {
    await replyEphemeral(interaction, `🚫 Não tenho permissão para entrar/falar em <#${voice.id}>.`);
    return null;
  }

  return { player, voice };
}

function buildQueueEmbed(queue: GuildQueue<MusicMetadata>): EmbedBuilder {
  const current = queue.currentTrack;
  const upcoming = queue.tracks.toArray().slice(0, 10);
  const lines = upcoming.map(
    (t, i) => `\`${i + 1}.\` [${t.title.slice(0, 60)}](${t.url}) — \`${t.duration}\``
  );
  const remaining = queue.tracks.size - upcoming.length;

  return new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle('📜 Fila de músicas')
    .setDescription(
      [
        current ? `**Tocando agora:** [${current.title}](${current.url}) — \`${current.duration}\`\n` : null,
        lines.length > 0 ? lines.join('\n') : '_A fila está vazia._',
        remaining > 0 ? `\n…e mais **${remaining}** música(s).` : null,
      ]
        .filter((l) => l !== null)
        .join('\n')
    )
    .setFooter({ text: `Total: ${queue.tracks.size} na fila • Duração estimada: ${queue.durationFormatted}` });
}

const LOOP_MODES: Record<string, { mode: QueueRepeatMode; label: string }> = {
  off: { mode: QueueRepeatMode.OFF, label: 'Repetição desligada' },
  track: { mode: QueueRepeatMode.TRACK, label: '🔂 Repetindo a música atual' },
  queue: { mode: QueueRepeatMode.QUEUE, label: '🔁 Repetindo a fila inteira' },
  autoplay: { mode: QueueRepeatMode.AUTOPLAY, label: '♾️ Autoplay ligado (toca músicas parecidas)' },
};

export async function handleMusicCommand(
  interaction: ChatInputCommandInteraction,
  env: AppEnv
): Promise<void> {
  switch (interaction.commandName) {
    case 'radio': {
      const ctx = await prepareVoice(interaction);
      if (!ctx) return;
      const { player, voice } = ctx;

      const stationKey = interaction.options.getString('estacao', true);
      const station = RADIO_STATIONS[stationKey];
      if (!station) {
        await replyEphemeral(interaction, 'Estação desconhecida.');
        return;
      }

      await interaction.deferReply();
      try {
        const tracks = await createRadio(player, interaction.guild!.id, stationKey, interaction.user);
        if (tracks.length === 0) {
          stopRadio(interaction.guild!.id);
          await interaction.editReply('📻 Não consegui montar a programação agora. Tente de novo em instantes.');
          return;
        }

        const queue = player.nodes.create<MusicMetadata>(interaction.guild!, buildNodeOptions(interaction, env));
        if (!queue.connection) await queue.connect(voice);
        queue.setRepeatMode(QueueRepeatMode.OFF);
        queue.tracks.clear();
        queue.addTrack(tracks);
        if (queue.isPlaying()) queue.node.skip();
        else await queue.node.play();

        await interaction.editReply(
          `📻 **Rádio ${station.emoji} ${station.name}** ligada! Vou tocar músicas aleatórias sem parar.\n` +
            'Use `/pular` para trocar de música, `/tocar` para pedir uma música (ela entra como a próxima) e `/parar` para desligar.'
        );
      } catch (err) {
        stopRadio(interaction.guild!.id);
        console.error('[Rádio] Falha ao ligar a rádio:', err);
        await interaction.editReply('❌ Não consegui ligar a rádio. Tente novamente.');
      }
      return;
    }

    case 'tocar': {
      const ctx = await prepareVoice(interaction);
      if (!ctx) return;
      const { player, voice } = ctx;

      await interaction.deferReply();
      const query = interaction.options.getString('busca', true);

      // Com a rádio ligada, a música pedida fura a fila e toca logo em seguida
      const radioQueue = player.nodes.get<MusicMetadata>(interaction.guild!.id);
      if (radioQueue && getRadioState(interaction.guild!.id)) {
        const result = await player.search(query, { requestedBy: interaction.user }).catch(() => null);
        if (!result || result.tracks.length === 0) {
          await interaction.editReply(`❌ Não encontrei nada tocável para **${query}**.`);
          return;
        }
        const requested = result.playlist ? result.tracks : [result.tracks[0]];
        requested.reverse().forEach((t) => radioQueue.insertTrack(t, 0));
        await interaction.editReply(
          result.playlist
            ? `📃 Playlist **${result.playlist.title}** vai tocar antes da rádio (${result.tracks.length} músicas).`
            : `⏭️ **${result.tracks[0].title}** entra logo depois da música atual!`
        );
        return;
      }

      try {
        const { track, searchResult } = await player.play(voice, query, {
          requestedBy: interaction.user,
          nodeOptions: buildNodeOptions(interaction, env),
        });

        if (searchResult.playlist) {
          await interaction.editReply(
            `📃 Playlist **${searchResult.playlist.title}** adicionada com **${searchResult.tracks.length}** música(s)!`
          );
        } else {
          await interaction.editReply(`🔎 Encontrei **${track.title}** — \`${track.duration}\``);
        }
      } catch (err) {
        console.error('[Música] Falha no /tocar:', err);
        await interaction.editReply(
          `❌ Não encontrei nada tocável para **${query}**. Tente outro nome ou link.`
        );
      }
      return;
    }

    case 'pular': {
      const queue = await requireActiveQueue(interaction);
      if (!queue) return;
      const title = queue.currentTrack?.title;
      queue.node.skip();
      await interaction.reply(`⏭️ Pulei **${title}**.`);
      return;
    }

    case 'pausar': {
      const queue = await requireActiveQueue(interaction);
      if (!queue) return;
      const nowPaused = !queue.node.isPaused();
      queue.node.setPaused(nowPaused);
      await interaction.reply(nowPaused ? '⏸️ Música pausada.' : '▶️ Música retomada.');
      return;
    }

    case 'parar': {
      const queue = await requireActiveQueue(interaction);
      if (!queue) return;
      queue.delete();
      await interaction.reply('⏹️ Música parada e fila limpa. Até a próxima!');
      return;
    }

    case 'fila': {
      const queue = await requireActiveQueue(interaction);
      if (!queue) return;
      await interaction.reply({ embeds: [buildQueueEmbed(queue)] });
      return;
    }

    case 'tocando': {
      const queue = await requireActiveQueue(interaction);
      if (!queue || !queue.currentTrack) return;
      const embed = buildNowPlayingEmbed(queue, queue.currentTrack);
      const progress = queue.node.createProgressBar();
      if (progress) embed.setDescription(progress);
      await interaction.reply({
        embeds: [embed],
        components: [buildMusicControls(queue.node.isPaused())],
      });
      return;
    }

    case 'volume': {
      const queue = await requireActiveQueue(interaction);
      if (!queue) return;
      const level = interaction.options.getInteger('nivel', true);
      queue.node.setVolume(level);
      await interaction.reply(`🔊 Volume ajustado para **${level}%**.`);
      return;
    }

    case 'loop': {
      const queue = await requireActiveQueue(interaction);
      if (!queue) return;
      const choice = LOOP_MODES[interaction.options.getString('modo', true)] ?? LOOP_MODES.off;
      queue.setRepeatMode(choice.mode);
      await interaction.reply(choice.label);
      return;
    }

    case 'embaralhar': {
      const queue = await requireActiveQueue(interaction);
      if (!queue) return;
      if (queue.tracks.size < 2) {
        await replyEphemeral(interaction, '🔀 Precisa ter pelo menos 2 músicas na fila para embaralhar.');
        return;
      }
      queue.tracks.shuffle();
      await interaction.reply(`🔀 Fila embaralhada! (${queue.tracks.size} músicas)`);
      return;
    }
  }
}

export function isMusicButton(customId: string): boolean {
  return (Object.values(MUSIC_BUTTONS) as string[]).includes(customId);
}

/**
 * Trata os botões de controle exibidos na mensagem "Tocando agora".
 */
export async function handleMusicButton(interaction: ButtonInteraction): Promise<void> {
  const queue = await requireActiveQueue(interaction);
  if (!queue) return;

  switch (interaction.customId) {
    case MUSIC_BUTTONS.PAUSE: {
      const nowPaused = !queue.node.isPaused();
      queue.node.setPaused(nowPaused);
      await interaction.update({ components: [buildMusicControls(nowPaused)] });
      await interaction.followUp(
        `${nowPaused ? '⏸️ Pausado' : '▶️ Retomado'} por ${interaction.user}.`
      );
      return;
    }
    case MUSIC_BUTTONS.SKIP: {
      const title = queue.currentTrack?.title;
      queue.node.skip();
      await interaction.reply(`⏭️ ${interaction.user} pulou **${title}**.`);
      return;
    }
    case MUSIC_BUTTONS.STOP: {
      queue.delete();
      await interaction.reply(`⏹️ ${interaction.user} parou a música e limpou a fila.`);
      return;
    }
    case MUSIC_BUTTONS.QUEUE: {
      await interaction.reply({ embeds: [buildQueueEmbed(queue)], flags: MessageFlags.Ephemeral });
      return;
    }
  }
}
