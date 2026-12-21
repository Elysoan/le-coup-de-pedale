/* ---------- PROFILS D'ÉTAPE (écran de course « road-book ») ----------
   Chaque évènement de course affiche le profil de l'étape courue. Les profils sont
   dessinés à la main (17 points d'altitude relative, 0 = bas, 100 = haut) et rangés
   par type ; le type est déduit du texte de l'évènement (titre + description, FR ou EN),
   à défaut de sa qualité dominante (focus[0]).

   - climbs : index des sommets à signaler (triangle)
   - sectors : [début, fin] des secteurs pavés / chemins (hachures sous le profil)
   - key : index du moment décisif, où l'on place le coureur pendant l'évènement principal
   - match : mots-clés qui désignent ce profil précis plutôt qu'un autre du même type

   Données pures + fonctions pures (testées dans tests/unit/stage-profiles.test.js). */

const STAGE_PROFILE_TYPES = {
  plat:     {fr:'Plat',               en:'Flat'},
  vallonne: {fr:'Vallonné',           en:'Hilly'},
  moyenne:  {fr:'Moyenne montagne',   en:'Medium mountain'},
  montagne: {fr:'Haute montagne',     en:'High mountain'},
  clm:      {fr:'Contre-la-montre',   en:'Time trial'},
  paves:    {fr:'Pavés et chemins',   en:'Cobbles and gravel'},
};

