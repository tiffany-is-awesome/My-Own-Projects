# Genius problem tracker

Every problem Tiffany listed, and where Genius stands on it. Updated as each wave ships.

**Solved** = shipped and tested · **Partly** = some of it works, the rest is planned · **Planned** = queued, with the wave it belongs to · **Out of scope** = not worth the complexity, with the reason.

Waves still to come, in order:
1. **Blog comments**: shipped in PR 132, database live
2. **Smooth & draggable**: calmer animations and duplicate entries shipped in PR 134
2b. **Links everywhere + link map**: shipped in PR 135 (text, pictures, stickers and buttons link to any page, post or address; link map with drag or tap to connect)
2c. **Site overview**: shipped in PR 136 (every page as a thumbnail, tap to edit, Design styles every page, each page can have its own look)
3. **One source of truth + privacy**: privacy part shipped in PR 137 (private contact details live in an owner-only table, Go live shows what's public). Still to do: shared profile (name, title, bio, contact) feeding resume and blog, per-field "private" switch, "what will be public" summary at Go live
4. **Applications**: job matcher and private application tracker shipped in PR 143. Still to do: job matcher (paste a job ad: keywords, what they really want, what to trim), application kit checklist (cover letter, portfolio, file names), resume versions with "sent to" notes
5. **Maintenance**: site checkup (stale posts, review dates, broken links, expired certifications), reminders, "last updated" dates on posts
6. **Blog writing extras**: shipped in PR 145 ([toc], footnotes, %% notes to self %%, related posts, heading and placeholder checks, code keeps indentation). Was: table of contents, heading checks, footnotes, code blocks that keep indentation, notes to self that never publish, related posts at the end
7. **Guides and inspiration**: shipped in PR 146 (10-step resume and blog guides with progress, examples, think questions, take-me-there buttons; Help me think question bank). Was: step-by-step beginner guides for a resume and a blog, deeper thinking questions
8. **Original music** in familiar styles (never copies): shipped in PR 147 (11 tracks incl. cafe jazz, bossa, 8-bit, music box, night drive, campfire folk)
9. **Team editing** (invite a helper, roles, change log): shipped in PR 148

## Starting and editing

| Problem | Status | Where / plan |
|---|---|---|
| First experience feels like a form | Solved | Guided start, account asked last (PR 110, 122) |
| Blank-page fear | Solved | Templates with example text; "Start from scratch" uses prompts, not a blank page (PR 128) |
| Import an existing resume | Solved | PDF, Word, text or paste, reviewed before use, nothing invented (PR 128) |
| Returning users restart the flow | Solved | "Continue editing" on the start screen (PR 128) |
| Editing in a form, not on the page | Solved | Tap any text on the preview to edit it (PR 126) |
| Reordering one step at a time | Solved | Drag sections and entries on the preview (PR 126) |
| Enter makes a new section, not a bullet | Solved | Enter splits a bullet, Backspace on empty removes it (PR 126) |
| Preview doesn't update right away | Solved | In-place preview updates, no reload flash (PR 126) |
| Afraid to experiment | Solved | Undo/redo for everything, version history, restore (PR 112) |
| Duplicate an entry or project | Solved | Duplicate projects (PR 116); entries: Planned (wave 2) |
| Pasted Word text brings strange spacing | Solved | Paste cleanup in the writing editor (PR 121) |
| Optional fields show errors | Solved | No required fields except name; optional labels (PR 128) |
| Rename a resume without a settings page | Solved | Click the name in the toolbar (PR 128) |
| Can't tell which design setting does what | Partly | Style kits and grouped Design panel; plain-language labels everywhere. More in wave 2 |
| Too many controls for beginners | Solved | Simple mode shows 6 tools, "More tools" shows the rest (PR 110) |
| Everything draggable | Partly | Sections, entries, buttons, stickers drag. Photo, highlights and free placement: wave 2 |
| Glitchy animations | Partly | Preview no longer reloads on each change (PR 126); animation timing pass: wave 2 |
| Clean, handmade, polished look | Solved | Handmade design layer (PR 130) |
| No emojis, simple line icons | Solved | Line icons across the app (PR 127), icon library and icon maker (PR 131) |

## Resume details

| Problem | Status | Where / plan |
|---|---|---|
| Different date formats | Partly | Month/year pickers keep new dates consistent (PR 128); checker flag for mixed formats: wave 5 |
| Can't remember exact months | Solved | Month is optional, year is enough (PR 128) |
| Current job end date | Solved | "I work here now" switch (PR 128) |
| Overlapping positions | Solved | Entries keep their own dates; order is yours, nothing re-sorts them |
| Promotions within one company | Planned | Wave 6: "add another role at this company" grouping |
| Official title vs understandable title | Planned | Wave 4: optional "also known as" line under the title |
| Unusual qualifications, incomplete education | Solved | Education fields are free text; custom sections for anything else |
| Expiring certifications | Planned | Wave 5: expiry date with a reminder |
| Unusual grading systems, locations, characters | Solved | Free-text fields, full Unicode, no address validation |
| Long organization names push dates | Solved | Dates wrap under the title on narrow layouts |
| Volunteer leadership, part-time | Solved | Custom sections and free-text bullets |
| Relevant experience first | Solved | Drag sections and entries into any order |
| ATS robots can't read the design | Solved | ATS version and plain-text copy (PR 113) |
| Fits on one page | Solved | Squeeze to one page, page-break warning (PR 120, 111) |
| LinkedIn and portfolio links | Solved | Separate fields (PR 128) |
| Photo optional, cropping | Partly | Upload, replace, remove, shapes and frames (PR 115); cropping: wave 2 |
| Writing help without invented achievements | Solved | Built-in helper and optional Puter AI, never adds facts (PR 123) |
| Job description decoding, keyword priority | Planned | Wave 4: job matcher |
| Over- or underqualified | Planned | Wave 4: matcher suggests what to trim and which transferable skills to lead with |
| Confidential projects | Planned | Wave 3: private fields + "describe without naming the client" prompt |
| Resume version confusion | Partly | Duplicate + named versions (PR 112, 116); "sent to" notes: wave 4 |
| Unprofessional file names | Solved | Downloads are named after you (PR 116) |
| Incomplete application packages | Planned | Wave 4: application kit checklist |

## Blog writing

| Problem | Status | Where / plan |
|---|---|---|
| Fun, interactive posts (scroll, sticky note, book, letter, confetti, curtain) | Solved | Surprises button in the writing editor (PR 133). Taps reveal; effects play once, blogs only, off with reduced motion |
| Comment spam and moderation | Solved | Comments with spam guard (trap field, timer, rate limit, links held) and moderation (PR 132) |
| Heading hierarchy, repeated headings | Planned | Wave 6: heading check in Review |
| Table of contents | Planned | Wave 6 |
| Long paragraphs, readability | Solved | Review mode flags them (PR 121) |
| Code blocks lose indentation | Planned | Wave 6 |
| Notes to self that never publish | Planned | Wave 6 |
| Draft titles | Solved | Posts save as drafts with any title |
| Image descriptions (alt text) | Solved | Checker flags missing ones (PR 111) |
| Social sharing previews | Partly | Downloaded sites get full previews (PR 116); live links use generic previews (Tiffany's choice) |
| Dead-end articles | Planned | Wave 6: related posts at the end |
| Correct a post but keep its date | Planned | Wave 5: "updated on" date separate from published date |
| Preview without publishing | Solved | Drafts preview in the editor; nothing is public until Go live |
| Accidental publication | Solved | Go live is a deliberate switch with a checker banner (PR 111) |
| Start here for new visitors | Solved | Pinned "Start here" posts (PR 124) |
| Newsletter, analytics | Out of scope | Needs email sending and tracking; adds cost and privacy questions |
| Mathematical notation, right-to-left text | Out of scope | For now: rare for personal sites, heavy to support well |
| Footnotes, tables, nested lists | Planned | Wave 6 |

## Personal website

| Problem | Status | Where / plan |
|---|---|---|
| No reliable backup / lock-in | Solved | Backup file, full-site zip, version history (PR 112, 116) |
| Broken links | Solved | Checker (PR 111), link map flags broken and draft links (PR 135); scheduled checkup: wave 5 |
| Pages feel scattered; want to style them all at once | Solved | Site overview with page thumbnails; Design changes every page; per-page look with "use on every page" (PR 136) |
| Want to reuse a page in another project | Solved | Copy or move a page to any of your projects; it takes the new style (or keeps its own) and broken links point home (PR 141) |
| Hard to see how pages connect | Solved | Link map: every page as a card, drag a link onto a page to reconnect (PR 135) |
| Want a sticker, picture or word to open a page | Solved | Any sticker, picture or text link can go to a page, post or web address (PR 135) |
| Stale information | Solved | Checker flags year-old posts, past "review by: YYYY-MM-DD" notes, expired certifications and a resume untouched for 6 months; posts show "Updated" dates; My Projects shows "Checkup due" (PR 144) |
| One bio, many places | Solved | Same details everywhere: link projects, change name/title/bio/photo/contact once (PR 142); private details are never copied where they'd show |
| Public vs private details | Planned | Wave 3 |
| Keyboard focus visibility | Solved | Clear dashed focus rings (PR 130) |
| Reduced motion | Solved | Respected in the app (PR 130); visitor sites: wave 2 |
| Printing | Solved | Print-ready PDF (PR 113, 120) |
| Mobile and narrow screens | Solved | Phone/tablet preview, responsive templates |
| Language declaration | Solved | Pages declare their language |
| Skip-to-content link, site search | Planned | Wave 6 |
| Contact form failures and spam | Out of scope | No server mail; buttons link to email instead, which always works |
| Domain expiration, redirects | Out of scope | Sites live on Genius links; no custom domains yet |
| Cookie consent | Solved | Genius sites set no tracking cookies, so none is needed |
| Different audiences | Planned | Wave 4: "for recruiters / for clients" start-here views |
| Multiple languages | Out of scope | For now: duplicate a project for each language |
| Team editing, permissions, audit log | Solved | Invite helpers by email, owner-only publishing, "by a helper" in history (PR 148) |
| Stolen content, analytics accuracy | Out of scope | Not solvable reliably by a static site |
| Pricing trust | Solved | Free, no hidden charges, no upsells in the editor |
| Newsletter sign-ups | Solved | Movable Subscribe box; private subscriber list with CSV download (PR 149) |
| Ads and sponsors | Solved | Movable Ad spot: sponsor ad anywhere; ad-network code runs only in a locked box (PR 149) |
| Reader support / tips | Solved | Movable "Support me" button linking to Ko-fi, Buy Me a Coffee or Patreon; no payments in Genius (PR 149) |
| Edit and animate every single part | Solved | "Any part" tool: tap anything for its own color, size, style, position and animation (PR 150) |
| Basic editing-app tools | Solved | Underline, strikethrough, highlight, text case, Ctrl+B/I/U/K, find and replace, copy/paste/duplicate/delete keys, to back, lock, line up, letter and line spacing, layers, copy look (PR 152) |
| Next steps, decisions, explanations, getting unstuck | Solved | Help button: What next? (from the guide and Check), What goes here? (page structure with reasons), What does this do? (every tool explained), I am stuck (searchable answers), plus the tour (PR 155) |
| Search, topics, scheduling, renamed links | Solved | Blog search box + topic chips for readers, Publish later, old page/post links redirect after a rename (PR 156) |
| Site in more languages | Solved | Publish tab: Languages box, Translate window (optional Puter AI), readers get a switcher and see their own language first (PR 157) |
| Genius in my language | Solved | Language picker on the top bar and in Help. PR 160: home page, start wizard, sign-in, every panel, buttons, messages and Check tips (genius/lang/*.js); step-by-step guides still English. Earlier: menus, tools, tour and helper in Filipino, Spanish, French, Portuguese, Indonesian; opens in the browser's language (PR 158) |
| Feedback to the maker | Solved | Help → Send feedback; one private inbox for all sites at /feedback/ (PR 159, needs the site_feedback migration) |
| Little things: lost work, phones, taps | Solved | Unsaved changes stay on the device and come back after a crash or closed tab; offline shows a clear note and saves when back; phone top bar no longer spills sideways; bigger tap targets on touch screens (PR 163) |
| Little things: PDF, Back button, empty blog | Solved | Resume PDF keeps a clean margin on every page and saves as "Name-Resume"; printed blog posts skip menus and boxes; phone Back closes a popup instead of leaving; a live blog with no posts says the first one is coming (PR 164) |
| First post on an offline blog | Solved | Publishing a post while the blog is still offline asks "Put my blog live?" with one button (PR 165) |
| Photo framing, promotions | Solved | "Center my face": tap your face once and every round or square photo crop centers on it. Back-to-back roles at the same company group under it as a promotion, automatically (PR 166) |
| Edit right on the page, add text anywhere | Solved | Resumes open on the page itself (form is one click away), "+ Add text here" between any two sections, new text headings and bodies editable in place, UPPERCASE headings keep what you typed (PR 167) |
