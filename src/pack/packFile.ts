import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { parseSong, type Song } from './schema';

export interface Pack {
  song: Song;
  tab: Uint8Array | null;
  recording: Uint8Array | null;
}

export type PackResult = { ok: true; pack: Pack } | { ok: false; message: string };

export const MESSAGES = {
  notAPack: "This file isn't a song pack, or it's damaged. Nothing was changed.",
  newer: 'This pack was made with a newer version of the app. Refresh the app and try again.',
  missingFile: 'This pack is missing its tab or recording. Export it again from the pack maker.',
  tooLarge: 'This pack is larger than 100 MB, which is too big to open.',
} as const;

const MAX_UNPACKED_BYTES = 100 * 1024 * 1024;

/** The name a file gets inside a pack, like "tab.gp5". */
export function packedName(kind: 'tab' | 'recording', originalName: string): string {
  const extension = /\.([a-z0-9]+)$/i.exec(originalName)?.[1];
  return extension ? `${kind}.${extension.toLowerCase()}` : kind;
}

export function writePack({ song, tab, recording }: Pack): Uint8Array {
  if (!song.files.tab !== !tab || !song.files.recording !== !recording) {
    throw new Error("The pack's files do not match the ones its song names");
  }
  const contents: Zippable = { 'song.json': strToU8(JSON.stringify(song, null, 2)) };
  if (song.files.tab && tab) contents[song.files.tab] = tab;
  // Audio is already compressed, so squeezing it again only costs time.
  if (song.files.recording && recording) contents[song.files.recording] = [recording, { level: 0 }];
  return zipSync(contents);
}

/** Never throws: anything that can't be opened comes back as a message to show. */
export function readPack(bytes: Uint8Array): PackResult {
  try {
    return unpack(bytes);
  } catch {
    return refuse('notAPack');
  }
}

function refuse(reason: keyof typeof MESSAGES): PackResult {
  return { ok: false, message: MESSAGES[reason] };
}

function unpack(bytes: Uint8Array): PackResult {
  // First pass: look at names and sizes only, so nothing huge is ever unpacked.
  const names: string[] = [];
  let totalBytes = 0;
  unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (!name.startsWith('__MACOSX/')) {
        names.push(name);
        totalBytes += originalSize;
      }
      return false;
    },
  });
  if (totalBytes > MAX_UNPACKED_BYTES) return refuse('tooLarge');

  // Re-zipping a pack on a Mac or iPad puts everything inside one folder.
  const candidates = names.filter((name) => /^([^/]+\/)?song\.json$/.test(name));
  const songPath = candidates.includes('song.json') ? 'song.json' : candidates[0];
  if (!songPath || (songPath !== 'song.json' && candidates.length > 1)) return refuse('notAPack');
  const folder = songPath.slice(0, -'song.json'.length);

  const songBytes = unzipSync(bytes, { filter: ({ name }) => name === songPath })[songPath]!;
  const parsed = parseSong(JSON.parse(strFromU8(songBytes)));
  if (!parsed.ok) return refuse(parsed.reason === 'newer-version' ? 'newer' : 'notAPack');

  const { song } = parsed;
  const tabPath = song.files.tab && folder + song.files.tab;
  const recordingPath = song.files.recording && folder + song.files.recording;
  const files = unzipSync(bytes, { filter: ({ name }) => name === tabPath || name === recordingPath });
  const tab = tabPath ? files[tabPath] : null;
  const recording = recordingPath ? files[recordingPath] : null;
  if (tab === undefined || recording === undefined) return refuse('missingFile');

  return { ok: true, pack: { song, tab, recording } };
}
