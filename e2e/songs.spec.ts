import { expect, test } from '@playwright/test';
import { addSong, choosePack, chordSong, part, section } from './packs';

test('a new song is asked about, becomes the focus song, and is still there after a reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Add your first song' })).toBeVisible();
  await choosePack(page, chordSong());
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(page.getByLabel('State of Verse')).toHaveValue('rusty');
  await expect(page.getByRole('button', { name: 'This is your focus song' })).toBeVisible();
  await page.goto('/#/library');
  await page.reload();
  await expect(page.getByText('0 of 2 solid')).toBeVisible();
});

test('replacing a song keeps its history and changes made on the iPad', async ({ page }) => {
  await addSong(page, chordSong());
  await page.getByLabel('State of Verse').selectOption('solid');
  await page.getByLabel('Preset').fill('Crunch');
  await page.goto('/#/library');

  page.once('dialog', (dialog) => dialog.dismiss());
  await choosePack(page, chordSong({ title: 'Other' }));
  await expect(page.getByText('Nothing was changed.')).toBeVisible();

  page.once('dialog', (dialog) => dialog.accept());
  const bridge = section('bridge', 'Bridge');
  const song = chordSong();
  await choosePack(page, chordSong({
    title: 'La La Again',
    sections: [...song.sections, bridge],
    playOrder: [...song.playOrder, part('bridge', { chordPro: '[C]la' })],
    learningOrder: ['verse', 'chorus', 'bridge'],
  }));
  await expect(page.getByRole('heading', { name: 'La La Again' })).toBeVisible();
  await expect(page.getByLabel('State of Verse')).toHaveValue('solid');
  await expect(page.getByLabel('State of Bridge')).toHaveValue('new');
  await expect(page.getByLabel('Preset')).toHaveValue('Crunch');
});

test('a file that is not a pack changes nothing', async ({ page }) => {
  await page.goto('/#/library');
  await page.getByLabel('Song pack', { exact: true }).setInputFiles({ name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('no') });
  await expect(page.getByText("This file isn't a song pack, or it's damaged. Nothing was changed.")).toBeVisible();
  await expect(page.getByText('No songs yet.')).toBeVisible();
});

test('a backup brings history back after the site is cleared', async ({ page, context }) => {
  await addSong(page, chordSong());
  await page.getByRole('link', { name: /^Verse/ }).click();
  await page.getByRole('button', { name: 'Clean' }).click();
  await expect(page.getByText('Clean. Up to 65%.')).toBeVisible();
  await page.goto('/#/backup');
  // Share sheets can't be used in a test, and some computers never finish a test browser's downloads.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    const create = URL.createObjectURL;
    URL.createObjectURL = (file) => {
      if (file instanceof File) void file.text().then((text) => (document.body.dataset.backup = text));
      return create(file);
    };
  });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up' }).click();
  expect((await download).suggestedFilename()).toMatch(/^guitar-practice-\d{4}-\d\d-\d\d\.json$/);
  await expect(page.getByText(/^Last backup:/)).toBeVisible();
  const backup = await page.evaluate(() => document.body.dataset.backup!);

  const fresh = await context.browser()!.newContext({ baseURL: 'http://localhost:4390', serviceWorkers: 'block' });
  const other = await fresh.newPage();
  await other.goto('/#/backup');
  other.once('dialog', (dialog) => dialog.accept());
  await other.getByLabel('Backup file').setInputFiles({
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup),
  });
  await expect(other.getByText(/^Restored the backup/)).toBeVisible();
  await other.goto('/#/library');
  await choosePack(other, chordSong());
  // Known already, so it isn't asked about again.
  await expect(other.getByText('65% speed')).toBeVisible();
  await fresh.close();
});

test('a link to a song that is gone says so', async ({ page }) => {
  await page.goto('/#/song/nope');
  await expect(page.getByRole('heading', { name: "That isn't here" })).toBeVisible();
});

test('says what to do when a window with an older version holds up the update', async ({ page, context }) => {
  const old = await context.newPage();
  // A page of the site that doesn't open the songs itself.
  await old.goto('/icons/icon-192.png');
  await old.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('pick-up-my-guitar', 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore('songs', { keyPath: 'id' });
          request.result.createObjectStore('files');
        };
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      }),
  );
  await page.goto('/#/');
  await expect(page.getByRole('alert')).toContainText('Close');
  await old.close();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a backup that could not be shared is not reported as made', async ({ page }) => {
  await addSong(page, chordSong());
  await page.goto('/#/backup');
  await page.evaluate(() => {
    const refuse = () => Promise.reject(new DOMException('', 'NotAllowedError'));
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: refuse, configurable: true });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  });
  await page.getByRole('button', { name: 'Back up' }).click();
  await expect(page.getByText("The backup couldn't be saved. Try again.")).toBeVisible();
  await expect(page.getByText('No backup yet')).toBeVisible();
});

test('a new song becomes the focus when the restored one is not on this iPad', async ({ page }) => {
  await page.goto('/#/backup');
  page.once('dialog', (dialog) => dialog.accept());
  const backup = {
    app: 'pick-up-my-guitar', backupVersion: 1, madeOn: '2026-12-01', records: [],
    settings: { focusSongId: 'not-here', minutes: 20, clickVolume: 25, countIn: true, metronome: false },
  };
  await page.getByLabel('Backup file').setInputFiles({
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByText(/^Restored the backup/)).toBeVisible();
  await addSong(page, chordSong());
  await expect(page.getByRole('button', { name: 'This is your focus song' })).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});
