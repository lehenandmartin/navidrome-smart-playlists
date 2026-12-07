import { Check, FileUp } from 'lucide-preact'
import { useState } from 'preact/hooks'
import type { Navidrome } from '../api/client'
import { describeGroup } from '../core/describe'
import { blocking, criteriaToDraft, draftToRules, parseNspText, validate, type Draft } from '../core/rules'
import { t } from '../i18n'
import { ErrorBox, PageHead, ProgressBar } from './util'

interface Props {
  client: Navidrome
  onOpen: (draft: Draft) => void
  onChanged: () => void
  onBack: () => void
}

interface Parsed {
  source: string
  draft?: Draft
  error?: string
  /** Name taken from the file name. */
  unnamed?: boolean
  result?: { id: string } | { error: unknown }
}

function parseOne(source: string, text: string): Parsed {
  try {
    const draft = criteriaToDraft(parseNspText(text))
    const unnamed = !draft.name.trim()
    if (unnamed) draft.name = source.replace(/\.(nsp|json)$/i, '')
    const errs = blocking(validate(draft))
    if (errs.length) return { source, draft, error: t(errs[0].key, { field: errs[0].field ?? '' }) }
    return { source, draft, unnamed }
  } catch (e) {
    return { source, error: e instanceof Error ? e.message : String(e) }
  }
}

export function Import({ client, onOpen, onChanged, onBack }: Props) {
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState<Parsed[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  async function readFiles(files: FileList | null) {
    if (!files?.length) return
    const out: Parsed[] = []
    for (const f of Array.from(files)) out.push(parseOne(f.name, await f.text()))
    setParsed(out)
  }

  const valid = parsed.filter((p) => p.draft && !p.error && !p.result)

  async function createAll() {
    setProgress({ done: 0, total: valid.length })
    const next = [...parsed]
    let done = 0
    for (const p of valid) {
      const d = p.draft!
      let result: Parsed['result']
      try {
        result = { id: await client.create({ name: d.name.trim(), comment: d.comment.trim(), public: d.public, rules: draftToRules(d) }) }
      } catch (error) {
        result = { error }
      }
      next[next.indexOf(p)] = { ...p, result }
      setParsed([...next])
      setProgress({ done: ++done, total: valid.length })
    }
    setProgress(null)
    onChanged()
  }

  return (
    <section class="page page-narrow">
      <PageHead title={t('start.import')} lead={t('i.lead')} onBack={onBack} />

      <label class="dropzone">
        <FileUp size={20} strokeWidth={1.5} aria-hidden="true" />
        <span>{t('i.files')}</span>
        <input type="file" accept=".nsp,.json,application/json" multiple onChange={(e) => readFiles(e.currentTarget.files)} />
      </label>

      <details class="panel disclosure">
        <summary>{t('i.paste')}</summary>
        <div class="disclosure-body">
          <textarea rows={8} spellcheck={false} value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder='{ "name": "…", "all": [ { "is": { "loved": true } } ] }' />
          <div>
            <button type="button" class="btn btn-quiet" disabled={!text.trim()} onClick={() => setParsed([parseOne(t('i.pasted'), text)])}>
              {t('i.parse')}
            </button>
          </div>
        </div>
      </details>

      {parsed.length > 0 && (
        <ul class="list">
          {parsed.map((p, i) => (
            <li key={i} class="list-row">
              <div class="list-main static">
                <span class="list-title">{p.draft?.name || p.source}</span>
                {p.draft && !p.error && <span class="list-sub">{describeGroup(p.draft.root)}</span>}
                {p.error && <span class="field-error">{t('i.invalid', { file: p.source, error: p.error })}</span>}
                {p.unnamed && <span class="field-warn">{t('i.noName')}</span>}
              </div>
              {p.result && 'id' in p.result ? (
                <span class="added">
                  <Check size={16} strokeWidth={1.5} aria-hidden="true" />
                  {t('i.created')}
                </span>
              ) : (
                p.draft && (
                  <button type="button" class="btn btn-quiet small" onClick={() => onOpen(p.draft!)}>
                    {t('i.openEditor')}
                  </button>
                )
              )}
              {p.result && 'error' in p.result && <ErrorBox error={p.result.error} />}
            </li>
          ))}
        </ul>
      )}

      {progress && <ProgressBar label={t('p.progress')} done={progress.done} total={progress.total} />}
      {!progress && valid.length > 0 && (
        <div class="page-foot">
          <span />
          <button type="button" class="btn btn-primary" onClick={createAll}>
            {t('i.createAll', { n: valid.length })}
          </button>
        </div>
      )}
    </section>
  )
}
