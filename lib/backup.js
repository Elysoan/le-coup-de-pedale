/* ---------- EXPORT / IMPORT DES SAUVEGARDES (logique pure) ----------
   Toute la progression vit dans le localStorage du navigateur, que certains navigateurs
   effacent d'eux-mêmes (Safari : après 7 jours sans visite d'un site non installé ;
   nettoyage des données ; changement d'appareil). Le fichier exporté contient les valeurs
   brutes de chaque clé du jeu, sans transformation : l'import les réécrit telles quelles,
   et le code de chargement habituel (avec ses migrations) fait le reste. */

const BACKUP_APP_ID = 'le-coup-de-pedale';
const BACKUP_FORMAT_VERSION = 1;
const BACKUP_MAX_BYTES = 5 * 1024 * 1024;

/* storage : objet avec getItem(key) (localStorage, ou un faux dans les tests). */
function buildBackup(storage, keys, now){
  const data = {};
  keys.forEach(k=>{
    const v = storage.getItem(k);
    if(typeof v === 'string') data[k] = v;
  });
  return {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT_VERSION,
    exportedAt: (now || new Date()).toISOString(),
    data,
  };
}

/* Valide le texte d'un fichier de sauvegarde. Ne retient que les clés connues du jeu, et
   seulement si leur valeur est elle-même du JSON valide (une valeur corrompue ferait sinon
   repartir le jeu à zéro au prochain chargement, sans explication).
   Renvoie {ok:true, data, exportedAt, summary} ou {ok:false, error}. */
function parseBackup(text, allowedKeys){
  if(typeof text !== 'string' || text.length === 0) return {ok:false, error:'empty'};
  if(text.length > BACKUP_MAX_BYTES) return {ok:false, error:'too_big'};
  let obj;
  try { obj = JSON.parse(text); } catch(e){ return {ok:false, error:'not_json'}; }
  if(!obj || typeof obj !== 'object' || obj.app !== BACKUP_APP_ID) return {ok:false, error:'not_ours'};
  if(typeof obj.format !== 'number' || obj.format > BACKUP_FORMAT_VERSION) return {ok:false, error:'too_new'};
  if(!obj.data || typeof obj.data !== 'object') return {ok:false, error:'no_data'};
  const data = {};
  for(const k of allowedKeys){
    const v = obj.data[k];
    if(typeof v !== 'string') continue;
    try { JSON.parse(v); } catch(e){ return {ok:false, error:'corrupt'}; }
    data[k] = v;
  }
  if(Object.keys(data).length === 0) return {ok:false, error:'no_data'};
  return {ok:true, data, exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null, summary: summarizeBackup(data)};
}

/* Résumé lisible avant d'écraser quoi que ce soit : carrières en cours et terminées. */
function summarizeBackup(data){
  let slots = 0, careers = 0, riders = [];
  try {
    const s = JSON.parse(data.coupDePedale_slots_v1 || 'null');
    if(Array.isArray(s)) s.forEach(slot=>{
      const r = slot && slot.state && slot.state.rider;
      if(r){ slots++; riders.push(r.name); }
    });
  } catch(e){}
  try {
    const g = JSON.parse(data.coupDePedale_global_v1 || 'null');
    if(g && Array.isArray(g.careerHistory)) careers = g.careerHistory.length;
  } catch(e){}
  return {slots, careers, riders};
}

/* Nom de fichier daté : coup-de-pedale-sauvegarde-2026-12-19.json */
function backupFileName(now){
  const d = now || new Date();
  const pad = n => String(n).padStart(2, '0');
  return `coup-de-pedale-sauvegarde-${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}.json`;
}
