import * as alphaTab from '@coderline/alphatab';
import type { Pack } from '../pack/packFile';
import { heardRanges } from '../song/heard';
import { lastStarted } from '../song/timeline';
import type { PlayedBar } from '../tab/playedBars';
import { createStore, type Player } from './player';
import { countIn, soundClock } from './sounds';

export type TabSource = 'recording' | 'tab';

export interface TabPlayer extends Player {
  setSource(source: TabSource): void;
  /** How far through what is played, from 0 to 1. */
  fraction(): number;
  /** Which entry of the play order is playing, or was last, in bars that belong to none. */
  currentPart(): number | null;
  seekToPart(index: number): void;
}

interface TickRange {
  startTick: number;
  endTick: number;
}

/** A pause longer than this wasn't alphaTab's own. */
const INTERRUPTED_MS = 250;

/** Plays a tab, or one part of it, with its own sound or along with the recording. */
export function tabPlayer(options: {
  pack: Pack;
  /** Which entry of the play order to play. Null plays the whole song. */
  occurrenceIndex: number | null;
  /** Whether the recording is marked well enough to follow. */
  withRecording: boolean;
  host: HTMLElement;
  scroller: HTMLElement;
}): TabPlayer {
  const { pack, occurrenceIndex, withRecording, host, scroller } = options;
  const { song } = pack;
  const store = createStore();
  let countInVolume = 0;
  let percent = 100;
  let looping = true;
  let source: TabSource = withRecording ? 'recording' : 'tab';
  let range: TickRange | null = null;
  /** Where each entry of the play order is, once the tab is ready. */
  let parts: (TickRange | null)[] = [];
  let lastTick = 0;
  /** Where to play from after the count-in. */
  let startFrom = 0;
  let stopCounting = () => {};

  const settings = new alphaTab.Settings();
  const base = import.meta.env.BASE_URL;
  settings.core.fontDirectory = `${base}font/`;
  settings.display.staveProfile = alphaTab.StaveProfile.Tab;
  settings.display.scale = 1.25;
  settings.player.playerMode = withRecording
    ? alphaTab.PlayerMode.EnabledBackingTrackWithSynthesizer
    : alphaTab.PlayerMode.EnabledSynthesizer;
  settings.player.soundFont = `${base}soundfont/default.sf3`;
  settings.player.scrollElement = scroller;
  settings.player.enableSeekToClick = false;
  settings.player.enablePlaybackRangeSelection = false;
  const bars = occurrenceIndex === null ? null : song.playOrder[occurrenceIndex]!.bars;
  if (bars) {
    settings.display.startBar = bars.start + 1;
    settings.display.barCount = bars.end - bars.start + 1;
  }

  const api = new alphaTab.AlphaTabApi(host, settings);
  const fail = (error: unknown) => {
    // Pause can't be tapped once it isn't ready.
    if (store.get().playing) pause();
    store.set({ ready: false, error: `This tab can't be played: ${error instanceof Error ? error.message : String(error)}` });
  };
  const heard = () => api.tickCache?.masterBars ?? [];

  /** alphaTab reports this as any other error first, and only then as what it is. */
  let soundsError: unknown = null;
  api.error.on((error) => queueMicrotask(() => error !== soundsError && fail(error)));
  api.soundFontLoadFailed.on((error) => {
    soundsError = error;
    // A recording plays without the tab's sounds.
    if (withRecording) store.set({ error: "The tab sound and metronome couldn't load. The recording still plays." });
    else fail(error);
  });
  api.playerReady.on(() => {
    // With a recording it comes again once the tab's sounds have loaded, maybe while playing.
    if (store.get().ready) return applySource();
    const timesPlayed = new Map<number, number>();
    const played = heard().map(({ masterBar: { index } }): PlayedBar => {
      const barOccurence = timesPlayed.get(index) ?? 0;
      timesPlayed.set(index, barOccurence + 1);
      return { barIndex: index, barOccurence };
    });
    parts = heardRanges(song.playOrder.map((o) => o.bars), played).map(
      (part) => part && { startTick: heard()[part.start]!.start, endTick: heard()[part.end]!.end },
    );
    if (occurrenceIndex !== null) {
      range = parts[occurrenceIndex] ?? null;
      if (!range) return store.set({ error: "This part isn't in the tab. Check it in the pack maker." });
      api.playbackRange = range;
      api.tickPosition = range.startTick;
    }
    api.isLooping = looping;
    applySource();
    watchForInterruptions();
    store.set({ ready: true });
  });
  api.playerStateChanged.on(({ state }) => {
    if (!store.get().countingIn) store.set({ playing: state === alphaTab.synth.PlayerState.Playing });
  });
  api.playerPositionChanged.on(({ currentTick, currentTime }) => {
    // Only going round again moves back by this much; our own seeks set lastTick first.
    const length = range ? range.endTick - range.startTick : api.endTick;
    if (store.get().playing && !store.get().countingIn && lastTick - currentTick > length / 2) {
      store.set({ loops: store.get().loops + 1 });
    }
    lastTick = currentTick;
    store.set({ positionMs: currentTime });
  });

  function pause() {
    stopCounting();
    api.pause();
    store.set({ playing: false, countingIn: false });
  }

  /** alphaTab doesn't notice when the device pauses the recording, for a call or when headphones are pulled out. */
  function watchForInterruptions() {
    const { audioElement } = api.player!.output as Partial<alphaTab.synth.IAudioElementBackingTrackSynthOutput>;
    audioElement?.addEventListener('pause', () => {
      // alphaTab also pauses it itself for a moment, to start a loop again.
      setTimeout(() => {
        const { playing, countingIn } = store.get();
        if (audioElement.paused && playing && !countingIn && source === 'recording') pause();
      }, INTERRUPTED_MS);
    });
  }
  const forget = soundClock.onInterrupted(pause);

  function applySource() {
    if (!api.score) return;
    // The synthesizer stays on with the recording, because the metronome needs it. Only the notes are muted.
    api.isMediaEnabled = source === 'recording';
    api.changeTrackMute(api.score.tracks, source === 'recording');
  }

  function moveTo(tick: number) {
    lastTick = tick;
    startFrom = tick;
    api.tickPosition = tick;
  }

  try {
    const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(pack.tab!, settings);
    if (withRecording) {
      score.backingTrack = new alphaTab.model.BackingTrack();
      score.backingTrack.rawAudioFile = pack.recording!;
      score.applyFlatSyncPoints(song.syncPoints);
    }
    api.renderScore(score, [song.files.trackIndex]);
  } catch (error) {
    fail(error);
  }

  return {
    getState: store.get,
    subscribe: store.subscribe,
    play() {
      if (store.get().playing || !store.get().ready) return;
      soundClock.start();
      const from = api.tickPosition;
      const bar = heard().find(({ start, end }) => from >= start && from < end) ?? heard()[0];
      if (countInVolume === 0 || !bar) return void api.play();
      const beats = bar.masterBar.timeSignatureNumerator;
      // The tab's own sound follows the marks too, when there are any.
      const barMs = withRecording ? bar.endSyncTime - bar.startSyncTime : bar.endTime - bar.startTime;
      // Started and stopped inside the tap, so the device lets it start by itself after the clicks.
      store.set({ playing: true, countingIn: true });
      api.play();
      api.pause();
      moveTo(from);
      stopCounting = countIn(soundClock, { beatMs: barMs / beats / (percent / 100), beats, volume: countInVolume }, () => {
        store.set({ countingIn: false });
        // Not always where it was: the owner may have moved during the clicks.
        moveTo(startFrom);
        api.play();
      });
    },
    pause,
    seek(ms) {
      api.timePosition = ms;
      lastTick = api.tickPosition;
      startFrom = lastTick;
    },
    fraction() {
      const { startTick, endTick } = range ?? { startTick: 0, endTick: api.endTick || 1 };
      return (api.tickPosition - startTick) / (endTick - startTick);
    },
    currentPart() {
      const now = api.tickPosition;
      const found = parts.findIndex((part) => part && now >= part.startTick && now < part.endTick);
      return found === -1 ? lastStarted(parts.map((part) => part && part.startTick), now) : found;
    },
    seekToPart(index) {
      const part = parts[index];
      if (part) moveTo(part.startTick);
    },
    setSource(next) {
      source = withRecording ? next : 'tab';
      if (store.get().ready) applySource();
    },
    setSpeed(next) {
      percent = next;
      api.playbackSpeed = next / 100;
    },
    setLooping(on) {
      looping = on;
      api.isLooping = on;
    },
    setClick(volume) {
      api.metronomeVolume = volume;
    },
    setCountIn(volume) {
      countInVolume = volume;
    },
    resetLoops: () => store.set({ loops: 0 }),
    destroy() {
      stopCounting();
      forget();
      api.destroy();
    },
  };
}
