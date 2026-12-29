import { MAX_UNPACKED_BYTES, packedName, readPack, writePack } from '../pack/packFile';
import { parseSong, SCHEMA_VERSION, type Song } from '../pack/schema';
import { syncPointFor, type PlayedBar } from '../tab/playedBars';
import { learningOrderOf, type Draft, type DraftOccurrence } from './draft';
import { recordingRanges } from './timing';

export const TOO_LARGE = 'This song is over 100 MB. Use a smaller recording, such as an MP3.';

export function checkDraft(draft: Draft): { missing: string[]; warnings: string[] } {
  const missing: string[] = [];
  if (!draft.title.trim()) missing.push('A title');
  if (!draft.tuning?.strings.every((note) => /^[A-G][#b]?\d$/.test(note))) missing.push('A tuning');
  const hasContent =
    draft.sections.some((s) => s.lesson) ||
    draft.playOrder.some((o) => o.chordPro?.trim() || o.bars) ||
    recordingRanges(draft).some(Boolean);
  if (!hasContent) missing.push('One part with chords, a tab, a recording or a lesson');

  const warnings: string[] = [];
  if (draft.tab && draft.recording) {
    if (draft.marks.length < 2) {
      warnings.push('Mark at least two bars so the tab can follow the recording.');
    } else {
      const marks = [...draft.marks].sort((a, b) => a.heardBar - b.heardBar);
      const wrong = marks.findIndex((mark, i) => i > 0 && mark.ms <= marks[i - 1]!.ms);
      if (wrong > 0) {
        warnings.push(
          `Bar ${marks[wrong]!.heardBar} is marked before bar ${marks[wrong - 1]!.heardBar}. Move or remove one of them.`,
        );
      }
      const last = marks.at(-1)!;
      const lastBar = Math.max(...draft.playOrder.map((o) => (o.heard ? o.heard.end + 1 : 0)));
      if (last.heardBar < lastBar && draft.recording.durationMs - last.ms > 30_000) {
        warnings.push(`Bars after ${last.heardBar} are estimated. Mark one near the end to be sure.`);
      }
    }
  }
  return { missing, warnings };
}

/** `played` is the tab's bars as heard, or [] without a tab. */
export function exportPack(
  draft: Draft,
  played: PlayedBar[],
): { ok: true; bytes: Uint8Array; fileName: string } | { ok: false; missing: string[] } {
  const { missing } = checkDraft(draft);
  if (missing.length > 0) return { ok: false, missing };

  const song = songOf(draft, played);
  const parsed = parseSong(song);
  if (!parsed.ok) return { ok: false, missing: [`Something in this song can't be saved (${parsed.detail}).`] };
  const size = JSON.stringify(song, null, 2).length + (draft.tab?.bytes.length ?? 0) + (draft.recording?.bytes.length ?? 0);
  if (size > MAX_UNPACKED_BYTES) return { ok: false, missing: [TOO_LARGE] };

  const bytes = writePack({ song, tab: draft.tab?.bytes ?? null, recording: draft.recording?.bytes ?? null });
  // The iPad must be able to open it, so open it here first.
  const check = readPack(bytes);
  if (!check.ok) return { ok: false, missing: [check.message] };
  return { ok: true, bytes, fileName: fileNameOf(draft) };
}

function fileNameOf({ title, artist }: Draft): string {
  const clean = (text: string) => text.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();
  return `${[title, artist].map(clean).filter(Boolean).join(' - ') || 'song'}.zip`;
}

function songOf(draft: Draft, played: PlayedBar[]): Song {
  const ranges = recordingRanges(draft);
  const syncPoints =
    draft.tab && draft.recording && draft.marks.length >= 2
      ? [...draft.marks]
          .sort((a, b) => a.heardBar - b.heardBar)
          .flatMap((mark) => syncPointFor(played, mark.heardBar, mark.ms / 1000) ?? [])
      : [];
  return {
    schemaVersion: SCHEMA_VERSION,
    id: draft.id,
    title: draft.title.trim(),
    artist: draft.artist.trim() || null,
    key: draft.key.trim() || null,
    tempo: draft.tempo,
    capo: draft.capo,
    tuning: draft.tuning!,
    amp: draft.amp,
    chordShapes: draft.chordShapes,
    sections: draft.sections.map(({ practiceKey, difficultyEstimated: _, ...section }) => {
      const index = draft.playOrder.findIndex((o) => o.key === practiceKey);
      return { ...section, practiceOccurrence: index === -1 ? null : index };
    }),
    playOrder: draft.playOrder.map(({ sectionId, bars, chordPro, lengthBars }, i) => ({
      sectionId,
      bars,
      recording: ranges[i] ?? null,
      chordPro,
      lengthBars,
    })),
    learningOrder: learningOrderOf(draft),
    syncPoints,
    files: {
      tab: draft.tab && packedName('tab', draft.tab.name),
      trackIndex: draft.tab?.trackIndex ?? 0,
      recording: draft.recording && packedName('recording', draft.recording.name),
    },
  };
}

export function openPack(
  bytes: Uint8Array,
  playedOf: (tab: Uint8Array) => PlayedBar[],
): { ok: true; draft: Draft } | { ok: false; message: string } {
  const result = readPack(bytes);
  if (!result.ok) return result;
  const { song, tab, recording } = result.pack;

  let played: PlayedBar[] = [];
  try {
    if (tab) played = playedOf(tab);
  } catch {
    return { ok: false, message: "The tab in this pack can't be read. Nothing was changed." };
  }

  const heard = heardRanges(
    song.playOrder.map((o) => o.bars),
    played,
  );
  const playOrder: DraftOccurrence[] = song.playOrder.map((o, i) => ({
    key: crypto.randomUUID(),
    sectionId: o.sectionId,
    chordPro: o.chordPro,
    lengthBars: o.lengthBars,
    bars: o.bars,
    heard: heard[i]!,
    startMs: tab ? null : (o.recording?.startMs ?? null),
  }));

  const draft: Draft = {
    id: song.id,
    title: song.title,
    artist: song.artist ?? '',
    key: song.key ?? '',
    tempo: song.tempo,
    capo: song.capo,
    tuning: song.tuning,
    amp: song.amp,
    chordShapes: song.chordShapes,
    sections: song.sections.map(({ practiceOccurrence, ...section }) => ({
      ...section,
      difficultyEstimated: false,
      practiceKey: practiceOccurrence === null ? null : playOrder[practiceOccurrence]!.key,
    })),
    playOrder,
    learningOrder: null,
    tab: tab && { name: song.files.tab!, bytes: tab, trackIndex: song.files.trackIndex },
    recording: recording && {
      name: song.files.recording!,
      bytes: recording,
      // Packs don't hold the length. This is the best guess until the audio itself is loaded.
      durationMs: Math.max(0, ...song.playOrder.map((o) => o.recording?.endMs ?? 0)),
    },
    marks: song.syncPoints.flatMap((point) => {
      const index = played.findIndex((p) => p.barIndex === point.barIndex && p.barOccurence === point.barOccurence);
      return index === -1 ? [] : [{ heardBar: index + 1, ms: point.millisecondOffset }];
    }),
  };
  const automatic = learningOrderOf(draft).join('\n') === song.learningOrder.join('\n');
  return { ok: true, draft: automatic ? draft : { ...draft, learningOrder: song.learningOrder } };
}

/** Finds each written range among the bars heard, taking them in order. */
function heardRanges(ranges: Song['playOrder'][number]['bars'][], played: PlayedBar[]): DraftOccurrence['heard'][] {
  const find = (bars: { start: number; end: number }, from: number) => {
    for (let start = from; start < played.length; start++) {
      if (played[start]!.barIndex !== bars.start) continue;
      let end = start;
      // Within a part the bars only go up, though an alternate ending can skip some.
      while (played[end + 1] && played[end + 1]!.barIndex > played[end]!.barIndex && played[end + 1]!.barIndex <= bars.end) {
        end += 1;
      }
      if (played[end]!.barIndex === bars.end) return { start, end };
    }
    return null;
  };
  let next = 0;
  return ranges.map((bars) => {
    // Starting over covers parts the owner moved out of the tab's order.
    const heard = bars && (find(bars, next) ?? find(bars, 0));
    if (heard) next = heard.end + 1;
    return heard;
  });
}
