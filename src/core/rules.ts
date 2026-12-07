/**
 * Editor model for smart playlist rules, and conversion to and from Navidrome's criteria
 * JSON (the content of an .nsp file, and the `rules` field of the native playlist API).
 * Pure: no DOM, no fetch.
 */
import { canonicalField, getField, isKnownField, type FieldType } from './fields'

export type Op =
  | 'is'
  | 'isNot'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'gt'
  | 'lt'
  | 'inTheRange'
  | 'before'
  | 'after'
  | 'inTheLast'
  | 'notInTheLast'
  | 'inPlaylist'
  | 'notInPlaylist'
  | 'isMissing'
  | 'isPresent'

export const ALL_OPS: readonly Op[] = [
  'is',
  'isNot',
  'contains',
  'notContains',
  'startsWith',
  'endsWith',
  'gt',
  'lt',
  'inTheRange',
  'before',
  'after',
  'inTheLast',
  'notInTheLast',
  'inPlaylist',
  'notInPlaylist',
  'isMissing',
  'isPresent',
]
const OP_BY_LOWER = new Map(ALL_OPS.map((o) => [o.toLowerCase(), o]))

/** Pseudo field for playlist membership: Navidrome expects `{"inPlaylist": {"id": "…"}}`. */
export const PLAYLIST_FIELD = 'id'

export type Conj = 'all' | 'any'

export interface Cond {
  kind: 'cond'
  id: number
  field: string
  op: Op
  /** Kept as typed text; converted when building the JSON. */
  value: string
  /** Upper bound for inTheRange. */
  value2: string
}

export interface Group {
  kind: 'group'
  id: number
  conj: Conj
  children: Node[]
}

export type Node = Cond | Group

export interface SortKey {
  field: string
  desc: boolean
}

export type LimitMode = 'none' | 'count' | 'percent'

export interface Draft {
  name: string
  comment: string
  public: boolean
  root: Group
  /** Empty: Navidrome's default (title). A single `random` key: shuffled. */
  sort: SortKey[]
  limitMode: LimitMode
  limit: string
}

/** The JSON Navidrome stores, as found in an .nsp file. */
export type Criteria = Record<string, unknown>

let nextId = 1
export const newId = (): number => nextId++

export function newCond(field = 'genre', op: Op = 'is', value = ''): Cond {
  return { kind: 'cond', id: newId(), field, op, value, value2: '' }
}

export function newGroup(conj: Conj = 'all', children: Node[] = []): Group {
  return { kind: 'group', id: newId(), conj, children }
}

export function emptyDraft(): Draft {
  return { name: '', comment: '', public: false, root: newGroup('all', [newCond()]), sort: [], limitMode: 'none', limit: '' }
}

// ---------- operators ----------

/** Type used to pick operators and value inputs. Unknown (custom) fields act as text. */
export function fieldType(field: string): FieldType | 'playlist' | 'custom' {
  if (field === PLAYLIST_FIELD) return 'playlist'
  return getField(field)?.type ?? 'custom'
}

export function operatorsFor(field: string): Op[] {
  const type = fieldType(field)
  const def = getField(field)
  const missing: Op[] = def?.nullable ? ['isPresent', 'isMissing'] : []
  switch (type) {
    case 'playlist':
      return ['inPlaylist', 'notInPlaylist']
    case 'string':
      return ['is', 'isNot', 'contains', 'notContains', 'startsWith', 'endsWith', ...missing]
    case 'number':
      return ['is', 'isNot', 'gt', 'lt', 'inTheRange', ...missing]
    case 'boolean':
      return ['is', 'isNot']
    case 'date':
      return ['inTheLast', 'notInTheLast', 'before', 'after', 'inTheRange', 'is', 'isNot']
    case 'custom':
      return ['is', 'isNot', 'contains', 'notContains', 'startsWith', 'endsWith', 'gt', 'lt', 'inTheRange', 'isPresent', 'isMissing']
  }
}

/** What kind of value input an operator needs on a field. */
export type ValueKind = 'none' | 'text' | 'number' | 'boolean' | 'date' | 'days' | 'playlist'

