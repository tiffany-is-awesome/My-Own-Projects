# The Goyu walkthrough video

`goyu-walkthrough.mp4` (repo root, next to `goyu.html`) is the 5-minute video behind **Settings → ▶ Watch the video**.

How it was made, so it can be re-recorded after the site changes:

1. `stage.html`: the real site in an iframe, inside a "camera" that pans and zooms, plus the pointer, the caption boxes and the title cards (built from Goyu's own clothing drawings, copied from the closet page).
2. `film.py`: drives the real site with Playwright and films it with Chrome's screencast (JPEG frames + timestamps). Waits for slow work (photo processing, building outfits) are cut out. The weather service is answered with an example (Manila, 29°C), and the AI service isn't reachable from the recording machine, so AI features are described, not shown.
3. `piano.py`: an original light, cheerful piano piece, synthesized from scratch (no samples), made to the video's length.
4. Join: `ffmpeg -f concat` over the frames at their timestamps → 30 fps H.264 (CRF 23), then add the music as AAC 160k.

Run from the repo root with `python3 -m http.server 8765` running there.
