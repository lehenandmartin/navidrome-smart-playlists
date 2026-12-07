/** Plain-language summary of rules, for lists (presets, saved playlists). */
import { t, type Key } from '../i18n'
import { fieldLabel } from './fields'
import { PLAYLIST_FIELD, valueKind, type Cond, type Group, type SortKey } from './rules'

function condText(c: Cond, playlistName: (id: string) => string): string {
  const op = t(`op.${c.op}` as Key)
  const field = c.field === PLAYLIST_FIELD ? '' : fieldLabel(c.field) + ' '
  const kind = valueKind(c.field, c.op)
  const fmt = (v: string) => (kind === 'text' ? `“${v}”` : kind === 'boolean' ? t(v === 'true' ? 'common.yes' : 'common.no') : v)
  switch (kind) {
    case 'none':
      return `${field}${op}`
    case 'days':
      return `${field}${op} ${c.value} ${t('b.days')}`
    case 'playlist':
      return `${op} “${playlistName(c.value)}”`
  }
  if (c.op === 'inTheRange') return `${field}${op} ${fmt(c.value)} ${t('b.to')} ${fmt(c.value2)}`
  return `${field}${op} ${fmt(c.value)}`
}

export function describeGroup(g: Group, playlistName: (id: string) => string = (id) => id, nested = false): string {
  const sep = ` ${t(g.conj === 'all' ? 'common.and' : 'common.or').toUpperCase()} `
  const parts = g.children.map((c) => (c.kind === 'group' ? describeGroup(c, playlistName, true) : condText(c, playlistName)))
  const s = parts.join(sep)
  return nested && parts.length > 1 ? `(${s})` : s
}

export function describeSort(keys: SortKey[]): string {
  if (keys.length === 0) return ''
  if (keys.some((k) => k.field === 'random')) return t('b.random')
  return keys.map((k) => `${fieldLabel(k.field)} ${k.desc ? '↓' : '↑'}`).join(', ')
}