export function valueKind(field: string, op: Op): ValueKind {
  if (op === 'isMissing' || op === 'isPresent') return 'none'
  if (op === 'inPlaylist' || op === 'notInPlaylist') return 'playlist'
  if (op === 'inTheLast' || op === 'notInTheLast') return 'days'
  const type = fieldType(field)
  if (type === 'boolean') return 'boolean'
  if (type === 'date') return 'date'
  if (type === 'number') return 'number'
  return 'text'
}

/** Keep the operator if it still applies to the new field, else take the first one. */
export function changeField(c: Cond, field: string): Cond {
  const ops = operatorsFor(field)
  const op = ops.includes(c.op) ? c.op : ops[0]
  const keep = valueKind(c.field, c.op) === valueKind(field, op)
  const value = keep ? c.value : fieldType(field) === 'boolean' ? 'true' : ''
  return { ...c, field, op, value, value2: keep ? c.value2 : '' }
}

export function changeOp(c: Cond, op: Op): Cond {
  const keep = valueKind(c.field, c.op) === valueKind(c.field, op)
  const value = keep ? c.value : valueKind(c.field, op) === 'boolean' ? 'true' : ''
  return { ...c, op, value: value, value2: keep ? c.value2 : '' }
}

// ---------- validation ----------

export type IssueKey =
  | 'v.nameRequired'
  | 'v.valueRequired'
  | 'v.notNumber'
  | 'v.notDate'
  | 'v.notDays'
  | 'v.rangeOrder'
  | 'v.emptyGroup'
  | 'v.noRules'
  | 'v.unknownField'
  | 'v.limit'
  | 'v.percent'

export interface Issue {
  /** Condition or group id; absent for playlist-level problems. */
  id?: number
  key: IssueKey
  /** Warnings do not block saving. */
  warn?: boolean
  field?: string
}

const NUM_RE = /^-?\d+(\.\d+)?$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isValidDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s)
}

function checkValue(kind: ValueKind, v: string, id: number, out: Issue[]): boolean {
  const s = v.trim()
  if (kind === 'none' || kind === 'boolean') return true
  if (!s) {
    out.push({ id, key: 'v.valueRequired' })
    return false
  }
  if (kind === 'number' && !NUM_RE.test(s)) {
    out.push({ id, key: 'v.notNumber' })
    return false
  }
  if (kind === 'days' && !/^\d+$/.test(s)) {
    out.push({ id, key: 'v.notDays' })
    return false
  }
  if (kind === 'date' && !isValidDate(s)) {
    out.push({ id, key: 'v.notDate' })
    return false
  }
  return true
}

export function validate(d: Draft, opts: { requireName?: boolean } = {}): Issue[] {
  const out: Issue[] = []
  if (opts.requireName !== false && !d.name.trim()) out.push({ key: 'v.nameRequired' })
  if (d.root.children.length === 0) out.push({ key: 'v.noRules' })

  const walk = (g: Group, isRoot: boolean) => {
    if (!isRoot && g.children.length === 0) out.push({ id: g.id, key: 'v.emptyGroup' })
    for (const n of g.children) {
      if (n.kind === 'group') {
        walk(n, false)
        continue
      }
      if (!n.field.trim()) {
        out.push({ id: n.id, key: 'v.valueRequired' })
        continue
      }
      if (n.field !== PLAYLIST_FIELD && !isKnownField(n.field)) out.push({ id: n.id, key: 'v.unknownField', warn: true, field: n.field })
      const kind = valueKind(n.field, n.op)
      const ok1 = checkValue(kind, n.value, n.id, out)
      if (n.op === 'inTheRange') {
        const ok2 = checkValue(kind, n.value2, n.id, out)
        if (ok1 && ok2 && kind === 'number' && Number(n.value) > Number(n.value2)) out.push({ id: n.id, key: 'v.rangeOrder' })
        if (ok1 && ok2 && kind === 'date' && n.value.trim() > n.value2.trim()) out.push({ id: n.id, key: 'v.rangeOrder' })
      }
    }
  }
  walk(d.root, true)

  for (const k of d.sort) {
    if (k.field !== 'random' && !isKnownField(k.field)) out.push({ key: 'v.unknownField', warn: true, field: k.field })
  }
  if (d.limitMode !== 'none') {
    const n = Number(d.limit)
    if (!/^\d+$/.test(d.limit.trim()) || n < 1) out.push({ key: 'v.limit' })
    else if (d.limitMode === 'percent' && n > 100) out.push({ key: 'v.percent' })
  }
  return out
}

