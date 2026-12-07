/** Session kept for the lifetime of the tab, in sessionStorage only. Never contains the password. */
export interface Session {
  serverUrl: string
  username: string
  userId: string
  isAdmin: boolean
  /** Navidrome native API token (JWT). Refreshed by the server on each answer. */
  jwt: string
  /** Subsonic token auth (md5(password + salt), not the password), only used to load cover art. */
  subsonicToken?: string
  subsonicSalt?: string
  serverVersion?: string
}

const KEY = 'navidrome-smart-playlists.session'

export function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    const s = raw ? (JSON.parse(raw) as Session) : null
    return s && s.jwt && s.userId ? s : null
  } catch {
    return null
  }
}

export function saveSession(s: Session): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // Storage unavailable (private mode): the session lives in memory only.
  }
}

export function clearSession(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
