import { User } from 'discord.js';
import { GuildQueue, Player, QueryType, Track } from 'discord-player';

export interface RadioStation {
  name: string;
  emoji: string;
  /** Artistas sorteados para montar a programação (busca por artista traz músicas, não mixes). */
  artists: string[];
}

export const RADIO_STATIONS: Record<string, RadioStation> = {
  rock: {
    name: 'Rock Nacional',
    emoji: '🎸',
    artists: ['Charlie Brown Jr', 'Legião Urbana', 'Capital Inicial', 'Titãs', 'Os Paralamas do Sucesso', 'Barão Vermelho', 'Skank', 'Raimundos', 'CPM 22', 'Pitty', 'Engenheiros do Hawaii', 'Detonautas', 'Matanza', 'Ira!'],
  },
  'rock-internacional': {
    name: 'Rock Internacional',
    emoji: '🤘',
    artists: ['Queen', 'AC/DC', "Guns N' Roses", 'Bon Jovi', 'Nirvana', 'Led Zeppelin', 'The Rolling Stones', 'Linkin Park', 'Foo Fighters', 'Red Hot Chili Peppers', 'Aerosmith', 'Pink Floyd', 'Arctic Monkeys'],
  },
  metal: {
    name: 'Metal',
    emoji: '💀',
    artists: ['Metallica', 'Iron Maiden', 'Sepultura', 'Slipknot', 'System of a Down', 'Black Sabbath', 'Megadeth', 'Pantera', 'Angra', 'Avenged Sevenfold', 'Rammstein', 'Judas Priest'],
  },
  sertanejo: {
    name: 'Sertanejo',
    emoji: '🤠',
    artists: ['Jorge e Mateus', 'Henrique e Juliano', 'Marília Mendonça', 'Gusttavo Lima', 'Zé Neto e Cristiano', 'Maiara e Maraisa', 'Luan Santana', 'Matheus e Kauan', 'Bruno e Marrone', 'Ana Castela', 'Chitãozinho e Xororó', 'Leonardo', 'Simone Mendes'],
  },
  funk: {
    name: 'Funk',
    emoji: '🔊',
    artists: ['MC Kevin o Chris', 'MC Ryan SP', 'MC Hariel', 'MC IG', 'MC Daniel', 'Ludmilla', 'Anitta', 'MC Livinho', 'MC Kevinho', 'Dennis DJ', 'MC Don Juan', 'MC Poze do Rodo', 'MC Cabelinho'],
  },
  pagode: {
    name: 'Pagode',
    emoji: '🥁',
    artists: ['Thiaguinho', 'Sorriso Maroto', 'Péricles', 'Ferrugem', 'Menos é Mais', 'Grupo Revelação', 'Exaltasamba', 'Turma do Pagode', 'Belo', 'Dilsinho', 'Pixote', 'Imaginasamba'],
  },
  forro: {
    name: 'Forró & Piseiro',
    emoji: '🪗',
    artists: ['Wesley Safadão', 'Xand Avião', 'Calcinha Preta', 'Mastruz com Leite', 'Falamansa', 'Luiz Gonzaga', 'Dorgival Dantas', 'João Gomes', 'Tarcísio do Acordeon', 'Nattan', 'Barões da Pisadinha'],
  },
  mpb: {
    name: 'MPB',
    emoji: '🇧🇷',
    artists: ['Djavan', 'Caetano Veloso', 'Gilberto Gil', 'Tim Maia', 'Marisa Monte', 'Seu Jorge', 'Jorge Ben Jor', 'Chico Buarque', 'Elis Regina', 'Lulu Santos', 'Vanessa da Mata', 'Ana Carolina'],
  },
  rap: {
    name: 'Rap & Trap',
    emoji: '🎤',
    artists: ['Racionais MCs', 'Emicida', 'Matuê', 'Filipe Ret', 'L7nnon', 'Orochi', 'BK', 'Djonga', 'Criolo', 'Sabotage', 'Teto', 'Veigh'],
  },
  pop: {
    name: 'Pop',
    emoji: '✨',
    artists: ['The Weeknd', 'Dua Lipa', 'Taylor Swift', 'Bruno Mars', 'Ed Sheeran', 'Billie Eilish', 'Ariana Grande', 'Harry Styles', 'Olivia Rodrigo', 'Coldplay', 'Sabrina Carpenter', 'Lady Gaga'],
  },
  eletronica: {
    name: 'Eletrônica',
    emoji: '🎧',
    artists: ['Alok', 'Avicii', 'David Guetta', 'Calvin Harris', 'Martin Garrix', 'Kygo', 'Vintage Culture', 'Tiësto', 'Marshmello', 'Daft Punk', 'Zedd', 'Swedish House Mafia'],
  },
  flashback: {
    name: 'Flashback Anos 80',
    emoji: '📼',
    artists: ['a-ha', 'Michael Jackson', 'Madonna', 'Cyndi Lauper', 'Tears for Fears', 'Duran Duran', 'Depeche Mode', 'Whitney Houston', 'Phil Collins', 'Rick Astley', 'Europe', 'Toto'],
  },
  reggae: {
    name: 'Reggae',
    emoji: '🌴',
    artists: ['Bob Marley', 'Natiruts', 'Armandinho', 'Cidade Negra', 'Planta e Raiz', 'Maneva', 'Tribo de Jah', 'Ponto de Equilíbrio', 'Alma Djem', 'Edson Gomes', 'Damian Marley', 'UB40'],
  },
  lofi: {
    name: 'Lo-fi (pra jogar de boa)',
    emoji: '☕',
    artists: ['Lofi Girl', 'Chillhop Music', 'Nujabes', 'Idealism', 'Kupla', 'Jinsang', 'Tomppabeats', 'Philanthrope', "j'san", 'Elijah Who'],
  },
  aleatoria: {
    name: 'Aleatória (mistura tudo)',
    emoji: '🎲',
    artists: [], // preenchida abaixo com todos os artistas
  },
};

