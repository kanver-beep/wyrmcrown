'use strict';
/* =====================================================================
   Advances: a tree of discoveries in five branches, bought with the
   ruler's Crown, Envoy and Sword points (Arcana with Aether). An advance
   needs the ones above it; some come in pairs where taking one closes the
   other. Each sits in a year: bought before that year it costs more.
   ===================================================================== */
const TECH_ROWS = [1104, 1110, 1118, 1128, 1140, 1155, 1172];
const TECH_ROW_COST = [60, 120, 180, 250, 320, 400, 480];
const TECH_ROW_COST_AE = [30, 55, 80, 110, 145, 185, 230];
const TECH_AHEAD = 0.05, TECH_AHEAD_MAX = 1.5; // +5% cost for every year bought ahead of its time, at most +150%
const TECH_BRANCHES = {
  crown:  { name: 'Statecraft', icon: 'crown', pts: { crown: 1 }, color: '#e8b84a', desc: 'Taxes and control, temples and walls.' },
  envoy:  { name: 'Commerce', icon: 'envoy', pts: { envoy: 1 }, color: '#6ec0d8', desc: 'Trade and markets, envoys and claims.' },
  sword:  { name: 'Warcraft', icon: 'sword', pts: { sword: 1 }, color: '#e06a50', desc: 'Better soldiers, barracks, siegecraft and doctrine.' },
  aether: { name: 'Arcana', icon: 'aether', pts: { aether: 1 }, color: '#b48cff', desc: 'The Arcanum, ward-spires, emberglass and battle-magic.' },
  dragon: { name: 'Dragonlore', icon: 'dragon', pts: { crown: 0.5, sword: 0.5 }, color: '#f08a3a', desc: 'Eyries, the Rite of Kindling, saddles and dragon-healers. Paid half in Crown, half in Sword.' },
};
const TECH_BR_ORDER = ['crown', 'envoy', 'sword', 'aether', 'dragon'];
const PTS_NAME = { crown: 'Crown', envoy: 'Envoy', sword: 'Sword', aether: 'Aether' };
const UNIT_TIERS = {
  inf: ['Infantry', 'Men-at-Arms', 'Pike Squares', 'Halberd Guard'],
  cav: ['Cavalry', 'Mounted Sergeants', 'Knights', 'Lancers of the Crown'],
  siege: ['Siege Engines', 'Trebuchets', 'Emberglass Bombards'],
  mage: ['Mage Circle', 'Battle Magi', 'Stormcallers'],
};
const UNIT_TIER_COST = 0.1; // each tier of better arms makes a regiment 10% dearer

// what each effect key does, for tooltips; v is the summed value
const TECH_EFF = {
  tax: v => `${signed(v * 100, 0)}% tax income`, prod: v => `${signed(v * 100, 0)}% production income`, build: v => `${signed(-v * 100, 0)}% building cost`,
  ctrl: v => `${signed(v, 0)} control in every province`, ctrlRise: v => `Control rises ${fmt1(v)} a month faster`, dev: v => `${signed(-v * 100, 0)}% development cost`,
  crownM: v => `+${fmt1(v)} Crown points a month`, envoyM: v => `+${fmt1(v)} Envoy points a month`, swordM: v => `+${fmt1(v)} Sword points a month`,
  mp: v => `${signed(v * 100, 0)}% manpower`, fl: v => `${signed(v, 0)} force limit`, morale: v => `${signed(v * 100, 0)}% army morale`, dmg: v => `${signed(v * 100, 0)}% damage in battle`,
  def: v => `${signed(-v * 100, 0)}% casualties taken`, siege: v => `${signed(v * 100, 0)}% siege speed`, infAtk: v => `${signed(v * 100, 0)}% infantry attack`, cavAtk: v => `${signed(v * 100, 0)}% cavalry attack`,
  bolt: v => `Siege engines shoot at enemy dragons (${v >= 1.5 ? 'heavy' : 'light'} bolts)`, antiDr: v => `${signed(v * 100, 0)}% harm to dragons from troops, engines and mages`,
  mage: v => `${signed(v * 100, 0)}% mage power`, ward: v => `${signed(v * 100, 0)}% ward strength`, aether: v => `${signed(v * 100, 0)}% aether income`,
  opin: v => `${signed(v * 100, 0)}% opinion from improving relations`, dread: v => `${signed(-v * 100, 0)}% Dread from conquest`, claim: v => `${signed(-v * 100, 0)}% cost to fabricate claims`,
  bond: v => `${signed(v * 100, 0)}% chance in the Rite of Kindling`, tame: v => `${signed(v * 100, 0)}% chance to tame a wild dragon`, might: v => `${signed(v * 100, 0)}% dragon might`,
  heal: v => `${signed(v * 100, 0)}% faster healing in an eyrie`, drill: v => `${signed(v * 100, 0)}% faster dragon training`, loyal: v => `${signed(v, 0)} loyalty for every rider`,
};

