# Wyrmcrown — Dominion of the Last Dragons

A grand-strategy game in the spirit of map-painting classics, set in **the Sundered Lands of Aurath**, an original world where only **26 dragons** remain alive. It runs in the browser: plain HTML5 Canvas and JavaScript, no install and no build step.

## Running it

- **Easiest:** double-click `index.html` (Chrome, Edge or Firefox).
- **Or** serve the folder: `python -m http.server 8140 --directory wyrmcrown`, then open http://localhost:8140.

The world is generated deterministically at start-up, which takes about 2 seconds. Fonts load from Google Fonts when you are online and fall back to Georgia when you are not.

**Saving:** there is one save slot of your own (**F5** quick-saves) plus an **autosave** slot, both stored in the browser. The game autosaves every month (every season or year if you prefer, in Settings) and whenever you leave, reload or close the page, so **Continue** on the title screen always picks up where you stopped. Menu → Load lets you pick either slot.

**Observer mode:** on the realm list, **Observe** starts a game in which the AI rules every realm and you only watch; Menu → *Watch as observer* hands your realm to the AI mid-game. The whole map is open (no fog of war) and no dialog asks you anything. You follow one realm at a time: its top bar, panels, outliner and messages. Pick another from the strip at the top of the screen or with *Follow* in Diplomacy; if the realm you follow falls, you move on to the greatest one left. **Take control** puts you on the followed realm's throne at any moment. Observer games save and load like any other.

**Settings** (menu or title screen): interface size (Small to Huge, held back to what the window can show; the map is not affected), autosave frequency, music, and the full list of keys.

## Controls

| Action | Input |
|---|---|
| Select province / army / dragon | Left-click |
| Select several armies and dragons | Left-drag a box; Shift+click adds or removes one |
| March army / fly dragon | Right-click a province (right-click your own army to have a dragon join it); sends everything selected |
| Halt the selected army (or group) | Halt button or **H** |
| Music on / off | ♫ button, bottom left (the score is generated live; it darkens and adds war drums while you are at war) |
| Music settings | **Menu → Music** (or Music on the title screen): volume, mood (follow your wars, always peaceful, always martial), tempo, key, how often the melody plays, hall echo, and each instrument on or off. Kept in this browser |
| Pan / zoom | Right- or middle-drag, WASD or arrow keys / mouse wheel, or hold **Q** / **E**. The map wraps east–west: keep going past one edge and you come back in from the other (the minimap frame splits across both edges) |
| Jump to your capital / centre on the selection | **Home** / **F** |
| Open a panel | **C** Court, **T** Treasury, **I** Investments, **R** Military, **K** Dragons & Riders, **N** Diplomacy, **V** Advances, **G** Missions, **O** Statistics, **B** Chronicle, **F1** How to Rule (press again to close) |
| All keyboard shortcuts | **?** |
| Messages | Hover a message to keep it on screen; click it to open the Chronicle's list of events |
| Raise a whole army | Levy / Field Army / Great Host buttons in a province or the Military panel (regiments train together) |
| See another nation's wars and allies | Diplomacy map mode, then click the nation |
| Best provinces to develop or build in | Investments panel (left bar) |
| Pause / speed | Space / 1–5, + and − |
| Cycle map mode | M |
| Close / deselect / menu | Esc (in a dialog, Esc picks the option marked *Esc*: Resume, Close, Cancel; dialogs that ask for a real decision need a click) |

## The world

