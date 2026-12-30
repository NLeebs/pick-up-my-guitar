import { expect, test, type Page } from '@playwright/test';
import { addSong, needsSound, part, recordedTabPack, tabPack } from './packs';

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
  // Still where it was.
  await expect(page.getByRole('heading', { name: 'Chorus', level: 1 })).toBeVisible();
  // The end asks the same question.
  await play(page).click();
  await expect(page.getByRole('heading', { name: 'Which sections were rough?' })).toBeVisible({ timeout: 10_000 });
});

test('chords stay in place over a tab that scrolls', async ({ page }) => {
  const long = part('verse', { chordPro: '[G]la la', bars: { start: 0, end: 59 } });
  await addSong(page, tabPack([long, part('chorus', { bars: { start: 60, end: 61 } })], 62), 'Yes');
  await page.getByRole('link', { name: /^Verse/ }).click();
  await expect(play(page)).toBeEnabled();
  await page.getByRole('button', { name: 'Chords', exact: true }).click();
  const moved = await page.evaluate(() => {
    let box = document.querySelector('.tab')!.parentElement!;
    while (box.scrollHeight <= box.clientHeight) box = box.parentElement!;
    const top = () => document.querySelector('.over')!.getBoundingClientRect().top;
    const before = top();
    box.scrollTop = 200;
    return { scrolled: box.scrollTop, by: top() - before };
  });
  expect(moved).toEqual({ scrolled: 200, by: 0 });
});

test('Back one section first goes to the start of this one', async ({ page }) => {
  await addSong(page, tabPack([part('verse', { bars: { start: 0, end: 0 } }), part('chorus', { bars: { start: 1, end: 7 } })], 8));
  await page.getByRole('link', { name: 'Play along' }).click();
  await play(page).click();
  const title = (name: string) => page.getByRole('heading', { name, level: 1 });
  await expect(title('Chorus')).toBeVisible();
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'Back one section' }).click();
  await page.waitForTimeout(300);
  expect(await page.getByRole('heading', { level: 1 }).textContent()).toBe('Chorus');
  await page.getByRole('button', { name: 'Back one section' }).click();
  await expect(title('Verse')).toBeVisible();
});

test('bars that belong to no part keep the name of the part before them', async ({ page }) => {
  await addSong(page, tabPack([part('verse', { bars: { start: 0, end: 0 } }), part('chorus', { bars: { start: 1, end: 1 } })], 8));
  await page.getByRole('link', { name: 'Play along' }).click();
  await play(page).click();
  await expect(page.getByRole('heading', { name: 'Chorus', level: 1 })).toBeVisible();
  // Well into the bars after the chorus, which lasts a second.
  await page.waitForTimeout(2500);
  expect(await page.getByRole('heading', { level: 1 }).textContent()).toBe('Chorus');
});

test('a marked recording stops at the end, even if the tab sounds arrive while it plays', async ({ page }) => {
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  await page.route('**/default.sf3', async (route) => {
    await held;
    await route.continue();
  });
  await addSong(page, recordedTabPack());
  await page.getByRole('link', { name: 'Play along' }).click();
  await play(page).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  const arrived = page.waitForResponse('**/default.sf3');
  arrive();
  await arrived;
  await expect(page.getByRole('heading', { name: 'Which sections were rough?' })).toBeVisible({ timeout: 10_000 });
  // Behind the question.
  await expect(page.locator('button.play')).toHaveText('Play');
});

test('going back during the count-in starts from there', async ({ page }) => {
  await addSong(page, tabPack([part('verse', { bars: { start: 0, end: 2 } }), part('chorus', { bars: { start: 3, end: 7 } })], 8));
  await page.getByRole('link', { name: 'Play along' }).click();
  await play(page).click();
  const title = (name: string) => page.getByRole('heading', { name, level: 1 });
  await expect(title('Chorus')).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await play(page).click();
  await expect(page.getByRole('button', { name: 'Counting in' })).toBeVisible();
  await page.getByRole('button', { name: 'Back one section' }).click();
  await expect(title('Verse')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  // The verse lasts three seconds.
  await page.waitForTimeout(500);
  expect(await page.getByRole('heading', { level: 1 }).textContent()).toBe('Verse');
});

test('the count-in for the tab sound is as fast as the music, which follows the recording', async ({ page }) => {
  // The tab says one second a bar, and the recording takes two.
  await addSong(page, recordedTabPack(2000), 'Yes');
  await page.getByRole('link', { name: /^Verse/ }).click();
  const speed = page.getByRole('group', { name: 'Speed' });
  while ((await speed.getByRole('status').textContent()) !== '100%') await speed.getByRole('button', { name: 'Faster' }).click();
  await page.getByRole('button', { name: 'Tab sound' }).click();
  await expect(play(page)).toBeEnabled();
  // Inside the page, so a slow test runner doesn't change what is measured.
  const times = await page.evaluate(async () => {
    const button = document.querySelector<HTMLElement>('button.play')!;
    const until = async (done: () => boolean) => {
      while (!done()) await new Promise(requestAnimationFrame);
      return performance.now();
    };
    button.click();
    const counting = await until(() => button.textContent === 'Counting in');
    const playing = await until(() => button.textContent === 'Pause');
    const looped = await until(() => document.querySelector('.dots i.on') !== null);
    return { countIn: playing - counting, twoBars: looped - playing };
  });
  expect(times.twoBars).toBeGreaterThan(3000);
  expect(times.countIn).toBeGreaterThan(1500);
  expect(times.countIn).toBeLessThan(2800);
});

test('a marked recording still plays and pauses when the tab sounds cannot load', async ({ page }) => {
  let refuse = () => {};
  const held = new Promise<void>((resolve) => (refuse = resolve));
  await page.route('**/default.sf3', async (route) => {
    await held;
    await route.abort();
  });
  await addSong(page, recordedTabPack(), 'Yes');
  await page.getByRole('link', { name: /^Verse/ }).click();
  await play(page).click();
  const pause = page.getByRole('button', { name: 'Pause' });
  await expect(pause).toBeVisible();
  refuse();
  await expect(page.getByText(/^The tab sound and metronome couldn't load/)).toBeVisible();
  await pause.click();
  await expect(play(page)).toBeEnabled();
});
