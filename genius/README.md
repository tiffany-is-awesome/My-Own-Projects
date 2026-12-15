# Resume & Blog Genius

Make a resume or a blog by picking a template and filling in a form, watch a live preview as you type, then flip one switch to get a link you can share.

- **Builder:** [`genius/`](https://tiffany-is-awesome.github.io/My-Own-Projects/genius/)
- **Live pages:** `genius/site.html?s=<address>` (blog posts add `&p=<post address>`)

## What's in Phase 1
- 4 resume templates (Classic, Modern, Minimal, Bold) and 3 blog templates (Clean, Magazine, Cozy), each with an accent color
- Friendly forms with repeatable jobs, schools and projects; blog posts in simple Markdown with a formatting toolbar
- Live preview on desktop or phone size, autosave, Print / Save as PDF, download as HTML
- Email + password accounts, a "My sites" dashboard, publish switches for sites and for each post, custom addresses

Coming next: Phase 2 AI drafting, Phase 3 drag-and-drop blocks.

## Files
| File | What it does |
|---|---|
| `index.html`, `app.js`, `app.css` | The builder: landing page, sign-in, my sites, editor |
| `site.html` | The public live page for a resume or blog |
| `render.js` | Turns saved data into the finished page. Used by both the preview and the live page, so they always match. Escapes everything people type |
| `config.js` | App name and the Supabase address + publishable key (safe to be public) |

## Backend
Shared Supabase project, tables `genius_sites` and `genius_posts`. The full setup, including Row Level Security, is in [`supabase/genius.sql`](../supabase/genius.sql). Owners can change only their own rows; visitors can read only published sites and posts, and never see account ids.

No build step: plain HTML and JavaScript, served straight from GitHub Pages.