- **Geography:** the world is shattered into several continents around a flooded impact crater, the **Ashen Sea**, with a burning island (the Heart of the Maw) at its centre. The continents are Aurath Major, frozen Norrheim, the Eastern Reach, the desert of Azhar and the Jade continent, plus the Smoking Isles, the Pale Isles, the Drowned Isles of Oruun and smaller archipelagos. Armies cross the sea only along dotted **sea lanes** and straits, sailing in transport ships; dragons fly anywhere. The view wraps round east to west: the far east and the far west face each other across a wide stretch of open ocean, which has no sea lane, so armies and dragons still travel the long way.
- **Fog of war:** you see your own and your allies' lands and their borders, the country around your armies, and a wide circle beneath every dragon you command. A dragon aloft is the best scout in the world.
- **Backstory:** the Elder Wyrms "sang" the world. In Year 0, thirteen sorcerers dragged the greatest of them, Vharokhan the World-Coil, out of the sky. His fall broke the single continent into the Sundered Lands and tore open the **Ashen Maw**. His shattered heart became **emberglass**, the source of all magic. Later the Bond between rider and dragon gave rise to the Aurelian Concord, which ruled the whole continent with sixty dragons. The Concord tore itself apart in the **Red Decade** (971–981 AC), when mages broke their oath and learned to kill dragons. The **Wyrmcrown** was lost in the Glassfields. The game begins in 1104 AC, as the Maw starts to glow again. The full chronicle is in-game.
- **22 realms**, each with a distinct identity: the dragon-monarchy Caldria, the mage-ruled Collegium of Orreth, northern Hrothmark, the desert Sun-Throne of Azhadi, the banker-republic Merrowgate, the steppe Horde of Turvhal and its rival the Saryk Khanate, fortress-builders Dunmarrow, the forest Sylvaine, the dragon-church of Sael, the corsairs of the Smoking Isles, the jungle Serpent Court of Ixalmor and the Coatl League, the Marches of Varn, the Sultanate of Zirhan, the dragon-bone halls of Isvald, the Drowned Covenant of Oruun (heirs of the sorcerers who killed the World-Coil) and five smaller realms. Each has its own heraldry, culture, faith, ruler and AI personality.
- **On the map:** every dragon flies with a nameplate bearing its realm's coat of arms, a ring in the realm's colour on the ground beneath it, and its rider's pennant. Wild dragons carry a red "wild" plate. Army standards and plaques show the owner's heraldry.
- **26 named dragons**, each with an age, temperament, colours and history:
  - 12 bonded to riders
  - 5 stored riderless in eyries (including Orreth's chained Nyxara and Merrowgate's caged Aurum)
  - 5 hidden in lairs
  - 4 raiders that periodically burn the countryside, among them Vorthax the Ruin, mount of a dead pretender
  - Morghast, an Elder-blooded sleeper in the Maw, who may wake.

## Core systems

- **Economy:** tax, production and manpower development; trade goods; Crown, Envoy and Sword points; Aether drawn from emberglass; eight building types, four of them with a second level; force limits; debt and bankruptcy.
- **Advances** (**V**): a tree of 71 discoveries in five branches, in the manner of HoI4's research trees but bought at once with EU4-style points:
  - *Statecraft* (Crown): tax, control, building costs, Crown points; Temple and Cathedral, Stone Keep, Bastion and Citadel.
  - *Commerce* (Envoy): production, opinion, less Dread, cheaper claims, Envoy points; Market and Guildhall.
  - *Warcraft* (Sword): morale, damage, fewer casualties, siege speed, force limit, manpower; Barracks and Drill Yard; **better units**: Infantry → Men-at-Arms → Pike Squares → Halberd Guard, Cavalry → Mounted Sergeants → Knights → Lancers of the Crown, Siege Engines → Trebuchets → Emberglass Bombards. Each tier hits harder and costs 10% more to raise. Dragon-bane Ballistae let siege engines shoot at dragons.
  - *Arcana* (Aether): the Arcanum and High Arcanum, emberglass mines, the three levels of ward-spires, ward strength, mage power (Mage Circle → Battle Magi → Stormcallers).
  - *Dragonlore* (half Crown, half Sword): Eyrie and Great Eyrie, chance in the Kindling and to tame, dragon might, healing, training speed, riders' loyalty.
  - Lines show what an advance needs (a dashed line: any one of them). Some come in pairs where taking one closes the other: Centralisation or the Charter of the Estates, Free Trade or Royal Monopolies, Shield and Pike or Shock and Pursuit, the Aegis of the Spires or Dragonbane Lore, Bonds of Blood or the Iron Saddle.
  - Every advance sits in a year from 1104 to 1172. Bought before its year it costs 5% more for every year early (at most +150%).
  - Each realm starts with the advances its old learning gives it. The AI chooses by temperament and saves its points for the next one. Missions that once gave levels of Statecraft, Commerce, Warcraft or Arcana now ask for, or give, advances in that branch.
