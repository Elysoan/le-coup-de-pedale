function renderCurrentEvent(){
  if(STATE) STATE._screen='currentevent';
  if(STATE.runRaceIdx >= STATE.runQueue.length){ finishSeason(); return; }
  const race = STATE.runQueue[STATE.runRaceIdx];
  const event = race.events[STATE.runEventIdx];
  if(!event._wackyRolled){
    event._wackyRolled = true;
    if(Math.random() < 0.2){
      const label = WACKY_CHOICE_LABELS[Math.floor(Math.random()*WACKY_CHOICE_LABELS.length)];
      event.choices = event.choices.concat([{label, risk:'loufoque', tilt:[]}]);
    }
  }
  if(!event._weather){
    event._weather = rollWeather(race.month, race.flag==='🇦🇺').id;
  }
  const weather = WEATHER_TYPES.find(w=>w.id===event._weather);
  const form = riderFormStatus(STATE.rider);
  const isHomeRace = race.flag && race.flag === COUNTRIES.find(c=>c.code===STATE.rider.countryCode)?.flag;
  const isSignatureRace = STATE.rider.signatureRaceId && STATE.rider.signatureRaceId === race.id;
  /* Indicateur stat↔phase : montre au joueur si ses stats sont adaptées à cet event */
  const _statAvgForEvent = statFocusAverage(STATE.rider, event.focus);
  const _statIndicator = (() => {
    const lang = SETTINGS.lang === 'en';
    const v = Math.round(_statAvgForEvent);
    if(_statAvgForEvent >= 70) return {icon:'💪', color:'var(--green-dark)', label: lang ? `Terrain that suits you (${v})` : `Terrain favorable (${v})`};
    if(_statAvgForEvent >= 50) return {icon:'⚡', color:'var(--text-soft)', label: lang ? `You can hold your own here (${v})` : `Tu peux t'y accrocher (${v})`};
    return {icon:'😬', color:'var(--red)', label: lang ? `This phase doesn't play to your strengths (${v})` : `Cette phase ne joue pas en ta faveur (${v})`};
  })();
  /* Mini-résultat de la phase précédente sur courses multi-étapes */
  const _lpr = STATE._lastPhaseResult;
  STATE._lastPhaseResult = null;
  const _tierColor = {victoire:'var(--green-dark)', podium:'var(--green-dark)', top10:'var(--blue)', peloton:'var(--text-soft)', jourssans:'var(--red)', abandon:'var(--red)'};
  const _tierIcon  = {victoire:'🏆', podium:'🥈', top10:'👍', peloton:'🚴', jourssans:'😓', abandon:'❌'};
  const _lang = SETTINGS.lang === 'en';
  const lastPhaseHTML = _lpr ? `<div style="background:${_lpr.tier==='victoire'||_lpr.tier==='podium'?'var(--green-light)':_lpr.tier==='abandon'||_lpr.tier==='jourssans'?'var(--red-light)':'var(--surface-alt)'};border:2px solid ${_tierColor[_lpr.tier]||'var(--line)'};border-radius:10px;padding:8px 12px;margin-bottom:8px;display:flex;align-items:center;gap:10px;">
    <span style="font-size:1.4em;line-height:1;">${_tierIcon[_lpr.tier]||'📋'}</span>
    <div>
      <p class="small" style="margin:0;font-weight:700;color:${_tierColor[_lpr.tier]||'var(--text)'};">${tierNarrative(_lpr.tier)}</p>
      <p class="small" style="margin:0;color:var(--text-soft);">${_lang?'Result of the previous phase':'Résultat de la phase précédente'}</p>
    </div>
  </div>` : '';
  /* Profil de l'étape : calculé une fois par évènement puis mémorisé (sauvegardé avec la
     course), comme la météo. Une phase d'ouverture (bonus) montre le profil de l'étape
     qu'elle précède, coureur placé en début de parcours. */
  const _profileEvent = event._isBonus ? (race.events.slice(STATE.runEventIdx+1).find(e=>!e._isBonus) || event) : event;
  if(!_profileEvent._profileId){
    _profileEvent._profileId = stageProfileFor(`${_profileEvent.title} ${_profileEvent.desc}`, _profileEvent.focus, `${race.id}|${_profileEvent.title}`).id;
  }
  const profile = stageProfileById(_profileEvent._profileId) || STAGE_PROFILES[0];
  const bonusOrdinal = race.events.slice(0, STATE.runEventIdx).filter(e=>e._isBonus).length;
  const progress = stageProfileProgress(profile, !!event._isBonus, bonusOrdinal);
  const pLabel = stageProfileLabel(profile, SETTINGS.lang);
  const _illus = terrainIllusURL(profile.type);
  const profileSVG = stageProfileSVG(profile, progress, {label: `${tf('stageProfileWord','Profil')} : ${pLabel.type} — ${pLabel.name}`});

  const r = STATE.rider;
  const country = COUNTRIES.find(c=>c.code===r.countryCode);
  const style = STYLES.find(s=>s.id===r.styleId);
  const fat = Math.round(r.fatigue);
  if(RACE_RIDER_OPEN === null) RACE_RIDER_OPEN = r.fatigue > 55; // fatigue élevée : fiche ouverte (alerte, annulation gratuite)
  RACE_PICK = null;

  const stageCounter = (() => {
    if(race.type==='grandtour'){
      if(event._isBonus) return tf('racePhase','Phase de course');
      const weekNum = race.events.slice(0, STATE.runEventIdx+1).filter(e=>!e._isBonus).length;
      const weekTotal = race.sampleWeeks || (race._baseEventCount||race.events.length);
      return `${tf('weekCounter','Semaine')} ${weekNum}/${weekTotal}`;
    }
    // Courses multi-jours : répartition linéaire des évènements sur les jours réels
    const totalDays = race.days || 1;
    if(totalDays > 1){
      const dayNum = Math.max(1, Math.round((STATE.runEventIdx + 0.5) / race.events.length * totalDays));
      return `${tf('dayCounter','Jour')} ${dayNum}/${totalDays}`;
    }
    return '';
  })();
  const metaBits = [stageCounter, MONTHS[race.month], `${weather.icon} ${weather.label}`].filter(Boolean).join(' · ');
  const phaseNum = `${String(STATE.runEventIdx+1).padStart(2,'0')}/${String(race.events.length).padStart(2,'0')}`;
  const riskLevel = {sur:1, equilibre:2, audacieux:3, loufoque:4};
  const chips = [
    isHomeRace ? `<span class="rb-chip good">📣 ${tf('homeCrowdChip','Public à domicile')}</span>` : '',
    isSignatureRace ? `<span class="rb-chip love">❤️ ${tf('signatureRaceChip','Ta course de cœur')}</span>` : '',
    event._isRivalEvent ? `<span class="rb-chip rival">🥊 ${tf('rivalPresentNote','Duel en cours !')}</span>` : '',
    `<span class="rb-chip ${_statAvgForEvent>=70?'good':_statAvgForEvent>=50?'':'bad'}">${_statIndicator.icon} ${_statIndicator.label}</span>`,
  ].join('');

  setHTML(`
    <section class="rb-live${_illus?' has-illus':''}"${_illus?` style="--rb-img:url(${_illus})"`:''} aria-label="${tf('raceLiveLabel','Course en direct')}">
      <div class="rb-rider">
        <span aria-hidden="true">${country?country.flag:''}</span>
        <span class="rb-rider-name">${r.name}</span>
        <span class="rb-rider-meta">${style?style.name:''} · ${r.age} ${tf('yo','ans')}</span>
        <span class="rb-rider-stats">${form.icon} ${form.label} · ${tf('fatigueWord','Fatigue')} <b class="${fat>55?'is-high':''}">${fat}</b></span>
        <button class="rb-rider-toggle" onclick="toggleRaceRiderCard()" aria-expanded="${RACE_RIDER_OPEN?'true':'false'}">${tf('riderSheet','Fiche')} ${RACE_RIDER_OPEN?'▴':'▾'}</button>
      </div>
      <div class="rb-meta mono"><span class="rb-live-pill">${tf('liveWord','EN DIRECT')}</span><span>${metaBits}</span></div>
      <h2 class="rb-title">${race.flag?race.flag+' ':''}${race.name}</h2>
      <div class="rb-profile">${profileSVG}</div>
      <div class="rb-legend mono"><span>${tf('stageProfileWord','Profil')} · <strong>${pLabel.type}</strong></span><span>${pLabel.name}</span></div>
    </section>
    ${RACE_RIDER_OPEN ? riderHeaderHTML() : ''}
    ${lastPhaseHTML}
    <div class="card">
      <p class="rb-kicker mono"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>${race.events.length>1 ? phaseNum+' — ' : ''}${event.title}</p>
      <p class="rb-quote">« ${event.desc} »</p>
      <div class="rb-chips">${chips}</div>
      ${tipBox('risk-levels', "Chaque choix a un niveau de risque : les options prudentes sont plus régulières mais rapportent moins, les audacieuses peuvent rapporter gros ou se retourner contre toi. Surveille aussi l'avertissement ⚠️ de risque de chute.", tf('tipRiskLevels'))}
      <div class="rb-choices" role="group" aria-label="${tf('yourChoice','Ton choix')}">
        ${event.choices.map((c,i)=>{
          const crashPct = Math.round(crashChanceFor(STATE.rider, race, c, event._weather)*100);
          const lvl = riskLevel[c.risk] || 2;
          return `<button class="rb-choice rb-${c.risk}" data-i="${i}" aria-pressed="false" onclick="selectRaceChoice(${i})">
            <span class="rb-choice-top"><span class="rb-num mono">${String(i+1).padStart(2,'0')}</span><span class="rb-risk mono">${RISK_LABEL[c.risk]}</span></span>
            <span class="rb-choice-label">${c.label}</span>
            <span class="rb-choice-foot"><span class="rb-bars" aria-hidden="true">${[1,2,3,4].map(k=>`<span class="${k<=lvl?'on':''}"></span>`).join('')}</span>${crashPct>=6 ? `<span class="rb-crash">⚠️ ${crashPct}% ${tf('crashRiskWord','chute')}</span>` : ''}</span>
          </button>`;
        }).join('')}
      </div>
      <button id="rb-cta" class="btn rb-cta" disabled onclick="confirmRaceChoice()">${tf('pickAnOption','Choisis une option')}</button>
    </div>
  `, true);
}

