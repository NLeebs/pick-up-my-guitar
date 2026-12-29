import type { Section } from '../pack/schema';

const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'www.youtube-nocookie.com'];

export function parseLessonLink(text: string): { videoId: string; startSec: number } | null {
  const trimmed = text.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const path = url.pathname.split('/').filter(Boolean);
  let videoId: string | null | undefined = null;
  if (url.hostname === 'youtu.be') videoId = path[0];
  else if (HOSTS.includes(url.hostname)) {
    videoId = ['embed', 'shorts', 'live'].includes(path[0] ?? '') ? path[1] : url.searchParams.get('v');
  }
  if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  return { videoId, startSec: linkTime(url.searchParams.get('t') ?? url.searchParams.get('start') ?? '') };
}

/** "90", "90s", "1m30s" or "1h2m3s". */
function linkTime(text: string): number {
  const [, hours, minutes, seconds] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(text) ?? [];
  return Number(hours ?? 0) * 3600 + Number(minutes ?? 0) * 60 + Number(seconds ?? 0);
}

/** "1:23", "83" or "1:02:03", in seconds. */
export function parseTime(text: string): number | null {
  const match = /^(?:(?:(\d+):)?(\d+):)?(\d+)$/.exec(text.trim());
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  if (minutes !== undefined && (seconds!.length !== 2 || Number(seconds) > 59)) return null;
  if (hours !== undefined && Number(minutes) > 59) return null;
  return Number(hours ?? 0) * 3600 + Number(minutes ?? 0) * 60 + Number(seconds);
}

export function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  return hours > 0 ? `${hours}:${two(minutes)}:${two(whole % 60)}` : `${minutes}:${two(whole % 60)}`;
}

export interface LessonText {
  link: string;
  start: string;
  end: string;
}

/** Reads what was typed. A blank start uses the time in the link. */
export function readLesson({ link, start, end }: LessonText): { lesson: NonNullable<Section['lesson']> } | { problem: string } {
  const video = parseLessonLink(link);
  if (!video) return { problem: "That isn't a YouTube link." };
  const startSec = start.trim() ? parseTime(start) : video.startSec;
  const endSec = end.trim() ? parseTime(end) : null;
  if (startSec === null || (end.trim() && endSec === null)) return { problem: 'Write times like 1:23.' };
  if (endSec !== null && endSec <= startSec) return { problem: 'The end must be after the start.' };
  return { lesson: { videoId: video.videoId, startSec, endSec } };
}