- **Control and revolts** (replaces cores and integration):
  - Every province has a **Control** score from 0 to 100. Each month it drifts toward a target (by 2–4 points up, 3 down). Hover the value in the province panel to see every part of the target:
    - Down: distance from the capital (up to −25), a foreign culture (−10) or faith (−15), people who still **long for their old realm** (−15 while it lives, −5 once it is gone), war exhaustion and devastation.
    - Up: stability (+6 a point), advances, a temple (+10), walls (+4 a level) or a fortress next door (+5), **troops stationed** there (+15), a crushed revolt (+10 for five years), the decrees below, and **a dragon's shadow**.
  - **Dragons keep order.** A dragon of the realm at rest (in its eyrie, on the ground or with an army) raises control where it is and around it, by its age:

    | Age | Where it rests | One province away | Two away |
    |---|---|---|---|
    | Hatchling | +8 | – | – |
    | Young | +15 | +8 | – |
    | Adult | +25 | +13 | – |
    | Elder | +30 | +15 | +8 |
    | Ancient | +40 | +20 | +10 |

    An unbonded dragon counts 60%. Several dragons do not add up: the strongest one counts. The same shadow also makes control rise faster (a tenth of the bonus, per month) and takes half the bonus off unrest every month. Landing an elder dragon in a freshly conquered province is the quickest way to hold it. The dragon panel shows what each dragon gives.
  - Effects: from 50 control a province yields everything; below that, less (a quarter at 0). Below 40 it raises no troops. Below 35 **unrest** builds up each month (faster when the people long for another realm; an army on the spot breaks it up).
  - When unrest reaches 100% a **revolt** breaks out. The province yields nothing, its rebels grow every month, and its neighbours grow restless. An army or a dragon in the province fights them every day (a dragon wins faster but burns the land).
  - If a revolt is not crushed within **12 months**, the province goes back to the realm its people still call their own (you keep a claim on it). If there is no such realm, the rebels force a **charter** on the crown and stability falls by 1.
  - Three **decrees**, in the province panel and the Court panel's *Restless Provinces* list:
    - **Enforce Rule** (Crown points): +20 control at once and −30 unrest. Once a year per province.
    - **Harsh Measures** (Sword points): +20 control target for two years, −40 unrest, a quarter of any rebels killed; +15 devastation.
    - **Charter of liberties** (free): +20 control target, but the province yields only half. It ends at once a revolt against your rule, but not one fighting for another realm. It cannot be revoked for two years, and revoking it costs 15 control.
  - A conquered province starts at 10 control (50 if it was yours before). After 15 years held at 60+ control, its people count themselves yours.
  - A realm whose people live under someone else has a *Reconquest* casus belli.
  - The **Control & Revolts** map mode (flag button) shows every province from red to green, with revolts in bright red. A revolt shows a banner and its rebel count on the map. The outliner lists your revolts and worst unrest.
  - The AI enforces its rule, imposes harsh measures, grants charters and marches its armies to put down revolts.
