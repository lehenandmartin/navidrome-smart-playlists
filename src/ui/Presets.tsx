import { Check, Search } from 'lucide-preact'
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Navidrome, PlaylistInfo } from '../api/client'
import { describeGroup } from '../core/describe'
import { categoryLabel, PRESET_CATEGORIES, PRESETS, presetNames, presetText, type Preset } from '../core/presets'
import { criteriaToDraft, type Draft } from '../core/rules'
import { getLocale, t, tn } from '../i18n'
import { Mosaic } from './Cover'
import { PresetPreviewer, type PresetResult } from './presetPreview'
import { ErrorBox, PageHead, ProgressBar } from './util'

interface Props {
  client: Navidrome
  playlists: PlaylistInfo[]
  onOpen: (draft: Draft) => void
  onChanged: () => void
  onBack: () => void
}

type ItemState = { state: 'busy' } | { state: 'created' } | { state: 'error'; error: unknown }
type Bulk = { done: number; total: number; created: number; skipped: number; failed: number; finished: boolean }

const HIDE_KEY = 'navidrome-smart-playlists.hideEmpty'

const norm = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

export function Presets({ client, playlists, onOpen, onChanged, onBack }: Props) {
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState('')
  const [items, setItems] = useState<Record<string, ItemState>>({})
  const [bulk, setBulk] = useState<Bulk | null>(null)
  const locale = getLocale()
  const [hideEmpty, setHideEmpty] = useState(() => localStorage.getItem(HIDE_KEY) !== '0')
  // Presets known to match nothing in this library, as their previews come in.
  const [empties, setEmpties] = useState<Set<string>>(() => new Set())
  const onResult = useCallback((name: string, r: PresetResult | null) => {
    if (r?.total !== 0) return
    setEmpties((s) => (s.has(name) ? s : new Set(s).add(name)))
  }, [])
  const toggleHide = (on: boolean) => {
    setHideEmpty(on)
    localStorage.setItem(HIDE_KEY, on ? '1' : '0')
  }
  const previewer = useMemo(() => new PresetPreviewer(client), [client])

  useEffect(() => {
    const onHide = () => previewer.close(true)
    addEventListener('pagehide', onHide)
    return () => {
      removeEventListener('pagehide', onHide)
      previewer.close()
    }
  }, [previewer])

  // Only the user's own playlists count: a name used by someone else does not conflict.
  const existing = useMemo(() => new Set(playlists.filter((p) => p.ownerId === client.session.userId).map((p) => p.name.toLowerCase())), [playlists, client])

  const matching = useMemo(() => {
    const q = norm(query.trim())
    return PRESETS.filter((p) => {
      if (cat && p.category !== cat) return false
      if (!q) return true
      // Both languages match, so a name read in the docs still finds the preset.
      const fr = presetText(p, 'fr')
      return norm(`${p.name} ${p.comment} ${fr.name} ${fr.comment} ${p.category} ${categoryLabel(p.category, locale)}`).includes(q)
    })
  }, [query, cat, locale])
  const shown = hideEmpty ? matching.filter((p) => !empties.has(p.name)) : matching
  const hiddenCount = matching.length - shown.length
  // Saved under either language's name, it already exists.
  const exists = (p: Preset) => presetNames(p).some((n) => existing.has(n.toLowerCase()))
  const addable = shown.filter((p) => !exists(p) && items[p.name]?.state !== 'created')

  async function createOne(p: Preset): Promise<'created' | 'skipped' | 'failed'> {
    if (exists(p)) return 'skipped'
    setItems((s) => ({ ...s, [p.name]: { state: 'busy' } }))
    try {
      await client.create({ ...presetText(p, locale), public: false, rules: p.rules })
      setItems((s) => ({ ...s, [p.name]: { state: 'created' } }))
      return 'created'
    } catch (error) {
      setItems((s) => ({ ...s, [p.name]: { state: 'error', error } }))
      return 'failed'
    }
  }

  async function createShown() {
    const list = addable
    const server = client.session.serverUrl.replace(/^https?:\/\//, '')
    if (!confirm(t('p.confirmMany', { n: list.length, server }))) return
    const b: Bulk = { done: 0, total: list.length, created: 0, skipped: 0, failed: 0, finished: false }
    setBulk({ ...b })
    for (const p of list) {
      b[await createOne(p)]++
      b.done++
      setBulk({ ...b })
    }
    setBulk({ ...b, finished: true })
    onChanged()
  }

  const busy = bulk !== null && !bulk.finished

  return (
    <section class="page">
      <PageHead title={t('start.presets')} lead={t('p.lead')} onBack={onBack} />

      <div class="toolbar">
        <label class="search">
          <Search size={16} strokeWidth={1.5} aria-hidden="true" />
          <input type="search" placeholder={t('p.search')} aria-label={t('p.search')} value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
        </label>
        {(cat || query.trim()) && addable.length > 0 && (
          <button type="button" class="btn btn-quiet" disabled={busy} onClick={createShown}>
            {t('p.addShown', { n: addable.length })}
          </button>
        )}
        <label class="check small">
          <input type="checkbox" checked={hideEmpty} onChange={(e) => toggleHide(e.currentTarget.checked)} />
          <span>{t('p.hideEmpty')}</span>
        </label>
      </div>

      <div class="chips" role="radiogroup" aria-label={t('p.all')}>
        <button type="button" role="radio" aria-checked={!cat} class={`chip ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>
          {t('p.all')}
        </button>
        {PRESET_CATEGORIES.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={cat === c} class={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(cat === c ? '' : c)}>
            {categoryLabel(c, locale)}
          </button>
        ))}
      </div>

      {bulk && !bulk.finished && <ProgressBar label={t('p.progress')} done={bulk.done} total={bulk.total} />}
      {bulk?.finished && (
        <div class="notice notice-ok" role="status">
          {t('p.done', { created: bulk.created, skipped: bulk.skipped, failed: bulk.failed })}{' '}
          <button class="btn-text" onClick={() => setBulk(null)}>
            {t('common.dismiss')}
          </button>
        </div>
      )}

      {shown.length === 0 && <p class="muted">{t('p.none')}</p>}
      <ul class="list">
        {shown.map((p) => {
          const st = items[p.name]
          const done = st?.state === 'created' || exists(p)
          return (
            <li key={p.name} class="list-row">
              <PresetMain client={client} previewer={previewer} preset={p} onOpen={onOpen} onResult={onResult} />
              {!cat && <span class="list-tag">{categoryLabel(p.category, locale)}</span>}
              {done ? (
                <span class="added">
                  <Check size={16} strokeWidth={1.5} aria-hidden="true" />
                  {st?.state === 'created' ? t('p.added') : t('p.exists')}
                </span>
              ) : (
                <button type="button" class="btn btn-quiet small" disabled={st?.state === 'busy' || busy} onClick={() => createOne(p).then(onChanged)}>
                  {t('p.add')}
                </button>
              )}
              {st?.state === 'error' && <ErrorBox error={st.error} />}
            </li>
          )
        })}
      </ul>
      <p class="fine">
        {tn('n.presets', shown.length)}
        {hiddenCount > 0 && ` · ${tn('p.hiddenEmpty', hiddenCount)}`}
      </p>
    </section>
  )
}

function summary(p: Preset): string {
  try {
    return describeGroup(criteriaToDraft(p.rules).root)
  } catch {
    return ''
  }
}

/** Name, description, and the first tracks it would hold, evaluated once the row is on screen. */
function PresetMain({
  client,
  previewer,
  preset: p,
  onOpen,
  onResult,
}: {
  client: Navidrome
  previewer: PresetPreviewer
  preset: Preset
  onOpen: (d: Draft) => void
  onResult: (name: string, r: PresetResult | null) => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const [result, setResult] = useState<PresetResult | null | undefined>(undefined)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let cancel: (() => void) | null = null
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !cancel) cancel = previewer.request(p.name, p.rules, (r) => {
            setResult(r)
            onResult(p.name, r)
          })
        else if (!e.isIntersecting && cancel) {
          cancel()
          cancel = null
        }
      },
      { rootMargin: '200px 0px' },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      cancel?.()
    }
  }, [previewer, p, onResult])

  const empty = result?.total === 0
  const text = presetText(p, getLocale())
  return (
    <button ref={ref} type="button" class={`list-main with-cover ${empty ? 'is-empty' : ''}`} onClick={() => onOpen(criteriaToDraft(p.rules, text))} title={summary(p)}>
      <Mosaic client={client} tracks={result?.tracks ?? []} label={text.name} size={44} />
      <span class="list-text">
        <span class="list-title">{text.name}</span>
        <span class="list-sub">{text.comment}</span>
        {result === undefined && <span class="list-tracks loading" aria-hidden="true" />}
        {result && result.total > 0 && (
          <span class="list-tracks" title={result.tracks.map((tr) => `${tr.title} — ${tr.artist}`).join('\n')}>
            <span class="num">{tn('n.tracks', result.total)}</span>
            {' · '}
            {result.tracks.map((tr) => tr.title).join(', ')}
            {result.total > result.tracks.length && '…'}
          </span>
        )}
        {empty && <span class="list-tracks">{t('p.empty')}</span>}
      </span>
    </button>
  )
}
