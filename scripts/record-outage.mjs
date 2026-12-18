/** Record the public illustration from a running localhost build, without account data. */
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const size = { width:1280, height:720 };
const browser = await chromium.launch({ channel:process.env.PLAYWRIGHT_CHANNEL || undefined });
try {
  await mkdir('.cache', { recursive:true });
  const path = '.cache/splitter-outage.webm';
  const page = await browser.newPage({ viewport:size, reducedMotion:'no-preference' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === 'http://127.0.0.1:3038' && !url.pathname.startsWith('/api/')
      ? route.continue() : route.abort();
  });
  await page.goto('http://127.0.0.1:3038/outage');
  await page.locator('[data-theme=dark]').waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, image => image.decode()));
    await Promise.all(document.getAnimations().map(animation => animation.finished));
  });
  await page.screencast.start({ path, size });
  await page.getByRole('button', { name:'Play', exact:true }).click();
  await page.mouse.move(3, 3);
  await page.getByRole('button', { name:'Replay', exact:true }).waitFor({ timeout:90000 });
  await page.waitForTimeout(650); // Hold the last frame briefly before the recording cuts.
  await page.screencast.stop();
  console.log('Saved', path);
} finally {
  await browser.close();
}
