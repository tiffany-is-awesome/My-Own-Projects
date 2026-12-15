/* Resume & Blog Genius: step-by-step guides for people who have never made a resume or a blog.
   Each step: a short lesson, an example, questions that make you think (not ready-made answers),
   where to do it in the editor (go), and how we can tell it's done (done). Plain data, no network. */
(function () {
  "use strict";
  const has = (v) => v != null && String(v).trim() !== "";
  const words = (t) => (String(t || "").match(/[A-Za-zÀ-ÿ0-9']+/g) || []).length;
  const list = (v) => (Array.isArray(v) ? v : []);
  const bullets = (d) => list(d.experience).flatMap((x) => String(x.bullets || "").split("\n")).filter((x) => x.trim());

  const RESUME = {
    title: "Your first resume, step by step",
    intro: "A resume is not your life story. It's a short ad that answers one question: \"Why should we talk to this person?\" Ten steps, about 30 minutes. You can stop anywhere and come back; everything saves itself.",
    steps: [
      { id: "target", title: "Pick who it's for",
        body: "Before you type anything, choose one kind of job (or school, or client). A resume that tries to fit everyone convinces no one.\n\nFind one real job post you'd like. Highlight the skills and words it repeats. Those are the words your resume should prove.",
        think: ["If you could only be hired for one thing, what would it be?", "Which job post made you think \"I could do that\"? Why that one?", "What does that employer worry about, and how could you calm that worry?"],
        go: { tab: "content", path: "headline" }, done: (d) => has(d.headline) },
      { id: "contact", title: "Name and contact details",
        body: "Use your full name and an email that sounds grown-up (firstname.lastname@… is perfect). Add a phone number and your city.\n\nSkip your full home address, birthday, ID numbers and marital status. Employers don't need them, and they're personal.",
        example: "Harper Sorelia · harper.sorelia@email.com · +63 917 555 0123 · Makati",
        go: { tab: "content", path: "email" }, done: (d) => has(d.name) && /@/.test(d.email || "") && !/example\.com$/i.test(d.email || "") },
      { id: "headline", title: "A headline that says what you want",
        body: "Under your name, write the job you're going for, not just the one you had. Keep it to a few words.",
        example: "Junior Graphic Designer · Customer Support Specialist · Nursing Student looking for an internship",
        go: { tab: "content", path: "headline" }, done: (d) => has(d.headline) && words(d.headline) <= 10 },
      { id: "summary", title: "Your summary in three sentences",
        body: "A simple formula: who you are, what you're great at, and what you want next. Write it last if you're stuck; it's easier once the rest is done.",
        example: "Customer support specialist with 2 years of experience in a busy online store. I calm upset customers and turn them into fans. Looking for a team where I can grow into training others.",
        think: ["What do people thank you for?", "What part of your work makes time fly?", "If your best friend described you to a boss, what would they say first?"],
        go: { tab: "content", path: "summary" }, done: (d) => words(d.summary) >= 15 },
      { id: "experience", title: "Experience: show results, not duties",
        body: "For each job, write 2 to 5 lines. Start each with an action word (led, built, fixed, taught, sold) and end with what changed because of you.\n\n\"Responsible for social media\" says what you were supposed to do. \"Grew our page from 800 to 5,000 followers in a year\" says what you actually did.",
        example: "- Answered 60+ customer messages a day with a 4.9/5 rating\n- Wrote the store's return guide, cutting repeat questions by half",
        think: ["What would have gone wrong if you hadn't been there?", "What did you do that nobody asked you to?", "What's one thing you made faster, cheaper, bigger or easier?"],
        go: { tab: "content", path: "experience.0.bullets" }, done: (d) => bullets(d).length >= 2 },
      { id: "numbers", title: "No numbers? Find them",
        body: "Most people did measurable things and just never counted. Estimates are fine if they're honest (\"about 40\", \"roughly 3 hours a week\").\n\nCount: how many (people, orders, posts, events), how often (daily, weekly), how fast (saved time, met deadlines), how much (money, followers, grades), before and after.",
        think: ["How many people did your work reach or help?", "What took 2 hours before you and 20 minutes after?", "Which of your results would you brag about to your family?"],
        go: { tab: "content", path: "experience.0.bullets" }, done: (d) => bullets(d).some((b) => /\d/.test(b)) },
      { id: "nontrad", title: "No \"real\" job yet? It still counts",
        body: "School projects, volunteering, freelancing, a family business, caring for someone, homeschooling, teaching yourself a skill: treat each like a job. Give it a title, a place, dates and results.\n\nA career gap needs one honest line, not an apology: \"2023–2024 · Full-time caregiver for a family member\" or \"Career break to study web development.\"",
        example: "Volunteer Event Organizer · Barangay Youth Council · 2024\n- Planned a clean-up drive for 120 volunteers",
        go: { tab: "content", path: "projects.0.name" }, done: (d) => list(d.experience).length + list(d.projects).length >= 2 },
      { id: "skills", title: "Education and skills you can prove",
        body: "List your school, course and year. Then list 6 to 10 skills that match the job post. Prefer skills you can show (\"Canva\", \"Excel pivot tables\", \"Tagalog–English translation\") over vague ones (\"hardworking\").\n\nGot a blog post that proves a skill? Link it in Sections → Prove your skills, and it turns into a ✓ on your resume.",
        go: { tab: "content", path: "skills" }, done: (d) => String(d.skills || "").split(",").filter((x) => x.trim()).length >= 4 },
      { id: "highlights", title: "The 10-second test",
        body: "Most readers skim a resume in seconds. Put your three strongest facts at the top so they can't be missed. Press ✨ Suggest from my resume and polish what it picks.",
        go: { tab: "content", path: "highlights" }, done: (d) => has(d.highlights) },
      { id: "check", title: "Check it, then share it",
        body: "Open 🩺 Check and fix the red items. Keep it to one page if you have less than 10 years of experience (✨ Squeeze onto one page helps).\n\nApplying on a job website? Use the ATS version in Check; robots read it better. Then press 🚀 Go live for your link, PDF and QR code.",
        go: { tab: "check" }, done: (d, posts, site) => !!(site && site.published) },
    ],
  };

  const BLOG = {
    title: "Your first blog, step by step",
    intro: "A blog is just you, explaining something to someone, over time. You don't need to be an expert; you need to be one step ahead of your reader. Ten steps, and your first post can be live today.",
    steps: [
      { id: "reader", title: "Picture one reader",
        body: "Don't write for \"everyone\". Picture one real person you'd like to help or entertain: a classmate, your younger self, a friend starting the hobby you love. Write every post as if you're talking to them.",
        think: ["Who asks you questions you enjoy answering?", "What did you wish someone had told you two years ago?", "What would you talk about for an hour without notes?"],
        go: { tab: "content", path: "tagline" }, done: (d) => has(d.tagline) },
      { id: "name", title: "A name and a one-line promise",
        body: "The name can be playful. The tagline should be clear: what will a reader get here?",
        example: "Kape & Code · Notes on coffee, side projects and learning in public",
        go: { tab: "content", path: "blogName" }, done: (d) => has(d.blogName) && has(d.tagline) },
      { id: "about", title: "Say who's writing",
        body: "Two or three friendly lines: who you are, why you write, what readers can expect. A photo helps people trust a real person is behind the words.",
        go: { tab: "content", path: "about" }, done: (d) => words(d.about) >= 12 },
      { id: "topic", title: "Choose your first topic",
        body: "Pick something you know well enough to explain to a friend over coffee. Small and specific beats big and vague: \"How I learned to cook rice without burning it\" is better than \"Cooking tips\".",
        think: ["What mistake did you make that others could skip?", "What changed your mind about something?", "What do you notice that other people walk past?", "What's something you believe that most people around you don't?"],
        go: { tab: "posts" }, done: (d, posts) => posts.length > 0 },
      { id: "shape", title: "Give it a shape",
        body: "A simple shape: a title that makes a promise, a first line that hooks, two to four short sections with headings, and an ending that asks a question or suggests a next step.\n\nIn a post, press 🧱 Starters for ready shapes (Story, How-to, List, Review, Reflection).",
        go: { tab: "posts" }, done: (d, posts) => posts.some((p) => /^##\s/m.test(p.body || "")) },
      { id: "draft", title: "Write messy first",
        body: "Writing and editing are two different jobs. Do them on different days if you can. Press 🎯 Focus, set a timer for 20 minutes and don't fix anything until it rings.\n\nStuck? Jot your ideas as notes and press 💡 Ideas → paragraph.",
        think: ["What happened first? Then what surprised you?", "What did it look, sound or smell like?", "What would you say if your reader disagreed?"],
        go: { tab: "posts" }, done: (d, posts) => posts.some((p) => words(p.body) >= 200) },
      { id: "skim", title: "Make it easy to skim",
        body: "Short paragraphs (2 to 4 sentences). Headings every few paragraphs. Lists for steps. A picture where it helps, with a description (alt text) for people who can't see it.",
        go: { tab: "posts" }, done: (d, posts) => posts.some((p) => /!\[[^\]]{3,}\]\(/.test(p.body || "") || /^- /m.test(p.body || "")) },
      { id: "review", title: "Read it out loud",
        body: "Reading aloud catches clunky sentences your eyes skip. Then press 🔍 Review to catch repeated words, long sentences and small slips.",
        go: { tab: "posts" }, done: (d, posts) => posts.some((p) => p.published) },
      { id: "publish", title: "Publish and share",
        body: "Flip the post to Published, then press 🚀 Go live. Share the link with three people who'd genuinely like it, not with everyone you know. Pin your best posts with 📌 so new visitors know where to start.",
        go: { tab: "publish" }, done: (d, posts, site) => !!(site && site.published) && posts.some((p) => p.published) },
      { id: "rhythm", title: "Keep a gentle rhythm",
        body: "One post every two weeks beats ten posts and then silence. Keep a list of ideas as drafts; the encouraging questions above your preview are there to help. Every few months, reread old posts and update anything that's out of date.",
        think: ["What did you learn this month that surprised you?", "Which question did a reader (or a friend) ask you lately?", "What would you write differently now than a year ago?"],
        go: { tab: "posts" }, done: (d, posts) => posts.filter((p) => p.published).length >= 3 },
    ],
  };

  /** Deeper "make you think" questions. Not topics: questions that dig up your own material. */
  const THINK = {
    blog: [
      ["Memory", ["What's a moment you replay in your head? Why that one?", "When did you last change your mind about something important?", "What's a small decision that turned out to be big?"]],
      ["Curiosity", ["What do you keep googling?", "What do you wish someone would explain properly?", "What are you an accidental expert in?"]],
      ["Opinion", ["What common advice do you think is wrong?", "What's overrated? What's underrated?", "What would you change about your field, school or town tomorrow?"]],
      ["People", ["Who taught you something without meaning to?", "What do you and your grandparents see differently?", "Whose work do you admire, and what exactly do you admire about it?"]],
      ["Senses", ["Describe a place using only sounds and smells.", "What object on your desk has a story?", "What does a perfect ordinary day look like for you?"]],
    ],
    resume: [
      ["Proud moments", ["What's something you finished that others gave up on?", "When did someone say \"I don't know what we'd do without you\"?", "What would you show off if you had 30 seconds with a boss?"]],
      ["Problems solved", ["What annoying problem did you fix that nobody asked you to?", "What did you make simpler for the people around you?", "What went wrong, and how did you recover?"]],
      ["People", ["Who did you teach, train or help get better?", "Which group did you bring together or lead, even informally?", "Who would happily vouch for you, and what would they say?"]],
      ["Growth", ["What can you do now that you couldn't a year ago?", "What did you teach yourself, and how?", "What feedback changed how you work?"]],
    ],
  };

  function progress(kind, d, posts, site) {
    const g = kind === "blog" ? BLOG : RESUME;
    const done = g.steps.map((s) => { try { return !!s.done(d || {}, list(posts), site); } catch (e) { return false; } });
    return { guide: g, done, count: done.filter(Boolean).length, total: g.steps.length, next: done.indexOf(false) };
  }

  window.GeniusGuides = { RESUME, BLOG, THINK, progress };
})();
