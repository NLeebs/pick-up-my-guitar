import { expect, test } from '@playwright/test';
import { TUNINGS } from '../src/tab/tuning';
import { addSong, choosePack, chordSong, part, section } from './packs';

const LOW = '22222222-2222-4222-8222-222222222222';
const lowSong = () =>
  chordSong({
    id: LOW, title: 'Low Song', tuning: TUNINGS.find((t) => t.name === 'Drop D')!,
    sections: [section('riff', 'Riff')], playOrder: [part('riff', { chordPro: '[D]la', lengthBars: 2 })], learningOrder: ['riff'],
  });
const heading = (name: string) => ({ name, exact: true });

test('a session starts, asks to tune, moves on, and carries on after a reload', async ({ page }) => {
  await addSong(page, chordSong());
  await addSong(page, lowSong(), 'Yes');
  await page.goto('/#/');
  // The rusty song is the warm-up, then the focus song.
  await expect(page.getByRole('region', { name: 'First up' })).toContainText('Low Song');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', heading('Tune to Drop D'))).toBeVisible();
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await expect(page.getByRole('heading', heading('Riff'))).toBeVisible();
  await page.getByRole('button', { name: 'Clean' }).click();
  await expect(page.getByText('Clean. Up to 75%.')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', heading('Tune to Standard'))).toBeVisible();
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await expect(page.getByRole('heading', heading('Verse'))).toBeVisible();

  await page.goto('/#/');
  await page.reload();
  await page.getByRole('button', { name: 'Carry on' }).click();
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await expect(page.getByRole('heading', heading('Verse'))).toBeVisible();
  await page.getByRole('button', { name: 'Skip' }).click();
  // The same tuning, so it isn't asked again.
  await expect(page.getByRole('heading', heading('Chorus'))).toBeVisible();
  // Any sooner is taken for a double tap.
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', heading("That's today's practice"))).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveText(['Low Song, Riff']);
});

test('the play-through at the end can be skipped, and is then not recorded', async ({ page }) => {
  await addSong(page, chordSong());
  for (const name of ['Verse', 'Chorus']) await page.getByLabel(`State of ${name}`).selectOption('solid');
  // Shown once each is saved.
  await expect(page.getByText(/^Review /)).toHaveCount(2);
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', heading("That's today's practice"))).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(0);
});

test('says to take the capo off before tuning for the next song', async ({ page }) => {
  await addSong(page, chordSong());
  await addSong(page, { ...lowSong(), capo: 3 }, 'Yes');
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', heading('Tune to Drop D'))).toBeVisible();
  await expect(page.getByText('Take the capo off first.')).toHaveCount(0);
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', heading('Tune to Standard'))).toBeVisible();
  await expect(page.getByText('Take the capo off first.')).toBeVisible();
});

test('a song removed during a session takes its items with it', async ({ page }) => {
  await addSong(page, chordSong());
  await addSong(page, lowSong(), 'Yes');
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('heading', heading('Tune to Drop D'))).toBeVisible();
  await page.goto(`/#/song/${LOW}`);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Remove from this iPad' }).click();
  await expect(page.getByRole('heading', heading('Songs'))).toBeVisible();
  await page.goto('/#/session');
  await expect(page.getByRole('heading', heading('Tune to Standard'))).toBeVisible();
});

test('the next day starts a new session, even if the app was left open', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-29T20:00:00') });
  await addSong(page, chordSong());
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', heading('Chorus'))).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-30T08:00:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'First up' })).toContainText('Verse');
});

test('songs not yet asked about are left out, and Today says so', async ({ page }) => {
  await page.goto('/#/library');
  await choosePack(page, chordSong());
  await expect(page.getByRole('heading', { name: 'Have you played this before?' })).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByText('Have you played La La before?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Answer' }).click();
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await page.goto('/#/');
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
});

test('a double tap on Skip moves on by one', async ({ page }) => {
  await addSong(page, chordSong());
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await expect(page.getByRole('heading', heading('Verse'))).toBeVisible();
  // Inside the page, so the second tap comes as soon as the next item is there.
  await page.evaluate(async () => {
    const skip = () => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Skip')!.click();
    skip();
    while (document.querySelector('h1')!.textContent !== 'Chorus') await new Promise(requestAnimationFrame);
    skip();
  });
  await page.waitForTimeout(300);
  await expect(page.getByRole('heading', heading('Chorus'))).toBeVisible();
});

test('practice that runs past midnight is all listed at the end', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-29T23:50:00') });
  await addSong(page, chordSong());
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: "I'm in tune" }).click();
  await page.getByRole('button', { name: 'Nearly' }).click();
  await expect(page.getByText(/^Nearly\./)).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', heading('Chorus'))).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-30T00:05:00'));
  await page.getByRole('button', { name: 'Nearly' }).click();
  await expect(page.getByText(/^Nearly\./)).toBeVisible();
  await page.clock.runFor(1000);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('listitem')).toHaveText(['La La, Verse', 'La La, Chorus']);
});
