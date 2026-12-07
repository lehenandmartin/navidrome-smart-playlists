import { describe, expect, it } from 'vitest'
import { isKnownField } from '../src/core/fields'
import { PRESETS, presetText } from '../src/core/presets'
import {
  blocking,
  changeField,
  criteriaToDraft,
  draftToNsp,
  draftToRules,
  emptyDraft,
  newCond,
  newGroup,
  operatorsFor,
  parseNspText,
  parseSort,
  sortToJson,
  validate,
  type Criteria,
  type Group,
} from '../src/core/rules'
import { METHODS, thisIsRules } from '../src/core/thisis'

const strip = (c: Criteria) => JSON.parse(JSON.stringify(c))

describe('draft → JSON', () => {
  it('types values by field', () => {
    const d = emptyDraft()
    d.name = 'Test'
    d.root = newGroup('all', [
      newCond('genre', 'is', 'Rock'),
      newCond('year', 'inTheRange', '1980'),
      newCond('loved', 'is', 'true'),
      newCond('lastplayed', 'inTheLast', '30'),
      newCond('dateadded', 'before', '2024-01-31'),
      newCond('lyrics', 'isPresent'),
    ])
    ;(d.root.children[1] as { value2: string }).value2 = '1989'
    expect(draftToRules(d).all).toEqual([
      { is: { genre: 'Rock' } },
      { inTheRange: { year: [1980, 1989] } },
      { is: { loved: true } },
      { inTheLast: { lastplayed: 30 } },
      { before: { dateadded: '2024-01-31' } },
      { isPresent: { lyrics: true } },
    ])
  })

  it('writes nested groups, sort and limits', () => {
    const d = emptyDraft()
    d.name = ' 80s '
    d.comment = 'c'
    d.root = newGroup('all', [newGroup('any', [newCond('loved', 'is', 'true'), newCond('rating', 'gt', '3')]), newCond('year', 'gt', '1980')])
    d.sort = [
      { field: 'year', desc: true },
      { field: 'title', desc: false },
    ]
    d.limitMode = 'count'
    d.limit = '25'
    expect(draftToNsp(d)).toEqual({
      name: '80s',
      comment: 'c',
      all: [{ any: [{ is: { loved: true } }, { gt: { rating: 3 } }] }, { gt: { year: 1980 } }],
      sort: '-year,+title',
      limit: 25,
    })
    d.limitMode = 'percent'
    d.limit = '10'
    expect(draftToRules(d).limitPercent).toBe(10)
    expect(draftToRules(d).limit).toBeUndefined()
  })

  it('writes playlist membership with the id field', () => {
    const d = emptyDraft()
    d.root = newGroup('all', [newCond('id', 'notInPlaylist', 'abc')])
    expect(draftToRules(d).all).toEqual([{ notInPlaylist: { id: 'abc' } }])
  })

  it('keeps the classic sort/order form for one key', () => {
    expect(sortToJson([{ field: 'playcount', desc: true }])).toEqual({ sort: 'playcount', order: 'desc' })
    expect(sortToJson([{ field: 'title', desc: false }])).toEqual({ sort: 'title' })
    expect(sortToJson([{ field: 'random', desc: false }, { field: 'year', desc: true }])).toEqual({ sort: 'random' })
    expect(sortToJson([])).toEqual({})
  })
})

describe('JSON → draft', () => {
  it('round-trips the Navidrome documentation examples', () => {
    const examples: Criteria[] = [
      { name: 'Recently Played', comment: 'Recently played tracks', all: [{ inTheLast: { lastPlayed: 30 } }], sort: 'lastPlayed', order: 'desc', limit: 100 },
      { name: 'x', all: [{ any: [{ is: { loved: true } }, { gt: { rating: 3 } }] }, { inTheRange: { year: [1981, 1990] } }], sort: 'year', order: 'desc', limit: 25 },
      { name: 'y', all: [{ inTheRange: { year: [2000, 2009] } }], sort: '-year,-rating,title', limit: 200 },
      { name: 'z', all: [{ is: { library_id: 2 } }, { gt: { rating: 4 } }], sort: '-rating,title', limit: 100 },
    ]
    const out = examples.map((e) => draftToNsp(criteriaToDraft(e)))
    expect(out[0]).toEqual({ name: 'Recently Played', comment: 'Recently played tracks', all: [{ inTheLast: { lastplayed: 30 } }], sort: 'lastplayed', order: 'desc', limit: 100 })
    expect(out[1].all).toEqual(examples[1].all)
    expect(out[2].sort).toBe('-year,-rating,+title')
    expect(out[3].all).toEqual(examples[3].all)
  })

  it('reads order=desc as reversing every key', () => {
    expect(parseSort('year,-rating', 'desc')).toEqual([
      { field: 'year', desc: true },
      { field: 'rating', desc: false },
    ])
  })

  it('maps legacy names to the fields Navidrome matches', () => {
    const d = criteriaToDraft({ all: [{ is: { track: 1 } }, { gt: { replaygain_track_gain: -5 } }], sort: '+albumtype,+track' })
    expect(draftToRules(d)).toEqual({ all: [{ is: { tracknumber: 1 } }, { gt: { rgtrackgain: -5 } }], sort: '+releasetype,+tracknumber' })
  })

  it('accepts "any" at the top level and rejects both', () => {
    expect(criteriaToDraft({ any: [{ is: { loved: true } }] }).root.conj).toBe('any')
    expect(() => criteriaToDraft({ all: [], any: [] })).toThrow()
  })

  it('rejects unknown operators', () => {
    expect(() => criteriaToDraft({ all: [{ near: { year: 1 } }] })).toThrow(/near/)
  })

  it('reads isMissing false as present', () => {
    const d = criteriaToDraft({ all: [{ isMissing: { genre: false } }] })
    expect(draftToRules(d).all).toEqual([{ isPresent: { genre: true } }])
  })

  it('reads .nsp text with comments and trailing commas', () => {
    const text = `{
      "all": [{ "gt": { "playCount": -1 } }],
      "sort": "random", // shuffled
      // "limit": 1000
    }`
    expect(parseNspText(text)).toEqual({ all: [{ gt: { playCount: -1 } }], sort: 'random' })
    expect(parseNspText('{"name": "a // b"}')).toEqual({ name: 'a // b' })
  })
})

