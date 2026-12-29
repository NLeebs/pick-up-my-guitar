// Stops tabs, chord files, recordings and song packs from reaching the public repo.
import { execFileSync } from 'node:child_process';

const FORBIDDEN =
  /\.(gp|gp3|gp4|gp5|gpx|musicxml|mxl|xml|capx|tef|alphatex|midi?|mp3|m4a|wav|flac|aac|ogg|aiff?|opus|wma|mp4|caf|ptb|tab|m4p|m4b|cho|chopro|chordpro|zip)$|(^|\/)song\.json$/i;

export function findForbidden(paths) {
  return paths.filter((path) => !path.startsWith('public/demo/') && FORBIDDEN.test(path));
}

if (import.meta.main) {
  // Includes staged files. ":/" and --full-name cover the whole repo from any folder.
  const listed = execFileSync('git', ['ls-files', '-z', '--full-name', ':/'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const refused = findForbidden(listed.split('\0').filter(Boolean));
  if (refused.length > 0) {
    console.error('Keep songs out of the public repo:');
    for (const path of refused) console.error(`  ${path}`);
    process.exit(1);
  }
}