/* ------------------------------------------------------------ the tree
   [id, x, y, name, icon, effects, options]; y is the row (TECH_ROWS), x the column.
   options: req (all of), any (one of), excl (closes the other), unlock [building, level], unit [type, tier], cm (cost multiplier) */
const TECH_DEFS = {
  crown: [
    ['c_rolls', 2, 0, 'Royal Tax Rolls', 'gold', { tax: 0.05 }, { d: 'Every hearth counted, every hide of land written down.' }],
    ['c_temple', 0, 1, 'Temple Patronage', 'temple', {}, { req: ['c_rolls'], unlock: ['temple', 0], d: 'The crown pays for altars, and the altars preach obedience.' }],
    ['c_court', 2, 1, 'The Royal Court', 'crown', { ctrl: 3, ctrlRise: 0.5 }, { req: ['c_rolls'], d: 'Lords who live at court are lords who do not plot at home.' }],
    ['c_masons', 4, 1, "Masons' Guild", 'walls', { build: 0.05 }, { req: ['c_rolls'], unlock: ['walls', 1], d: 'Cut stone instead of timber. Stone Keeps can be raised.' }],
    ['c_tithe', 0, 2, 'Tithe Laws', 'faith', { tax: 0.05 }, { req: ['c_temple'], d: 'A tenth of every harvest, gathered by the priests and shared with the crown.' }],
    ['c_sheriffs', 2, 2, 'Sheriffs and Castellans', 'political', { ctrl: 5, ctrlRise: 0.5 }, { req: ['c_court'], d: 'Royal officers in every shire, answerable only to the throne.' }],
    ['c_bastion', 4, 2, 'Bastion Works', 'walls', {}, { req: ['c_masons'], unlock: ['walls', 2], d: 'Angled walls that leave no blind ground. Bastions can be raised.' }],
    ['c_cathedral', 0, 3, 'Cathedral Builders', 'temple', {}, { req: ['c_tithe'], unlock: ['temple', 1], d: 'Temples grow into cathedrals that draw pilgrims and their silver.' }],
    ['c_chancery', 2, 3, 'The Chancery', 'chronicle', { crownM: 0.5, build: 0.05 }, { req: ['c_sheriffs'], d: 'Clerks, seals and registers: the crown remembers everything now.' }],
    ['c_central', 1, 4, 'Centralisation', 'crown', { ctrl: 8, ctrlRise: 1 }, { req: ['c_chancery'], excl: 'c_estates', d: 'One law, one coin, one crown. The great lords lose their courts.' }],
    ['c_estates', 3, 4, 'Charter of the Estates', 'gold', { tax: 0.08, mp: 0.1 }, { req: ['c_chancery'], excl: 'c_central', d: 'Lords, clergy and towns sit in council, and in return pay and fight willingly.' }],
    ['c_citadel', 4, 4, 'Citadel Engineering', 'walls', {}, { req: ['c_bastion'], unlock: ['walls', 3], d: 'Star forts with outworks and deep ditches. Citadels can be raised.' }],
    ['c_survey', 0, 5, 'The Great Survey', 'development', { dev: 0.1 }, { req: ['c_cathedral'], d: 'Every field and mill measured: the crown knows where to invest.' }],
    ['c_bureau', 2, 5, 'Royal Bureaucracy', 'crown', { crownM: 1, build: 0.1 }, { any: ['c_central', 'c_estates'], d: 'Offices that outlive the men who hold them.' }],
    ['c_absolute', 2, 6, 'Crown Absolute', 'crown', { tax: 0.1, ctrl: 5 }, { req: ['c_bureau'], d: 'The realm is the crown, and the crown answers to no one.' }],
  ],
  envoy: [
    ['e_coin', 2, 0, 'Minted Coin', 'gold', { prod: 0.05 }, { d: 'Honest silver with the royal face on it.' }],
    ['e_market', 1, 1, 'Market Charters', 'market', {}, { req: ['e_coin'], unlock: ['market', 0], d: 'Towns may hold markets, and pay the crown for the right.' }],
    ['e_heralds', 3, 1, 'Heralds', 'envoy', { opin: 0.15, dread: 0.1 }, { req: ['e_coin'], d: 'Envoys under a white staff, welcome at every court.' }],
    ['e_roads', 0, 2, "King's Roads", 'terrain', { prod: 0.05, ctrl: 2 }, { req: ['e_market'], d: 'Paved roads between the market towns: goods move, and so do sheriffs.' }],
    ['e_bank', 2, 2, 'Counting Houses', 'gold', { prod: 0.07 }, { req: ['e_market'], d: 'Bills of exchange instead of chests of coin.' }],
    ['e_embassy', 4, 2, 'Resident Embassies', 'diplomacy', { envoyM: 0.5, opin: 0.15 }, { req: ['e_heralds'], d: 'Ambassadors who stay, listen and write home.' }],
    ['e_guild', 1, 3, 'Guildhalls', 'market', {}, { req: ['e_roads', 'e_bank'], unlock: ['market', 1], d: 'Markets grow into guildhalls. Guildhalls can be built.' }],
    ['e_claims', 4, 3, 'Court Genealogists', 'political', { claim: 0.3 }, { req: ['e_embassy'], d: 'Old charters found, older marriages remembered.' }],
    ['e_free', 1, 4, 'Free Trade', 'market', { prod: 0.12, opin: 0.1 }, { req: ['e_guild'], excl: 'e_monopoly', d: 'Open the gates and lower the tolls; every port gains.' }],
    ['e_monopoly', 2, 4, 'Royal Monopolies', 'crown', { prod: 0.06, tax: 0.06 }, { req: ['e_guild'], excl: 'e_free', d: 'Salt, iron and wine are the crown\'s to sell.' }],
    ['e_exchange', 1, 5, 'The Grand Exchange', 'gold', { prod: 0.1, envoyM: 0.5 }, { any: ['e_free', 'e_monopoly'], d: 'A hall where the wealth of Aurath changes hands.' }],
    ['e_corps', 4, 5, 'Diplomatic Corps', 'diplomacy', { dread: 0.2, opin: 0.2 }, { req: ['e_claims'], d: 'A school for envoys: conquests explained before they are resented.' }],
    ['e_concord', 2, 6, 'Concord of Crowns', 'envoy', { envoyM: 1, dread: 0.15 }, { req: ['e_exchange', 'e_corps'], d: 'The old dream of the Concord, written in treaties instead of dragonfire.' }],
  ],
  sword: [
    ['s_drill', 2, 0, 'Drill Sergeants', 'sword', { morale: 0.05 }, { d: 'Soldiers who know which end of the spear to hold.' }],
    ['s_barracks', 0, 1, 'Barracks', 'barracks', {}, { req: ['s_drill'], unlock: ['barracks', 0], d: 'Soldiers housed, fed and trained in peacetime. Barracks can be built.' }],
    ['s_maa', 1, 1, 'Men-at-Arms', 'inf', { infAtk: 0.15 }, { req: ['s_drill'], unit: ['inf', 1], d: 'Paid soldiers in mail. Infantry become Men-at-Arms.' }],
    ['s_treb', 4, 1, 'Trebuchets', 'siege', { siege: 0.15 }, { req: ['s_drill'], unit: ['siege', 1], d: 'Counterweight engines that throw a horse over a wall.' }],
    ['s_horse', 5, 1, 'Mounted Sergeants', 'cav', { cavAtk: 0.15 }, { req: ['s_drill'], unit: ['cav', 1], d: 'Armoured riders from the lesser gentry.' }],
    ['s_supply', 0, 2, 'Supply Trains', 'manpower', { fl: 2, mp: 0.1 }, { req: ['s_barracks'], d: 'Wagons, depots and quartermasters: bigger armies stay in the field.' }],
    ['s_tactics', 2, 2, 'Field Tactics', 'war', { dmg: 0.05, morale: 0.05 }, { any: ['s_maa', 's_horse'], d: 'Captains who read the ground before they fight on it.' }],
    ['s_ballista', 4, 2, 'Dragon-bane Ballistae', 'siege', { bolt: 1, antiDr: 0.15 }, { req: ['s_treb'], d: 'Engines that shoot at the sky. In battle every siege engine strikes enemy dragons.' }],
    ['s_drillyard', 0, 3, 'Drill Yards', 'barracks', {}, { req: ['s_supply'], unlock: ['barracks', 1], d: 'Barracks grow into drill yards. Drill Yards can be built.' }],
    ['s_pike', 1, 3, 'Pike Squares', 'inf', { infAtk: 0.15, def: 0.05 }, { req: ['s_maa'], unit: ['inf', 2], d: 'A hedge of steel that horse will not charge. Infantry become Pike Squares.' }],
    ['s_knights', 5, 3, 'Knighthood', 'cav', { cavAtk: 0.2 }, { req: ['s_horse'], unit: ['cav', 2], d: 'Barded horse and lance. Cavalry become Knights.' }],
    ['s_shield', 2, 4, 'Shield and Pike', 'walls', { def: 0.1, morale: 0.1 }, { req: ['s_tactics'], excl: 's_shock', d: 'Doctrine of the anvil: hold, and let the enemy break upon you.' }],
    ['s_shock', 3, 4, 'Shock and Pursuit', 'cav', { dmg: 0.1, cavAtk: 0.1 }, { req: ['s_tactics'], excl: 's_shield', d: 'Doctrine of the hammer: strike first, and ride down whoever runs.' }],
    ['s_bombard', 4, 4, 'Emberglass Bombards', 'fire', { siege: 0.25, bolt: 0.5 }, { req: ['s_ballista'], unit: ['siege', 2], d: 'Iron tubes that burst with emberglass fire. Siege Engines become Bombards.' }],
    ['s_standing', 0, 5, 'Standing Army', 'manpower', { fl: 3, mp: 0.15 }, { req: ['s_drillyard'], d: 'Regiments that never disband.' }],
    ['s_halberd', 1, 5, 'Halberd Guard', 'inf', { infAtk: 0.2, def: 0.05 }, { req: ['s_pike'], unit: ['inf', 3], cm: 1.1, d: 'Veterans with axe-headed spears. Infantry become the Halberd Guard.' }],
    ['s_lancers', 5, 5, 'Lancers of the Crown', 'cav', { cavAtk: 0.25 }, { req: ['s_knights'], unit: ['cav', 3], cm: 1.1, d: 'The finest horse in Aurath. Cavalry become Lancers of the Crown.' }],
    ['s_art', 2, 6, 'The Art of War', 'war', { dmg: 0.1, morale: 0.1 }, { any: ['s_shield', 's_shock'], d: 'Generals who have read every battle ever written down.' }],
  ],
  aether: [
    ['a_arcanum', 2, 0, 'The Arcanum', 'arcanum', {}, { unlock: ['arcanum', 0], d: 'A college of mages under the crown. Arcanums can be built.' }],
    ['a_mine', 0, 1, 'Glass-Delving', 'mine', {}, { req: ['a_arcanum'], unlock: ['mine', 0], d: 'Miners who know how to cut emberglass without being burned by it.' }],
    ['a_wards', 2, 1, 'Ward-Lore', 'wards', {}, { req: ['a_arcanum'], unlock: ['wards', 0], d: 'Spires that drink dragonfire. Ward Spires can be raised.' }],
    ['a_magi', 5, 1, 'Battle Magi', 'mage', { mage: 0.25 }, { req: ['a_arcanum'], unit: ['mage', 1], d: 'Mages trained for the field. Mage Circles become Battle Magi.' }],
    ['a_high', 1, 2, 'The High Arcanum', 'arcanum', {}, { req: ['a_arcanum'], unlock: ['arcanum', 1], d: 'A great college with its own glass-furnaces. High Arcanums can be built.' }],
    ['a_weave', 3, 2, 'Ward-Weaving', 'wards', { ward: 0.1 }, { req: ['a_wards'], d: 'Spires sung in harmony are stronger than spires alone.' }],
    ['a_greater', 2, 3, 'Greater Spires', 'wards', {}, { req: ['a_wards'], unlock: ['wards', 1], d: 'Greater Spires shelter the provinces around them too.' }],
    ['a_storm', 5, 3, 'Stormcallers', 'mage', { mage: 0.25 }, { req: ['a_magi'], unit: ['mage', 2], d: 'Mages who call lightning from a clear sky. Battle Magi become Stormcallers.' }],
    ['a_glass', 0, 4, 'Singing Glass', 'mine', { aether: 0.2 }, { req: ['a_mine'], d: 'Emberglass tuned to give up more of its fire.' }],
    ['a_aegis', 3, 4, 'Aegis of the Spires', 'wards', { ward: 0.15 }, { req: ['a_weave'], excl: 'a_bane', d: 'The path of the shield: wards that turn dragonfire aside.' }],
    ['a_bane', 4, 4, 'Dragonbane Lore', 'skull', { antiDr: 0.3, mage: 0.1 }, { req: ['a_weave'], excl: 'a_aegis', d: 'The path of the spear: spells to tear a dragon from the sky.' }],
    ['a_skyfall', 2, 5, 'Skyfall Spires', 'wards', {}, { req: ['a_greater'], unlock: ['wards', 2], d: 'The mightiest spires ever raised. Skyfall Spires can be raised.' }],
    ['a_archmage', 3, 6, 'The Archmagisters', 'arcanum', { mage: 0.2, ward: 0.1 }, { any: ['a_aegis', 'a_bane'], d: 'Masters of every school, sworn to the crown.' }],
  ],
  dragon: [
    ['d_eyrie', 2, 0, 'Eyrie-Wardens', 'eyrie', {}, { unlock: ['eyrie', 0], d: 'Keepers who know how to house and feed a dragon. Eyries can be built.' }],
    ['d_healers', 0, 1, 'Dragon-Healers', 'heart', { heal: 0.4 }, { req: ['d_eyrie'], d: 'Salves of tallow and emberglass for burns and torn wings.' }],
    ['d_rite', 2, 1, 'The Rite of Kindling', 'egg', { bond: 0.05 }, { req: ['d_eyrie'], d: 'The old rite, done as the first riders did it.' }],
    ['d_saddle', 4, 1, 'War Saddles', 'dragon', { might: 0.05 }, { req: ['d_eyrie'], d: 'Saddles with straps for lance and bow: the rider fights too.' }],
    ['d_great', 0, 2, 'Great Eyries', 'eyrie', {}, { req: ['d_healers'], unlock: ['eyrie', 1], d: 'Halls for many dragons. Great Eyries can be built.' }],
    ['d_lore', 2, 2, 'Wyrm-Lore', 'chronicle', { tame: 0.06 }, { req: ['d_rite'], d: 'What the old riders knew of the wild dragons and their lairs.' }],
    ['d_drill', 4, 2, 'Drillmasters of the Wing', 'sword', { drill: 0.3 }, { req: ['d_saddle'], d: 'Old riders who teach the young ones to fly in formation.' }],
    ['d_ember', 2, 3, 'Rite of Ember', 'fire', { bond: 0.05, tame: 0.04 }, { req: ['d_lore'], d: 'Candidates stand in the fire before they stand before the dragon.' }],
    ['d_harness', 4, 3, 'Emberglass Harness', 'dragon', { might: 0.05 }, { req: ['d_drill'], d: 'Glass-studded harness that turns arrows and spells.' }],
    ['d_blood', 1, 4, 'Bonds of Blood', 'heart', { loyal: 6 }, { any: ['d_ember', 'd_harness'], excl: 'd_iron', d: 'Riders are made kin of the crown. They serve it as family.' }],
    ['d_iron', 3, 4, 'The Iron Saddle', 'sword', { drill: 0.3, might: 0.04 }, { any: ['d_ember', 'd_harness'], excl: 'd_blood', d: 'Riders are soldiers first, drilled without mercy.' }],
    ['d_age', 2, 5, 'An Age of Wyrms', 'dragon', { might: 0.08, bond: 0.05 }, { any: ['d_blood', 'd_iron'], d: 'The dragons of the realm are counted among its wonders.' }],
  ],
};
const TECH = {};
for (const br of TECH_BR_ORDER) for (const [id, x, y, name, ic, eff, o] of TECH_DEFS[br]) TECH[id] = { id, br, x, y, name, icon: ic, eff, req: o.req || [], any: o.any || [], excl: o.excl || null, unlock: o.unlock || null, unit: o.unit || null, cm: o.cm || 1, desc: o.d || '' };
// which advance each building level needs
for (const t of Object.values(TECH)) if (t.unlock) { const B = BUILDINGS[t.unlock[0]]; (B.tech = B.tech || [])[t.unlock[1]] = t.id; }
// the advances a realm starts with, in the order its old rank in each art grants them
const TECH_START = {
  crown: ['c_rolls', 'c_masons', 'c_temple', 'c_court', 'c_tithe', 'c_sheriffs'],
  envoy: ['e_coin', 'e_market', 'e_heralds', 'e_roads', 'e_bank', 'e_embassy'],
  sword: ['s_drill', 's_barracks', 's_maa', 's_horse', 's_treb', 's_supply'],
  aether: ['a_arcanum', 'a_wards', 'a_magi', 'a_mine', 'a_greater', 'a_weave'],
};

