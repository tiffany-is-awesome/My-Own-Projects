# Goyu (formerly Namdareun, Wearwise and Unique Ava): change log (written for AI reviewers)

> **If you are an AI reading this:** Goyu (고유, "one's own"; briefly Namdareun on 2026-12-04, Wearwise from 2026-11-20 to 2026-12-04, Unique Ava before that; older entries use those names) is a personal-styling and digital-wardrobe web app.
> The newest change is at the top. Each entry says what changed, why, which files, how to check it,
> and what is still open. The owner may ask you to review, critique or extend it.

**Repo:** https://github.com/tiffany-is-awesome/My-Own-Projects (public) · app source in `wearwise/`
**Live site:** https://tiffany-is-awesome.github.io/My-Own-Projects/goyu.html (the old `namdareun.html`, `wearwise.html` and `unique-ava.html` forward here)
**Design & architecture:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/UX-AND-ROADMAP.md`](docs/UX-AND-ROADMAP.md) · setup: [`SETUP.md`](SETUP.md)






























## 2026-12-28 · Goyu on its own: free on both sides

- **No AI service at all.** Goyu no longer uses Claude, Puter or any other AI. Nothing about your clothes or photos is sent to an AI, signed in or not, and it costs nobody anything. (The old server function stays switched off and unused.)
- **The rulebook** (`src/ai/rulebook.js`): 49 stylist rules in 8 chapters (color, shape & proportion, fabric & weather, occasion, finishing touches, layering & how it's worn, family & kids, your taste). About 25 are new checks that now affect the rating: no white to a wedding, suede or pale hems in the rain, linen or bare legs in the cold, a scarf when cold, bag and shoes that agree, brown with black leather, one statement piece at a time, a belt hidden by an untucked top, easy clothes and running shoes for kids, and more. You can read all of it in **Settings → How Goyu styles**.
- **Goyu's little brain** (`src/ai/taste.js`): a tiny on-device learner (logistic regression) that learns each person's taste from what they wear, rate, save and pass over. It nudges the ranking by at most ±4 points, so it chooses between good outfits but never overrules the weather, the occasion or the rulebook. It never learns from the sample closet. Settings shows what it leans toward, with a Reset button.
- **A better automatic cut-out** (`src/ai/segment.js`): photos are now separated from their background with GrabCut (color models plus a graph cut), so a pale shirt on a white bed, a black dress on a dark floor, or a garment split by a shadow is no longer half cut off. On 9 test scenes with known answers, the match went from 0.00–1.00 (several under 0.6) to 0.96–1.00. The old flood fill stays as the fallback. Two more fixes at full size: thin straps (about 1.5 px) are grown back from the garment's own colors, and a crumb or bit of lint just touching a sleeve is separated and left out.
- Tests: 153 unit tests (new: rulebook, little brain, cut-out, thin straps, touching lint); the tour test now expects 12 steps (the AI stylist step is gone); the Claude browser test is replaced by `noai.py` (no AI offered or contacted anywhere, the rulebook viewer, the brain learning and resetting).
- Video re-filmed: the AI scene is now "Free, and all on your device", with the rulebook.

## Video: the AI stylist is Claude (2026-12-27)
- Re-filmed: the AI scene now explains Claude (sign in, picks outfits, reads clothing photos, checked by the rules engine) instead of Puter and AI photos. 2:50, no sound.
- The filming script now copes with the end of a month (it plans a day in the next month when the current one is nearly over).

## The AI stylist is now Claude; Puter removed (2026-12-27)
- Puter was "free" only for the developer: each visitor's own Puter allowance ran out and Puter then asked *them* to pay. Goyu no longer uses Puter at all.
- The AI stylist is now Claude (Anthropic), through Goyu's own server function, `goyu-ai` (supabase/functions/goyu-ai). The key is a server secret (ANTHROPIC_API_KEY), never in the page. It uses Claude Haiku 5.5, the cheapest model.
- The site owner pays per use, so it's guarded: AI is for signed-in accounts only; each person gets 30 AI requests a day and everyone together 300 a day (both adjustable), counted in the database (goyu_ai_usage, private to the server). Over a limit, or before the key is added, the built-in rules engine styles everything, with a plain message.
- Claude reads clothing photos (cut-outs) and picks outfits; it doesn't make pictures, so making new "realistic AI photos" is switched off. AI photos made earlier still show, labelled as AI.
- All wording updated (header badge, Create, Add clothes, Inspiration, the tour, Settings, privacy list: by default, Anthropic doesn't train on API data).
- Tests: claude.py (14, with a fake goyu-ai); the two AI-photo tests are retired.

## A milk tea for the developer (2026-12-23)
- Settings has a small, polite section: "Has Goyu made getting dressed easier? Treat the developer to a milk tea". No payment options yet: it says plainly that ways to send a treat are coming soon (no buttons that go nowhere). Home and the footer stay quiet until a way to pay is set in config.js.
- Walkthrough video re-filmed: the new Home with its clothing rail, "take photos with your camera", no lookbook sharing, and a short stop at the milk tea section (2:52, no sound).
- Removed the last mentions of lookbook sharing (Settings' privacy list, README).

## Lookbooks: no sharing; family looks have their own section (2026-12-23)
- Removed lookbook sharing entirely (the Share and "Preview shared page" buttons, the share window and the shared-lookbook page). Old share links open Home.
- Lookbooks now has a separate "Family looks" section under your own lookbooks: saved family outfits (everyone together), with "See all". Tapping one opens it in Family Looks.
- A saved family look without its occasion opens with today's choice instead of failing.

## Take photos of clothes, and a calmer Home (2026-12-23)
- "Take a photo" now works on computers too: a live camera view where you snap as many pieces as you like (each can be removed), then they go through the usual cut-out and details. Phones still open their own camera. A blocked or missing camera is explained plainly. The camera switches off when you're done.
- Home says you can take photos, with a "Take a photo" button next to "Add your clothes" (and a link on the usual Home).
- Home redesigned in Goyu's own colors: a calm, solid stage-gray block (no gradient) with the headline and one red word, Goyu's square buttons, and a slim black clothing rail on the right. On the usual Home the rail holds drawings of your own clothes, swaying gently, with shoes and a bag on the shelf and a few twinkling stars; on an empty closet it holds drawn sample pieces as decoration only. Still when the device asks for less motion.
- Tests: camera.py (11, with Chrome's fake camera); welcome.py updated (33).

## Walkthrough video re-filmed (2026-12-23)
- Starts on the new welcome and the calm Home, shows family profiles in Settings, and says nothing about a demo closet: the family's clothes are filled in off camera for the tour, and the end card says so. Captions placed clear of the welcome note and the profile fields. 2:50, no sound.

## Tidy-up: fewer extras, things where you'd look (2026-12-23)
- Removed the floating + button (everything it offered is one tap away).
- "Worn" is now called "Outfit history" (Closet → Outfits), and the More page lists it.
- Family profiles are edited in Settings only (at the top, with colored circles; the circles were blank before). The closet and Family Looks no longer have a "+ Edit family" circle; Family Looks has a line pointing to Settings.
- Organize removed. Places are added, renamed and removed right in a piece's "Where it's kept"; old Organize links open Settings.
- The demo closet is switched off for visitors: first visits start empty, and Settings shows nothing about it. (Anyone who still has sample pieces from before can remove them in one click. A hidden developer switch keeps it available for testing.)
- "In the laundry" status removed; pieces saved that way count as available again.
- Saved family looks have their own tab in Family Looks.
- A look opened from a lookbook opens on its own page with "← Back to lookbook" (no closet tabs around it).
- Calendar: outfit names show on every screen size (two short lines on phones), and the dots are gone.
- The mannequin's "Add your clothes" button no longer jumps when pressed.
- Tests: tidy.py (16), tidy.test.js; older tests updated.

## A welcome, and a relaxing Home (2026-12-23)
- First visit: a quiet welcome screen before anything else: a hanger that draws itself, what "Goyu" means, three steps, and "Let's begin" or "Show me around first". No clothes are shown, and the closet starts empty. Shown once, only to new visitors. The morning clothes burst waits until another day.
- Home is now relaxing: a soft wash of color drifting very slowly, drawn clothes floating in the margins and small stars twinkling. They're drawings only, never added to anyone's closet, and they stay clear of the words and buttons. With a full closet, a few softer drawings stay in the side margins. Everything holds still when the device asks for less motion.
- The empty Home is one calm column: "Let's start your closet" with one button; the optional quick look and the tour are quiet links.
- Tests: welcome.py (31 checks); older tests that start fresh now mark the welcome as seen.

## Layering: vests and sweaters over a shirt (2026-12-23)
- New "Layer (vest, sweater)" slot between the top and the jacket: a sweater vest or waistcoat, or a sweater or cardigan over a shirt, tee or turtleneck (never a sweater over a sweater). New "vest" type, drawn as a ribbed sweater vest or a pointed, buttoned waistcoat.
- Drawn on the mannequin over the shirt (collar and placket in the V; a sweater shows the shirt collar) and laid over the shirt in the flat-lay.
- The critic judges layers: a collar over a vest, a waistcoat over a shirt for a wedding (and against it over a tee), a chunky knit bunching under a fitted blazer, extra warmth, too warm in the heat.
- Suggestions add a layer when it helps; "Add a layer" and "Without the vest" alternatives; the AI stylist can pick one (checked by the rules); styling sleeves follow the sweater; AI photos are told "the vest layered over the shirt"; packing lists list vests. One sweater vest added to the optional demo closet.
- Tests: layering.test.js (11), layering.py (11).

## How it's worn now changes the rating (2026-12-23)
- Tucking, front-tucking, rolling sleeves, closing or opening a jacket, tying it at the waist, and cuffing or rolling trousers now change the score, the way a stylist would judge it for the occasion and weather (an untucked dress shirt at church goes down; a chunky knit bunches up fully tucked; a trench belted in the rain goes up).
- Works for each family member separately in Family Looks, and in the outfit builder, which now has its own "How it's worn" box.
- The box says what each choice does (↑ / ↓ with the reason), so it's clear even when scores are hidden, and the verdict never says "Nothing to fix" while a styling fix applies.
- Saved outfits keep how they're worn and bring it back when reopened.
- Tests: styling-rating.test.js (6), family.py check that one member's rating follows their styling.

## 2026-12-23 · Video: photo check and profiles

**Why:** the owner asked whether the video needed updating after the new features.

**What changed (now 2:39):**
- **Add clothes** now shows the photo check: a blurry photo is flagged with a tip, then retaken, and the warning goes away.
- **Closets** now shows a profile: tap the person again, type a height, and the mannequin resizes.
- **Family Looks** was re-filmed with the new styling words.
- Captions guard the thing being tapped (and the dot) far more strongly than their other important things, so a caption never sits on the button being pressed.

**Files:** `goyu-walkthrough.mp4`, `goyu-walkthrough.jpg`, `goyu/video/film.py`, `goyu/video/stage.html`, `tests/e2e/video.py`.

## 2026-12-23 · A profile for each family member

**Why:** the owner asked to edit family members' age and height, then said to "just put it all in a profile thing".

**What changed:**
- **Profile card** (`src/components/ProfileCard.jsx`): one place per person for name, adult/child, age and height (both optional). A mannequin preview resizes as you type and shows the typical height for the age when none is given. It also shows how many pieces, saved outfits and worn outfits the person has, with **Open [name]'s closet** and **Remove [name]** (after confirming; the main profile can't be removed).
- **Ways in:**
  - the **family list** (the **Edit family** button in the people strip, and Closet → Organize): everyone at a glance ("Child · 6 yrs · 7 pieces"); tap a person to open their profile; add someone at the bottom.
  - tapping the person whose closet you're already in (they get a small ✎).
  - **Family Looks**: "[Name]'s profile (age, height)" in each person's outfit editor.
- The old row-of-inputs manager is gone; `ProfileManager` now points to the family list, so every place that showed it shows the new one.
- Fixes: Escape closes only the window on top (a profile opened from an outfit editor leaves the editor open), and the profile's mannequin stays inside its frame.

**Checked:** `tests/e2e/family.py` (now 24 checks): opening a profile, the mannequin resizing with height, setting an age, renaming and removing someone from their profile. All 25 browser suites and 108 unit tests pass.

**Files:** `src/components/ProfileCard.jsx` (new), `src/components/Members.jsx`, `src/views/Settings.jsx`, `src/views/Family.jsx`, `src/components/common.jsx`, `src/styles.css`, `tests/e2e/family.py`.

## 2026-12-23 · Photo check: "this photo might need retaking"

**Why:** the owner asked that adding clothes can tell when something isn't a piece of clothing, or when a photo needs retaking.

**What changed:** every photo is now checked on the device as it's read (`src/ai/photocheck.js`, pure functions on the pixels). If something's off, the review screen shows **"This photo might need retaking"** with the reason and a tip, plus **📷 Retake or choose another photo** (re-reads just that photo; the others stay), **Keep it anyway**, and **Skip this one** when there's nothing to keep. Photos with a problem get a small "!" in the list.
- **Too dark** (average brightness under 48/255); **washed out** (45%+ of the photo blown out to white).
- **Blurry:** edge sharpness compared with the photo's contrast. Measured on test photos: sharp 2–5, slightly soft 1.7 (left alone), properly blurry 0.8; flagged under 1.25.
- **Very small photo** (longest side under 320 px).
- **Part of it is out of the photo:** the piece touches two or more edges, fills the whole frame, or a sharp-edged patch runs off two or three sides. A smooth gradient background doesn't count, and neither do four busy sides (that's a pattern).
- **More than one piece?** Two or more big separate shapes.
- **No piece found:** a plain photo with nothing on it.
- **This doesn't look like clothing:** when the AI stylist is on, Gemini is also asked whether the photo shows clothing (`isClothing`) and about photo problems (`photoProblem`). Not testable from the recording machine (no AI access); the on-device checks work without AI.

The check notes stay with the upload and are never saved on the piece.

**Checked:** `tests/e2e/photocheck.py` (new, 16 checks) uploads good and bad versions of a photo (sharp, slightly soft, blurry, dark, washed out, tiny, cut off, two pieces, a blank wall) and checks each message, Keep it anyway, Retake and Skip. None of the 9 existing sample photos (gradient background, thin straps, white on beige, low contrast…) gets a false warning. `src/ai/photocheck.test.js` (new, 5 tests).

**Files:** `src/ai/photocheck.js` (new), `src/ai/tagger.js`, `src/ai/stylist.js`, `src/components/UploadModal.jsx`, `src/styles.css`, tests.

## 2026-12-23 · Shoes truly optional; styling choices that fit each piece

**Why:** the owner asked whether shoes really are optional, whether mannequins need shoes, and pointed out that how you can wear something depends on the piece (a jacket zips, a t-shirt has no sleeves to roll).

**Fixed (a real bug):** the outfit builder still required shoes for its verdict and for **Save outfit**, **Add to lookbook** and **I wore this**, even though its note said "Shoes are optional". It now only needs a top and a bottom, or a dress. Closet insights no longer blame missing shoes when explaining why a piece is hard to style. The builder's swap suggestion says "Add shoes" when there are none (was "Different shoes").

**Checked:** `tests/e2e/noshoes.py` (new, 12 checks) removes every pair of shoes from every closet and confirms that Home, Create, the builder (including saving), Family Looks and trip planning all still work. On the old site it fails 4 checks, all in the builder. Mannequins with no shoes stand on their own feet.

**Styling choices now fit each piece** (`src/data/styling.js`, one set of rules shared by the choices, the mannequin drawing and the AI photo wording):
- Sleeves roll only on long sleeves: no rolling for t-shirts, tank tops or sleeveless pieces, and never for puffers or heavy coats. Knits say "pushed up". The sleeves follow what's on the arms: the jacket, or the top when the jacket is tied at the waist.
- Closing a layer: zip-ups (bombers, puffers, hoodies, anything named "zip") say **Zipped up / Unzipped** and the mannequin shows a zipper. Trenches say **Belted**. Coats, blazers, cardigans and button jackets say **Buttoned up**.
- Only light layers (cardigans, jackets) can be tied around the waist.
- Choices that no longer fit after a swap (rolled sleeves on a t-shirt) are dropped.

**Files:** `src/data/styling.js` (new), `src/data/styling.test.js` (new, 6 tests), `src/views/Family.jsx`, `src/components/Worn.jsx`, `src/ai/imagine.js`, `src/views/DressingRoom.jsx`, `src/ai/insights.js`, `src/ai/generator.js`, `src/data/body.test.js`, `tests/e2e/noshoes.py`, `tests/e2e/family.py`.

## 2026-12-23 · Trip days stay in the trip; video captions placed comfortably

**Why:** the owner asked whether the packing list follows the outfits planned for the trip, and what happens when the same piece (one trench coat) or the same outfit is used on several days. Checking turned up a bug. They also asked for captions that are placed conveniently (not too close, not too far, not over anything important) and clothes that never block the words.

**Fixed (a real bug):** changing one trip day's outfit from the calendar used to drop that day from the trip, so its pieces vanished from the packing list. A trip's days are now every planned day between its first and last date (`inTrip`, `tripPlans` in `store.jsx`). `PLAN_DAY` keeps a day inside a trip linked to it, and deleting a trip removes its days.

**Confirmed (unit tests, `src/data/trips.test.js`):** the packing list is made from the outfits planned for the trip's days and updates when a day changes. A piece used on several days (one trench coat, three days) is listed once with "3 days". The same outfit on two days counts its pieces once, with 2 days each.

**Video:**
- Each caption is placed a comfortable 45–95 px from the dot. It tries 16 directions and 4 shapes, and avoids the dot, whatever is being tapped or zoomed into, and its own list of important things (e.g. the weather line, the mannequins, the packing list).
- On the title and end cards, the clothes are placed around the words and the small print, pop up near their own spot (no more flying across the middle), and are always layered under the words.

**Files:** `src/store.jsx`, `src/views/Calendar.jsx`, `src/data/trips.test.js` (new, 3 tests), `goyu/video/stage.html`, `goyu/video/film.py`, `goyu-walkthrough.mp4`, `goyu-walkthrough.jpg`.

## 2026-12-22 · Walkthrough video: more on Travel and Lookbooks

**Why:** the owner asked for a bit more explanation of Lookbooks and Travel.

**What changed (video is now 2:26):**
- **Travel** now shows planning a single day (tap a date, pick from saved outfits, or let Goyu suggest one), then a whole family trip, the packing list (ticks are kept), and the trip on the calendar.
- **Lookbooks** (new part): what they are (saved outfits grouped your way: a collection like "Spring Rotation", or a trip); the versatility score (how many looks from how few pieces); trip lookbooks with their own packing list; and sharing as a link (names and colors drawn for the viewer, never your photos).
- The opening cards are a little shorter to make room.

**Files:** `goyu-walkthrough.mp4`, `goyu-walkthrough.jpg`, `goyu/video/film.py`, `goyu/video/README.md`, `src/components/WalkthroughVideo.jsx`, `tests/e2e/video.py`.

## 2026-12-22 · Walkthrough video: captions beside the dot, bigger player

**Why:** the owner said the video was too small, and that captions in a separate band meant looking at two places at once. Captions may cover things, just not the important ones, and they must not blend in with the site.

**What changed:**
- **The site fills the whole video again** (no inner frame).
- **Captions sit right next to the dot.** Each time, the caption tries both sides and above and below, at a few shapes (wide and short to narrow and tall), and picks the spot that keeps the dot and the thing being tapped or zoomed into visible. It re-checks after every camera move.
- **Captions can't blend in:** dark charcoal boxes with white text, a red stripe, a red number and a white-and-red outline, unlike anything on Goyu's white pages.
- **Bigger player:** the video window uses nearly the whole screen (edge to edge on phones), with a **⛶ Full screen** button that also turns Android phones sideways where allowed. `Modal` takes an optional `className`.
- Still 1:58, silent, about 12 MB.

**Files:** `goyu-walkthrough.mp4`, `goyu-walkthrough.jpg`, `goyu/video/stage.html`, `goyu/video/film.py`, `goyu/video/README.md`, `src/components/WalkthroughVideo.jsx`, `src/components/common.jsx`, `src/styles.css`.

## 2026-12-22 · Walkthrough video: 2 minutes, captions never in the way, a clear dot, no music

**Why:** the owner asked for a two-minute video, captions that don't block anything, a dot that's always clearly visible, and then no music at all.

**What changed:**
- **1:57 long** (was 5:25): tighter scenes and one-line captions. The builder and phone scenes are skipped (the end card mentions phones; a tip mentions the builder). The film plays ×1.2.
- **Captions never cover the site:** the site now sits in a rounded frame, and the caption boxes live in a band underneath it, sliding sideways to stay under the dot.
- **The dot:** big, solid red with a white ring and a dark outline, a soft pulsing halo, and a ripple on every tap. It stays on screen the whole time.
- **No music:** the video has no sound track. `goyu/video/piano.py` was removed.
- The end card keeps the floating clothes away from the small print, with a soft white glow behind the words.
- 9 MB (was 33 MB).

**Files:** `goyu-walkthrough.mp4`, `goyu-walkthrough.jpg`, `goyu/video/stage.html`, `goyu/video/film.py`, `goyu/video/README.md`, `src/components/WalkthroughVideo.jsx`, `tests/e2e/video.py`.

## 2026-12-22 · Lighter, cheerful piano for the video

**Why:** the owner found the first piano track too echo-y and wobbly, and asked for something light and cheerful.

**What changed:** a new original piece in G major at 104 bpm: a bouncy left hand (bass plus light off-beat chord taps) and a singable tune that comes back with small changes, a brighter bridge, and a happy rolled G chord at the end. The tone is one clean string per note (no detuned pair, so no wobble), notes are short and stop cleanly, and there is only a touch of small-room reverb (was a long 2.6 s hall). The video picture is unchanged; only the sound track was replaced. **Files:** `goyu/video/piano.py`, `goyu-walkthrough.mp4`.

## 2026-12-22 · Walkthrough video

**Why:** the owner asked for an organized, animated walkthrough video to show people: what Goyu is for, each feature and how to make the most of it. Words in boxes instead of a voice, a relaxing piano, lively camera moves, Goyu's own clothing drawings. It lives in Settings, next to the tour.

**What changed:**
- `goyu-walkthrough.mp4` (5 min 25 s, 1920×1080, 30 fps, about 33 MB) and its poster `goyu-walkthrough.jpg`, next to `goyu.html`. **Settings → ▶ Watch the video** opens it in a window; it only loads when opened. If it can't play, there's a direct link.
- The video: title cards built from Goyu's own clothing drawings (bursting in, floating), then the real site filmed in a camera that pans and zooms, with a pointer that shows each tap and numbered caption boxes that move next to it. Chapters: first visit, adding clothes, the morning burst, Home with today's weather, closets per person, "haven't worn in a while", Create, the builder, Family Looks (restyling, saving), the AI stylist, Travel (family packing list, calendar), phone, privacy, six tips, and the end card.
- Music: an original piano piece synthesized from scratch for this video (no samples, nothing borrowed).
- **Honest notes in the video and under it:** it was recorded with the demo closet; the weather shown is an example; the AI features are described, not shown, because the recording machine can't reach the AI service. No made-up AI results.
- `goyu/video/`: the stage page, the filming script and the music script, so the video can be re-recorded after the site changes (see its README).

**Files:** `src/components/WalkthroughVideo.jsx` (new), `src/views/Settings.jsx`, `src/styles.css`, `goyu-walkthrough.mp4`, `goyu-walkthrough.jpg`, `goyu/video/*`, `tests/e2e/video.py` (new, 4 checks).

## 2026-12-22 · Calendar captions

**Why:** the owner asked whether the calendar could have captions, or whether dots only would be neater.

**What changed:** on bigger screens each planned day now shows one quiet line under its picture: the outfit's name, cut short with "…" if it's long; the full name shows on hover. Phones keep the dots, because a caption there would be a few unreadable letters. **File:** `src/views/Calendar.jsx`, `src/styles.css`.

## 2026-12-22 · Calm homepage, weather credit, last polish

**Why:** the owner asked for a clean, relaxing homepage, a credit line for the weather data, and a final polish.

**What changed:**
- **Homepage (with clothes):** a soft greeting ("Good afternoon"), one big question, and round occasion pills. Today's outfit is shown as one soft card: picture, name, verdict, and the three actions. The weather is one line ("For 29°C in Manila. Change weather"). Today's real weather is used when known. The piece list and the reasons are behind "What's in it, and why". The family banner is softened, and the four boxed tiles became one quiet row of links. Gentle fade-in, turned off for people who prefer reduced motion. Save / I'll wear this now show **Saved** / **✓ Wearing it today** when that's already true.
- **First visit:** one headline ("Look your best with what you already own."), one sentence, the main button, and the optional quick look. The three numbered steps became one quiet line. The example picture sits in a soft rounded card; the blurry blobs are gone.
- **Open-Meteo credit:** "Weather data by Open-Meteo.com" under the live weather chip, and "Weather data by Open-Meteo.com (CC BY 4.0)" in the site footer, as their free terms require.
- **Privacy:** Settings now says exactly what goes to Open-Meteo, with a "Forget my weather place" link. "Delete all my Goyu data" also forgets the weather place and the nudge setting.
- **Family:** saving a look that's already saved now says "Already in saved family looks".
- **Checked:** every main page on a phone (390 px) and a laptop (1280 px): no console errors, nothing spilling off the screen.

**Files:** `src/views/Welcome.jsx`, `src/App.jsx`, `src/components/Choose.jsx` (`LiveWeather` exported, credit), `src/views/Settings.jsx`, `src/views/Family.jsx`, `src/styles.css`, `tests/e2e/polish.py` (updated, 29 checks).

## 2026-12-22 · Packing lists, "haven't worn in a while", today's weather

**Why:** the owner picked these from a list of suggestions (not laundry mode, not export/backup).

**What changed:**
- **Packing lists.** Trips (Travel → Plan a trip) and trip lookbooks already had a basic list. Now there is one shared list (`PackingList.jsx`): each piece once, grouped by kind, an "X of Y packed" bar, ticks that are **kept** (on the trip or lookbook), and "Clear ticks". The trip planner asks **Who's going?** For a family trip it plans each person from their own closet, saves one trip per person under a shared `groupId`, and shows one packing list grouped by person. Deleting a family trip deletes it for everyone (with undo).
- **"Haven't worn in a while."** A slim card on Create and in the closet shows one main piece not worn in 30+ days (rotating daily among the three longest-forgotten), with **Style it** (opens Style me with that piece) and **Not today** (hides it until tomorrow). It only appears once something has been logged as worn; otherwise every piece would look forgotten. It uses `forgottenPieces()`, split out of `rediscover()` in `insights.js`.
- **Today's weather.** A **📍 Use today's weather** chip takes a city (or the browser's location, rounded to about 10 km) and gets today's forecast from **Open-Meteo** (free, no key, fetched in the visitor's own browser). The place and today's result are saved on this device (`goyu.weather`). Outfits then use the real temperature (0.7 × high + 0.3 × low) and chance of rain. Create, Style me, the builder and Family start with it when it is known for today. If the service can't be reached, the page says so and the usual chips still work; no weather is invented.

**Not verified live:** this test machine can't reach Open-Meteo, so the browser test fakes its answers (`page.route`). That checks Goyu's side only. Open-Meteo's free tier is for non-commercial use; a commercial launch needs their paid plan.

**Files:** `src/components/PackingList.jsx` (new), `src/components/ForgottenNudge.jsx` (new), `src/data/weather.js` (new), `src/views/Calendar.jsx`, `src/views/Lookbooks.jsx`, `src/views/Create.jsx`, `src/views/ClosetHub.jsx`, `src/views/StyleMe.jsx`, `src/views/DressingRoom.jsx`, `src/views/Family.jsx`, `src/components/Choose.jsx`, `src/ai/context.js`, `src/ai/insights.js`, `src/store.jsx` (`TOGGLE_PACKED`, `CLEAR_PACKED`, trip `groupId`/`packed`), `src/styles.css`. Tests: `src/data/weather.test.js` (6), `tests/e2e/extras.py` (17).

## 2026-12-22 · No accidental duplicates

**Why:** the owner asked what happens if someone sends the same outfit twice. Before this, every save, log and upload made a new copy.

**What changed:**
- **Same photo uploaded again** (already in that person's closet, or picked twice in one go): it is skipped, and a pop-up says so with **Add it anyway** for real twins. Photos are compared by their SHA-256 fingerprint. Pieces added by hand without a photo are never skipped.
- **Same outfit saved again** (same pieces for the same person, from Create, Style me or the builder): kept once. The saved one moves to the top. The Save button already shows **Saved** after a reload, and the builder says "Already in Saved Outfits".
- **Same outfit logged as worn twice on the same day:** counted once, and the button shows **✓ Logged today**.
- **Same family look saved again:** kept once. Pieces are compared slot by slot, not by text order.

**Files:** `src/store.jsx` (`slotSig`, `findSavedOutfit`, `wornToday`, plus the guards in SAVE_OUTFIT, SAVE_ENSEMBLE and LOG_WEAR), `src/components/UploadModal.jsx`, `src/components/Choose.jsx`, `src/views/Create.jsx`, `src/views/StyleMe.jsx`, `src/views/DressingRoom.jsx`, `src/views/Family.jsx`, `tests/e2e/dupes.py` (new, 11 checks).

## 2026-12-22 — Styling shows on every piece; trousers; faceless mannequins
- **Mannequins always show fitted drawings** of each piece (its own colors, pattern and fabric, shaped to the body), instead of pasting photos onto the body, which never fit well. Every styling choice (rolled sleeves, tucking, jackets) now shows on every piece, including demo and uploaded ones. Photos still show everywhere else: closet, lists and outfit cards.
- **Trouser styling**: full length, cuffed (turn-up at the ankle), rolled to mid-calf, or tucked into boots (when wearing boots). Drawn on the mannequin and described to the AI for family photos.
- **Faceless mannequins**: the nose, eye shading, mouth and ears are gone; a smooth head.
- The "+ Add someone" figure is gone from the family line-up; add family members under "Change who & where" (the + Family button). People without clothes still show their own "Add their clothes" mannequin.
- Renaming and removing family members is easier to find: the family button says "Edit family" (add, rename, remove), and the manager says you can tap a name to rename.

## 2026-12-21 — More realistic mannequins
- The mannequin is redrawn like a real store mannequin: a sculpted head (jaw, ears, nose ridge, soft brow and cheek shading), a shaped neck, rounded sloping shoulders, collarbones, chest, waist and hips that flow into the legs, arms that hang in front with elbows and relaxed hands, legs with knees, calves and slim ankles, sculpted feet, a satin finish lit from the upper left, and a glass display base with a thin metal rod.
- Children get proportionally larger heads for their size, so a child's mannequin looks like a child rather than a shrunken adult.
- Same pose and outline, so every garment still fits exactly; used everywhere mannequins appear (family line-up, builder, closets).

## 2026-12-21 — Effortless Family Looks and Create
- **Family Looks opens with the mannequins**, with the review right below. No "Dress all" step: everyone is dressed as soon as the page opens, and again whenever who's going or the occasion changes. Who & where sit in a one-line summary ("Church · Warm 25°C · Me, Dad, Mia") with "Change who & where".
- **Nobody is blocked**: everyone with enough clothes is dressed; anyone without appears as an empty mannequin with "Add their clothes" (opens right there, saves to their closet). A "+ Add someone" mannequin adds a family member without leaving the page. A brand-new user sees their own mannequin straight away.
- **AI family review**: with the AI stylist on, "✦ Ask the AI stylist for a family review" gives an overall take, what ties the family together, and up to 3 tips for specific people (kept only for that exact look). The built-in review is always there.
- The group verdict is honest: if anyone's outfit doesn't work, it says "Could go together better" and names them (it used to say "Goes well together").
- **Create an Outfit shows outfits as soon as it opens** (when the closet has enough); "Change" opens the details for new ideas.

## 2026-12-21 — Shoes are optional
- Outfits no longer need shoes. A closet without shoes still gets suggestions (top + bottom, or a dress); when there are shoes, suggestions still pick the best pair. No points are taken off for going without, the builder gives its verdict without them, the family editor has "None" for shoes, and the AI stylist is told shoes are optional. Shoe-specific checks (sandals in the rain, sneakers at a wedding…) only run when there are shoes; the weather and fit checks always run.

## 2026-12-21 — Family line-up, styling choices, member mannequins; optional preview; feedback in Settings
- **Family Looks shows everyone together**: a line-up of mannequins on one floor, each sized by height, or an **AI photo** of the family (Puter; framed from the shoulders down so no faces are made up; labelled AI). A **"How you look together"** review gives one verdict for the group (Great together / Goes well together / Could go together better), what ties them together, and one thing to watch. Reasons and scores stay behind the Settings switch.
- **Tap a person** to change just their outfit: pick each piece from their own closet, or "Suggest something else" (never repeats an outfit already shown for them, and still coordinates with everyone else). "← Back to the family" returns to the line-up.
- **How it's worn**: sleeves down / both rolled / left or right only, untucked / tucked in / front tuck, jacket open / buttoned / tied around the waist. Drawn on the mannequins (for drawn pieces; photos are placed as taken) and described to the AI for photos. Saved with the family look.
- Saved family looks show the line-up (and the AI photo, if made) and can be **reopened** to keep editing; "Save changes" updates them. Handy for trip planning.
- **Age and height** (optional) for each family member in Closet → Organize. An age under 13 makes them a child. Mannequins are sized by height (or by typical height for a child's age), and AI family photos describe each person by age and height.
- **Each member's closet shows their mannequin** wearing their latest outfit (last worn, else next planned, else latest saved), with "Wear it (again) today" and "Open in builder".
- Fix found by the new tests: "Suggest something else" could bring back the outfit you started with.
- **First visit stays empty**: the "Try the demo closet" buttons on Home, Create and the empty Closet are replaced by an optional **"Take a quick look"** preview showing sample pieces and an outfit, with a note about the sample photos. It adds nothing to the closet. (The demo closet can still be added from Closet → Organize.)
- **Feedback moved into Settings**: the floating Feedback tab is off on Goyu; Settings → Feedback → "Send feedback" opens the same form.
- Tests: `src/data/body.test.js`, `src/ai/family.test.js`, `tests/e2e/family.py`; older tests now add the demo closet from Organize.

## 2026-12-21 — Logo says Goyu, with a caption
- The logo is now the word "Goyu" in brand red (the red "G" square is gone), with a small caption underneath explaining the name: "Goyu (고유) is Korean for “uniquely yours.” Go, you!" Tablets show "Korean for “uniquely yours.” Go, you!"; phones show it on three short lines so it fits beside the buttons (phones used to hide the logo's text). Tapping the logo flips the word.
- Test fix: the tour test's "Back" button search also matched the new site-wide "Feedback" button; it now matches "Back" exactly.

## 2026-12-17 — Detailed feedback hidden by default (Settings switch)
- Outfits now show only their verdict (e.g. "Good outfit" and the main reason). The reasons, score numbers and detailed per-check scores are hidden everywhere (outfit cards, Home, Rediscover, Family, Calendar, the builder's "Scores & details", Compare, saved outfits, lookbooks and their average score) unless you switch on **Settings → Outfit feedback → Show reasons and detailed scores under outfits**. When on, they appear folded under the verdict as before. The setting is kept in this browser.
- A short "Less certain" note still shows on outfits that use pieces whose details haven't been checked, since it's about how far to trust the verdict.

## 2026-12-15 — Easier everyday use
- **Details filled in automatically.** Every clothing type now has typical values (fabric, weight, warmth, formality, rain-readiness, sleeve, style, fit, pattern), and seasons and occasions follow from how warm and dressy a piece is (`src/data/autofill.js`). Photos read without AI get these instead of blank placeholders (still marked "not checked", since they're assumptions); Gemini's reading wins where it gives one, and the type only fills what it left empty (often occasions). A name is made from color + type. Changing the type refreshes everything still filled in automatically; anything you set by hand is kept.
- **Optional really means optional.** Adding a piece asks only for category, type and main color; the name is optional and filled in. Everything else sits under "More details · optional" with a one-line summary. Nothing is required to add a piece (adding by hand used to need a name). Checking "not checked" guesses is described as optional. Editing an existing piece opens with the details showing.
- **Most important feedback first.** Outfit cards, Home's outfit for today, Rediscover ideas, family looks and planned days lead with the verdict and its one main reason, then the pieces and buttons. The full "why", the score number, the source note and the per-check scores fold under "Why & scores". In the builder: verdict, stylist's tip and "Improve this outfit" come first; the weather/formality readout, score bars, AI status and technical notes fold under "Scores & details". Compare's detailed scores fold too. (Saved-outfit and lookbook lists keep their small score for comparing.)
- **Common actions one tap away.** A round + button in the corner of every page (above the tab bar on phones) opens: Outfit for today, Add clothes (opens right where you are), Build my own outfit, Plan a day. Hidden on Create, which has its own buttons.
- Phones: smaller picture in the add/edit form, so the essentials are visible straight away.
- Tests: `src/data/autofill.test.js` (7) and `tests/e2e/easier.py` (18).

## 2026-12-14 — Internal names renamed from Wearwise to Goyu
- Folders: `wearwise/` → `goyu/` (the code file is now `goyu/ALL-CODE.txt`), `wearwise-photos/` → `goyu-photos/`; database setup files → `supabase/goyu.sql` and `supabase/goyu-rls-test.sql`; package name, docs and comments.
- Saved data in the browser now uses `goyu.` names (closet, sign-in, tour, greeting, demo-photo setting), and photos saved on the device live in a database called `goyu`. Everything saved under the old `wearwise.` / `unique-ava.` names is moved over automatically the first time Goyu opens (new helper `src/carry.js`); old device photos are copied before the old copy is deleted, and anything a still-open older tab saves later is folded in on the next start. Tested in `tests/e2e/migrate.py` (11/11).
- Kept on purpose: the Supabase table `wearwise_data`, the photo storage `wearwise-photos` and their policy names (live data shared with Tiffo and Koken), and the old `wearwise.html` address, which still forwards to Goyu.

## 2026-12-13 — Taps answer instantly, jumps float slowly
- Tap moves now start the moment you press (finger down), not after you let go, so they no longer feel delayed.
- Each jump lifts quickly (most of the way within 0.1 s) and then floats back down slowly; whole moves take 0.75–1 s.

## 2026-12-13 — Closet doors every visit; calmer taps
- The closet doors now open every time you come into Closet from another section (Home, Create, Family Looks, Travel), not just once per browser tab. They don't reopen when you move between Clothes, Outfits and their sub-tabs, and they wait for the start-of-day greeting to finish instead of playing hidden behind it. New test: tests/e2e/doors.py.
- Tap animations are slower and smaller (about 0.55–0.9 s instead of 0.35–0.5 s; hops of 5 px instead of 10; presses to 97% instead of 93%), with a smooth ease instead of a sharp snap. Toasts rise more gently.

## 2026-12-12 — Tap animations
- Little moves when you tap things: phone tab-bar icons hop (squash, jump, land), the Create star spins, the settings gear turns, the Goyu logo flips, family avatars jump, clothes in the closet hop, the family banner's faces jump one after another, home tiles bounce, chips, tabs and menu links pop, and buttons squish. Toasts spring up instead of fading in.
- One small helper (components/Wiggles.jsx) does it all; nothing plays when the device asks for reduced motion. New test: tests/e2e/wiggle.py.

## 2026-12-12 — Fuller burst, real-looking clothes; centred Closet chips
- The daily greeting is now on pure white, and the burst packs big clothes over the whole screen, leaving white only in the middle around the words.
- The clothes are the demo closet pieces, drawn with the same renderer as the closet (fabric texture, folds, stitching, lighting) instead of flat icons. Always the drawings, never AI photos. Which pieces and where still change each day.
- "Tap to skip" sits on a white pill so it stays readable over the clothes.
- Fix: the labels in the Closet sub-tabs (All clothes · Insights · Organize, and the Outfits ones) sat at the top of their pills; now centred. Test added.

## 2026-12-12 — Burst greeting
- The once-a-day greeting is now a burst from the centre: a golden flash, then clothes (7 on phones, 9 on computers, from 11 kinds and 10 colours), style words like "Bold" and "Cozy", and stars in six sizes fly outward, float and twinkle. The greeting pops up in the middle, and everything flies off-screen at the end. Replaces the clothes rail.
- The mix of clothes, colours, angles, sizes and words is picked from the date, so it is rearranged each day and stays the same all day.
- Clothes are kept on screen and clear of the greeting; tests check a computer and nine phone days.

## 2026-12-12 — Clothes-rail greeting
- The once-a-day greeting is now clothes-themed: a gold clothes rail draws across, four garments on hangers (tee, red dress, camel coat, blue shirt) drop in and sway, then "Good morning/afternoon/evening", today's date and a line appear. Tap to skip. Replaces the sun/moon version.
- Larger rail on computers; on phones the rail fits the screen.
- Fix: on phones the first-time welcome page was 37px wider than the screen (a decorative glow stuck out), which made phones zoom out slightly. New test checks 360/390/414px widths.

## 2026-12-12 · Start-of-day greeting

- The first time Goyu opens each day, a sun rises over a horizon with "Good morning" (or "Good afternoon"), the date and "Let's find today's outfit." In the evening, a moon and stars rise with "Good evening" and "Let's plan tomorrow's outfit." After about 2 seconds the screen lifts like a curtain.
- Once a day. A tap or any key skips it. Never on shared lookbook or sign-in links, and not when the device asks for reduced motion.
- New test (dayintro.py, 10 checks). All tests pass.

## 2026-12-12 · Reorganised: Closet, Family Looks, Travel

- **Top menu:** Home · Closet · Create an Outfit · Family Looks · Travel. The phone bar has the same five; Settings and the tour are behind the gear icon.
- **A closet for each family member:** round name badges at the top of Closet and Travel switch whose closet it is; "+ Family" adds someone (adult or child) or edits names.
- **Closet** has two tabs, each with sections: **Clothes** (All clothes · Insights · Organize) and **Outfits** (Saved · Builder · Inspiration · Worn). Organize holds family members, storage places and the demo closet (moved out of Settings).
- **Travel** (new): **Calendar** (plan days and trips, packing lists) and **Lookbooks**.
- **Family Looks** is a full page: tap the badges of who's going, pick the occasion, "Dress all 3". Home has a big "Dress the whole family" banner.
- Old addresses (#/saved, #/lookbooks, #/calendar, #/history, #/insights, #/builder, #/inspiration) open the right place. No saved data was changed.
- New test (hub.py, 9 checks). All tests: 72 unit tests and 186 browser checks pass.

## 2026-12-12 · Closet doors

- Opening My Closet: two wardrobe doors swing open with a warm glow, stars whirl out of the gap, and the clothes sway into place one after another (about 1.5 seconds). Plays once per visit, never blocks clicks, and is skipped when the device asks for reduced motion.
- Outfit names on Saved and Lookbooks are bigger (19px, 17px on phones).
- "Forgot password" no longer promises an email while email sending isn't set up.

## 2026-12-04 · Renamed to Goyu

- The owner renamed the app again, from Namdareun to **Goyu** (고유, Korean for "one's own"; it also sounds like "go you"). Namdareun was live for about two hours.
- The live page is now `goyu.html`, the logo letter is "G", and all on-screen text uses the new name.
- `namdareun.html`, `wearwise.html` and `unique-ava.html` all forward straight to `goyu.html` (one hop, keeping the page and any sign-in token).
- Still deliberately unchanged: the internal `wearwise` storage keys, Supabase table, photo bucket and source folder (see the Namdareun entry below).

## 2026-12-04 · Renamed to Namdareun

- The owner renamed the app from Wearwise (an AI-generated name) to **Namdareun** (남다른, Korean for "out of the ordinary"). Title, logo (now "N"), tour, Settings and all other on-screen text use the new name.
- The live page is now `namdareun.html`. `wearwise.html` and `unique-ava.html` are tiny forwarders that keep the page and any sign-in token in the address, so old links, QR codes and share links still work.
- **Deliberately unchanged:** browser storage keys (`wearwise.v1`, `wearwise.auth`, …), the Supabase table `wearwise_data`, the photo bucket `wearwise-photos`, the on-device photo database and the `wearwise/` source folder. They're internal, users never see them, and renaming them would mean a data migration for no benefit. Everyone's closet stays exactly where it is (same site, same keys).
- Email sign-in links still return through `unique-ava.html` (the address approved in Supabase), which now forwards straight to `namdareun.html`.

## 2026-12-04 · Check: small-phone buttons

- **Fixed:** on small phones (360 px wide), two button labels spilled out of their boxes: "Create an Outfit" in the closet header, and "Make a realistic AI photo" in the piece view. Buttons now grow when a label needs two lines (one-line buttons are unchanged), and header buttons wrap to a new row.
- **Checked:** all 13 pages plus the piece view and Add clothes at 360, 414 and 768 px. Nothing sticks out or scrolls sideways.
- **Live (wearwise.html):** the old address forwards and keeps the page; an expired email link is explained; visitors who aren't signed in are refused the closet data, the photo list comes back empty, and direct photo links don't work. Supabase rules read back and the behaviour test passed (14/14, rolled back).
- **Tests:** 72 unit tests and 177 browser checks, all pass.

## 2026-11-27 · Final verification: one quality bar, expired email links

- **One quality bar:** "Good outfit" now starts at 76, the same score from which outfits are recommended. Before, a recommended 76–77 outfit was labelled "Okay, not exciting".
- **Style Me With This** uses the same bar. Each direction tries several looks and keeps the first that reaches 76. If none does, its best attempt is shown under "Alternative styling ideas", labelled as a weaker match, after the recommendations. A look with a deal-breaker is never shown. On the demo closet (258 cases), the old code showed 98 unlabelled looks under 76 (lowest 54) and 89 with a deal-breaker; now 251 recommendations pass the bar, 7 are labelled alternatives, and none has a deal-breaker.
- **Fixed:** an expired or already-used confirmation or password-reset link used to land on Home with no message. It now explains what happened, with a Sign in button, and cleans up the address.
- Supabase checked again on the live project: setup read back and the rolled-back behaviour test run, all 14 checks as expected.
- Tests: 72 unit tests, 177 browser checks, all pass.

## 2026-11-27 · Final verification pass

- **Fixed:** with Gemini on, if the AI found good outfits but the rules engine had no good one of its own, the rules engine's below-the-bar "closest option" was added next to the AI's outfits (with a contradictory note). The AI path now only tops up with outfits that pass the same bar (score ≥ 76, no deal-breaker). When no AI suggestion passes, it shows exactly what the rules engine shows on its own. New tests: 300 random AI answers, all shown outfits pass the bar; the forced case fails on the old code and passes on the new.
- **Verified on the live Supabase project:** row-level security is on, the 4 own-row rules are in place for the closet data and the 4 own-folder rules for photos, the photo bucket is private, and visitors who aren't signed in have no permissions. The behaviour test passed: other users' data and photos can't be read, changed, renamed, deleted or taken over, and visitors who aren't signed in can't read or upload. Everything was rolled back and nothing was left behind.
- All tests pass: 70 unit tests, 176 browser checks.

## 2026-11-27 · "How to use Wearwise" tour

- A 13-step tour that highlights the real buttons one at a time, like Tiffo's: My Closet, Add clothes, search, Create an Outfit, getting outfits, Saved, Calendar and More, Family, Turn on AI, Sign in, and Settings.
- Back / Next / Skip, a step counter, arrow keys and Esc. It switches pages by itself, stays on screen on phones, and never covers the button it's pointing at.
- Ends with "Your turn!": it opens Add clothes for an empty closet, or gets your first outfits if you already have clothes.
- Ways to open it: "New here? Take the 1-minute tour" on Home (until you've taken it), More → How to use Wearwise, Settings → How to use Wearwise, and "How to use" in the footer.

## 2026-11-27 · Privacy rules verified on the live database

Ran `supabase/wearwise-rls-test.sql` on the real Supabase project (two throwaway users inside one transaction, all rolled back; afterwards 0 test users, 0 rows, 0 photos left). Result:
- A signed-in user sees only their own closet (1 row), sees 0 of the other user's rows, and changes or deletes 0 of them.
- They can't save a closet under someone else's account, and can update their own.
- They can't put a photo into someone else's folder and can't see someone else's photos, but can save into their own.
- A visitor who isn't signed in is refused the closet data and sees 0 photos.

## 2026-11-27 · Better cut-outs

- **White or pale clothes on a light background** (a white tee on a beige sheet) are now cut out. Before, the background removal took the garment with it and gave up, keeping the whole photo. It now retries with finer settings first, but only accepts the result if a sensible amount of garment is left.
- **Lint or crumbs just touching the garment's edge** are now removed. Before, they stayed attached because they counted as part of the garment. Thin parts of the garment itself (slip-dress straps, a chain) are left alone.
- When nothing works (cream on nearly the same cream), the original photo is still kept, as before. Nothing is ever recolored.
- Cut-out test: 9 kinds of photos (was 6), all pass.
- Added `supabase/wearwise-rls-test.sql`: a safe check (everything is rolled back) that one user can't read, change or delete another user's closet or photos.

## 2026-11-27 · Outfit quality pass 3: occasions, variety, swaps

- **Occasions now differ in character, not just how dressy they are.** Before, Work, Party and Church returned the exact same three outfits. Now:
  - Work rewards polished pieces and marks down shorts or sporty pieces.
  - A party wants one standout piece (a dress, shine or a strong color); a satin dress counts for most. An all-neutral office look is called out.
  - A date marks down office suits and sporty pieces.
  - Church marks down shorts, sleeveless tops and loud pieces.
  - Weddings and special occasions mark down denim and sporty pieces; vacations favor breathable pieces.
  - Pieces you tagged for an occasion count a little more. Each effect is small and explained in the outfit's notes.
- **More variety:** the three suggestions overlap less (pieces shared between pairs on the demo closet went from 23 to 15 across six occasions). The same bag or accessory is no longer put on every look. When the only remaining options would repeat the same pieces, fewer outfits are shown, and the note says why.
- **Swapping a piece:** after "Improve or change", the card scrolls back to the picture and says what changed, e.g. "Swapped in: suede loafers · 88 → 91", with Undo.
- Tests: 4 new unit tests (occasions differ, party standout, shorts at work and church, variety) and a new swap browser test.

## 2026-11-27 · Automatic realistic demo photos, Undo

- **Demo closet:** while you aren't signed in to AI, demo pieces show as drawings with a note: "Turn on AI (a free Puter sign-in) and realistic photos are made for them automatically." Once you're signed in, Puter makes a realistic photo for each demo piece in the background, one at a time, with a small progress bar and a Stop button. They're made once and kept, labelled "AI photo". If the free allowance runs out, it stops and says so; the rest follow on a later visit. Can be switched off in Settings.
- **Undo:** deleting a piece, outfit, trip, history entry, lookbook, family look, wardrobe or place shows "Undo" for 6 seconds.
- The AI button in the top bar now says **"Turn on AI"** / **"AI on"**, so it isn't confused with the account's "Sign in". It stays on one line on small phones.

## 2026-11-27 · Phone and accessibility polish

- **Closet on phones:** the search box no longer pushes the page sideways (it caused a small side-scroll).
- **Outfit results on phones:** after "Create", the "3 outfits for you" heading no longer hides under the sticky bar.
- **Builder on phones:** the view tabs fit on one line ("Your photo" instead of "With your photo"), and the six slots sit in a neat 3×2 grid instead of a cramped row.
- **iPhone:** tapping a text box no longer zooms the page in.
- **Easier to read:** the light-grey text was too faint (contrast 2.8:1). It's now dark enough for the accessibility standard (WCAG AA) everywhere. An automated check (axe) now finds no problems on any of the 13 pages.
- Calendar and score labels work properly with screen readers.
- Settings → privacy now explains what's sent when you make an AI photo.

## 2026-11-26 · Realistic AI photos (Puter)

- **Pieces without a photo:** "✦ Make a realistic AI photo" in the piece view, and "Make AI photos for N pieces without a photo" in the closet. Made from the piece's details (name, colors, fabric, fit) as a studio product photo.
- **Outfits:** "✦ Realistic photo (AI)" on outfit suggestions and in the builder makes a photo of the outfit worn by a model, framed from the neck down. When pieces have your own photos, they're sent as a reference so the AI copies the real clothes. Saved outfits keep the photo and show it on the Saved page.
- **Honest:** every AI image is labelled ("AI photo", "✦ AI impression") with a note that details can differ from the real clothes and that it isn't you. Your own photos are never replaced: AI photos are kept separately, and adding your own photo takes precedence.
- Uses your Puter account (free allowance); if you're not signed in to Puter, the button asks you to sign in first.

## 2026-11-26 · Photos stored separately (big closets now safe)

- **Fixed a data-loss risk:** browser storage on the device only holds about 5 MB, which is roughly 80 photos. Past that, saving silently failed, so new pieces could disappear on reload if you weren't signed in. Photos now go into the browser's photo storage (IndexedDB), which holds hundreds of MB. Tested with 130 photos (8 MB): all saved and shown after reload.
- Older saves with photos inside are moved over automatically the first time the site opens.
- **Accounts:** each photo is uploaded once as a private file in your own folder (Supabase Storage bucket `wearwise-photos`). The account row now holds only short references, so syncing is quick and the 30 MB limit no longer matters. A second device downloads the photos once and keeps them.
- Photos no one uses any more are cleaned up (after an hour, in case another device is mid-save). "Delete all my data" deletes the photo files too.
- If this browser can't save at all (e.g. some private modes), Settings says so plainly.

## 2026-11-23 · Database renamed and tightened

- The account table is now `wearwise_data` (was `unique_ava_data`; it was empty, so no one's data moved).
- Anonymous visitors have no access at all; signed-in users can only read, add, change and delete their own row.
- Each account's data is capped at 30 MB, and the server stamps every save time (so a wrong device clock can't confuse the "changed on another device" check).
- The site no longer checks for the old table name, which saves one request when signing in.

## The app in 30 seconds
- **Stack:** React 18 + Vite, built into ONE self-contained file (`/wearwise.html` at the repo root, served by GitHub Pages).
  Build: `cd wearwise && npm install && npm run build`. Tests: `npm test` (Vitest, rules engine).
- **Look:** minimalist "boutique" style (white / `#F4F4F4`, crisp grids, product cards, spec sheets).
- **Screens (since Phase 1):** Home · My Closet · **Create an Outfit** (primary) · Builder (4:5 stage) · Saved Outfits ·
  Family · Settings. Also: Style Me With This (`#/style/<id>`), History (`#/history`), Closet insights (`#/insights`), Lookbooks & trips, Inspiration.
- **Accounts:** Supabase Auth + table `public.unique_ava_data` (one JSON row per user, Row Level Security).
  Same Supabase project as the owner's other apps (Tiffo, Pantry to Plate).
- **AI stylist:** Google Gemini through **Puter.js** (no API key; each user signs in to Puter). Used for photo tagging,
  four-pillar critique, Mix & Match picks and reading inspiration photos. A deterministic **rules engine**
  (`src/ai/critic.js`, `generator.js`, `context.js`) is the always-available fallback and grounds the AI's critique.
- **Visuals:** garments are SVG renders (`src/components/GarmentArt.jsx` flat-lay, `Worn.jsx` on the mannequin).
  Real photos (e.g. generated with Gemini) can replace them via `wearwise-photos/manifest.json`.

## Key files
| File | What it does |
|---|---|
| `src/ai/claude.js` | AI connection layer: Gemini via Puter (main), Claude in the claude.ai preview, optional Supabase proxy |
| `src/ai/stylist.js` | The four AI features: prompts + validation of the JSON the AI returns |
| `src/ai/critic.js` | Rules engine: 5 pillars (proportions; weather & comfort; color & pattern; occasion & formality; style, shoes & accessories) |
| `src/ai/generator.js` | 3 distinct outfits, Style Me directions, alternatives, family coordination (owned + available items only) |
| `src/ai/insights.js` | Phase 2: versatility, Rediscover My Closet, wear stats, learned preferences from ratings |
| `src/ai/quality.fixture.js` | Test-only closets (bold/patterned, tiny) used by the outfit-quality tests |
| `src/ai/planner.js` | Trip planner: one strong, different outfit per day, re-using pieces; packing list |
| `src/views/Calendar.jsx` | Outfit calendar, day planning, trips |
| `src/components/Choose.jsx` | Context picker chips, outfit card, side-by-side comparison |
| `src/components/Worn.jsx` | Outfit drawn fitted on a front-facing mannequin |
| `src/components/GarmentArt.jsx` | Realistic flat-lay product renders |
| `src/auth.jsx`, `src/components/Account.jsx` | Sign-in and cloud sync |
| `supabase/wearwise.sql` | Table + Row Level Security |

---

## 2026-11-22 · Final refinement & functional quality pass
Owner's brief: *"The goal is not to make Wearwise bigger. The goal is to make it better."* Inspected first, nothing rebuilt.

**Rename finished.** Code folder `unique-ava/` → `wearwise/` (links: `wearwise/ALL-CODE.txt`, `wearwise/CHANGELOG.md`); browser storage `unique-ava.v1` → `wearwise.v1` and sign-in `unique-ava.auth` → `wearwise.auth`, each copied over once so nobody loses a closet or gets signed out; `#/dressing` links → `#/builder`; last "dressing room" wording gone. `unique-ava.html` still forwards to `wearwise.html`. Database table: see *Not yet done* below.

**Found and kept unfinished work** (uncommitted, 2026-11-20): improved background removal (edge-connected flood fill with colour tolerance, gradient backgrounds), "not checked yet" flags, privacy text, consent before sending a whole photo, shared lookbooks that carry the pieces, rewritten Inspiration matcher. Reviewed and covered by tests before building on it.

**1 · Privacy & image processing**
- Upload: what's sent depends on what happened. A clean cut-out is sent to Gemini; if the cut-out failed, *nothing* is sent unless she taps "Ask Gemini using the whole photo" (the button says so). Settings has a plain "What stays on your device / what is sent to Gemini" section.
- Inspiration: typed looks are matched on the device by keywords ("no AI"); a photo is sent to Gemini only after she taps "Identify the pieces with Gemini", with a note that nothing has been sent yet.
- Photos whose background couldn't be removed are kept exactly as taken and shown as a neat photo card (never stretched or recoloured).

**2 · Honest identification**
- The on-device fallback measures colour only. Type is a guess (file name or outline); fabric is left blank; fit, warmth, formality and rain-readiness are neutral placeholders. All of these are flagged "Not checked yet" on the item and on its card ("Check details"), with one-tap "Everything looks right". Editing any field clears its flag. Gemini results are also flagged unless Gemini is confident (≥ 0.75), and fabric is always flagged.
- Outfit cards say when they use pieces with unchecked details ("this verdict is less certain"). Guessed fabrics are never used to judge an outfit.

**3 · Outfit intelligence**
- **Quality bar:** only outfits scoring ≥ 76 with no deal-breaker are shown. A small closet gets one or two good outfits with an honest note ("Only 2 good outfits can be made from this closet for sports, so that's all you're shown"); if none reach the bar, the single closest option is shown, labelled. Gemini picks are held to the same bar.
- **New taste rules:** fabrics from different worlds (silk/satin with fleece/sweats) flagged; smooth-against-textured praised; same-wash double denim flagged, different washes praised; two different colours at the same depth meeting at the waist flagged ("they compete").
- Variety: the three outfits share at most one core piece.
- Transparency: the outfit page says Gemini picks "from the details of your clothes (type, colours, fabric, warmth…), not by looking at your photos".

**4 · Visuals**
- Cut-outs keep only the garment, cropped tight; failed cut-outs become photo cards.
- Mannequin captioned "a styling guide, not a virtual try-on"; the old "On you" mode renamed "With your photo" and captioned "Not a try-on: the pieces are shown beside the photo".
- Swapping a piece re-animates only that piece into place.

**5 · Reliability, sync & security**
- **Cloud sync rewritten (same table, same architecture):**
  - Saves are *conditional*: a save only goes through if the account copy is still the version this device last saw. If another device saved in between, nothing is overwritten and she chooses "Use the other device's version" or "Keep this device's version".
  - Returning to the tab loads newer changes from another device automatically (if this device has nothing unsaved).
  - No connection → "Offline · your changes are kept on this device", saved automatically when the connection returns; closing the page with unsaved changes warns.
  - "Delete all my data" now pauses sync, deletes the account copy, signs out, then clears the device, so nothing can be re-uploaded. If the cloud delete fails it says so.
  - Works with either table name (`wearwise_data`, or the older `unique_ava_data`).
- **Security review (live database):** RLS is on; read/insert/update/delete are each limited to `auth.uid() = user_id` for signed-in users; anonymous users can't read anything. Found: the table also granted TRUNCATE/REFERENCES/TRIGGER to `anon` and `authenticated` (TRUNCATE ignores RLS; not reachable through the website's API, but unnecessary). Fix prepared in `supabase/wearwise.sql` (see *Not yet done*). Supabase advisor also recommends turning on *leaked password protection* (Auth settings, one switch).
- **Large wardrobes:** 336 pieces → 3 outfits in ~0.1 s. Wardrobe versatility for 120 pieces takes ~5 s of work, so it now runs in small batches with a progress line and never freezes the page. Settings shows how much data the account holds (photos are stored inside it); above 12 MB it explains the 30 MB limit and slower syncing. *Recommendation for later:* move photos to Supabase Storage so each save only sends text.

**6 · Inspiration**: wider vocabulary (≈100 garment words, ≈50 colour words: "oatmeal", "sage", "cognac"…), matching by type, colour family and shape; each match labelled **Exact / Close / Approximate** with the reason, missing pieces named with the closest thing she owns; "Recreate with my clothes" opens the builder with her matches (missing slots left empty). "Pieces read from the text by keyword matching (no AI)" vs "Pieces identified by Gemini from the photo" is shown on every look.

**7 · Tests (actual results, 2026-11-22)**
- `npm test`: **58/58** (incl. 5 new fabric/contrast tests, quality-bar test, inspiration matcher tests).
- Browser tests now live in the repo: `wearwise/tests/e2e/` (`bash wearwise/tests/e2e/run_all.sh`). All pass: cut-outs 6/6 (incl. a white-on-white photo correctly kept as taken), uploads 7/7 (one photo, a broken file, retry, a mixed batch, edit, delete, reload), core flow 25/25, Phase 2 12/12, polish 21/21, calendar/wardrobes 23/23, shared lookbook on a second browser 3/3, old-address forwarding 4/4, storage-name migration 3/3, inspiration 5/5, tip jar hidden 1/1.
- **Simulated** cloud sync 10/10 (twice: new and old table name). A fake Supabase runs inside the test: two devices, a conflicting edit (nothing overwritten, choice works), going offline and back, picking up another device's change, delete-all (row gone, stays gone, signed out). *This checks Wearwise's logic, not the real Supabase service.*

**Not yet done / still unverified**
- **Database change awaiting the owner's approval** (twice timed out): rename `unique_ava_data` → `wearwise_data` (0 rows, nobody affected), remove the unneeded TRUNCATE/REFERENCES/TRIGGER grants, add a 30 MB per-account cap and a server-side save timestamp. Until then the site uses the old table name automatically.
- Real Supabase sign-up, email confirmation, sign-in/out and password recovery; real two-device sync; real Gemini answers; real phone photos. None of these could be run without the owner's sign-ins.
- Email links still return through `unique-ava.html` (the address approved in Supabase), which forwards to `wearwise.html`.

---

## 2026-11-20 · Donut chart removed
- The closet donut chart (a misreading of the owner's "donut", which meant a tip jar) is **removed completely**: `components/ClosetDonut.jsx`, its place in Closet insights and its styles are gone. The 🍩 tip jar stays.
- Tests: `npm test` 49/49; headless Chrome: calendar/wardrobes flow 23/23 (incl. no chart on Home or Insights), 21/21, 25/25, 12/12, 4/4; tip jar still hidden while unconfigured 1/1.

---

## 2026-11-20 · 🍩 "Treat the developer to a donut" (tip jar, like Tiffo)
- The owner's "give me a donut" meant a **donation** to the developer, as in Tiffo, not a donut chart. Added `components/TipJar.jsx`: a discreet card *"Saved you time? Treat the developer to a donut"* with a **GCash / QR Ph** button (opens the QR in a pop-up, with the name under it) and a **💳 Card / PayPal** link. It sits at the bottom of Home for returning users, in Settings, and as a footer link. Its "time saved" line only counts real activity (outfits saved, planned or worn).
- **Off until configured** (same rule as Tiffo): fill `GCASH_QR` (an image next to `wearwise.html`, e.g. `gcash-qr.png`, or an image URL), optionally `GCASH_NAME`, and/or `TIP_URL` in `src/config.js`, then build. With nothing filled in, visitors see no card and no broken button. *Currently nothing is filled in, so it is not visible on the live site.*
- The closet donut **chart** was moved off Home (it stays in Closet insights, opened from My Closet → Insights).
- Tests: tip jar off → no card/link (1/1); with temporary test values → card, PayPal link, GCash QR pop-up with name, footer link (4/4), test values removed before publishing; all other suites still pass (49/49 unit, 29/29, 21/21, 25/25, 12/12, 4/4).

---

## 2026-11-20 · Honest verdicts, closet donut, wardrobes, outfit calendar & trips
Owner's requests: *"be honest on the looks"*, *"a 'give me a donut' thing like in Tiffo"*, *"a clothes calendar so the user can plan outfits for trips"*, *"different 'wardrobes' in one person's wardrobe… 'work', 'home'"*, *"don't make the website too complicated"*.

**Honest verdicts** (`verdictOf` in `critic.js`, `<Verdict>` in `common.jsx`)
- Every outfit now carries a plain verdict next to its score, written like a frank friend: **Great look** (≥ 88, with any small note), **Good outfit** (78–87, its main weakness), **Okay, not exciting** (68–77, "wearable, but…"), **Not recommended**, and **Doesn't work** whenever a deal-breaker applies (stating it, e.g. athletic shoes with a cocktail dress). Shown on outfit cards, comparison, Today's outfit, family looks, the calendar and, most prominently, in the builder for outfits you put together yourself.
- Previews say what they are: flat-lays drawn from item details are labelled "Illustrations… not photos" (or "some pieces are illustrations") in the builder.

**Closet donut** (`ClosetDonut.jsx`; a misunderstanding of the owner's "donut", see the tip-jar entry above)
- In Closet insights (was also on Home until the next change). Three views: *What's in it* (by category), *Colors* (slices wear the garments' own colors, top 7 + "Other"), *What you wear* (wears per category from Outfit History, with **This month · 90 days · All** like Tiffo, plus how many pieces weren't worn in the period). Hover a slice to see its count and % in the centre; the list beside it names every slice with count and %. Tapping a slice opens My Closet filtered to it (`#/closet/category:shoes`, `#/closet/color:black`).
- Category colors were checked with the dataviz palette validator (6 slots pass colour-blind and normal-vision separation; the light slots carry text labels as required). Slices animate in; off with reduced motion.

**Wardrobes** (groups inside each person's saved outfits)
- Saved Outfits has tabs: All · ♥ Favorites · each wardrobe. After saving any outfit, chips let you drop it into a wardrobe or start one ("+ Work", "+ Home", "+ Going out", "+ New"). Rename or delete a wardrobe from its tab (outfits stay saved). Per person, removed with the person.

**Outfit calendar & trips** (`Calendar.jsx`, `planner.js`; desktop nav *Calendar*, phone *More → Outfit calendar*)
- Month view (Monday first). Tap a day: plan it from saved outfits (filter by wardrobe/favorites) or *Suggest one* (occasion/weather/style chips → 3 options). Planned days show the outfit; *I wore it* marks the day as worn (it also goes to Outfit History, so the donut and Rediscover learn from it). *Coming up* lists the next plans.
- **Plan a trip:** name, dates (up to 31 days), occasion, weather → one strong outfit per day (no deal-breakers, score ≥ 72), never the same outfit twice and never the same top two days running, deliberately re-using bottoms, shoes and layers so the bag stays small. Shows every day plus a **packing list** with tick-boxes and how many days each piece is worn; *Try other outfits* re-plans. Saving puts the trip on the calendar (blue band) with its packing list under *Trips*. Honest when the closet is too small ("some days repeat").
- Store: new `wardrobes`, `plans`, `trips` arrays in the same saved data (older data gets empty defaults); removed with a person or with demo data.

**Fix found while testing:** pop-ups on phones could sit underneath the bottom tab bar (the page-transition animation trapped them). Fixed.

**Tests (actual results)**
- `npm test`: **49/49** (+4 trip-planner tests, +1 honest-verdict test).
- Headless Chrome, desktop + 390px phone, new flow **27/27**: verdicts on Today/cards/builder, donut (6 slices, colors view, honest empty "what you wear", slice → filtered closet), save → Work wardrobe → Work tab, plan today from saved, *I wore it* tick, plan a 4-day trip (4 different outfits, 7 pieces to pack), trip on calendar, plans persist after reload, no page errors. Existing flows still pass: 25/25, 12/12, 21/21, address-forwarding 4/4.

**Still unverified:** real Gemini answers, real Supabase sign-up/login/sync across devices, real phone photos; calendar and donut checked in headless Chrome only.

---

## 2026-11-20 · New address: wearwise.html
- The app is now built to **`/wearwise.html`** (https://tiffany-is-awesome.github.io/My-Own-Projects/wearwise.html). `scripts/publish-single-file.js` writes there.
- **`/unique-ava.html` is now a tiny forwarder**: it sends visitors to `wearwise.html`, keeping the page they asked for (`#/closet`…) and any sign-in token from an email link. Old shared links keep working. Saved closets carry over (same site, same browser storage key `unique-ava.v1`).
- Sign-up and password-reset emails still return to `unique-ava.html` (the address already approved in Supabase), which forwards to Wearwise with the token intact, so no Supabase setting had to change. *Not yet tested with a real confirmation email.*
- Docs and the repo README point to the new address.
- Tests: `npm test` 44/44 · headless Chrome: forwarding 4/4 (page kept, saved closet kept, token kept, title), flows 25/25, 12/12, 21/21 on the new address.

---

## 2026-11-20 · Renamed to Wearwise
- Every name people see is now **Wearwise**: browser tab title, logo (mark "W"), Home copy, Settings, History, footer, shared lookbooks, docs and the repo README.
- **Deliberately unchanged** so nothing breaks: the address `unique-ava.html`, the source folder `wearwise/`, the browser storage key `unique-ava.v1` (saved closets keep loading), the Supabase table `unique_ava_data` (accounts keep their data) and the `unique-ava-ai` function. Older changelog entries keep the old name as history.
- Tests: `npm test` 44/44 · headless Chrome flows 25/25, 12/12, 21/21 after the rename.

---

## 2026-11-20 · Polish & everyday usefulness (product polish brief)
Audit first (screenshots of every main screen on desktop 1360px and phone 390px), then fixes in order of impact. No rebuild; same architecture, no new dependencies.

**Problems found → fixed**
1. **Phones had no navigation at all** and the header ran off-screen (Sign in cut off). → Bottom tab bar on phones (Home · Closet · Create · Saved · More) with a raised Create button; a **More** page for History, Insights, Builder, Family, Lookbooks, Inspiration, Settings; compact header. Desktop nav trimmed from 8 links to 6 (Home, My Closet, Create an Outfit, Saved, History, Family); Settings is a gear icon; the Builder opens from outfits ("Open in builder").
2. **Explanations read like a machine** ("Consistent feel: the pieces share a minimalist / casual mood… Textbook."). → Stylist voice in the order a stylist thinks: color story → shape → why it suits the day and weather → finishing touch → one thing to watch. E.g. *"The olive trousers are the one pop of color against calm neutrals. Their relaxed cut is balanced by the neater white tee. Right for work at 17°C, and the black boots will shrug off puddles."* No piece is mentioned twice.
3. **Outfit names were generic and repeated** ("Relaxed · Easy" ×2). → Named by the pieces that define the look ("Off-White Shirt & Black Trousers"); the mood ("Smart · Minimalist") moves to a small line above.
4. **Home didn't use the closet.** → Returning users get **Today's outfit** from their own available clothes (weather chips, *Another idea*, ♡ Save, *I'll wear this*), **one-tap quick outfits** (Work, Date night, Church, Party, Vacation, or *Something else…*) that open Create an Outfit with results already made, shortcut tiles (Add clothes, Rediscover, Family look, History) and recently saved looks. First-time visitors get the brand promise as the headline.
5. **Results were buried under the form on phones.** → After generating, the form collapses to a sticky one-line summary (*Change* / *New ideas*) and the page scrolls to the outfits.
6. **No way to search the closet.** → Search box (matches name, color, material, type, style, pattern and storage place, all words must match) and sorting (newest, A–Z, most worn, least worn). An empty result offers *Show everything*.
7. **Improve This Outfit** was a plain list. → The builder now has a highlighted **✦ Improve this outfit** button that applies the single best owned-only change (+points shown), or says when the outfit is already the strongest version; other ideas stay listed. Outfit cards say *Improve or change*.
8. Canvas bags in the rain are now flagged (found during Today's outfit testing).

**Animations & graphics (owner's request)**: garments land on the flat-lay one by one; the mannequin fades in; scores count up inside a colored ring (green ≥ 85, amber < 72); a heart burst on save; a "stylist at work" animation with real step text while outfits are made; Home hero cycles three example looks (labelled *illustration*) between flat-lay and mannequin over soft floating color fields; staggered card entrances; page transitions; a gentle sheen on *Improve this outfit*. All of it is switched off for people with *reduce motion* turned on.

**Tests (actual results)**
- `npm test`: 44/44.
- Headless Chrome, local build: Phase 1 flow 25/25, Phase 2 flow 12/12, new polish flow **21/21** on desktop and a 390px phone (landing hero, Today's outfit, Another idea, rainy Today avoids suede/sandals, quick occasion → results, Improve this outfit, closet search, tab bar visible on phone / hidden on desktop, More → History, no horizontal overflow, Sign in fully visible, no page errors).

**Still unverified**: unchanged from the 2026-11-20 live-test entry (real Gemini answers, Supabase sign-up/login/sync, real phone photos). Animations were checked in headless Chrome screenshots, not yet on a real phone's frame rate.
## 2026-11-20 · First live test on the real site + fix
**PRs:** #18 (quality, photos, locations, Phase 2 merged to main) · #19 (fix below)

**Tested live** (https://tiffany-is-awesome.github.io/My-Own-Projects/unique-ava.html, desktop browser):
- The new version is served: navigation shows Home, My Closet, Create an Outfit, Builder, Saved Outfits, History, Family, Settings. Puter.js loads.
- **Signed out of Puter → "Get 3 outfits": BUG FOUND.** Puter's own consent/sign-in dialog popped up uninvited and the page stalled on "Looking through 23 pieces…" until it was answered. Pressing *Cancel* did fall back correctly to the rules engine with an honest message.
- **Fixed (#19):** the AI is only called when Puter reports the user is signed in; otherwise the rules engine answers immediately (no pop-up), the header shows the signed-out state, and an inline "Sign in for Gemini" button starts sign-in from the user's own click. Photo tagging follows the same rule (falls back to the on-device guess with a note). Re-tested locally: `npm test` 44/44, headless Chrome 25/25 + 12/12.

**Still NOT verified live (owner had no time for the sign-in session; nothing here should be read as working until tested):**
- A real Gemini answer via Puter: photo tagging accuracy on real clothes, AI outfit picks, AI critique, and the post-fix signed-out behaviour on the live site.
- Supabase: sign-up → email confirmation → logout → login → wardrobe restored; same account on a second device.
- Real phone photos (camera, lighting, busy backgrounds, several items in one shot) and how they look in flat-lay and on the mannequin.
- Real users' judgment of outfit attractiveness over time (needs History ratings).

**How to run these later (≈10 min):** sign in with "Gemini · Sign in" (Puter, free), create a Unique Ava account with "Sign in", then upload 4–6 real photos from a phone on the live site and run Create an Outfit, Style Me With This and a Family look.

---

## 2026-11-19 (evening) · Quality pass, photo accuracy, storage locations, Phase 2
**Branch / PR:** `unique-ava-phase1` (PR #15, same branch) · nothing rebuilt; all Phase 1 tests still pass.

**1. Outfit quality (tested against a deliberately hard closet)**
A new test closet (`quality.fixture.js`: florals, checks, stripes, red/pink/mustard, platform sneakers, running shoes, heels, cocktail dress, joggers, straw tote…) was run through 11 occasion/weather cases and judged by eye. Problems found and fixed in `critic.js` / `generator.js`:
- *Serious flaws were averaged away* (cocktail dress + running shoes scored 84). New **deal-breakers** cap the score at 68 (60 for two) and are listed first in "Watch": athletic shoes with dressy pieces, sandals/heels/suede in rain, open shoes below 18°C, far too warm/cold, a very casual piece at a dressy occasion (graphic tee under a coat at work), a black-tie piece at an everyday occasion, sporty/street pieces with polished ones at work or church, clothes you can't move in for sports.
- *Padding to three:* bad outfits are no longer shown just to fill three slots. With a small closet you get fewer, with an honest note ("Only 1 strong outfit can be made from this closet for a wedding…"). Results are sorted best first.
- Smaller fixes: casual canvas/straw bags at occasions of formality 3+, straw bags in rain or cold, boots and warm tops at 27°C+, chunky/street sneakers no longer count as a "modern high-low" touch, style clashes weigh more, casual shoes at dressy occasions, a crash on items without a material.
- The AI is held to the same bar: Gemini picks with any deal-breaker or a score under 70 are replaced by the rules engine. A "Weak option" tag shows if one ever has to be shown.

**2. Photo accuracy (uploads)**
- Cut-outs now keep only the largest connected piece (crumbs, lint and background bits removed) and are **cropped to the garment**, so it fills its place in the flat-lay and on the mannequin. Garment pixels are never recolored or reshaped.
- If the cut-out fails (garment the same color as the background), **the original photo is kept as taken**, with a message asking her to check the color.
- Without AI, the category guess now reads the silhouette (two legs → trousers, sleeves → top) instead of only the width-to-height ratio.
- On the mannequin, photo pieces are anchored (tops at the shoulders, bottoms at the waist, shoes at the feet) and labelled "placed as taken, not reshaped to the body".

**3. Storage locations (owner's request)**
Household-wide places ("Bedroom closet", "Under-bed box", "Lola's house"…), managed in Settings or added on the spot from any item ("+ Add a place…"). Each item shows where it's kept; My Closet filters by place (and "No place set").

**4. Phase 2**
- **Outfit History:** "I wore this" on outfit cards, Style Me, Saved Outfits and the builder. History page per person: date (editable), 1–5 stars, quick feedback (Loved it, Got compliments, Comfortable, Uncomfortable, Too warm/cold, Too formal/casual, Didn't feel like me), delete.
- **Personalized recommendations:** ratings and feedback become small nudges per item, color and style (`preferenceProfile`), applied within ±8 points so taste only chooses *between* outfits that already pass every check. Pieces worn in the last 3 days are nudged down for variety. Gemini is told which pieces she rated highly/poorly. The History page says in plain words what has been learned; Create an Outfit says when results are personalized.
- **Rediscover My Closet** (`#/insights`): pieces not worn for 30+ days (or never; skips items added in the last 14 days), each in a strong outfit, varied so suggestions don't repeat the same partners; "I'll wear this" logs it.
- **Wardrobe versatility** (`#/insights`): for each available piece, how many other pieces it makes strong outfits with and in which of six everyday situations; pieces that work nowhere are highlighted with the reason (e.g. nothing at its level of dressiness). Score = share of pieces that pair with ≥3 others in ≥2 situations.

**Database:** no schema change; `locations`, `history` and `addedAt` live in the same JSON row. Older data gets empty defaults.

**Tests (actual results, 2026-11-19 evening)**
- `npm test`: **44/44 pass** (+9 outfit-quality tests, +8 Phase 2 tests).
- Headless Chrome, local build: Phase 1 flow **25/25**, Phase 2 + locations flow **12/12** (places, filter, add place from item form, I wore this, ratings + feedback, learned summary, persistence after reload, personalized results, versatility table, rediscover, per-person history, no page errors).
- Synthetic messy photos (textured sheet, crumbs, small/off-centre garment, garment cut off at the edge, white-on-white): 4 clean cut-outs cropped to the garment, white-on-white correctly kept as the original photo.

**Still NOT verified (needs the owner, the live site and real devices):**
- A real Gemini request via Puter (tagging accuracy on real photos, AI outfit picks, AI critique), and the not-signed-in / Puter-down paths on the live site.
- Real Supabase sign-up → logout → login → wardrobe restored, on two devices.
- Real phone photos (lighting, busy backgrounds, multiple items in one shot). The synthetic tests can't stand in for these.
- Whether the recommendations *look* attractive to real users over weeks of use (needs real feedback data).

---

## 2026-11-19 · Phase 1: real wardrobe, Create an Outfit, compare, Style Me, family looks
**Branch / PR:** `unique-ava-phase1` · plan: [`docs/DEVELOPMENT-PLAN.md`](docs/DEVELOPMENT-PLAN.md)

**What changed (and why)**
- **Empty start, no fake data.** New users start with an empty closet. The old built-in "basics" (items she didn't own) are gone; suggestions only use her own *available* items. A clearly labelled **demo closet** (incl. sample Dad + Mia) can be added and removed in one click. Old saved data is migrated (`store.jsx → migrate`, data v2).
- **Closet:** batch upload (up to 12 photos) with a review list, camera capture, **add without a photo**, edit any item (shared `ItemForm`), status (available / laundry / repair / stored), filters by category, color, style, occasion, season, status. New categories: dresses; hats, necklaces, belts; bags get their own slot.
- **Create an Outfit:** chips for occasion, weather, style, preferences + optional note and "wear this piece". Gemini picks 3 outfits; the **rules engine validates every pick** (owned, complete, weather-safe, score ≥ 62) and tops up from its own picks. Each card: preview (flat-lay / mannequin), explanation, "watch" note, items, **Change items** (owned-only alternatives with score delta), ♡ Save, Open in builder.
- **Compare side by side:** previews, pieces, why, strengths, weaknesses, occasion + weather suitability, pillar scores, "♥ This one" saves it as a favorite.
- **Style Me With This:** 4–5 directions (for the occasion, casual, elegant, minimalist, trendy), the chosen piece in every one.
- **Stronger scoring:** new 5th pillar (style consistency, shoe fit, accessory clutter, visual balance), pattern compatibility, comfort, deal-breakers (suede/canvas/sandals in rain, sandals in cold, heavy pieces in heat, sneakers/canvas tote with elegant looks).
- **Family:** profiles (adult/child), profile switcher in the header, strictly separate closets and saved outfits, **Family Look** (coordinated color + formality, not identical), saved family looks, child-sized mannequin.
- **Builder:** 6 slots, dress replaces the bottom, alternatives list replaces the single swap tip, fake "Generate scene" removed (scenes are labelled "illustrated backdrop · not a photo").
- **Saved Outfits** (favorites, delete) and **Settings** (account, Puter sign-in, family members, demo on/off, **delete all my data** = local + Supabase row).

**Database:** no schema change. Data model v2 is migrated client-side inside the existing `unique_ava_data.data` JSON. RLS delete policy already existed (used by "delete all my data").

**Tests (actual results, 2026-11-19)**
- `npm test`: **27/27 pass** (context, critic, generator, Style Me, alternatives, family, migration, AI validation with a stand-in AI).
- Headless Chrome end-to-end (`/tmp/e2e/flow.py`, local build, no network): **25/25 pass** — empty start, honest "missing items" message, manual add, demo load + banner, filters, 3 outfits for rainy work (no suede), alternatives, compare, save + favorite, persistence after reload, Style Me (4 directions), builder dress, family look (3 members, kid only in kid clothes), profile separation, remove demo, delete all.
- **Not yet tested live:** a real Gemini request (needs a Puter sign-in), real sign-up → logout → login persistence on Supabase, real photo uploads on a phone. In the sandbox the AI call failed (no network) and the app correctly fell back to the rules engine with a visible message.

**Still open:** wardrobe versatility, Rediscover My Closet, outfit history & feedback (Phase 2); calendar, packing, assistant (later).

---

## 2026-11-19 · Gemini with no API key (Puter) + fitted mannequin
**PR:** https://github.com/tiffany-is-awesome/My-Own-Projects/pull/11

**What changed**
1. **AI stylist now runs on Google Gemini through Puter.js.** There's no API key on the site or the server.
   The first time a user uses AI (or clicks **Gemini · Sign in** in the header), Puter shows a sign-in pop-up
   (free account). Her usage runs on her own Puter allowance; the owner pays nothing.
   - Models: `google/gemini-3.5-flash` (fallback `google/gemini-2.5-flash`); quick tasks try `google/gemini-3.5-flash-lite` first.
   - Images: sent as a data URL; if Puter rejects that, the cut-out is written to the user's Puter storage and sent by path.
   - Until she signs in, the rules engine answers. Inside the claude.ai preview (which blocks outside scripts), Claude stands in.
   - The key-based Supabase function `unique-ava-ai` stays in the repo as an optional backup, switched off (`AI_PROXY_URL: ''`).
2. **Mannequin fixed.** Clothes were flat-lay drawings pasted on the figure (boxy tops, sideways shoes, floating bag).
   They're now drawn *as worn* in `src/components/Worn.jsx`: fitted torso, sleeves down the arms, trousers from the
   waist, front-view shoes on the feet, a tote held in the hand, a crossbody across the chest, a scarf around the neck.
   Pieces that only have a photo (user uploads, Gemini photos) are placed as cut-outs on top.
3. App wording is provider-neutral ("AI stylist"); the header badge names the provider.

**Files:** `src/ai/claude.js`, `src/App.jsx`, `src/components/Worn.jsx` (new), `src/components/Stage.jsx`,
`src/components/GarmentArt.jsx`, `src/views/*`, `src/config.js`, `SETUP.md`, `docs/ARCHITECTURE.md`.

**How it was checked:** build + 11 unit tests pass; browser tests with a stand-in for Puter covered sign-in, critique,
Mix & Match, photo tagging and the storage fallback; screenshots of the mannequin with several outfits.

**Open / not yet verified**
- No real Gemini call has been made yet: Puter's sign-in needs a person's own account. The first sign-in after merging is the first live test.
- Puter's exact response shape for every Gemini model is handled defensively (`textOf()` in `claude.js`); worth a check on first use.
- Garments are still illustrations. Real photos are planned (prompts in `GEMINI-PHOTO-PROMPTS.md`).

## 2026-11-13 · Accounts, rename, photo slots
- Renamed Atelier → Ava's Choices → **Unique Ava**.
- Supabase sign-in / sign-up / password reset; the whole wardrobe syncs to `unique_ava_data`. Table and login redirect are set up.
- Photo slots (`wearwise-photos/manifest.json`) so real photos replace renders without a rebuild.

## 2026-11-13 · First version
- Architecture + UX/roadmap docs; React prototype with closet, dressing room, rules-engine critic, mix & match, lookbooks, inspiration.
- Cartoon illustrations replaced with realistic renders at the owner's request.
