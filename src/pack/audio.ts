export const CANNOT_PLAY = "This browser can't play that file. Use an MP3 or M4A.";

/** The type a browser needs to be told before it will play the file. */
export function audioType(name: string): string {
  const kind = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  return { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav' }[kind ?? ''] ?? '';
}
