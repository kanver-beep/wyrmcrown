'use strict';
/* =====================================================================
   WYRMCROWN — game state creation and shared queries
   ===================================================================== */

let S = null;

const CAPITAL_NAMES = { caldria: 'Aurenhall', orreth: 'Orreth Spire', hrothmark: 'Kjellhavn', azhadi: 'Sahr-Azhad', merrowgate: 'Merrowgate', turvhal: 'Ordu-Khal',
  dunmarrow: 'Hallowdeep', sylvaine: 'Thornhallow', sael: 'Saelthar', brinehold: 'Brinehold', ixalmor: 'Ixal', varn: 'Varnholt', brennmoor: 'Brennhal',
  lanthorn: 'Lanthorn', kesh: 'Kesh', odrin: 'Odrinmoor', isvald: 'Isvald', oruun: 'Oruun-Below', saryk: 'Kara-Tash', zirhan: 'Zirhan', coatl: 'Coatlan', ambervale: 'Ambervale' };
const NAME_OVERRIDES = {
  brinehold: ['Cinderport', 'Smokeholm', 'Blackwake', 'Fumarole', 'Pumice Bay', 'Ashmouth'],
  lanthorn: ['Wickmere', 'Candlegate', 'Glowmarsh'], odrin: ['Tharhall', 'Varskeld', 'Hauklund', 'Stormness'],
  brennmoor: ['Moorgate', 'Heathcross', 'Larkmoor'], kesh: ['Dar Kesh', 'Wadi Sahr', 'Jazrun', 'Mirrabad'],
  zirhan: ['Qadun', 'Ras Ombar', 'Kharaz', 'Saltglass', 'Tamrit', 'Suhail'], coatl: ['Tzalcan', 'Chalcan', 'Huexan', 'Itzamar', 'Ochmal'],
  ambervale: ['Goldmere', 'Ashby Vale', 'Corvel', 'Silverbrook'],
};
function genName(culture, rng, used) {
  const syl = CULTURE_SYL[culture] || CULTURE_SYL.aurelian;
  for (let t = 0; t < 60; t++) {
    let nm = syl[0][Math.floor(rng() * syl[0].length)] + syl[1][Math.floor(rng() * syl[1].length)];
    nm = nm.charAt(0).toUpperCase() + nm.slice(1);
    if (!used.has(nm)) return nm;
  }
  return GEN_PRE[Math.floor(rng() * GEN_PRE.length)] + GEN_SUF[Math.floor(rng() * GEN_SUF.length)] + ' ' + Math.floor(rng() * 90 + 10);
}
const GEN_PRE = ['Ash', 'Black', 'Cold', 'Elder', 'Fair', 'Gold', 'Grey', 'High', 'Iron', 'Long', 'Red', 'Salt', 'Silver', 'Stone', 'Thorn', 'White', 'Wolf', 'Raven', 'Storm', 'Amber', 'Bright', 'Dusk'];
const GEN_SUF = ['ford', 'mere', 'holt', 'wick', 'dale', 'reach', 'moor', 'fell', 'gate', 'haven', 'barrow', 'crest', 'field', 'march', 'watch', 'stead'];