const STAGE_PROFILES = [
  /* Plat */
  {id:'plat-cotier', type:'plat', fr:'Plat côtier', en:'Flat coastal run', key:15, climbs:[], sectors:[],
   match:/c[ôo]ti|coast|bord de mer|seaside|promenade|front de mer|seafront/,
   pts:[10,12,11,13,12,10,11,12,14,12,11,10,12,11,10,11,10]},
  {id:'plat-vent', type:'plat', fr:'Plaine exposée au vent', en:'Wind-swept plain', key:9, climbs:[], sectors:[],
   match:/vent|wind|bordure|echelon|éventail/,
   pts:[14,15,14,13,14,15,14,13,12,13,12,13,12,11,12,11,11]},
  {id:'plat-faux', type:'plat', fr:'Faux-plat montant final', en:'Drag up to the line', key:15, climbs:[], sectors:[],
   match:/faux-plat|false flat|drag/,
   pts:[10,11,10,12,11,12,13,12,13,14,15,16,17,19,21,23,25]},
  {id:'plat-cote', type:'plat', fr:'Plat avec une côte isolée', en:'Flat with a lone climb', key:15, climbs:[6], sectors:[],
   match:/une côte|a climb|lone climb/,
   pts:[12,13,12,14,13,22,34,24,15,13,12,13,12,11,12,11,11]},

  /* Vallonné */
  {id:'vall-serie', type:'vallonne', fr:'Côtes en série', en:'Climbs in a row', key:11, climbs:[5,11], sectors:[],
   match:/répét|repeat|série|succession|haché|choppy/,
   pts:[15,25,18,32,22,38,26,30,20,36,24,40,28,22,30,20,18]},
  {id:'vall-bosse', type:'vallonne', fr:'Final en bosse', en:'Punchy uphill finish', key:16, climbs:[16], sectors:[],
   match:/arrivée en côte|uphill finish|\bmur\b|\bwall\b|punch/,
   pts:[14,20,16,26,18,22,17,28,20,24,18,22,20,24,30,40,48]},
  {id:'vall-russes', type:'vallonne', fr:'Montagnes russes', en:'Rollercoaster', key:13, climbs:[7], sectors:[],
   match:/russes|rollercoaster|accident|jamais plat|never.*flat/,
   pts:[20,34,22,40,25,36,20,42,28,38,22,34,26,30,22,26,20]},

  /* Moyenne montagne */
  {id:'mm-deux', type:'moyenne', fr:'Deux cols, arrivée en plaine', en:'Two passes, flat finish', key:8, climbs:[3,8], sectors:[],
   match:/deux cols|two (passes|climbs)|plaine|valley/,
   pts:[12,20,35,52,38,24,30,48,62,44,28,18,15,14,13,12,12]},
  {id:'mm-final', type:'moyenne', fr:'Col final puis descente', en:'Late pass, then descent', key:12, climbs:[12], sectors:[],
   match:/descente|descent/,
   pts:[15,18,22,20,26,24,30,28,34,40,50,60,66,50,34,22,16]},
  {id:'mm-hache', type:'moyenne', fr:'Moyenne montagne hachée', en:'Choppy medium mountain', key:11, climbs:[5,11], sectors:[],
   match:/piég|treacher|use les|grind/,
   pts:[18,30,26,42,34,50,40,48,36,52,44,58,46,40,48,38,34]},

  /* Haute montagne */
  {id:'hm-sommet', type:'montagne', fr:'Arrivée au sommet', en:'Summit finish', key:15, climbs:[16], sectors:[],
   match:/sommet|summit|altitude|arrivée en montagne|mountain(top)? finish/,
   pts:[10,14,18,24,22,28,26,32,30,36,44,52,60,68,76,86,95]},
  {id:'hm-reine', type:'montagne', fr:'Étape reine, trois cols', en:'Queen stage, three passes', key:16, climbs:[3,8,16], sectors:[],
   match:/reine|queen|trois cols|three passes|enchaîn/,
   pts:[12,30,58,72,40,24,50,78,88,52,30,56,80,92,70,82,96]},
  {id:'hm-hc', type:'montagne', fr:'Col hors catégorie, descente finale', en:'Beyond-category pass, descent to the finish', key:9, climbs:[9], sectors:[],
   match:/hors cat|beyond.categ|géant|giant|mythique|legendary/,
   pts:[12,16,20,26,34,44,56,70,84,96,82,66,50,38,28,20,16]},

  /* Contre-la-montre */
  {id:'clm-plat', type:'clm', fr:'Chrono plat', en:'Flat time trial', key:10, climbs:[], sectors:[],
   match:/plat|flat|rapide|fast/,
   pts:[12,12,13,12,13,14,13,12,13,12,13,14,13,12,13,12,12]},
  {id:'clm-vall', type:'clm', fr:'Chrono vallonné', en:'Rolling time trial', key:10, climbs:[10], sectors:[],
   match:/vallon|rolling|hilly|accident/,
   pts:[14,18,24,20,16,22,30,26,20,24,32,28,22,18,24,20,18]},
  {id:'clm-montee', type:'clm', fr:'Chrono en montée', en:'Uphill time trial', key:14, climbs:[16], sectors:[],
   match:/montée|uphill|cronoscalata|en côte/,
   pts:[12,16,20,26,32,38,44,48,54,60,66,70,76,82,86,92,96]},

  /* Pavés et chemins */
  {id:'pav-blancs', type:'paves', fr:'Chemins blancs', en:'White gravel roads', key:15, climbs:[15], sectors:[[2,4],[7,9],[11,13]],
   match:/strade|blanc|white|gravel|terre|dirt|poussi|dust/,
   pts:[20,28,24,34,30,26,36,32,38,30,34,40,36,32,44,52,58]},
  {id:'pav-nord', type:'paves', fr:'Secteurs pavés', en:'Cobbled sectors', key:12, climbs:[], sectors:[[3,4],[6,7],[9,10],[12,14]],
   match:/secteur|sector|enfer|hell|nord|north/,
   pts:[12,13,12,13,12,14,12,13,12,13,12,13,14,12,13,12,12]},
  {id:'pav-monts', type:'paves', fr:'Monts pavés', en:'Cobbled climbs', key:11, climbs:[6,11], sectors:[[1,1],[3,3],[6,6],[11,11]],
   match:/monts|mur|wall|flandr|flander|helling|berg/,
   pts:[14,26,16,30,18,15,34,20,16,28,18,36,22,17,20,16,15]},
];

