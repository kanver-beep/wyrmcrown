'use strict';
/* =====================================================================
   WYRMCROWN — procedural score (Web Audio, no audio files)
   A slow D-minor string pad over a low drone, a flute or horn that sings
   now and then, harp arpeggios in peacetime. When your realm is at war
   the harmony darkens, a low choir joins and the war drums start.
   ===================================================================== */
const MUSIC = { ctx: null, on: true, vol: 0.5, started: false, nextBar: 0, bar: 0, chord: 0, war: false, cur: null, timer: null,
  // player settings (Menu → Music), kept in this browser
  cfg: { vol: 0.5, mood: 'auto', tempo: 1, key: 0, melody: 1, hall: 0.6, inst: { pad: true, drone: true, lead: true, harp: true, choir: true, drums: true } } };
let M_BEAT = 60 / 62, M_BAR = M_BEAT * 4;
const M_MIDI = n => 440 * Math.pow(2, (n + MUSIC.cfg.key - 69) / 12); // every voice is transposed into the chosen key
const mRand = a => a[Math.floor(Math.random() * a.length)];
// [bass note, pad voicing] — D minor
const PEACE_PROG = [[38, [62, 65, 69]], [46, [62, 65, 70]], [41, [60, 65, 69]], [36, [60, 64, 67]], [38, [62, 65, 69]], [43, [62, 67, 70]], [46, [62, 65, 70]], [45, [61, 64, 69]]];
const WAR_PROG = [[38, [62, 65, 69]], [34, [62, 65, 70]], [43, [62, 67, 70]], [45, [61, 64, 69]], [38, [62, 65, 69]], [39, [63, 67, 70]], [34, [62, 65, 70]], [45, [61, 64, 69]]];
const M_SCALE = [57, 58, 60, 62, 64, 65, 67, 69, 70, 72, 74, 76, 77, 79, 81];
const M_RHYTHMS = [[2, 1, 1, 4], [1, 1, 2, 4], [3, 1, 4], [2, 2, 4], [1, 1, 1, 1, 4], [2, 1, 1, 2, 2]];

function musicPref() {
  try {
    if (localStorage.getItem('wyrmcrown_music') === 'off') MUSIC.on = false;
    const s = JSON.parse(localStorage.getItem('wyrmcrown_music_cfg') || 'null');
    if (s) { const C = MUSIC.cfg; for (const k of Object.keys(C)) if (k !== 'inst' && s[k] != null) C[k] = s[k]; if (s.inst) Object.assign(C.inst, s.inst); }
  } catch (e) {}
  MUSIC.vol = MUSIC.cfg.vol; M_BEAT = 60 / (62 * MUSIC.cfg.tempo); M_BAR = M_BEAT * 4;
}
function saveMusicPref() { try { localStorage.setItem('wyrmcrown_music', MUSIC.on ? 'on' : 'off'); localStorage.setItem('wyrmcrown_music_cfg', JSON.stringify(MUSIC.cfg)); } catch (e) {} }
// applies a changed setting to the score as it plays
function setMusicCfg(key, val) {
  const C = MUSIC.cfg, c = MUSIC.ctx;
  if (key === 'inst') C.inst[val] = !C.inst[val];
  else C[key] = val;
  if (key === 'vol') { MUSIC.vol = val; if (MUSIC.started && MUSIC.on) { MUSIC.master.gain.cancelScheduledValues(c.currentTime); MUSIC.master.gain.setTargetAtTime(Math.max(0.0001, val), c.currentTime, 0.08); } }
  if (key === 'tempo') { M_BEAT = 60 / (62 * val); M_BAR = M_BEAT * 4; }
  if (key === 'hall' && MUSIC.wet) MUSIC.wet.gain.setTargetAtTime(val, c.currentTime, 0.1);
  if (key === 'mood' && MUSIC.started) MUSIC.bar += MUSIC.bar % 2; // the next bar brings in the new harmony
  saveMusicPref();
}

