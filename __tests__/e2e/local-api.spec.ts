import { test, expect as check, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const expect = check.configure({timeout: 10_000});
const api = 'http://127.0.0.1:18000/api/v1';
const web = 'http://127.0.0.1:3017';
const composer = 'Share your thoughts with the federated network...';
const localOrigins = new Set([web, new URL(api).origin]);

// Each participant gets a new browser profile. Only the UI can supply a token or key.
async function prepare(page: Page, errors: string[]) {
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route =>
    localOrigins.has(new URL(route.request().url()).origin) ? route.continue() : route.abort()
  );
  await page.addInitScript(() => localStorage.setItem('homepage-walkthrough-completed', 'true'));
}

async function register(page: Page, name: string) {
  const username = name + '_' + randomUUID().slice(0, 8);
  const password = 'Test!' + randomUUID();
  await page.goto(web + '/?page=signup');
  await page.getByRole('button', {name: /Continue with splitter-1/}).click();
  await page.locator('[name=username]').fill(username);
  await page.locator('[name=email]').fill(username + '@example.invalid');
  await page.locator('[name=password]').fill(password);
  await page.locator('[name=confirmPassword]').fill(password);
  await page.getByRole('button', {name: /Next/}).click();
  await expect(page.getByRole('button', {name: 'Download Recovery File'})).toBeVisible();
  await page.getByRole('button', {name: /Next/}).click();
  await page.getByLabel('Display Name:').fill(username);

  const registered = page.waitForResponse(api + '/auth/register');
  await page.getByRole('button', {name: /Create Account/}).click();
  const response = await registered;
  expect(response.status()).toBe(201);
  const {user} = await response.json();
  expect(user.encryption_public_key).toBeTruthy();
  await page.waitForURL(/page=login/);
  await signIn(page, username, password);
  return {id: user.id, username, password, did: user.did};
}

async function signIn(page: Page, username: string, password: string) {
  await page.getByLabel(/^Username:/).fill(username);
  await page.getByLabel(/^Password:/).fill(password);
  const login = page.waitForResponse(api + '/auth/login');
  await page.getByRole('button', {name: 'Sign In', exact: true}).click();
  expect((await login).status()).toBe(200);
  await expect(page.getByPlaceholder(composer)).toBeVisible();
}

async function sendEncrypted(page: Page, text: string) {
  await page.getByPlaceholder('Type an encrypted message...').fill(text);
  const sent = page.waitForResponse(r => r.url() === api + '/messages/send' && r.request().method() === 'POST');
  await page.getByTitle('Send encrypted').click();
  const response = await sent;
  expect(response.status()).toBe(201);
  const wire = response.request().postDataJSON();
  expect(wire.content).toBe('');
  expect(wire.ciphertext).toBeTruthy();
  expect(JSON.stringify(wire)).not.toContain(text);
  expect((await response.json()).message.content).toBe('');
  await expect(page.locator('.sent .message-content').filter({hasText: text})).toBeVisible();
}

async function exportKeys(page: Page, passphrase: string) {
  await page.goto(web + '/?page=security');
  page.once('dialog', dialog => dialog.accept(passphrase));
  const pending = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Export Recovery File'}).click();
  const download = await pending;
  const buffer = await readFile(await download.path());
  const envelope = JSON.parse(buffer.toString('utf8'));
  expect(envelope.encrypted).toBe(true);
  expect(envelope.ciphertext).toBeTruthy();
  expect(buffer.toString('utf8')).not.toContain('private_key');
  return {name: 'recovery.json', mimeType: 'application/json', buffer};
}