RADIO_STATIONS.aleatoria.artists = Object.entries(RADIO_STATIONS)
  .filter(([key]) => key !== 'aleatoria')
  .flatMap(([, s]) => s.artists);

interface RadioState {
  stationKey: string;
  requestedBy: User;
  recentKeys: string[];
  refilling: boolean;
}

const radioStates = new Map<string, RadioState>();

const MIN_DURATION_MS = 90_000;
const MAX_DURATION_MS = 7 * 60_000;
const BATCH_SIZE = 8;
const REFILL_THRESHOLD = 3;
const MAX_RECENT = 300;
// Remove versões que não são a música "normal": mixes, speed up, CD completo etc.
const BLOCKED_TITLE = /(speed ?up|slowed|nightcore|\b8d\b|completo|completa|download|baixar|\bmix\b|medley|karaok|as melhores|só as melhores|playlist|\bset\b|ao vivo completo)/i;

export function getRadioState(guildId: string): (RadioState & { station: RadioStation }) | null {
  const state = radioStates.get(guildId);
  if (!state) return null;
  return { ...state, station: RADIO_STATIONS[state.stationKey] };
}

export function stopRadio(guildId: string): void {
  radioStates.delete(guildId);
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function trackKey(track: Track): string {
  return normalizeText(track.title.replace(/\(.*?\)|\[.*?\]/g, ''));
}

/** A faixa precisa citar o artista no título ou no autor (evita resultados aleatórios da busca). */
function mentionsArtist(track: Track, artist: string): boolean {
  const needle = normalizeText(artist);
  if (!needle) return true;
  const haystack = ` ${normalizeText(`${track.title} ${track.author}`)} `;
  return haystack.includes(` ${needle} `);
}

/**
 * Sorteia artistas da estação e monta um lote de músicas novas (sem repetir as recentes).
 */
async function fetchRadioBatch(
  player: Player,
  station: RadioStation,
  requestedBy: User,
  recentKeys: string[]
): Promise<Track[]> {
  const seen = new Set(recentKeys);
  const batch: Track[] = [];

  for (const artist of shuffle(station.artists).slice(0, 8)) {
    if (batch.length >= BATCH_SIZE) break;
    try {
      const res = await player.search(artist, {
        searchEngine: QueryType.SOUNDCLOUD_SEARCH,
        requestedBy,
      });
      const candidates = shuffle(
        res.tracks.filter(
          (t) =>
            t.durationMS >= MIN_DURATION_MS &&
            t.durationMS <= MAX_DURATION_MS &&
            !BLOCKED_TITLE.test(t.title) &&
            mentionsArtist(t, artist)
        )
      );
      // No máximo 2 músicas por artista em cada lote, para variar bastante
      let taken = 0;
      for (const track of candidates) {
        const key = trackKey(track);
        if (seen.has(key)) continue;
        seen.add(key);
        batch.push(track);
        if (++taken >= 2 || batch.length >= BATCH_SIZE) break;
      }
    } catch (err) {
      console.warn(`[Rádio] Falha ao buscar "${artist}":`, err instanceof Error ? err.message : err);
    }
  }

  return shuffle(batch);
}

function rememberTracks(state: RadioState, tracks: Track[]): void {
  state.recentKeys.push(...tracks.map(trackKey));
  if (state.recentKeys.length > MAX_RECENT) {
    state.recentKeys.splice(0, state.recentKeys.length - MAX_RECENT);
  }
}

/**
 * Prepara a rádio para a guild e retorna o primeiro lote de músicas.
 */
export async function createRadio(
  player: Player,
  guildId: string,
  stationKey: string,
  requestedBy: User
): Promise<Track[]> {
  const station = RADIO_STATIONS[stationKey];
  const state: RadioState = { stationKey, requestedBy, recentKeys: [], refilling: false };
  const tracks = await fetchRadioBatch(player, station, requestedBy, []);
  rememberTracks(state, tracks);
  radioStates.set(guildId, state);
  return tracks;
}

/**
 * Chamado a cada música iniciada: se a fila estiver acabando, busca mais músicas da estação.
 */
export async function refillRadioIfNeeded(player: Player, queue: GuildQueue): Promise<void> {
  const state = radioStates.get(queue.guild.id);
  if (!state || state.refilling || queue.tracks.size >= REFILL_THRESHOLD) return;

  state.refilling = true;
  try {
    const station = RADIO_STATIONS[state.stationKey];
    const tracks = await fetchRadioBatch(player, station, state.requestedBy, state.recentKeys);
    // A rádio pode ter sido parada enquanto buscávamos
    if (radioStates.get(queue.guild.id) !== state || queue.deleted) return;
    if (tracks.length > 0) {
      rememberTracks(state, tracks);
      queue.addTrack(tracks);
      console.log(`[Rádio] +${tracks.length} músicas na rádio ${station.name}.`);
    }
  } finally {
    state.refilling = false;
  }
}