function nid() { return S.nextId++; }
function realm(id) { return S.realms[id]; }
function provDev(P) { return P.dev.tax + P.dev.prod + P.dev.mp; }
function realmProvs(rid) {
  if (!S._rp || S._rpVer !== S.ownVer) {
    S._rp = S.realms.map(() => []);
    S.provinces.forEach((P, i) => { if (P.owner >= 0 && !M.provs[i].waste) S._rp[P.owner].push(i); });
    S._rpVer = S.ownVer;
  }
  return S._rp[rid] || [];
}
function realmDev(rid) { let s = 0; for (const p of realmProvs(rid)) s += provDev(S.provinces[p]); return s; }
function ownershipChanged() { S.ownVer++; R.polDirty = true; }
function armyById(id) { return S.armies.find(a => a.id === id); }
function dragonById(id) { return S.dragons.find(d => d.id === id); }
function charById(id) { return S.chars.find(c => c.id === id); }
function armyMen(a) { let m = 0; for (const r of a.regs) m += r.men; return m; }
function armyCount(a, t) { let m = 0; for (const r of a.regs) if (r.t === t) m += r.men; return m; }
// lasting effects from missions and the story of the age (r.bonuses, see missions.js): the sum for one key
// a realm's modifiers: lasting bonuses (missions, events) plus its advances (tech.js)
function rmod(rid, k) {
  const r = S && S.realms[rid]; if (!r) return 0;
  let s = r.tech ? tmod(rid, k) : 0;
  if (r.bonuses) for (const b of r.bonuses) if (b.e[k] && (!b.until || b.until > S.day)) s += b.e[k];
  if (r.status) s += statusMod(rid, k); // realm statuses (statuses.js)
  return s;
}
function maxMorale(rid) { const r = S.realms[rid]; if (!r) return 3; return (2.8 + clamp(r.prestige, -100, 100) / 100 * 0.4) * (1 + rmod(rid, 'morale')); }
function dragonClass(d) { let c = 'hatchling'; for (const a of AGE_CLASSES) if (d.age >= a.min) c = a.key; return c; }
function dragonClassName(d) { return AGE_CLASSES.find(a => a.key === dragonClass(d)).name; }
function dragonMight(d) { const t = TEMPERS[d.temper]; return (10 + 90 * (1 - Math.exp(-d.age / 220))) * t.might * (d.mightMod || 1) * Math.max(0.2, 1 + rmod(d.owner, 'might')) * dragonFitness(d); }
// wounds weaken a dragon; drill (training) and the Wing-Marshal's command strengthen it (riders.js)
function dragonFitness(d) {
  let f = 1;
  if (d.injury) f *= 1 - d.injury.might;
  if (d.drill) f *= 1 + d.drill * 0.002;
  const r = S && S.realms[d.owner]; if (r && d.rider >= 0 && r.marshal === d.rider) f *= 1.1;
  return f;
}
function dragonMaxHp(d) { const t = TEMPERS[d.temper]; return Math.round((100 + 900 * (1 - Math.exp(-d.age / 250))) * t.hp); }
function dragonSpeed(d) { const c = dragonClass(d); return Math.round((c === 'ancient' ? 34 : c === 'hatchling' ? 20 : 42) * (d.injury ? 1 - d.injury.speed : 1)); }
function riderOf(d) { return d.rider >= 0 ? charById(d.rider) : null; }
function riderMult(d) { const r = riderOf(d); return r ? 1 + r.skill * 0.06 : 0.85; }
function dragonsInEyrie(p) { return S.dragons.filter(d => d.state === 'eyrie' && d.prov === p); }
function realmDragons(rid) { return S.dragons.filter(d => d.owner === rid && d.state !== 'dead' && d.state !== 'egg'); }
function livingDragons() { return S.dragons.filter(d => d.state !== 'dead' && d.state !== 'egg'); }
function isAlly(a, b) { return a !== b && S.realms[a] && S.realms[a].allies.includes(b); }

function warBetween(a, b) {
  if (a === b || a < 0 || b < 0) return null;
  for (const w of S.wars) {
    if ((w.att.includes(a) && w.def.includes(b)) || (w.att.includes(b) && w.def.includes(a))) return w;
  }
  return null;
}
function atWar(a, b) {
  if (a === b) return false;
  if (a === WILD || b === WILD) return a !== b;
  return !!warBetween(a, b);
}
function inAnyWar(a) { return S.wars.some(w => w.att.includes(a) || w.def.includes(a)); }
function warsOf(a) { return S.wars.filter(w => w.att.includes(a) || w.def.includes(a)); }
function enemiesOf(a) { const s = new Set(); for (const w of warsOf(a)) { const other = w.att.includes(a) ? w.def : w.att; other.forEach(x => s.add(x)); } return [...s]; }
function friendlySide(a, b) { return a === b || isAlly(a, b) || S.wars.some(w => (w.att.includes(a) && w.att.includes(b)) || (w.def.includes(a) && w.def.includes(b))); }

