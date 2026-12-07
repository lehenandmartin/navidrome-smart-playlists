import { ArrowDown, ArrowLeft, ArrowUp, Copy, Download, Ellipsis, ExternalLink, Plus, Trash2, X } from 'lucide-preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Navidrome, PlaylistInfo, TrackRow } from '../api/client'
import { blocking, draftToNsp, draftToRules, emptyDraft, slugify, validate, type Criteria, type Draft, type SortKey } from '../core/rules'
import { t } from '../i18n'
import { Mosaic } from './Cover'
import { FieldSelect, RuleEditor } from './RuleEditor'
import { download, ErrorBox, useDebounced } from './util'

export interface EditorSeed {
  draft: Draft
  /** Set when editing a playlist that exists on the server. */
  editing?: PlaylistInfo
}

export const blankSeed = (): EditorSeed => ({ draft: emptyDraft() })

interface Props {
  client: Navidrome
  seed: EditorSeed
  playlists: PlaylistInfo[]
  onSaved: (p: PlaylistInfo) => void
  onDeleted: () => void
  onDuplicate: (d: Draft) => void
  onBack: () => void
}

type Save = { state: 'idle' } | { state: 'busy' } | { state: 'error'; error: unknown }

const snapshot = (d: Draft) => JSON.stringify(draftToNsp(d))

export function Editor({ client, seed, playlists, onSaved, onDeleted, onDuplicate, onBack }: Props) {
  const [draft, setDraft] = useState<Draft>(seed.draft)
  // After a first save, further saves update that playlist instead of creating copies.
  const [editing, setEditing] = useState<PlaylistInfo | undefined>(seed.editing)
  const [savedAs, setSavedAs] = useState<string | null>(seed.editing ? snapshot(seed.draft) : null)
  const [attempted, setAttempted] = useState(false)
  const [save, setSave] = useState<Save>({ state: 'idle' })
  const canEdit = !editing || client.canEdit(editing)

  const issues = useMemo(() => validate(draft), [draft])
  const errors = blocking(issues)
  const ruleErrors = useMemo(() => blocking(validate(draft, { requireName: false })), [draft])
  const nsp = useMemo(() => JSON.stringify(draftToNsp(draft), null, 2), [draft])
  const dirty = savedAs !== snapshot(draft)
  const topIssues = issues.filter((i) => i.id === undefined && i.key !== 'v.nameRequired' && (attempted || i.warn))

  const update = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    if (save.state === 'error') setSave({ state: 'idle' })
  }

  async function runSave() {
    setAttempted(true)
    if (errors.length || !canEdit) return
    setSave({ state: 'busy' })
    const fields = { name: draft.name.trim(), comment: draft.comment.trim(), public: draft.public, rules: draftToRules(draft) }
    try {
      const id = editing ? (await client.update(editing.id, fields), editing.id) : await client.create(fields)
      const p = await client.playlist(id)
      setEditing(p)
      setSavedAs(snapshot(draft))
      setSave({ state: 'idle' })
      onSaved(p)
    } catch (error) {
      setSave({ state: 'error', error })
    }
  }

  async function runDelete() {
    if (!editing) return
    const msg = t('b.confirmDelete', { name: editing.name }) + (editing.path ? '\n\n' + t('b.deleteFile', { path: editing.path }) : '')
    if (!confirm(msg)) return
    try {
      await client.remove(editing.id)
      onDeleted()
    } catch (error) {
      setSave({ state: 'error', error })
    }
  }

  const status = save.state === 'busy' ? t('b.saving') : editing && !dirty ? t('b.saved') : editing || draft.name ? t('b.unsaved') : ''

  return (
    <div class="editor">
      <div class="editor-main">
        <button type="button" class="btn-text back" onClick={onBack}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('common.back')}
        </button>
        <header class="editor-head">
          <div class="title-block">
            <input
              class="title-input"
              value={draft.name}
              placeholder={t('b.namePlaceholder')}
              aria-label={t('b.namePlaceholder')}
              aria-invalid={attempted && !draft.name.trim()}
              onInput={(e) => update({ name: e.currentTarget.value })}
            />
            <input class="desc-input" value={draft.comment} placeholder={t('b.commentPlaceholder')} aria-label={t('b.commentPlaceholder')} onInput={(e) => update({ comment: e.currentTarget.value })} />
            {attempted && !draft.name.trim() && <p class="field-error">{t('v.nameRequired')}</p>}
          </div>
          <div class="head-actions">
            {status && <span class={`status ${dirty ? '' : 'ok'}`}>{status}</span>}
            <button type="button" class="btn btn-primary" onClick={runSave} disabled={save.state === 'busy' || !canEdit || (!!editing && !dirty)}>
              {t('b.save')}
            </button>
            <MoreMenu
              items={[
                editing && { label: t('common.open'), Icon: ExternalLink, href: client.webUrl(editing.id) },
                { label: t('b.duplicate'), Icon: Copy, onClick: () => onDuplicate({ ...draft, name: t('b.copyName', { name: draft.name || t('b.namePlaceholder') }) }) },
                { label: t('common.download'), Icon: Download, onClick: () => download(`${slugify(draft.name)}.nsp`, nsp + '\n') },
                editing && canEdit && { label: t('common.delete'), Icon: Trash2, onClick: runDelete, danger: true },
              ]}
            />
          </div>
        </header>

        {editing && !canEdit && <div class="notice">{t('b.notOwner', { owner: editing.ownerName })}</div>}
        {editing?.path && <div class="notice">{t('b.fromFile', { path: editing.path })}</div>}
        {save.state === 'error' && <ErrorBox error={save.error} />}

        <section class="panel">
          <RuleEditor client={client} playlists={playlists} selfId={editing?.id} issues={issues} showIssues={attempted} root={draft.root} onChange={(root) => update({ root })} />
        </section>

        <section class="panel">
          <h2 class="panel-title">{t('b.order')}</h2>
          <SortEditor keys={draft.sort} onChange={(sort) => update({ sort })} />
          <div class="inline-row">
            <span class="row-label">{t('b.keep')}</span>
            <select
              class="auto"
              value={draft.limitMode}
              onChange={(e) => {
                const mode = e.currentTarget.value as Draft['limitMode']
                update({ limitMode: mode, limit: mode === 'percent' ? (Number(draft.limit) <= 100 && draft.limit ? draft.limit : '10') : draft.limit || '100' })
              }}
            >
              <option value="none">{t('b.limitNone')}</option>
              <option value="count">{t('b.limitCount')}</option>
              <option value="percent">{t('b.limitPercent')}</option>
            </select>
            {draft.limitMode !== 'none' && (
              <>
                <input
                  class="in-num"
                  type="number"
                  min="1"
                  max={draft.limitMode === 'percent' ? 100 : undefined}
                  value={draft.limit}
                  aria-label={t(draft.limitMode === 'percent' ? 'b.limitPercentUnit' : 'b.limitCountUnit')}
                  onInput={(e) => update({ limit: e.currentTarget.value })}
                />
                <span class="muted">{t(draft.limitMode === 'percent' ? 'b.limitPercentUnit' : 'b.limitCountUnit')}</span>
              </>
            )}
          </div>
        </section>

        <details class="panel disclosure">
          <summary>{t('b.options')}</summary>
          <div class="disclosure-body">
            <label class="check">
              <input type="checkbox" checked={draft.public} onChange={(e) => update({ public: e.currentTarget.checked })} />
              <span>{t('b.public')}</span>
            </label>
            <div class="json-head">
              <span class="row-label">{t('b.json')}</span>
              <CopyButton text={nsp} />
            </div>
            <pre class="json">{nsp}</pre>
          </div>
        </details>

        {topIssues.map((i, n) => (
          <div key={n} class={`notice ${i.warn ? '' : 'notice-error'}`}>
            {t(i.key, { field: i.field ?? '' })}
          </div>
        ))}
        {attempted && errors.length > 0 && <div class="notice notice-error">{t('b.fixFirst')}</div>}
      </div>

      <LivePreview client={client} name={draft.name} rules={ruleErrors.length ? null : draftToRules(draft)} />
    </div>
  )
}

