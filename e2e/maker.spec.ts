import { expect, test, type Page } from '@playwright/test';
import { choosePack } from './packs';
import { readPack, writePack, type Pack } from '../src/pack/packFile';

const choosePackInMaker = (page: Page, pack: Pack) =>
  page
    .locator('header.top input[type=file]')
    .setInputFiles({ name: 'Made Up.zip', mimeType: 'application/zip', buffer: Buffer.from(writePack(pack)) });

test('a chord shape made in the maker is the one shown when practicing', async ({ page }) => {
  await page.goto('/#/maker');
  await page.locator('textarea').first().fill('{title: Made Up}\n{start_of_verse: Verse}\n[G]la la [Gm13]la\n{end_of_verse}');
  await page.getByRole('button', { name: 'Add these chords' }).click();
  await page.getByText('Chord shapes (1 without a fingering)').click();
  for (const [i, fret] of ['3', 'x', '3', '3', '5', 'x'].entries()) {
    await page.getByLabel(/^Gm13, /).nth(i).fill(fret);
  }
  await expect(page.getByText('Chord shapes', { exact: true })).toBeVisible();
  await page.locator('#maker-title').fill('Made Up');
  await page.locator('#maker-tuning').selectOption('Standard');
  // Some computers never finish a test browser's downloads, so the file is read as it is made.
  await page.evaluate(() => {
    const create = URL.createObjectURL;
    URL.createObjectURL = (file) => {
      if (file instanceof Blob) void file.arrayBuffer().then((b) => (document.body.dataset.pack = [...new Uint8Array(b)].join()));
      return create(file);
    };
  });
  await page.getByRole('button', { name: /^Export/ }).first().click();
  const bytes = await page.waitForFunction(() => document.body.dataset.pack);
  const result = readPack(Uint8Array.from((await bytes.jsonValue())!.split(','), Number));
  if (!result.ok) throw new Error(result.message);

  // Going back to the exported pack also brings back what is in the boxes.
  const lowest = page.getByLabel(/^Gm13, /).first();
  await lowest.fill('5');
  page.once('dialog', (dialog) => dialog.accept());
  await choosePackInMaker(page, result.pack);
  await page.getByText('Chord shapes', { exact: true }).click();
  await expect(lowest).toHaveValue('3');

  await page.goto('/#/library');
  await choosePack(page, result.pack);
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Gm13: 3 x 3 3 5 x' })).toBeVisible();
});