/* ------------------------------------------------------------ queries */
const hasTech = (rid, id) => { const r = S.realms[rid]; return !!(r && r.tech && r.tech[id] != null); };
function techMods(r) {
  if (r._tm) return r._tm;
  const m = { _tier: { inf: 0, cav: 0, siege: 0, mage: 0 } };
  for (const id in r.tech || {}) { const t = TECH[id]; if (!t) continue; for (const k in t.eff) m[k] = (m[k] || 0) + t.eff[k]; if (t.unit) m._tier[t.unit[0]] = Math.max(m._tier[t.unit[0]], t.unit[1]); }
  return (r._tm = m);
}
function tmod(rid, k) { const r = S && S.realms[rid]; return r && r.tech ? techMods(r)[k] || 0 : 0; }
const unitTier = (rid, t) => { const r = S.realms[rid]; return r && r.tech ? techMods(r)._tier[t] || 0 : 0; };
const unitName = (rid, t) => UNIT_TIERS[t][unitTier(rid, t)] || UNITS[t].name;
const techCount = (rid, br) => { const r = S.realms[rid]; return r && r.tech ? Object.keys(r.tech).filter(id => TECH[id] && (!br || TECH[id].br === br)).length : 0; };
const curYear = () => dayToDate(S.day).y;
const aheadPct = ahead => Math.min(TECH_AHEAD_MAX, ahead * TECH_AHEAD);
function techCost(rid, id) {
  const t = TECH[id], B = TECH_BRANCHES[t.br], ahead = Math.max(0, TECH_ROWS[t.y] - curYear());
  const base = (t.br === 'aether' ? TECH_ROW_COST_AE : TECH_ROW_COST)[t.y] * t.cm, m = (1 + aheadPct(ahead)) * (1 - rmod(rid, 'advc'));
  const c = {}; for (const [k, f] of Object.entries(B.pts)) c[k] = Math.round(base * f * m);
  return { pts: c, ahead };
}
// 'owned', 'excluded' (its pair was taken), 'locked' (needs others first) or 'open'
function techState(rid, id) {
  const t = TECH[id];
  if (hasTech(rid, id)) return 'owned';
  if (t.excl && hasTech(rid, t.excl)) return 'excluded';
  if (!t.req.every(q => hasTech(rid, q)) || (t.any.length && !t.any.some(q => hasTech(rid, q)))) return 'locked';
  return 'open';
}
function canBuyTech(rid, id) {
  const st = techState(rid, id), t = TECH[id];
  if (st === 'owned') return { ok: false, why: 'Already known' };
  if (st === 'excluded') return { ok: false, why: `Closed by ${TECH[t.excl].name}` };
  if (st === 'locked') return { ok: false, why: `Needs ${t.req.concat(t.any.length ? [t.any.map(q => TECH[q].name).join(' or ')] : []).filter(q => !TECH[q] || !hasTech(rid, q)).map(q => TECH[q] ? TECH[q].name : q).join(', ')}` };
  const c = techCost(rid, id), r = S.realms[rid];
  for (const [k, v] of Object.entries(c.pts)) if (r[k] < v) return { ok: false, why: `Needs ${v} ${PTS_NAME[k]} points`, cost: c };
  return { ok: true, cost: c };
}
function grantTechId(r, id) { r.tech = r.tech || {}; r.tech[id] = S.day; r._tm = null; }
function buyTech(rid, id) {
  const v = canBuyTech(rid, id); if (!v.ok) return false;
  const r = S.realms[rid]; for (const [k, n] of Object.entries(v.cost.pts)) r[k] -= n;
  grantTechId(r, id);
  if (isHuman(rid)) log(`${r.short} adopts a new advance: ${TECH[id].name}.`, 'good', [rid]);
  return true;
}
// a free advance in a branch (missions, events): the cheapest one open now
function grantTech(rid, br, n = 1) {
  const r = S.realms[rid]; let got = 0;
  for (let k = 0; k < n; k++) {
    const open = Object.values(TECH).filter(t => t.br === br && techState(rid, t.id) === 'open').sort((a, b) => a.y - b.y || a.x - b.x);
    if (!open.length) break; grantTechId(r, open[0].id); got++;
    if (isHuman(rid)) log(`${r.short} gains an advance: ${open[0].name}.`, 'good', [rid]);
  }
  return got;
}
function grantStartTech(r, levels, hasEyrie, nDragons) {
  r.tech = {}; r._tm = null;
  ['crown', 'envoy', 'sword', 'aether'].forEach((br, i) => { for (const id of TECH_START[br].slice(0, Math.max(1, levels[i] || 0))) r.tech[id] = START_DAY; });
  if (hasEyrie || nDragons) r.tech.d_eyrie = START_DAY;
  if (nDragons >= 2) r.tech.d_rite = START_DAY;
  if (nDragons >= 4) r.tech.d_saddle = START_DAY;
}
function initTech() {
  S.realms.forEach((r, i) => {
    const rd = REALM_DEFS[i], eyrie = realmProvs(i).some(p => S.provinces[p].b.eyrie > 0);
    grantStartTech(r, rd.adv, eyrie, S.dragons.filter(d => d.owner === i && d.state !== 'egg').length);
  });
}
// saves from before the tree: each old level becomes an advance from the start of its branch
function migrateTech() {
  for (const r of S.realms) {
    if (r.tech) continue;
    const a = r.adv || {}, eyrie = realmProvs(r.id).some(p => S.provinces[p].b.eyrie > 0);
    grantStartTech(r, [a.state, a.commerce, a.war, a.arcana], eyrie, S.dragons.filter(d => d.owner === r.id && d.state !== 'dead' && d.state !== 'egg').length);
    delete r.adv;
  }
}

