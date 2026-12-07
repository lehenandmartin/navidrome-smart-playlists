#!/usr/bin/env node
// Helpers for the local test server started by docker-compose.yml.
//
//   node dev/dev.mjs seed     scan the test music, rate and favorite a few tracks
//   node dev/dev.mjs check    create, evaluate and delete every preset; report failures
//
// Env: ND_URL (default http://localhost:4533). Admin: admin / admin.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const URL_ = process.env.ND_URL ?? 'http://localhost:4533'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${URL_}/ping`)).ok) return
    } catch {}
    await sleep(1000)
  }
  throw new Error(`Navidrome not reachable at ${URL_}`)
}

async function login() {
  const res = await fetch(`${URL_}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  })
  if (!res.ok) throw new Error(`login: HTTP ${res.status}`)
  const d = await res.json()
  const sub = async (method, params = []) => {
    const q = new URLSearchParams([['u', 'admin'], ['t', d.subsonicToken], ['s', d.subsonicSalt], ['v', '1.16.1'], ['c', 'dev'], ['f', 'json'], ...params])
    const json = (await (await fetch(`${URL_}/rest/${method}?${q}`)).json())['subsonic-response']
    if (json.status !== 'ok') throw new Error(`${method}: ${json.error?.message}`)
    return json
  }
  const api = async (method, path, body) => {
    const res = await fetch(`${URL_}${path}`, {
      method,
      headers: { 'X-ND-Authorization': `Bearer ${d.token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${await res.text()}`)
    return { json: res.status === 204 ? null : await res.json().catch(() => null), total: Number(res.headers.get('x-total-count')) }
  }
  return { sub, api }
}

async function seed() {
  await waitForServer()
  const { sub } = await login()
  await sub('startScan', [['fullScan', 'true']])
  for (let i = 0; i < 120; i++) {
    await sleep(1000)
    if (!(await sub('getScanStatus')).scanStatus.scanning) break
  }
  const songs = (await sub('search3', [['query', ''], ['songCount', '100'], ['albumCount', '0'], ['artistCount', '0']])).searchResult3.song ?? []
  for (const [i, s] of songs.entries()) {
    if (i % 3 === 0) await sub('star', [['id', s.id]])
    await sub('setRating', [['id', s.id], ['rating', String((i % 5) + 1)]])
    if (i % 2 === 0) await sub('scrobble', [['id', s.id], ['submission', 'true']])
  }
  console.log(`Scanned ${songs.length} tracks, set ratings, favorites and plays. Sign in at the app with admin/admin, server ${URL_}`)
}

async function check() {
  await waitForServer()
  const { api } = await login()
  const presets = JSON.parse(await readFile(join(import.meta.dirname, '../src/core/presets.json'), 'utf8'))
  let failed = 0
  for (const p of presets) {
    const { name, comment, ...rules } = p.rules
    try {
      const { json } = await api('POST', '/api/playlist', { name: `[check] ${name}`, comment, public: false, rules })
      try {
        await api('GET', `/api/playlist/${json.id}/tracks?_start=0&_end=1`)
      } finally {
        await api('DELETE', `/api/playlist/${json.id}`)
      }
    } catch (e) {
      failed++
      console.log(`✗ ${name}: ${e.message}`)
    }
  }
  console.log(`${presets.length - failed}/${presets.length} presets accepted. Look for "invalid field" in the server log: docker compose logs navidrome | grep -i invalid`)
}

const cmds = { seed, check }
const cmd = process.argv[2]
if (!cmds[cmd]) {
  console.log('Usage: node dev/dev.mjs seed|check')
  process.exit(1)
}
cmds[cmd]().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
