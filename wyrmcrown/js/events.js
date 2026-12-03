'use strict';
/* =====================================================================
   WYRMCROWN — events & decisions
   ===================================================================== */

function nearHiddenDragon(r, maxD, filter) {
  const c = M.provs[r.capital];
  return S.dragons.filter(d => d.owner === WILD && d.state !== 'dead' && d.lair >= 0 && d.key !== 'morghast' && (!filter || filter(d)))
    .map(d => [d, Math.hypot(M.provs[d.lair].x - c.x, M.provs[d.lair].y - c.y)]).filter(x => x[1] < maxD).sort((a, b) => a[1] - b[1]).map(x => x[0]);
}
function randomOwnProv(r, f) { const ps = realmProvs(r.id).filter(p => !f || f(S.provinces[p])); return ps.length ? pick(ps) : null; }

const EVENTS = [
  { key: 'smoke', title: 'Smoke on the Horizon', art: 'dragon', p: 0.03,
    cond: r => nearHiddenDragon(r, 750, d => !d.known[r.id]).length > 0,
    setup: r => ({ d: nearHiddenDragon(r, 750, d => !d.known[r.id])[0].id }),
    text: (r, c) => { const d = dragonById(c.d); const near = S.provinces[pick(M.provs[d.lair].neighbors.concat(d.lair))]; c.near = near.id; return `Shepherds near ${near.name} speak of livestock vanishing in the night, of scorched heather and a shape too large for any eagle. Something with wings has made its den in those hills.`; },
    opts: [
      { label: 'Send scouts to find it (50 gold)', tip: 'Likely reveals the lair.', eff: (r, c) => { r.gold -= 50; const d = dragonById(c.d); if (chance(0.7)) { d.known[r.id] = true; log(`Your scouts have found the lair of ${d.name} ${d.epithet} in ${S.provinces[d.lair].name}.`, 'good', [r.id]); } else { d.rumor[r.id] = c.near; log('The scouts found only bones. The rumour remains.', 'info', [r.id]); } }, ai: 1 },
      { label: 'Mark it on the maps and wait', tip: 'Records a rumour of its location.', eff: (r, c) => { dragonById(c.d).rumor[r.id] = c.near; }, ai: 1 } ] },
  { key: 'egg', title: 'An Egg in the Ash', art: 'egg', p: 0.0012,
    cond: r => realmProvs(r.id).some(p => M.provs[p].emberglass) && livingDragons().length + (S.eggs || []).length < MAX_DRAGONS,
    text: () => 'Miners breaking emberglass near the rim of the Maw have uncovered something warm: a dragon egg, scaled in ember-red, humming faintly. It must have lain in the ash for decades. Every crown in Aurath would pay a fortune for it.',
    opts: [
      { label: 'Keep it. Our eyrie will warm it.', tip: 'A dragon may hatch in 2–4 years (requires an eyrie).', cond: r => realmProvs(r.id).some(p => S.provinces[p].b.eyrie > 0), eff: r => { const p = realmProvs(r.id).find(q => S.provinces[q].b.eyrie > 0); (S.eggs = S.eggs || []).push({ id: nid(), owner: r.id, prov: p, hatch: S.day + randi(2, 4) * DPY, parent: -1 }); r.prestige += 10; log(`${r.short} has found a dragon egg in the ash!`, 'world', [r.id]); }, ai: 3 },
      { label: 'Sell it to Merrowgate (+400 gold)', eff: r => { r.gold += 400; }, ai: 1 },
      { label: 'Gift it to the Pyrarchate (+prestige, Sael loves us)', eff: r => { const s = S.realms.find(x => x.key === 'sael'); r.prestige += 15; if (s && s.id !== r.id) addOpinion(s.id, r.id, 80, 'Gifted a dragon egg', 0.5); }, ai: 1 } ] },
  { key: 'stipends', title: 'The Circles Demand Their Due', art: 'mage', p: 0.02,
    cond: r => realmMageCircles(r.id) >= 3,
    text: () => 'Your battle-mages send a delegation, faces lit violet by the emberglass at their throats. They want stipends equal to a knight\'s, and they hint that circles which feel unappreciated have been known to drift toward Orreth.',
    opts: [
      { label: 'Pay them (60 gold)', tip: '+20 aether', eff: r => { r.gold -= 60; r.aether += 20; }, ai: 2 },
      { label: 'Remind them who rules here', tip: '−1 stability', eff: r => { r.stability = Math.max(-3, r.stability - 1); }, ai: 1 } ] },
  { key: 'harvest', title: 'A Bountiful Harvest', art: 'harvest', p: 0.025, cond: r => !inAnyWar(r.id),
    text: () => 'The rains came at the right time and the ash did not. Granaries overflow and the markets ring with trade.',
    opts: [{ label: 'Bless the harvest', tip: 'Gain gold equal to two months of income.', eff: r => { r.gold += Math.max(20, (r.ledger ? r.ledger.income : 20) * 2); }, ai: 1 }] },
  { key: 'cough', title: 'The Grey Cough', art: 'plague', p: 0.012, cond: () => true,
    text: () => 'A wet, grey cough is spreading through the barracks and the poorer quarters. Physicians ask for coin; priests ask for prayers.',
    opts: [
      { label: 'Pay the physicians (70 gold)', eff: r => { r.gold -= 70; }, ai: 1 },
      { label: 'Let it run its course', tip: 'Lose 25% of manpower.', eff: r => { r.manpower *= 0.75; }, ai: 1 } ] },
  { key: 'vein', title: 'A Vein of Emberglass', art: 'mage', p: 0.006,
    cond: r => realmProvs(r.id).some(p => !M.provs[p].emberglass && M.provs[p].neighbors.some(q => M.provs[q].emberglass || M.provs[q].waste)),
    text: (r, c) => { c.p = pick(realmProvs(r.id).filter(p => !M.provs[p].emberglass && M.provs[p].neighbors.some(q => M.provs[q].emberglass || M.provs[q].waste))); return `Prospectors in ${S.provinces[c.p].name} have struck a seam of emberglass, violet and warm to the touch.`; },
    opts: [{ label: 'Open the mine', tip: 'The province now produces emberglass (+aether).', eff: (r, c) => { S.provinces[c.p].good = 'emberglass'; M.provs[c.p].emberglass = true; }, ai: 1 }] },
  { key: 'hunger', title: 'The Dragons Hunger', art: 'dragon', p: 0.02, cond: r => realmDragons(r.id).length >= 2,
    text: () => 'Your dragons have eaten through the royal herds and are eyeing the farmers\' cattle. The eyrie-keepers ask for coin to buy more beasts — or permission to let the dragons hunt as they please.',
    opts: [
      { label: 'Buy cattle (50 gold)', eff: r => { r.gold -= 50; }, ai: 2 },
      { label: 'Let them hunt', tip: 'Devastation in a random province, −1 stability.', eff: r => { const p = randomOwnProv(r); if (p != null) S.provinces[p].devastation = Math.min(100, S.provinces[p].devastation + 40); r.stability = Math.max(-3, r.stability - 1); }, ai: 1 } ] },
  { key: 'pilgrims', title: 'Pilgrims of the Flame', art: 'fire', p: 0.018, cond: r => r.faith === 'kindled' && realmDragons(r.id).length > 0,
    text: () => 'Pilgrims of the Kindled Flame crowd the roads to see your dragons, bringing offerings and songs. Some bring their sons, hoping a dragon will choose them.',
    opts: [
      { label: 'Welcome them', tip: '+10 prestige, a new rider candidate', eff: r => { r.prestige += 10; genCandidates(r.id); }, ai: 1 },
      { label: 'Tax the pilgrim roads', tip: '+60 gold', eff: r => { r.gold += 60; }, ai: 1 } ] },
  { key: 'bandits', title: 'Bandit Lords', art: 'court', p: 0.02, cond: r => realmProvs(r.id).some(p => !S.provinces[p].revolt && S.provinces[p].ctrl < 45),
    text: (r, c) => { c.p = realmProvs(r.id).filter(p => !S.provinces[p].revolt && S.provinces[p].ctrl < 45).sort((a, b) => S.provinces[a].ctrl - S.provinces[b].ctrl)[0]; return `Discontent in ${S.provinces[c.p].name} has bred bandit lords who burn tithe-barns and hang tax-collectors.`; },
    opts: [
      { label: 'Buy them off (40 gold)', tip: '+10 control there', eff: (r, c) => { r.gold -= 40; const P = S.provinces[c.p]; P.ctrl = Math.min(100, P.ctrl + 10); }, ai: 1 },
      { label: 'Let the garrison handle it', tip: '+30 devastation and +25 unrest there', eff: (r, c) => { const P = S.provinces[c.p]; P.devastation = Math.min(100, P.devastation + 30); P.rebels = Math.min(99, (P.rebels || 0) + 25); }, ai: 1 } ] },
  { key: 'fleet', title: 'The Spice Fleet Returns', art: 'harvest', p: 0.015, cond: r => realmProvs(r.id).filter(p => M.provs[p].coastal).length >= 3,
    text: () => 'A merchant fleet, given up for lost in the autumn storms, limps into harbour with holds full of spice and silk.',
    opts: [{ label: 'Splendid', tip: '+gold', eff: r => { r.gold += 40 + realmProvs(r.id).filter(p => M.provs[p].coastal).length * 8; }, ai: 1 }] },
  { key: 'intrigue', title: 'A Knife in the Dark', art: 'court', p: 0.01, cond: r => { const h = charById(r.heir); return h && h.alive; },
    text: r => `Your spymaster brings word of a plot against ${charName(charById(r.heir))}, your heir. The conspirators are well-funded and patient.`,
    opts: [
      { label: 'Double the guard (60 gold)', eff: r => { r.gold -= 60; }, ai: 2 },
      { label: 'We cannot afford it', tip: '35% chance the heir dies.', eff: r => { if (chance(0.35)) charDies(charById(r.heir), 'assassinated'); }, ai: 1 } ] },
  { key: 'seeker', title: 'A Wyrm Seeks a Rider', art: 'dragon', p: 0.02,
    cond: r => realmDragons(r.id).filter(d => d.rider >= 0).length === 0 && nearHiddenDragon(r, 700, d => d.wild === 'hidden' && dragonClass(d) !== 'ancient').length > 0,
    setup: r => ({ d: nearHiddenDragon(r, 700, d => d.wild === 'hidden' && dragonClass(d) !== 'ancient')[0].id }),
    text: (r, c) => { const d = dragonById(c.d); return `A ${dragonClassName(d).toLowerCase()} dragon has been seen circling ${S.provinces[r.capital].name} at dawn, three days running. It lands on the hills, watches the walls, and leaves. The old women say it is looking for someone.`; },
    opts: [
      { label: 'Send our bravest to meet it', tip: 'Reveals the lair and starts a taming attempt at no cost, with better odds.', eff: (r, c) => { const d = dragonById(c.d); d.known[r.id] = true; d.hp = Math.max(1, d.hp * 0.55); genCandidates(r.id); const cand = r.candidates.map(charById).filter(x => x && x.alive && !x.away).sort((a, b) => b.skill - a.skill)[0]; if (cand) { r.gold += tamingCost(); startTaming(r.id, d, cand.id); } }, ai: 3 },
      { label: 'Drive it away with arrows', eff: r => { r.prestige -= 5; }, ai: 1 } ] },
  { key: 'collegium', title: 'The Collegium\'s Offer', art: 'mage', p: 0.012,
    cond: r => r.key !== 'orreth' && S.realms.find(x => x.key === 'orreth').alive && opinion(S.realms.find(x => x.key === 'orreth').id, r.id) > 0 && techCount(r.id, 'aether') < 10,
    text: () => 'An Orrethi magister arrives with a sealed letter: the Collegium will lend instructors to your Arcanum — for a price, and for the right to keep an eye on what your mages learn.',
    opts: [
      { label: 'Accept (90 gold)', tip: 'A free Arcana advance', eff: r => { r.gold -= 90; grantTech(r.id, 'aether'); }, ai: 2 },
      { label: 'We will not be spied upon', eff: r => { const o = S.realms.find(x => x.key === 'orreth'); addOpinion(o.id, r.id, -15, 'Refused the Collegium', 0.5); }, ai: 1 } ] },
  { key: 'relic', title: 'A Relic of the Concord', art: 'crown', p: 0.012, cond: () => true,
    text: () => 'Workers clearing an old Skyroad waystation have found a Concord strongbox: tax rolls, a rider\'s saddle-plate, and a map of eyries that no longer exist.',
    opts: [
      { label: 'Study the rolls', tip: '+70 Crown points', eff: r => { r.crown += 70; }, ai: 1 },
      { label: 'Display it in the capital', tip: '+15 prestige', eff: r => { r.prestige += 15; }, ai: 1 } ] },
  { key: 'ashstorm', title: 'Ashstorm', art: 'maw', p: 0.025, cond: r => realmProvs(r.id).some(p => M.provs[p].neighbors.some(q => M.provs[q].waste)),
    text: () => 'A wall of black ash rolled out of the Maw overnight. Crops lie smothered and wells are choked with grit.',
    opts: [{ label: 'Dig out', tip: 'Devastation along the Maw rim', eff: r => { for (const p of realmProvs(r.id)) if (M.provs[p].neighbors.some(q => M.provs[q].waste)) S.provinces[p].devastation = Math.min(100, S.provinces[p].devastation + 25); }, ai: 1 }] },
  { key: 'wyrmfever', title: 'Wyrmfever', art: 'dragon', p: 0.012, cond: r => realmDragons(r.id).some(d => d.state === 'idle' || d.state === 'eyrie'),
    setup: r => ({ d: pick(realmDragons(r.id).filter(d => d.state === 'idle' || d.state === 'eyrie')).id }),
    text: (r, c) => `${dragonById(c.d).name} lies listless, scales dull, breath smelling of sulphur. The eyrie-keepers call it wyrmfever and say it can kill.`,
    opts: [
      { label: 'Summon healers (50 gold, 15 aether)', eff: (r, c) => { r.gold -= 50; r.aether = Math.max(0, r.aether - 15); const d = dragonById(c.d); d.hp *= 0.85; }, ai: 2 },
      { label: 'Let it sweat it out', tip: 'The dragon loses 45% of its health.', eff: (r, c) => { const d = dragonById(c.d); d.hp = Math.max(1, d.hp * 0.55); }, ai: 1 } ] },
  { key: 'duel', title: 'A Rider\'s Challenge', art: 'dragon', p: 0.008,
    cond: r => realmDragons(r.id).some(d => d.rider >= 0 && d.state === 'idle') && neighborsOf(r.id).some(n => realmDragons(n).some(d => d.rider >= 0) && !atWar(r.id, n)),
    setup: r => { const n = pick(neighborsOf(r.id).filter(n => realmDragons(n).some(d => d.rider >= 0) && !atWar(r.id, n))); return { n, mine: pick(realmDragons(r.id).filter(d => d.rider >= 0 && d.state === 'idle')).id, theirs: pick(realmDragons(n).filter(d => d.rider >= 0)).id }; },
    text: (r, c) => `A rider of ${S.realms[c.n].short} on ${dragonById(c.theirs).name} has challenged ${charName(riderOf(dragonById(c.mine)))} on ${dragonById(c.mine).name} to a duel of first blood above the border.`,
    opts: [
      { label: 'Accept the challenge', tip: 'Win: +20 prestige. The loser may be wounded for months; about one duel in twelve kills it (one in six if your riders fight to the death).', eff: (r, c) => { const a = dragonById(c.mine), b = dragonById(c.theirs); const pa = dragonMight(a) * riderMult(a), pb = dragonMight(b) * riderMult(b); const win = chance(pa / (pa + pb)); const loser = win ? b : a; loser.hp *= 0.6; if (chance(0.08 * doctrineOf(loser.owner).death * (1 - (loser.drill || 0) * 0.003))) dragonDies(loser, win ? r.id : c.n, 'killed in a duel above the border'); else if (chance(0.5)) injureDragon(loser, chance(0.3), 'in a duel above the border'); if (win) { r.prestige += 20; S.realms[c.n].prestige -= 10; log(`${a.name} wins the duel above the border!`, 'good', [r.id, c.n]); } else { r.prestige -= 10; log(`${a.name} is bested in the duel and limps home.`, 'bad', [r.id, c.n]); } }, ai: 2 },
      { label: 'Decline', tip: '−10 prestige', eff: r => { r.prestige -= 10; }, ai: 1 } ] },
  { key: 'scholar', title: 'A Wandering Scholar', art: 'mage', p: 0.015, cond: () => true,
    text: () => 'A threadbare scholar from drowned-Oruun lineage begs an audience. She claims to know how the Thirteen bound the World-Coil — and she wants patronage.',
    opts: [
      { label: 'Fund her research', tip: '+35 aether, −40 gold', eff: r => { r.gold -= 40; r.aether += 35; }, ai: 1 },
      { label: 'Burn her notes', tip: '+1 stability', eff: r => { r.stability = Math.min(3, r.stability + 1); }, ai: 1 } ] },
  { key: 'deserters', title: 'Deserters', art: 'court', p: 0.03, cond: r => r.warExh > 6,
    text: () => 'The war drags on. Soldiers are slipping away from camp at night, taking their spears with them.',
    opts: [
      { label: 'Pay a war bonus (50 gold)', eff: r => { r.gold -= 50; r.warExh = Math.max(0, r.warExh - 2); }, ai: 1 },
      { label: 'Hang the deserters', tip: 'Armies lose 5% of their men', eff: r => { for (const a of S.armies) if (a.owner === r.id) for (const g of a.regs) g.men *= 0.95; }, ai: 1 } ] },
];

