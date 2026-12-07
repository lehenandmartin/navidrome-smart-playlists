import type { Criteria } from '../core/rules'
import type { Navidrome, PreviewSession, TrackRow } from '../api/client'

export interface PresetResult {
  total: number
  tracks: TrackRow[]
}

interface Job {
  key: string
  rules: Criteria
  cbs: Set<(r: PresetResult | null) => void>
}

// Results outlive the page, so coming back to the presets does not evaluate them again.
const cache = new Map<string, PresetResult | null>()

/**
 * Evaluates presets a few at a time, through private temporary playlists, only for
 * the rows asked for. A row that scrolls away before its turn is dropped from the queue.
 */
export class PresetPreviewer {
  private queue: Job[] = []
  private all: PreviewSession[] = []
  private idle: PreviewSession[] = []
  private closed = false

  constructor(
    private client: Navidrome,
    private size = 2,
    private count = 5,
  ) {}

  private cacheKey(name: string) {
    const s = this.client.session
    return `${s.serverUrl}|${s.userId}|${name}`
  }

  /** Calls `cb` with the first tracks and the total (null on error); returns a cancel function. */
  request(name: string, rules: Criteria, cb: (r: PresetResult | null) => void): () => void {
    const key = this.cacheKey(name)
    if (cache.has(key)) {
      cb(cache.get(key)!)
      return () => undefined
    }
    let job = this.queue.find((j) => j.key === key)
    if (!job) {
      job = { key, rules, cbs: new Set() }
      this.queue.push(job)
    }
    job.cbs.add(cb)
    this.pump()
    const j = job
    return () => {
      j.cbs.delete(cb)
      if (j.cbs.size === 0) this.queue = this.queue.filter((x) => x !== j)
    }
  }

  private pump() {
    while (!this.closed && this.queue.length && (this.idle.length || this.all.length < this.size)) {
      let session = this.idle.pop()
      if (!session) {
        session = this.client.previewSession()
        this.all.push(session)
      }
      const s = session
      const job = this.queue.shift()!
      s.run(job.rules, this.count)
        .then(
          (r) => {
            const res = { total: r.total, tracks: r.tracks.slice(0, this.count) }
            cache.set(job.key, res)
            return res
          },
          () => null,
        )
        .then((res) => {
          job.cbs.forEach((cb) => cb(res))
          if (this.closed) return
          this.idle.push(s)
          this.pump()
        })
    }
  }

  close(onUnload = false) {
    this.closed = true
    this.queue = []
    this.all.forEach((s) => s.close(onUnload))
    this.all = []
    this.idle = []
  }
}
