import {test, expect} from '@playwright/test';

const author = {username:'alice', did:'did:splitter:alice-1234', display_name:'Alice Kim'};
const post = {
  id:'post-1', author_did:author.did, username:'alice', content:'<p>Sunrise ride? #Cycling</p>',
  visibility:'public', created_at:'2026-01-01T10:00:00Z', total_reply_count:1
};

test('the sample is offline and public links open real API views without credentials', async ({page})=>{
  const requests: string[] = [];
  await page.route('**/api/v1/**',async route=>{
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers().authorization).toBeUndefined();
    const path = new URL(request.url()).pathname.split('/api/v1')[1];
    requests.push(path);
    const fixture: Record<string,unknown> = {
      '/posts/public':[post,{...post,id:'private',visibility:'followers',content:'Restricted post'}],
      '/users/did': author,
      ['/posts/user/'+author.did]:[post],
      '/hashtags/tag/Cycling':{posts:[post]},
      '/posts/post-1':post,
      '/posts/post-1/replies':[{id:'reply',username:'bob',content:'See you there!'}],
    };
    return route.fulfill({json:fixture[path] ?? {},status:fixture[path] ? 200 : 404});
  });
  await page.goto('/');
  for (const name of ['Send post','Reply as Bob','Deliver again']) {
    await page.getByRole('button',{name}).click();
  }
  await expect(page.getByText('Count me in. Meet at the bridge?')).toHaveCount(1);
  await page.getByRole('button',{name:'Replay',exact:true}).click();
  expect(requests).toEqual([]);
  await page.getByRole('link',{name:'Explore public posts'}).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('link',{name:/@alice/}).click();
  await expect(page.getByText(author.display_name)).toBeVisible();
  await expect(page.getByText('Restricted post')).toHaveCount(0);
  await page.getByRole('button',{name:'#Cycling',exact:true}).click();
  await expect(page.getByRole('heading',{name:'#Cycling'})).toBeVisible();
  await page.getByRole('link',{name:'1 reply'}).click();
  await page.reload();
  await expect(page.getByText('See you there!')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goBack();
  await expect(page.getByRole('heading',{name:'#Cycling'})).toBeVisible();
  expect(requests).toContain('/posts/user/'+author.did);
});

test('public feed recovers from an unavailable server and a missing image', async ({page})=>{
  let ready = false;
  await page.route('**/api/v1/posts/public**',route=>ready ?
    route.fulfill({json:[{...post,avatar_url:'/uploads/missing.jpg',media:[{media_url:'/uploads/post.jpg'}]}]}) :
    route.fulfill({status:503,json:{}}));
  await page.route('**/uploads/**',route=>route.abort());
  await page.goto('/?page=explore');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Could not load');
  ready = true;
  await page.getByText('Try again').click();
  await expect(page.locator('article .avatar-fallback')).toHaveText('A');
  await expect(page.getByText('Attachment unavailable')).toBeVisible();
  await expect(page.getByText(/Sunrise ride/)).toBeVisible();
});

