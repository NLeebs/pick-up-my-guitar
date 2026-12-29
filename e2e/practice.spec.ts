import { expect, test } from '@playwright/test';
import { addSong, chordSong, needsSound, part, section } from './packs';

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
