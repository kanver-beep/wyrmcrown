'use strict';
/* =====================================================================
   WYRMCROWN — boot & main loop
   ===================================================================== */

UI.screen = 'loading';

async function boot() {
  initRenderer($('#map'));
  const prog = (msg, f) => { $('#load-msg').textContent = msg + '…'; $('#load-bar').style.width = Math.round(f * 100) + '%'; };
  prog('Kindling the embers', 0.01);
  try { await Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* fonts optional */ }
  await tick();
  await generateWorld(prog);
  await bakeTerrain(prog);
  prog('Waking the dragons', 1);
  await tick();
  initUI(); initInput();
  $('#panel').addEventListener('mouseenter', () => { UI.overPanel = true; });
  $('#panel').addEventListener('mouseleave', () => { UI.overPanel = false; });
  $('#loading').style.transition = 'opacity .8s'; $('#loading').style.opacity = '0';
  setTimeout(() => $('#loading').classList.add('hidden'), 800);
  showTitle();
  requestAnimationFrame(frame);
}

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000)); lastT = now;
  if ((UI.screen === 'game' || UI.screen === 'select') && S) {
    if (UI.screen === 'game' && !S.paused && !UI.modalOpen) {
      S.dayAcc += dt * SPEEDS[S.speed];
      let n = 0;
      while (S.dayAcc >= 1 && n < 4) { S.dayAcc -= 1; dailyTick(); n++; }
      if (S.dayAcc > 1.5) S.dayAcc = 0.99;
    }
    R.dayFrac = clamp(S.dayAcc || 0, 0, 1);
    updateCamera(dt);
    try { renderFrame(dt); } catch (e) { console.error('render', e); }
    if (UI.screen === 'game') {
      drawMinimap();
      refreshUI(false);
      mapTipTick();
      if (UI.panel && !UI.overPanel && now - (UI.lastPanel || 0) > 1500) renderPanel();
      const th = $('#target-hint');
      if (UI.targeting) { th.classList.remove('hidden'); th.textContent = 'Right-click an enemy province to unleash the dragon · Esc to cancel'; } else th.classList.add('hidden');
    }
  }
  requestAnimationFrame(frame);
}

function dailyTick() {
  try {
    S.day++;
    const dt = dayToDate(S.day);
    dailyMilitary();
    dailyRevolts();
    dailyDragons();
    updateVision();
    dailyBuilds();
    aiTick();
    if (dt.d === 1) monthlyTick();
    if (dt.d === 1 && dt.m === 0) yearlyTick();
  } catch (e) { console.error('dailyTick', e); }
}
function monthlyTick() {
  monthlyEconomy(); monthlyControl(); monthlyMilitary(); monthlyDiplomacy(); monthlyEvents();
  try { monthlyStory(); monthlyMissions(); } catch (e) { console.error('missions', e); }
  try { monthlyRiders(); } catch (e) { console.error('riders', e); }
  try { monthlyStatuses(); } catch (e) { console.error('statuses', e); }
  checkVictoryAI(); autosaveTick();
  UI.panelDirty = true; R.polDirty = R.polDirty || R.mode === 'development' || R.mode === 'diplomacy' || R.mode === 'dragons' || R.mode === 'control';
}
function yearlyTick() { yearlyDragons(); yearlyCharacters(); }

window.addEventListener('error', e => console.error('Uncaught', e.message, e.filename, e.lineno));
boot();
