import { Plus, X } from 'lucide-preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import type { Navidrome, PlaylistInfo } from '../api/client'
import { CATEGORIES, FIELDS, getField, localized } from '../core/fields'
import {
  changeField,
  changeOp,
  mapGroup,
  newCond,
  newGroup,
  operatorsFor,
  PLAYLIST_FIELD,
  updateNode,
  valueKind,
  type Conj,
  type Cond,
  type Group,
  type Issue,
  type Op,
} from '../core/rules'
import { t, type Key } from '../i18n'
import { useDebounced } from './util'

const CUSTOM = '__custom'

interface Ctx {
  client: Navidrome
  playlists: PlaylistInfo[]
  /** Id of the playlist being edited: it cannot reference itself. */
  selfId?: string
  issues: Issue[]
  showIssues: boolean
  setRoot: (fn: (g: Group) => Group) => void
}

/** "all / any" as two buttons, read inside a sentence. */
export function ConjSwitch({ value, onChange }: { value: Conj; onChange: (c: Conj) => void }) {
  return (
    <span class="seg" role="radiogroup">
      {(['all', 'any'] as const).map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} class={value === c ? 'on' : ''} onClick={() => onChange(c)}>
          {t(c === 'all' ? 'b.matchAll' : 'b.matchAny')}
        </button>
      ))}
    </span>
  )
}

export function RuleEditor(props: Omit<Ctx, 'setRoot'> & { root: Group; onChange: (g: Group) => void }) {
  const { root, onChange, ...rest } = props
  const ctx: Ctx = { ...rest, setRoot: (fn) => onChange(fn(root)) }
  return (
    <div class="rules">
      <p class="sentence">
        {t('b.match1')} <ConjSwitch value={root.conj} onChange={(conj) => onChange({ ...root, conj })} /> {t('b.match2')}
      </p>
      <GroupBody group={root} ctx={ctx} depth={0} />
    </div>
  )
}

function GroupBody({ group, ctx, depth }: { group: Group; ctx: Ctx; depth: number }) {
  const add = (node: Cond | Group) => ctx.setRoot((r) => mapGroup(r, group.id, (g) => ({ ...g, children: [...g.children, node] })))
  const groupIssue = ctx.showIssues && ctx.issues.find((i) => i.id === group.id)
  return (
    <div class="rule-list">
      {group.children.length === 0 && depth === 0 && <p class="muted small">{t('b.noRules')}</p>}
      {group.children.map((n) =>
        n.kind === 'group' ? <SubGroup key={n.id} group={n} ctx={ctx} depth={depth + 1} /> : <CondRow key={n.id} cond={n} ctx={ctx} />,
      )}
      {groupIssue && <p class="field-error">{t(groupIssue.key)}</p>}
      <div class="rule-add">
        <button type="button" class="btn-text" onClick={() => add(newCond())}>
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('b.addRule')}
        </button>
        {depth < 3 && (
          <button type="button" class="btn-text quiet" onClick={() => add(newGroup(group.conj === 'all' ? 'any' : 'all', [newCond()]))}>
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            {t('b.addGroup')}
          </button>
        )}
      </div>
    </div>
  )
}

function SubGroup({ group, ctx, depth }: { group: Group; ctx: Ctx; depth: number }) {
  return (
    <div class="rule-group">
      <div class="rule-group-head">
        <span class="sentence small">
          <ConjSwitch value={group.conj} onChange={(conj) => ctx.setRoot((r) => mapGroup(r, group.id, (g) => ({ ...g, conj })))} /> {t('b.match2')}
        </span>
        <button type="button" class="icon-btn" title={t('b.removeGroup')} aria-label={t('b.removeGroup')} onClick={() => ctx.setRoot((r) => updateNode(r, group.id, () => null))}>
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>
      <GroupBody group={group} ctx={ctx} depth={depth} />
    </div>
  )
}

/** Field picker grouped by category, plus playlist membership and custom tags. */
export function FieldSelect({
  value,
  onChange,
  withRandom,
  withPlaylist,
  label,
  class: cls,
}: {
  value: string
  onChange: (v: string) => void
  withRandom?: boolean
  withPlaylist?: boolean
  label: string
  class?: string
}) {
  const known = value === PLAYLIST_FIELD || value === 'random' || !!getField(value)
  const selected = getField(value)?.name ?? (known ? value : CUSTOM)
  return (
    <select class={cls} aria-label={label} value={selected} onChange={(e) => onChange(e.currentTarget.value === CUSTOM ? '' : e.currentTarget.value)}>
      {withRandom && <option value="random">{t('b.random')}</option>}
      {CATEGORIES.map((c) => (
        <optgroup key={c.id} label={localized(c.label)}>
          {FIELDS.filter((f) => f.cat === c.id).map((f) => (
            <option key={f.name} value={f.name}>
              {localized(f.label)}
            </option>
          ))}
        </optgroup>
      ))}
      <optgroup label={t('b.playlistGroup')}>
        {withPlaylist && <option value={PLAYLIST_FIELD}>{t('b.playlistField')}</option>}
        <option value={CUSTOM}>{t('b.customField')}</option>
      </optgroup>
    </select>
  )
}

