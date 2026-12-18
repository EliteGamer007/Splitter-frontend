import { expect, test } from '@playwright/test';

test('the offline outage walkthrough can pause, seek through retries and replay', async ({page}) => {
  const calls: string[] = [];
  await page.route('**/api/v1/**', route => {
    calls.push(route.request().url());
    return route.abort();
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.getByRole('link', {name:/What if a server goes offline/}).click();
  await expect(page.getByText('Offline illustration')).toBeVisible();
  const button = (name: string) => page.getByRole('button', {name, exact:true});
  const scrubber = page.getByRole('slider', {name:'Playback position'});
  await expect(button('Previous scene')).toBeDisabled();
  await button('Play').click();
  await expect(scrubber).toHaveValue(/[1-9]/);
  await button('Pause').click();
  await button('Next scene').click();
  await expect(page.getByText('Missing', {exact:true})).toBeVisible();
  await button('Next scene').click();
  await expect(page.getByText('Saved together')).toBeVisible();
  await button('Play').click();
  await scrubber.fill('24');
  await expect(button('Play')).toBeVisible();
  await expect(page.getByText(/HTTP 503/)).toBeVisible();
  await scrubber.fill('56');
  await expect(page.getByText('Count me in. Meet at the bridge?', {exact:true})).toHaveCount(1);
  await expect(page.getByText(/Duplicate acknowledged/)).toBeVisible();
  await scrubber.fill('71');
  await button('Play').click();
  await expect(button('Replay')).toBeVisible();
  await expect(button('Next scene')).toBeDisabled();
  await button('Replay').click();
  await button('Pause').click();
  await expect(page.getByRole('heading', {name:/survive a crash/})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(calls).toEqual([]);
});