- **Military:** Infantry, Cavalry, Siege Engines and **Mage Circles**. Battles are resolved day by day with dice, terrain, morale, retreats, pursuit and stack-wipes.
- **Dragons:**
  - A bonded dragon kills hundreds of soldiers a day and breaks morale.
  - Only enemy dragons (aerial duels), massed mage circles (whose damage grows faster than their numbers) or ward-spires can stop one.
  - Dragons fly over everything, scorch provinces, assault walls and hunt wild dragons. They flee when badly wounded and heal slowly: about 0.9% of their health a day in an eyrie (half that while training), far less elsewhere.
  - **Dragon against dragon:** a dragon driven from the sky by another dragon dies of it about 16% of the time; the victor dies 1.5% of the time. Both are multiplied by the realm's **battle doctrine** (×0.35, ×1 or ×2). Survivors often carry a **wound** (torn wing, shattered talons, scorched throat…) that costs 8–40% of its might, sometimes speed too, and takes 2–9 months to heal, fastest in an eyrie. Drill lowers the risk of death by up to 30%.
  - Stored dragons can be bonded through the **Rite of Kindling** (50 gold). A refused candidate usually walks away scarred; only 5–10% burn, by the dragon's temper. The dragon then will not sit for another rite for 60 days, and never again for the same candidate. Stored dragons can also be *unleashed* unridden, though they may not come back.
  - Wild dragons can be tamed (140 gold), which is easier when they are young or wounded. A failed attempt kills the candidate 50–60% of the time.
  - Riders age and die, and the dragon then needs a new rider. Eggs are rare.
