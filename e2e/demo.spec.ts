import { expect, test, type Page } from '@playwright/test';
import { startRecord } from '../src/storage/practiceStore';
import { addSong, choosePack, chordSong, needsSound } from './packs';

const DEMO = 'Kitchen Light Blues';
const tryDemo = (page: Page) => page.getByRole('button', { name: 'Try the demo' });
const firstUp = (page: Page) => page.getByRole('region', { name: 'First up' });

async function openDemo(page: Page) {
  await page.goto('/');
  await tryDemo(page).click();
  await expect(firstUp(page)).toContainText(DEMO);
}

/** Tells whether anything has to be scrolled sideways to be seen. */
const isTooWide = (page: Page) =>
  page.evaluate(() => [document.documentElement, ...document.querySelectorAll('.body')].some((e) => e.scrollWidth > e.clientWidth));

test('one tap on the demo gives a session, which is still there after a reload', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByText('Keeps the tab, chords, tuning and sound for each song together, and says what to practice today.'),
  ).toBeVisible();
  await tryDemo(page).click();
  await expect(firstUp(page)).toContainText('Shuffle in A');
  await expect(page.getByRole('list', { name: 'Coming up' }).getByRole('listitem')).toHaveCount(3);
  await expect(page.getByText(/before\?/)).toHaveCount(0);
  await expect(page.getByText('This is the demo.')).toBeVisible();
  await page.reload();
  await expect(firstUp(page)).toContainText('Shuffle in A');
});

test('the demo can be tried from Songs, and a double tap adds one song', async ({ page }) => {
  await page.goto('/#/library');
  await expect(tryDemo(page)).toBeVisible();
  await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Try the demo')!;
    button.click();
    button.click();
  });
  await expect(firstUp(page)).toContainText(DEMO);
  await page.getByRole('link', { name: 'Songs' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(tryDemo(page)).toHaveCount(0);
});

test("the demo's first section shows its tab and plays", async ({ page }) => {
  await openDemo(page);
  await needsSound(page);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await expect(page.locator('.tab svg').first()).toBeVisible();
  const play = page.getByRole('button', { name: 'Play', exact: true });
  await expect(play).toBeEnabled();
  await play.click();
  await expect(page.locator('.at-cursor-beat')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('the demo can be played along with its words and chords', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Just play a song' }).click();
  await page.getByRole('link', { name: DEMO }).click();
  const line = page.locator('.line').first();
  await expect(line).toContainText('Kitchen light');
  await expect(line).toContainText('A7');
});

test("removing the demo leaves one's own song and its history", async ({ page }) => {
  await openDemo(page);
  await addSong(page, chordSong());
  await expect(page.getByRole('button', { name: 'This is your focus song' })).toBeVisible();
  await page.getByLabel('State of Verse').selectOption('solid');
  await expect(page.getByText(/^Review /)).toBeVisible();
  await page.goto('/#/');
  const remove = page.getByRole('button', { name: 'Remove the demo' });
  page.once('dialog', (dialog) => dialog.dismiss());
  await remove.click();
  await expect(remove).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await remove.click();
  await expect(remove).toHaveCount(0);
  await expect(page.getByText(DEMO)).toHaveCount(0);
  await page.getByRole('link', { name: 'Songs' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText('1 of 2 solid')).toBeVisible();
});

test("one's own song takes over from the demo when it is added back", async ({ page }) => {
  await addSong(page, chordSong());
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Remove from this iPad' }).click();
  await tryDemo(page).click();
  await expect(firstUp(page)).toContainText(DEMO);
  await page.goto('/#/library');
  // Its history was kept, so nothing is asked.
  await choosePack(page, chordSong());
  await expect(page.getByRole('button', { name: 'This is your focus song' })).toBeVisible();
});

const comingUp = (page: Page) => page.getByRole('list', { name: 'Coming up' });

test("one's own first song joins Today even after the demo was started", async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: "I'm in tune" })).toBeVisible();
  await addSong(page, chordSong());
  await expect(page.getByRole('button', { name: 'This is your focus song' })).toBeVisible();
  await page.goto('/#/');
  await expect(comingUp(page)).toContainText('La La, Verse');
});

test('a song added back joins Today even after the demo was started', async ({ page }) => {
  await addSong(page, chordSong());
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Remove from this iPad' }).click();
  await tryDemo(page).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: "I'm in tune" })).toBeVisible();
  await page.goto('/#/library');
  await choosePack(page, chordSong());
  await expect(page.getByRole('button', { name: 'This is your focus song' })).toBeVisible();
  await page.goto('/#/');
  await expect(comingUp(page)).toContainText('La La, Verse');
});

