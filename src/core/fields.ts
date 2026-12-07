/**
 * Every field a Navidrome smart playlist understands, checked against Navidrome's own
 * field list (model/criteria/fields.go), its artist roles and the tags of its default
 * mappings.yaml (0.64). Navidrome accepts an unknown field without complaint and then
 * returns an empty playlist, so the editor only offers these, plus free-form custom tags.
 */
import { getLocale } from '../i18n'

export type FieldType = 'string' | 'number' | 'boolean' | 'date'

export type CategoryId =
  | 'track'
  | 'people'
  | 'album'
  | 'dates'
  | 'listening'
  | 'albumStats'
  | 'artistStats'
  | 'file'
  | 'loudness'
  | 'tags'
  | 'sorting'
  | 'ids'

export interface FieldDef {
  name: string
  type: FieldType
  cat: CategoryId
  label: readonly [en: string, fr: string]
  /** Stored as a tag: values can be suggested from /api/tag. */
  tag?: boolean
  /** An artist role: values can be suggested from /api/artist. */
  role?: boolean
  /** isMissing / isPresent work on it. */
  nullable?: boolean
}

export const CATEGORIES: readonly { id: CategoryId; label: readonly [string, string] }[] = [
  { id: 'track', label: ['Track', 'Titre'] },
  { id: 'people', label: ['Artists & credits', 'Artistes et crédits'] },
  { id: 'album', label: ['Album & release', 'Album et édition'] },
  { id: 'dates', label: ['Dates', 'Dates'] },
  { id: 'listening', label: ['Listening & favorites', 'Écoutes et favoris'] },
  { id: 'albumStats', label: ['Album: listening', 'Album : écoutes'] },
  { id: 'artistStats', label: ['Artist: listening', 'Artiste : écoutes'] },
  { id: 'file', label: ['File & quality', 'Fichier et qualité'] },
  { id: 'loudness', label: ['ReplayGain', 'ReplayGain'] },
  { id: 'tags', label: ['Other tags', 'Autres tags'] },
  { id: 'sorting', label: ['Sort names', 'Noms de tri'] },
  { id: 'ids', label: ['Identifiers', 'Identifiants'] },
]

const S = 'string' as const
const N = 'number' as const
const B = 'boolean' as const
const D = 'date' as const

type Opt = Pick<FieldDef, 'tag' | 'role' | 'nullable'>
const f = (cat: CategoryId, name: string, type: FieldType, en: string, fr: string, opt: Opt = {}): FieldDef => ({ name, type, cat, label: [en, fr], ...opt })
const tag = { tag: true, nullable: true }
const role = { role: true, nullable: true }
const nul = { nullable: true }

