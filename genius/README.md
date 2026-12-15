# Resume & Blog Genius

Design a resume or a blog as a real website: pick a template for the occasion, make it yours in a full-screen editor with a big live preview, then flip one switch to get a link you can share. PDF too, for resumes.

- **Builder:** [`genius/`](https://tiffany-is-awesome.github.io/My-Own-Projects/genius/)
- **Live pages:** `genius/site.html?s=<address>` (blog posts add `&p=<post>`, extra pages add `&pg=<page>`, the portfolio Blog page is `&v=blog`, a blogger's profile is `&v=about`)

## Features
- **20 templates for different occasions:** job hunting, senior & corporate, creative jobs, students & first job, tech, school & scholarships, freelance; blogs for everyday, news, personal stories, travel, food & recipes, tech & gaming, hobbies, portfolios, journals, weddings & events
- **Full-screen editor:** tool rail (Templates, Content, Sections, Design, Pages, Buttons, Go live), a panel you can hide for an almost full-screen preview, desktop / tablet / phone preview, undo and redo (Ctrl+Z / Ctrl+Y)
- **Design:** 10 one-click style kits, 23 fonts, accent / background / text colors, photo upload with 7 shapes, 8 frames and 5 sizes
- **Resume sections:** reorder, hide, rename, and add your own (Awards, Certifications, Volunteering…)
- **Extra pages** (About me, Portfolio, Services, Contact, Gallery…) with an automatic menu
- **Buttons** that lead to your pages, email or any web address
- **My projects:** everything you've made, with search, filters, sorting, duplicate and delete
- Publish switches for sites and for each blog post, custom addresses, autosave, Print / Save as PDF, download as HTML

- **Button studio:** icon maker (24 icons or any emoji, position, background, color), 7 looks, 5 shapes, 3 sizes, separate / connected / stacked groups, drag the buttons to the top, bottom, sides or a floating corner, and point them at the next or previous page, back to top, a page, the blogger's profile, email or the web
- **Drag to reorder** buttons, resume sections and pages

- **Portfolio mode:** connect your blog to your resume site for a Blog page in the menu and your latest posts on the resume (only live blogs and published posts show)
- **Prove your skills:** link any skill to a blog post; it becomes a ✓ link on your resume
- **QR codes** for live sites: classic, rounded or dots, any color, download as PNG or SVG, also from My projects
- **Animations:** 6 ready-made combos (Calm, Lively, Elegant, Playful, Night sky, Professional) or mix your own: 7 entrances, 5 name effects, 5 button effects, 3 moving backgrounds, 3 speeds. CSS only, off for people who ask for less motion, never in the PDF

- **Guided start:** four quick questions (resume or blog, the occasion, a vibe, your name) build a finished-looking draft with matching template, colors, fonts, animations and pages. "I'd rather choose everything myself" opens the full picker
- **Simple mode:** the editor starts with 5 tools; "+ More tools" shows all of them (remembered per browser)
- **Check (pre-publish checker + design evaluator):** a score, a "fix these first" list, tips, and what's already great, each with a Fix button that jumps to the right field. Catches missing contact info, leftover example text, bad emails/links, buttons that lead nowhere or to deleted pages, empty pages, repeated skills and achievements, mixed date styles, end-before-start dates, likely 2-page resumes, pictures without alt text, unpublished or duplicate posts, low-contrast colors, decorative body fonts, too much animation, and characters broken by copy and paste. The Go live panel shows how many things are left to fix
- **Tidier printing:** headings never get stranded at the bottom of a PDF page, and pasted bullets (•, -, ➢, 1.) all come out the same
- **Version history:** 🕘 History in the top bar. Name and save a version any time; it also saves automatically every few minutes, when you open or close a project, and when you go live. Each version says what changed since the one before. Peek at an old version in the preview without touching your work, then restore it in one click (your current work is saved first, and Undo still works). For blogs, posts come back too, and deleted posts return as drafts. Versions are private (table `genius_versions`)
- **ATS version (resumes):** in Check, a plain one-column version that job-application robots can read: standard headings, no photo, icons or columns, clickable links. Preview it, save it as a PDF, copy all of it as plain text, download a neatly named .txt (like Maria-Santos-Resume.txt), or copy one section at a time with character and word counts for forms with limits
- **Encouraging prompts:** a gentle question floats above the preview ("What inspires you?", "Which result can you put a number on?") with a cheer now and then. Blog prompts have "Write about this", which starts a new post with that question as its title. Hide them with ✕, bring them back in Design. Never shown on published sites
- **Graphics:** ✨ Graphics tool with 13 original backgrounds (dots, grid, notebook, gingham, waves, confetti, stars, soft gradients), 22 hand-drawn stickers you drag anywhere on the preview (size, turn, see-through, color, copy, to front), and **My pictures**: upload once, use everywhere as a background (fill or repeat, with a soften slider), a picture sticker, a post cover or a picture in a post. The smart optimizer shrinks big pictures (max 1600 px, WebP) before upload, and the Photo button in posts asks you to describe each picture so it has alt text. Pictures live in the private-folder, public-read storage bucket `genius-media`
- **Take it with you:** Go live explains where the site lives and offers ⬇ Whole website (.zip), every page as plain HTML with working links and link-preview tags plus a README on putting it on GitHub Pages or Netlify, and 💾 Backup file (.json). My projects has 💾 Backup on each card and ⬆ Open a backup, which brings a backup back as a new private draft (posts included)
- **Link previews:** downloads include Open Graph and Twitter tags (title, description, photo). Live links show a friendly generic preview, because GitHub Pages can't build a page per site
- **⭐ Top picks:** 3 recommended templates for resumes and 3 for blogs are marked, so you don't have to compare all 20
- **Sound:** 🔊 Sound tool with 6 click sounds (pop, click, chime, bubble, sparkle, whoosh) for buttons or all links, and for blogs only, 5 background music pieces (Calm keys, Lo-fi study, Sunny pluck, Cozy rain, Dreamy space) with volume. Everything is synthesized live in the browser (`sound.js`), so it's original and needs no audio files. Music only starts when a reader presses ♪

- **Designer templates:** Editorial, Swiss and Ledger resumes and Journal and Gallery blogs (25 templates in all). The ⭐ Top picks are now Classic, Editorial and Swiss for resumes and Journal, Clean and Gallery for blogs
- **New look:** the app itself is paper, ink and one accent color, with serif headings and no gradients anywhere

- **Layout & spacing:** Snug, Normal or Airy spacing, narrow/standard/wide pages and three text sizes, applied to every section at once. Resumes get ✨ Squeeze onto one page, and Check points to it when a resume runs long. Stickers can be nudged pixel by pixel with arrow buttons or the keyboard
- **Writing editor (blog posts):** live word and character count, reading time and reading level. 🎯 Focus opens a full-screen page with just you and your words (Esc to leave). 🧱 Starters add a ready structure (Story, How-to, List, Review, Reflection). 🔍 Review proofreads as you type: repeated words, very long sentences, small-letter starts, lowercase "i", double spaces, "!!!", filler words, walls of text and broken characters, and clicking an issue highlights it. Pasting from Word or Google Docs is cleaned up automatically (bullets, odd spaces, extra blank lines)
- **Almost effortless start:** the guided start is now two clicks and your name (colors are optional on the last step), and you only make an account at the very end, to save what you built. The home page leads with what the app does for you: no blank page, saves itself, checks itself, live in one switch. Example name: Harper Sorelia
- **💡 Ideas → paragraph:** jot rough notes, one per line, pick Friendly, Professional or Excited, and get a paragraph to edit. The built-in helper works instantly, offline and with no account. **✨ Smarter AI (Puter)** is optional: it rewrites the notes with real AI after the writer signs in to their own free Puter account (Puter's user-pays model, so the site owner pays nothing). The Puter script only loads when someone presses that button
- **⚡ 10-second highlights:** up to 3 bold "At a glance" lines at the top of a resume (also first in the ATS version). ✨ Suggest from my resume picks them for you: years of experience plus your strongest numbers. Check reminds you if they're missing
- **📌 Start here (blogs):** pin 1 to 3 posts and first-time visitors see a "New here? Start with these" shortlist at the top. Check nudges once you have 3+ posts

Next: one source of truth (update once, everywhere), an application tracker, project pages and relevant posts, stale-post reminders, private fields.

## Files
| File | What it does |
|---|---|
| `index.html`, `app.js`, `app.css` | The builder: landing page, sign-in, my projects, editor |
| `site.html` | The public live page for a resume or blog |
| `render.js` | Turns saved data into the finished page. Used by both the preview and the live page, so they always match. Escapes everything people type |
| `config.js` | App name and the Supabase address + publishable key (safe to be public) |
| `vendor/qrcode.js` | QR code generator by Kazuhiko Arase (MIT license, unchanged copy of qrcode-generator 1.4.4) |
| `tests/smoke.js` | Clicks through the whole app in Chromium against a fake in-memory Supabase |

## Backend
Shared Supabase project, tables `genius_sites` and `genius_posts`. The full setup, including Row Level Security, is in [`supabase/genius.sql`](../supabase/genius.sql). Owners can change only their own rows; visitors can read only published sites and posts, and never see account ids. Design choices, pages and buttons live inside each site's `data` column, so new features need no database changes.

No build step: plain HTML and JavaScript, served straight from GitHub Pages.