- **Dragons & Riders** (**K**, the dragon in the left bar): a full-screen window with three tabs. *Your Dragons*: a card for every dragon and rider of yours (might, health, wound, drill, training, rider skill and loyalty, favours) and the candidates for the Kindling. *Dragons of Aurath*: every known dragon in the world, the rumoured lairs of unknown wyrms, eggs and the fallen. *Law of the Wing*: the battle doctrine, the three laws, how loyalty works, and the favours. (It replaces the old Wyrm Ledger panel.)
  - **The law of the wing** decides who may face a dragon. *Blood of the Crown*: only the ruler, the heir and royal kin; riders +10 loyalty and half the risk of rebellion. *Right of the Nobility*: royal kin and nobles; +6% in the Kindling. *Any Worthy Soul*: anyone, commoners included; +14% in the Kindling and +8% to tame, but −8 loyalty and 1.7× the risk. Changing it costs 80 Crown points, then not again for ten years. Widening it costs 1 stability and angers noble riders; narrowing it angers the riders it shuts out. Azhadi and Isvald start with royal blood only (Caldria too, once it lifts the Open Kindling); Hrothmark, the steppe hordes, Brinehold and the Coatl League with anyone; the rest with the nobility.
  - **Battle doctrine:** how hard a realm's riders press a fight, for every dragon it owns. *Cautious (Live to Fly Again)*: a dragon breaks off at 55% health, deaths after a lost dragon fight ×0.35, 10% less harm, riders +5 loyalty. *Bold (Win the Day)*, the default: breaks off at 35%, ×1. *To the death (Blood and Fire)*: breaks off at 15%, deaths ×2, 20% more harm, riders −8 loyalty. Over walls, wards and scorched provinces dragons break off 5 points earlier. It can change every 90 days, for free. The AI chooses by its temperament: warlike realms with several dragons lean to the death, peaceful ones or those down to one dragon are cautious.
  - **Burdens of the realm** (statuses; shown in the Court panel, the Law of the Wing tab and on the realm-select screen) are lifted only by the realm's own missions, a stage at a time. Caldria starts with two, to weigh down its five dragons:
    - *The Ember Oath*: **Sworn** — its riders must fight To the death (they swore it, so the doctrine costs no loyalty). Two ways out, and taking one lets the other pass:
      - **Withdrawal**, at a price: *Count the Fallen* (from 1110: stability +1, two of your dragons lost) loosens it to **Loosened** — Bold or To the death, never Cautious. Then *Unsay the Ember Oath: Withdrawal* may be claimed at once: the oath is lifted, the riders are ordered Cautious, and it costs 3 stability and 50 prestige.
      - **Conquest**: *Unsay the Ember Oath: Conquer* (stability +2, every rider at loyalty 80 or more, and every province Orreth, Sylvaine, Hrothmark and Brennmoor — Caldria's own ally — held at the start, 49 in all) lifts it at once, with +30 prestige. It grants no claims.
    - *The Open Kindling*: **Imposed** — the law of the wing must stay Any Worthy Soul (−8 loyalty, 1.7× the risk of a rising). Of the three riders Caldria starts with, Captain Callan Voss is common-born. *The Old Houses Return* (from 1110: stability +2, every rider at loyalty 75 or more, 300 gold, and four riders of royal or noble blood or none of common birth) allows the Right of the Nobility, and gives the 80 Crown to proclaim it. *Blood of the Ember Throne* (from 1120: stability +2, and no rider outside the royal house, or the royal house's riders holding 75% of the might of all Caldria's dragons) lifts it. Marrying riders into the royal house, or a royal rider for old Ghaldrun, are the ways there.
    - The AI follows the same path: it claims the missions when it can (Withdrawal only at peace and stability +1 or better), then narrows its law a step at a time.
  - Five more realms carry burdens of their own, each with a **fork** in its mission tree (marked ⑂: fulfilling one road closes the other, and the closed mission can then be let pass so the tree goes on):
    - **Hrothmark** — *The Allthing's Law*: the High Jarl must ride. A High Jarl who walks costs 1 stability a year, and in the third year the Allthing deposes them for the realm's best rider. At the start (**The Allthing Rules**) a dead High Jarl's successor is elected from the riders, heir or not. The fork: *Chosen by the Jarls* (2 bonded dragons, stability +2, 40 prestige, every rider at loyalty 60) keeps the election for good and blesses it (+20% manpower, +1 Sword a month, riders +10 loyalty); or *Ragna's Saga* (the High Jarl rides, a dragon slain, 50 prestige, stability +2; it costs 1 stability) to **Blood before Votes** (a riding heir inherits), then *The Saga Crown* (ruler and heir both ride, 3 wars won, stability +3, every rider at loyalty 65) to a hereditary throne: +1 Crown a month, +10% taxes and morale, but −2 stability and three provinces revolt. *Hunger of the North*: **Hungry** — five years without a war won for land or gold cost 1 stability and 5 rider loyalty a year; *Hearthfires* and *Brennhal* each ease it a stage, in any order (**Lean**: eight years).
    - **Azhadi** — *The Living Sun*: a battle lost with the Sovereign's dragon in it costs 2 stability and 15 prestige (won: +5 prestige); a Sovereign who walks costs 1 stability a year. The fork over Princess Nadira and Qirra: *Two Suns* (the heir rides, 40 prestige, stability +2) makes her co-sovereign — +10% morale and dragon might, +1 Crown a month, the burden eases to −1 stability and −8 prestige, but her dragon's battles count too, she is ambitious (−15 loyalty) and may plot like any rider; or *The Exile of Qirra* (the heir rides, stability +1) sends her and Qirra to Kesh, which costs a dragon and 15 prestige but gives +2 stability, +15% taxes and +1 Crown a month. Zirhan is taken by *The Sun over Zirhan* (its capital) or joined by *A Wedding in Qadun* (an alliance held 10 years and opinion 150: the Sultanate joins by union: its lands, dragons and riders pass to Azhadi). *The Sunward Peace* lifts the burden.
    - **Turvhal** — *Who Rides the Storm*: **The Horde** — +10% morale and +15% manpower, but a Khagan who walks costs 1 stability a year and, half the time, a clan rides off (a province revolts); in the third year a rider of the horde kills them and takes the seat; every year past the fourth without a war costs 1 stability. The fork: *Felt and Gold* (300 development, 4 markets, stability +1) and *The Khagan's City* (2 great markets, 6 temples, stability +2, five years of peace) settle the horde — no more burden and +20% taxes, +15% cheaper development, +10% cheaper buildings, at the price of 3 stability and two risings; or *Ride Forever* (25 regiments, 3 wars won, 50 prestige) makes it **The Eternal Horde** for good: +20% morale, +25% manpower, +10% damage, and restless after three years of peace. Saryk is taken by *Kara-Tash* or brought home by *The Lost Clans Return* (a new Khagan, an alliance held 10 years, opinion 150: union).
    - **Sylvaine** — *The Pact of the Wood*: no mines or markets in forest or taiga provinces (all of Sylvaine's own lands). The fork: *Wardens of the Wood* (5 temples, five years of peace, stability +2) keeps the pact for good and the wood fights for it (+15% defence, +4 force limit, +10% wards, buildings 15% cheaper); or *The Axe and the Plough* (180 development, stability +1) breaks it: +20% production, development 15% cheaper, −2 stability, every rider −15 loyalty for five years, and Whisperwing is lost: Elinthe will never come to a realm that broke the pact. Elinthe herself flees from anyone who comes armed: she can only be tamed by a realm at peace for five years with three temples.
    - **Ixalmor** — *The Coil Grows Old*: **Ancient** — Xochital may die of great age (about one year in thirty), and however she dies it costs 3 stability, 25 prestige and three provinces in revolt. *The Heir of the Coil* (the heir rides, 2 bonded dragons, stability +2) eases it to −1/−10/one revolt, and *Serpent Brood* (3 dragons, a Great Eyrie) lifts it. The Fenra fork: *The Marsh-Queen's Tithe* (Fenra alive and wild, stability +1) — she spares your lands and hunts the Coatl League instead, but takes a village a year (−1 development) — or *The Marsh-Queen* (kill her). The Coatl fork: *The Tribute of the League* (beat the League in a war; it must still stand) — the League pays you a quarter of its income every month, and rebels when you are busy elsewhere; a war it wins ends the tribute — or *Coatlan Kneels* and *The Whole Delta* (conquest).
    - The AI walks these roads too: it sends a ruler who walks to the Rite of Kindling and to the wild lairs, and a realm whose burden wants a war grows warlike and will march even at −1 or −2 stability. Yearly burdens (walking rulers, hunger, restless hordes) wear stability down to −1 and no lower on their own; lost battles and the Coil's death can go lower. A union can never take a realm ruled by a player.
  - **Loyalty** (0–100, every rider but the ruler) drifts each month toward a target: rank (royal kin +25, noble +5, commoner −10), the law, the battle doctrine, the ruler's diplomacy, whether the ruler rides a dragon too, prestige, stability, war exhaustion, debt, the rider's own nature, and favours. Hover it for the breakdown.
  - **Favours:** a stipend (+12 at once, +10 for three years; once a year), a **fief** (+20 while held; the province yields 30% less but gains 10 control), **Wing-Marshal** (one per realm: +15, and the dragon fights 10% harder), **marriage into the royal house** (the rider becomes royal kin), **kin held at court** (−8 at once, +20 for five years).
  - **Plots:** below 30 loyalty a rider may plot. The first time you are warned and choose: buy them back, arrest them (put to death; three in ten escape and rebel at once), or let it be. A rider who plots again within three years rebels: they fly their dragon to a rival crown with an eyrie, or turn **renegade** and raid your lands from a lair. A fief they held rises in revolt. The ruler and the heir never plot.
  - **Training:** a bonded dragon in an eyrie can do light drills (1.5 gold a month) or hard training (3 gold). It raises the dragon's **drill** (up to +20% might at 100, slowly lost when it rests) and gives the rider experience toward more **skill** (up to 6). Two dragons training in the same eyrie spar: 1.8× the progress. Accidents happen (2% a month light, 6% hard, +1.5% when sparring): the dragon is hurt or wounded, or the rider falls and is laid up for months; in hard training a fall can kill.
  - The AI keeps its riders loyal with the same favours, and trains its dragons in peacetime.
- **Statistics** (**O**, the trophy in the left bar): every realm ranked by income, balance, development, provinces, army size, army strength and dragons, with your rank in each. Click a column to sort by it.
- **The Bastion and Ward fort system:**
  - **Walls** (Palisade → Citadel) stop armies. At level 2 and above they project a **Zone of Control**: an enemy cannot march between two provinces adjacent to the fort without taking it first.
  - **Ward-spires** stop dragons. They negate up to 85% of dragonfire and wound any dragon that fights, burns or besieges there. A Greater Spire shelters every neighbouring province.
  - A realm needs both kinds of defence.
- **Diplomacy:** opinion with itemised reasons, alliances and calls to arms, military access, fabricated claims, casus belli, war score, peace negotiation, truces, **Dread** and AI coalitions.
- **AI:** realms build, recruit (raising mages against dragon threats), bond and tame dragons, form alliances, declare wars, fight sieges and battles, send dragons against poorly-warded armies, and negotiate peace.
  - At war, AI armies besiege what they march into and break off a siege only for a fight close at hand; they chase real armies and raiders on their own soil, not every levy that wanders past; fresh levies march to join the main host instead of wandering alone.
  - A winning realm fights on for land rather than settling early for gold: while it has an army in the field, its own lands are free and the war is under two and a half years old, it makes (and accepts) peace only once its occupations are worth most of its war score.
- **Events and victory:** more than 20 events with illustrated, animated vignettes, plus world events. Dig up the **Wyrmcrown** in the Glassfields, then hold a third of Aurath's development with three bonded dragons to proclaim the **Concord Reborn**. Otherwise the chronicle ends in 1204 AC.

## Missions and the story of the age

- **Mission trees** (**G**, or the scroll in the left bar):
  - The 17 major realms each have their own tree of 10 to 16 missions, with a plot written around that realm: Caldria's road from the Ember Throne back to the Concord, Orreth's dragon-slaying magisters and their chained Nyxara, Oruun's Second Binding, Isvald's egg, the Coatl League's revolt against Ixalmor, and so on.
  - The five smaller realms (Brennmoor, Lanthorn, Kesh, Odrin, Ambervale) share a shorter generic tree of 12 missions, tailored to each one's patron and rival.
  - Each mission has goals (development, buildings, advances, alliances, provinces to take, dragons to tame, slay or ride) and a reward worth working for, in the manner of EU4 missions and HoI4 focuses:
    - **Lasting effects, for good**: +10–30% taxes, production or manpower, army morale, battle damage, dragon might, ward strength; extra Crown, Envoy and Sword points every month; cheaper buildings, development and advances; a higher force limit. The crowning mission of each tree grants a large bundle of them.
    - **Development** in your best provinces, or in lands you have just conquered; **pacification** of conquered lands (control 100, and their people count themselves yours, so they will not revolt to go back); free buildings in several provinces; free levels of an advance.
    - Gold measured in **months or years of income**, so it keeps its worth as the realm grows; points, prestige and stability; named armies raised free; gifted riders; dragon eggs; hidden lairs revealed.
  - **Claims come with conquest missions**: as soon as a mission asking you to take a city or a realm's old lands opens, you gain claims on them, so you have a reason for the war it asks for.
  - The Missions window fills the screen and shows the whole tree at once, in large type (titles 14–16 px). When the cards are tall enough (about 1600 × 900 and up), every card also lists its main rewards (lasting effects first, ⚔ for claims); hover a card for the full reward, or click it for the goals, the reward and what it opens next.
  - A mission unlocks when the ones above it are fulfilled. You are told when one is ready (click the message to jump to it), and the left bar shows how many are waiting. Some missions can be lost: if another realm finds the Wyrmcrown first, or a dragon you meant to ride is killed, you can let that mission pass and carry on down the tree.
  - The AI pursues its own tree and gets the same rewards, claims included, and the Chronicle reports when a realm fulfils its great ambition.
- **The story of the age** unfolds whoever you play, and each chapter asks for a decision:
  - 1105, the emberglass sings: three years of extra aether for those who hold it.
  - 1106, every rider in Aurath dreams of the Sleeper in the Maw.
  - 1107, the Drowned Covenant of Oruun begins the **Second Binding**. The rite advances while Oruun holds Oruun-Below and has aether to feed it. If it is finished, every dragon in Aurath is struck down and dragons fly weaker for five years. Taking Oruun-Below breaks it, and rewards whoever does.
  - If Morghast wakes, a **Council** is called and the dragon-realms swear the **Pact of Wings**, with a bounty for whoever slays it. The Sleeper's death dims the Maw and leaves its slayer an Elder egg. If it is still alive after ten years, its ash ruins the lands around the Maw every summer.
  - 1112, whispers of the Wyrmcrown set the great dragon-lords against the holder of the Glassfields.
  - 1129, 1154 and 1179, the **dragon census**: when few dragons are left, they accept riders more readily; when there are many, the eyries find eggs.
  - Follow it all in **The Chronicle → This Age**: the state of the Sleeper, the Binding (with its progress), the Wyrmcrown, and every chapter so far.

## Code layout (`js/`)

| File | Contents |
|---|---|
| `data.js` | Lore, realms, dragons, cultures, rule tables |
| `mapgen.js` | Deterministic world generation (landmass, rivers, Voronoi-like provinces, vector borders). The lands are designed on a 3600-wide sheet and placed in a 4200-wide world with open ocean (`MAP_PAD`) on both sides; noise is read in design coordinates, so changing the padding moves the lands without changing a single province |
| `render.js` | Painted terrain bake, map modes, sprites, particles, clouds |
| `terrainhd.js` | Detailed terrain from mid zoom inwards: the visible area is repainted in cached tiles at two levels of detail (about 1.3 and 2.8 px per unit), repainted in the background when the season or a province changes, with textured ground, fields, crisp rivers and shores, and dense forests. Its mountain painter (also used for the zoomed-out map) draws jagged summits with sunlit and shadowed faces, gullies, snowlines that follow altitude and climate, and a treeline of conifers |
| `world.js` | The living map: roads and bridges between provinces, towns that grow with development (with walls once fortified), the seasons (winter snow, spring blossom, ripening fields, autumn woods), scorched land after war and dragonfire, moving waves and surf |
| `music.js` | Live-generated score (Web Audio) |
| `state.js` | New-game setup and shared queries |
| `economy.js`, `military.js`, `dragons.js`, `diplomacy.js`, `ai.js`, `events.js` | Simulation |
| `control.js` | Province control: the target and its breakdown, monthly drift, unrest, revolts and how they end, the crown's decrees, the AI's handling of all this, and migration of saves made before it |
| `ui.js`, `panels.js`, `icons.js`, `heraldry.js`, `input.js`, `main.js` | Interface and main loop |
| `prefs.js` | Settings (interface size, autosave), save slots and autosave, keyboard shortcuts |
| `tech.js` | The tree of advances: its branches and nodes, effects (through `rmod`), building unlocks, unit tiers, costs, the AI's choices and the Advances window |
| `riders.js` | The law of the wing, riders' loyalty, favours, plots and rebellions, training, dragon wounds and the aftermath of fights between dragons, and the Dragonriders window |
| `stats.js` | The Statistics window |
| `observer.js` | Observer mode: following a realm, taking control, the observer strip, and the guard that refuses orders while you watch |
| `missions.js` | Mission trees (personal trees for the major realms, a generic tree for the smaller ones), their goals, rewards and lasting effects, the Missions window, the story of the age and the Chronicle's *This Age* tab |

Tip: **Tab** / **Shift+Tab** cycles through your armies and dragons.