/* Ordre des tests : le plus spécifique d'abord (un chrono en montagne reste un chrono,
   une étape pavée vallonnée reste pavée). */
const STAGE_TYPE_RULES = [
  ['clm',      /contre-la-montre|\bchrono|time trial|cronoscalata|\bclm\b/],
  ['paves',    /pavé|cobble|strade|chemins? blancs?|white roads|gravel|terre battue|dirt road|secteurs?\b|tout-terrain|off-road/],
  ['plat',     /sprint massif|bunch sprint|final plat|flat finale|étape de plat|flat stage|plaine|\bplains?\b/],
  ['moyenne',  /moyenne montagne|medium.mountain|moyenne-montagne|massif central|vosges|jura|carpat|monts du|forest/],
  ['montagne', /\bcols?\b|\bpass(es)?\b|sommet|summit|altitude|dolomit|alpes|alpine|alps|pyrén|pyrene|haute montagne|high mountain|étape reine|queen stage|ascension|mountain stage|étape de montagne/],
  ['vallonne', /vallon|rolling|hilly|accident|côtes?\b|bosse|haché|choppy|punch|\bmurs?\b|ardenn|climb/],
  ['plat',     /\bplat\b|flat|sprint|plaine|plain|côtier|coastal|bordure|echelon|vent de|crosswind|roulant/],
];
const STAGE_TYPE_BY_FOCUS = {montagne:'moyenne', clm:'clm', classiques:'vallonne', mental:'vallonne', sprint:'plat', resistance:'plat', recuperation:'plat'};

function stageProfileTypeFor(text, focus){
  const t = String(text||'').toLowerCase();
  for(const [type, re] of STAGE_TYPE_RULES){ if(re.test(t)) return type; }
  const f = Array.isArray(focus) ? focus[0] : null;
  return STAGE_TYPE_BY_FOCUS[f] || 'vallonne';
}

