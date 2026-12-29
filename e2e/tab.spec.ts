import { expect, test, type Page } from '@playwright/test';
import { addSong, needsSound, part, tabPack } from './packs';

const play = (page: Page) => page.getByRole('button', { name: 'Play', exact: true });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await needsSound(page);
});

test('a tab loops, and keeps playing under the chords, which follow it', async ({ page }) => {
  const chords = { chordPro: '[G]la la\n[D]la', bars: { start: 0, end: 1 } };
  await addSong(page, tabPack([part('verse', chords), part('chorus', { bars: { start: 2, end: 3 } })]), 'Yes');
  await page.getByRole('link', { name: /^Verse/ }).click();
  await expect(play(page)).toBeEnabled();
  await page.getByRole('button', { name: 'Chords', exact: true }).click();
  await play(page).click();
  await expect(page.locator('.line.on')).toContainText('la la');
  await expect(page.getByRole('img', { name: /^[1-4] of 4 loops$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Tab', exact: true }).click();
  await expect(page.locator('.at-cursor-beat')).toBeVisible();
});

test('a song with only a tab plays through, and can go on after Finish', async ({ page }) => {
  await addSong(page, tabPack());
  await page.getByRole('link', { name: 'Play along' }).click();
  await expect(play(page)).toBeEnabled();
  await play(page).click();
  await expect(page.getByRole('heading', { name: 'Chorus', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('heading', { name: 'Which sections were rough?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(play(page)).toBeEnabled();
  // The end asks the same question.
  await play(page).click();
  await expect(page.getByRole('heading', { name: 'Which sections were rough?' })).toBeVisible({ timeout: 10_000 });
});