test('inbox contains a failed avatar, preserves older text and isolates drafts', async ({page,isMobile})=>{
  await page.addInitScript(()=>localStorage.setItem('jwt_token','fixture'));
  const threads = ['alice','bob'].map(id=>({
    id,participant_a_id:'me',participant_b_id:id,
    other_user:{id,username:id,avatar_url:'/uploads/missing.jpg'},
    last_message:{content:'Preview'}
  }));
  await page.route('**/uploads/**',route=>route.abort());
  await page.route('**/api/v1/**',route=>{
    const path = new URL(route.request().url()).pathname;
    const json = path.endsWith('/users/me') ? {id:'me',username:'me',encryption_public_key:'fixture-mismatch'}
      : path.endsWith('/messages/threads') ? {threads}
      : {messages:[{id:'msg',sender_id:'me',content:'Older text for '+path.split('/').pop(),created_at:post.created_at}]};
    return route.fulfill({json});
  });
  await page.goto('/?page=dm');
  await expect(page.getByText('Older text for alice')).toBeVisible();
  await expect(page.locator('.chat-avatar-image')).toHaveText('A');
  await expect(page.locator('.chat-avatar-image')).toHaveCSS('overflow','hidden');
  const input = page.locator('textarea.message-input');
  await input.fill('only for Alice');
  if(isMobile) await page.getByLabel('Back to inbox').click();
  const filter = page.getByRole('searchbox',{name:'Filter inbox'});
  await filter.fill('bob');
  await expect(page.locator('.dm-row')).toHaveCount(1);
  await filter.clear();
  await page.locator('.dm-row').filter({hasText:'@bob'}).click();
  await expect(page.getByText('Older text for bob')).toBeVisible();
  await expect(input).toHaveValue('');
  if(isMobile) await page.getByLabel('Back to inbox').click();
  await page.locator('.dm-row').filter({hasText:'@alice'}).click();
  await expect(input).toHaveValue('only for Alice');
  await expect(page.getByText('Image unavailable')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('top reply is lazy, public, bounded and opens its conversation', async ({page})=>{
  const calls: string[] = [];
  await page.route('**/api/v1/**',route=>{
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.split('/api/v1')[1];
    expect(req.headers().authorization).toBeUndefined();
    if(path === '/posts/public') return route.fulfill({json:[
      {...post,total_reply_count:2},
      ...Array.from({length:12},(_,i)=>({...post,id:'silent-'+i,total_reply_count:0})),
      {...post,id:'below'}
    ]});
    if(path.endsWith('/replies')){
      calls.push(path);
      if(path.includes('below')) return route.fulfill({status:404,json:{}});
      const replies = [
        {id:'first',username:'bob',content:'Meet by the bridge?',likes_count:7},
        {id:'second',username:'sam',content:'I will bring coffee',likes_count:3}
      ];
      return route.fulfill({json:replies.slice(0,Number(url.searchParams.get('limit')))});
    }
    return route.fulfill({json:post});
  });
  await page.goto('/?page=explore');
  const preview = page.getByRole('region',{name:'Top reply'});
  await expect(preview).toContainText('Meet by the bridge?');
  await expect(preview).toContainText('7');
  await expect(page.getByText('I will bring coffee')).toHaveCount(0);
  expect(calls).toEqual(['/posts/post-1/replies']);
  await page.getByRole('article').last().scrollIntoViewIfNeeded();
  await expect.poll(()=>calls.includes('/posts/below/replies')).toBe(true);
  await expect(page.getByRole('article').last().getByRole('link',{name:'1 reply'})).toBeVisible();
  await preview.getByRole('button',{name:'View all 2 replies'}).click();
  await expect(page.getByText('I will bring coffee')).toBeVisible();
  await expect(preview).toHaveCount(0);
});

test('the signed-in feed keeps the original wordmark and account photo',async ({page,isMobile})=>{
  await page.addInitScript(()=>localStorage.setItem('jwt_token','fixture'));
  await page.route('**/uploads/avatar.jpg',route=>route.fulfill({path:'public/placeholder-user.jpg',contentType:'image/jpeg'}));
  await page.route('**/api/v1/**',route=>{
    const path = new URL(route.request().url()).pathname;
    const json = path.endsWith('/users/me') ? {
      id:'me', username:'alex', display_name:'Alex Chen', avatar_url:'/uploads/avatar.jpg',
      instance_domain:'splitter-1'
    } : path.endsWith('/users/me/stats') ? {followers:42,following:36}
      : path.endsWith('/messages/threads') ? {threads:[]} : [];
    return route.fulfill({json});
  });
  await page.goto('/?page=home');
  await expect(page.locator('.feed-brand img')).toHaveAttribute('src','/logo.png');
  const photo=page.locator(isMobile?'.composer-header img.account-face':'img.feed-portrait');
  await expect(photo).toBeVisible();
  await expect.poll(()=>photo.evaluate(img=>img.clientWidth)).toBeGreaterThanOrEqual(isMobile?44:72);
  if (!isMobile) {
    const card=page.getByRole('region',{name:'Your profile'});
    await expect(card).toContainText('@alex@splitter-1');
    await expect(card).toContainText('42 Followers');
    await expect(card).toContainText('36 Following');
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('visitors can try a reply and change sample feeds without contacting a server',async ({page})=>{
  const calls:string[]=[];
  await page.route('**/api/v1/**',route=>{calls.push(route.request().url());return route.abort();});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.getByRole('button',{name:'Send post'}).click();
  const message = 'I can meet you at six!';
  const reply = page.getByRole('textbox',{name:/sample reply/i});
  await reply.fill(message);
  await reply.press('Enter');
  await expect(page.getByRole('button',{name:'Deliver again'})).toBeFocused();
  await page.getByRole('button',{name:'Deliver again'}).click();
  await expect(page.getByText(message)).toHaveCount(1);
  await page.getByRole('button',{name:'Previous step'}).click();
  await page.getByRole('button',{name:'Previous step'}).click();
  await expect(reply).toHaveValue(message);
  await page.getByRole('button',{name:/Step 4 of 4/}).click();
  await page.getByRole('button',{name:'Replay',exact:true}).click();
  await page.getByRole('button',{name:'Send post'}).click();
  await expect(reply).toHaveValue('');
  await page.getByRole('link',{name:'How it works'}).click();
  await expect(page.getByRole('region',{name:'How Splitter works'})).toBeInViewport();
  await expect(page.locator('.story-features article')).toHaveCount(6);
  const feeds = page.getByRole('group',{name:'Sample feeds'});
  await feeds.getByRole('button',{name:'Local'}).click();
  await expect(page.getByText(/bike repair stand/)).toBeVisible();
  await feeds.getByRole('button',{name:'Federated'}).click();
  await expect(page.getByText(/quieter route/)).toBeVisible();
  await expect(page.getByRole('heading',{name:'Join Splitter'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(calls).toEqual([]);
});
