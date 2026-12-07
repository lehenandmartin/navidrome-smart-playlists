import { Download, Plus } from 'lucide-preact'
import { useState } from 'preact/hooks'
import type { Navidrome, PlaylistInfo } from '../api/client'
import { criteriaToDraft, draftToNsp, slugify } from '../core/rules'
import { t, tn } from '../i18n'
import { PlaylistCover } from './Cover'
import { download, ErrorBox } from './util'

interface Props {
  client: Navidrome
  playlists: PlaylistInfo[]
  loading: boolean
  error: unknown
  selectedId?: string
  creating: boolean
  onSelect: (p: PlaylistInfo) => void
  onNew: () => void
}

export function exportNsp(p: PlaylistInfo): void {
  try {
    const d = criteriaToDraft(p.rules ?? {}, { name: p.name, comment: p.comment, public: p.public })
    download(`${slugify(p.name)}.nsp`, JSON.stringify(draftToNsp(d), null, 2) + '\n')
  } catch {
    /* rules this app cannot read: nothing to export */
  }
}

export function Library({ client, playlists, loading, error, selectedId, creating, onSelect, onNew }: Props) {
  const me = client.session.userId
  const smart = playlists.filter((p) => p.rules)
  const mine = smart.filter((p) => p.ownerId === me)
  const shared = smart.filter((p) => p.ownerId !== me)

  const row = (p: PlaylistInfo) => <Row key={p.id} client={client} p={p} me={me} active={p.id === selectedId} onSelect={onSelect} />

  return (
    <nav class="library" aria-label={t('lib.title')}>
      <button type="button" class={`btn btn-primary lib-new ${creating ? 'active' : ''}`} onClick={onNew}>
        <Plus size={16} strokeWidth={2} aria-hidden="true" />
        {t('lib.new')}
      </button>

      <div class="lib-head">
        <span>{t('lib.title')}</span>
        {mine.length > 1 && (
          <button type="button" class="icon-btn" title={t('lib.exportAll')} aria-label={t('lib.exportAll')} onClick={() => mine.forEach((p, i) => setTimeout(() => exportNsp(p), i * 150))}>
            <Download size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>
      <ErrorBox error={error} />
      {loading && smart.length === 0 && <p class="lib-empty">{t('common.loading')}</p>}
      {!loading && mine.length === 0 && <p class="lib-empty">{t('lib.empty')}</p>}
      <ul class="lib-list">{mine.map(row)}</ul>

      {shared.length > 0 && (
        <>
          <div class="lib-head">
            <span>{t('lib.shared')}</span>
          </div>
          <ul class="lib-list">{shared.map(row)}</ul>
        </>
      )}
    </nav>
  )
}

function Row({ client, p, me, active, onSelect }: { client: Navidrome; p: PlaylistInfo; me: string; active: boolean; onSelect: (p: PlaylistInfo) => void }) {
  const [total, setTotal] = useState(p.songCount)
  return (
    <li>
      <button type="button" class={`lib-row ${active ? 'active' : ''}`} onClick={() => onSelect(p)} aria-current={active ? 'true' : undefined}>
        <PlaylistCover client={client} id={p.id} version={p.updatedAt} label={p.name} size={40} onTotal={setTotal} />
        <span class="lib-text">
          <span class="lib-name">{p.name}</span>
          <span class="lib-meta">
            {tn('n.tracks', total)}
            {p.ownerId !== me && ` · ${p.ownerName}`}
          </span>
        </span>
      </button>
    </li>
  )
}
