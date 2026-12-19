/* ---------- DÉFI DE LA SEMAINE ----------
   Même coureur de départ pour tous les joueurs pendant une semaine (style, nationalité,
   équipe Continentale, objectif, et même création : nom, âge, rivaux, coéquipier), sur
   une carrière express de WEEKLY_SEASONS saisons. Classement dédié par semaine.

   Une seule tentative « officielle » par semaine et par appareil : la première lancée.
   Les suivantes restent jouables pour s'entraîner, mais hors classement. Sans compte
   joueur, c'est contournable (autre navigateur) — l'enjeu est ludique, pas un tournoi. */

let WEEKLY = {attempts:{}};
let WEEKLY_LB_WEEK = null; // semaine affichée dans le classement hebdo

function loadWeekly(){
  try {
    const raw = localStorage.getItem(WEEKLY_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if(parsed && parsed.attempts && typeof parsed.attempts === 'object') WEEKLY = parsed;
  } catch(e){}
}

function saveWeekly(){
  /* On ne garde que les 8 dernières semaines : au-delà, plus rien n'est publiable. */
  const ids = Object.keys(WEEKLY.attempts).sort();
  ids.slice(0, Math.max(0, ids.length - 8)).forEach(id=>{ delete WEEKLY.attempts[id]; });
  try { localStorage.setItem(WEEKLY_KEY, JSON.stringify(WEEKLY)); } catch(e){ SAVE_FAILED = true; }
}

function currentWeeklySetup(){
  return pickWeeklySetup(isoWeekId(new Date()), STYLES, COUNTRIES, TEAMS);
}

function weeklyDaysLeft(){
  const end = weekStartUTC(new Date()).getTime() + 7 * 86400000;
  return Math.max(1, Math.ceil((end - Date.now()) / 86400000));
}

/* "Semaine 51" plutôt que "2026-W51" pour l'affichage. */
function weekLabel(weekId){
  const n = parseInt(String(weekId).split('-W')[1], 10);
  return tf('weekWord','Semaine')+' '+(isNaN(n) ? weekId : n);
}

function renderWeeklyChallenge(){
  loadWeekly();
  const setup = currentWeeklySetup();
  const style = STYLES.find(s=>s.id===setup.styleId);
  const country = COUNTRIES.find(c=>c.code===setup.countryCode);
  const team = TEAMS.find(t=>t.id===setup.teamId);
  const attempt = WEEKLY.attempts[setup.weekId];
  const days = weeklyDaysLeft();
  const lang = SETTINGS.lang === 'en';

  let statusHTML;
  if(!attempt){
    statusHTML = `<p class="small" style="margin:0;">✅ ${tf('weeklyOfficialAvailable',"Ta tentative officielle est disponible : la première carrière lancée cette semaine compte pour le classement.")}</p>`;
  } else if(attempt.finished){
    statusHTML = `<p class="small" style="margin:0;">🏁 ${tf('weeklyOfficialDone','Tentative officielle terminée :')} <strong>${attempt.score} pts</strong>${attempt.objMet?' · 🎯 ✅':''}${attempt.rank?` · #${attempt.rank}`:''}. ${tf('weeklyTrainingNext',"Tu peux rejouer pour t'entraîner (hors classement).")}</p>`;
  } else {
    statusHTML = `<p class="small" style="margin:0;">⏳ ${tf('weeklyOfficialInProgress',"Ta tentative officielle est en cours dans un de tes emplacements. Une nouvelle partie serait hors classement.")}</p>`;
  }

  setHTML(`
    ${heroHTML('🗓️ '+tf('weeklyTitle','Défi de la semaine'), tf('weeklyDesc',"Le même coureur pour tout le monde, une carrière express de ")+WEEKLY_SEASONS+tf('weeklyDescSuffix'," saisons, et un classement remis à zéro chaque lundi."), weekLabel(setup.weekId)+' · '+tf('weeklyEndsIn','se termine dans')+' '+days+' '+tf(days>1?'daysWordP':'dayWord', days>1?'jours':'jour'))}
    <div class="card">
      <h3>${tf('weeklyRider','Ton coureur de la semaine')}</h3>
      <div class="race-item" style="flex-direction:column;gap:6px;align-items:flex-start;cursor:default;">
        <p style="margin:0;"><strong>${style?style.icon:'🎨'} ${tf('challengeStyleLabel','Style :')}</strong> ${style?((lang&&style.nameEN)?style.nameEN:style.name):''}</p>
        <p style="margin:0;"><strong>${country?country.flag:''} ${tf('challengeCountryLabel','Nationalité :')}</strong> ${country?country.name:''}</p>
        <p style="margin:0;"><strong>🏢 ${tf('challengeTeamLabel','Équipe de départ :')}</strong> ${team?team.name:''}</p>
        <p style="margin:0;"><strong>📅 ${tf('weeklyLength','Durée :')}</strong> ${WEEKLY_SEASONS} ${tf('seasonsBareLower','saisons')}</p>
      </div>
    </div>
    <div class="card" style="border:2px solid var(--orange);background:var(--orange-light,#FFF8EE);">
      <h3>🎯 ${tf('challengeObjective','Objectif')} <span class="small">(+${WEEKLY_OBJECTIVE_BONUS} pts)</span></h3>
      <p style="font-size:1.1rem;font-weight:700;color:var(--orange-dark);margin:0;">${challengeObjLabelFor(setup.objId)}</p>
    </div>
    <div class="card">${statusHTML}</div>
    <button class="btn" onclick="startWeeklyChallenge()">${attempt ? tf('weeklyTrainBtn','🔁 Rejouer (entraînement)') : tf('weeklyStartBtn','🚀 Lancer ma tentative officielle')}</button>
    ${leaderboardConfigured() ? `<button class="btn ghost" onclick="WEEKLY_LB_WEEK=null;renderWeeklyLeaderboard()">🏆 ${tf('weeklyLeaderboardBtn','Classement de la semaine')}</button>` : ''}
    <button class="btn ghost" onclick="renderMainMenu()">${tf('back','← Retour')}</button>
  `);
}

function startWeeklyChallenge(){
  loadWeekly();
  const setup = currentWeeklySetup();
  window._pendingChallenge = {
    style: STYLES.find(s=>s.id===setup.styleId),
    country: COUNTRIES.find(c=>c.code===setup.countryCode),
    team: TEAMS.find(t=>t.id===setup.teamId),
    obj: {id: setup.objId},
    weekly: {weekId: setup.weekId, objId: setup.objId, seed: setup.seed, official: !WEEKLY.attempts[setup.weekId]},
  };
  startChallenge();
}

/* Appelé par _launchChallengeInSlot() au vrai lancement (après choix d'emplacement) :
   c'est là que la tentative officielle est consommée, pas au simple affichage du défi. */
function markWeeklyAttemptStarted(weekly){
  if(!weekly || !weekly.official) return;
  loadWeekly();
  if(WEEKLY.attempts[weekly.weekId]) { weekly.official = false; return; }
  WEEKLY.attempts[weekly.weekId] = {startedAt: new Date().toISOString(), finished:false, score:null, objMet:null, submitted:false, rank:null};
  saveWeekly();
}

/* Score de la carrière de la semaine qui vient de s'achever (dernière entrée d'historique). */
function weeklyResultFor(rider){
  const cr = window._creation || {};
  const entry = CAREER_HISTORY[CAREER_HISTORY.length-1];
  const objMet = challengeObjCheck(cr.weekly && cr.weekly.objId, rider);
  const base = entry ? careerScore(entry) : 0;
  return {entry, objMet, base, score: weeklyScore(base, objMet)};
}

function finishWeeklyAttempt(rider){
  const cr = window._creation || {};
  if(!cr.weekly) return;
  const res = weeklyResultFor(rider);
  cr.weekly.score = res.score;
  cr.weekly.objMet = res.objMet;
  if(!cr.weekly.official) return;
  loadWeekly();
  const a = WEEKLY.attempts[cr.weekly.weekId] || (WEEKLY.attempts[cr.weekly.weekId] = {submitted:false, rank:null});
  if(a.finished) return;
  a.finished = true;
  a.score = res.score;
  a.objMet = res.objMet;
  saveWeekly();
  trackEvent('weekly_finish', {week: cr.weekly.weekId, score: res.score});
}

/* Carte affichée en fin de carrière à la place du classement mondial (une carrière de
   5 saisons n'a pas sa place parmi les carrières complètes). */
function weeklyCareerEndCardHTML(){
  const cr = window._creation || {};
  if(!cr.weekly) return '';
  loadWeekly();
  const a = cr.weekly.official ? WEEKLY.attempts[cr.weekly.weekId] : null;
  const score = (a && typeof a.score === 'number') ? a.score : cr.weekly.score;
  const objMet = (a && typeof a.objMet === 'boolean') ? a.objMet : cr.weekly.objMet;
  const status = STATE.weeklyLbStatus || 'idle';
  const canPublish = cr.weekly.official && a && a.finished && !a.submitted && leaderboardConfigured();
  let publishHTML = '';
  if(a && a.submitted){
    publishHTML = `<p class="small" style="font-weight:800;">🏆 ${tf('weeklyPublished','Score publié au classement de la semaine')}${a.rank?` — #${a.rank}`:''}</p>`;
  } else if(canPublish){
    const err = status==='error' ? `<p class="small" style="color:var(--red);">${STATE.weeklyLbError==='closed' ? tf('weeklyErrClosed',"Cette semaine est close : le score ne peut plus être publié.") : STATE.weeklyLbError==='not_ready' ? tf('weeklyErrNotReady',"Le classement de la semaine n'est pas encore ouvert sur le serveur — réessaie plus tard.") : STATE.weeklyLbError==='offline' ? tf('leaderboardErrorOffline',"Échec de l'envoi — vérifie ta connexion internet.") : tf('leaderboardErrorServer',"Échec de l'envoi — le service est indisponible pour le moment, réessaie plus tard.")}</p>` : '';
    publishHTML = `${err}
      <label class="small" for="weekly-pseudo" style="display:block;text-align:left;font-weight:700;margin:6px 0 4px;">${tf('weeklyPseudoLabel','Ton pseudo au classement (tout le monde a le même coureur cette semaine) :')}</label>
      <input id="weekly-pseudo" type="text" maxlength="20" autocomplete="nickname" value="${escapeHtml(SETTINGS.weeklyPseudo||'')}" placeholder="${escapeHtml(STATE.rider.name)}" style="width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1.5px solid var(--border,#ddd);font:inherit;margin-bottom:8px;">
      <button class="btn" ${status==='sending'?'disabled':''} onclick="publishWeeklyScore()">${status==='sending'?tf('sending','Envoi…'):tf('weeklyPublishBtn','📤 Publier au classement de la semaine')}</button>`;
  } else if(!cr.weekly.official){
    publishHTML = `<p class="small">${tf('weeklyTrainingNote',"Partie d'entraînement : hors classement.")}</p>`;
  }
  return `<div class="card center" style="border:2px solid var(--orange);">
    <h3>🗓️ ${tf('weeklyTitle','Défi de la semaine')} — ${weekLabel(cr.weekly.weekId)}</h3>
    <p style="font-size:1.6rem;font-weight:900;margin:4px 0;">${score} pts</p>
    <p class="small" style="margin:0 0 8px;">🎯 ${challengeObjLabelFor(cr.weekly.objId)} : ${objMet ? tf('weeklyObjMet','réussi')+` (+${WEEKLY_OBJECTIVE_BONUS} pts)` : tf('weeklyObjMissed','manqué')}</p>
    ${publishHTML}
    ${leaderboardConfigured() ? `<button class="btn ghost" onclick="WEEKLY_LB_WEEK='${cr.weekly.weekId}';renderWeeklyLeaderboard()">🏆 ${tf('weeklyLeaderboardBtn','Classement de la semaine')}</button>` : ''}
  </div>`;
}

async function publishWeeklyScore(){
  const cr = window._creation || {};
  if(!STATE || !STATE.rider || !cr.weekly) return;
  const res = weeklyResultFor(STATE.rider);
  const e = res.entry;
  if(!e) return;
  const pseudoEl = document.getElementById('weekly-pseudo');
  const pseudo = pseudoEl ? pseudoEl.value.trim().slice(0, 20) : '';
  if(pseudo !== (SETTINGS.weeklyPseudo||'')){ SETTINGS.weeklyPseudo = pseudo; saveSettings(); }
  STATE.weeklyLbStatus = 'sending';
  renderCareerEnd();
  let outcome = {ok:false, error:'server'};
  try {
    const r = await fetch(LEADERBOARD_API_URL + '/weekly/submit', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({
        weekId: cr.weekly.weekId,
        riderName: pseudo || e.name, styleId: e.styleId, countryCode: e.countryCode,
        wins: e.wins, podiums: e.podiums, stageWins: e.stageWins || 0,
        finalReputation: e.finalReputation, seasons: e.seasons, bestRank: e.bestRank,
        objectiveMet: !!res.objMet, score: res.score,
      }),
    });
    if(r.ok){
      const data = await r.json();
      outcome = {ok:true, rank: data.rank || null};
    } else if(r.status === 404){
      outcome = {ok:false, error:'not_ready'};
    } else {
      let code = 'server';
      try { const d = await r.json(); if(d && d.error === 'week_closed') code = 'closed'; } catch(_){}
      outcome = {ok:false, error:code};
    }
  } catch(err){ outcome = {ok:false, error:'offline'}; }
  if(!STATE) return;
  if(outcome.ok){
    loadWeekly();
    const a = WEEKLY.attempts[cr.weekly.weekId];
    if(a){ a.submitted = true; a.rank = outcome.rank; saveWeekly(); }
    STATE.weeklyLbStatus = 'ok';
  } else {
    STATE.weeklyLbStatus = 'error';
    STATE.weeklyLbError = outcome.error;
  }
  renderCareerEnd();
}