function CondRow({ cond, ctx }: { cond: Cond; ctx: Ctx }) {
  const set = (fn: (c: Cond) => Cond) => ctx.setRoot((r) => updateNode(r, cond.id, (n) => fn(n as Cond)))
  const ops = operatorsFor(cond.field)
  const kind = valueKind(cond.field, cond.op)
  const issues = ctx.issues.filter((i) => i.id === cond.id && (i.warn || ctx.showIssues))
  const isCustom = cond.field !== PLAYLIST_FIELD && !getField(cond.field)
  const hasError = issues.some((i) => !i.warn)

  return (
    <div class={`rule ${hasError ? 'rule-error' : ''}`}>
      <div class="rule-line">
        <FieldSelect class="sel-field" label={t('b.field')} value={cond.field} withPlaylist onChange={(f) => set((c) => changeField(c, f))} />
        {isCustom && (
          <input
            class="in-custom"
            aria-label={t('b.customFieldPrompt')}
            placeholder={t('b.customFieldPrompt')}
            value={cond.field}
            autoCapitalize="none"
            spellcheck={false}
            onInput={(e) => {
              const field = e.currentTarget.value.toLowerCase().replace(/\s+/g, '')
              set((c) => ({ ...c, field }))
            }}
          />
        )}
        <select class="sel-op" aria-label={t('b.operator')} value={cond.op} onChange={(e) => set((c) => changeOp(c, e.currentTarget.value as Op))}>
          {ops.map((o) => (
            <option key={o} value={o}>
              {t(`op.${o}` as Key)}
            </option>
          ))}
        </select>
        {kind !== 'none' && (
          <span class="rule-value">
            <ValueInput cond={cond} which="value" ctx={ctx} onChange={(v) => set((c) => ({ ...c, value: v }))} />
            {cond.op === 'inTheRange' && (
              <>
                <span class="muted">{t('b.to')}</span>
                <ValueInput cond={cond} which="value2" ctx={ctx} onChange={(v) => set((c) => ({ ...c, value2: v }))} />
              </>
            )}
            {kind === 'days' && <span class="muted">{t('b.days')}</span>}
          </span>
        )}
        <button type="button" class="icon-btn rule-remove" title={t('b.removeRule')} aria-label={t('b.removeRule')} onClick={() => ctx.setRoot((r) => updateNode(r, cond.id, () => null))}>
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>
      {issues.map((i, n) => (
        <p key={n} class={i.warn ? 'field-warn' : 'field-error'}>
          {t(i.key, { field: i.field ?? '' })}
        </p>
      ))}
    </div>
  )
}

function ValueInput({ cond, which, ctx, onChange }: { cond: Cond; which: 'value' | 'value2'; ctx: Ctx; onChange: (v: string) => void }) {
  const kind = valueKind(cond.field, cond.op)
  const value = cond[which]
  const label = t('b.value')
  switch (kind) {
    case 'boolean':
      return (
        <select aria-label={label} value={value || 'true'} onChange={(e) => onChange(e.currentTarget.value)}>
          <option value="true">{t('common.yes')}</option>
          <option value="false">{t('common.no')}</option>
        </select>
      )
    case 'date':
      return <input aria-label={label} type="date" value={value} onInput={(e) => onChange(e.currentTarget.value)} />
    case 'days':
      return <input aria-label={label} class="in-num" type="number" min="0" step="1" value={value} onInput={(e) => onChange(e.currentTarget.value)} />
    case 'number':
      return <input aria-label={label} class="in-num" type="text" inputMode="decimal" value={value} onInput={(e) => onChange(e.currentTarget.value.replace(',', '.'))} />
    case 'playlist':
      return (
        <select aria-label={label} value={value} onChange={(e) => onChange(e.currentTarget.value)}>
          <option value="">{t('b.choosePlaylist')}</option>
          {value && !ctx.playlists.some((p) => p.id === value) && <option value={value}>{value}</option>}
          {ctx.playlists
            .filter((p) => p.id !== ctx.selfId)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.ownerId !== ctx.client.session.userId ? ` (${p.ownerName})` : ''}
              </option>
            ))}
        </select>
      )
    default:
      return <SuggestInput cond={cond} value={value} onChange={onChange} client={ctx.client} label={label} />
  }
}

/** Text input with suggestions: tag values from the library, or artist names for roles. */
function SuggestInput({ cond, value, onChange, client, label }: { cond: Cond; value: string; onChange: (v: string) => void; client: Navidrome; label: string }) {
  const def = getField(cond.field)
  const [focused, setFocused] = useState(false)
  const [options, setOptions] = useState<string[]>([])
  const query = useDebounced(value, 250)
  const listId = `sugg-${cond.id}`

  useEffect(() => {
    if (!focused || !def) return
    let cancelled = false
    const load = def.tag ? client.tagValues(def.name) : def.role && query.trim().length >= 1 ? client.searchArtists(query.trim(), 15) : null
    load
      ?.then((v) => {
        if (!cancelled) setOptions(v)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [focused, def?.name, def?.role ? query : '', client])

  const shown = useMemo(() => {
    const q = value.trim().toLowerCase()
    return (q ? options.filter((o) => o.toLowerCase().includes(q)) : options).slice(0, 100)
  }, [options, value])

  return (
    <>
      <input
        aria-label={label}
        type="text"
        value={value}
        list={def?.tag || def?.role ? listId : undefined}
        autoComplete="off"
        onFocus={() => setFocused(true)}
        onInput={(e) => onChange(e.currentTarget.value)}
      />
      {(def?.tag || def?.role) && (
        <datalist id={listId}>
          {shown.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
    </>
  )
}