export const FIELDS: readonly FieldDef[] = [
  f('track', 'title', S, 'Title', 'Titre'),
  f('track', 'album', S, 'Album', 'Album', nul),
  f('track', 'artist', S, 'Artist', 'Artiste', role),
  f('track', 'albumartist', S, 'Album artist', 'Artiste de l’album', role),
  f('track', 'genre', S, 'Genre', 'Genre', tag),
  f('track', 'mood', S, 'Mood', 'Ambiance (mood)', tag),
  f('track', 'year', N, 'Year', 'Année'),
  f('track', 'tracknumber', N, 'Track number', 'Numéro de piste'),
  f('track', 'discnumber', N, 'Disc number', 'Numéro de disque'),
  f('track', 'duration', N, 'Duration (seconds)', 'Durée (secondes)'),
  f('track', 'bpm', N, 'BPM', 'BPM', nul),
  f('track', 'subtitle', S, 'Subtitle', 'Sous-titre', tag),
  f('track', 'discsubtitle', S, 'Disc subtitle', 'Sous-titre du disque', nul),
  f('track', 'grouping', S, 'Grouping', 'Regroupement', tag),
  f('track', 'comment', S, 'Comment', 'Commentaire', nul),
  f('track', 'lyrics', S, 'Lyrics', 'Paroles', nul),

  f('people', 'composer', S, 'Composer', 'Compositeur', role),
  f('people', 'lyricist', S, 'Lyricist', 'Parolier', role),
  f('people', 'performer', S, 'Performer', 'Interprète', role),
  f('people', 'conductor', S, 'Conductor', 'Chef d’orchestre', role),
  f('people', 'arranger', S, 'Arranger', 'Arrangeur', role),
  f('people', 'producer', S, 'Producer', 'Producteur', role),
  f('people', 'engineer', S, 'Engineer', 'Ingénieur du son', role),
  f('people', 'mixer', S, 'Mixer', 'Mixeur', role),
  f('people', 'remixer', S, 'Remixer', 'Remixeur', role),
  f('people', 'djmixer', S, 'DJ mixer', 'DJ mixeur', role),
  f('people', 'director', S, 'Director', 'Réalisateur', role),

  f('album', 'releasetype', S, 'Release type (album, single, live…)', 'Type de sortie (album, single, live…)', tag),
  f('album', 'compilation', B, 'Is a compilation', 'Est une compilation'),
  f('album', 'albumversion', S, 'Album version', 'Version de l’album', tag),
  f('album', 'recordlabel', S, 'Record label', 'Label', tag),
  f('album', 'catalognumber', S, 'Catalog number', 'Numéro de catalogue', nul),
  f('album', 'releasecountry', S, 'Release country', 'Pays de sortie', tag),
  f('album', 'releasestatus', S, 'Release status', 'Statut de sortie', tag),
  f('album', 'media', S, 'Media (CD, Vinyl…)', 'Support (CD, vinyle…)', tag),
  f('album', 'albumcomment', S, 'Album comment', 'Commentaire de l’album', nul),
  f('album', 'tracktotal', S, 'Total tracks (tag)', 'Nombre de pistes (tag)', tag),
  f('album', 'disctotal', S, 'Total discs (tag)', 'Nombre de disques (tag)', tag),

  f('dates', 'dateadded', D, 'Date added', 'Date d’ajout'),
  f('dates', 'datemodified', D, 'Date modified', 'Date de modification'),
  f('dates', 'date', D, 'Recording date', 'Date d’enregistrement'),
  f('dates', 'originalyear', N, 'Original year', 'Année d’origine'),
  f('dates', 'originaldate', D, 'Original date', 'Date d’origine'),
  f('dates', 'releaseyear', N, 'Release year', 'Année de sortie'),
  f('dates', 'releasedate', D, 'Release date', 'Date de sortie'),

  f('listening', 'playcount', N, 'Play count', 'Nombre d’écoutes'),
  f('listening', 'lastplayed', D, 'Last played', 'Dernière écoute'),
  f('listening', 'loved', B, 'Is a favorite', 'Est un favori'),
  f('listening', 'dateloved', D, 'Date added to favorites', 'Date de mise en favori'),
  f('listening', 'rating', N, 'Rating (0–5)', 'Note (0–5)'),
  f('listening', 'daterated', D, 'Date rated', 'Date de notation'),
  f('listening', 'averagerating', N, 'Average rating (all users)', 'Note moyenne (tous les utilisateurs)'),

  f('albumStats', 'albumloved', B, 'Album is a favorite', 'L’album est un favori'),
  f('albumStats', 'albumrating', N, 'Album rating', 'Note de l’album'),
  f('albumStats', 'albumplaycount', N, 'Album play count', 'Écoutes de l’album'),
  f('albumStats', 'albumlastplayed', D, 'Album last played', 'Dernière écoute de l’album'),
  f('albumStats', 'albumdateloved', D, 'Album added to favorites', 'Album mis en favori le'),
  f('albumStats', 'albumdaterated', D, 'Album rated on', 'Album noté le'),
  f('albumStats', 'albumdateadded', D, 'Album added on', 'Album ajouté le'),
  f('albumStats', 'albumdatemodified', D, 'Album modified on', 'Album modifié le'),
  f('albumStats', 'albumduration', N, 'Album duration (seconds)', 'Durée de l’album (secondes)'),
  f('albumStats', 'albumsongcount', N, 'Album track count', 'Nombre de pistes de l’album'),
  f('albumStats', 'albumsize', N, 'Album size (bytes)', 'Taille de l’album (octets)'),

  f('artistStats', 'artistloved', B, 'Artist is a favorite', 'L’artiste est un favori'),
  f('artistStats', 'artistrating', N, 'Artist rating', 'Note de l’artiste'),
  f('artistStats', 'artistplaycount', N, 'Artist play count', 'Écoutes de l’artiste'),
  f('artistStats', 'artistlastplayed', D, 'Artist last played', 'Dernière écoute de l’artiste'),
  f('artistStats', 'artistdateloved', D, 'Artist added to favorites', 'Artiste mis en favori le'),
  f('artistStats', 'artistdaterated', D, 'Artist rated on', 'Artiste noté le'),

  f('file', 'filetype', S, 'File type (flac, mp3…)', 'Type de fichier (flac, mp3…)'),
  f('file', 'codec', S, 'Codec', 'Codec'),
  f('file', 'bitrate', N, 'Bitrate (kbps)', 'Débit (kbit/s)'),
  f('file', 'bitdepth', N, 'Bit depth', 'Profondeur (bits)', nul),
  f('file', 'samplerate', N, 'Sample rate (Hz)', 'Fréquence d’échantillonnage (Hz)'),
  f('file', 'channels', N, 'Channels', 'Canaux'),
  f('file', 'size', N, 'File size (bytes)', 'Taille du fichier (octets)'),
  f('file', 'filepath', S, 'File path (inside the library)', 'Chemin du fichier (dans la bibliothèque)'),
  f('file', 'hascoverart', B, 'Has cover art', 'A une pochette'),
  f('file', 'explicitstatus', S, 'Explicit status', 'Contenu explicite', nul),
  f('file', 'encodedby', S, 'Encoded by', 'Encodé par', tag),
  f('file', 'encodersettings', S, 'Encoder settings', 'Réglages de l’encodeur', tag),
  f('file', 'library_id', N, 'Library ID', 'ID de bibliothèque'),

  f('loudness', 'rgtrackgain', N, 'Track gain (dB)', 'Gain de la piste (dB)', nul),
  f('loudness', 'rgtrackpeak', N, 'Track peak', 'Crête de la piste', nul),
  f('loudness', 'rgalbumgain', N, 'Album gain (dB)', 'Gain de l’album (dB)', nul),
  f('loudness', 'rgalbumpeak', N, 'Album peak', 'Crête de l’album', nul),

  f('tags', 'key', S, 'Musical key', 'Tonalité', tag),
  f('tags', 'language', S, 'Language', 'Langue', tag),
  f('tags', 'script', S, 'Script (alphabet)', 'Écriture (alphabet)', tag),
  f('tags', 'work', S, 'Work', 'Œuvre', tag),
  f('tags', 'movement', S, 'Movement number', 'Numéro de mouvement', tag),
  f('tags', 'movementname', S, 'Movement name', 'Nom du mouvement', tag),
  f('tags', 'movementtotal', S, 'Movement total', 'Nombre de mouvements', tag),
  f('tags', 'copyright', S, 'Copyright', 'Copyright', tag),
  f('tags', 'license', S, 'License', 'Licence', tag),
  f('tags', 'website', S, 'Website', 'Site web', tag),
  f('tags', 'isrc', S, 'ISRC', 'ISRC', tag),
  f('tags', 'barcode', S, 'Barcode', 'Code-barres', tag),
  f('tags', 'asin', S, 'Amazon ASIN', 'ASIN Amazon', tag),

  f('sorting', 'sorttitle', S, 'Sort title', 'Titre de tri', nul),
  f('sorting', 'sortalbum', S, 'Sort album', 'Album de tri', nul),
  f('sorting', 'sortartist', S, 'Sort artist', 'Artiste de tri', nul),
  f('sorting', 'sortalbumartist', S, 'Sort album artist', 'Artiste de l’album de tri', nul),

  f('ids', 'mbz_recording_id', S, 'MusicBrainz recording ID', 'ID d’enregistrement MusicBrainz', nul),
  f('ids', 'mbz_release_track_id', S, 'MusicBrainz release track ID', 'ID de piste MusicBrainz', nul),
  f('ids', 'mbz_album_id', S, 'MusicBrainz album ID', 'ID d’album MusicBrainz', nul),
  f('ids', 'mbz_release_group_id', S, 'MusicBrainz release group ID', 'ID de groupe de sortie MusicBrainz', nul),
  f('ids', 'mbz_artist_id', S, 'MusicBrainz artist ID', 'ID d’artiste MusicBrainz', nul),
  f('ids', 'mbz_album_artist_id', S, 'MusicBrainz album artist ID', 'ID d’artiste de l’album MusicBrainz', nul),
]

