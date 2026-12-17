// Run: serve the repo root on :8765 (python3 -m http.server 8765), then: node genius/tests/smoke.js
// Smoke test with an in-memory fake Supabase (the real host isn't reachable from here).
const { chromium } = require('playwright');
const fs = require('fs');
const SB = fs.readFileSync(process.env.SUPABASE_UMD || 'node_modules/@supabase/supabase-js/dist/umd/supabase.js');
const db = { genius_sites: [], genius_posts: [], genius_versions: [], genius_comments: [], genius_private: [], genius_members: [], genius_subscribers: [], site_feedback: [], feedback_admins: [] };
const store = [];
const uid = '11111111-1111-1111-1111-111111111111';
let n = 0; const id = () => '00000000-0000-0000-0000-' + String(++n).padStart(12, '0');
function filt(rows, url) {
  for (const [k, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'columns'].includes(k)) continue;
    const m = v.match(/^(eq|in|neq)\.(.*)$/); if (!m) continue;
    if (m[1] === 'eq') rows = rows.filter(r => String(r[k]) === m[2]);
    else if (m[1] === 'neq') rows = rows.filter(r => String(r[k]) !== m[2]);
    else { const set = m[2].replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/"/g, '')); rows = rows.filter(r => set.includes(String(r[k]))); }
  }
  return rows;
}
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); const errs = [];
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ body: SB, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' } }));
  if (!process.env.REAL_FONTS) await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await ctx.route('https://hvhbygkgvxdpvwvclyns.supabase.co/**', async (r) => {
    const req = r.request(), url = new URL(req.url()), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H });
    if (url.pathname.startsWith('/auth/v1/')) {
      const user = { id: uid, email: 'test@example.com', aud: 'authenticated', role: 'authenticated' };
      return r.fulfill({ headers: H, body: JSON.stringify({ access_token: 'x.eyJleHAiOjk5OTk5OTk5OTl9.x', token_type: 'bearer', expires_in: 3600, expires_at: 9999999999, refresh_token: 'r', user }) });
    }
    if (url.pathname.startsWith('/storage/v1/')) {
      const sp = url.pathname.replace('/storage/v1/object/', '');
      if (sp.startsWith('public/genius-media/')) return r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync('/tmp/genius-1-landing.png') });
      if (sp.startsWith('list/genius-media')) return r.fulfill({ headers: H, body: JSON.stringify(store.slice().reverse().map(x => ({ name: x.path.split('/').slice(1).join('/'), id: x.path, metadata: { size: x.size } }))) });
      if (req.method() === 'POST' && sp.startsWith('genius-media/')) { const path = decodeURIComponent(sp.slice('genius-media/'.length)); store.push({ path, size: (req.postDataBuffer() || []).length }); return r.fulfill({ headers: H, body: JSON.stringify({ Key: 'genius-media/' + path, Id: path }) }); }
      if (req.method() === 'DELETE') { const pre = JSON.parse(req.postData()).prefixes; for (const x of pre) { const i = store.findIndex(s => s.path === x); if (i >= 0) store.splice(i, 1); } return r.fulfill({ headers: H, body: '[]' }); }
    }
    const t = url.pathname.split('/').pop(); const m = req.method(); let rows = db[t];
    const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    const out = (x) => r.fulfill({ headers: H, body: JSON.stringify(single ? (x[0] ?? null) : x) });
    if (m === 'GET') { let got = filt(rows, url); if ((url.searchParams.get('order') || '').endsWith('.desc')) got = got.slice().reverse(); return out(got); }
    if (m === 'POST' && t === 'genius_subscribers') { const x = JSON.parse(req.postData());
      if (rows.some(y => y.site_id === x.site_id && y.email === x.email)) return r.fulfill({ status: 409, headers: H, body: JSON.stringify({ code: '23505', message: 'duplicate key' }) });
      rows.push({ ...x, created_at: new Date().toISOString() }); return r.fulfill({ status: 201, headers: H, body: '' }); }
    if (m === 'POST' && t === 'genius_private') { let body = JSON.parse(req.postData()); if (!Array.isArray(body)) body = [body];
      for (const x of body) { const hit = rows.find(y => y.site_id === x.site_id); if (hit) Object.assign(hit, x); else rows.push({ user_id: uid, ...x }); } return out(body); }
    if (m === 'POST') { let body = JSON.parse(req.postData()); if (!Array.isArray(body)) body = [body];
      const now = new Date().toISOString();
      const made = body.map(x => ({ id: id(), user_id: uid, created_at: now, updated_at: now, published: false, published_at: null, excerpt: '', cover_url: '', ...x }));
      rows.push(...made); return out(made); }
    if (m === 'PATCH') { const p = JSON.parse(req.postData()); const hit = filt(rows, url); hit.forEach(x => { Object.assign(x, p); if (x.published && 'published_at' in x && !x.published_at) x.published_at = new Date().toISOString(); }); return out(hit); }
    if (m === 'DELETE') { const hit = filt(rows, url); db[t] = rows.filter(x => !hit.includes(x)); return out(hit); }
  });
  // (Playwright's own helper scripts are blocked inside the script-free preview; that message is expected.)
  await ctx.addInitScript(() => { try { localStorage.setItem('genius.tour', 'done'); } catch (e) {} });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1])); p.on('console', m => m.type() === 'error' && !/fonts|ERR_|Blocked script execution in 'about:srcdoc'/.test(m.text()) && errs.push(m.text()));
  await p.setViewportSize({ width: 1440, height: 900 });
  const base = 'http://localhost:8765/genius/';
  const pv = () => p.frameLocator('#pv');
  const site = () => db.genius_sites[db.genius_sites.length - 1];
  await p.goto(base); await p.waitForSelector('.hero'); await p.waitForSelector('#navIn'); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/genius-0-hero.png' });
  console.log('landing templates:', await p.locator('.gallery .tpl').count());
  await p.click('[data-gal=lr] [data-gocc="Tech & IT"]'); console.log('tech filter visible:', await p.locator('[data-galgrid=lr] .tpl:not([hidden])').count());
  await p.screenshot({ path: '/tmp/genius-1-landing.png' });
  await p.click('[data-start=resume]');
  await p.waitForSelector('[data-wm=template]'); console.log('resume start screen:', await p.locator('.modal h2').textContent(), '| options:', await p.locator('[data-wm]').count());
  await p.click('[data-wm=template]');
  await p.waitForSelector('.modal.wizard [data-wo]'); console.log('guided start opened before any sign-up, at step 2 of 3:', await p.locator('.wz-dots i.on').count() === 2, await p.locator('.wz-dots i').count() === 3);
  await p.click('[data-wo="Job hunting"]'); await p.fill('#wzName', 'Tiffany Test'); await p.click('[data-wv="sunset"]'); await p.fill('#wzSub', 'Product Designer');
  console.log('name kept after picking colors:', await p.inputValue('#wzName')); await p.click('#wzMake');
  await p.waitForSelector('input[name=password]'); console.log('account asked last:', await p.locator('.modal h2').last().textContent());
  await p.fill('input[name=email]', 'test@example.com'); await p.fill('input[name=password]', 'secret123'); await p.click('button[type=submit]');
  await p.waitForSelector('#pv', { timeout: 60000 }); await p.waitForTimeout(500);
  await p.waitForTimeout(1200); console.log('opens on the page:', await p.locator('.ed-hint').count(), '| add-text spots:', await pv().locator('.g-ed-add').count());
  await pv().locator('.g-ed-add').first().click(); await p.waitForTimeout(1200); await p.keyboard.type('Awards'); await pv().locator('body').click({ position: { x: 5, y: 5 } }); await p.waitForTimeout(900);
  { const c = (site().data.custom || [])[0] || {}; console.log('added text:', c.title, '|', c.body, '| order has it:', (site().data.order || []).includes('c:' + c.id)); }
  await p.screenshot({ path: '/tmp/genius-direct-edit.png' });
  console.log('guided result:', site().template, JSON.stringify(site().data.style), '| name', site().data.name, '| simple rail tools:', await p.locator('.st-rail [data-tab]').count());
  console.log('no emoji or raw icon code in editor UI:', !/[\u{1F300}-\u{1FAFF}]|\$\{ic/u.test(await p.innerHTML('#app').then(h => h.replace(/<iframe[\s\S]*?<\/iframe>/g, ''))));
  { await p.click('#tourBtn'); await p.waitForSelector('.modal.helper'); console.log('helper next:', await p.locator('.hp-list li').count(), '|', (await p.locator('.hp-list li b').first().textContent()).slice(0, 40));
    await p.click('[data-hp=page]'); console.log('helper page items:', await p.locator('.hp-list li').count());
    await p.click('[data-hp=stuck]'); await p.fill('#hpQ', 'phone'); console.log('stuck search shows:', await p.locator('.hp-q:not([hidden])').count(), '| opened:', await p.locator('.hp-q[open] summary').textContent());
    await p.click('[data-hp=tools]'); await p.click('#hpTour'); await p.waitForSelector('.tour-card'); const steps = [];
    for (let i = 0; i < 12 && await p.locator('.tour').count(); i++) { steps.push(await p.locator('.tour-card h3').textContent()); await p.click('[data-tour=next]'); await p.waitForTimeout(80); }
    console.log('tour steps:', steps.length, '|', steps[0], '->', steps[steps.length - 1], '| closed:', !(await p.locator('.tour').count()));
    await p.click('#tourBtn'); await p.click('[data-hp=tools]'); await p.click('#hpTour'); await p.keyboard.press('Escape'); console.log('tour escape closes:', !(await p.locator('.tour').count())); }
  await p.click('#moreTools'); console.log('all tools:', await p.locator('.st-rail [data-tab]').count());
  
  await p.fill('[data-path=name]', 'Tiffany Test'); await p.waitForTimeout(1200);
  // tap-to-edit and drag on the preview
  await pv().locator('[data-gp=name]').click(); await p.waitForTimeout(200);
  console.log('editable:', await pv().locator('[data-gp=name]').getAttribute('contenteditable'));
  await p.keyboard.press('End'); await p.keyboard.type(' Jr'); await p.waitForTimeout(1200);
  console.log('typed name saved:', site().data.name, '| panel:', await p.inputValue('[data-path=name]'));
  await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  console.log('preview name now:', await pv().locator('h1').first().textContent());
  const li=pv().locator('[data-gp="experience.0.bullets"]').first();
  const nBul=(site().data.experience[0].bullets||'').split('\n').length;
  await li.click(); await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  await p.keyboard.type('Shipped a new bullet from the preview'); await p.waitForTimeout(1200);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const bl=site().data.experience[0].bullets.split('\n');
  console.log('bullets', nBul,'->',bl.length,'| line 2:', bl[1]);
  await p.screenshot({path:'/tmp/ie-1.png'});
  const secs=await pv().locator('[data-gsec]').evaluateAll(a=>a.map(x=>x.dataset.gsec));
  console.log('sections:', secs.join(','));
  const h=pv().locator('[data-gsec=education] > .g-ed-h'); await pv().locator('[data-gsec=education]').hover();
  const hb=await h.boundingBox(); const tb=await pv().locator('[data-gsec='+secs[1]+']').boundingBox();
  await p.mouse.move(hb.x+5,hb.y+5); await p.mouse.down(); for(let i=1;i<=10;i++){await p.mouse.move(hb.x+5, hb.y+5+(tb.y-hb.y-10)*i/10); await p.waitForTimeout(30);} 
  await p.screenshot({path:'/tmp/ie-2.png'}); await p.mouse.up(); await p.waitForTimeout(800);
  console.log('order after drag:', (await pv().locator('[data-gsec]').evaluateAll(a=>a.map(x=>x.dataset.gsec))).join(','), '| saved', JSON.stringify(site().data.order));
  await p.click('#undoBtn'); await p.waitForTimeout(600);
  console.log('after undo:', (await pv().locator('[data-gsec]').evaluateAll(a=>a.map(x=>x.dataset.gsec))).join(','));
  await p.fill('[data-path=name]', 'Tiffany Test'); await p.waitForTimeout(1200);
  { const n0=site().data.experience.length; await p.evaluate(()=>{const b=document.querySelector('[data-dupe="experience:0"]'); b.click();}); await p.waitForTimeout(900);
    console.log('duplicate entry:', n0,'->',site().data.experience.length, '| same title:', site().data.experience[1].title===site().data.experience[0].title);
    await p.evaluate(()=>document.querySelector('[data-remove="experience:1"]').click()); await p.waitForTimeout(600); }
  { const phone0 = site().data.phone;
    await p.evaluate(()=>document.querySelector('[data-priv=phone]').click()); await p.waitForTimeout(1200);
    const Rn = require('../render.js'); const live = Rn.renderResume(site().data, site().template, { view: 'home' }).html;
    console.log('private phone: public data has it?', 'phone' in site().data, '| private table:', JSON.stringify(db.genius_private.map(x => x.data)), '| live shows it?', !!phone0 && live.includes(phone0), '| editor shows it marked:', await pv().locator('.g-priv').count());
    await p.click('[data-tab=publish]'); await p.waitForSelector('#tmEmail');
    await p.fill('#tmEmail', 'Helper@Example.org'); await p.click('#tmAdd'); await p.waitForSelector('.tm-row');
    console.log('team invite:', JSON.stringify(db.genius_members.map(m => [m.email, m.role])), '| rows:', await p.locator('.tm-row').count());
    await p.click('[data-tmdel="helper@example.org"]'); await p.waitForTimeout(600); console.log('team removed:', db.genius_members.length);
    console.log('go live summary:', (await p.locator('.lives').nth(1).textContent()).replace(/\s+/g, ' ').trim());
    await p.click('[data-gocontact]'); await p.waitForTimeout(400);
    await p.evaluate(()=>document.querySelector('[data-priv=phone]').click()); await p.waitForTimeout(1200);
    console.log('phone public again:', site().data.phone === phone0, '| private table now:', JSON.stringify(db.genius_private.map(x => x.data))); }
  await p.click('[data-tab=check]'); await p.waitForSelector('#jmAd', { state: 'attached' });
  await p.evaluate(() => { const d = document.querySelector('.jm'); d.open = true; });
  await p.fill('#jmAd', 'Senior Product Designer\nJoin Acme Labs, we are hiring. You will own design systems and user research. Must know Figma, prototyping and accessibility. Accessibility audits required. Figma daily. Design systems leadership. Kotlin nice to have, Kotlin apps.');
  await p.click('#jmGo'); await p.waitForSelector('.jm-score');
  console.log('job match:', (await p.locator('.jm-score').textContent()).trim(), '| have:', await p.locator('.jm-chips.ok span').count(), '| missing:', await p.locator('.jm-chips.miss button').allTextContents());
  await p.locator('.jm-chips.miss button').first().click(); await p.waitForTimeout(500);
  await p.click('#jmLog'); await p.waitForTimeout(1500);
  console.log('applied log private:', JSON.stringify((db.genius_private.find(x => x.site_id === site().id) || {}).data?.applications?.[0]), '| in public data?', 'applications' in site().data, '| hasApps', site().data.hasApps);
  await p.click('[data-tab=content]'); await p.waitForTimeout(300);
  { await p.waitForSelector('#gdOpen', { state: 'attached' }); const txt = await p.locator('.gd-card .gd-top span').textContent().catch(() => 'done');
    await p.click('#gdOpen'); await p.waitForSelector('.gd-steps'); const open = await p.locator('.gd-steps li.open .gd-h').textContent();
    await p.click('[data-gt="1"]'); const qs = await p.locator('.gd-think li').count();
    await p.click('[data-gt="0"]'); await p.click('.gd-steps li.open [data-gg]'); await p.waitForTimeout(400);
    console.log('guide:', txt, '| open step:', open.trim(), '| think questions:', qs, '| took me to tab:', await p.locator('.st-rail [data-tab].on').getAttribute('data-tab')); }
  await p.click('#hlSuggest'); await p.waitForTimeout(1200);
  console.log('highlights suggested:', JSON.stringify(site().data.highlights), '| at a glance in preview:', await pv().locator('.g-hl li').count());
  await p.screenshot({ path: '/tmp/genius-16-highlights.png' });
  console.log('preview name:', await pv().locator('h1').first().textContent(), '| saved:', site().data.name);
  // photo upload
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVQI12P8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
  await p.setInputFiles('[data-photo=photo]', { name: 'me.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(900);
  console.log('photo saved as data url:', /^data:image\/jpeg/.test(site().data.photo || ''), '| photo in preview:', await pv().locator('img.photo').count());
  await p.click('[data-photo-frame]'); await p.waitForSelector('.pf-full img'); await p.waitForFunction(() => document.querySelector('.pf-full img').complete); await p.waitForTimeout(300); { const bb = await p.locator('.pf-full img').boundingBox(); await p.mouse.click(bb.x + bb.width * .25, bb.y + bb.height * .75); }
  await p.waitForTimeout(700); await p.click('.modal [data-close]'); await p.waitForTimeout(500);
  console.log('photo focus:', JSON.stringify((site().data.style || {}).photoFocus), '| in preview css:', /object-position:2\d% 7\d%/.test(await pv().locator('style').allTextContents().then(a => a.join(''))));
  // templates panel
  await p.click('[data-tab=templates]'); await p.click('.st-panel [data-occ="Freelance & gigs"]'); await p.click('.st-panel .tpl[data-tpl=spotlight]'); await p.waitForTimeout(800);
  console.log('switched template:', site().template);
  // design
  await p.click('[data-tab=design]'); await p.click('[data-kit=midnight]'); await p.waitForTimeout(300);
  await p.click('summary:has-text("Photo frame")'); await p.click('summary:has-text("Fonts")');
  await p.click('[data-st=photoShape][data-v=hexagon]'); await p.click('[data-st=photoFrame][data-v=polaroid]');
  await p.selectOption('#headFont', 'pacifico'); await p.waitForTimeout(900);
  console.log('style:', JSON.stringify(site().data.style));
  await p.screenshot({ path: '/tmp/genius-2-design.png' });
  // undo / redo
  await p.click('#undoBtn'); await p.waitForTimeout(900); console.log('after undo headFont:', site().data.style.headFont);
  await p.click('#redoBtn'); await p.waitForTimeout(900); console.log('after redo headFont:', site().data.style.headFont);
  // sections
  await p.click('[data-tab=sections]'); await p.click('[data-newsec=Awards]'); await p.click('[data-eye=languages]'); await p.click('[data-order="1:-1"]'); await p.waitForTimeout(900);
  console.log('order:', site().data.order.slice(0, 3).join(','), '| hidden:', site().data.hidden, '| custom:', site().data.custom.map(c => c.title));
  console.log('awards in preview:', await pv().locator('.g-custom h2').allTextContents());
  // pages + buttons
  await p.click('[data-tab=pages]'); await p.click('[data-newpage=Portfolio]'); await p.fill('#pgTitle', 'My Work'); await p.waitForTimeout(300);
  console.log('page preview title:', await pv().locator('h1.g-title').textContent());
  await p.evaluate(() => { const t = document.querySelector('#pgBody'); t.focus(); const i = t.value.indexOf('Project one'); t.setSelectionRange(i, i + 11); });
  await p.click('[data-md=a]'); await p.waitForSelector('[data-lk=home]'); await p.click('[data-lk=home]'); await p.waitForTimeout(900);
  console.log('text link inside site:', /\[Project one\]\(home\)/.test(site().data.pages[0].body), '| preview link:', await pv().locator('a', { hasText: 'Project one' }).getAttribute('href'));
  await p.click('#backPages'); await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/genius-overview-panel.png' });
  console.log('overview cards:', await p.locator('.ov-card[data-ov]').count(), '| thumbs:', await p.locator('.ov-card .thumb iframe').count());
  await p.click('.ov-card[data-ov=home]'); await p.waitForTimeout(500); console.log('overview home -> preview has page title?', await pv().locator('h1.g-title').count());
  await p.click('.ov-card[data-ovi="0"]'); await p.waitForSelector('#plSame', { state: 'attached' });
  await p.evaluate(() => { const c = document.querySelector('#plSame'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForSelector('[data-placc]');
  await p.click('[data-placc="#be123c"]'); await p.click('[data-plbg="#fff8f0"]'); await p.waitForTimeout(1000);
  { const Rn = require('../render.js'); const sd = site().data; const pg = Rn.renderResume(sd, site().template, { view: 'page:' + sd.pages[0].slug }).css, hm = Rn.renderResume(sd, site().template, { view: 'home' }).css;
    console.log('page look:', JSON.stringify(sd.pages[0].look), '| page has own accent:', pg.includes('#be123c'), '| home untouched:', !hm.includes('#fff8f0')); }
  await p.screenshot({ path: '/tmp/genius-overview.png' });
  await p.click('#plAll'); await p.waitForTimeout(800); console.log('look for every page:', site().data.accent, site().data.style.bg, '| page look cleared:', !site().data.pages[0].look);
  await p.click('#backPages');
  await p.click('[data-tab=buttons]'); await p.click('[data-newbtn="See my work"]'); await p.click('[data-newbtn="Hire me"]'); await p.waitForTimeout(900);
  console.log('buttons:', JSON.stringify(site().data.buttons));
  await pv().locator('.g-btn', { hasText: 'See my work' }).click(); await p.waitForTimeout(400);
  console.log('button opens page in preview:', await pv().locator('h1.g-title').textContent());
  await p.click('[data-tab=pages]'); await p.click('#linkMapBtn'); await p.waitForSelector('.lk-map');
  console.log('link map cards:', await p.locator('.lk-card').count(), '| chips:', await p.locator('.lk-chip').count(), '| summary:', (await p.locator('.lk-sum').textContent()).trim());
  await p.locator('.lk-every .lk-chip', { hasText: 'See my work' }).click(); await p.waitForSelector('.lk-armed');
  await p.locator('.lk-card[data-lkn=home] .lk-head').click(); await p.waitForTimeout(900);
  console.log('tap-to-connect button ->', site().data.buttons.find(b => b.label === 'See my work').to);
  await p.locator('.lk-every .lk-chip', { hasText: 'See my work' }).dragTo(p.locator('.lk-card[data-lkn^="page:"] .lk-head')); await p.waitForTimeout(900);
  console.log('drag-to-connect button ->', site().data.buttons.find(b => b.label === 'See my work').to, '| text link:', (site().data.pages[0].body.match(/\[Project one\]\(([^)]*)\)/) || [])[1]);
  await p.screenshot({ path: '/tmp/genius-linkmap.png' });
  await p.click('.modal [data-close]'); await p.waitForTimeout(300); await p.click('[data-tab=buttons]');
  // ---- wave 2: button studio ---- (the Buttons panel is already open)
  await p.click('[data-newbtn="Next page"]'); await p.click('[data-newbtn="Hire me"]'); await p.click('[data-newbtn="Back to top"]');
  // icon maker on "Hire me": pick an icon, put it on the right with a circle
  await p.click('[data-bico="3:heart"]'); await p.click('[data-bf="3:iconPos:right"]'); await p.click('[data-bf="3:iconBg:circle"]');
  await p.click('[data-sort="4"] .ico-maker summary'); await p.click('[data-bico="4:rocket"]');
  // looks
  await p.click('[data-st=btnStyle][data-v=gradient]'); await p.click('[data-st=btnShape][data-v=leaf]'); await p.click('[data-st=btnSize][data-v=l]');
  await p.click('[data-lay=group][data-v=connected]');
  // drag the Buttons block to the right side
  const tok = await p.locator('.bz-token').boundingBox(), zone = await p.locator('[data-zone=right]').boundingBox();
  await p.mouse.move(tok.x + tok.width / 2, tok.y + tok.height / 2); await p.mouse.down();
  await p.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(1000);
  console.log('placed by drag:', site().data.btnLayout.place);
  // drag "Back to top" (3rd) to the top of the list
  await p.locator('#btnList [data-sort="4"] .grip').scrollIntoViewIfNeeded();
  const g3 = await p.locator('#btnList [data-sort="4"] .grip').boundingBox(), g1 = await p.locator('#btnList [data-sort="3"]').boundingBox();
  await p.mouse.move(g3.x + 5, g3.y + 5); await p.mouse.down(); await p.mouse.move(g1.x + 20, g1.y + 5, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(900);
  console.log('order after drag:', site().data.buttons.map(b => b.label).join(' | '));
  console.log('buttons:', JSON.stringify(site().data.buttons.map(b => [b.label, b.to, b.icon || b.emoji, b.iconPos, b.iconBg])), JSON.stringify(site().data.style));
  console.log('preview: right-side group', await pv().locator('.g-place-right .g-btns.connected .g-btn').count(), '| svg icons', await pv().locator('.g-place-right svg').count(), '| emoji', await pv().locator('.g-emo').count());
  await p.screenshot({ path: '/tmp/genius-2b-buttons.png' });
  // icon library + icon maker (no emoji option)
  await p.locator('details.ico-maker').first().evaluate(e => e.open = true);
  console.log('icon library icons:', await p.locator('.ico-lib [data-bico]').count(), '| emoji box gone:', await p.locator('[data-b$=":emoji"]').count() === 0);
  await p.fill('#icoQ', 'coff'); await p.waitForTimeout(500); console.log('search coff:', await p.locator('.ico-lib .ico-grid [data-bico]').count());
  await p.locator('.ico-lib .ico-grid [data-bico]').first().click(); await p.waitForTimeout(800); console.log('picked icon:', site().data.buttons[0].icon);
  await p.locator('[data-bf="0:iconStroke:bold"]').click(); await p.waitForTimeout(600);
  await p.locator('details.ico-make').first().evaluate(e => e.open = true);
  await p.locator('[data-mk="1:shape"]').first().selectOption('heart'); await p.waitForTimeout(400);
  await p.locator('[data-mksave="0"]').click(); await p.waitForTimeout(900);
  const b0 = site().data.buttons[0];
  console.log('custom icon on button:', b0.icon, JSON.stringify(b0.iconMy), '| saved icons:', (site().data.myIcons || []).length, '| stroke', b0.iconStroke);
  console.log('custom icon drawn in preview:', await pv().locator('.g-ico svg g').count() > 0);
  await p.screenshot({ path: '/tmp/genius-2c-icons.png' });
  await pv().locator('.g-nav a', { hasText: 'Home' }).click(); await p.waitForTimeout(300);
  await pv().locator('.g-place-right .g-btn', { hasText: 'Next page' }).click(); await p.waitForTimeout(400);
  console.log('Next page button opened:', await pv().locator('h1.g-title').textContent());
  // drag a page in the Pages list? (just one page here) and a section
  await p.click('[data-tab=sections]');
  await p.locator('#secList [data-sort="0"]').scrollIntoViewIfNeeded();
  const s4 = await p.locator('#secList [data-sort="3"] .grip').boundingBox(), s0 = await p.locator('#secList [data-sort="0"]').boundingBox();
  await p.mouse.move(s4.x + 5, s4.y + 5); await p.mouse.down(); await p.mouse.move(s0.x + 20, s0.y + 4, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(900);
  console.log('section order after drag:', site().data.order.slice(0, 3).join(','));
  // ---- animations ----
  await p.click('[data-tab=animate]'); await p.click('[data-akit=elegant]'); await p.click('[data-an=enter][data-v=pop]'); await p.waitForTimeout(900);
  const pvCss = async () => (await pv().locator('style').first().textContent());
  console.log('anim:', JSON.stringify(site().data.anim), '| preview animates on Animate tab:', (await pvCss()).includes('@keyframes g-in'));
  await p.screenshot({ path: '/tmp/genius-9-animate.png' });
  await p.click('[data-tab=content]'); await p.waitForTimeout(400); console.log('preview still while editing content:', !(await pvCss()).includes('@keyframes g-in'));
  // collapse panel
  await p.click('#togglePanel'); const w = await p.locator('#pv').evaluate(e => e.getBoundingClientRect().width); console.log('preview width with panel hidden:', Math.round(w));
  await p.screenshot({ path: '/tmp/genius-3-fullpreview.png' });
  await p.click('#togglePanel');
  // ---- checker ----
  await p.click('[data-tab=check]'); await p.waitForSelector('.ck-score');
  const ckScore = await p.locator('.ck-ring span').textContent(), nFix = await p.locator('.ck-item.fix').count(), nGood = await p.locator('.ck-item.good').count();
  console.log('checker: score', ckScore, '| fix', nFix, '| good', nGood, '|', (await p.locator('.ck-item').allTextContents()).map(t => t.replace(/Fix →$/, '').slice(0, 60)).join(' / '));
  await p.screenshot({ path: '/tmp/genius-10-check.png' });
  await p.click('#atsPrev'); await p.waitForTimeout(400);
  console.log('ATS preview:', await pv().locator('.ats').count(), '| imgs', await pv().locator('img').count(), '| svgs', await pv().locator('svg').count(), '| h2s', (await pv().locator('h2').allTextContents()).join(','));
  await p.screenshot({ path: '/tmp/genius-12-ats.png' });
  const tdl = p.waitForEvent('download'); await p.click('#atsTxt'); const tf = await tdl; const txtPath = '/tmp/genius-ats.txt'; await tf.saveAs(txtPath);
  console.log('ATS txt:', tf.suggestedFilename(), '| starts:', JSON.stringify(fs.readFileSync(txtPath, 'utf8').slice(0, 40)));
  await p.click('#atsExit'); await p.waitForTimeout(300); console.log('back to design:', await pv().locator('.ats').count() === 0);
  if (await p.locator('[data-ckgo]').count()) { await p.locator('[data-ckgo]').first().click(); await p.waitForTimeout(300); console.log('fix button went to tab:', await p.locator('.st-rail .on').getAttribute('data-tab')); }
  // ---- layout & spacing ----
  await p.click('[data-tab=design]'); await p.click('summary:has-text("Layout & spacing")'); await p.click('[data-st=width][data-v=narrow]'); await p.click('#fitOne'); await p.waitForTimeout(1000);
  console.log('layout:', JSON.stringify({ d: site().data.style.density, w: site().data.style.width, t: site().data.style.textSize }), '| css narrow:', (await pvCss()).includes('max-width:720px'));
  // ---- graphics ----
  await p.click('[data-tab=graphics]'); await p.click('[data-bgp=dots]'); await p.waitForTimeout(1000);
  console.log('bg pattern:', site().data.style.bgPattern, '| css has dots:', (await pvCss()).includes('radial-gradient'));
  await p.click('[data-addstk=star]'); await p.click('[data-addstk=heart]'); await p.waitForTimeout(1000);
  const pvBox = await p.locator('#pv').boundingBox(), stB = await pv().locator('.g-stk[data-stk="0"]').boundingBox();
  const before = { ...site().data.stickers[0] };
  // Real mouse input into the sandboxed preview stalls Playwright, so drive the same pointer events directly.
  await pv().locator('.g-stk[data-stk="0"]').evaluate((el) => {
    const d = el.ownerDocument, x = 200, y = 200, ev = (t, dx, dy) => new PointerEvent(t, { bubbles: true, clientX: x + dx, clientY: y + dy, pointerId: 1 });
    el.dispatchEvent(ev('pointerdown', 0, 0)); [20, 60, 120].forEach((k) => d.dispatchEvent(ev('pointermove', k, k * 2 / 3))); d.dispatchEvent(ev('pointerup', 120, 80));
  });
  await p.waitForTimeout(1000);
  console.log('stickers:', site().data.stickers.length, '| drag moved:', JSON.stringify(before), '->', JSON.stringify(site().data.stickers[0]), '| selected:', await p.locator('.stk-list .on').count());
  const x0 = site().data.stickers[0].x, y0 = site().data.stickers[0].y;
  await p.click('[data-selstk="0"]'); await p.keyboard.press('Shift+ArrowRight'); await p.keyboard.press('ArrowDown'); await p.click('[data-nudge=down]'); await p.waitForTimeout(1000);
  console.log('nudge:', x0, y0, '->', site().data.stickers[0].x, site().data.stickers[0].y);
  await p.locator('[data-stkv=size]').fill('140'); await p.click('[data-stkc="#ef4444"]'); await p.waitForTimeout(1000); console.log('sticker edit:', site().data.stickers[0].size, site().data.stickers[0].color);
  { const n0 = site().data.stickers.length; await p.click('[data-addshp=heart]'); await p.waitForTimeout(600);
    await p.click('[data-shpp=gingham]'); await p.waitForTimeout(400); await p.click('[data-shppal="2"]'); await p.waitForTimeout(400);
    await p.locator('[data-shpv=ps]').fill('20'); await p.waitForTimeout(900);
    const k = site().data.stickers[n0]; console.log('pattern shape:', k.shape, k.pat, k.c1, k.c2, k.c3, k.ps, '| in preview:', await pv().locator('.g-stk pattern').count(), '| gradients:', (await pv().locator('linearGradient,radialGradient').count()));
    await p.screenshot({ path: '/tmp/genius-shapes.png' });
    await p.click('[data-selstk="0"]'); await p.waitForTimeout(300); }
  await p.click('#stkLink'); await p.waitForSelector('[data-lk^="page:"]'); await p.click('[data-lk^="page:"]'); await p.waitForTimeout(900);
  { const Rn = require('../render.js'); const h = Rn.renderResume(site().data, site().template, { view: 'home', link: (t) => '#' + (t || '') }).html;
    console.log('sticker link:', site().data.stickers[0].to, '| live sticker is a link:', /<a class="g-stk g-stk-a"[^>]*href="#page:/.test(h)); }
  await p.setInputFiles('#picFile', '/tmp/genius-1-landing.png'); await p.waitForSelector('.pics .pic'); await p.waitForTimeout(300);
  console.log('upload: stored', store.length, store[0] && store[0].path.split('.').pop(), '| bytes', store[0] && store[0].size, 'vs original', fs.statSync('/tmp/genius-1-landing.png').size, '| toast:', await p.locator('.toast').last().textContent());
  await p.locator('.pic').first().hover(); await p.click('[data-pbg="0"]'); await p.waitForTimeout(1000);
  console.log('bg image:', /genius-media/.test(site().data.style.bgImage), '| css url:', (await pvCss()).includes('genius-media'));
  await p.screenshot({ path: '/tmp/genius-14-graphics.png' });
  await p.click('[data-bgp=""]'); await p.waitForTimeout(300);
  // ---- any part: pick any element, give it its own look and animation ----
  { await p.click('[data-tab=element]'); await p.waitForSelector('.el-empty');
    await pv().locator('[data-gp="name"]').click({ force: true }); await p.waitForSelector('.el-head');
    console.log('picked:', await p.locator('.el-head b').textContent());
    await p.click('[data-elcol="#2a9d8f"]'); await p.waitForTimeout(400); await p.click('[data-elchip=in][data-v=pop]'); await p.waitForTimeout(600);
    await p.click('[data-elnudge=right]'); await p.waitForTimeout(1100);
    console.log('loop offered on resume:', await p.locator('[data-elchip=loop]').count());
    const e1 = site().data.els['gp:name']; console.log('name settings:', JSON.stringify({ color: e1.color, in: e1.in, dx: e1.dx }));
    console.log('preview name color:', await pv().locator('[data-gp="name"]').evaluate(el => getComputedStyle(el).color), '| anim:', await pv().locator('[data-gp="name"]').evaluate(el => getComputedStyle(el).animationName));
    // a part with no words of its own: the section heading box
    const h2 = pv().locator('section h2').first(); const h2text = (await h2.textContent()).trim();
    await h2.click({ force: true }); await p.waitForTimeout(300);
    await p.click('#elUp'); await p.waitForTimeout(300); console.log('bigger box:', await p.locator('.el-head b').textContent());
    await p.click('[data-eltg=it][data-v="1"]').catch(() => {}); await p.click('[data-elchip=hov][data-v=grow]'); await p.waitForTimeout(800);
    const cssKey = Object.keys(site().data.els).find(k => k.startsWith('css:'));
    console.log('box key:', cssKey, '| view:', site().data.els[cssKey].v);
    global.__elCheck = { sel: cssKey.slice(4), h2text };
    await p.click('[data-elgo="gp:name"]'); await p.waitForTimeout(300); console.log('reselect from list:', await p.locator('.el-head b').textContent());
    await p.click('[data-elgo="gp:name"]'); await p.waitForTimeout(200); await p.click('[data-elz="1"]'); await p.click('#elCopyLook'); await p.waitForTimeout(300);
    await p.click('#elDone'); await p.waitForTimeout(300); }
  // ---- editing basics: find and replace, sticker lock / delete key, formatting marks ----
  { await p.click('#findBtn'); await p.fill('#frFind', 'Tiffany'); await p.waitForTimeout(200); console.log('find:', await p.locator('#frCount').textContent());
    await p.fill('#frRep', 'Tiff'); await p.click('#frGo'); await p.waitForTimeout(1200); console.log('replaced name:', site().data.name);
    await p.click('[data-close]'); await p.keyboard.press('Control+z'); await p.waitForTimeout(1200); console.log('undo replace:', site().data.name);
    await p.click('[data-tab=graphics]'); await p.click('[data-selstk="0"]'); await p.waitForTimeout(300); const n0 = site().data.stickers.length;
    await p.click('#stkLock'); await p.waitForTimeout(900); console.log('locked:', site().data.stickers[0].lock);
    await p.keyboard.press('Control+d'); await p.waitForTimeout(900); console.log('ctrl+d:', n0, '->', site().data.stickers.length);
    await p.keyboard.press('Delete'); await p.waitForTimeout(900); console.log('delete key:', site().data.stickers.length);
    // phone spot: drag in the Phone preview moves only the phone position
    await p.click('[data-dev=phone]'); await p.waitForTimeout(800); const k1 = site().data.stickers[0]; const x1 = k1.x;
    const sb = await pv().locator('[data-stk="0"]').boundingBox();
    if (site().data.stickers[0].lock) { await p.click('[data-selstk="0"]'); await p.click('#stkLock'); await p.waitForTimeout(400); }
    await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.mouse.down(); await p.mouse.move(sb.x + sb.width / 2 + 40, sb.y + sb.height / 2 + 30, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(1200);
    console.log('phone spot:', JSON.stringify(site().data.stickers[0].m), '| desktop x kept:', site().data.stickers[0].x === x1, '| css:', (await pvCss()).includes('@media (max-width:640px){[data-stk="0"]'));
    await p.click('[data-dev=desktop]'); await p.waitForTimeout(500);
    // double-click a sticker or a button on the preview opens its settings
    await p.click('[data-tab=content]'); await p.waitForTimeout(500); await pv().locator('[data-stk="0"]').dblclick({ force: true }); await p.waitForTimeout(600);
    console.log('dblclick sticker -> tab:', await p.locator('.st-rail .on').getAttribute('data-tab'), '| editor shown:', await p.locator('.stk-edit').count());
    if (site().data.buttons && site().data.buttons.length) { await p.click('[data-tab=content]'); await p.waitForTimeout(500); await pv().locator('.g-btn[data-btn]').first().dblclick({ force: true }); await p.waitForTimeout(700);
      console.log('dblclick button -> tab:', await p.locator('.st-rail .on').getAttribute('data-tab'), '| label focused:', await p.evaluate(() => (document.activeElement.dataset.b || '').endsWith(':label')), '| no new window:', ctx.pages().length); }
    const Rn = require('../render.js'); console.log('marks:', Rn.markdown('++u++ ~~s~~ ==h==')); }
  // ---- version history ----
  await p.click('#histBtn'); await p.waitForSelector('#verList .ver');
  console.log('versions on open:', db.genius_versions.length, '|', await p.locator('.ver-main b').first().textContent());
  const nameBefore = site().data.name;
  await p.fill('#verName', 'Before big change'); await p.click('#verSave'); await p.waitForTimeout(400);
  await p.click('[data-tab=content]'); await p.fill('[data-path=name]', 'Totally Different'); await p.waitForTimeout(1000);
  await p.click('#histBtn'); await p.waitForSelector('#verList .ver');
  const named = p.locator('.ver.named').filter({ hasText: 'Before big change' });
  await named.locator('[data-vpeek]').click(); await p.waitForSelector('.peek-bar'); await p.waitForTimeout(300);
  console.log('peek shows old name:', (await pv().locator('body').textContent()).includes(nameBefore), '| site still changed:', site().data.name);
  await p.screenshot({ path: '/tmp/genius-11-history.png' });
  await p.click('#peekRestore'); await p.click('#cOk'); await p.waitForTimeout(1200);
  console.log('restored name:', site().data.name, '| versions now:', db.genius_versions.length, '|', db.genius_versions.filter(v => !v.auto).map(v => v.label).join(' / '));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(900); console.log('undo after restore:', site().data.name);
  await p.keyboard.press('Control+y'); await p.waitForTimeout(900); console.log('redo:', site().data.name);
  // go live
  await p.click('#goLive'); console.log('publish banner:', (await p.locator('.ck-banner').textContent()).trim()); await p.fill('#slugIn', 'tiffany-test'); await p.click('#slugSave'); await p.waitForTimeout(300);
  await p.click('.publish-box .switch'); await p.waitForSelector('#liveA'); console.log('live:', site().published);
  console.log('where it lives box:', await p.locator('.lives').count());
  let dlz = p.waitForEvent('download'); await p.click('#zipBtn'); const zf = await dlz; await zf.saveAs('/tmp/genius-site.zip');
  const { execSync } = require('child_process');
  console.log('zip:', zf.suggestedFilename(), '|', execSync('cd /tmp && rm -rf genius-unzip && mkdir genius-unzip && cd genius-unzip && unzip -q ../genius-site.zip && ls').toString().trim().split('\n').join(','));
  const idx = fs.readFileSync('/tmp/genius-unzip/index.html', 'utf8');
  console.log('zip index: og:title', /og:title/.test(idx), '| links to page file', /href="page-portfolio.html"/.test(idx), '| og:url', (idx.match(/og:url" content="([^"]+)/) || [])[1]);
  dlz = p.waitForEvent('download'); await p.click('#jsonBtn'); const jf = await dlz; await jf.saveAs('/tmp/genius-backup.json');
  const bk = JSON.parse(fs.readFileSync('/tmp/genius-backup.json', 'utf8')); console.log('backup:', jf.suggestedFilename(), bk.kind, bk.template, bk.data.name);
  await p.waitForSelector('#qrPrev svg'); await p.click('[data-qrs=dots]'); await p.click('[data-qrc="#6d28d9"]'); await p.waitForTimeout(900);
  console.log('qr:', JSON.stringify(site().data.qr), '| dots drawn:', await p.locator('#qrPrev circle').count() > 50);
  const dl = p.waitForEvent('download'); await p.click('#qrPng'); const file = await dl; await file.saveAs('/tmp/genius-qr.png'); console.log('qr png:', file.suggestedFilename());
  // projects
  await p.click('text=← Projects'); await p.waitForSelector('.card');
  await p.click('[data-dup]'); await p.waitForTimeout(800); await p.waitForSelector('.card >> nth=1');
  console.log('projects after duplicate:', await p.locator('#projCards .card').count(), '| copy title:', site().title, '| copy live?', site().published);
  await p.click('#projCards [data-qr]'); await p.waitForSelector('.qr-wrap.big svg'); console.log('qr modal ok'); await p.click('.modal .btn.primary');
  const nSites = db.genius_sites.length; await p.setInputFiles('#importFile', '/tmp/genius-backup.json'); await p.waitForSelector('#editor'); await p.waitForTimeout(300);
  console.log('import: sites', nSites, '->', db.genius_sites.length, '| title', site().title, '| live?', site().published, '| rec badges on templates:', await p.locator('[data-tab=templates]').count());
  await p.goto(base + '#/sites'); await p.waitForSelector('#projCards .card');
  await p.fill('#projSearch', 'copy'); console.log('search "copy":', await p.locator('#projCards .card').count()); await p.fill('#projSearch', '');
  await p.screenshot({ path: '/tmp/genius-4-projects.png' });
  // blog
  await p.click('[data-start=blog]'); await p.click('[data-wo="Food & recipes"]'); await p.click('[data-wv=""]'); await p.fill('#wzName', 'Kape & Code'); await p.click('#wzMake');
  await p.waitForSelector('.post-row'); await p.click('#newPost'); await p.waitForSelector('#pTitle');
  await p.fill('#pTitle', 'Hello World'); await p.fill('#pBody', '## Hi\n\n**bold** <script>alert(1)</script>');
  await p.click('#postPub'); await p.waitForTimeout(1200);
  console.log('offline blog nudge:', await p.locator('#nudgeLive').count()); await p.click('.modal [data-close]'); await p.waitForTimeout(300);
  console.log('blog preview post:', await pv().locator('.article h1').textContent(), '| script tags:', await pv().locator('script').count());
  await p.click('#postPin'); await p.waitForTimeout(1000); await p.click('#backPosts'); await p.waitForTimeout(400);
  console.log('start here pinned:', JSON.stringify(db.genius_sites.find(x => x.kind === 'blog').data.startHere || []).length > 2, '| start-here cards:', await pv().locator('.g-start-card').count());
  await p.click('.post-row'); await p.waitForSelector('#pTitle');
  // blog history: save, change a post, restore
  await p.click('#histBtn'); await p.waitForSelector('#verName'); await p.fill('#verName', 'Blog v1'); await p.click('#verSave'); await p.waitForTimeout(400);
  const bpost = db.genius_posts[db.genius_posts.length - 1];
  await p.click('[data-tab=posts]'); await p.click('.post-row'); await p.waitForSelector('#pTitle'); await p.fill('#pTitle', 'Oops Changed'); await p.waitForTimeout(1100);
  const changedTitle = bpost.title;
  await p.click('#histBtn'); await p.waitForSelector('.ver.named'); await p.locator('.ver.named').filter({ hasText: 'Blog v1' }).locator('[data-vrestore]').click(); await p.click('#cOk'); await p.waitForTimeout(1300);
  console.log('blog post title:', changedTitle, '->', bpost.title, '| slug', bpost.slug);
  // encouraging prompts: turn one into a post
  const t1 = await p.locator('#museT').textContent(); await p.click('#museNext'); const t2 = await p.locator('#museT').textContent();
  if (!(await p.locator('#museWrite').isVisible())) await p.click('#museNext');
  const prompt = await p.locator('#museT').textContent(); await p.click('#museWrite'); await p.waitForSelector('#pTitle');
  console.log('muse:', JSON.stringify(t1), '->', JSON.stringify(t2), '| new post from prompt:', await p.inputValue('#pTitle') === prompt, '|', prompt);
  await p.screenshot({ path: '/tmp/genius-13-muse.png' });
  await p.click('[data-md=img]'); await p.waitForSelector('#pkGrid .pic-pick'); await p.locator('#pkGrid .pic-pick').first().click(); await p.waitForTimeout(300);
  console.log('post picture inserted:', (await p.inputValue('#pBody')).includes('![describe the picture](https://hvhbygkgvxdpvwvclyns.supabase.co/storage/v1/object/public/genius-media/'));
  // writing modes: counts, review, starter, focus
  await p.fill('#pBody', 'i think the the plan is good!!! basically it works.'); await p.waitForTimeout(200);
  console.log('word count:', await p.locator('#wCount').textContent());
  await p.click('[data-wm=review]'); await p.waitForSelector('#proofBox .proof-list li');
  console.log('review issues:', JSON.stringify(await p.locator('#proofBox .proof-list li').allTextContents()));
  await p.click('[data-wm=starter]'); await p.click('[data-starter=howto]'); await p.waitForTimeout(200);
  console.log('starter added steps:', (await p.inputValue('#pBody')).includes('## Steps'));
  await p.click('[data-wm=focus]'); await p.waitForSelector('#fmText'); await p.locator('#fmText').press('End'); await p.keyboard.type(' Focus words here.');
  console.log('focus count:', await p.locator('#fmCount').textContent()); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  console.log('focus saved to body:', (await p.inputValue('#pBody')).includes('Focus words here.'), '| overlay gone:', await p.locator('.focus-mode').count() === 0);
  await p.screenshot({ path: '/tmp/genius-14-writing.png' });
  await p.click('[data-wm=ideas]'); await p.fill('#idIn', 'went to the night market\ntried 6 kinds of street food\nim going back next week'); await p.click('[data-tone=excited]');
  console.log('ideas paragraph:', await p.locator('#idOut').textContent());
  await p.evaluate(() => { window.puter = { auth: { isSignedIn: async () => true, signIn: async () => {} }, ai: { chat: async (q, o) => ({ message: { content: 'AI wrote this (' + o.model + ').' } }) } }; });
  await p.click('#idAi'); await p.waitForFunction(() => document.querySelector('#idOut').textContent.startsWith('AI wrote'));
  console.log('puter paragraph:', await p.locator('#idOut').textContent());
  await p.screenshot({ path: '/tmp/genius-15-ideas.png' });
  await p.click('#idAdd'); await p.waitForTimeout(200); console.log('ideas added to post:', (await p.inputValue('#pBody')).includes('AI wrote this'));
  // surprises: a scroll and confetti
  await p.click('[data-wm=fx]'); await p.fill('#fxTitle', 'Open me'); await p.fill('#fxMsg', 'You found the secret!'); await p.click('[data-fxc="#c4410c"]'); await p.click('#fxAdd'); await p.waitForTimeout(300);
  await p.click('[data-wm=fx]'); await p.click('[data-fxk=note]'); await p.fill('#fxMsg', 'Sticky secret'); await p.click('#fxAdd'); await p.waitForTimeout(300);
  await p.click('[data-wm=fx]'); await p.click('[data-fxk=confetti]'); await p.click('#fxAdd'); await p.waitForTimeout(1500);
  console.log('surprise markup in post:', /:::scroll #c4410c Open me/.test(await p.inputValue('#pBody')), /::confetti/.test(await p.inputValue('#pBody')));
  await pv().locator('details.fx-scroll summary').scrollIntoViewIfNeeded(); await pv().locator('details.fx-scroll summary').click(); await p.waitForTimeout(1000);
  console.log('scroll opens on tap:', await pv().locator('details.fx-scroll').evaluate(e => e.open), '| message:', await pv().locator('details.fx-scroll .fx-body').textContent());
  await p.screenshot({ path: '/tmp/genius-19-scroll.png' });
  await pv().locator('details.fx-note summary').click(); await p.waitForTimeout(700); await p.screenshot({ path: '/tmp/genius-20-note.png' });
  console.log('note pops open:', await pv().locator('details.fx-note').evaluate(e => e.open)); await pv().locator('details.fx-note summary').click();
  console.log('confetti hidden in editor (no motion outside Animate):', await pv().locator('.g-confetti i').first().evaluate(e => getComputedStyle(e).animationName));
  // sound
  await p.click('[data-tab=sound]'); await p.click('[data-fx=pop]'); await p.click('[data-music=calm]'); await p.click('[data-mplay=calm]'); await p.waitForTimeout(600);
  console.log('sound: playing in editor', await p.evaluate(() => GeniusSound.playing()), '| saved after wait');
  await p.click('[data-tab=posts]'); await p.waitForTimeout(900);
  console.log('sound data:', JSON.stringify(db.genius_sites.find(x => x.kind === 'blog').data.sound), '| stopped on leave:', await p.evaluate(() => GeniusSound.playing()));
  await p.screenshot({ path: '/tmp/genius-5-blog.png' });
  const blog = db.genius_sites.find(s => s.kind === 'blog'); blog.published = true;
  // ---- wave 3: portfolio mode + skills proven by posts ----
  db.genius_sites.push({ id: 'shared-1', user_id: 'someone-else', kind: 'resume', slug: 'friend-cv', title: 'Friend CV', template: 'classic', data: { name: 'Friend' }, published: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  db.genius_members.push({ site_id: 'shared-1', email: 'test@example.com', role: 'editor' });
  await p.goto(base + '#/sites'); await p.waitForSelector('#projCards .card');
  console.log('shared with me:', await p.locator('.badge.shared').count(), '| title:', await p.locator('.card', { hasText: 'Friend CV' }).count());
  const resumeId = db.genius_sites.find(s => s.kind === 'resume' && s.slug === 'tiffany-test').id;
  await p.goto(base + '#/edit/' + resumeId); await p.waitForSelector('#pv'); await p.waitForTimeout(400);
  await p.click('[data-tab=pages]'); await p.click('#pfOn'); await p.waitForSelector('#pfMenu'); await p.waitForTimeout(900);
  const rs = () => db.genius_sites.find(s => s.id === resumeId);
  console.log('blogLink:', JSON.stringify(rs().data.blogLink));
  console.log('preview menu:', (await pv().locator('.g-nav a').allTextContents()).join(' | '), '| latest posts on resume:', await pv().locator('.g-posts .g-post').count());
  await p.click('[data-tab=content]'); await p.selectOption('[data-proof="Figma"]', 'hello-world'); await p.waitForTimeout(900);
  console.log('skillProof:', JSON.stringify(rs().data.skillProof), '| proof chip:', await pv().locator('a.proof').textContent());
  await p.screenshot({ path: '/tmp/genius-8-portfolio.png' });
  await pv().locator('.g-nav a', { hasText: 'Blog' }).click(); await p.waitForTimeout(400);
  console.log('blog page in preview:', await pv().locator('h1.g-title').textContent(), '| cards:', await pv().locator('.g-post').count());
  // visitor
  const v = await ctx.newPage(); v.on('pageerror', e => errs.push(e.message));
  await v.goto(base + 'site.html?s=tiffany-test'); await v.waitForSelector('.page'); console.log('live resume title:', await v.title(), '| nav links:', await v.locator('.g-nav a').count());
  await v.screenshot({ path: '/tmp/genius-6-live.png', fullPage: false });
  console.log('live: name has own color:', await v.locator('[data-ge="name"]').evaluate(el => getComputedStyle(el).color), '| same box found:', (await v.locator(global.__elCheck.sel).textContent()).includes(global.__elCheck.h2text));
  await v.click('.g-nav a >> nth=1'); await v.waitForSelector('h1.g-title'); console.log('live page url:', v.url().replace(base, ''));
  await v.goto(base + 'site.html?s=' + blog.slug); await v.waitForSelector('.post-list'); await v.click('.post-list a >> nth=0'); await v.waitForSelector('.article'); console.log('post url:', v.url().replace(base, ''));
  // comments: a visitor posts one (trap field and timer in place)
  await v.waitForSelector('.g-comments form'); await v.waitForTimeout(3100);
  await v.fill('.g-comments [name=name]', 'Ana'); await v.fill('.g-comments [name=body]', 'Loved this post!'); await v.click('.g-comments button[type=submit]'); await v.waitForTimeout(800);
  console.log('comment saved:', JSON.stringify(db.genius_comments.map(c => [c.name, c.body])), '| shown:', await v.locator('.g-cm').count(), '| note:', await v.locator('.g-cnote').textContent().catch(() => ''));
  await v.fill('.g-comments [name=website]', 'spam.example', { force: true }).catch(() => {}); await v.fill('.g-comments [name=name]', 'Bot'); await v.fill('.g-comments [name=body]', 'buy now'); await v.click('.g-comments button[type=submit]'); await v.waitForTimeout(500);
  console.log('trap caught bot:', db.genius_comments.length === 1);
  await v.click('.g-music'); await v.waitForTimeout(300); console.log('live music:', await v.evaluate(() => GeniusSound.playing()), '|', await v.locator('.g-music').textContent());
  await v.goto(base + 'site.html?s=tiffany-test'); await v.waitForSelector('.page');
  console.log('live: menu', (await v.locator('.g-nav a').allTextContents()).join(' | '), '| proof href', await v.locator('a.proof').getAttribute('href'));
  console.log('live page animates:', (await v.locator('#siteCss').textContent()).includes('@keyframes g-in'));
  await v.goto(base + 'site.html?s=tiffany-test&v=blog'); await v.waitForSelector('.g-post'); console.log('live blog page posts:', await v.locator('.g-post').count());
  // phone editor
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(200); await p.screenshot({ path: '/tmp/genius-7-mobile.png' });
  // owner moderates comments in the blog editor
  await p.goto(base + '#/edit/' + blog.id); await p.waitForSelector('#pv', { state: 'attached' }); await p.waitForTimeout(900);
  await p.locator('.cm-box').evaluate(e => e.open = true); console.log('moderation rows:', await p.locator('.cm-row').count());
  await p.click('[data-cmset$=":hidden"]'); await p.waitForTimeout(500); console.log('comment hidden:', db.genius_comments[0].status);
  await p.click('[data-cmmode=review]'); await p.waitForTimeout(900); console.log('comment mode saved:', db.genius_sites.find(x => x.id === blog.id).data.commentMode);
  { const rs0 = db.genius_sites.find(x => x.kind === 'resume'), n0 = (rs0.data.pages || []).length;
    await p.click('[data-tab=pages]'); await p.click('[data-newpage="Contact"]'); await p.waitForSelector('#pgBody');
    await p.fill('#pgBody', 'Say hi! [my work](page:nowhere-here) and [home](home)'); await p.waitForTimeout(900);
    await p.click('#xferPage'); await p.waitForSelector('[data-xf]'); await p.click(`[data-xf="${rs0.id}"]`); await p.click('#xfCopy'); await p.waitForTimeout(900);
    const got = db.genius_sites.find(x => x.id === rs0.id).data.pages; console.log('page copied to resume:', n0, '->', got.length, '| body:', got[got.length - 1].body, '| toast:', await p.locator('.toast').last().textContent());
    await p.click('#backPages'); await p.waitForTimeout(300);
    await p.click('[data-tab=content]'); await p.click('#syncPick'); await p.waitForSelector('[data-sy]');
    await p.evaluate((id) => { const c = document.querySelector(`[data-sy="${id}"]`); c.checked = true; }, rs0.id); await p.click('#syGo'); await p.waitForTimeout(1200);
    const rsd = () => db.genius_sites.find(x => x.id === rs0.id).data;
    console.log('sync linked:', !!rsd().syncGroup, '| resume name now blog author:', rsd().name === db.genius_sites.find(x => x.kind === 'blog').data.author);
    await p.fill('[data-path=author]', 'Harper Sync'); await p.waitForTimeout(2500);
    console.log('sync push: resume name ->', rsd().name, '| toast:', await p.locator('.toast').last().textContent());
    await p.click('[data-tab=posts]'); await p.waitForTimeout(300); }
  // newsletter box + ad spot: added in the editor, dragged like stickers, working on the live blog
  { await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(300); await p.click('[data-tab=graphics]'); await p.click('[data-addw=sub]'); await p.waitForTimeout(500);
    await p.fill('[data-wv=title]', 'Join my list'); await p.waitForTimeout(700);
    console.log('subscribe box in preview:', await pv().locator('.g-sub b').textContent());
    await p.click('[data-addw=ad]'); await p.waitForTimeout(500); await p.fill('[data-wv=to]', 'https://sponsor.example'); await p.waitForTimeout(400);
    await p.click('[data-admode=code]'); await p.waitForTimeout(300); await p.click('[data-admode=""]'); await p.waitForTimeout(300);
    console.log('ad spot in preview:', await pv().locator('.g-ad .g-ad-l').textContent());
    await p.click('[data-addw=tip]'); await p.waitForTimeout(400); await p.fill('[data-wv=to]', 'https://ko-fi.com/harper'); await p.click('[data-tipc="1"]'); await p.waitForTimeout(700);
    console.log('tip button in preview:', await pv().locator('.g-tip.only .g-tip-b').textContent());
    const wsub = pv().locator('.g-w.edit:has(.g-sub)'); await wsub.scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
    const bx = await wsub.boundingBox(); const fb = await p.locator('#pv').boundingBox();
    const bl = db.genius_sites.find(x => x.kind === 'blog'), y0 = bl.data.stickers.find(k => k.w === 'sub').y;
    await p.mouse.move(bx.x + 30, bx.y + 20); await p.mouse.down(); await p.mouse.move(bx.x + 30, bx.y + 80, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(1200);
    console.log('subscribe box dragged:', bl.data.stickers.find(k => k.w === 'sub').y > y0);
    // an ad-network box too (stored directly), then visit the live blog
    bl.data.stickers.push({ w: 'ad', adMode: 'code', code: '<p id=x>ad</p><script>document.getElementById("x").textContent="ran"</script>', x: 50, y: 900, size: 300, h: 120 });
    const v2 = await ctx.newPage(); v2.on('pageerror', e => errs.push(e.message));
    await v2.goto(base + 'site.html?s=' + bl.slug); await v2.waitForSelector('form[data-gsub]');
    await v2.fill('form[data-gsub] input', 'Reader@Example.com'); await v2.click('form[data-gsub] button'); await v2.waitForTimeout(700);
    console.log('subscribed:', JSON.stringify(db.genius_subscribers.map(x => x.email)), '|', await v2.locator('.g-sub-msg').textContent());
    await v2.fill('form[data-gsub] input', 'reader@example.com'); await v2.click('form[data-gsub] button'); await v2.waitForTimeout(700);
    console.log('again:', db.genius_subscribers.length, '|', await v2.locator('.g-sub-msg').textContent());
    const fr = v2.locator('.g-adcode iframe'); console.log('ad code sandbox:', await fr.getAttribute('sandbox'), '| ran inside box:', await v2.frameLocator('.g-adcode iframe').locator('#x').textContent());
    console.log('sponsor link:', await v2.locator('.g-ad a').getAttribute('rel'), '| tip link:', await v2.locator('a.g-tip-b').getAttribute('href'));
    await v2.screenshot({ path: '/tmp/genius-30-widgets.png' }); await v2.close();
    await p.click('#subRefresh'); await p.waitForTimeout(800);
    console.log('owner sees subscribers:', await p.locator('.sub-list .tm-row').count());
    await p.click('[data-subdel="reader@example.com"]'); await p.waitForTimeout(600); console.log('subscriber removed:', db.genius_subscribers.length);
    await p.click('[data-tab=posts]'); await p.waitForTimeout(300); }
  // topics, search, scheduled posts and renamed-post links on the live blog
  { const bl = db.genius_sites.find(x => x.kind === 'blog'), ps = db.genius_posts.filter(x => x.site_id === bl.id);
    const pp = ps.find(x => x.published); await p.goto(base + '#/edit/' + bl.id + '/post/' + pp.id); await p.waitForSelector('#pTags');
    await p.fill('#pTags', 'Coffee, Tips'); await p.waitForTimeout(1200); console.log('tags saved:', JSON.stringify(bl.data.postTags[pp.id]));
    const old = pp.slug; await p.fill('#pSlug', old + '-new'); await p.waitForTimeout(1500); console.log('moved:', JSON.stringify(bl.data.moved));
    const future = new Date(Date.now() + 864e5 * 3).toISOString();
    for (let i = 0; i < 4; i++) db.genius_posts.push({ id: 'sch-' + i, site_id: bl.id, title: i ? 'Extra post ' + i : 'Future post', slug: i ? 'extra-' + i : 'future', body: 'hello there', excerpt: '', cover_url: '', published: true, published_at: i ? new Date(Date.now() - 864e5 * i).toISOString() : future, updated_at: new Date().toISOString() });
    const v3 = await ctx.newPage(); v3.on('pageerror', e => errs.push(e.message));
    await v3.goto(base + 'site.html?s=' + bl.slug); await v3.waitForSelector('.post-list');
    console.log('scheduled hidden:', !(await v3.locator('.post-list').textContent()).includes('Future post'), '| find bar:', await v3.locator('.g-find .g-q').count(), '| topics:', await v3.locator('.g-tags [data-tag]').count());
    await v3.click('.g-tags [data-tag="coffee"]'); console.log('topic filter shows:', await v3.locator('.post-list>li:not([hidden])').count());
    await v3.click('.g-tags [data-tag=""]'); await v3.fill('.g-q', 'extra post 2'); console.log('search shows:', await v3.locator('.post-list>li:not([hidden])').count());
    await v3.goto(base + 'site.html?s=' + bl.slug + '&p=' + old); await v3.waitForURL(/-new/); console.log('old link lands on:', v3.url().split('&p=')[1]);
    await v3.close(); db.genius_posts = db.genius_posts.filter(x => !String(x.id).startsWith('sch-')); await p.goto(base + '#/edit/' + bl.id); await p.waitForSelector('#pv', { state: 'attached' }); await p.waitForTimeout(600); }
  // languages: add Filipino, translate one text, readers switch with ?l=
  { const bl = db.genius_sites.find(x => x.kind === 'blog'); await p.click('[data-tab=publish]'); await p.click('summary:has-text("Languages")');
    await p.selectOption('#lgAdd', 'fil'); await p.waitForSelector('[data-tri]'); const src = await p.locator('.tr-src').first().textContent();
    await p.locator('[data-tri]').first().fill('Kumusta mundo'); await p.waitForTimeout(1200); await p.click('.modal [data-close]');
    console.log('langs saved:', JSON.stringify(bl.data.langs), '| translated:', bl.data.tr.fil[src] === 'Kumusta mundo', '| preview switch:', await p.frameLocator('#pv').locator('.g-langs a').count());
    const v4 = await ctx.newPage(); v4.on('pageerror', e => errs.push(e.message));
    await v4.goto(base + 'site.html?s=' + bl.slug + '&l=fil'); await v4.waitForSelector('.g-langs');
    console.log('live fil: html lang', await v4.evaluate(() => document.documentElement.lang), '| has translation', (await v4.content()).includes('Kumusta mundo'), '| links keep l:', await v4.locator('a[href*="l=fil"]').count() > 1);
    await v4.click('.g-langs a[hreflang=en]'); await v4.waitForLoadState(); console.log('back to en:', !(await v4.content()).includes('Kumusta mundo'));
    await v4.close(); }
  { const R2 = require('../render.js'); const bl = db.genius_sites.find(x => x.kind === 'blog'), ps = db.genius_posts.filter(x => x.site_id === bl.id);
    ps[0].body = '[toc]\n## Part one\nText[^1] %%my secret%%\n[^1]: Source'; const h = R2.renderBlog(bl.data, bl.template, ps, { view: 'post:' + ps[0].slug }).html;
    console.log('writing extras: toc', h.includes('g-toc'), '| footnote', h.includes('g-fns'), '| note hidden', !h.includes('my secret'), '| related', h.includes('Keep reading') || ps.length < 2); }
  // import an existing resume (docx, pdf, pasted text) and start from scratch
  for (const f of ['/tmp/r1.docx', '/tmp/r1.pdf']) {
    await p.goto(base + '#/sites'); await p.waitForSelector('[data-start=resume]'); await p.click('[data-start=resume]');
    await p.waitForSelector('[data-wm=import]'); console.log('continue editing offered:', await p.locator('[data-wcont]').count());
    await p.click('[data-wm=import]'); await p.setInputFiles('#imFile', f);
    await p.waitForSelector('#imUse', { timeout: 15000 }); console.log('import', f.slice(-4), 'found:', await p.locator('.im-found li').count(), '| warnings:', await p.locator('.im-warn li').count());
    await p.click('#imUse'); await p.waitForSelector('#pv', { state: 'attached' }); await p.waitForTimeout(900);
    const dd = site().data; console.log('imported:', dd.name, '|', dd.experience.map(x => x.role + '@' + x.company + ' ' + x.start + '-' + x.end).join('; '), '|', dd.education[0].school, '|', dd.skills, '|', dd.linkedin);
  }
  await p.screenshot({ path: '/tmp/genius-17-imported.png' });
  await p.click('[data-tab=content]').catch(() => {}); await p.waitForTimeout(300);
  console.log('month/year pickers:', await p.locator('[data-yr]').count(), '| work-here-now box:', await p.locator('[data-cur]').count());
  const cur = p.locator('[data-cur]').nth(1); await cur.evaluate(e => { e.checked = true; e.dispatchEvent(new Event('change')); }); await p.waitForTimeout(900); console.log('second job end after ticking:', site().data.experience[1].end);
  await p.locator('[data-mo="experience.1.start"]').evaluate(e => { e.value = 'Mar'; e.dispatchEvent(new Event('change')); }); await p.waitForTimeout(900); console.log('start after month pick:', site().data.experience[1].start);
  await p.click('#stTitle'); await p.keyboard.type('Marketing resume'); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  console.log('renamed:', site().title, '| name kept:', site().data.name);
  await p.goto(base + '#/sites'); await p.waitForSelector('[data-start=resume]'); await p.click('[data-start=resume]'); await p.click('[data-wm=scratch]');
  await p.fill('#wzName', 'Scratch Person'); await p.click('#wzMake'); await p.waitForSelector('#pv', { state: 'attached' }); await p.waitForTimeout(900);
  console.log('from scratch:', site().data.name, '| sample jobs:', (site().data.experience || []).filter(x => x.role).length, '| template', site().template);
  await p.screenshot({ path: '/tmp/genius-18-scratch.png' });
  // feedback to Tiffany from inside the Helper
  { await p.goto(base + '#/edit/' + site().id); await p.waitForSelector('#tourBtn'); await p.click('#tourBtn'); await p.waitForSelector('#hpFb'); await p.click('#hpFb');
    await p.waitForSelector('.sfb textarea'); await p.fill('.sfb textarea', 'The PDF button is hard to find'); await p.click('.sfb [data-send]'); await p.waitForSelector('.sfb h2:has-text("Thank you")');
    const f = db.site_feedback[0]; console.log('feedback sent:', f.site, f.kind, f.body, '| page', f.context.page.includes('#/edit/'), '| tool', f.context.tool); await p.click('.sfb [data-x]'); }
  // Genius in Filipino: menus, rail and helper switch; tools still work
  { await p.goto(base + '#/sites'); await p.waitForSelector('#navLang'); await p.selectOption('#navLang', 'fil'); await p.waitForSelector('#navLang'); await p.waitForTimeout(800);
    console.log('ui fil nav:', (await p.locator('#topnav').textContent()).replace(/\s+/g, ' ').trim(), '| lang', await p.evaluate(() => document.documentElement.lang));
    await p.goto(base + '#/edit/' + site().id); await p.waitForSelector('.st-rail'); await p.waitForTimeout(600);
    console.log('ui fil rail:', (await p.locator('.st-rail').textContent()).replace(/\s+/g, ' ').trim().slice(0, 80));
    await p.click('#tourBtn'); await p.waitForSelector('.helper'); console.log('ui fil helper:', await p.locator('.hp-tabs').textContent());
    await p.click('[data-hp=tools]'); await p.waitForSelector('.helper [data-hptab]'); await p.click('.helper [data-hptab=design]'); await p.waitForTimeout(400); console.log('tool still opens:', await p.locator('.st-rail [data-tab=design].on').count()); console.log('fil panel:', (await p.locator('#panelBody').innerText()).includes('Mga style kit'));
    await p.screenshot({ path: '/tmp/genius-19-filipino.png' }); await p.evaluate(() => localStorage.setItem('genius.ui', 'en')); }
  // lost-work guard: unsaved changes kept on the device come back after a crash; offline says so
  { const sid = site().id; await p.goto(base + '#/sites'); await p.waitForTimeout(400);
    const cur = JSON.parse(JSON.stringify(site().data)); await p.evaluate(([sid, d]) => localStorage.setItem('genius.draft.' + sid, JSON.stringify({ at: Date.now() - 1000, t: 'classic', d: Object.assign(d, { name: 'Draft Comeback' }) })), [sid, cur]);
    await p.goto(base + '#/edit/' + sid); await p.waitForSelector('#cOk'); console.log('draft offer:', await p.locator('.modal h2').last().textContent());
    await p.click('#cOk'); await p.waitForTimeout(1500); console.log('draft restored + saved:', site().data.name, '| draft cleared:', await p.evaluate((sid) => localStorage.getItem('genius.draft.' + sid) === null, sid));
    await ctx.setOffline(true); await p.evaluate(() => window.dispatchEvent(new Event('offline'))); await p.fill('[data-path=name]', 'Offline Name').catch(() => {}); await p.waitForTimeout(900);
    console.log('offline state:', await p.locator('#saveState').textContent());
    await ctx.setOffline(false); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(1500); console.log('back online saved:', site().data.name, '|', await p.locator('#saveState').textContent());
    await p.fill('[data-path=name]', 'Tiffany Test'); await p.waitForTimeout(1200); }
  console.log('errors:', errs);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
