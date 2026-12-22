import {test,expect} from '@playwright/test';
test('guest navigation, logo, URL refresh and back work without waking any backend',async({page})=>{
 const requests:string[]=[];
 await page.route('**/api/v1/**',route=>{requests.push(route.request().url());return route.fulfill({status:503,json:{error:'Fixture API asleep'}});});
 await page.goto('/');
 await expect(page.getByRole('heading',{name:/Welcome to Splitter/i})).toBeVisible();
 const logo=page.getByRole('button',{name:'Splitter home'}).locator('img');
 await expect(logo).toHaveAttribute('src','/logo.png');
 await expect.poll(()=>logo.evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
 await expect(page.getByRole('button',{name:/get started/i}).first()).toBeVisible();
 await page.getByRole('button',{name:/get started/i}).first().click();
 await expect(page).toHaveURL(/page=signup/);
 await expect(page.getByText('Select Your Server')).toBeVisible();
 await expect(page.getByText('splitter-2',{exact:true})).toHaveCount(0);
 await page.reload();await expect(page.getByText('Select Your Server')).toBeVisible();
 await page.goBack();
 await expect(page.getByRole('button',{name:/get started/i}).first()).toBeVisible();
 await page.getByAltText('Logo',{exact:true}).first().click();
 await expect(page.getByRole('button',{name:/get started/i}).first()).toBeVisible();
 expect(requests).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('unknown URL and unauthorized privileged deep links have useful states',async({page})=>{
 await page.goto('/?page=unknown');await expect(page.getByRole('heading',{name:'Page not found'})).toBeVisible();
 await page.goto('/?page=admin');await expect(page.getByRole('heading',{name:'Welcome Back'})).toBeVisible();
});

test('an expired session is distinct from a failed connection', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('jwt_token','expired-fixture'));
  await page.route('**/api/v1/**', route => route.fulfill({status:401,json:{error:'Expired session'}}));
  await page.goto('/?page=federation');
  await expect(page.getByRole('heading',{name:'Welcome Back'})).toBeVisible();
  await expect(page.getByText(/backend not connected|could not restore your session/i)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('jwt_token'))).toBeNull();
  await page.route('**/api/v1/**', route => route.fulfill({status:503,json:{error:'Unavailable'}}));
  await page.reload();
  await expect(page.getByText(/could not restore your session/i)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('jwt_token'))).toBe('expired-fixture');
});
