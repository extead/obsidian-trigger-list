// Run with a locally available Playwright installation (NODE_PATH is supported).
const { chromium } = require('playwright');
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
  const browser = await chromium.launch(browserOptions);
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
