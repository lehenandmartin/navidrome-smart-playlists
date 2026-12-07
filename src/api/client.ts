import { AppError, httpError } from '../core/errors'
import type { Criteria } from '../core/rules'
import { t } from '../i18n'
import { readJson, safeFetch } from './http'
import { saveSession, type Session } from './session'

type Obj = Record<string, unknown>
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : [])
const str = (v: unknown): string => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v))

export interface PlaylistInfo {
  id: string
  name: string
  comment: string
  public: boolean
  ownerId: string
  ownerName: string
  songCount: number
  duration: number
  /** Present for smart playlists. */
  rules?: Criteria
  /** Set when the playlist was imported from a file (.nsp or .m3u) during a scan. */
  path: string
  updatedAt: string
}

export interface TrackRow {
  id: string
  albumId: string
  title: string
  artist: string
  album: string
  year: number
  duration: number
}

export interface PreviewSession {
  run: (rules: Criteria, count?: number) => Promise<{ total: number; tracks: TrackRow[] }>
  close: (onUnload?: boolean) => void
}

export interface PlaylistFields {
  name: string
  comment: string
  public: boolean
  rules: Criteria
}

const PAGE = 500
/** Name of the throwaway playlist used to preview rules. Deleted right after reading it. */
export const PREVIEW_NAME = '[preview] Smart Playlists'

/**
 * Normalize what the user typed as server address: add https:// when there is no scheme,
 * drop trailing slashes and the web UI suffix (/app, /app/#/...).
 */
