# Photo check: Goyu flags photos that need retaking (dark, washed out, blurry, tiny, cut off, two pieces, nothing),
# leaves good photos alone, and lets you retake one photo or keep it anyway.
# Test photos are made from tests' sample photos by make_photos() (PIL), in /tmp/pc.
import sys, os
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
D = '/tmp/pc'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)

def make_photos():
    os.makedirs(D, exist_ok=True)
    src = Image.open('/tmp/goyu-e2e/photo-normal.jpg').convert('RGB'); jeans = Image.open('/tmp/goyu-e2e/photo-jeans.jpg').convert('RGB')
    W, H = src.size
    src.save(f'{D}/sharp.jpg', quality=90)
    src.filter(ImageFilter.GaussianBlur(radius=3)).save(f'{D}/softblur.jpg', quality=90)
    src.filter(ImageFilter.GaussianBlur(radius=max(4, W / 120))).save(f'{D}/blurry.jpg', quality=90)
    ImageEnhance.Brightness(src).enhance(0.18).save(f'{D}/dark.jpg', quality=90)
    ImageEnhance.Brightness(src).enhance(3.5).save(f'{D}/bright.jpg', quality=90)
    src.resize((W // 6, H // 6)).save(f'{D}/tiny.jpg', quality=90)
    src.crop((int(W * 0.3), int(H * 0.25), int(W * 0.7), int(H * 0.75))).resize((W, H)).save(f'{D}/cutoff.jpg', quality=90)
    bg = src.getpixel((5, 5)); two = Image.new('RGB', (W * 2, H), bg); two.paste(src, (0, 0)); two.paste(jeans.resize((W, H)), (W, 0)); two.save(f'{D}/two.jpg', quality=90)
    wall = (np.ones((H, W, 3)) * np.array([200, 196, 188]) + np.random.normal(0, 2, (H, W, 3))).clip(0, 255).astype('uint8'); Image.fromarray(wall).save(f'{D}/wall.jpg', quality=90)

make_photos()
EXPECT = {  # photo → the issue it should raise (None = no warning)
    'sharp': None, 'softblur': None, 'blurry': 'Blurry', 'dark': 'Too dark', 'bright': 'Washed out', 'tiny': 'Very small photo',
    'cutoff': 'Part of it is out of the photo', 'two': 'More than one piece?', 'wall': 'No piece found',
}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.autoDemoPhotos','off')"); pg.reload(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='+ Add clothes').first.click(); pg.wait_for_timeout(300)
    names = list(EXPECT)
    pg.locator('input[type=file][multiple]').set_input_files([f'{D}/{n}.jpg' for n in names])
    pg.wait_for_selector('.review', timeout=180000); pg.wait_for_timeout(600)
    thumbs = pg.locator('.review-thumb')
    ok('all photos read', thumbs.count() == len(names), str(thumbs.count()))
    for i, n in enumerate(names):
        thumbs.nth(i).click(); pg.wait_for_timeout(250)
        box = pg.locator('.photo-check')
        text = box.inner_text() if box.count() else ''
        want = EXPECT[n]
        if want is None: ok(f'{n}: no warning', box.count() == 0, text.replace(chr(10), ' ')[:120])
        else: ok(f'{n}: says "{want}"', want in text, text.replace(chr(10), ' ')[:160])
    ok('photos with problems are marked in the list', pg.locator('.review-thumb .thumb-warn').count() == sum(1 for v in EXPECT.values() if v))
    # Keep it anyway
    i_dark = names.index('dark'); thumbs.nth(i_dark).click(); pg.wait_for_timeout(200)
    pg.get_by_role('button', name='Keep it anyway').click(); pg.wait_for_timeout(200)
    ok('"Keep it anyway" hides the warning', pg.locator('.photo-check').count() == 0)
    # Retake: swap the blurry photo for a sharp one
    i_blur = names.index('blurry'); thumbs.nth(i_blur).click(); pg.wait_for_timeout(200)
    pg.locator('.photo-check input[type=file]').set_input_files(f'{D}/sharp.jpg')
    pg.wait_for_timeout(500); pg.wait_for_function("!document.querySelector('.review .loading-bar')", timeout=60000); pg.wait_for_timeout(400)
    ok('"Retake" reads the new photo, and the warning goes away', pg.locator('.photo-check').count() == 0 and pg.locator('.review-thumb').count() == len(names))
    # nothing warning offers to skip
    i_wall = names.index('wall'); thumbs.nth(i_wall).click(); pg.wait_for_timeout(200)
    ok('"No piece found" offers "Skip this one"', pg.locator('.photo-check').get_by_role('button', name='Skip this one').count() == 1)
    # saved pieces carry no check data
    pg.get_by_role('button', name='Skip this one').first.click(); pg.wait_for_timeout(200)
    pg.get_by_role('button', name=__import__('re').compile(r'to closet$')).click(); pg.wait_for_timeout(800)
    saved = pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).garments")
    ok('pieces are added, without the check notes stored on them', len(saved) >= 7 and not any('photoIssues' in g or 'aiPhoto' in g for g in saved), str(len(saved)))
    ok('no page errors', not errs, str(errs[:2]))
    b.close()
print('SUMMARY', sum(res), '/', len(res))