function _stageHash(s){
  let h = 2166136261;
  for(let i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* Profil d'un évènement : type d'après le texte, puis le profil du type dont les mots-clés
   correspondent, sinon un profil du type choisi de façon stable (même course + même titre
   = même profil). */
function stageProfileFor(text, focus, seed){
  const type = stageProfileTypeFor(text, focus);
  const pool = STAGE_PROFILES.filter(p=>p.type===type);
  const t = String(text||'').toLowerCase();
  return pool.find(p=>p.match && p.match.test(t)) || pool[_stageHash(String(seed||t)) % pool.length];
}

function stageProfileById(id){ return STAGE_PROFILES.find(p=>p.id===id) || null; }

function stageProfileLabel(profile, lang){
  const ty = STAGE_PROFILE_TYPES[profile.type];
  return lang==='en' ? {type:ty.en, name:profile.en} : {type:ty.fr, name:profile.fr};
}

/* Position du coureur sur le profil (0 = départ, 1 = arrivée). Les phases d'ouverture
   (bonus) se placent en début d'étape, l'évènement principal au moment décisif. */
function stageProfileProgress(profile, isBonus, bonusOrdinal){
  if(isBonus) return Math.min(0.45, 0.08 + 0.15*(bonusOrdinal||0));
  return profile.key / (profile.pts.length-1);
}

/* SVG du profil. Couleurs passées en options pour servir sur fond sombre ou clair.
   Renvoie une chaîne ; aucune valeur indéfinie n'est interpolée. */
function stageProfileSVG(profile, progress, opts){
  const o = Object.assign({w:358, h:84, line:'#F4EFE3', fill:'rgba(244,239,227,0.10)', done:'#FF8A3D', mark:'#FF8A3D', ink:'#1E2430', sector:'#FFC761', label:''}, opts||{});
  const n = profile.pts.length, top = 14, bottom = o.h - 10;
  const X = i => +(i*(o.w-4)/(n-1) + 2).toFixed(1);
  /* Échelle propre à chaque étape, comme sur un vrai road-book : le relief d'une étape de
     plat reste lisible, sans jamais égaler une étape de montagne (plancher à 45). */
  const vmax = Math.max(45, Math.max(...profile.pts) + 4);
  const Y = v => +(bottom - v/vmax*(bottom-top)).toFixed(1);
  const line = profile.pts.map((v,i)=>`${i?'L':'M'}${X(i)} ${Y(v)}`).join(' ');
  const area = `${line} L${X(n-1)} ${o.h} L${X(0)} ${o.h} Z`;
  const p = Math.max(0, Math.min(1, progress||0)) * (n-1);
  const pi = Math.floor(p), pf = p - pi;
  const yAt = pi>=n-1 ? profile.pts[n-1] : profile.pts[pi] + (profile.pts[pi+1]-profile.pts[pi])*pf;
  const mx = +(p*(o.w-4)/(n-1) + 2).toFixed(1), my = Y(yAt);
  const done = profile.pts.slice(0, pi+1).map((v,i)=>`${i?'L':'M'}${X(i)} ${Y(v)}`).join(' ') + ` L${mx} ${my}`;
  const climbs = (profile.climbs||[]).map(i=>`<path d="M${X(i)-5} ${Y(profile.pts[i])-6} L${X(i)} ${Y(profile.pts[i])-13} L${X(i)+5} ${Y(profile.pts[i])-6} Z" fill="${o.line}" opacity="0.85"/>`).join('');
  const sectors = (profile.sectors||[]).map(([a,b])=>{
    const x1 = X(a) - (a===b?5:0), x2 = X(b) + (a===b?5:0);
    return `<rect x="${x1}" y="${o.h-5}" width="${Math.max(6, x2-x1).toFixed(1)}" height="5" fill="${o.sector}"/>`;
  }).join('');
  const finish = `<line x1="${X(n-1)}" y1="${Y(profile.pts[n-1])-12}" x2="${X(n-1)}" y2="${Y(profile.pts[n-1])}" stroke="${o.line}" stroke-width="1.5"/><path d="M${X(n-1)} ${Y(profile.pts[n-1])-12} l-9 3 l9 3 Z" fill="${o.line}"/>`;
  return `<svg class="stage-profile" viewBox="0 0 ${o.w} ${o.h}" width="100%" preserveAspectRatio="none" role="img" aria-label="${o.label}">`
    + `<path d="${area}" fill="${o.fill}"/>`
    + `<path d="${line}" fill="none" stroke="${o.line}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`
    + `<path d="${done}" fill="none" stroke="${o.done}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
    + climbs + sectors + finish
    + `<circle cx="${mx}" cy="${my}" r="6" fill="${o.mark}" stroke="${o.ink}" stroke-width="2"/>`
    + `</svg>`;
}

/* ---------- Illustrations (assets/illus/, générées avec le kit Gemini) ----------
   Une vignette par type de terrain (t-<type>.webp) et une par grand moment de carrière
   (m-<clé>.webp). Purement décoratives : alt vide, et l'image disparaît si elle ne charge
   pas (hors-ligne sans cache), sans rien casser. */
const ILLUS_DIR = 'assets/illus/';
const MOMENT_ILLUS = ['victoire', 'podium', 'chute', 'fin'];

function terrainIllusURL(type){
  return STAGE_PROFILE_TYPES[type] ? `${ILLUS_DIR}t-${type}.webp` : null;
}

function momentIllusHTML(key){
  if(!MOMENT_ILLUS.includes(key)) return '';
  return `<img class="moment-illus" src="${ILLUS_DIR}m-${key}.webp" alt="" aria-hidden="true" width="960" height="540" decoding="async" onerror="this.remove()">`;
}