function sharesBorder(a, b) {
  for (const p of realmProvs(a)) for (const q of M.provs[p].neighbors) if (S.provinces[q].owner === b) return true;
  return false;
}
function neighborsOf(a) {
  const s = new Set();
  for (const p of realmProvs(a)) for (const q of M.provs[p].neighbors) { const o = S.provinces[q].owner; if (o >= 0 && o !== a) s.add(o); }
  return [...s];
}

// ward protection at province p (spires also shelter adjacent provinces held by the same realm)
function wardLevelAt(p) {
  const P = S.provinces[p]; let w = P.b.wards;
  for (const q of M.provs[p].neighbors) { const Q = S.provinces[q]; if (Q.b.wards >= 2 && (Q.controller === P.controller || isAlly(Q.controller, P.controller))) w = Math.max(w, Q.b.wards - 1); }
  return w;
}
function wardStrength(p, forRealm) {
  // fraction of dragonfire negated, for the realm that holds the ward
  const P = S.provinces[p]; const lvl = wardLevelAt(p); if (lvl <= 0) return 0;
  if (forRealm != null && !friendlySide(P.controller, forRealm)) return 0;
  return Math.min(0.85, lvl * 0.28 * (1 + rmod(P.controller, 'ward')));
}

/* a realm a person decides for: the player's, unless they are only watching (observer mode) */
function isHuman(rid) { return !!S && rid === S.player && !S.observer; }
function log(text, kind = 'info', rids = []) {
  S.log.unshift({ day: S.day, text, kind, rids });
  if (S.log.length > 250) S.log.length = 250;
  if (rids.includes(S.player) || kind === 'world') { if (typeof toast === 'function') toast(text, kind); }
}

/* ------------------------------------------------------------ characters */
function newChar(rid, role, o = {}) {
  const r = S.realms[rid]; const cu = CULTURES[r ? r.culture : 'aurelian'];
  const c = {
    id: nid(), realm: rid, role, name: o.name || pick(cu.first), title: o.title || '', age: o.age != null ? o.age : randi(18, 40),
    adm: o.adm != null ? o.adm : randi(0, 5), dip: o.dip != null ? o.dip : randi(0, 5), mil: o.mil != null ? o.mil : randi(0, 5),
    skill: o.skill != null ? o.skill : randi(1, 4), dragon: -1, alive: true,
  };
  S.chars.push(c); return c;
}
function charName(c) { return c ? (c.title ? c.title + ' ' : '') + c.name : '—'; }
// the candidates the law of the wing allows (riders.js): royal kin, nobles, commoners
function genCandidates(rid) {
  const r = S.realms[rid], law = RIDER_LAWS[riderLaw(r)];
  r.candidates = r.candidates.filter(id => { const c = charById(id); return c && c.alive && c.dragon < 0 && c.realm === rid && (c.away || lawAllows(r, c)); });
  for (const [rank, n] of Object.entries(law.pool)) {
    let have = r.candidates.filter(id => charRank(charById(id)) === rank).length;
    while (have++ < n) newCandidate(r, rank);
  }
}