// ---------- live preview ----------

type PreviewState = { kind: 'incomplete' } | { kind: 'loading' } | { kind: 'done'; total: number; tracks: TrackRow[] } | { kind: 'error'; error: unknown }

function LivePreview({ client, name, rules }: { client: Navidrome; name: string; rules: Criteria | null }) {
  const session = useMemo(() => client.previewSession(), [client])
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const seq = useRef(0)
  const [state, setState] = useState<PreviewState>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const key = useDebounced(rules ? JSON.stringify(rules) : '', 600)

  useEffect(() => {
    const onHide = () => session.close(true)
    addEventListener('pagehide', onHide)
    return () => {
      removeEventListener('pagehide', onHide)
      session.close()
    }
  }, [session])

  useEffect(() => {
    const n = ++seq.current
    if (!key) {
      setBusy(false)
      // Keep the last result on screen while a rule is being filled in.
      setState((s) => (s.kind === 'done' ? s : { kind: 'incomplete' }))
      return
    }
    setBusy(true)
    // One request at a time, so an older answer never lands after a newer one.
    queue.current = queue.current
      .catch(() => undefined)
      .then(() => (n === seq.current ? session.run(JSON.parse(key) as Criteria) : null))
      .then((r) => {
        if (r && n === seq.current) setState({ kind: 'done', ...r })
      })
      .catch((error) => {
        if (n === seq.current) setState({ kind: 'error', error })
      })
      .finally(() => {
        if (n === seq.current) setBusy(false)
      })
  }, [key, session])

  const tracks = state.kind === 'done' ? state.tracks : []
  const incomplete = !rules
  return (
    <aside class={`preview ${busy ? 'busy' : ''} ${incomplete && state.kind === 'done' ? 'stale' : ''}`} aria-live="polite">
      <div class="preview-head">
        <Mosaic client={client} tracks={tracks} label={name || '♪'} size={96} />
        <div class="preview-title">
          <span class="eyebrow">{t('pv.title')}</span>
          <span class="preview-count">{state.kind === 'done' ? t('pv.count', { n: state.total }) : '—'}</span>
        </div>
      </div>
      {incomplete && <p class="preview-msg">{t('pv.incomplete')}</p>}
      {state.kind === 'error' && <ErrorBox error={state.error} />}
      {state.kind === 'done' && state.total === 0 && <p class="preview-msg">{t('pv.empty')}</p>}
      {tracks.length > 0 && (
        <ol class="tracklist">
          {tracks.map((tr, i) => (
            <li key={`${tr.id}-${i}`}>
              <span class="tl-num">{i + 1}</span>
              <span class="tl-text">
                <span class="tl-title">{tr.title}</span>
                <span class="tl-artist">{tr.artist}</span>
              </span>
              <span class="tl-time">{formatDuration(tr.duration)}</span>
            </li>
          ))}
        </ol>
      )}
      {state.kind === 'done' && state.total > tracks.length && <p class="preview-more">{t('pv.more', { n: state.total - tracks.length })}</p>}
      <p class="fine">{t('pv.help')}</p>
    </aside>
  )
}

