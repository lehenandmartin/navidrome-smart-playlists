import { ArrowLeft, FileUp, LayoutGrid, Mic2, PenLine } from 'lucide-preact'
import { PRESETS } from '../core/presets'
import { t } from '../i18n'

export type StartChoice = 'blank' | 'presets' | 'thisis' | 'import'

/** Four ways to begin a playlist; every one ends in the editor. */
export function Start({ onPick, onBack }: { onPick: (c: StartChoice) => void; onBack: () => void }) {
  const choices = [
    { id: 'blank' as const, Icon: PenLine, title: t('start.blank'), hint: t('start.blankHint') },
    { id: 'presets' as const, Icon: LayoutGrid, title: t('start.presets'), hint: t('start.presetsHint', { n: PRESETS.length }) },
    { id: 'thisis' as const, Icon: Mic2, title: t('start.thisis'), hint: t('start.thisisHint') },
    { id: 'import' as const, Icon: FileUp, title: t('start.import'), hint: t('start.importHint') },
  ]
  return (
    <section class="page page-narrow">
      <header class="page-head">
        <button type="button" class="btn-text back" onClick={onBack}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
          {t('lib.title')}
        </button>
        <h1>{t('start.title')}</h1>
        <p class="lead">{t('start.lead')}</p>
      </header>
      <div class="start-grid">
        {choices.map(({ id, Icon, title, hint }) => (
          <button key={id} type="button" class="start-card" onClick={() => onPick(id)}>
            <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
            <span class="start-title">{title}</span>
            <span class="start-hint">{hint}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
