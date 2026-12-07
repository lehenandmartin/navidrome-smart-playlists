import { useEffect, useRef, useState } from 'preact/hooks'
import type { Navidrome, TrackRow } from '../api/client'

/** Initials on a quiet tile when there is no artwork. */
function Placeholder({ label }: { label: string }) {
  const letters = label
    .replace(/^this is\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <span class="cover-ph" aria-hidden="true">
      {letters || '♪'}
    </span>
  )
}

function Img({ src, onFail }: { src: string; onFail: () => void }) {
  return <img src={src} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onError={onFail} />
}

/** One image, or the initials of `label`. */
export function Cover({ src, label, size, class: cls = '' }: { src?: string; label: string; size: number; class?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span class={`cover ${cls}`} style={{ width: size, height: size }}>
      {src && !failed ? <Img src={src} onFail={() => setFailed(true)} /> : <Placeholder label={label} />}
    </span>
  )
}

// Navidrome answers its generic placeholder for smart playlist artwork, so the library
// builds the same mosaic as the preview, from the albums of each playlist.
const albumCache = new Map<string, Promise<{ total: number; tracks: TrackRow[] }>>()

/** A saved playlist, as a mosaic of its albums; loaded only once the row is on screen. */
export function PlaylistCover({
  client,
  id,
  version,
  label,
  size,
  onTotal,
}: {
  client: Navidrome
  id: string
  version?: string
  label: string
  size: number
  /** The stored count of a smart playlist can be stale: reading it gives the real one. */
  onTotal?: (n: number) => void
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [tracks, setTracks] = useState<TrackRow[] | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let cancelled = false
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      io.disconnect()
      const key = `${id}|${version ?? ''}`
      let p = albumCache.get(key)
      if (!p) {
        p = client.tracks(id, 40)
        p.catch(() => albumCache.delete(key))
        albumCache.set(key, p)
      }
      p.then((r) => {
        if (cancelled) return
        setTracks(r.tracks)
        onTotal?.(r.total)
      }).catch(() => !cancelled && setTracks([]))
    })
    io.observe(el)
    return () => {
      cancelled = true
      io.disconnect()
    }
  }, [client, id, version])

  return (
    <span ref={ref} class="cover-slot" style={{ width: size, height: size }}>
      <Mosaic client={client} tracks={tracks ?? []} label={label} size={size} />
    </span>
  )
}

/** Up to four distinct album covers from a list of tracks, in a 2 × 2 grid. */
export function Mosaic({ client, tracks, label, size }: { client: Navidrome; tracks: TrackRow[]; label: string; size: number }) {
  const albums: string[] = []
  for (const tr of tracks) {
    if (tr.albumId && !albums.includes(tr.albumId)) albums.push(tr.albumId)
    if (albums.length === 4) break
  }
  if (albums.length < 4) return <Cover src={albums[0] ? client.coverUrl(`al-${albums[0]}`, size * 2) : undefined} label={label} size={size} />
  return (
    <span class="cover mosaic" style={{ width: size, height: size }}>
      {albums.map((a) => (
        <MosaicTile key={a} src={client.coverUrl(`al-${a}`, size)} />
      ))}
    </span>
  )
}

function MosaicTile({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false)
  return <span class="mosaic-tile">{src && !failed ? <Img src={src} onFail={() => setFailed(true)} /> : null}</span>
}