const BY_NAME = new Map(FIELDS.map((x) => [x.name, x]))

/**
 * Names Navidrome also accepts, mapped to the field this editor shows. Some come from the
 * NSP Generator script this app is based on, some are Navidrome's own backward-compatible
 * aliases. `track` and `disc` exist as tag names but never match anything: the numbers
 * live in dedicated columns.
 */
export const ALIASES: Readonly<Record<string, string>> = {
  track: 'tracknumber',
  disc: 'discnumber',
  recordingdate: 'date',
  albumtype: 'releasetype',
  replaygain_track_gain: 'rgtrackgain',
  replaygain_track_peak: 'rgtrackpeak',
  replaygain_album_gain: 'rgalbumgain',
  replaygain_album_peak: 'rgalbumpeak',
  titlesort: 'sorttitle',
  albumsort: 'sortalbum',
  artistsort: 'sortartist',
  albumartistsort: 'sortalbumartist',
}

/** Other names Navidrome knows (more tags and roles), valid but not offered in the menus. */
const OTHER_VALID = new Set([
  'artists',
  'albumartists',
  'artistssort',
  'albumartistssort',
  'composersort',
  'lyricistsort',
  'missing',
  'random',
  'id',
  'musicbrainz_artistid',
  'musicbrainz_recordingid',
  'musicbrainz_trackid',
  'musicbrainz_albumartistid',
  'musicbrainz_albumid',
  'musicbrainz_releasegroupid',
  'musicbrainz_composerid',
  'musicbrainz_lyricistid',
  'musicbrainz_directorid',
  'musicbrainz_producerid',
  'musicbrainz_engineerid',
  'musicbrainz_mixerid',
  'musicbrainz_remixerid',
  'musicbrainz_djmixerid',
  'musicbrainz_conductorid',
  'musicbrainz_arrangerid',
  'musicbrainz_performerid',
  'musicbrainz_discid',
  'musicbrainz_workid',
  'maincredit',
])

export function canonicalField(name: string): string {
  const n = name.trim().toLowerCase()
  return ALIASES[n] ?? n
}

export function getField(name: string): FieldDef | undefined {
  return BY_NAME.get(canonicalField(name))
}

/** Known to a default Navidrome install. Custom tags (configured on the server) are not. */
export function isKnownField(name: string): boolean {
  const n = canonicalField(name)
  return BY_NAME.has(n) || OTHER_VALID.has(n)
}

/** Fields that make sense to sort by (every column field and tags). */
export const SORT_FIELDS: readonly FieldDef[] = FIELDS

export function localized(pair: readonly [string, string]): string {
  return getLocale() === 'fr' ? pair[1] : pair[0]
}

export function fieldLabel(name: string): string {
  const def = getField(name)
  return def ? localized(def.label) : name
}
