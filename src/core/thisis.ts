/**
 * "This is …" artist playlists: one artist, twenty ways to pick the tracks.
 * Same methods as the NSP Generator script, with field names Navidrome actually matches.
 */
import type { Criteria } from './rules'

export type MethodId =
  | 'random'
  | 'top_rated'
  | 'most_played'
  | 'recently_played'
  | 'recently_added'
  | 'loved'
  | 'deep_cuts'
  | 'greatest_hits'
  | 'chronological'
  | 'reverse_chrono'
  | 'longest'
  | 'shortest'
  | 'high_energy'
  | 'chill'
  | 'lossless_only'
  | 'unplayed'
  | 'rare_gems'
  | 'album_openers'
  | 'album_closers'
  | 'singles'

interface Method {
  id: MethodId
  label: readonly [string, string]
  hint: readonly [string, string]
  /** Rules added after the artist condition. */
  extra: Criteria[]
  sort: string
  order?: 'desc'
}

export const METHODS: readonly Method[] = [
  { id: 'random', label: ['Shuffled mix', 'Mélange aléatoire'], hint: ['Random selection', 'Sélection au hasard'], extra: [], sort: 'random' },
  { id: 'top_rated', label: ['Top rated', 'Les mieux notés'], hint: ['Highest-rated tracks first', 'Les titres les mieux notés d’abord'], extra: [], sort: 'rating', order: 'desc' },
  { id: 'most_played', label: ['Most played', 'Les plus écoutés'], hint: ['Sorted by play count', 'Triés par nombre d’écoutes'], extra: [], sort: 'playcount', order: 'desc' },
  {
    id: 'recently_played',
    label: ['Recently played', 'Écoutés récemment'],
    hint: ['Played in the last 90 days', 'Écoutés ces 90 derniers jours'],
    extra: [{ inTheLast: { lastplayed: 90 } }],
    sort: 'lastplayed',
    order: 'desc',
  },
  { id: 'recently_added', label: ['Recently added', 'Ajouts récents'], hint: ['Newest additions first', 'Les derniers ajouts d’abord'], extra: [], sort: 'dateadded', order: 'desc' },
  { id: 'loved', label: ['Favorites only', 'Favoris uniquement'], hint: ['Just your favorites', 'Seulement vos favoris'], extra: [{ is: { loved: true } }], sort: 'random' },
  { id: 'deep_cuts', label: ['Deep cuts', 'Faces cachées'], hint: ['Track 4 and beyond', 'À partir de la piste 4'], extra: [{ gt: { tracknumber: 3 } }], sort: 'random' },
  {
    id: 'greatest_hits',
    label: ['Greatest hits', 'Best of'],
    hint: ['Favorite, rated 4+ or played 10+ times', 'Favori, noté 4+ ou écouté 10 fois et plus'],
    extra: [{ any: [{ is: { loved: true } }, { gt: { rating: 3 } }, { gt: { playcount: 9 } }] }],
    sort: 'playcount',
    order: 'desc',
  },
  { id: 'chronological', label: ['Chronological', 'Chronologique'], hint: ['Every track by release year', 'Tous les titres par année de sortie'], extra: [], sort: '+year,+album,+discnumber,+tracknumber' },
  { id: 'reverse_chrono', label: ['Reverse chronological', 'Antichronologique'], hint: ['Newest releases first', 'Les sorties récentes d’abord'], extra: [], sort: '-year,+album,+discnumber,+tracknumber' },
  { id: 'longest', label: ['Longest tracks', 'Les plus longs'], hint: ['Epic deep listens', 'Pour les grandes écoutes'], extra: [], sort: 'duration', order: 'desc' },
  { id: 'shortest', label: ['Shortest tracks', 'Les plus courts'], hint: ['Quick-fire hits', 'Format court'], extra: [], sort: 'duration' },
  { id: 'high_energy', label: ['High energy', 'Énergique'], hint: ['Highest BPM first (tracks with a BPM tag)', 'BPM le plus élevé d’abord (titres avec un tag BPM)'], extra: [{ gt: { bpm: 0 } }], sort: 'bpm', order: 'desc' },
  { id: 'chill', label: ['Chill', 'Calme'], hint: ['Lowest BPM first (tracks with a BPM tag)', 'BPM le plus bas d’abord (titres avec un tag BPM)'], extra: [{ gt: { bpm: 0 } }], sort: 'bpm' },
  { id: 'lossless_only', label: ['Lossless only', 'Sans perte uniquement'], hint: ['FLAC files', 'Fichiers FLAC'], extra: [{ is: { filetype: 'flac' } }], sort: '+year,+album,+discnumber,+tracknumber' },
  { id: 'unplayed', label: ['Unplayed', 'Jamais écoutés'], hint: ['Tracks you have not heard yet', 'Les titres pas encore écoutés'], extra: [{ is: { playcount: 0 } }], sort: 'random' },
  {
    id: 'rare_gems',
    label: ['Rare gems', 'Pépites rares'],
    hint: ['Rated 4+ but played fewer than 5 times', 'Notés 4+ mais écoutés moins de 5 fois'],
    extra: [{ gt: { rating: 3 } }, { lt: { playcount: 5 } }],
    sort: 'rating',
    order: 'desc',
  },
  { id: 'album_openers', label: ['Album openers', 'Ouvertures d’album'], hint: ['Track 1 of every album', 'La piste 1 de chaque album'], extra: [{ is: { tracknumber: 1 } }], sort: '+year,+album' },
  {
    id: 'album_closers',
    label: ['Album closers', 'Fins d’album'],
    hint: ['Track 9 and beyond, over 3 minutes', 'Piste 9 et suivantes, plus de 3 minutes'],
    extra: [{ gt: { tracknumber: 8 } }, { gt: { duration: 180 } }],
    sort: '+year,+album',
  },
  {
    id: 'singles',
    label: ['Singles', 'Singles'],
    hint: ['Short tracks from early in the album', 'Titres courts en début d’album'],
    extra: [{ lt: { tracknumber: 4 } }, { lt: { duration: 270 } }],
    sort: 'playcount',
    order: 'desc',
  },
]

export type ArtistField = 'albumartist' | 'artist'

export function thisIsRules(artist: string, method: MethodId, artistField: ArtistField): Criteria {
  const m = METHODS.find((x) => x.id === method) ?? METHODS[0]
  const out: Criteria = { all: [{ is: { [artistField]: artist } }, ...m.extra], sort: m.sort }
  if (m.order) out.order = m.order
  return out
}