export function formatDuration(s: number): string {
  const sec = Math.round(s)
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const r = String(sec % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

// ---------- sort ----------

function SortEditor({ keys, onChange }: { keys: SortKey[]; onChange: (k: SortKey[]) => void }) {
  // No key means Navidrome's default, title ascending: show it as such.
  const shown = keys.length ? keys : [{ field: 'title', desc: false }]
  const random = shown.some((k) => k.field === 'random')
  const set = (i: number, patch: Partial<SortKey>) => {
    if (patch.field === 'random') return onChange([{ field: 'random', desc: false }])
    onChange(shown.map((k, j) => (j === i ? { ...k, ...patch } : k)))
  }
  return (
    <div class="sort-list">
      {shown.map((k, i) => (
        <div class="inline-row" key={i}>
          <span class="row-label">{i === 0 ? t('b.sortBy') : t('b.thenBy')}</span>
          <FieldSelect class="auto" label={t('b.sortBy')} value={k.field} withRandom onChange={(field) => set(i, { field })} />
          {k.field !== 'random' && (
            <button type="button" class="btn btn-quiet dir" onClick={() => set(i, { desc: !k.desc })} aria-label={k.desc ? t('b.desc') : t('b.asc')}>
              {k.desc ? <ArrowDown size={16} strokeWidth={1.5} aria-hidden="true" /> : <ArrowUp size={16} strokeWidth={1.5} aria-hidden="true" />}
              {k.desc ? t('b.desc') : t('b.asc')}
            </button>
          )}
          {i > 0 && (
            <button type="button" class="icon-btn" aria-label={t('b.removeSort')} title={t('b.removeSort')} onClick={() => onChange(shown.filter((_, j) => j !== i))}>
              <X size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>
      ))}
      {!random && (
        <div>
          <button type="button" class="btn-text quiet" onClick={() => onChange([...shown, { field: 'year', desc: false }])}>
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            {t('b.addSort')}
          </button>
        </div>
      )}
    </div>
  )
}

// ---------- small pieces ----------

type MenuItem = { label: string; Icon: typeof Copy; onClick?: () => void; href?: string; danger?: boolean }

function MoreMenu({ items }: { items: (MenuItem | false | undefined)[] }) {
  const ref = useRef<HTMLDetailsElement>(null)
  const close = () => ref.current?.removeAttribute('open')
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close()
    }
    document.addEventListener('click', onDoc)
    return () => document.removeEventListener('click', onDoc)
  }, [])
  return (
    <details class="menu" ref={ref}>
      <summary class="icon-btn boxed" aria-label={t('b.more')} title={t('b.more')}>
        <Ellipsis size={18} strokeWidth={1.5} />
      </summary>
      <div class="menu-pop" role="menu">
        {items.filter((x): x is MenuItem => !!x).map(({ label, Icon, onClick, href, danger }) =>
          href ? (
            <a key={label} role="menuitem" class="menu-item" href={href} target="_blank" rel="noreferrer" onClick={close}>
              <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
              {label}
            </a>
          ) : (
            <button
              key={label}
              type="button"
              role="menuitem"
              class={`menu-item ${danger ? 'danger' : ''}`}
              onClick={() => {
                close()
                onClick?.()
              }}
            >
              <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
              {label}
            </button>
          ),
        )}
      </div>
    </details>
  )
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      class="btn btn-quiet small"
      onClick={() =>
        navigator.clipboard?.writeText(text).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        })
      }
    >
      {copied ? t('common.copied') : t('common.copy')}
    </button>
  )
}
