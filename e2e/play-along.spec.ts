import { expect, test } from '@playwright/test';
import { addSong, chordSong, needsSound } from './packs';

test.beforeEach(async ({ page }) => {
  await addSong(page, chordSong(), 'No');
  await page.getByLabel('State of Verse').selectOption('solid');
  await page.getByRole('link', { name: 'Play along' }).click();
});
const title = 'Chorus';

for (const [speed, taps] of [[100, 0], [60, 8]] as const) {
  test(`moves on to the next section on time at ${speed}%`, async ({ page }) => {
    await needsSound(page);
    for (let i = 0; i < taps; i++) await page.getByRole('button', { name: 'Slower' }).click();
    await expect(page.getByRole('group', { name: 'Speed' })).toContainText(`${speed}%`);
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
    // The verse is four bars at 240, after a count-in of four beats.
    const expected = (4000 + 1000) / (speed / 100);
    // Timed inside the page, so the test's own delays don't count.
    const took = await page.evaluate(async (next) => {
      const play = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Play')!;
      const start = performance.now();
      play.click();
      while (document.querySelector('h1')!.textContent !== next) await new Promise(requestAnimationFrame);
      return performance.now() - start;
    }, title);
    expect(Math.abs(took - expected)).toBeLessThan(500);
  });
}

test('tapping a line jumps to it', async ({ page }) => {
  await needsSound(page);
  await page.getByRole('button', { name: /Every window/ }).click();
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  await expect(page.locator('.line.on')).toContainText('Every window');
  await page.getByRole('button', { name: 'Back one section' }).click();
  await expect(page.locator('.line.on')).toContainText('Round and');
  await page.getByRole('button', { name: 'Back one section' }).click();
  await expect(page.locator('.line.on')).toContainText('Leave the');
});

test('only the sections that were rough become rusty', async ({ page }) => {
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Chorus' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await page.goto('/#/library');
  await page.getByRole('link', { name: /^La La/ }).click();
  await expect(page.getByLabel('State of Chorus')).toHaveValue('rusty');
  await expect(page.getByLabel('State of Verse')).toHaveValue('solid');
});