async function checkMobile(page: Page) {
  const shot = await page.screenshot({fullPage: true, scale: 'css'});
  expect(shot.readUInt32BE(16)).toBe(page.viewportSize()!.width);
  const replay = page.getByTitle('Replay walkthrough');
  const nav = page.locator('.mobile-bottom-nav');
  if (await replay.isVisible()) {
    const box = (await replay.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual((await nav.boundingBox())!.y);
  }
  await page.getByRole('button', {name: 'Toggle color theme'}).click();
  await expect(page.locator('.composer-textarea')).toHaveCSS('background-color', 'rgb(252, 242, 236)');
}

test.use({trace: 'off', serviceWorkers: 'block'});

test.describe('Disposable API', () => {
  test.skip(process.env.LOCAL_API_E2E !== '1', 'Requires a local disposable Splitter API');

  test('register, post, approve a follower, exchange encrypted DMs and recover on a new device',
    async ({page, browser, isMobile, request}) => {
      test.setTimeout(150_000);
      const status = await request.get(api + '/status', {maxRedirects: 0});
      expect(status.status()).toBe(200);
      expect(await status.json()).toMatchObject({instance: 'splitter-1', federation_enabled: false});
      const errors: string[] = [];
      const recipient = await browser.newContext({viewport: page.viewportSize()!, serviceWorkers: 'block'});
      const bob = await recipient.newPage();
      await prepare(page, errors);
      await prepare(bob, errors);
      const alice = await test.step('Register Alice and sign in', () => register(page, 'alice'));
      const peer = await test.step('Register Bob independently and sign in', () => register(bob, 'bob'));

      await test.step('Publish, like and read a reply after a reload', async () => {
        const content = 'Group ride ' + randomUUID();
        await page.getByPlaceholder(composer).fill(content);
        const created = page.waitForResponse(r => r.url() === api + '/posts' && r.request().method() === 'POST');
        await page.getByRole('button', {name: 'Post', exact: true}).click();
        const response = await created;
        expect(response.status()).toBe(201);
        const post = await response.json();
        const card = page.getByRole('article').filter({hasText: content});
        await card.getByTitle('Like this post').click();
        await expect(card.getByTitle('Unlike')).toBeVisible();
        if (isMobile) await checkMobile(page);
        await page.goto(web + '/?page=thread&postId=' + (post.id || post.post.id));
        await expect(page.getByText(content, {exact: true})).toBeVisible();
        await page.locator('textarea.reply-textarea').fill('Meet at six?');
        await page.getByRole('button', {name: 'Reply', exact: true}).click();
        await expect(page.getByText('Meet at six?', {exact: true})).toBeVisible();
        await page.reload();
        await expect(page.getByText('Meet at six?', {exact: true})).toBeVisible();
        await page.goto(web + '/?page=home&tab=local');
        await expect(card.locator('.top-reply')).toContainText('Meet at six?');
        await card.getByRole('button', {name: 'Open conversation'}).click();
        await expect(page.locator('.reply-body').filter({hasText: 'Meet at six?'})).toBeVisible();
      });

      await test.step('Bob locks the account and accepts Alice’s request', async () => {
        await bob.goto(web + '/?page=security');
        await bob.getByRole('button', {name: 'Open', exact: true}).click();
        const saved = bob.waitForResponse(r => r.url() === api + '/users/me' && r.request().method() === 'PUT');
        await bob.getByRole('button', {name: 'Save Privacy Settings'}).click();
        expect((await saved).ok()).toBe(true);
        await page.goto(web + '/?page=profile&userId=' + peer.id);
        await page.getByRole('button', {name: 'Follow', exact: true}).click();
        await expect(page.getByRole('button', {name: 'Request pending', exact: true})).toBeVisible();
        await bob.goto(web + '/?page=profile');
        await expect(bob.getByRole('heading', {name: 'Follow requests'})).toBeVisible();
        await bob.getByRole('button', {name: 'Accept', exact: true}).click();
        await expect(bob.getByText('No pending requests')).toBeVisible();
      });

      const ping = 'Meet at the bridge ' + randomUUID();
      const reply = 'I will bring coffee ' + randomUUID();
      await test.step('Read both encrypted messages on the receiving devices', async () => {
        await page.getByRole('button', {name: 'Message', exact: true}).click();
        await expect(page.locator('.dm-peer h2')).toContainText(peer.username);
        await sendEncrypted(page, ping);
        await bob.goto(web + '/?page=dm');
        await expect(bob.locator('.dm-peer h2')).toContainText(alice.username);
        await expect(bob.locator('.received .message-content')).toHaveText(ping);
        await sendEncrypted(bob, reply);
        await page.reload();
        await expect(page.locator('.received .message-content')).toHaveText(reply);
      });

      await test.step('A password alone cannot reveal Bob’s old messages', async () => {
        const blank = await browser.newContext({viewport: page.viewportSize()!, serviceWorkers: 'block'});
        const device = await blank.newPage();
        await prepare(device, errors);
        await device.goto(web + '/?page=login');
        await signIn(device, peer.username, peer.password);
        await device.goto(web + '/?page=dm');
        await expect(device.getByRole('button', {name: 'Recover keys'})).toBeVisible();
        await expect(device.locator('.message-content')).toHaveText([/key needed/i, /key needed/i]);
        await expect(device.getByText(ping)).toHaveCount(0);
        await expect(device.getByText(reply)).toHaveCount(0);
        await blank.close();
      });

      await test.step('Restore Bob from an encrypted export in a clean browser', async () => {
        const passphrase = randomUUID();
        const file = await exportKeys(bob, passphrase);
        await recipient.close();
        const replacement = await browser.newContext({viewport: page.viewportSize()!, serviceWorkers: 'block'});
        const fresh = await replacement.newPage();
        await prepare(fresh, errors);
        await fresh.goto(web + '/?page=login');
        await fresh.getByRole('button', {name: 'DID Challenge'}).click();
        await expect(fresh.getByLabel('Your DID:')).toHaveValue('');
        const input = fresh.locator('input[type=file]');
        fresh.once('dialog', dialog => dialog.accept('incorrect passphrase'));
        await input.setInputFiles({...file, name: 'wrong-passphrase.json'});
        await expect(fresh.getByRole('alert').filter({hasText: 'Failed to import recovery file'})).toBeVisible();
        await expect(fresh.getByRole('button', {name: 'Request Challenge'})).toBeDisabled();
        fresh.once('dialog', dialog => dialog.accept(passphrase));
        await input.setInputFiles(file);
        await expect(fresh.getByLabel('Your DID:')).toHaveValue(peer.did);
        await fresh.getByRole('button', {name: 'Request Challenge'}).click();
        const verification = fresh.waitForResponse(api + '/auth/verify');
        await fresh.getByRole('button', {name: 'Sign Challenge with Private Key'}).click();
        expect((await verification).status()).toBe(200);
        await expect(fresh.getByPlaceholder(composer)).toBeVisible();
        await fresh.goto(web + '/?page=dm');
        await expect(fresh.locator('.received .message-content')).toHaveText(ping);
        await expect(fresh.locator('.sent .message-content')).toHaveText(reply);
        await replacement.close();
      });

      for (const target of ['profile','security','trending','hashtag&hashtag=qa','federation','moderation','admin','instances']) {
        await page.goto(web + '/?page=' + target);
        await expect(page.locator('h1,h2').first()).toBeVisible();
        if (target === 'moderation' || target === 'admin') await expect(page.getByText('Permission required')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), target).toBe(true);
      }
      expect(errors).toEqual([]);
    });
});