describe('validation', () => {
  it('flags missing name, values and bad numbers', () => {
    const d = emptyDraft()
    d.root = newGroup('all', [newCond('genre', 'is', ''), newCond('year', 'gt', 'abc'), newCond('dateadded', 'after', '2024-02-30')])
    const keys = blocking(validate(d)).map((i) => i.key)
    expect(keys).toEqual(['v.nameRequired', 'v.valueRequired', 'v.notNumber', 'v.notDate'])
  })

  it('warns about custom tags without blocking', () => {
    const d = emptyDraft()
    d.name = 'x'
    d.root = newGroup('all', [newCond('mycustomtag', 'is', 'a')])
    const issues = validate(d)
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ key: 'v.unknownField', warn: true })
    expect(blocking(issues)).toHaveLength(0)
  })

  it('checks range order and empty groups', () => {
    const d = emptyDraft()
    d.name = 'x'
    const r = newCond('year', 'inTheRange', '2000')
    r.value2 = '1990'
    d.root = newGroup('all', [r, newGroup('any', [])])
    expect(validate(d).map((i) => i.key)).toEqual(['v.rangeOrder', 'v.emptyGroup'])
  })

  it('switches operator and value when the field type changes', () => {
    const c = changeField(newCond('genre', 'contains', 'rock'), 'loved')
    expect(c).toMatchObject({ field: 'loved', op: 'is', value: 'true' })
    expect(operatorsFor('dateadded')).toContain('inTheLast')
    expect(operatorsFor('title')).not.toContain('isMissing')
    expect(operatorsFor('genre')).toContain('isMissing')
  })
})

describe('presets', () => {
  const fieldsOf = (g: Group): string[] => g.children.flatMap((c) => (c.kind === 'group' ? fieldsOf(c) : [c.field]))

  it('all parse, validate and only use fields Navidrome knows', () => {
    for (const p of PRESETS) {
      const d = criteriaToDraft(p.rules, { name: p.name })
      expect(blocking(validate(d)), p.name).toEqual([])
      for (const f of [...fieldsOf(d.root), ...d.sort.map((s) => s.field)]) expect(isKnownField(f), `${p.name}: ${f}`).toBe(true)
    }
  })

  it('keeps the presets JSON unchanged through the editor', () => {
    for (const p of PRESETS) {
      expect(strip(draftToRules(criteriaToDraft(p.rules))), p.name).toEqual(strip(normalizeSort(p.rules)))
    }
  })

  it('have unique names', () => {
    expect(new Set(PRESETS.map((p) => p.name)).size).toBe(PRESETS.length)
  })

  it('all have a distinct French name and a description', () => {
    const names = PRESETS.map((p) => presetText(p, 'fr'))
    for (const [i, fr] of names.entries()) {
      expect(fr.name, PRESETS[i].name).not.toBe('')
      expect(fr.comment, PRESETS[i].name).not.toBe(PRESETS[i].comment)
    }
    expect(new Set(names.map((n) => n.name.toLowerCase())).size).toBe(PRESETS.length)
  })
})

/** The editor rewrites "sort: x, order: desc" with several keys into the +/- form. */
function normalizeSort(r: Criteria): Criteria {
  const keys = parseSort(r.sort, r.order)
  const { sort: _s, order: _o, ...rest } = r
  return { ...rest, ...sortToJson(keys) }
}

describe('This is…', () => {
  it('builds valid rules for every method', () => {
    for (const m of METHODS) {
      const rules = thisIsRules('Neon Harbor', m.id, 'albumartist')
      const d = criteriaToDraft(rules, { name: 'x' })
      expect(blocking(validate(d)), m.id).toEqual([])
      expect((rules.all as Criteria[])[0]).toEqual({ is: { albumartist: 'Neon Harbor' } })
    }
  })
})