function monthlyEvents() {
  for (const r of S.realms) {
    if (!r.alive) continue;
    for (const ev of shuffle(EVENTS.slice())) {
      if (!chance(ev.p)) continue;
      try { if (!ev.cond(r)) continue; } catch (e) { continue; }
      fireEvent(r, ev); break;
    }
  }
  worldEvents();
}
function fireEvent(r, ev) {
  const ctx = ev.setup ? ev.setup(r) : {};
  const text = ev.text(r, ctx);
  const opts = ev.opts.filter(o => !o.cond || o.cond(r));
  if (isHuman(r.id)) {
    showEventModal({ title: ev.title, art: ev.art, text, opts: opts.map(o => ({ label: o.label, tip: o.tip, fn: () => o.eff(r, ctx) })) });
  } else {
    const o = weightedPick(opts, x => x.ai || 1); if (o) o.eff(r, ctx);
  }
}

/* ------------------------------------------------------------ world events */
function worldEvents() {
  const dt = dayToDate(S.day);
  if (!S.flags.mawGlow && dt.y === 1104 && dt.m >= 3) {
    S.flags.mawGlow = true;
    plotNote('The Maw Glows', 'For the first time in a century the Ashen Maw glowed: a deep, pulsing orange, like a heart.');
    showEventModal({ title: 'The Maw Glows', art: 'maw', text: 'All across Aurath, men look up from their fields at night. The Ashen Maw is glowing — not the dull red of a century of embers, but a deep, pulsing orange, like a heart. The Pyrarchs call it a blessing. The Collegium calls it nothing at all, and doubles its watches.', opts: [{ label: 'An omen', fn: () => {} }] });
  }
  const mg = S.dragons.find(d => d.key === 'morghast');
  if (mg && mg.state !== 'dead' && mg.wild === 'hidden' && dt.y >= 1108 && chance(dt.y >= 1114 ? 0.1 : 0.015)) {
    mg.wild = 'raider'; mg.raidTimer = 20; S.realms.forEach((_, k) => { mg.known[k] = true; });
    S.flags.mawWoke = S.day;
    plotNote('The Sleeper Wakes', 'Morghast, the Sleeper in the Maw, climbed out of the Heart of the Maw and turned towards the living lands.');
    showEventModal({ title: 'The Sleeper Wakes', art: 'maw', text: 'The ground at the heart of the Maw split open at dawn. What climbed out of it was black and red and older than any kingdom — Morghast, the Sleeper in the Maw, a dragon of the Elder blood. It circled the crater once, roared loud enough to crack windows in Lanthorn, and turned toward the living lands. No rider will ever sit on that back. It will have to be killed, or endured.', opts: [{ label: 'May the Flame protect us', fn: () => {} }] });
    log('Morghast, the Sleeper in the Maw, has awoken!', 'world', []);
  }
  // AI digs for the Wyrmcrown
  for (const r of S.realms) if (r.alive && r.ai && canDigCrown(r.id) && r.gold > 250 && chance(0.06)) digForCrown(r.id);
  if (S.day >= 1204 * DPY && !S.ended) gameOver(null);
}

