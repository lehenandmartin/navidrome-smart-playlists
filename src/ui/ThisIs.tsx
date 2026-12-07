import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Navidrome } from '../api/client'
import { localized } from '../core/fields'
import { criteriaToDraft, type Draft } from '../core/rules'
import { METHODS, thisIsRules, type ArtistField, type MethodId } from '../core/thisis'
import { t, tn } from '../i18n'
import { Cover } from './Cover'
import { PresetPreviewer, type PresetResult } from './presetPreview'
import { PageHead, useDebounced } from './util'

interface Props {
  client: Navidrome
  onOpen: (draft: Draft) => void
  onBack: () => void
}

/** Picks an artist and a method, then hands a ready draft to the editor. */
export function ThisIs({ client, onOpen, onBack }: Props) {
  const [artist, setArtist] = useState('')
  const [field, setField] = useState<ArtistField>('albumartist')
  const [method, setMethod] = useState<MethodId>('top_rated')
  const [limit, setLimit] = useState('50')
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [error, setError] = useState(false)
  const q = useDebounced(artist.trim(), 250)
  const [favorites, setFavorites] = useState<{ id: string; name: string }[]>([])
  const [results, setResults] = useState<Partial<Record<MethodId, PresetResult | null>>>({})
  const previewer = useMemo(() => new PresetPreviewer(client), [client])
  const lim = useDebounced(limit, 400)

  useEffect(() => {
    client
      .favoriteArtists(8)
      .then(setFavorites)
      .catch(() => undefined)
  }, [client])

  useEffect(() => {
    const onHide = () => previewer.close(true)
    addEventListener('pagehide', onHide)
    return () => {
      removeEventListener('pagehide', onHide)
      previewer.close()
    }
  }, [previewer])

  // An artist counts as chosen once the name matches one of the library, in its spelling.
  const chosen = useMemo(() => {
    const v = artist.trim().toLowerCase()
    return v ? [...favorites.map((f) => f.name), ...suggestions].find((n) => n.toLowerCase() === v) : undefined
  }, [artist, favorites, suggestions])

  useEffect(() => {
    setResults({})
    if (!chosen) return
    const n = Number(lim)
    const cancels = METHODS.map((m) => {
      const rules = thisIsRules(chosen, m.id, field)
      if (n > 0) rules.limit = n
      return previewer.request(`thisis|${field}|${chosen}|${m.id}|${n > 0 ? n : ''}`, rules, (r) => setResults((s) => ({ ...s, [m.id]: r })))
    })
    return () => cancels.forEach((c) => c())
  }, [chosen, field, lim, previewer])

  useEffect(() => {
    if (!q) return setSuggestions([])
    let cancelled = false
    client
      .searchArtists(q, 15)
      .then((r) => !cancelled && setSuggestions(r))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [q, client])

  function open() {
    const name = chosen ?? artist.trim()
    if (!name) return setError(true)
    const m = METHODS.find((x) => x.id === method)!
    const rules = thisIsRules(name, method, field)
    const n = Number(limit)
    if (n > 0) rules.limit = n
    onOpen(criteriaToDraft(rules, { name: t('ti.name', { artist: name }), comment: t('ti.comment', { artist: name, method: localized(m.label).toLowerCase() }) }))
  }

  return (
    <section class="page page-narrow">
      <PageHead title={t('start.thisis')} lead={t('ti.lead')} onBack={onBack} />

      <div class="panel stack">
        {favorites.length > 0 && (
          <div class="field">
            <span class="row-label">{t('ti.favorites')}</span>
            <div class="artist-chips">
              {favorites.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  class={`artist-chip ${chosen === f.name ? 'on' : ''}`}
                  aria-pressed={chosen === f.name}
                  onClick={() => {
                    setArtist(f.name)
                    setError(false)
                  }}
                >
                  <Cover src={client.coverUrl(`ar-${f.id}`, 64)} label={f.name} size={28} class="round" />
                  {f.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <label class="field">
          <span class="row-label">{t('ti.artist')}</span>
          <input
            class="in-large"
            value={artist}
            list="thisis-artists"
            placeholder={t('ti.artistPlaceholder')}
            autoComplete="off"
            aria-invalid={error && !artist.trim()}
            onInput={(e) => {
              setArtist(e.currentTarget.value)
              setError(false)
            }}
          />
          <datalist id="thisis-artists">
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        {error && <p class="field-error">{t('ti.pickArtist')}</p>}
        <span class="seg" role="radiogroup">
          <button type="button" role="radio" aria-checked={field === 'albumartist'} class={field === 'albumartist' ? 'on' : ''} onClick={() => setField('albumartist')}>
            {t('ti.albumartist')}
          </button>
          <button type="button" role="radio" aria-checked={field === 'artist'} class={field === 'artist' ? 'on' : ''} onClick={() => setField('artist')}>
            {t('ti.artist2')}
          </button>
        </span>
      </div>

      <div class="panel stack">
        <span class="row-label">{t('ti.method')}</span>
        <div class="method-grid" role="radiogroup">
          {METHODS.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={method === m.id} class={`method ${method === m.id ? 'on' : ''} ${chosen && results[m.id]?.total === 0 ? 'is-empty' : ''}`} onClick={() => setMethod(m.id)}>
              <span class="method-title">{localized(m.label)}</span>
              <span class="method-hint">{localized(m.hint)}</span>
              {chosen && <MethodPreview result={results[m.id]} />}
            </button>
          ))}
        </div>
      </div>

      <div class="page-foot">
        <label class="inline-row">
          <span class="row-label">{t('ti.limit')}</span>
          <input class="in-num" type="number" min="1" value={limit} onInput={(e) => setLimit(e.currentTarget.value)} />
        </label>
        <button type="button" class="btn btn-primary" onClick={open}>
          {t('ti.continue')}
        </button>
      </div>
    </section>
  )
}

/** Count and first titles of one method for the chosen artist. */
function MethodPreview({ result }: { result: PresetResult | null | undefined }) {
  if (result === undefined) return <span class="method-preview loading" aria-hidden="true" />
  if (!result) return null
  if (result.total === 0) return <span class="method-preview">{t('ti.noTracks')}</span>
  return (
    <span class="method-preview" title={result.tracks.map((tr) => tr.title).join('\n')}>
      <span class="num">{tn('n.tracks', result.total)}</span>
      {' · '}
      {result.tracks.map((tr) => tr.title).join(', ')}
      {result.total > result.tracks.length && '…'}
    </span>
  )
}