/* ------------------------------------------------------------ the AI */
// a few times a year: the most wanted open advance it can afford with something to spare
function aiTech(r) {
  const war = inAnyWar(r.id), P = r.pers || {}, dth = typeof dragonThreat === 'function' ? dragonThreat(r.id) : 0;
  const brW = { crown: 1 + (P.build || 0.5), envoy: 0.9 + (1 - (P.aggr || 0.5)) * 0.6, sword: 0.8 + (P.aggr || 0.5) * 1.2 + (war ? 0.8 : 0), aether: 0.6 + (P.mage || 0.3) * 1.6 + dth * 0.3, dragon: realmDragons(r.id).length ? 1.2 : 0.3 };
  const cands = [], save = {};
  for (const t of Object.values(TECH)) {
    if (techState(r.id, t.id) !== 'open') continue;
    const c = techCost(r.id, t.id); if (c.ahead > 8) continue;
    let ok = true; for (const [k, v] of Object.entries(c.pts)) { if (r[k] < v + (k === 'aether' ? 10 : 15)) ok = false; if (c.ahead <= 4) save[k] = Math.min(save[k] || 1e9, v); }
    if (!ok) continue;
    let w = brW[t.br] * (t.unlock || t.unit ? 1.4 : 1) / (1 + c.ahead * 0.25);
    if (t.excl) w *= t.eff.def || t.eff.ward || t.eff.loyal || t.eff.ctrl ? 1.6 - (P.aggr || 0.5) : 0.6 + (P.aggr || 0.5);
    cands.push([t.id, w]);
  }
  r._save = save; // what it is saving toward: other spending holds back (aiSave)
  if (!cands.length) return false;
  return buyTech(r.id, weightedPick(cands, x => x[1])[0]);
}