/* ------------------------------------------------------------ the Wyrmcrown */
function glassfields() { return S.provinces.findIndex(P => M.provs[P.id].special === 'glassfields'); }
function canDigCrown(rid) {
  if (S.flags.crownFound != null) return false; // realm 0 can find it too
  const g = glassfields(); const r = S.realms[rid];
  return g >= 0 && S.provinces[g].controller === rid && S.provinces[g].owner === rid && r.gold >= 100 && !(r.digCooldown > S.day);
}
function digForCrown(rid) {
  const r = S.realms[rid]; if (!canDigCrown(rid)) return null;
  r.gold -= 100; r.digCooldown = S.day + 150;
  const tries = (r.digTries = (r.digTries || 0) + 1);
  if (chance(0.12 + tries * 0.06)) {
    S.flags.crownFound = rid; r.wyrmcrown = true; r.prestige = clamp(r.prestige + 40, -100, 100); r.stability = Math.min(3, r.stability + 1);
    log(`${r.short} has unearthed the Wyrmcrown in the Glassfields!`, 'world', [rid]);
    if (rid === S.player) showEventModal({ title: 'The Wyrmcrown', art: 'crown', text: 'Under nine feet of fused glass and a hundred and twenty years of silence, your diggers found a skeleton in Concord armour — and clutched in its fingers, a circlet of black-gold scale that is warm to the touch. The Wyrmcrown. With it, a ruler who holds a third of Aurath and three bonded dragons may proclaim the Concord reborn.', opts: [{ label: 'Let the world kneel', fn: () => {} }] });
    else if (S.realms[S.player].alive) showEventModal({ title: 'The Wyrmcrown Is Found', art: 'crown', text: `Riders bring grim news: ${r.name} has unearthed the lost Wyrmcrown in the Glassfields. If they grow strong enough, they will proclaim themselves heirs of the Concord — and expect every crown in Aurath to bow.`, opts: [{ label: 'We shall see', fn: () => {} }] });
    return true;
  }
  if (rid === S.player) log('The diggers find only glass and bones. They will try again in a few months.', 'info', [rid]);
  return false;
}
function concordProgress(rid) {
  let tot = 0; for (const P of S.provinces) tot += provDev(P);
  const share = realmDev(rid) / Math.max(1, tot);
  const wings = realmDragons(rid).filter(d => d.rider >= 0).length;
  return { crown: S.realms[rid].wyrmcrown, share, wings, ok: S.realms[rid].wyrmcrown && share >= 0.33 && wings >= 3 };
}
function checkVictoryAI() {
  for (const r of S.realms) if (r.alive && r.wyrmcrown && concordProgress(r.id).ok) {
    if (isHuman(r.id)) continue;
    log(`${r.name} proclaims the Concord Reborn!`, 'world', []);
    gameOver(false, `${r.name} has proclaimed the Concord Reborn. The age of many crowns is over.`);
  }
}