function startMusic() {
  if (!MUSIC.on) return;
  if (MUSIC.started) { if (MUSIC.ctx.state === 'suspended' && !document.hidden) MUSIC.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  const c = MUSIC.ctx = new AC(); MUSIC.started = true;
  MUSIC.master = c.createGain(); MUSIC.master.gain.value = 0.0001;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.05; comp.release.value = 0.4;
  MUSIC.master.connect(comp); comp.connect(c.destination);
  MUSIC.rev = c.createConvolver(); MUSIC.rev.buffer = mImpulse(3.8, 2.6);
  const wet = MUSIC.wet = c.createGain(); wet.gain.value = MUSIC.cfg.hall; MUSIC.rev.connect(wet); wet.connect(MUSIC.master);
  MUSIC.dry = c.createGain(); MUSIC.dry.gain.value = 0.65; MUSIC.dry.connect(MUSIC.master);
  const nb = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; MUSIC.noise = nb;
  MUSIC.master.gain.linearRampToValueAtTime(Math.max(0.0001, MUSIC.vol), c.currentTime + 4);
  MUSIC.nextBar = c.currentTime + 0.15;
  MUSIC.timer = setInterval(musicTick, 150);
}
function mImpulse(sec, decay) {
  const c = MUSIC.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
  return b;
}
function mOut(node, wet) { node.connect(MUSIC.dry); const s = MUSIC.ctx.createGain(); s.gain.value = wet; node.connect(s); s.connect(MUSIC.rev); }
function mEnv(g, t, a, peak, hold, r) {
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a + hold); g.gain.linearRampToValueAtTime(0.0001, t + a + hold + r);
  return t + a + hold + r;
}

