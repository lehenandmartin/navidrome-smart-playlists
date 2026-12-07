import { t } from '../i18n'

export const REPO_URL = 'https://github.com/lehenandmartin/navidrome-smart-playlists'

/** Lucide's square-sparkles, white on the amber tile, with both sparkles filled in. */
const FRAME = 'M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6'
const STAR = 'M15.41 2.49a.6.6 0 0 1 1.18 0l.63 3.334a1.2 1.2 0 0 0 .956.955l3.334.631a.6.6 0 0 1 0 1.18l-3.334.63a1.2 1.2 0 0 0-.955.956l-.631 3.334a.6.6 0 0 1-1.18 0l-.63-3.334a1.2 1.2 0 0 0-.956-.955L10.49 8.59a.6.6 0 0 1 0-1.18l3.334-.63a1.2 1.2 0 0 0 .955-.956z'

export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <svg class="brand-mark" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="0" y="0" width="24" height="24" rx="7" fill="currentColor" />
      <g transform="translate(4.5 4.5) scale(0.625)" fill="var(--bg)" stroke="var(--bg)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d={FRAME} fill="none" />
        <path d={STAR} />
        {/* The small one stands in for the original's "+". */}
        <path d={STAR} transform="translate(9 15) scale(0.46) translate(-16 -8)" stroke-width="2" />
      </g>
    </svg>
  )
}

/** Wordmark: the mark and the product name. */
export function Brand() {
  return (
    <span class="brand">
      <BrandMark />
      <span class="brand-name">{t('app.title')}</span>
      <span class="brand-sub">{t('app.subtitle')}</span>
    </span>
  )
}
