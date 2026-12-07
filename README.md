<h1 align="center">Smart Playlists</h1>
<p align="center"><em>for Navidrome</em></p>
<h3 align="center">Build Navidrome smart playlists with menus instead of JSON, preview them, and save them straight to your server, from your browser.</h3>

<p align="center">
  <img src="https://img.shields.io/github/license/lehenandmartin/navidrome-smart-playlists" alt="License">
  <img src="https://img.shields.io/badge/TypeScript%20%2B%20Preact-static%20site-3178C6?logo=typescript&logoColor=white" alt="TypeScript + Preact, static site">
</p>

<p align="center">
  <a href="https://lehenandmartin.github.io/navidrome-smart-playlists/"><strong>Open Smart Playlists</strong></a> — runs in your browser, nothing to install
</p>

<p align="center">
  <img src="docs/screenshots/editor.jpg" alt="The editor: rules on the left, the matching tracks and their covers updating live on the right">
</p>

---

[Navidrome smart playlists](https://www.navidrome.org/docs/usage/features/smart-playlists/) fill themselves from rules (“loved tracks from the 80s”, “never played, added this month”…). Writing those rules means writing JSON in `.nsp` files and putting them in your library. This app gives you a guided editor instead, shows which tracks the rules match, and saves the playlist directly in Navidrome through its API: no file to copy, no rescan to wait for.

It is the web counterpart of the [NSP Generator](https://github.com/WB2024/Navidrome-SmartPlaylist-Generator-nsp) command-line tool, with its “This is…” playlists and its presets.

Everything happens in your browser: the page talks directly to your Navidrome server. There is no backend, no analytics, nothing loaded from a CDN. Your password is never stored: the tab keeps the session token, plus the salted Subsonic token Navidrome hands out to load cover art, and forgets both when you sign out or close it.

## Features

- **Rule editor**: every field Navidrome knows (tags, credits, listening stats, album and artist stats, file quality, ReplayGain, MusicBrainz IDs…), nested AND/OR groups, playlist membership, custom tags, values suggested from your library (genres, moods, artists…)
- **Live preview**: the matching tracks and their covers update as you edit, before anything is saved (through one private temporary playlist, deleted when you leave)
- **Sorting** on several fields, limit by count or by percentage
- **“This is…”**: an artist playlist in a few clicks, 20 ways to pick the tracks (top rated, deep cuts, chronological, rare gems…)
- **295 presets** in 35 categories, created one by one or several at once (names already taken are skipped)
- **Your library** on the left, with a cover mosaic per playlist: open one to edit it, duplicate, delete, download as `.nsp`
- **Import** `.nsp` files, or **export** any playlist as `.nsp` if you prefer files
- English and French, light and dark themes, works on mobile

### Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/this-is.jpg" alt="“This is…”: pick one of your favourite artists, see what each method would give"></td>
    <td width="50%"><img src="docs/screenshots/this-is-bad-bunny.jpg" alt="“This is Bad Bunny” in the editor, with its preview"></td>
  </tr>
  <tr>
    <td>“This is…”: pick an artist, see what each method would give</td>
    <td>The result, open in the editor</td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/presets.jpg" alt="295 presets, each with its first tracks from your library">
  <br><sub>295 presets, each previewed with its first tracks from your library</sub>
</p>

Navidrome accepts rules that use an unknown field and then silently returns an empty playlist. The editor only offers fields that exist in Navidrome (checked against its source), and warns when a custom tag is used.

### Changes to the NSP Generator presets

Some presets of the original script never matched anything, or matched everything. They were fixed while porting:

- `track` → `tracknumber` (the `track` tag never matches: the number lives in its own column)
- `notContains ""` (never true) → `isPresent`, and `contains ""` (always true) → `isMissing`
- numeric comparisons on text tags (`tracktotal`, `disctotal`) → the album’s track count, or the disc number
- removed: *Self-Titled Tracks*, *R128 Normalized* and *Grand Works*, which Navidrome has no field for

Every preset is created and evaluated against a real Navidrome by `node dev/dev.mjs check`.

## Server requirements

- Navidrome served over **HTTPS**: browsers block requests from this HTTPS page to an `http://` server (`http://localhost` is fine).
- If Navidrome is behind a reverse proxy, it must keep Navidrome’s CORS headers and let `/auth`, `/api` and `/rest` through.
- Tested with Navidrome 0.64.2. Some fields and operators are recent (album and artist stats, “is empty” / “is set”…): on an older server, a playlist that uses them stays empty. The preview shows it right away.

Smart playlists use the listening data (plays, ratings, favorites) of their owner: sign in with the account the playlists are for.

## Development

```bash
npm install
npm test
npm run dev
```

`docker compose up -d` starts a local Navidrome (admin / admin) with generated test music; `node dev/dev.mjs seed` scans it and adds ratings, favorites and plays; `node dev/dev.mjs check` creates, evaluates and deletes every preset.

Pushing to `main` runs the tests and deploys to GitHub Pages (enable Pages with “GitHub Actions” as the source in the repository settings).

## About

This project was built with the assistance of [Claude](https://claude.ai), under the author's direction and review. Presets and “This is…” methods come from [NSP Generator](https://github.com/WB2024/Navidrome-SmartPlaylist-Generator-nsp) (MIT).

## License

[MIT](LICENSE) — © 2026 Martin Le Hénand
