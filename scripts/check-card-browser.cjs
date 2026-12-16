// Run with a locally available Playwright installation (NODE_PATH is supported).
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const labels = {
  en: { title: 'What needs doing?', date: 'Start date', save: 'Save' },
  ru: { title: 'Что нужно сделать?', date: 'Дата появления', save: 'Сохранить' }
};

async function checkForm(page, width, language) {
  const text = labels[language];
  await page.setViewportSize({ width, height: 844 });
  const url = pathToFileURL(path.resolve(__dirname, '../tests/card-preview.html'));
  if (language !== 'en') url.searchParams.set('lang', language);
  await page.goto(url.href);
  const title = page.getByPlaceholder(text.title);
  const date = page.locator('input[type=date]').first();
  const save = page.getByRole('button', { name: text.save, exact: true });
  const close = page.locator('.tl-task-close');
  assert.equal(await close.isVisible(), width <= 650);
  if (width <= 650) {
    const heading = await page.locator('.tl-task-form > h2').boundingBox();
    const left = await close.boundingBox(), right = await save.boundingBox();
    assert.ok(left.x + left.width <= heading.x && heading.x + heading.width <= right.x);
    assert.ok(Math.abs(left.y - right.y) < 1 && right.x + right.width <= width);
    await page.setViewportSize({ width, height: 320 });
    const before = await save.boundingBox();
    const scrollTop = await page.locator('.tl-task-fields').evaluate(fields => {
      fields.scrollTop = fields.scrollHeight;
      return fields.scrollTop;
    });
    assert.ok(scrollTop > 0);
    assert.deepEqual(await save.boundingBox(), before);
    await page.setViewportSize({ width, height: 844 });
  }
  assert.equal(await date.isVisible(), false);
  await title.fill('Проверить форму');
  await page.getByText(text.date, { exact: true }).click();
  await date.fill('2027-02-01');
  await save.click();
  await page.getByRole('button', { name: 'Проверить форму', exact: true }).click();
  assert.equal(await date.isVisible(), true);
  assert.equal(await date.inputValue(), '2027-02-01');
  assert.equal(await title.inputValue(), 'Проверить форму');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (width <= 650) {
    const notes = page.locator('textarea').first();
    await notes.evaluate(node => { node.closest('details').open = true; });
    await notes.fill('Long note\n'.repeat(40));
    // Obsidian can report the iOS keyboard without a visualViewport resize.
    await page.evaluate(() => {
      document.body.classList.add('is-phone');
      const root = document.documentElement;
      root.style.setProperty('--safe-area-inset-top', '59px');
      root.style.setProperty('--keyboard-height', '380px');
    });
    await page.waitForFunction(() => {
      const note = document.querySelector('textarea').getBoundingClientRect();
      const fields = document.querySelector('.tl-task-fields').getBoundingClientRect();
      return note.top >= fields.top && note.bottom <= fields.bottom && fields.bottom <= innerHeight - 380;
    });
    assert.ok((await save.boundingBox()).y >= 59);
    await title.focus();
    await notes.focus();
    const box = await notes.boundingBox();
    assert.ok(box.y + box.height <= 844 - 380);
    // Simulate an overlay keyboard without shrinking the layout viewport.
    await page.evaluate(() => {
      Object.defineProperties(visualViewport, {
        height: { configurable: true, value: 320 },
        offsetTop: { configurable: true, value: 80 }
      });
      visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(() => {
      const rect = document.querySelector('textarea').getBoundingClientRect();
      const fields = document.querySelector('.tl-task-fields').getBoundingClientRect();
      return rect.top >= fields.top && rect.bottom <= fields.bottom && fields.bottom <= 400;
    });
    assert.ok((await save.boundingBox()).y >= 80);
    await page.evaluate(() => {
      document.documentElement.style.removeProperty('--keyboard-height');
      document.documentElement.style.removeProperty('--safe-area-inset-top');
      document.body.classList.remove('is-phone');
      delete visualViewport.height;
      delete visualViewport.offsetTop;
      visualViewport.dispatchEvent(new Event('resize'));
    });
    assert.equal(await page.locator('.tl-viewport-clipped').count(), 0);
  }
  await title.fill('Изменено');
  await save.click();
  await page.getByRole('button', { name: 'Изменено', exact: true }).waitFor();
  console.log(`PASS: creation, edit, date and viewport at ${width}px (${language})`);
}

(async () => {
  const browserOptions = process.env.CHROME_BIN
    ? { executablePath: process.env.CHROME_BIN }
    : { channel: 'chrome' };
  if (process.env.CHROME_SINGLE_PROCESS === '1') browserOptions.args = ['--single-process'];
  const browser = process.env.WEBKIT === '1' ? await webkit.launch() : await chromium.launch(browserOptions);
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    for (const language of ['en', 'ru']) {
      for (const width of [390, 1024]) await checkForm(page, width, language);
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