/* ---- Classement de la semaine ---- */

function renderWeeklyLeaderboard(){
  const now = new Date();
  const thisWeek = isoWeekId(now), lastWeek = previousWeekId(now);
  const week = WEEKLY_LB_WEEK || thisWeek;
  const inCareer = STATE && STATE.rider && STATE.rider.retired;
  setHTML(`
    ${heroHTML('🏆 '+tf('weeklyLeaderboardTitle','Classement de la semaine'), weekLabel(week))}
    <div class="grid2" style="margin-bottom:10px;">
      <button class="btn ${week===thisWeek?'':'ghost'}" onclick="WEEKLY_LB_WEEK='${thisWeek}';renderWeeklyLeaderboard()">${tf('thisWeek','Cette semaine')}</button>
      <button class="btn ${week===lastWeek?'':'ghost'}" onclick="WEEKLY_LB_WEEK='${lastWeek}';renderWeeklyLeaderboard()">${tf('lastWeek','Semaine dernière')}</button>
    </div>
    <div class="card center" id="weekly-lb-loading"><p>${tf('loading','Chargement…')}</p></div>
    <div id="weekly-lb-rows"></div>
    <button class="btn ghost" onclick="${inCareer?'renderCareerEnd()':'renderWeeklyChallenge()'}">${tf('back','← Retour')}</button>
  `, true);
  loadWeeklyLeaderboard(week);
}