export const blocking = (issues: Issue[]): Issue[] => issues.filter((i) => !i.warn)

// ---------- draft → JSON ----------

function typedValue(kind: ValueKind, field: string, raw: string): unknown {
  const s = raw.trim()
  switch (kind) {
    case 'number':
    case 'days':
      return Number(s)
    case 'boolean':
      return s === 'true'
    case 'text':
      // Spaces matter ("starts with 'The '"). Custom tags may hold numbers: compare them
      // as numbers when they look like one.
      return fieldType(field) === 'custom' && NUM_RE.test(s) ? Number(s) : raw
    default:
      return s
  }
}

function condToJson(c: Cond): Criteria {
  const field = c.field === PLAYLIST_FIELD ? PLAYLIST_FIELD : canonicalField(c.field)
  const kind = valueKind(c.field, c.op)
  let value: unknown
  if (kind === 'none') value = true
  else if (c.op === 'inTheRange') value = [typedValue(kind, field, c.value), typedValue(kind, field, c.value2)]
  else value = typedValue(kind, field, c.value)
  return { [c.op]: { [field]: value } }
}

function groupToJson(g: Group): Criteria {
  return { [g.conj]: g.children.map(nodeToJson) }
}

function nodeToJson(n: Node): Criteria {
  return n.kind === 'group' ? groupToJson(n) : condToJson(n)
}

/**
 * Sort as Navidrome reads it. One key keeps the classic `sort` + `order` form, which every
 * Navidrome version with smart playlists understands; several keys use `+a,-b`.
 */
export function sortToJson(keys: SortKey[]): { sort?: string; order?: string } {
  const valid = keys.filter((k) => k.field)
  if (valid.length === 0) return {}
  if (valid.some((k) => k.field === 'random')) return { sort: 'random' }
  if (valid.length === 1) {
    const k = valid[0]
    return k.desc ? { sort: canonicalField(k.field), order: 'desc' } : { sort: canonicalField(k.field) }
  }
  return { sort: valid.map((k) => (k.desc ? '-' : '+') + canonicalField(k.field)).join(',') }
}

/** Rules only, as sent in the `rules` field of the native API. */
export function draftToRules(d: Draft): Criteria {
  const out: Criteria = groupToJson(d.root)
  Object.assign(out, sortToJson(d.sort))
  const n = Number(d.limit)
  if (d.limitMode === 'count' && n > 0) out.limit = n
  if (d.limitMode === 'percent' && n > 0) out.limitPercent = Math.min(100, n)
  return out
}

/** Full .nsp content: name and comment first, like the files people write by hand. */
export function draftToNsp(d: Draft): Criteria {
  const head: Criteria = { name: d.name.trim() }
  if (d.comment.trim()) head.comment = d.comment.trim()
  if (d.public) head.public = true
  return { ...head, ...draftToRules(d) }
}

// ---------- JSON → draft ----------

export class RulesError extends Error {}

function rawToText(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  return String(v)
}

function parseNode(key: string, raw: unknown): Node {
  const lower = key.toLowerCase()
  if (lower === 'all' || lower === 'any') {
    if (!Array.isArray(raw)) throw new RulesError(`"${key}" must be a list`)
    return newGroup(lower, raw.flatMap(parseEntry))
  }
  const op = OP_BY_LOWER.get(lower)
  if (!op) throw new RulesError(`Unknown operator "${key}"`)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new RulesError(`"${key}" must be an object`)
  const entries = Object.entries(raw as Record<string, unknown>)
  if (entries.length !== 1) throw new RulesError(`"${key}" must name exactly one field`)
  const [fieldRaw, v] = entries[0]
  const field = op === 'inPlaylist' || op === 'notInPlaylist' ? PLAYLIST_FIELD : canonicalField(fieldRaw)
  const c = newCond(field, op)
  if (op === 'inTheRange') {
    if (!Array.isArray(v) || v.length !== 2) throw new RulesError(`"inTheRange" needs two values`)
    c.value = rawToText(v[0])
    c.value2 = rawToText(v[1])
  } else if (op === 'isMissing' || op === 'isPresent') {
    // {"isMissing": {"genre": false}} means present.
    if (v === false || v === 'false') c.op = op === 'isMissing' ? 'isPresent' : 'isMissing'
  } else {
    c.value = rawToText(v)
  }
  return c
}