export function normalizeServerUrl(input: string): string {
  let s = input.trim()
  if (s === '') throw new AppError('protocol', t('url.empty'))
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s
  let u: URL
  try {
    u = new URL(s)
  } catch {
    throw new AppError('protocol', t('url.invalid'))
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new AppError('protocol', t('url.scheme'))
  let path = u.pathname.replace(/\/+$/, '')
  path = path.replace(/\/app(\/.*)?$/, '')
  return `${u.protocol}//${u.host}${path}`
}

function playlistFrom(o: Obj): PlaylistInfo {
  const rules = o.rules && typeof o.rules === 'object' ? (o.rules as Criteria) : undefined
  return {
    id: str(o.id),
    name: str(o.name),
    comment: str(o.comment),
    public: o.public === true,
    ownerId: str(o.ownerId),
    ownerName: str(o.ownerName),
    songCount: Number(o.songCount ?? 0),
    duration: Number(o.duration ?? 0),
    rules: rules && (rules.all || rules.any) ? rules : undefined,
    path: str(o.path),
    updatedAt: str(o.updatedAt),
  }
}

function trackFrom(o: Obj): TrackRow {
  return {
    id: str(o.mediaFileId ?? o.id),
    albumId: str(o.albumId),
    title: str(o.title),
    artist: str(o.artist),
    album: str(o.album),
    year: Number(o.year ?? 0),
    duration: Number(o.duration ?? 0),
  }
}

/**
 * Sign in with the Navidrome login (/auth/login). Smart playlists can only be written through
 * Navidrome's native API, which needs this token. The password is only used inside this function.
 */
export async function login(serverInput: string, username: string, password: string): Promise<Navidrome> {
  const serverUrl = normalizeServerUrl(serverInput)
  const res = await safeFetch(serverUrl, `${serverUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!res.ok) throw httpError(res.status, await res.text().catch(() => ''))
  const d = (await readJson(res)) as Obj
  if (typeof d.token !== 'string' || typeof d.id !== 'string') throw new AppError('protocol', t('err.unexpected'))
  const session: Session = {
    serverUrl,
    username: str(d.username) || username,
    userId: d.id,
    isAdmin: d.isAdmin === true,
    jwt: d.token,
    subsonicToken: typeof d.subsonicToken === 'string' ? d.subsonicToken : undefined,
    subsonicSalt: typeof d.subsonicSalt === 'string' ? d.subsonicSalt : undefined,
  }
  // The Subsonic ping is the only place that reports the server version.
  try {
    if (typeof d.subsonicToken === 'string' && typeof d.subsonicSalt === 'string') {
      const q = new URLSearchParams({ u: session.username, t: d.subsonicToken, s: d.subsonicSalt, v: '1.16.1', c: 'smart-playlists', f: 'json' })
      const ping = await safeFetch(serverUrl, `${serverUrl}/rest/ping?${q.toString()}`)
      const body = ((await ping.json()) as Obj)['subsonic-response'] as Obj | undefined
      if (body?.type && body.type !== 'navidrome') throw new AppError('protocol', t('err.notNavidrome', { type: str(body.type) }))
      session.serverVersion = str(body?.serverVersion) || undefined
    }
  } catch (e) {
    if (e instanceof AppError && e.kind === 'protocol') throw e
  }
  const client = new Navidrome(session)
  saveSession(session)
  return client
}

/** Talks to one Navidrome server through its native API. */
export class Navidrome {
  constructor(public session: Session) {}

  private async call(method: string, path: string, opts: { query?: Record<string, string | number>; body?: unknown } = {}): Promise<{ data: unknown; total?: number }> {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(opts.query ?? {})) qs.set(k, String(v))
    const url = `${this.session.serverUrl}${path}${qs.size ? '?' + qs.toString() : ''}`
    const headers: Record<string, string> = { Accept: 'application/json', 'X-ND-Authorization': `Bearer ${this.session.jwt}` }
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await safeFetch(this.session.serverUrl, url, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) })
    // Navidrome slides the session: each answer may carry a fresh token.
    const fresh = res.headers.get('x-nd-authorization')?.replace(/^Bearer\s+/i, '')
    if (fresh && fresh !== this.session.jwt) {
      this.session = { ...this.session, jwt: fresh }
      saveSession(this.session)
    }
    if (!res.ok) throw httpError(res.status, await res.text().catch(() => ''))
    const total = res.headers.get('x-total-count')
    const text = await res.text()
    let data: unknown = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        throw new AppError('protocol', t('err.notJson'), t('err.notJsonDetail', { body: text.slice(0, 200) }))
      }
    }
    return { data, total: total === null ? undefined : Number(total) }
  }

  private async all(path: string, query: Record<string, string | number> = {}): Promise<Obj[]> {
    const out: Obj[] = []
    for (let start = 0; ; start += PAGE) {
      const { data, total } = await this.call('GET', path, { query: { ...query, _start: start, _end: start + PAGE } })
      const rows = arr(data)
      out.push(...rows)
      if (rows.length < PAGE || (total !== undefined && out.length >= total)) return out
    }
  }

  /** Every playlist the user can see, sorted by name. */
  async playlists(): Promise<PlaylistInfo[]> {
    const rows = (await this.all('/api/playlist', { _sort: 'name', _order: 'ASC' })).map(playlistFrom)
    // Preview playlists left behind by a closed tab or a crash.
    for (const p of rows) {
      if (p.name === PREVIEW_NAME && p.ownerId === this.session.userId && !this.livePreviews.has(p.id)) this.remove(p.id).catch(() => undefined)
    }
    return rows.filter((p) => p.name !== PREVIEW_NAME)
  }

  /** Preview playlists in use by this tab: never cleaned up as leftovers. */
  livePreviews = new Set<string>()

  async playlist(id: string): Promise<PlaylistInfo> {
    const { data } = await this.call('GET', `/api/playlist/${encodeURIComponent(id)}`)
    return playlistFrom(data as Obj)
  }

  async create(p: PlaylistFields): Promise<string> {
    const { data } = await this.call('POST', '/api/playlist', { body: p })
    const id = str((data as Obj | null)?.id)
    if (!id) throw new AppError('protocol', t('err.unexpected'))
    return id
  }

  async update(id: string, p: PlaylistFields): Promise<void> {
    await this.call('PUT', `/api/playlist/${encodeURIComponent(id)}`, { body: p })
  }

  async remove(id: string): Promise<void> {
    await this.call('DELETE', `/api/playlist/${encodeURIComponent(id)}`)
  }

  /** First tracks of a playlist and the total. Reading a smart playlist makes Navidrome refresh it. */
  async tracks(id: string, count = 50): Promise<{ total: number; tracks: TrackRow[] }> {
    const { data, total } = await this.call('GET', `/api/playlist/${encodeURIComponent(id)}/tracks`, { query: { _start: 0, _end: count } })
    const rows = arr(data).map(trackFrom)
    return { total: total ?? rows.length, tracks: rows }
  }

  /**
   * What a set of rules gives, without keeping anything. Navidrome only evaluates rules stored
   * in a playlist, so a preview owns one private playlist, updates its rules on each call and
   * deletes it when closed.
   */
  previewSession(): PreviewSession {
    let id: string | null = null
    let creating: Promise<string> | null = null
    let gen = 0
    // Navidrome refuses a smart playlist without rules: the first run creates it with its rules.
    const ensure = (rules: Criteria) => {
      if (id) return Promise.resolve({ id, fresh: false })
      const g = gen
      creating ??= this.create({ name: PREVIEW_NAME, comment: '', public: false, rules }).then((x) => {
        // Closed while it was being created: do not leave it behind.
        if (g !== gen) {
          this.remove(x).catch(() => undefined)
          throw new AppError('protocol', 'closed')
        }
        id = x
        this.livePreviews.add(x)
        return x
      })
      return creating.then((x) => ({ id: x, fresh: true }))
    }
    return {
      run: async (rules, count = 50) => {
        const { id: pid, fresh } = await ensure(rules)
        if (!fresh) await this.update(pid, { name: PREVIEW_NAME, comment: '', public: false, rules })
        return this.tracks(pid, count)
      },
      close: (onUnload = false) => {
        gen++
        const pid = id
        id = null
        creating = null
        if (!pid) return
        this.livePreviews.delete(pid)
        if (onUnload) {
          // The page is going away: a keepalive request survives it.
          fetch(`${this.session.serverUrl}/api/playlist/${encodeURIComponent(pid)}`, {
            method: 'DELETE',
            keepalive: true,
            headers: { 'X-ND-Authorization': `Bearer ${this.session.jwt}` },
          }).catch(() => undefined)
        } else {
          this.remove(pid).catch(() => undefined)
        }
      },
    }
  }

  /** Cover art through the Subsonic API: `al-…` albums, `pl-…` playlists (Navidrome tiles them). */
  coverUrl(id: string, size = 120, version = ''): string | undefined {
    const s = this.session
    if (!s.subsonicToken || !s.subsonicSalt || !id) return undefined
    const q = new URLSearchParams({ id, size: String(size), u: s.username, t: s.subsonicToken, s: s.subsonicSalt, v: '1.16.1', c: 'smart-playlists' })
    if (version) q.set('_', version)
    return `${s.serverUrl}/rest/getCoverArt?${q.toString()}`
  }

  private tagCache = new Map<string, Promise<string[]>>()

  /** Values a tag takes in the library (genres, moods…), most used first. */
  tagValues(tagName: string): Promise<string[]> {
    let p = this.tagCache.get(tagName)
    if (!p) {
      p = this.call('GET', '/api/tag', { query: { tag_name: tagName, _sort: 'songCount', _order: 'DESC', _start: 0, _end: 1000 } }).then(({ data }) =>
        arr(data)
          .map((o) => str(o.tagValue))
          .filter(Boolean),
      )
      p.catch(() => this.tagCache.delete(tagName))
      this.tagCache.set(tagName, p)
    }
    return p
  }

  async searchArtists(name: string, limit = 10): Promise<string[]> {
    const { data } = await this.call('GET', '/api/artist', { query: { name, _sort: 'name', _order: 'ASC', _start: 0, _end: limit } })
    return arr(data)
      .map((o) => str(o.name))
      .filter(Boolean)
  }

  /** Starred artists first, then the most played ones. */
  async favoriteArtists(limit = 8): Promise<{ id: string; name: string }[]> {
    const list = (q: Record<string, string | number>) => this.call('GET', '/api/artist', { query: { ...q, _start: 0, _end: limit } }).then(({ data }) => arr(data))
    const [starred, played] = await Promise.all([
      list({ starred: 'true', _sort: 'starred_at', _order: 'DESC' }).catch(() => []),
      list({ _sort: 'play_count', _order: 'DESC' }),
    ])
    const out: { id: string; name: string }[] = []
    for (const o of [...starred, ...played.filter((o) => Number(o.playCount) > 0)]) {
      const id = str(o.id)
      const name = str(o.name)
      if (id && name && !out.some((x) => x.id === id)) out.push({ id, name })
    }
    return out.slice(0, limit)
  }

  /** Link to the playlist in Navidrome's web UI. */
  webUrl(id: string): string {
    return `${this.session.serverUrl}/app/#/playlist/${encodeURIComponent(id)}/show`
  }

  canEdit(p: PlaylistInfo): boolean {
    return p.ownerId === this.session.userId || this.session.isAdmin
  }
}
