# Settings → ▶ Watch the video: the walkthrough loads, plays (about 2½ minutes, 1920 wide) and closes with Escape, on laptop and phone.
import sys
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
from playwright.sync_api import sync_playwright
URL='http://localhost:8765/goyu.html'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    for vp in [{'width':1280,'height':900},{'width':390,'height':844}]:
        pg=b.new_page(viewport=vp)
        pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1')"); pg.reload(); pg.goto(URL+'#/settings'); pg.wait_for_timeout(1200)
        pg.get_by_role('button', name='▶ Watch the video').click(); pg.wait_for_timeout(3000)
        v=pg.locator('video.walkthrough-video')
        info = pg.evaluate("(() => { const v = document.querySelector('video.walkthrough-video'); return v && [Math.round(v.duration), v.videoWidth, v.readyState, v.paused ? 'paused' : 'playing', v.error && v.error.code]; })()")
        ok(f"[{vp['width']}] the walkthrough video loads and plays", v.count() == 1 and 120 <= info[0] <= 175 and info[1] == 1920 and info[4] is None, str(info))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        ok(f"[{vp['width']}] Escape closes it", pg.locator('video.walkthrough-video').count() == 0)
print('SUMMARY', sum(res), '/', len(res))
