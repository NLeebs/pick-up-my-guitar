import { expect, test } from '@playwright/test';
import { addSong, chordSong, needsSound, part, section, silence, tabPack } from './packs';

test('Clean raises the speed at once, survives a reload, and can be undone', async ({ page }) => {
  await addSong(page, chordSong());
  await page.getByRole('link', { name: /^Verse/ }).click();
  const speed = page.getByRole('group', { name: 'Speed' }).getByRole('status');
  await expect(speed).toHaveText('60%');
  await page.getByRole('button', { name: 'Clean' }).click();
  await expect(speed).toHaveText('65%');
  await page.reload();
  await expect(speed).toHaveText('65%');
  await page.getByRole('button', { name: 'Clean' }).click();
  await expect(speed).toHaveText('70%');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(speed).toHaveText('65%');
  await page.reload();
  await expect(speed).toHaveText('65%');
});

test('a double tap counts once', async ({ page }) => {
  await addSong(page, chordSong());
  await page.getByRole('link', { name: /^Verse/ }).click();
  await page.getByRole('button', { name: 'Clean' }).dblclick();
  await expect(page.getByText('Clean. Up to 65%.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Speed' }).getByRole('status')).toHaveText('65%');
});

test('chords loop with the current line lit, and the rating buttons light up after four loops', async ({ page }) => {
  await page.goto('/');
  await needsSound(page);
  // Two seconds round at full speed.
  const playOrder = [part('verse', { chordPro: '[G]la la\n[D]la [C]la', lengthBars: 2 })];
  await addSong(page, chordSong({ sections: [section('verse', 'Verse')], playOrder, learningOrder: ['verse'] }), 'Yes');
  await page.getByRole('link', { name: /^Verse/ }).click();
  await page.getByRole('button', { name: 'Count-in' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.line.on')).toHaveText('Gla la');
  await expect(page.locator('.line.on')).toHaveText('Dla Cla');
  await expect(page.getByRole('img', { name: '4 of 4 loops' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.rate.lit')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await page.getByRole('button', { name: 'Nearly' }).click();
  await expect(page.getByRole('img', { name: '0 of 4 loops' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('a forgotten part is two taps away, and looking changes nothing', async ({ page }) => {
  await addSong(page, chordSong());
  await page.goto('/#/');
  await page.getByRole('link', { name: 'I forgot a part' }).click();
  await page.getByRole('link', { name: 'La La' }).click();
  await expect(page.getByRole('img', { name: 'Em: 0 2 2 0 0 0' })).toBeVisible();
  await page.getByRole('link', { name: 'Chorus' }).click();
  await expect(page.getByText('Every window')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clean' })).toHaveCount(0);
  await page.goto('/#/library');
  await page.getByRole('link', { name: /^La La/ }).click();
  await expect(page.getByLabel('State of Chorus')).toHaveValue('new');

  await page.goto('/#/find');
  await page.getByRole('link', { name: 'La La' }).click();
  await page.getByRole('link', { name: 'Chorus' }).click();
  await page.getByRole('button', { name: 'Practice this' }).click();
  await expect(page.getByRole('button', { name: 'Clean' })).toBeVisible();
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page.getByLabel('State of Chorus')).toHaveValue('rusty');
});

test('chords without a tempo are rated without a speed', async ({ page }) => {
  await addSong(page, chordSong({ tempo: null }));
  await page.getByRole('link', { name: /^Verse/ }).click();
  await expect(page.getByText('gate undone')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Speed' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Clean' }).click();
  await expect(page.getByText('Clean. Saved.')).toBeVisible();
});

test('a rating that could not be saved is not shown as saved', async ({ page }) => {
  await addSong(page, chordSong());
  await page.getByRole('link', { name: /^Verse/ }).click();
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: 'Clean' }).click();
  await expect(page.getByText('This iPad is out of space. Nothing was changed.')).toBeVisible();
  await expect(page.getByText(/Up to/)).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Speed' }).getByRole('status')).toHaveText('60%');
});

const lesson = { videoId: 'abcdefghijk', startSec: 0, endSec: null };

test('rating beside a lesson counts the speed the lesson was played at', async ({ page }) => {
  await page.route('https://www.youtube.com/**', (route) => route.abort());
  const { sections } = chordSong();
  await addSong(page, chordSong({ sections: [{ ...sections[0]!, lesson }, sections[1]!] }));
  await page.getByRole('link', { name: /^Verse/ }).click();
  await page.getByRole('button', { name: 'Lesson', exact: true }).click();
  await page.getByRole('group', { name: 'Lesson speed' }).getByRole('button', { name: '50%' }).click();
  await page.getByRole('button', { name: 'Clean' }).click();
  await expect(page.getByText('Clean. Up to 55%.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Taken back.')).toBeVisible();
  await page.getByRole('button', { name: 'Chords', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Speed' }).getByRole('status')).toHaveText('60%');
});

test('a recording can be played when the section also has a lesson', async ({ page }) => {
  await page.goto('/');
  await needsSound(page);
  const song = chordSong({
    sections: [section('solo', 'Solo', { lesson })],
    playOrder: [part('solo', { recording: { startMs: 0, endMs: 2000 } })],
    learningOrder: ['solo'],
  });
  await addSong(page, { song: { ...song, files: { ...song.files, recording: 'recording.wav' } }, tab: null, recording: silence(2) });
  await page.getByRole('link', { name: /^Solo/ }).click();
  await expect(page.getByRole('button', { name: 'Recording', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Speed' }).getByRole('status')).toHaveText('60%');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('img', { name: '1 of 4 loops' })).toBeVisible({ timeout: 10_000 });
});

test('a lesson left at full speed does not raise the speed of the section', async ({ page }) => {
  await page.route('https://www.youtube.com/**', (route) => route.abort());
  const { sections } = chordSong();
  await addSong(page, chordSong({ sections: [{ ...sections[0]!, lesson }, sections[1]!] }));
  await page.getByRole('link', { name: /^Verse/ }).click();
  await page.getByRole('button', { name: 'Lesson', exact: true }).click();
  await page.getByRole('button', { name: 'Not yet' }).click();
  await expect(page.getByText('Not yet. Staying at 60%.')).toBeVisible();
  await page.getByRole('button', { name: 'Chords', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Speed' }).getByRole('status')).toHaveText('60%');
});

test('only songs that can be played along are offered for it', async ({ page }) => {
  const lesson = { videoId: 'abcdefghijk', startSec: 0, endSec: null };
  await addSong(page, chordSong({
    id: '22222222-2222-4222-8222-222222222222', title: 'Only a Lesson', sections: [section('intro', 'Intro', { lesson })],
    playOrder: [part('intro')], learningOrder: ['intro'],
  }));
  await page.goto('/#/play');
  await expect(page.getByText('None of your songs can be played along yet.')).toBeVisible();
  await addSong(page, chordSong());
  await page.goto('/#/play');
  await expect(page.getByRole('navigation', { name: 'Songs' }).getByRole('link')).toHaveText(['La La']);
  await page.goto('/#/find');
  await expect(page.getByRole('navigation', { name: 'Songs' }).getByRole('link')).toHaveText(['La La', 'Only a Lesson']);
});

test('says when the timing of the chords is estimated', async ({ page }) => {
  await addSong(page, chordSong());
  await page.getByRole('link', { name: /^Verse/ }).click();
  await expect(page.getByText('Timing is estimated.')).toBeVisible();
  await addSong(page, { ...tabPack(), song: { ...tabPack().song, id: '22222222-2222-4222-8222-222222222222' } });
  await page.getByRole('link', { name: /^Verse/ }).click();
  await expect(page.getByRole('button', { name: 'Loop' })).toBeVisible();
  await expect(page.getByText('Timing is estimated.')).toHaveCount(0);
});

test('the notes of a section are easy to tap', async ({ page }) => {
  await addSong(page, chordSong());
  const box = await page.getByText('Add notes').first().boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(48);
});
