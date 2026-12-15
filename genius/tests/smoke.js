// Run: serve the repo root on :8765 (python3 -m http.server 8765), then: node genius/tests/smoke.js
// Smoke test with an in-memory fake Supabase (the real host isn't reachable from here).
const { chromium } = require('playwright');
const fs = require('fs');
const SB = fs.readFileSync('process.env.SUPABASE_UMD || 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'');
const db = { genius_sites: [], genius_posts: [] };
const uid = '11111111-1111-1111-1111-111111111111';
let n = 0; const id = () => '00000000-0000-0000-0000-' + String(++n).padStart(12, '0');
function filt(rows, url) {
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'columns'].includes(k)) continue;
    const m = v.match(/^(eq|in)\.(.*)$/); if (!m) continue;
    if (m[1] === 'eq') rows = rows.filter(r => String(r[k]) === m[2]);
    else { const set = m[2].replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/"/g, '')); rows = rows.filter(r => set.includes(String(r[k]))); }
  }
  return rows;
}
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); const errs = [];
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ body: SB, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://hvhbygkgvxdpvwvclyns.supabase.co/**', async (r) => {
    const req = r.request(), url = new URL(req.url()), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H });
    if (url.pathname.startsWith('/auth/v1/')) {
      const user = { id: uid, email: 'test@example.com', aud: 'authenticated', role: 'authenticated' };
      return r.fulfill({ headers: H, body: JSON.stringify({ access_token: 'x.eyJleHAiOjk5OTk5OTk5OTl9.x', token_type: 'bearer', expires_in: 3600, expires_at: 9999999999, refresh_token: 'r', user }) });
    }
    const t = url.pathname.split('/').pop(); const m = req.method(); let rows = db[t];
    const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    const out = (x) => r.fulfill({ headers: H, body: JSON.stringify(single ? (x[0] ?? null) : x) });
    if (m === 'GET') return out(filt(rows, url));
    if (m === 'POST') { let body = JSON.parse(req.postData()); if (!Array.isArray(body)) body = [body];
      const now = new Date().toISOString();
      const made = body.map(x => ({ id: id(), user_id: uid, created_at: now, updated_at: now, published: false, published_at: null, excerpt: '', cover_url: '', ...x }));
      rows.push(...made); return out(made); }
    if (m === 'PATCH') { const p = JSON.parse(req.postData()); const hit = filt(rows, url); hit.forEach(x => { Object.assign(x, p); if (x.published && 'published_at' in x && !x.published_at) x.published_at = new Date().toISOString(); }); return out(hit); }
    if (m === 'DELETE') { const hit = filt(rows, url); db[t] = rows.filter(x => !hit.includes(x)); return out(hit); }
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const base = 'http://localhost:8765/genius/';
  await p.goto(base); await p.waitForSelector('.hero');
  await p.screenshot({ path: '/tmp/genius-1-landing.png' });
  await p.click('[data-start=resume]');
  await p.fill('input[name=email]', 'test@example.com'); await p.fill('input[name=password]', 'secret123'); await p.click('button[type=submit]');
  await p.waitForSelector('#create'); await p.click('#create');
  await p.waitForSelector('#pv'); await p.waitForTimeout(500);
  await p.fill('[data-path=name]', 'Tiffany Test'); await p.waitForTimeout(1200);
  const pvName = await p.frameLocator('#pv').locator('h1').first().textContent();
  console.log('preview name:', pvName, '| saved name:', db.genius_sites[0].data.name, '| title:', db.genius_sites[0].title);
  await p.click('summary:has-text("Experience")'); await p.click('[data-add=experience]'); console.log('jobs:', (await p.$$('.repeat')).length);
  await p.screenshot({ path: '/tmp/genius-2-editor.png' });
  await p.click('[data-tab=design]'); await p.click('[data-tpl=modern]'); await p.waitForTimeout(900); console.log('template:', db.genius_sites[0].template);
  await p.click('[data-tab=publish]'); await p.fill('#slugIn', 'tiffany-test'); await p.click('#slugSave'); await p.waitForTimeout(300);
  await p.click('.switch'); await p.waitForSelector('#liveA'); console.log('live:', db.genius_sites[0].published, await p.textContent('#liveA'));
  await p.screenshot({ path: '/tmp/genius-3-publish.png' });
  // blog
  await p.goto(base + '#/sites'); await p.waitForSelector('.card'); await p.click('.new-card [data-start=blog]'); await p.click('#create');
  await p.waitForSelector('.post-row'); console.log('posts:', db.genius_posts.length);
  await p.click('#newPost'); await p.waitForSelector('#pTitle'); await p.fill('#pTitle', 'Hello World'); await p.fill('#pBody', '## Hi\n\n**bold** <script>alert(1)</script>');
  await p.click('#postPub'); await p.waitForTimeout(1200);
  const post = db.genius_posts.find(x => x.title === 'Hello World'); console.log('post slug:', post.slug, 'published:', post.published);
  const pvH = await p.frameLocator('#pv').locator('.article h1').textContent(); console.log('blog preview post:', pvH, '| script tags in preview:', await p.frameLocator('#pv').locator('script').count());
  await p.screenshot({ path: '/tmp/genius-4-blog.png' });
  const blog = db.genius_sites.find(s => s.kind === 'blog'); blog.published = true;
  // public page (visitor)
  const v = await ctx.newPage(); v.on('pageerror', e => errs.push(e.message));
  await v.goto(base + 'site.html?s=tiffany-test'); await v.waitForSelector('.r-modern'); console.log('live resume title:', await v.title());
  await v.screenshot({ path: '/tmp/genius-5-live-resume.png' });
  await v.goto(base + 'site.html?s=' + blog.slug); await v.waitForSelector('.post-list'); console.log('live blog posts listed:', await v.locator('.post-list li').count());
  await v.click('.post-list a >> nth=0'); await v.waitForSelector('.article'); console.log('post url:', v.url().replace(base, ''));
  await v.goto(base + 'site.html?s=nope-nope'); await v.waitForSelector('.msg h1'); console.log('missing:', await v.textContent('.msg h1'));
  // mobile
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(200); await p.screenshot({ path: '/tmp/genius-6-mobile.png' });
  console.log('errors:', errs);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
