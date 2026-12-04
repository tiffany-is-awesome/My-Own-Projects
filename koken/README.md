# Koken (formerly Pantry to Plate)

*Koken* is Dutch for "to cook". The app was called Pantry to Plate until 2026-12-04; the old `pantry-to-plate/` address forwards here, and saved kitchens are untouched (same site, same storage keys and Supabase table).

Recipes from every cuisine, made **only** from what's already in your kitchen. Nothing to buy: when a dish needs something you don't have, it swaps in what you do have.

Live site: https://tiffany-is-awesome.github.io/My-Own-Projects/koken/

## Signing in

There is **one sign-in: "Sign in with Puter"**. It turns on the free AI *and* saves the kitchen, basics, plan and saved recipes to the person's own Puter account (Puter's private storage for this app), so it follows them to other devices. No email, password or confirmation email is involved, and nothing is stored on Supabase.

Recipe reports ("How did it go?") are still sent to the `pantry_feedback` table in Supabase without an account: insert-only and size-limited, and nobody can read them through the site.

## Old Supabase sign-up (no longer used)

**"Confirm email" is turned off** (Authentication → Sign In / Providers), so anyone can create an account and sign in straight away.

Still to do: Supabase's built-in email service only sends to **members of your Supabase team**, so **password-reset emails won't reach other people**. To fix that, set up a free email-sending service such as Resend or Brevo under **Authentication → Emails → SMTP Settings**. After that you can turn "Confirm email" back on if you want.

## What's already set up (nothing left to do)

- **Free AI with no API key:** recipes and dish fixes come from Google's Gemini through [Puter](https://docs.puter.com). Nobody needs a key, not you and not your users. The first time someone asks for recipes, they tap **Connect free AI** and sign in to a free Puter account. Their AI use comes out of that account's free allowance, and you're never charged.
- **Accounts and syncing:** sign in, create an account, reset a password. Your kitchen, staples and saved recipes follow you to every device. They're stored in the `pantry_data` table in the Supabase project you share with Tiffo, and each person can only see their own data.
- **Demo mode** only appears if the AI can't load at all. It shows built-in sample recipes, so everything can still be clicked through.

Good to know:
- Puter is a separate service from Google. Puter's free allowance has limits; heavy users can top up their own Puter account.
- What's sent to the AI is just ingredient lists and recipe requests.

## Optional: your own Gemini or Claude key instead

The `pantry-ai` Supabase function is deployed and unused until a key is added. If you ever add `GEMINI_API_KEY` (free, https://aistudio.google.com) in **Supabase → Edge Functions → Secrets**, the site switches to it automatically, and users only need their site account, with no Puter sign-in. `ANTHROPIC_API_KEY` plus `AI_PROVIDER` = `claude` uses Claude instead.

Also optional: **nicer email links.** In Supabase, go to **Authentication → URL Configuration → Redirect URLs** and add `https://tiffany-is-awesome.github.io/My-Own-Projects/koken/`. Without it, account confirmation still works, but the email link lands on Tiffo instead of here.

## How it's built

`index.html` is the whole site in one file. It's **built** from the readable source in [`src/`](src/):

| File | What it does |
|---|---|
| `src/engine.js` | The "brain", no AI needed: ingredients, units, freshness and food-safety rules, recipe matching, ranking, swaps, and updating the kitchen after cooking. |
| `src/features.js` | Icons and illustrations, Rescue My Food, the Meal Planner and shopping list, guided cooking mode, and photo/receipt scanning. |
| `src/recipes.js` | The curated library: 42 dishes (19 Filipino) including breakfasts, snacks and desserts, plus 12 drinks (smoothies, shakes, fresh juices), with exact amounts, essential vs optional ingredients, explained swaps, storage and reheating. |
| `src/app.js` | The screens: Home, My kitchen, Cook something, "I made this", Saved. |
| `src/ai.js` | Settings and the AI connection (Claude in claude.ai, free Gemini through Puter, or your own key via the `pantry-ai` Supabase function). |
| `src/cloud.js` | Sign-in and syncing with Supabase. |
| `src/plate.js`, `src/fix.js`, `src/status.js`, `src/boot.js` | Dish drawings, Rescue My Dish fixes, the AI badge, and startup. |
| `src/base.css`, `src/extra.css`, `src/body.html` | Look and page structure. |
| `src/test-engine.js` | The brief's acceptance tests: `node src/test-engine.js` |
| `src/test-audit.js` | The Phase 1 completion audit (modes, maths, deductions, leftovers, freshness, ranking): `node src/test-audit.js` |
| `src/test-scenarios.js` | The main-branch review's test scenarios (leftover dates, batches, missing amounts, scaling, best-before vs use-by): `node src/test-scenarios.js` |
| `src/test-final.js` | Final technical pass: scaling × deductions × unknown amounts, tolerances, leftover dates: `node src/test-final.js` |
| `src/test-browser-*.py` | Browser tests (Playwright): review scenarios, AI status, click every button on desktop/tablet/phone, old-data conversion, full audit |
| `src/test-browser-scenarios.py` | The same scenarios clicked through in a real browser with Playwright, on desktop and phone sizes (uses stand-ins for Supabase and Puter) |

After changing anything in `src/`, rebuild from inside `src/` with `python3 build.py` (it writes `src/index.html`; move it up to `koken/index.html`).

### Food-safety rules
Freshness times are deliberately at the short end of public guidance: the USDA / FoodSafety.gov cold-storage chart (fridge at 4°C / 40°F or colder; freezer times are for quality, since frozen food stays safe), and the UK Food Standards Agency for cooked rice (eat within 24 hours, reheat once). Printed use-by dates always win. Cooked or perishable food with an unknown history is never called safe, and it's left out of recipes.

## Recipe photos

36 dishes show a real photo from **Wikimedia Commons** under free licences (CC0, CC BY, CC BY-SA, public domain). Each one was checked by eye to show that dish, and each recipe page credits the photographer and licence with a link. Photos load at 500 px wide; if one can't load, the drawn illustration stays. The other dishes keep their illustration until a matching photo is found. The list lives in `src/photos-src.json` and `PHOTOS` in `src/recipes.js`.

To add your own photo instead: put it in `img/` (about 800×1000, WebP or JPG, under 120 KB) and list it in `PHOTOS` as `{ file: "name.webp", credit: "Photo: …" }`.

## Recipe feedback

After cooking (or any time), **How did it go?** offers: it turned out well, it needs improvement, I changed an ingredient, the quantities were wrong, the instructions were unclear, or it didn't work. "Turned out well" ranks a recipe up for that person; problems rank it down.

The **This didn't work** button on a recipe saves the reason on the device and, when signed in, to the `pantry_feedback` table in Supabase (people can add reports but can't read anyone's). Recipes reported as not working are ranked lower for that person.

## Donut tip jar 🍩

"Saved you time? Buy the developer a donut!" appears at the bottom of Home and Saved recipes, the same way as in Tiffo. It stays **hidden** until you fill in at least one setting in `CONFIG` at the top of `src/ai.js` (then run `python3 src/build.py`):
- `GCASH_QR`: your GCash QR image (in GCash: QR → Receive → save image). Put the file next to `index.html` (e.g. `gcash-qr.png`) or use an image URL.
- `GCASH_NAME`: optional name shown under the QR.
- `TIP_URL`: your Ko-fi or PayPal page.
