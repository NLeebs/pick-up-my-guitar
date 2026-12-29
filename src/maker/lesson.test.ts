import { expect, test } from 'vitest';
import { formatTime, parseLessonLink, parseTime } from './lesson';

const ID = 'abc_DEF-123';

test.each([
  [`https://www.youtube.com/watch?v=${ID}&t=90s`, 90],
  [`https://youtube.com/watch?list=x&v=${ID}`, 0],
  [`https://youtu.be/${ID}?t=1m30s`, 90],
  [`https://youtu.be/${ID}?si=abc&t=75`, 75],
  [`https://www.youtube.com/embed/${ID}?start=90`, 90],
  [`https://www.youtube.com/shorts/${ID}`, 0],
  [`https://m.youtube.com/watch?v=${ID}&t=1h2m3s`, 3723],
  [`  youtube.com/watch?v=${ID} `, 0],
  [`https://youtu.be/${ID}?t=soon`, 0],
])('%s', (link, startSec) => expect(parseLessonLink(link)).toEqual({ videoId: ID, startSec }));

test.each([
  '',
  'la la',
  `https://youtube.com.example.com/watch?v=${ID}`,
  `https://notyoutube.com/watch?v=${ID}`,
  `https://example.com/?u=youtube.com/watch?v=${ID}`,
  'https://www.youtube.com/watch?v=short',
  `https://www.youtube.com/watch?v=${ID}x`,
  'https://www.youtube.com/@someone',
  `javascript:alert('${ID}')`,
])('%s is not a lesson link', (link) => expect(parseLessonLink(link)).toBeNull());

test.each([
  ['1:23', 83],
  ['83', 83],
  [' 0:05 ', 5],
  ['1:02:03', 3723],
  ['75:00', 4500],
  ['1:75', null],
  ['1:75:00', null],
  ['abc', null],
  ['', null],
  ['-5', null],
])('the time %s', (text, seconds) => expect(parseTime(text)).toBe(seconds));

test.each([
  [83, '1:23'],
  [5, '0:05'],
  [3723, '1:02:03'],
  [59.9, '0:59'],
])('%d seconds is shown as %s', (seconds, text) => expect(formatTime(seconds)).toBe(text));