/** One array element may hold several keys: Navidrome reads each as its own rule. */
function parseEntry(e: unknown): Node[] {
  if (!e || typeof e !== 'object' || Array.isArray(e)) throw new RulesError('Each rule must be an object')
  return Object.entries(e as Record<string, unknown>).map(([k, v]) => parseNode(k, v))
}

export function parseSort(sort: unknown, order: unknown): SortKey[] {
  if (typeof sort !== 'string' || !sort.trim()) return []
  const flip = typeof order === 'string' && order.trim().toLowerCase() === 'desc'
  return sort
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const desc = p.startsWith('-')
      const field = canonicalField(p.replace(/^[+-]/, '').trim())
      return { field, desc: field === 'random' ? false : desc !== flip }
    })
}

/** Accepts a full .nsp document or bare rules. */
export function criteriaToDraft(c: Criteria, meta: { name?: string; comment?: string; public?: boolean } = {}): Draft {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new RulesError('Expected a JSON object')
  const lower = new Map(Object.entries(c).map(([k, v]) => [k.toLowerCase(), v]))
  const hasAll = lower.has('all')
  const hasAny = lower.has('any')
  if (hasAll && hasAny) throw new RulesError('Use either "all" or "any" at the top level, not both')
  const conj: Conj = hasAny ? 'any' : 'all'
  const list = lower.get(conj)
  const root = list === undefined || list === null ? newGroup(conj) : (parseNode(conj, list) as Group)

  const limit = Number(lower.get('limit') ?? 0)
  const percent = Number(lower.get('limitpercent') ?? 0)
  const name = meta.name ?? rawToText(lower.get('name'))
  const comment = meta.comment ?? rawToText(lower.get('comment'))
  return {
    name,
    comment,
    public: meta.public ?? lower.get('public') === true,
    root,
    sort: parseSort(lower.get('sort'), lower.get('order')),
    limitMode: limit > 0 ? 'count' : percent > 0 ? 'percent' : 'none',
    limit: limit > 0 ? String(limit) : percent > 0 ? String(percent) : '',
  }
}

/** .nsp files may contain // comments (the Navidrome docs show one). */
export function parseNspText(text: string): Criteria {
  const stripped = text.replace(/^﻿/, '').replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_m, str: string | undefined) => str ?? '')
  // Trailing commas left behind by a commented-out last line.
  const cleaned = stripped.replace(/,(\s*[}\]])/g, '$1')
  try {
    return JSON.parse(cleaned) as Criteria
  } catch (e) {
    throw new RulesError(e instanceof Error ? e.message : String(e))
  }
}

/** Number of conditions, nested groups included. */
export function countConds(g: Group): number {
  return g.children.reduce((n, c) => n + (c.kind === 'group' ? countConds(c) : 1), 0)
}

/** Every field a set of rules uses, for display and checks. */
export function usedFields(g: Group): string[] {
  const out = new Set<string>()
  const walk = (x: Group) => x.children.forEach((c) => (c.kind === 'group' ? walk(c) : out.add(c.field)))
  walk(g)
  return [...out]
}

// ---------- tree edits (immutable) ----------

export function updateNode(g: Group, id: number, fn: (n: Node) => Node | null): Group {
  const children: Node[] = []
  for (const c of g.children) {
    if (c.id === id) {
      const r = fn(c)
      if (r) children.push(r)
    } else if (c.kind === 'group') {
      children.push(updateNode(c, id, fn))
    } else {
      children.push(c)
    }
  }
  return { ...g, children }
}

export function mapGroup(g: Group, id: number, fn: (g: Group) => Group): Group {
  if (g.id === id) return fn(g)
  return { ...g, children: g.children.map((c) => (c.kind === 'group' ? mapGroup(c, id, fn) : c)) }
}

export function slugify(name: string): string {
  const s = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return s || 'smart-playlist'
}