async function loadWeeklyLeaderboard(week){
  let entries = null, error = null;
  try {
    const r = await fetch(LEADERBOARD_API_URL + '/weekly/leaderboard?limit=50&week=' + encodeURIComponent(week));
    if(r.ok){ const d = await r.json(); entries = Array.isArray(d.entries) ? d.entries : []; }
    else error = r.status === 404 ? 'not_ready' : 'server';
  } catch(e){ error = 'offline'; }
  const loadingEl = document.getElementById('weekly-lb-loading');
  const rowsEl = document.getElementById('weekly-lb-rows');
  if(!loadingEl || !rowsEl) return;
  if(entries === null){
    loadingEl.innerHTML = `<p>${error==='offline' ? tf('leaderboardUnavailableOffline','Impossible de contacter le classement — vérifie ta connexion internet.') : error==='not_ready' ? tf('weeklyErrNotReady',"Le classement de la semaine n'est pas encore ouvert sur le serveur — réessaie plus tard.") : tf('leaderboardUnavailable',"Classement indisponible pour le moment.")}</p>`;
    return;
  }
  loadingEl.remove();
  if(entries.length === 0){
    rowsEl.innerHTML = `<p class="small center" style="padding:8px;">${tf('leaderboardEmpty','Aucun score publié pour le moment — sois le premier !')}</p>`;
    return;
  }
  rowsEl.innerHTML = `<div class="card">${entries.map((e,i)=>{
    const country = COUNTRIES.find(c=>c.code===e.country_code);
    return `<div class="race-item" style="cursor:default;">
      <div><strong>#${i+1} ${country?country.flag:''} ${escapeHtml(e.rider_name)}</strong><p class="small" style="margin:2px 0 0;">${e.wins}🏆 · ${e.podiums} ${tf('podiumsP','podiums')}${e.objective_met?' · 🎯 ✅':''}</p></div>
      <span class="pill mono">${e.score} pts</span>
    </div>`;
  }).join('')}</div>`;
}
