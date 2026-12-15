/* Resume & Blog Genius: comments under blog posts on live sites.
   Reads approved comments, lets visitors add one. The database decides what shows right away and what waits for the author
   (links and spammy words wait; the author can also hold everything). A hidden trap field and a short timer stop simple bots. */
(function (root) {
  "use strict";
  const CSS = `.g-comments{max-width:720px;margin:48px auto 24px;padding:0 20px;font:inherit;color:inherit}
.g-comments h2{font-size:1.35em;margin:0 0 16px}
.g-cm{padding:14px 0;border-top:1px solid color-mix(in srgb,currentColor 14%,transparent)}
.g-cm b{display:block;font-size:.95em}.g-cm time{font-size:.8em;opacity:.65;margin-left:6px;font-weight:400}
.g-cm p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.g-cm-empty{opacity:.7;margin:0 0 8px}
.g-cform{display:grid;gap:10px;margin-top:20px;padding-top:18px;border-top:1px solid color-mix(in srgb,currentColor 14%,transparent)}
.g-cform label{display:grid;gap:4px;font-size:.9em;font-weight:600}
.g-cform input,.g-cform textarea{font:inherit;font-weight:400;color:inherit;background:color-mix(in srgb,currentColor 4%,transparent);border:1.5px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:8px;padding:10px 12px}
.g-cform input:focus,.g-cform textarea:focus{outline:2px solid color-mix(in srgb,currentColor 50%,transparent);outline-offset:1px}
.g-cform .g-trap{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.g-cform button{justify-self:start;font:inherit;font-weight:600;padding:10px 18px;border-radius:999px;border:0;cursor:pointer;background:var(--g-accent,currentColor);color:#fff}
.g-cform button:disabled{opacity:.6;cursor:default}
.g-cnote{font-size:.9em;margin:0;opacity:.85}.g-cnote.err{color:#b91c1c;opacity:1}
@media print{.g-comments{display:none}}`;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const when = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); } catch (e) { return ""; } };

  /** Is this post open for comments? (Blog setting + per-post switch, both in the site's data.) */
  function allowed(site, post) {
    const d = (site && site.data) || {};
    return !!post && d.commentMode !== "off" && !(Array.isArray(d.commentsOff) && d.commentsOff.includes(post.id));
  }

  async function mount(sb, site, post, host, accent) {
    if (!allowed(site, post) || !host) return;
    if (!document.getElementById("g-cm-css")) { const st = document.createElement("style"); st.id = "g-cm-css"; st.textContent = CSS; document.head.appendChild(st); }
    const box = document.createElement("section"); box.className = "g-comments"; box.setAttribute("aria-label", "Comments");
    if (accent) box.style.setProperty("--g-accent", accent);
    host.appendChild(box);
    const shownAt = Date.now();
    const list = async () => {
      const { data, error } = await sb.from("genius_comments").select("id,name,body,created_at").eq("post_id", post.id).order("created_at", { ascending: true });
      if (error) return null;
      return data || [];
    };
    const draw = (items, note, isErr) => {
      if (items === null) { box.remove(); return; }    // comments aren't set up on this site yet: stay quiet
      box.innerHTML = `<h2>${items.length ? items.length + " comment" + (items.length === 1 ? "" : "s") : "Comments"}</h2>
        ${items.length ? items.map((c) => `<div class="g-cm"><b>${esc(c.name)}<time datetime="${esc(c.created_at)}">${esc(when(c.created_at))}</time></b><p>${esc(c.body)}</p></div>`).join("") : `<p class="g-cm-empty">No comments yet. Be the first.</p>`}
        <form class="g-cform" novalidate>
          <label>Your name<input name="name" maxlength="60" autocomplete="name" required></label>
          <label>Your comment<textarea name="body" rows="4" maxlength="2000" required></textarea></label>
          <label class="g-trap" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>
          ${note ? `<p class="g-cnote${isErr ? " err" : ""}" role="status">${esc(note)}</p>` : ""}
          <button type="submit">Post comment</button>
        </form>`;
      const f = box.querySelector("form");
      f.onsubmit = async (e) => {
        e.preventDefault();
        const name = f.name.value.trim(), body = f.body.value.trim();
        if (f.website.value) return draw(items, "Thanks!");                    // a bot filled the trap: pretend all is well
        if (!name) { f.name.focus(); return say("Please add your name."); }
        if (body.length < 2) { f.body.focus(); return say("Please write a comment first."); }
        if (Date.now() - shownAt < 3000) return say("That was quick! Give it a second and try again.");
        const btn = f.querySelector("button"); btn.disabled = true; btn.textContent = "Posting…";
        const { error } = await sb.from("genius_comments").insert({ post_id: post.id, site_id: site.id, name, body });
        if (error) { btn.disabled = false; btn.textContent = "Post comment"; return say(/P0001/.test(error.code || "") || error.message.length < 90 ? error.message : "Couldn't post that. Please try again.", true); }
        const fresh = await list();
        const mine = fresh && fresh.some((c) => c.body === body && c.name === name);
        draw(fresh, mine ? "Thanks! Your comment is up." : "Thanks! The author will look at it before it shows.");
      };
      function say(t, err) { let n = f.querySelector(".g-cnote"); if (!n) { n = document.createElement("p"); f.insertBefore(n, f.querySelector("button")); } n.className = "g-cnote" + (err === true || err === undefined ? " err" : ""); n.textContent = t; }
    };
    draw(await list());
  }

  const api = { mount, allowed };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.GeniusComments = api;
})(typeof window !== "undefined" ? window : globalThis);
