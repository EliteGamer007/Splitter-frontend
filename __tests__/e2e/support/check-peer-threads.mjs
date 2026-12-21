// Optional browser stage of the backend's TestSignedThread. Disposable
// sessions arrive on stdin and are never written to disk.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const peers = JSON.parse(readFileSync(0, 'utf8'));
const browser = await chromium.launch({ channel: process.env.PEER_BROWSER_CHANNEL || undefined });
try {
  assert.equal(peers.length, 2);
  for (const [index, [origin, session, postId]] of peers.entries()) {
    assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
    const viewport = index ? {width: 390, height: 844} : {width: 1280, height: 840};
    const context = await browser.newContext({viewport});
    const page = await context.newPage();
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
    });
    await page.addInitScript(({origin, session}) => {
      localStorage.setItem('jwt_token', session.Token);
      localStorage.setItem('user', JSON.stringify(session.User));
      localStorage.setItem('splitter_api_base', origin + '/api/v1');
      localStorage.setItem('splitter_instance', session.User.instance_domain);
      localStorage.setItem('homepage-walkthrough-completed', 'true');
    }, { origin, session });
    await page.goto('http://127.0.0.1:3017/?page=thread&postId=' + postId);
    for (const pass of ['open', 'reload']) {
      if (pass === 'reload') await page.reload();
      await page.getByText('Sunrise ride on Saturday?', {exact:true}).waitFor({timeout: 12000});
      await page.getByText('Count me in. Meet at the bridge?', {exact:true}).waitFor();
      assert.equal(await page.locator('.reply-item').count(), 1);
      assert.equal(await page.locator('.reply-author-name').textContent(), '@bobby');
      assert.equal(await page.locator('.replies-header').textContent(), '1 Reply');
      assert.equal(await page.locator('.thread-server').textContent(), new URL(peers[1-index][0]).host);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      console.log(session.User.username, viewport.width, pass, 'one reply, correct origin');
    }
    await context.close();
  }
} finally {
  await browser.close();
}
