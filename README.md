# Pick Up My Guitar

A practice app for one guitarist with an iPad next to the amp. Open it and be playing the right thing within about
30 seconds: the tab, chords, tuning, amp sound and recording for each song are kept together, offline, and any section
can be slowed down and looped.

**Try it:** open <https://pick-up-my-guitar.vercel.app> and choose **Try the demo**. There is no account, and no file is
ever uploaded.

![Today: the first section to practice, with its speed, tuning and amp sound, and what comes after it](docs/images/today.png)

![Practice: the tab for one section, with speed, loop and metronome controls, and buttons to rate how it went](docs/images/practice.png)

## Use it with your own songs

1. On a computer, open `#/maker`, add a tab, chords, a recording or a lesson, and export a song pack.
2. On the iPad, choose **Add song** and pick that file.
3. Press **Start** on the Today page.

## How it is built

React and TypeScript, with no server: songs and practice history stay in the browser's own storage. The rules for what to
practice, how fast, and when to review it are plain modules with their own tests, apart from the screens. Tabs, chords,
recordings and video lessons each have a player behind one shared interface, so the practice screen works the same way
for all four.

**Status:** the pack maker, the practice app and the demo work. Next is a [week of real practice](docs/first-week.md). See
the [design](docs/superpowers/specs/2026-12-28-song-packs-and-practice-design.md) and the
[plans](docs/superpowers/plans).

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
made-up songs in code. The demo song is original, and is also written in code, in `src/demo/`.

`npm install` turns on a git hook that refuses a commit containing tab, chord, audio or pack files. CI runs the same
check.

## Credits

Tabs are drawn and played by [alphaTab](https://alphatab.net) (MPL-2.0).