test('the demo starts from the beginning when it is tried again', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByText('2 of 4')).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByRole('button', { name: 'Carry on' })).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Remove the demo' }).click();
  await tryDemo(page).click();
  await expect(firstUp(page)).toContainText('Shuffle in A');
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test('the demo leaves a restored focus song alone while its pack is still to be added', async ({ page }) => {
  const other = chordSong({ id: '22222222-2222-4222-8222-222222222222', title: 'Other Song' });
  const focus = chordSong();
  const backup = {
    app: 'pick-up-my-guitar', backupVersion: 1, madeOn: '2026-12-01',
    records: [startRecord(other, false), startRecord(focus, false)],
    settings: { focusSongId: focus.id, minutes: 20, clickVolume: 25, countIn: true, metronome: false },
  };
  await page.goto('/#/backup');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByLabel('Backup file').setInputFiles({
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByText(/^Restored the backup/)).toBeVisible();
  await page.goto('/#/');
  await tryDemo(page).click();
  await expect(firstUp(page)).toContainText(DEMO);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: "I'm in tune" })).toBeVisible();
  for (const song of [other, focus]) {
    await page.goto('/#/library');
    await choosePack(page, song);
    await expect(page.getByRole('heading', { name: song.title, level: 1 })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'This is your focus song' })).toBeVisible();
  await page.goto('/#/');
  await expect(comingUp(page)).toContainText('La La, Verse');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('the demo and the way to it fit the screen', async ({ page }) => {
    await page.goto('/');
    await expect(tryDemo(page)).toBeVisible();
    expect(await isTooWide(page)).toBe(false);
    await openDemo(page);
    expect(await isTooWide(page)).toBe(false);
    await page.getByRole('button', { name: 'Start' }).click();
    await page.getByRole('button', { name: "I'm in tune" }).click();
    await expect(page.getByRole('heading', { name: 'Shuffle in A' })).toBeVisible();
    expect(await isTooWide(page)).toBe(false);
  });

  test('a title of one long word fits the screen', async ({ page }) => {
    await addSong(page, chordSong({ title: 'Supercalifragilisticexpialidocious' }));
    expect(await isTooWide(page)).toBe(false);
    await page.goto('/#/');
    await expect(firstUp(page)).toBeVisible();
    expect(await isTooWide(page)).toBe(false);
    await page.goto('/#/library');
    await expect(page.getByRole('listitem')).toHaveCount(1);
    expect(await isTooWide(page)).toBe(false);
  });

  test('a title goes above the buttons rather than breaking inside a word', async ({ page }) => {
    await addSong(page, chordSong({ title: 'Thunderclapping' }));
    const title = page.getByRole('heading', { name: 'Thunderclapping' });
    // One line of 34px text.
    expect((await title.boundingBox())!.height).toBeLessThan(45);
  });
});

test.describe('in Safari on an iPad', () => {
  // Safari on an iPad says it is a Mac, and only the touch screen gives it away.
  test.beforeEach(({ page }) =>
    page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' });
      Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 });
    }),
  );
  const tip = (page: Page) => page.getByRole('region', { name: 'Add this app to your home screen' });

  test('suggests the home screen before the first song, until Not now', async ({ page }) => {
    await page.goto('/');
    await expect(tip(page)).toContainText("Songs added here won't be there.");
    await expect(tryDemo(page)).toBeVisible();
    await tip(page).getByRole('button', { name: 'Not now' }).click();
    await expect(tip(page)).toHaveCount(0);
    await page.reload();
    await expect(tryDemo(page)).toBeVisible();
    await expect(tip(page)).toHaveCount(0);
  });

  test('says nothing during the demo, and to back up first once there are songs', async ({ page }) => {
    await openDemo(page);
    await expect(tip(page)).toHaveCount(0);
    await addSong(page, chordSong());
    await page.goto('/#/');
    await expect(tip(page)).toContainText("Your songs won't move across.");
    await tip(page).getByRole('link', { name: 'Back up' }).click();
    await expect(page.getByRole('heading', { name: 'Backup', level: 1 })).toBeVisible();
  });
});

test('a computer is not told about the home screen', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Win32' });
    Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 10 });
  });
  await page.goto('/');
  await expect(tryDemo(page)).toBeVisible();
  await expect(page.getByText('Add this app to your home screen')).toHaveCount(0);
});