/* ---------------- instruments */
function mPad(note, t, dur, lvl, bright) {
  const c = MUSIC.ctx, f = M_MIDI(note), g = c.createGain(), lp = c.createBiquadFilter();
  lp.type = 'lowpass'; lp.Q.value = 0.6;
  lp.frequency.setValueAtTime(bright * 0.55, t); lp.frequency.linearRampToValueAtTime(bright, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(bright * 0.6, t + dur);
  const end = mEnv(g, t, 2.4, lvl, Math.max(0.1, dur - 2.4), 3);
  for (const det of [-8, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(end + 0.1); }
  lp.connect(g); mOut(g, 0.65);
}
function mDrone(note, t, dur, lvl) {
  const c = MUSIC.ctx, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
  const end = mEnv(g, t, 1.6, lvl, Math.max(0.1, dur - 1.6), 2.6);
  const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = M_MIDI(note);
  const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = M_MIDI(note - 12);
  for (const o of [o1, o2]) { o.connect(lp); o.start(t); o.stop(end + 0.1); }
  lp.connect(g); mOut(g, 0.35);
}
function mChoir(note, t, dur, lvl) {
  const c = MUSIC.ctx, f = M_MIDI(note), g = c.createGain(), src = c.createGain();
  const end = mEnv(g, t, 2, lvl, Math.max(0.1, dur - 2), 2.6);
  for (const det of [-10, 0, 9]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(src); o.start(t); o.stop(end + 0.1); }
  for (const [fq, q, a] of [[400, 5, 1], [800, 7, 0.55], [2500, 9, 0.1]]) { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q; const ga = c.createGain(); ga.gain.value = a; src.connect(bp); bp.connect(ga); ga.connect(g); }
  mOut(g, 0.85);
}
function mLead(note, t, dur, lvl, brass) {
  const c = MUSIC.ctx, f = M_MIDI(note), g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1;
  lp.frequency.setValueAtTime(brass ? 450 : 900, t); lp.frequency.linearRampToValueAtTime(brass ? 1500 : 2200, t + 0.35); lp.frequency.linearRampToValueAtTime(brass ? 950 : 1600, t + dur);
  const end = mEnv(g, t, brass ? 0.25 : 0.18, lvl, Math.max(0.05, dur - 0.25), brass ? 0.9 : 1.2);
  const o = c.createOscillator(); o.type = brass ? 'sawtooth' : 'triangle'; o.frequency.value = f;
  const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = brass ? f / 2 : f * 2; const g2 = c.createGain(); g2.gain.value = brass ? 0.45 : 0.12; o2.connect(g2); g2.connect(lp);
  const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(brass ? 6 : 9, t + 0.7); vib.connect(vg); vg.connect(o.detune);
  o.connect(lp); lp.connect(g); mOut(g, 0.8);
  for (const x of [o, o2, vib]) { x.start(t); x.stop(end + 0.1); }
}
function mHarp(note, t, lvl) {
  const c = MUSIC.ctx, f = M_MIDI(note), g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lvl, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
  const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
  const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2; const g2 = c.createGain(); g2.gain.value = 0.3; o2.connect(g2); g2.connect(lp);
  o.connect(lp); lp.connect(g); mOut(g, 0.7);
  for (const x of [o, o2]) { x.start(t); x.stop(t + 2.5); }
}
function mDrum(t, lvl, low) {
  const c = MUSIC.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(low ? 90 : 135, t); o.frequency.exponentialRampToValueAtTime(low ? 36 : 58, t + 0.45);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lvl, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + (low ? 1.4 : 0.6));
  o.connect(g); mOut(g, 0.3); o.start(t); o.stop(t + 1.5);
  const n = c.createBufferSource(); n.buffer = MUSIC.noise; const ng = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = low ? 450 : 1300;
  ng.gain.setValueAtTime(lvl * 0.45, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  n.connect(lp); lp.connect(ng); mOut(ng, 0.25); n.start(t); n.stop(t + 0.2);
}

/* ---------------- composition */
function mAtWar() {
  const md = MUSIC.cfg.mood; if (md === 'peace') return false; if (md === 'war') return true;
  try { return typeof S !== 'undefined' && S && UI.screen === 'game' && inAnyWar(S.player); } catch (e) { return false; }
}
function mPhrase(t, war) {
  const ch = MUSIC.cur, sharp = ch.pad.includes(61);
  const scale = M_SCALE.map(n => (sharp && n % 12 === 0 ? n + 1 : n));
  const lo = war ? 0 : 4, hi = war ? 9 : scale.length - 1;
  const tones = ch.pad.map(n => n + (war ? 0 : 12));
  let i = scale.indexOf(tones.find(n => scale.includes(n)) || scale[lo + 3]); if (i < 0) i = lo + 3;
  const rh = mRand(M_RHYTHMS);
  rh.forEach((beats, k) => {
    if (k === rh.length - 1) { // land on the chord tone nearest the line
      const cur = scale[i]; const near = tones.concat(tones.map(n => n - 12)).sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur))[0]; mLead(near, t, beats * M_BEAT, war ? 0.075 : 0.06, war);
    } else { mLead(scale[i], t, beats * M_BEAT * 0.95, war ? 0.07 : 0.055, war); }
    t += beats * M_BEAT;
    i = Math.max(lo, Math.min(hi, i + mRand([-2, -1, -1, 1, 1, 2, 0])));
  });
}
function mBar(t) {
  const b = MUSIC.bar;
  if (b % 2 === 0 || !MUSIC.cur) {
    MUSIC.war = mAtWar();
    const prog = MUSIC.war ? WAR_PROG : PEACE_PROG;
    const [bass, pad] = prog[MUSIC.chord % prog.length]; MUSIC.chord++; MUSIC.cur = { bass, pad };
    const dur = M_BAR * 2 + 0.6, I = MUSIC.cfg.inst;
    if (I.pad) for (const n of pad) mPad(n, t, dur, MUSIC.war ? 0.05 : 0.042, MUSIC.war ? 1300 : 950);
    if (I.drone) mDrone(bass, t, dur, MUSIC.war ? 0.12 : 0.09);
    if (I.choir && MUSIC.war) for (const n of pad) mChoir(n - 12, t, dur, 0.3);
    if (I.lead && MUSIC.chord > 2 && Math.random() < Math.min(0.95, (MUSIC.war ? 0.6 : 0.45) * MUSIC.cfg.melody)) mPhrase(t + M_BEAT * mRand([0, 1, 2]), MUSIC.war);
  }
  const ch = MUSIC.cur, I = MUSIC.cfg.inst;
  if (!MUSIC.war) {
    if (I.harp && Math.random() < 0.35) { const notes = ch.pad.map(n => n + 12).concat(ch.pad[0] + 24); [0, 1, 2, 3, 2, 1].forEach((k, i) => mHarp(notes[k], t + M_BEAT + i * M_BEAT * 0.5, 0.06)); }
    if (I.drums && b % 8 === 0) mDrum(t, 0.22, true);
  } else if (I.drums) {
    [1, 0, 0, 0.5, 0.85, 0, 0.45, 0.35].forEach((v, i) => { if (v) mDrum(t + i * M_BEAT / 2, v * 0.5, i === 0 || i === 4); });
  }
}
function musicTick() {
  if (!MUSIC.ctx || !MUSIC.on || MUSIC.ctx.state !== 'running') return;
  const c = MUSIC.ctx;
  if (MUSIC.nextBar < c.currentTime) MUSIC.nextBar = c.currentTime + 0.1;
  while (MUSIC.nextBar < c.currentTime + 0.9) { mBar(MUSIC.nextBar); MUSIC.nextBar += M_BAR; MUSIC.bar++; }
}

