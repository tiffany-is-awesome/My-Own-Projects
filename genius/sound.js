/* Resume & Blog Genius: sound effects and background music.
   Every sound here is synthesized live with the Web Audio API, so it's 100% original and needs no audio files
   or licenses. Nothing ever plays on its own: effects play when a visitor clicks, music when they press play. */
(function () {
  "use strict";
  let ctx = null, master = null;
  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  let noiseBuf = null;
  function noise(c) {
    if (noiseBuf) return noiseBuf;
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  /** One note: oscillator → gain envelope → destination. */
  function tone(c, dest, { type = "sine", f = 440, f2, t = c.currentTime, dur = 0.2, vol = 0.3, attack = 0.005, detune = 0 }) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(c, dest, { t = c.currentTime, dur = 0.1, vol = 0.2, type = "highpass", f = 3000, f2, q = 0.8 }) {
    const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noise(c); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  /* ---------- sound effects ---------- */
  const FX = [
    { id: "pop", name: "Pop", play: (c, d) => tone(c, d, { f: 620, f2: 180, dur: 0.11, vol: 0.45 }) },
    { id: "click", name: "Click", play: (c, d) => { hiss(c, d, { dur: 0.035, vol: 0.35, f: 2500 }); tone(c, d, { type: "square", f: 1800, dur: 0.02, vol: 0.05 }); } },
    { id: "chime", name: "Chime", play: (c, d) => { tone(c, d, { f: 1046.5, dur: 0.7, vol: 0.22 }); tone(c, d, { f: 1568, t: c.currentTime + 0.06, dur: 0.8, vol: 0.16 }); } },
    { id: "bubble", name: "Bubble", play: (c, d) => tone(c, d, { f: 280, f2: 980, dur: 0.14, vol: 0.35 }) },
    { id: "sparkle", name: "Sparkle", play: (c, d) => [84, 88, 91, 96].forEach((m, i) => tone(c, d, { type: "triangle", f: hz(m), t: c.currentTime + i * 0.05, dur: 0.22, vol: 0.14 })) },
    { id: "whoosh", name: "Whoosh", play: (c, d) => hiss(c, d, { type: "bandpass", f: 400, f2: 3200, dur: 0.32, vol: 0.4, q: 1.2 }) },
  ];
  function playFx(id, vol) {
    const fx = FX.find((x) => x.id === id), c = fx && ac(); if (!c) return;
    const g = c.createGain(); g.gain.value = vol == null ? 0.8 : vol; g.connect(master); fx.play(c, g);
  }

  /* ---------- background music: small generative pieces ---------- */
  // Chords as MIDI notes. Each track gets a step callback on a 16th-note grid.
  const PROG = { calm: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], lofi: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]],
    happy: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]], space: [[50, 57, 62, 64], [48, 55, 60, 64], [45, 52, 57, 60], [47, 54, 59, 62]] };
  const PENTA = [72, 74, 76, 79, 81, 84];
  const JZ = [[62, 65, 69, 72], [55, 65, 71, 74], [60, 64, 67, 71], [57, 61, 64, 67]], WALK = [0, 4, 7, 9], BLUES = [72, 75, 77, 78, 79, 82];
  const BOS = [[62, 65, 69, 72], [64, 67, 71, 74], [57, 60, 64, 67], [55, 59, 62, 65]];
  const CHIP = [[60, 64, 67], [57, 60, 64], [65, 69, 72], [67, 71, 74]], MAJOR = [72, 74, 76, 77, 79, 81, 83, 84];
  const BOX = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]], SYN = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]];
  const FOLK = [[55, 59, 62, 67], [60, 64, 67, 72], [62, 66, 69, 74], [55, 59, 62, 67]];
  let mel = null;
  const MUSIC = [
    { id: "calm", name: "Calm keys", mood: "Soft piano-like chords for reading", bpm: 68, step(c, d, s, t, spb) {
      const ch = PROG.calm[Math.floor(s / 16) % 4];
      if (s % 16 === 0) ch.forEach((m, i) => tone(c, d, { type: "triangle", f: hz(m), t: t + i * 0.03, dur: spb * 15, vol: 0.05, attack: 0.08 }));
      if (s % 4 === 2 && Math.random() < 0.45) tone(c, d, { type: "sine", f: hz(PENTA[Math.floor(Math.random() * PENTA.length)]), t, dur: spb * 6, vol: 0.06, attack: 0.01 });
    } },
    { id: "lofi", name: "Lo-fi study", mood: "Mellow beat with warm chords", bpm: 78, step(c, d, s, t, spb) {
      const sw = s % 2 ? spb * 0.18 : 0, ch = PROG.lofi[Math.floor(s / 16) % 4];
      if (s % 16 === 0) ch.forEach((m) => tone(c, d, { type: "sine", f: hz(m), t, dur: spb * 15, vol: 0.045, attack: 0.04, detune: Math.random() * 8 - 4 }));
      if (s % 8 === 0 || s % 16 === 11) tone(c, d, { f: 120, f2: 45, t: t + sw, dur: 0.28, vol: 0.32 });
      if (s % 8 === 4) hiss(c, d, { t: t + sw, dur: 0.18, vol: 0.09, type: "bandpass", f: 1800, q: 0.6 });
      if (s % 2 === 0) hiss(c, d, { t: t + sw, dur: 0.04, vol: 0.035, f: 7000 });
      if (s % 16 === 6 && Math.random() < 0.6) tone(c, d, { type: "triangle", f: hz(PENTA[Math.floor(Math.random() * 4)] - 12), t: t + sw, dur: spb * 3, vol: 0.06 });
    } },
    { id: "happy", name: "Sunny pluck", mood: "Cheerful, bouncy arpeggios", bpm: 112, step(c, d, s, t, spb) {
      const ch = PROG.happy[Math.floor(s / 16) % 4], pat = [0, 1, 2, 1, 0, 2, 1, 2];
      if (s % 2 === 0) tone(c, d, { type: "triangle", f: hz(ch[pat[(s / 2) % 8]] + 12), t, dur: spb * 1.6, vol: 0.09 });
      if (s % 4 === 0) tone(c, d, { type: "sine", f: hz(ch[0] - 24), t, dur: spb * 3, vol: 0.12 });
    } },
    { id: "rain", name: "Cozy rain", mood: "Gentle rain sounds, no melody", bpm: 60, step(c, d, s, t, spb) {
      if (s % 16 === 0) hiss(c, d, { t, dur: spb * 17, vol: 0.06, type: "lowpass", f: 1200, q: 0.3 });
      if (Math.random() < 0.35) tone(c, d, { f: 1400 + Math.random() * 1600, f2: 600, t: t + Math.random() * spb, dur: 0.05, vol: 0.025 });
    } },
    { id: "space", name: "Dreamy space", mood: "Slow, floating pads", bpm: 56, step(c, d, s, t, spb) {
      const ch = PROG.space[Math.floor(s / 32) % 4];
      if (s % 32 === 0) ch.forEach((m) => { tone(c, d, { type: "sawtooth", f: hz(m), t, dur: spb * 34, vol: 0.016, attack: 1.2, detune: -7 }); tone(c, d, { type: "sawtooth", f: hz(m), t, dur: spb * 34, vol: 0.016, attack: 1.2, detune: 7 }); });
      if (s % 8 === 4 && Math.random() < 0.3) tone(c, d, { type: "sine", f: hz(ch[Math.floor(Math.random() * ch.length)] + 24), t, dur: spb * 8, vol: 0.03, attack: 0.3 });
    } },
    // ---- more styles (all original: generic chord moves + random notes from a scale, never real songs) ----
    { id: "jazz", name: "Cafe jazz", mood: "Walking bass and soft swing chords", bpm: 96, step(c, d, s, t, spb) {
      const sw = s % 2 ? spb * 0.33 : 0, bar = Math.floor(s / 16) % 4, ch = JZ[bar];
      if (s % 4 === 0) tone(c, d, { type: "triangle", f: hz(ch[0] - 24 + WALK[(s / 4) % 4]), t, dur: spb * 3.6, vol: 0.13 });
      if (s % 8 === 2 || s % 16 === 13) ch.slice(1).forEach((m) => tone(c, d, { type: "sine", f: hz(m), t: t + sw, dur: spb * 2.4, vol: 0.035, attack: 0.02 }));
      if (s % 4 === 0 || s % 4 === 2) hiss(c, d, { t: t + sw, dur: 0.07, vol: 0.02, f: 8000 });
      if (s % 2 === 1 && Math.random() < 0.18) tone(c, d, { type: "sine", f: hz(BLUES[Math.floor(Math.random() * BLUES.length)]), t: t + sw, dur: spb * 1.5, vol: 0.05 });
    } },
    { id: "bossa", name: "Bossa breeze", mood: "Laid-back guitar rhythm, sunny afternoon", bpm: 128, step(c, d, s, t, spb) {
      const ch = BOS[Math.floor(s / 32) % 4], hit = [0, 3, 6, 10, 13];
      if (s % 8 === 0) tone(c, d, { type: "sine", f: hz(ch[0] - 24), t, dur: spb * 5, vol: 0.13 });
      if (s % 8 === 6) tone(c, d, { type: "sine", f: hz(ch[0] - 17), t, dur: spb * 2, vol: 0.09 });
      if (hit.includes(s % 16)) ch.forEach((m, i) => tone(c, d, { type: "triangle", f: hz(m), t: t + i * 0.012, dur: spb * 1.4, vol: 0.03 }));
      if (s % 2 === 0) hiss(c, d, { t, dur: 0.05, vol: s % 4 ? 0.012 : 0.022, type: "bandpass", f: 5000, q: 1.2 });
    } },
    { id: "chip", name: "8-bit adventure", mood: "Retro game-style bleeps, upbeat", bpm: 140, step(c, d, s, t, spb) {
      const ch = CHIP[Math.floor(s / 16) % 4];
      if (s % 2 === 0) tone(c, d, { type: "square", f: hz(ch[(s / 2) % 3] + 12), t, dur: spb * 0.9, vol: 0.03 });
      if (s % 4 === 0) tone(c, d, { type: "triangle", f: hz(ch[0] - 12), t, dur: spb * 2, vol: 0.1 });
      if (s % 8 === 4) hiss(c, d, { t, dur: 0.06, vol: 0.05, f: 4000 });
      if (s % 16 === 0) { mel = MAJOR.map(() => MAJOR[Math.floor(Math.random() * MAJOR.length)]); }
      if (s % 2 === 1 && mel) tone(c, d, { type: "square", f: hz(mel[(s >> 1) % mel.length] + 12), t, dur: spb * 0.8, vol: 0.018 });
    } },
    { id: "musicbox", name: "Music box", mood: "Tiny, sweet chimes in three-four time", bpm: 84, step(c, d, s, t, spb) {
      const bar = Math.floor(s / 12) % 4, ch = BOX[bar], k = s % 12;
      if (k === 0) tone(c, d, { type: "sine", f: hz(ch[0] - 12), t, dur: spb * 10, vol: 0.06 });
      if (k === 4 || k === 8) [ch[1], ch[2]].forEach((m) => tone(c, d, { type: "sine", f: hz(m + 12), t, dur: spb * 3, vol: 0.03 }));
      if (k % 2 === 0 && Math.random() < 0.55) tone(c, d, { type: "sine", f: hz(PENTA[Math.floor(Math.random() * PENTA.length)] + 12), t, dur: spb * 4, vol: 0.045, attack: 0.002 });
    }, beats: 12 },
    { id: "synth", name: "Night drive", mood: "Retro synth pulse with a steady beat", bpm: 100, step(c, d, s, t, spb) {
      const ch = SYN[Math.floor(s / 16) % 4];
      if (s % 2 === 0) tone(c, d, { type: "sawtooth", f: hz(ch[0] - 12), t, dur: spb * 0.8, vol: 0.035 });
      if (s % 16 === 0) ch.forEach((m) => { tone(c, d, { type: "sawtooth", f: hz(m), t, dur: spb * 15, vol: 0.012, attack: 0.4, detune: -6 }); tone(c, d, { type: "sawtooth", f: hz(m), t, dur: spb * 15, vol: 0.012, attack: 0.4, detune: 6 }); });
      if (s % 4 === 0) tone(c, d, { f: 110, f2: 40, t, dur: 0.25, vol: 0.28 });
      if (s % 8 === 4) hiss(c, d, { t, dur: 0.2, vol: 0.06, type: "bandpass", f: 1500, q: 0.7 });
      if (s % 2 === 1) hiss(c, d, { t, dur: 0.03, vol: 0.02, f: 9000 });
    } },
    { id: "folk", name: "Campfire folk", mood: "Strummed guitar, warm and homey", bpm: 92, step(c, d, s, t, spb) {
      const ch = FOLK[Math.floor(s / 16) % 4], strum = [0, 4, 6, 10, 12, 14];
      if (s % 8 === 0) tone(c, d, { type: "triangle", f: hz(ch[0] - 12), t, dur: spb * 6, vol: 0.1 });
      if (strum.includes(s % 16)) { const up = s % 4 === 2; (up ? ch.slice().reverse() : ch).forEach((m, i) => tone(c, d, { type: "triangle", f: hz(m), t: t + i * 0.018, dur: spb * 2.2, vol: up ? 0.022 : 0.035, attack: 0.003 })); }
      if (s % 16 === 8 && Math.random() < 0.5) tone(c, d, { type: "sine", f: hz(MAJOR[Math.floor(Math.random() * MAJOR.length)] + 12), t, dur: spb * 5, vol: 0.04, attack: 0.05 });
    } },
  ];
  const music = { track: null, timer: null, step: 0, next: 0, bus: null };
  function startMusic(id, vol) {
    stopMusic();
    const tr = MUSIC.find((x) => x.id === id), c = tr && ac(); if (!c) return false;
    const bus = c.createGain(), lp = c.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = id === "lofi" ? 2600 : 6000;
    bus.gain.setValueAtTime(0.0001, c.currentTime); bus.gain.exponentialRampToValueAtTime(Math.max(0.02, vol == null ? 0.6 : vol), c.currentTime + 1.5);
    bus.connect(lp); lp.connect(master);
    Object.assign(music, { track: tr, bus, step: 0, next: c.currentTime + 0.1 });
    const spb = 60 / tr.bpm / 4;
    music.timer = setInterval(() => {
      while (music.next < c.currentTime + 0.25) { tr.step(c, bus, music.step, music.next, spb); music.step++; music.next += spb; }
    }, 50);
    return true;
  }
  function stopMusic() {
    if (music.timer) clearInterval(music.timer);
    if (music.bus && ctx) { const b = music.bus; b.gain.cancelScheduledValues(ctx.currentTime); b.gain.setValueAtTime(b.gain.value, ctx.currentTime); b.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6); setTimeout(() => b.disconnect(), 800); }
    Object.assign(music, { track: null, timer: null, bus: null });
  }
  function setVolume(v) { if (music.bus && ctx) music.bus.gain.setTargetAtTime(Math.max(0.02, v), ctx.currentTime, 0.1); }

  /** Live sites: wire click sounds and the music button. Music is only for blogs. */
  function attach(doc, cfg, kind) {
    cfg = cfg || {};
    const fx = FX.find((x) => x.id === cfg.fx);
    if (fx) doc.addEventListener("click", (e) => {
      const a = e.target.closest(cfg.fxOn === "links" ? "a,button" : ".g-btn,.g-nav a,button"); if (a) playFx(fx.id, 0.6);
    }, true);
    const tr = kind === "blog" && MUSIC.find((x) => x.id === cfg.music);
    if (!tr) return;
    const st = doc.createElement("style");
    st.textContent = `.g-music{position:fixed;right:14px;bottom:14px;z-index:99;display:flex;align-items:center;gap:8px;padding:8px 14px 8px 10px;border:0;border-radius:99px;
      background:rgba(22,20,43,.88);color:#fff;font:600 13px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.2)}
      .g-music i{font-style:normal;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#fff;color:#16142b;font-size:11px}
      .g-music.on i{animation:gmspin 3s linear infinite}@keyframes gmspin{to{transform:rotate(360deg)}}
      @media (prefers-reduced-motion:reduce){.g-music.on i{animation:none}}@media print{.g-music{display:none}}`;
    doc.head.appendChild(st);
    const b = doc.createElement("button");
    b.className = "g-music"; b.type = "button"; b.setAttribute("aria-pressed", "false");
    const label = () => { const on = !!music.track; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.innerHTML = `<i>${on ? "❚❚" : "▶"}</i>${on ? "Music on" : "♪ Play music"}`; b.title = tr.name + ": " + tr.mood; };
    b.onclick = () => { if (music.track) stopMusic(); else startMusic(tr.id, cfg.vol); label(); };
    label(); doc.body.appendChild(b);
  }

  window.GeniusSound = { FX, MUSIC, playFx, startMusic, stopMusic, setVolume, attach, playing: () => music.track && music.track.id };
})();
