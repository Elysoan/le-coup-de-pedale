function t(key){
  const lang = SETTINGS.lang || 'fr';
  if(lang==='en' && I18N.en[key] !== undefined) return I18N.en[key];
  return null; // signale a l'appelant de retomber sur le texte francais en dur
}
/* Petit raccourci pour les endroits ou on veut : traduction si dispo, sinon la valeur
   française déjà écrite en dur passée en 2e argument. */
function tf(key, frText){
  const v = t(key);
  return v===null ? frText : v;
}
function setLang(lang){
  SETTINGS.lang = lang;
  applySettings();
  saveSettings();
  if(STATE && STATE.rider){ rerenderCurrentScreenForLang(); } else { renderMainMenu(); }
}
/* Depuis l'écran Réglages (accessible avec ou sans carrière en cours, contrairement à
   setLang() ci-dessus qui suppose venir du menu principal ou d'un écran de run
   suivi) : on reste simplement sur Réglages plutôt que de sauter ailleurs. */
function setLangFromSettings(lang){
  SETTINGS.lang = lang;
  applySettings();
  saveSettings();
  renderSettingsScreen(true);
}
/* Redessine l'écran courant après un changement de langue en cours de partie, sur le
   même principe que resumeSlot (dispatch par nom d'écran). */
function rerenderCurrentScreenForLang(){
  const screen = STATE._screen;
  if(screen==='seasonsetup') renderSeasonSetupScreen();
  else if(screen==='mentoroffer') renderMentorOffer();
  else if(screen==='convalescence' && STATE.runQueue && STATE.runQueue[STATE.runRaceIdx]) renderConvalescenceScreen(STATE.runQueue[STATE.runRaceIdx]);
  else if(screen==='calendar') renderCalendarScreen();
  else if(screen==='rolechoice' && STATE.runQueue && STATE.runQueue[STATE.runRaceIdx]) renderRoleChoice(STATE.runQueue[STATE.runRaceIdx]);
  else if(screen==='nextracebchoice') beginRaceOrFinish();
  else if(screen==='currentevent' && STATE.runQueue && STATE.runQueue[STATE.runRaceIdx]) renderCurrentEvent();
  else if(screen==='styleconfirm') renderStyleConfirmEvent(detectRiderProfile(STATE.rider)||STATE.rider.styleId);
  else if(screen==='trajectorychoice') renderTrajectoryChoice();
  else if(screen==='worldevents') renderWorldEventsScreen();
  else if(screen==='pivotevent' && STATE._pendingPivot) renderPivotEvent(STATE._pendingPivot);
  else if(screen==='seasonrecap' && STATE.seasonRecapData) renderSeasonRecap();
  else if(screen==='contractscreen') renderContractScreen();
  else if(screen==='personalevent' && STATE.pendingPersonalEvent) renderPersonalEvent();
  else if(screen==='cancelrace') renderCancelRaceScreen();
  else if(continueFromTransientScreen(screen)) return;
  else if(STATE.runQueue && STATE.runQueue.length) renderCalendarScreen();
  else renderSeasonSetupScreen();
}

/* Écrans transitoires (résultat de course, retour de duel, résultat d'évènement
   personnel, interview) : leurs données d'affichage sont consommées au premier rendu, on
   ne peut donc pas toujours les redessiner. Sans cas dédié, un retour depuis Réglages ou
   Journal — ou une reprise de partie après rechargement — retombait sur le calendrier en
   pleine saison : le reconfirmer relançait la saison depuis la première course (index
   remis à 0), et les résultats déjà obtenus s'accumulaient en double dans le palmarès.
   On enchaîne donc directement sur l'action « Continuer » de l'écran concerné.
   Renvoie true si l'écran a été pris en charge. */
function continueFromTransientScreen(screen){
  if(!STATE || !STATE.rider) return false;
  if(screen==='raceresult'){
    if(STATE.injuryEndNote) goCareerEnd('injury');
    else nextAfterRaceResult();
    return true;
  }
  if(screen==='rivalduel'){ proceedAfterRivalDuel(); return true; }
  if(screen==='personaleventresult'){
    if(STATE.pendingPersonalEventResult) renderPersonalEventResult();
    else proceedAfterPersonalEvent();
    return true;
  }
  if(screen==='interview'){ renderInterviewScreen(); return true; }
  /* Course en cours introuvable (index désynchronisé) : on reprend le fil de la saison
     (course suivante ou fin de saison) plutôt que de rouvrir le calendrier. */
  if(screen==='currentevent' || screen==='rolechoice' || screen==='convalescence'){ beginRaceOrFinish(); return true; }
  if(screen==='interviewreaction'){ renderInterviewReactionScreen(); return true; }
  return false;
}
/* Mémorise l'écran de jeu à retrouver au retour de Réglages/Journal — sauf si l'écran
   courant est lui-même l'un de ces écrans de consultation (Réglages ouvert depuis le
   Journal, ou Réglages depuis Réglages) : on écrasait sinon le vrai écran de jeu par
   « careerjournal »/« settings », que le retour ne sait pas redessiner (chute sur le
   calendrier en pleine saison, puis saison relancée depuis la première course). */
/* « cancelrace » (gestion du calendrier en pleine saison) se comporte comme ces écrans :
   ouvert par-dessus l'écran de jeu, il doit y ramener — son ancien retour vers le
   calendrier permettait lui aussi de relancer la saison depuis la première course. */
const NAV_OVERLAY_SCREENS = ['settings', 'careerjournal', 'seasonhistory', 'racealmanac', 'sharecard', 'globalleaderboard', 'cancelrace'];
function rememberNavReturn(){
  if(!STATE) return;
  if(!NAV_OVERLAY_SCREENS.includes(STATE._screen)) STATE._navReturnScreen = STATE._screen;
}
/* Réglages/Journal ouverts en cours de run (via NAV_RETURN_TO='inrun') ne touchent
   jamais STATE._screen tant qu'ils sont affichés — sinon le "retour" perdrait la trace
   du véritable écran de jeu sous-jacent. STATE._navReturnScreen capture ce nom d'écran
   juste avant l'ouverture ; ce helper le restaure avant de redessiner. */
function restoreNavReturnScreen(){
  if(STATE && STATE._navReturnScreen) STATE._screen = STATE._navReturnScreen;
  rerenderCurrentScreenForLang();
}