function toggleMusic() {
  MUSIC.on = !MUSIC.on; saveMusicPref();
  const c = MUSIC.ctx;
  if (MUSIC.on) {
    if (!MUSIC.started) startMusic();
    else { c.resume(); MUSIC.nextBar = c.currentTime + 0.1; MUSIC.master.gain.cancelScheduledValues(c.currentTime); MUSIC.master.gain.setTargetAtTime(MUSIC.vol, c.currentTime, 0.6); }
  } else if (MUSIC.started) {
    MUSIC.master.gain.cancelScheduledValues(c.currentTime); MUSIC.master.gain.setTargetAtTime(0.0001, c.currentTime, 0.15);
    setTimeout(() => { if (!MUSIC.on) c.suspend(); }, 900);
  }
  if (MUSIC.updBtn) MUSIC.updBtn();
}
function initMusic() {
  musicPref();
  const b = document.createElement('button'); b.id = 'musicbtn'; b.className = 'btn';
  b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:200;width:36px;height:36px;padding:0;font-size:18px;line-height:34px;border-radius:50%';
  const upd = MUSIC.updBtn = () => { b.textContent = '♫'; b.style.textDecoration = MUSIC.on ? 'none' : 'line-through'; b.style.opacity = MUSIC.on ? '1' : '0.55'; b.dataset.tip = `<h4>Music: ${MUSIC.on ? 'on' : 'off'}</h4>Click to turn the score ${MUSIC.on ? 'off' : 'on'}.<br><span class="dim">Volume, mood, tempo, key and instruments: Menu → Music.</span>`; };
  b.addEventListener('click', () => { toggleMusic(); if (typeof hideTip === 'function') hideTip(); });
  upd(); document.body.appendChild(b);
  // browsers only allow sound after the first click or key press
  const kick = () => startMusic();
  window.addEventListener('pointerdown', kick); window.addEventListener('keydown', kick);
  document.addEventListener('visibilitychange', () => {
    if (!MUSIC.started) return;
    if (document.hidden) MUSIC.ctx.suspend(); else if (MUSIC.on) { MUSIC.ctx.resume(); MUSIC.nextBar = MUSIC.ctx.currentTime + 0.1; }
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initMusic); else initMusic();
