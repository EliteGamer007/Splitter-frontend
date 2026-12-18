/* global URL, localStorage, console, fetch, process */
const { chromium, expect } = require('@playwright/test'),
  { generateKeyPairSync } = require('crypto');
const [a, b, mod] = JSON.parse(require('fs').readFileSync(0, 'utf8'));
for (const url of [a, b]) expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
const home = 'http://127.0.0.1:3017/?page=';
async function main(browser) {
  async function open(url, token, keys, user) {
    const page = await browser.newPage();
    await page.route('**/*', (r) =>
      new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort(),
    );
    await page.addInitScript(
      ({ url, token, keys, user }) => {
        localStorage.setItem('jwt_token', token);
        localStorage.setItem('splitter_api_base', url + '/api/v1');
        localStorage.setItem('homepage-walkthrough-completed', 'true');
        if (keys)
          localStorage.setItem(
            'splitter:v2:' + encodeURIComponent(url) + ':' + user.id + ':keys',
            JSON.stringify(keys),
          );
      },
      { url, token, keys, user },
    );
    page.setDefaultTimeout(10000);
    return page;
  }
  const m = await open(a, mod);
  await m.goto(home + 'moderation');
  await m.getByText('No pending reports').waitFor();
  for (const [tab, text] of [
    ['AI Actions', 'No AI-actioned content'],
    ['Appeals', 'No appeals submitted yet'],
  ]) {
    await m.getByRole('button', { name: new RegExp(tab, 'i') }).click();
    await m.getByText(text).waitFor();
  }
  console.log('Browser moderation passed');
  async function reg(url, username, instance_domain) {
    const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const keys = {
      encryption_public_key: pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64'),
      encryption_private_key: pair.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    };
    const r = await fetch(url + '/api/v1/auth/register', {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        instance_domain,
        email: username + '@example.invalid',
        password: 'Test-Only-123!',
        encryption_public_key: keys.encryption_public_key,
      }),
    });
    expect(r.status).toBe(201);
    const { user, token } = await r.json();
    return { p: await open(url, token, keys, user), url, token };
  }
  const x = await reg(a, 'amber', 'alpha.test'),
    y = await reg(b, 'birch', 'bravo.test');
  const call = async (path, data) => {
    const r = await fetch(b + '/api/v1/' + path, {
      redirect: 'error',
      method: data ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + y.token },
      body: JSON.stringify(data),
    });
    if (!r.ok) throw Error(path + ' ' + r.status);
    return r.json();
  };
  await call('federation/follow', { handle: 'amber@alpha.test' });
  const remote = await call('users/did?did=' + encodeURIComponent(a + '/ap/users/amber'));
  expect(!!remote.id).toBeTruthy();
  await call('messages/conversation/' + remote.id, {});
  for (const [from, to, body] of [
    [y, x, 'hello alpha'],
    [x, y, 'hello bravo'],
  ]) {
    await from.p.goto(home + 'dm');
    const box = from.p.getByPlaceholder('Type an encrypted message...');
    await box.fill(body);
    const sent = from.p.waitForResponse(
      (r) => r.url().endsWith('/messages/send') && r.request().method() === 'POST',
    );
    await from.p.getByTitle('Send encrypted').click();
    const r = await sent;
    expect(r.status()).toBe(201);
    expect((await r.json()).federation_error).toBeFalsy();
    await to.p.goto(home + 'dm');
    await expect(to.p.locator('.message-content').filter({ hasText: body })).toHaveCount(1, {
      timeout: 10000,
    });
    console.log('Browser decrypted', body);
  }
}
(async () => {
  const browser = await chromium.launch({ channel: process.env.PEER_BROWSER_CHANNEL || undefined });
  try {
    await main(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.stack.slice(0, 670));
  process.exitCode = 1;
});
