/**
 * Ready-made smart playlists, ported from the NSP Generator script
 * (github.com/WB2024/Navidrome-SmartPlaylist-Generator-nsp, MIT). Fixed while porting:
 * `track` → `tracknumber`, `notContains ""` (never matches) → `isPresent`, `contains ""`
 * (always matches) → `isMissing`, numeric tests on text tags → album track count, and three
 * presets dropped because Navidrome has no field for them.
 */
import data from './presets.json'
import type { Criteria } from './rules'

export interface Preset {
  category: string
  name: string
  comment: string
  rules: Criteria
}

export const PRESETS: readonly Preset[] = (data as { category: string; rules: Criteria }[]).map((p) => {
  const { name, comment, ...rules } = p.rules
  return { category: p.category, name: String(name), comment: String(comment ?? ''), rules }
})

/** Categories in their original order. */
export const PRESET_CATEGORIES: readonly string[] = [...new Set(PRESETS.map((p) => p.category))]

const FR: Record<string, string> = {
  Essentials: 'Essentiels',
  Discovery: 'Découverte',
  Rediscovery: 'Redécouverte',
  Decades: 'Décennies',
  Eras: 'Époques',
  Genre: 'Genres',
  'Genre Fusions': 'Croisements de genres',
  Mood: 'Ambiances',
  'Moods & Vibes': 'Humeurs',
  'Mood Fusions': 'Croisements d’ambiances',
  'Tempo & Energy': 'Tempo et énergie',
  'Musical Keys': 'Tonalités',
  Duration: 'Durée',
  'Track Position': 'Position dans l’album',
  'Album Structure': 'Structure de l’album',
  'Albums & Collections': 'Albums et collections',
  'Quality & Format': 'Qualité et format',
  'Media & Encoding': 'Support et encodage',
  'ReplayGain & Loudness': 'ReplayGain et volume',
  Lyrics: 'Paroles',
  'Language & International': 'Langues et international',
  'Labels & Releases': 'Labels et éditions',
  'Classical & Composed': 'Classique et composition',
  'Production & Credits': 'Production et crédits',
  'Metadata Completeness': 'Qualité des métadonnées',
  'Comments & Tags': 'Commentaires et tags',
  'Copyright & Licensing': 'Droits et licences',
  'Filepath & Organisation': 'Chemins et organisation',
  'Library Housekeeping': 'Entretien de la bibliothèque',
  'Dates & History': 'Dates et historique',
  'Stats & Data': 'Statistiques',
  'Title Patterns': 'Motifs de titres',
  'Complex / Nested': 'Règles imbriquées',
  'Weird & Wonderful': 'Insolites',
  Seasonal: 'Saisons et fêtes',
}

export function categoryLabel(cat: string, locale: string): string {
  return locale === 'fr' ? (FR[cat] ?? cat) : cat
}