/* Sélection puis validation : un toucher choisit (rien n'est joué), le bouton valide.
   Évite qu'un toucher accidentel engage une option risquée. */
let RACE_PICK = null;
let RACE_RIDER_OPEN = null;
function selectRaceChoice(i){
  RACE_PICK = i;
  document.querySelectorAll('.rb-choice').forEach(el=>{
    const on = +el.dataset.i === i;
    el.classList.toggle('is-picked', on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const cta = document.getElementById('rb-cta');
  if(cta){
    cta.disabled = false;
    cta.textContent = `${tf('confirmOption','Valider l’option')} ${String(i+1).padStart(2,'0')}`;
  }
}
function confirmRaceChoice(){
  if(RACE_PICK === null) return;
  const i = RACE_PICK;
  RACE_PICK = null;
  chooseOption(i);
}
function toggleRaceRiderCard(){
  RACE_RIDER_OPEN = !RACE_RIDER_OPEN;
  renderCurrentEvent();
}

function chooseOption(i){
  const race = STATE.runQueue[STATE.runRaceIdx];
  const event = race.events[STATE.runEventIdx];
  const choice = event.choices[i];
  const weatherId = event._weather;

  if(Math.random() < crashChanceFor(STATE.rider, race, choice, weatherId)){
    handleInjury('chute', race, {
      title:event.title, choiceLabel:choice.label+' — chute en course',
      risk:choice.risk, tier:'abandon', perf:0, trained:null
    });
    return;
  }

  const isHomeRace = race.flag && race.flag === COUNTRIES.find(c=>c.code===STATE.rider.countryCode)?.flag;
  const isSignatureRace = STATE.rider.signatureRaceId && STATE.rider.signatureRaceId === race.id;
  const result = resolveEvent(STATE.rider, event, choice, weatherId, race.prestige, race.type==='grandtour', isHomeRace, isSignatureRace, race.type);
  applyFatigue(STATE.rider, race, choice, weatherId);
  STATE.runRaceAccum.push({title:event.title, choiceLabel:choice.label, risk:choice.risk, tier:result.tier, perf:result.perf, trained:result.trained, detrained:result.detrained, isRivalEvent:!!event._isRivalEvent, rivalName:event._rivalName||null, isBonus:!!event._isBonus, focus:event.focus||null});
  STATE.runEventIdx++;
  /* Sur une course à plusieurs semaines (grand tour), abandonner une semaine met fin à
     toute la course : impossible de repartir la semaine suivante, comme dans la réalité. */
  const doFinalize = (result.tier==='abandon' || STATE.runEventIdx >= race.events.length);

  /* Feedback narratif immédiat après un event rival */
  if(event._isRivalEvent){
    /* Le rival crédité du duel doit être celui réellement nommé dans l'event (event._rivalName),
       pas un tirage indépendant — sinon avec plusieurs rivaux présents dans la même course, le
       nom affiché dans le récit pourrait ne pas correspondre au rival dont la force détermine
       le seuil de victoire, ni à celui crédité plus tard dans checkRivalAppearance(). */
    const presentRivals = (STATE.rivals||[]).filter(rv=>(rv.raceIds||[]).includes(race.id));
    const rival = presentRivals.find(rv=>rv.name===event._rivalName) || presentRivals[0] || {name:'ton rival', strength:50};
    const isGood = result.perf >= rivalDuelThreshold(rival.strength);
    STATE._pendingRivalDuelFeedback = {
      good: isGood,
      risk: choice.risk,
      rivalName: rival.name,
      choiceLabel: choice.label,
      tier: result.tier,
      perf: result.perf,
      hasNextEvent: !doFinalize,
    };
    STATE._rivalDuelNext = {doFinalize};
    renderRivalDuelFeedback();
    return;
  }

  /* Sur les courses à étapes (multi-events non-rival), mémoriser le résultat
     de la phase pour l'afficher en contexte sur l'écran suivant */
  const isMultiEvent = race.events && race.events.filter(e=>!e._isBonus).length > 1;
  if(isMultiEvent && !doFinalize){
    STATE._lastPhaseResult = {tier: result.tier, perf: result.perf, eventTitle: event.title};
  } else {
    STATE._lastPhaseResult = null;
  }

  if(doFinalize){ finalizeRace(); }
  else { renderCurrentEvent(); }
}

