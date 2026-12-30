# Pick Up My Guitar

A practice app for one guitarist with an iPad next to the amp. Open it and be playing the right thing within about
30 seconds: the tab, chords, tuning, amp sound and recording for each song are kept together, offline, and any section
can be slowed down and looped.

It runs entirely in the browser. No account, no server, and no file is ever uploaded.

**Status:** the pack maker and the practice app work. A demo song comes next. See the
[design](docs/superpowers/specs/2026-12-28-song-packs-and-practice-design.md).

1. On a computer, open `#/maker`, add a tab, chords, a recording or a lesson, and export a song pack.
2. On the iPad, choose **Add song** and pick that file.
3. Press **Start** on the Today page.

## Run it

Needs Node 24.

```sh
npm install
npm run dev
```

Then open <http://localhost:5173/>.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run test:browser` | Tests the built site in Chromium and WebKit. Run `npm run build` first |
| `npm run typecheck` | Checks the types |
| `npm run build` | Builds the site into `dist` |
| `npm run check-content` | Checks that no songs are in git |

## Offline and publishing

The built site works offline once it has been opened, and can be added to an iPad's home screen. To try that on a
computer, run `npm run build` and `npm run preview`; `npm run dev` has no offline support.

[Vercel](https://vercel.com) hosts the site and builds straight from GitHub. A push to `main` publishes it, and a push to
any other branch gets its own preview link. The build in `vercel.json` runs every check first, so a failed check stops it
from publishing.

## Songs never go in this repo

This repo is public. Tabs, lyrics, recordings and song packs are never committed, even as test data. Tests build small
made-up songs in code, and only `public/demo/` may hold song files that are free to share.

`npm install` turns on a git hook that refuses a commit containing tab, chord, audio or pack files. CI runs the same
check.

## Credits

Tabs are drawn and played by [alphaTab](https://alphatab.net) (MPL-2.0).
