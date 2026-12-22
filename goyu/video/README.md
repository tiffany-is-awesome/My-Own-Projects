# The Goyu walkthrough video

`goyu-walkthrough.mp4` (repo root, next to `goyu.html`) is the 2-minute, silent video behind **Settings → ▶ Watch the video**.

How it was made, so it can be re-recorded after the site changes:

1. `stage.html`: the real site in a rounded frame that pans and zooms like a camera, a big red dot that shows every tap (always visible), and numbered caption boxes in a band *under* the site (they slide sideways to stay under the dot, and never cover the site). Title cards use Goyu's own clothing drawings, copied from the closet page.
2. `film.py`: drives the real site with Playwright and films it with Chrome's screencast (JPEG frames + timestamps). Waits for slow work (photo processing, building outfits) are cut out. The weather service is answered with an example (Manila, 29°C); the AI service isn't reachable from the recording machine, so AI features are described, not shown.
3. Encode: `ffmpeg -f concat` over the frames at their timestamps, each duration divided by 1.2 (plays ×1.2), → 30 fps H.264, CRF 23, no audio.

Run from the repo root with `python3 -m http.server 8765` running there: `python3 goyu/video/film.py OUTDIR`.
