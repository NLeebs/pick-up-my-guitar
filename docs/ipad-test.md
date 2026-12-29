# iPad test

Proves, or disproves, on the real iPad that recordings can be slowed, looped and kept offline. The test page is
**iPad test** on the site's front page.

- **iPad model:** iPad Air (5th generation)
- **iPadOS version:** 26.5
- **Date:** 2026-12-28, metronome retest reported 2026-12-29
- **Song used** (name only, no files): Porch Light Practice, a made-up tune with a computer-made recording

## Before the checks

1. Open the test page in Safari, then Share, **Add to Home Screen**. Close Safari and open the app from its icon. Do
   everything below in that app: it keeps its own songs, so a song saved in Safari may not appear there.
2. Tap **iPad test**. In Block B, wait until **Ready for offline?** says **yes**.
3. In Block A, pick the tab, the guitar track and the recording.
4. Play the recording. Tap **Mark bar** on the first beat of bar 1, then of every 4th bar after it (5, 9, 13...), until
   at least 45 seconds in. Count bars as you hear them, straight through any repeats. **Undo mark** removes a bad tap.
5. Tap **Save to this device**, then **Open** in Block B. If a message says to mark more bars, do that first.
6. Turn silent mode off and the volume up.

If a mark is off, the tab is off by the same amount. Before failing check 3 or 5, mark the bars again and retry.

## Checks

| # | Do this | Pass means | If it fails | Result |
|---|---|---|---|---|
| 1 | Block C, recording, 60% | Same pitch as full speed, and clear enough to learn from | Use the plain player (Block D) | Pass |
| 2 | Loop 4 bars, 10 times, at 60% | The gap doesn't throw off your playing | Loop tab sound; keep recordings for play-along | Pass |
| 3 | Play a minute at 60% | The cursor stays with the music | Use the plain player with our own section markers | Pass |
| 4 | Add to Home Screen, save a song, close the app, turn on airplane mode, reopen; repeat the next day | The song opens and plays both times | Stop; owner chooses between re-importing and a native wrapper | Pass on both days |
| 5 | Turn on the metronome with the recording | Clicks land on the beat | Metronome with tab sound only | Pass after a fix: the click was too quiet to hear |

## Decisions

1. Slow recordings down with alphaTab. Repeat this check with a real song, which is harder to slow down cleanly.
2. Loop the recording itself.
3. Keep alphaTab's cursor and bar marks for following the recording.
4. Keep songs in the browser's storage on the device. No re-importing or native wrapper needed.
5. Offer the metronome with both the recording and the tab sound. alphaTab's own full volume (1) can't be heard: start at
   25 and let the player adjust it. 20 was audible but a little low.
