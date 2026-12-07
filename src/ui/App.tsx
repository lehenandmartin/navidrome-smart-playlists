import { Code, LogOut } from 'lucide-preact'
import { useCallback, useEffect, useRef, useState } from 'preact/hooks'
import { Navidrome, type PlaylistInfo } from '../api/client'
import { clearSession, loadSession } from '../api/session'
import { criteriaToDraft, type Draft } from '../core/rules'
import { onLocaleChange, t } from '../i18n'
import { Brand, REPO_URL } from './Brand'
import { blankSeed, Editor, type EditorSeed } from './Editor'
import { Import } from './Import'
import { Library } from './Library'
import { Login } from './Login'
import { Presets } from './Presets'
import { Start, type StartChoice } from './Start'
import { ThisIs } from './ThisIs'
import { LanguageSelect } from './util'

type View = { kind: 'start' | 'presets' | 'thisis' | 'import' } | { kind: 'editor'; seed: EditorSeed; n: number }

export function App() {
  const [client, setClient] = useState<Navidrome | null>(() => {
    const s = loadSession()
    return s ? new Navidrome(s) : null
  })
  // Re-render everything when the language changes.
  const [, setLocaleVersion] = useState(0)
  useEffect(() => onLocaleChange(() => setLocaleVersion((v) => v + 1)), [])

  const logout = () => {
    clearSession()
    setClient(null)
  }

  if (!client) return <Login onLogin={setClient} />
  return <Workspace key={`${client.session.serverUrl}|${client.session.username}`} client={client} onLogout={logout} />
}

function Workspace({ client, onLogout }: { client: Navidrome; onLogout: () => void }) {
  const [view, setView] = useState<View>({ kind: 'start' })
  // On narrow screens only one side shows: the library, or what is open.
  const [pane, setPane] = useState<'library' | 'main'>('library')
  const [selectedId, setSelectedId] = useState<string>()
  const [playlists, setPlaylists] = useState<PlaylistInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const counter = useRef(0)
  const loadedOnce = useRef(false)

  const reload = useCallback(() => {
    setLoading(true)
    client
      .playlists()
      .then((p) => {
        setPlaylists(p)
        setError(null)
        // Nothing to list yet: on narrow screens, open on the ways to start instead.
        if (!loadedOnce.current) {
          loadedOnce.current = true
          if (!p.some((x) => x.rules && x.ownerId === client.session.userId)) setPane((v) => (v === 'library' ? 'main' : v))
        }
      })
      .catch((e) => {
        setError(e)
        // An expired session cannot be fixed from here: back to the sign-in page.
        if (e && typeof e === 'object' && 'kind' in e && e.kind === 'bad-credentials') onLogout()
      })
      .finally(() => setLoading(false))
  }, [client])

  useEffect(reload, [reload])

  const go = (v: View) => {
    setView(v)
    setPane('main')
    window.scrollTo({ top: 0 })
  }
  const openEditor = (draft: Draft, editing?: PlaylistInfo) => {
    setSelectedId(editing?.id)
    go({ kind: 'editor', seed: { draft, editing }, n: ++counter.current })
  }
  const select = (p: PlaylistInfo) => {
    try {
      openEditor(criteriaToDraft(p.rules ?? {}, { name: p.name, comment: p.comment, public: p.public }), p)
    } catch (e) {
      setError(e)
    }
  }
  const startNew = () => {
    setSelectedId(undefined)
    go({ kind: 'start' })
  }
  const pick = (c: StartChoice) => (c === 'blank' ? openEditor(blankSeed().draft) : go({ kind: c }))
  const toStart = () => go({ kind: 'start' })

  return (
    <div class="app" data-pane={pane}>
      <header class="topbar">
        <Brand />
        <Account client={client} onLogout={onLogout} />
      </header>
      <div class="shell">
        <Library
          client={client}
          playlists={playlists}
          loading={loading}
          error={error}
          selectedId={selectedId}
          creating={view.kind !== 'editor' || !selectedId}
          onSelect={select}
          onNew={startNew}
        />
        <main class="main">
          {view.kind === 'start' && <Start onPick={pick} onBack={() => setPane('library')} />}
          {view.kind === 'presets' && <Presets client={client} playlists={playlists} onOpen={(d) => openEditor(d)} onChanged={reload} onBack={toStart} />}
          {view.kind === 'thisis' && <ThisIs client={client} onOpen={(d) => openEditor(d)} onBack={toStart} />}
          {view.kind === 'import' && <Import client={client} onOpen={(d) => openEditor(d)} onChanged={reload} onBack={toStart} />}
          {view.kind === 'editor' && (
            <Editor
              key={view.n}
              client={client}
              seed={view.seed}
              playlists={playlists}
              onSaved={(p) => {
                setSelectedId(p.id)
                reload()
              }}
              onDeleted={() => {
                setSelectedId(undefined)
                reload()
                setView({ kind: 'start' })
                setPane('library')
              }}
              onDuplicate={(d) => openEditor(d)}
              onBack={() => setPane('library')}
            />
          )}
        </main>
      </div>
    </div>
  )
}

/** Who is signed in where, the language, and the way out. */
function Account({ client, onLogout }: { client: Navidrome; onLogout: () => void }) {
  const ref = useRef<HTMLDetailsElement>(null)
  const s = client.session
  const host = s.serverUrl.replace(/^https?:\/\//, '')

  useEffect(() => {
    const close = (e: Event) => {
      const el = ref.current
      if (el?.open && !el.contains(e.target as Node)) el.open = false
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  return (
    <details class="menu account" ref={ref}>
      <summary class="account-btn">
        <span class="avatar" aria-hidden="true">
          {s.username.slice(0, 1).toUpperCase()}
        </span>
        <span class="account-name">{s.username}</span>
      </summary>
      <div class="menu-pop account-pop">
        <div class="account-info">
          <span class="row-label">{t('acct.server')}</span>
          <span class="account-host">{host}</span>
          <span class="muted small">
            {s.serverVersion ? `Navidrome ${s.serverVersion.split(' ')[0]}` : 'Navidrome'}
            {s.isAdmin && ' · admin'}
          </span>
        </div>
        <LanguageSelect />
        <a class="menu-item" href={REPO_URL} target="_blank" rel="noreferrer">
          <Code size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('acct.source')}
        </a>
        <button type="button" class="menu-item" onClick={onLogout}>
          <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('common.signOut')}
        </button>
      </div>
    </details>
  )
}