/* ------------------------------------------------------------ new game */
function newGame(playerKey) {
  seedRNG((Date.now() * 2654435761) >>> 0);
  S = { version: 1, day: START_DAY, speed: 2, paused: true, player: -1, realms: [], provinces: [], armies: [], dragons: [], chars: [], battles: [], wars: [],
    log: [], nextId: 1, ownVer: 1, flags: {}, dayAcc: 0, ended: false, mapPad: MAP_PAD };
  const nameRng = mulberry32(WORLD_SEED + 909);
  // realms
  REALM_DEFS.forEach((rd, i) => {
    S.realms.push({
      id: i, key: rd.key, name: rd.name, short: rd.short, adj: rd.adj, color: rd.color, her: rd.her, culture: rd.culture, faith: rd.faith, gov: rd.gov,
      capital: M.provs.findIndex(pr => pr.cap === rd.key), alive: true, pers: { ...rd.ai },
      gold: rd.gold, manpower: 0, aether: rd.aether || 25, prestige: 10, stability: 1, crown: 60, envoy: 60, sword: 60,
      ruler: -1, heir: -1, candidates: [], allies: [], access: [], truces: {}, opMods: {}, dread: {}, claims: [], ledger: null, armyNo: 1,
      wyrmcrown: false, warExh: 0, lastAttack: -9999,
    });
  });
  S.realms.forEach((r, i) => {
    const rd = REALM_DEFS[i];
    const ru = newChar(i, 'ruler', { name: rd.ruler.name, title: rd.ruler.title, age: rd.ruler.age, adm: rd.ruler.adm, dip: rd.ruler.dip, mil: rd.ruler.mil, skill: 3 });
    const he = newChar(i, 'heir', { name: rd.heir.name, title: rd.heir.title, age: rd.heir.age, skill: 3 });
    r.ruler = ru.id; r.heir = he.id;
    genCandidates(i);
  });
  // provinces
  const used = new Set();
  for (let p = 0; p < M.P; p++) {
    const pr = M.provs[p]; const o = M.owner0[p];
    const r = o >= 0 ? S.realms[o] : null;
    S.provinces.push({
      id: p, name: '', owner: o, controller: o, culture: r ? r.culture : 'aurelian', faith: r ? r.faith : 'kindled',
      dev: { tax: 1, prod: 1, mp: 1 }, good: 'grain', b: { walls: 0, wards: 0, eyrie: 0, arcanum: 0, market: 0, temple: 0, barracks: 0, mine: 0 },
      garrison: 0, devastation: 0, home: o, ctrl: 100, rebels: 0, revolt: null, siege: null, build: null, recruit: [], burning: 0, lastRaid: -9999,
    });
  }
  // names, ordered by distance from each capital
  const named = new Set();
  const nameProv = (p, name) => { S.provinces[p].name = name; used.add(name); named.add(p); };
  for (let p = 0; p < M.P; p++) {
    const pr = M.provs[p];
    if (pr.waste) nameProv(p, pr.wasteName || 'The Ashen Maw');
    else if (pr.special === 'glassfields') nameProv(p, 'Glassfields');
    else if (pr.cap) nameProv(p, CAPITAL_NAMES[pr.cap]);
  }
  S.realms.forEach(r => {
    const cap = M.provs[r.capital];
    const ps = realmProvs(r.id).filter(p => !named.has(p)).sort((a, b) => Math.hypot(M.provs[a].x - cap.x, M.provs[a].y - cap.y) - Math.hypot(M.provs[b].x - cap.x, M.provs[b].y - cap.y));
    const pool = (NAME_OVERRIDES[r.key] || []).concat(CULTURES[r.culture].provs);
    for (const p of ps) {
      let nm = pool.find(x => !used.has(x));
      if (!nm) nm = genName(r.culture, nameRng, used);
      if (M.provs[p].island && r.key === 'ixalmor') { nm = !used.has('Pearl Isle') ? 'Pearl Isle' : !used.has('Nacre Isle') ? 'Nacre Isle' : nm; }
      nameProv(p, nm);
    }
  });
  // development, goods
  for (let p = 0; p < M.P; p++) {
    const pr = M.provs[p], P = S.provinces[p];
    if (pr.waste) { P.dev = { tax: 0, prod: 0, mp: 0 }; continue; }
    const tm = TERRAIN[pr.terrain].dev;
    let tot = (5 + nameRng() * 7) * tm + (pr.coastal ? 1.5 : 0) + (pr.river ? 2 : 0) + (pr.emberglass ? 1 : 0);
    if (pr.cap) tot += 9 + nameRng() * 4;
    if (pr.special === 'glassfields') tot += 3;
    tot = Math.max(3, Math.round(tot));
    const wt = 0.8 + nameRng(), wp = 0.8 + nameRng() + (pr.river ? 0.4 : 0), wm = 0.7 + nameRng() * 0.9; const sw = wt + wp + wm;
    P.dev.tax = Math.max(1, Math.round(tot * wt / sw)); P.dev.prod = Math.max(1, Math.round(tot * wp / sw)); P.dev.mp = Math.max(1, tot - P.dev.tax - P.dev.prod);
    if (pr.emberglass) P.good = 'emberglass';
    else if (pr.coastal && nameRng() < 0.28) P.good = nameRng() < 0.6 ? 'fish' : 'salt';
    else { const g = TERRAIN_GOODS[pr.terrain] || ['grain']; P.good = g[Math.floor(nameRng() * g.length)]; }
  }
  // starting buildings
  S.realms.forEach((r, i) => {
    const rd = REALM_DEFS[i]; const cap = S.provinces[r.capital];
    cap.b.walls = rd.walls || 1; cap.b.wards = rd.wards || 0; cap.b.eyrie = rd.eyrie || 0; cap.b.temple = 1; cap.b.market = 1;
    const ps = realmProvs(i);
    const border = ps.filter(p => M.provs[p].neighbors.some(q => S.provinces[q].owner !== i && S.provinces[q].owner >= 0) && p !== r.capital)
      .sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a]));
    const ex = rd.extra || {};
    const nW2 = ex.walls2 || Math.max(1, Math.floor(ps.length / 7));
    border.slice(0, nW2).forEach(p => { S.provinces[p].b.walls = r.key === 'dunmarrow' ? 3 : 2; });
    border.slice(nW2, nW2 + Math.floor(border.length / 3)).forEach(p => { S.provinces[p].b.walls = Math.max(S.provinces[p].b.walls, 1); });
    const arcs = [r.capital].concat(ps.filter(p => M.provs[p].emberglass && p !== r.capital)).concat(ps.filter(p => p !== r.capital));
    for (let k = 0; k < (ex.arcanum || 0); k++) if (arcs[k] != null) S.provinces[arcs[k]].b.arcanum = 1;
    const mk = ps.slice().sort((a, b) => S.provinces[b].dev.prod - S.provinces[a].dev.prod);
    for (let k = 0; k < (ex.market || 0); k++) if (mk[k] != null) S.provinces[mk[k]].b.market = 1;
    if (r.key === 'orreth') ps.forEach(p => { if (M.provs[p].emberglass) { S.provinces[p].b.wards = Math.max(1, S.provinces[p].b.wards); S.provinces[p].b.mine = 1; } });
    if (r.key === 'lanthorn') ps.forEach(p => { if (M.provs[p].emberglass) S.provinces[p].b.mine = 1; });
  });
  for (const P of S.provinces) P.garrison = garrisonMax(P.id);
  // relations
  for (const [a, b, v, al] of START_RELATIONS) {
    const ia = S.realms.findIndex(r => r.key === a), ib = S.realms.findIndex(r => r.key === b);
    addOpinion(ia, ib, v, 'Old memories', 0); addOpinion(ib, ia, v, 'Old memories', 0);
    if (al) { S.realms[ia].allies.push(ib); S.realms[ib].allies.push(ia); }
  }
  // manpower
  S.realms.forEach(r => { r.manpower = Math.round(maxManpower(r.id) * 0.7); });
  // armies
  S.realms.forEach((r, i) => {
    const rd = REALM_DEFS[i]; const a = rd.army;
    const regs = []; for (const t of ['inf', 'cav', 'siege', 'mage']) for (let k = 0; k < (a[t] || 0); k++) regs.push({ t, men: UNITS[t].men });
    const total = regs.length;
    if (total > 14) {
      const half = regs.filter((_, k) => k % 2 === 1 && regs[k].t !== 'mage' && regs[k].t !== 'siege');
      const main = regs.filter(x => !half.includes(x));
      createArmy(i, r.capital, main);
      const ps = realmProvs(i); const border = ps.filter(p => M.provs[p].neighbors.some(q => S.provinces[q].owner !== i && S.provinces[q].owner >= 0 && !M.provs[q].waste));
      const spot = border.length ? border.sort((x, y) => provDev(S.provinces[y]) - provDev(S.provinces[x]))[0] : r.capital;
      createArmy(i, spot, half);
    } else createArmy(i, r.capital, regs);
  });
  // dragons
  for (const dd of DRAGON_DEFS) {
    const ri = dd.owner ? S.realms.findIndex(r => r.key === dd.owner) : WILD;
    const d = {
      id: nid(), key: dd.key, name: dd.name, epithet: dd.epithet, colors: dd.colors, age: dd.age, temper: dd.temper, bio: dd.bio,
      owner: ri, rider: -1, state: 'idle', prov: -1, x: 0, y: 0, px: 0, py: 0, dest: -1, hp: 0, army: -1, battle: -1,
      wild: null, lair: -1, known: {}, rumor: {}, raidTimer: 0, order: null, kills: 0, home: -1, wounds: 0, born: S.day - dd.age * DPY,
    };
    d.hp = dragonMaxHp(d);
    if (dd.state === 'bonded' || dd.state === 'stored') {
      const r = S.realms[ri]; d.prov = r.capital; d.home = r.capital;
      if (dd.state === 'bonded') {
        let c;
        if (dd.rider.ruler) c = charById(r.ruler); else if (dd.rider.heir) c = charById(r.heir);
        else c = newChar(ri, 'rider', { name: dd.rider.name, title: dd.rider.title, age: dd.rider.age, skill: dd.rider.skill });
        c.skill = dd.rider.skill; if (dd.rider.rank) c.rank = dd.rider.rank; c.dragon = d.id; d.rider = c.id; d.state = 'idle';
      } else d.state = 'eyrie';
      S.realms.forEach((_, k) => { d.known[k] = true; });
    } else {
      let lp = provAt(dd.lair[0], dd.lair[1]);
      if (lp < 0) { let bd = 1e9; M.provs.forEach((pr, k) => { const q = Math.hypot(pr.x - dd.lair[0], pr.y - dd.lair[1]); if (q < bd) { bd = q; lp = k; } }); }
      d.lair = lp; d.prov = lp; d.state = 'lair'; d.wild = dd.state === 'hidden' ? 'hidden' : 'raider';
      if (d.wild === 'raider') {
        d.raidTimer = randi(25, 140);
        S.realms.forEach((r, k) => { const c = M.provs[r.capital]; if (Math.hypot(c.x - M.provs[lp].x, c.y - M.provs[lp].y) < 650) d.known[k] = true; });
      }
    }
    const pr = M.provs[d.prov]; d.x = d.px = pr.x; d.y = d.py = pr.y;
    S.dragons.push(d);
  }
  S.player = S.realms.findIndex(r => r.key === playerKey);
  S.realms.forEach(r => { r.ai = r.id !== S.player; });
  ownershipChanged();
  initControl(); // every province starts at the control its circumstances give it
  initTech(); // the advances each realm already knows (tech.js)
  initStatuses(); // burdens only missions can lift (riders.js)
  S.realms.forEach(r => { r.ledger = calcLedger(r.id); });
  log(`The chronicle opens: ${dateStr(S.day)}.`, 'world', []);
}

function garrisonMax(p) {
  const P = S.provinces[p]; if (M.provs[p].waste) return 0;
  return 250 + P.b.walls * 1000 + provDev(P) * 15;
}