// points the AI keeps back for its next advance (diplomacy, enforcing rule)
const aiSave = (r, k) => Math.min(300, (r._save && r._save[k]) || 0);

/* ------------------------------------------------------------ the window */
const techShown = () => UI.modalOpen && $('#modal').classList.contains('tech');
function techModal(br) {
  if (!S || UI.screen !== 'game') return;
  if (br) UI.techTab = br;
  UI.techTab = UI.techTab || 'crown';
  if (techShown()) return renderTech();
  showModal({ title: 'Advances', cls: 'tech', html: techHtml(), opts: [{ label: 'Close', fn: () => {} }], esc: 0 });
}
function renderTech() {
  if (!techShown()) return;
  const body = $('#modal .mbody'), sc = body.querySelector('.tt-scroll'), st = sc ? [sc.scrollTop, sc.scrollLeft] : [0, 0];
  body.innerHTML = techHtml();
  const sc2 = body.querySelector('.tt-scroll'); if (sc2) { sc2.scrollTop = st[0]; sc2.scrollLeft = st[1]; }
}
function techCostHtml(c, r, cls = '') {
  return Object.entries(c.pts).map(([k, v]) => `<span class="pr ${r[k] < v ? 'bad' : ''} ${cls}">${icon(k)}${v}</span>`).join('');
}
function techTip(rid, id) {
  const t = TECH[id], r = S.realms[rid], st = techState(rid, id), c = techCost(rid, id), B = TECH_BRANCHES[t.br];
  let h = `<h4>${t.name}</h4><div class="dim small">${B.name} · ${TECH_ROWS[t.y]} AC</div><p style="margin:4px 0 6px">${t.desc}</p>`;
  const lines = Object.entries(t.eff).map(([k, v]) => TECH_EFF[k] ? TECH_EFF[k](v) : `${k} ${v}`);
  if (t.unlock) lines.unshift(`Unlocks: <b>${BUILDINGS[t.unlock[0]].levels[t.unlock[1]]}</b>`);
  if (t.unit) lines.unshift(`${UNIT_TIERS[t.unit[0]][t.unit[1] - 1] || UNITS[t.unit[0]].name} become <b>${UNIT_TIERS[t.unit[0]][t.unit[1]]}</b> (new regiments cost ${Math.round(t.unit[1] * UNIT_TIER_COST * 100)}% more)`);
  h += lines.map(x => `<div class="good">• ${x}</div>`).join('');
  const need = t.req.map(q => `<span class="${hasTech(rid, q) ? 'good' : 'bad'}">${TECH[q].name}</span>`).join(', ') + (t.any.length ? (t.req.length ? ', and ' : '') + t.any.map(q => `<span class="${hasTech(rid, q) ? 'good' : 'bad'}">${TECH[q].name}</span>`).join(' or ') : '');
  if (need) h += `<div class="sep"></div><div class="kv"><span>Needs</span><span>${need}</span></div>`;
  if (t.excl) h += `<div class="kv"><span>Closes</span><span class="warn">${TECH[t.excl].name}</span></div>`;
  if (st === 'owned') h += `<div class="sep"></div><span class="gold">✔ Adopted ${r.tech[id] <= START_DAY ? 'before the chronicle opens' : 'in ' + dateStr(r.tech[id])}</span>`;
  else if (st === 'excluded') h += `<div class="sep"></div><span class="bad">Closed: you chose ${TECH[t.excl].name}.</span>`;
  else {
    h += `<div class="sep"></div><div class="kv"><span>Cost</span><span>${Object.entries(c.pts).map(([k, v]) => `${v} ${PTS_NAME[k]}`).join(' + ')}</span></div>`;
    if (c.ahead) h += `<div class="warn small">${c.ahead} year${c.ahead > 1 ? 's' : ''} ahead of its time: +${Math.round(aheadPct(c.ahead) * 100)}% cost.</div>`;
    const v = canBuyTech(rid, id); h += v.ok ? '<div class="warn">Click to adopt it.</div>' : `<div class="bad">${esc(v.why)}</div>`;
  }
  return h;
}
TIPS.tech = id => techTip(S.player, id);
const TT = { colW: 232, rowH: 100, padL: 70, padT: 8, nodeW: 210, nodeH: 76 };
// size the grid to the window: wide columns when there is room, rows that fit the height when they can
function techLayout(cols) {
  const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--uiz')) || 1;
  const w = innerWidth / z - 90, h = innerHeight / z - 250;
  TT.colW = Math.round(clamp((w - TT.padL) / cols, 180, 300)); TT.nodeW = TT.colW - (TT.colW < 240 ? 14 : 22); TT.narrow = TT.colW < 240;
  TT.rowH = Math.round(clamp(h / TECH_ROWS.length, 84, 112)); TT.nodeH = Math.min(80, TT.rowH - 16);
}
function techHtml() {
  const r = S.realms[S.player], br = UI.techTab, B = TECH_BRANCHES[br], y = curYear();
  const nodes = Object.values(TECH).filter(t => t.br === br);
  const tabs = TECH_BR_ORDER.map(k => `<button class="rd-tab ${k === br ? 'on' : ''}" data-act="techTab:${k}">${icon(TECH_BRANCHES[k].icon)}${TECH_BRANCHES[k].name}<span class="n">${techCount(r.id, k)}/${Object.values(TECH).filter(t => t.br === k).length}</span></button>`).join('');
  const pill = k => `<span class="tt-pt ${B.pts[k] ? 'use' : ''}"${k !== 'aether' ? ` data-tipf="pts:${k}"` : ''}>${icon(k)}<b>${Math.floor(r[k])}</b><small>${PTS_NAME[k]}</small></span>`;
  let h = `<div class="rd-top"><div class="rd-tabs">${tabs}</div></div>`;
  h += `<div class="tt-bar"><div class="tt-intro"><span style="color:${B.color}">${icon(B.icon)} <b>${B.name}</b></span> <span class="dim">${B.desc}</span> <span class="tt-early" data-tip="An advance sits in a year. Bought before that year it costs ${Math.round(TECH_AHEAD * 100)}% more for every year early, at most +${Math.round(TECH_AHEAD_MAX * 100)}%.">Early: +${Math.round(TECH_AHEAD * 100)}%/year</span></div><div class="tt-pts">${['crown', 'envoy', 'sword', 'aether'].map(pill).join('')}</div></div>`;
  const cols = Math.max(...nodes.map(t => t.x)) + 1; techLayout(Math.max(5, cols));
  const W = TT.padL + cols * TT.colW, H = TT.padT + TECH_ROWS.length * TT.rowH;
  const pos = t => ({ x: TT.padL + t.x * TT.colW + (TT.colW - TT.nodeW) / 2, y: TT.padT + t.y * TT.rowH + (TT.rowH - TT.nodeH) / 2 });
  // connectors: down from the parent, across, down into the child
  let svg = '';
  for (const t of nodes) {
    const c = pos(t), cx = c.x + TT.nodeW / 2, cy = c.y;
    for (const [list, dash] of [[t.req, false], [t.any, true]]) for (const q of list) {
      const p = pos(TECH[q]), px = p.x + TT.nodeW / 2, py = p.y + TT.nodeH, my = cy - 13;
      const on = hasTech(r.id, q);
      svg += `<path d="M${px} ${py} V${my} H${cx} V${cy - 2}" class="tt-ln ${on ? 'on' : ''} ${dash ? 'any' : ''}"/>`;
    }
    if (t.excl && t.x < TECH[t.excl].x) { const o = pos(TECH[t.excl]); svg += `<path d="M${c.x + TT.nodeW + 2} ${c.y + TT.nodeH / 2} H${o.x - 2}" class="tt-ln ex"/><text x="${(c.x + TT.nodeW + o.x) / 2}" y="${c.y + TT.nodeH / 2 - 7}" class="tt-or">or</text>`; }
  }
  let rows = '';
  TECH_ROWS.forEach((yr, i) => { rows += `<div class="tt-row ${yr <= y ? 'past' : ''}" style="top:${TT.padT + i * TT.rowH}px;height:${TT.rowH}px;width:${W}px"><span>${yr}</span></div>`; });
  let tiles = '';
  for (const t of nodes) {
    const p = pos(t), st = techState(r.id, t.id), c = techCost(r.id, t.id), v = st === 'open' ? canBuyTech(r.id, t.id) : null;
    const sub = t.unlock ? `Builds: ${BUILDINGS[t.unlock[0]].levels[t.unlock[1]]}` : Object.entries(t.eff).slice(0, 1).map(([k, val]) => TECH_EFF[k](val)).join('');
    const foot = st === 'owned' ? '<span class="own">✔</span>' : st === 'excluded' ? '<span class="dim small">closed</span>' : `${techCostHtml(c, r)}${c.ahead ? `<span class="ah" data-tip="Bought ahead of its time">+${Math.round(aheadPct(c.ahead) * 100)}%</span>` : ''}`;
    tiles += `<button class="tt-node ${st} ${v && v.ok ? 'can' : ''} ${t.unlock ? 'bld' : t.unit ? 'unit' : ''}" style="left:${p.x}px;top:${p.y}px;width:${TT.nodeW}px;height:${TT.nodeH}px;--bc:${B.color}" data-act="tech:${t.id}" data-tipf="tech:${t.id}" ${st === 'owned' || st === 'excluded' ? 'tabindex="-1"' : ''}>
      <span class="ti">${icon(t.icon)}</span><span class="tx"><b>${t.name}</b><small>${sub}</small><span class="tf">${foot}</span></span></button>`;
  }
  h += `<div class="tt-scroll"><div class="tt-tree ${TT.narrow ? 'narrow' : ''}" style="width:${W}px;height:${H}px">${rows}<svg class="tt-svg" width="${W}" height="${H}">${svg}</svg>${tiles}</div></div>`;
  return h;
}
ACT.tech = id => {
  if (!TECH[id] || S.observer) return;
  const st = techState(S.player, id); if (st !== 'open') return;
  const v = canBuyTech(S.player, id); if (!v.ok) { toast(v.why, 'warn'); return; }
  if (buyTech(S.player, id)) { toast(`Adopted: ${TECH[id].name}`, 'good'); renderTech(); }
};
ACT.techTab = k => { UI.techTab = k; renderTech(); };
