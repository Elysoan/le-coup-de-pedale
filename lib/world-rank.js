/* Un numéro 1 mondial sans la moindre victoire marquante n'existe pas dans la réalité —
   même une accumulation de podiums/top10 sur des dizaines de courses ne suffit jamais à
   elle seule à atteindre le sommet. Ce plancher empêche le classement de descendre
   au-delà d'un certain seuil tant qu'aucune victoire suffisamment prestigieuse n'a été
   décrochée, quel que soit le nombre de bons résultats accumulés par ailleurs. */
function worldRankFloor(rider){
  const wins = (rider.palmares || []).filter(p=>p.tier==='victoire');
  if(wins.length===0) return 15;
  const bestPrestige = Math.max(...wins.map(w=>w.prestige || 1));
  if(bestPrestige>=5) return 1;
  if(bestPrestige===4) return 2;
  if(bestPrestige===3) return 4;
  if(bestPrestige===2) return 7;
  return 10; // uniquement des victoires sur de petites courses (prestige 1)
}

/* Plancher symétrique côté chute : un coureur qui a déjà décroché une victoire
   suffisamment prestigieuse ne devrait pas pouvoir s'effondrer jusqu'au fin fond du
   classement après une mauvaise série — sans ça, le mot "plancher" ne protège que la
   montée et jamais la chute, ce qui n'a pas de sens pour un palmarès déjà acquis. */
function worldRankCeiling(rider){
  const wins = (rider.palmares || []).filter(p=>p.tier==='victoire');
  if(wins.length===0) return 900;
  const bestPrestige = Math.max(...wins.map(w=>w.prestige || 1));
  if(bestPrestige>=5) return 60;
  if(bestPrestige===4) return 120;
  if(bestPrestige===3) return 220;
  if(bestPrestige===2) return 350;
  return 500; // uniquement des victoires sur de petites courses (prestige 1)
}

/* ---------- CLASSEMENT MONDIAL ----------
   Le rang bouge en proportion du rang actuel, comme un vrai classement à points où l'écart
   se resserre vers le sommet : passer de 450e à 400e est à la portée de n'importe quel bon
   résultat, passer de 20e à 10e demande de grandes victoires. Auparavant chaque bon
   résultat faisait gagner un nombre fixe de places (jusqu'à 38) : en simulation, un
   coureur de Continentale avec une seule victoire était 14e mondial après 4 saisons.

   - Plafond par prestige : un résultat ne peut pas faire monter plus haut que ce que
     son prestige permet (une petite course ne fait pas entrer dans le top 50).
   - Recul de fin de saison (perte des points de la saison écoulée) : il faut confirmer
     chaque année pour rester en haut.
   Réglages regroupés ici (et ajustables par tests/weekly-balance.js et consorts). */
const WORLD_RANK_TUNING = {
  start: 450,
  winGain: 0.10,         // part du rang gagnée par une victoire de prestige 1
  abandonLoss: 0.012,    // part du rang perdue par un abandon de prestige 1
  badResultLoss: 0.006,  // part du rang perdue par un résultat au-delà de la 60e place
  seasonDecay: 0.10,     // part du rang perdue en fin de saison
  // Meilleur rang qu'un résultat de ce prestige peut faire atteindre.
  prestigeCap: {1: 150, 2: 60, 3: 25, 4: 8, 5: 1},
};

function worldRankPrestigeCap(prestige){
  const caps = WORLD_RANK_TUNING.prestigeCap;
  return caps[clamp(Math.round(prestige || 1), 1, 5)];
}

function _setWorldRank(rider, rank){
  rider.worldRank = clamp(Math.round(rank), 1, 900);
  rider.peakWorldRank = Math.min(rider.peakWorldRank, rider.worldRank);
}

function updateWorldRank(rider, bestTier, racePrestige, perf){
  const T = WORLD_RANK_TUNING;
  if(typeof rider.worldRank !== 'number') rider.worldRank = T.start;
  if(typeof rider.peakWorldRank !== 'number') rider.peakWorldRank = rider.worldRank;
  if(bestTier==='forfait') return;
  const rank = rider.worldRank;
  const prestigeMult = 1 + (racePrestige-1)*0.35;
  if(bestTier==='abandon'){
    const loss = Math.max(1, rank * T.abandonLoss * prestigeMult);
    _setWorldRank(rider, Math.min(rank + loss, Math.max(rank, worldRankCeiling(rider))));
    return;
  }
  const pos = placementNumber(bestTier, perf);
  if(pos!==null && pos <= 29){
    /* La victoire compte à part : un gain plein, jamais partagé avec les places
       suivantes. Du 2e au 29e, la progression est dégressive et plafonnée à un peu plus
       de la moitié du gain d'une victoire — fidèle aux vrais barèmes UCI, où le
       vainqueur touche largement plus que le 2e ou 3e. */
    const improvementFactor = pos===1 ? 1.0 : 0.55 * (30 - pos) / 29;
    const cap = worldRankPrestigeCap(racePrestige);
    if(rank <= cap) return; // déjà au-dessus de ce que cette course peut apporter
    const target = Math.max(cap, rank * (1 - T.winGain * improvementFactor * prestigeMult));
    _setWorldRank(rider, Math.max(target, worldRankFloor(rider)));
  } else if(pos!==null && pos >= 60){
    /* Au-delà de la 30e place, plus aucune amélioration possible — mais un très mauvais
       résultat peut quand même coûter un peu de terrain, comme une contre-performance
       qui n'échappe pas aux observateurs. */
    const loss = Math.max(1, rank * T.badResultLoss * prestigeMult);
    _setWorldRank(rider, Math.min(rank + loss, Math.max(rank, worldRankCeiling(rider))));
  }
  // Entre la 30e et la 59e place : zone neutre, aucun mouvement dans un sens ou l'autre.
}

/* Fin de saison : les points de la saison écoulée expirent en partie. Le recul est
   limité par le plafond lié au palmarès (worldRankCeiling) et ne touche jamais le pic. */
function seasonEndWorldRankDecay(rider){
  if(typeof rider.worldRank !== 'number') return;
  const rank = rider.worldRank;
  const decayed = Math.min(rank * (1 + WORLD_RANK_TUNING.seasonDecay) + 1, Math.max(rank, worldRankCeiling(rider)));
  rider.worldRank = clamp(Math.round(decayed), 1, 900);
}

function riderFormStatus(rider){
  const results = STATE.seasonSummary ? STATE.seasonSummary.results : [];
  const last = results[results.length-1];
  /* Même pondération que "forme" dans resolveEvent (100 - fatigue*0.75) — pour que le
     libellé affiché reflète vraiment ce qui compte dans le calcul de performance. */
  let score = 100 - rider.fatigue*0.75;
  if(last){
    if(last.bestTier==='victoire') score += 12;
    else if(last.bestTier==='podium') score += 6;
    else if(last.bestTier==='jourssans' || last.bestTier==='abandon') score -= 10;
  }
  if(score>=75) return {icon:'💪', label:tf('formGreat','En pleine forme')};
  if(score>=50) return {icon:'🙂', label:tf('formOk','Jambes correctes')};
  if(score>=25) return {icon:'😓', label:tf('formHeavy','Jambes lourdes')};
  return {icon:'🥵', label:tf('formExhausted','Épuisé')};
}
