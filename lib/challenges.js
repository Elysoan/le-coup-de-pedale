/* ---------- DÉFIS : objectifs + défi de la semaine ----------
   Logique pure (sans rendu) partagée par le mode défi et le défi de la semaine.

   Les objectifs sont évalués à partir de leur seul id, via challengeObjCheck() : l'objet
   défi est sauvegardé en JSON avec la carrière (window._creation → slot.creation), et une
   fonction check() stockée dans l'objet disparaissait à la sérialisation — un défi repris
   après rechargement de la page était alors systématiquement compté comme échoué. */

/* Type de course d'une entrée de palmarès : champ `type` quand il est présent, sinon
   retrouvé via la définition de la course (anciennes entrées). */
function _palmaresType(p){
  if(p && p.type) return p.type;
  const def = (typeof RACE_DEFS === 'function') ? RACE_DEFS().find(rd=>rd.id===p.raceId) : null;
  return def ? def.type : null;
}

function challengeObjCheck(id, rider){
  if(!rider) return false;
  const palmares = rider.palmares || [];
  const wins = palmares.filter(p=>p.tier==='victoire');
  const winOfType = type => wins.some(p=>_palmaresType(p)===type);
  const rank = rider.peakWorldRank || rider.worldRank || 999;
  switch(id){
    case 'win_grandtour': return winOfType('grandtour');
    case 'win_monument': return winOfType('monument');
    case 'win_classique': return winOfType('classique');
    case 'win_semitour': return winOfType('semitour');
    case 'win_2semitours': return wins.filter(p=>_palmaresType(p)==='semitour').length >= 2;
    case 'top10_world': return (rider.worldRank||999) <= 10;
    case 'top50_world': return (rider.worldRank||999) <= 50;
    case 'top100_peak': return rank <= 100;
    case 'win_5races': return wins.length >= 5;
    case 'win_3races': return wins.length >= 3;
    case 'stage_win': return (rider.stageWins||0) >= 1;
    case 'podium_monument': return palmares.some(p=>(p.tier==='victoire'||p.tier==='podium') && _palmaresType(p)==='monument');
    case 'survive_8': return (rider.season||1) - 1 >= 8;
    default: return false;
  }
}

/* ---- Défi de la semaine ----
   Même tirage pour tous les joueurs pendant une semaine ISO (lundi→dimanche, en UTC pour
   que tout le monde change de semaine au même instant, comme le serveur du classement). */

const WEEKLY_SEASONS = 5;
const WEEKLY_OBJECTIVE_BONUS = 50;
/* Objectifs du défi de la semaine, tirés selon le style imposé : un objectif tiré
   indépendamment du style tombait une semaine sur six environ sur une combinaison
   quasi impossible (podium de Monument pour un rouleur : 0 %, classique pour un
   grimpeur : 4 %), et « gagner une étape » ou « top 100 mondial » étaient remplis
   dans plus de 95 % des carrières — un bonus donné à tout le monde ne départage personne.
   Ne sont gardées que les combinaisons réussies dans 15 à 75 % des carrières par le bot
   de tests/weekly-balance.js (plancher : un bon joueur fait mieux). */
const WEEKLY_OBJECTIVES_BY_STYLE = {
  grimpeur:   ['win_semitour', 'win_2semitours', 'win_3races'],
  sprinteur:  ['win_classique', 'win_semitour', 'win_3races'],
  rouleur:    ['win_2semitours', 'win_3races'],
  puncheur:   ['win_classique', 'podium_monument', 'win_semitour', 'win_3races'],
  polyvalent: ['win_semitour', 'win_classique', 'win_2semitours', 'win_3races', 'podium_monument'],
};
const WEEKLY_OBJECTIVE_IDS = ['win_3races', 'win_classique', 'win_semitour', 'win_2semitours', 'podium_monument'];

function weeklyObjectivesFor(styleId){
  return WEEKLY_OBJECTIVES_BY_STYLE[styleId] || WEEKLY_OBJECTIVE_IDS;
}

/* Identifiant de semaine ISO 8601, ex. "2026-W51". */
function isoWeekId(date){
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7; // lundi=1 ... dimanche=7
  d.setUTCDate(d.getUTCDate() + 4 - day); // jeudi de la même semaine : fixe l'année ISO
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return d.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
}

/* Lundi 00:00 UTC de la semaine contenant `date`. */
function weekStartUTC(date){
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - (day - 1));
  return d;
}

/* Identifiant de la semaine précédente (même calcul, 7 jours plus tôt). */
function previousWeekId(date){
  return isoWeekId(new Date(weekStartUTC(date).getTime() - 3 * 86400000));
}

/* Hachage FNV-1a 32 bits : transforme l'id de semaine en graine numérique. */
function hashSeed(str){
  let h = 0x811c9dc5;
  for(let i = 0; i < str.length; i++){
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/* Générateur pseudo-aléatoire déterministe (mulberry32), même interface que Math.random. */
function mulberry32(seed){
  let a = seed >>> 0;
  return function(){
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Exécute fn() avec Math.random remplacé par un générateur déterministe, puis restaure
   l'original quoi qu'il arrive. Sert à rendre identique pour tous les joueurs la création
   du coureur de la semaine (nom, âge, rivaux, coéquipier) — la suite de la carrière, elle,
   reste aléatoire : seuls les choix du joueur doivent faire la différence. */
function withSeededRandom(seed, fn){
  const original = Math.random;
  Math.random = mulberry32(seed);
  try { return fn(); }
  finally { Math.random = original; }
}

/* Tirage de la semaine : style, nationalité, équipe Continentale de départ et objectif. */
function pickWeeklySetup(weekId, styles, countries, teams){
  const rng = mulberry32(hashSeed('cdp-weekly:' + weekId));
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const style = pick(styles);
  const country = pick(countries);
  const contTeams = teams.filter(t=>t.tier==='Continentale');
  const team = pick(contTeams.length ? contTeams : teams);
  const objId = pick(weeklyObjectivesFor(style.id));
  return {
    weekId,
    styleId: style.id,
    countryCode: country.code,
    teamId: team.id,
    objId,
    seed: hashSeed('cdp-weekly-rider:' + weekId),
  };
}

/* Score de la semaine : le score de carrière habituel, + un bonus fixe si l'objectif de la
   semaine est rempli (sinon l'objectif n'aurait aucun poids dans le classement). */
function weeklyScore(baseScore, objectiveMet){
  return Math.round(baseScore + (objectiveMet ? WEEKLY_OBJECTIVE_BONUS : 0));
}
