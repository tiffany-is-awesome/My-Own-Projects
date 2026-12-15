# Resume & Blog Genius

Design a resume or a blog as a real website: pick a template for the occasion, make it yours in a full-screen editor with a big live preview, then flip one switch to get a link you can share. PDF too, for resumes.

- **Builder:** [`genius/`](https://tiffany-is-awesome.github.io/My-Own-Projects/genius/)
- **Live pages:** `genius/site.html?s=<address>` (blog posts add `&p=<post>`, extra pages add `&pg=<page>`)

## Features
- **20 templates for different occasions:** job hunting, senior & corporate, creative jobs, students & first job, tech, school & scholarships, freelance; blogs for everyday, news, personal stories, travel, food & recipes, tech & gaming, hobbies, portfolios, journals, weddings & events
- **Full-screen editor:** tool rail (Templates, Content, Sections, Design, Pages, Buttons, Go live), a panel you can hide for an almost full-screen preview, desktop / tablet / phone preview, undo and redo (Ctrl+Z / Ctrl+Y)
- **Design:** 10 one-click style kits, 23 fonts, accent / background / text colors, photo upload with 7 shapes, 8 frames and 5 sizes
- **Resume sections:** reorder, hide, rename, and add your own (Awards, Certifications, Volunteering…)
- **Extra pages** (About me, Portfolio, Services, Contact, Gallery…) with an automatic menu
- **Buttons** that lead to your pages, email or any web address
- **My projects:** everything you've made, with search, filters, sorting, duplicate and delete
- Publish switches for sites and for each blog post, custom addresses, autosave, Print / Save as PDF, download as HTML

Plan: wave 2 adds the button studio (icon maker, more looks and shapes, drag-and-drop placement); wave 3 adds portfolio mode and skills that link to blog posts. AI drafting comes after.

## Files
| File | What it does |
|---|---|
| `index.html`, `app.js`, `app.css` | The builder: landing page, sign-in, my projects, editor |
| `site.html` | The public live page for a resume or blog |
| `render.js` | Turns saved data into the finished page. Used by both the preview and the live page, so they always match. Escapes everything people type |
| `config.js` | App name and the Supabase address + publishable key (safe to be public) |
| `tests/smoke.js` | Clicks through the whole app in Chromium against a fake in-memory Supabase |

## Backend
Shared Supabase project, tables `genius_sites` and `genius_posts`. The full setup, including Row Level Security, is in [`supabase/genius.sql`](../supabase/genius.sql). Owners can change only their own rows; visitors can read only published sites and posts, and never see account ids. Design choices, pages and buttons live inside each site's `data` column, so new features need no database changes.

No build step: plain HTML and JavaScript, served straight from GitHub Pages.
