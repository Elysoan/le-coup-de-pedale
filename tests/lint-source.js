/* Vérifications statiques rapides sur index.html, sans navigateur — pensées comme un
   filet anti-régression direct sur des bugs réellement rencontrés pendant le
   développement (pas des règles de style théoriques) :
   - un menu déroulant natif s'ouvre en plein écran, au style du système, sur mobile
     (Android notamment) plutôt que dans le style du jeu ;
   - les boîtes de dialogue natives bloquantes bloquent le rendu de la page, ce qui coince
     à la fois l'automatisation (voir simulate.js) et l'expérience réelle sur certains
     navigateurs mobiles.
   Le jeu n'utilise plus ni l'un ni l'autre depuis la session qui a ajouté ce script —
   toute réapparition est donc un vrai regret, pas un faux positif à ignorer. */
const fs = require('fs');
const path = require('path');

const INDEX_PATH = path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(INDEX_PATH, 'utf8');

let failures = 0;
function fail(msg){
  failures++;
  console.error('✗ ' + msg);
}
function pass(msg){
  console.log('✓ ' + msg);
}

/* Tout le HTML du jeu est généré depuis les blocs <script> (setHTML() côté JS) — il n'y a
   pas de balise statique en dehors. On isole donc ces blocs et on retire les commentaires
   (/* *​/ et //) avant de chercher quoi que ce soit : sinon un commentaire qui EXPLIQUE
   pourquoi on évite tel ou tel élément (il y en a, volontairement, dans ce fichier même)
   se ferait à tort repérer comme une régression. Les <script src="..."> locaux (ex.
   data/*.js, extraits d'index.html) sont inclus aussi : ce ne sont que des données pour
   l'instant, mais rien ne garantit que ça reste vrai indéfiniment. */
const scriptBlocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const localSrcFiles = [...html.matchAll(/<script src="([^"]+)">/g)]
  .map(m => m[1])
  .filter(src => !/^https?:\/\//.test(src));
const dataScripts = localSrcFiles.map(src => fs.readFileSync(path.join(__dirname, '..', src), 'utf8'));
const allScripts = scriptBlocks.concat(dataScripts).join('\n');
const withoutComments = allScripts
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/(^|[^:])\/\/.*$/gm, '$1');

// ---- 1. Aucun <select> natif nulle part dans le code généré ----
{
  const matches = withoutComments.match(/<select\b/gi) || [];
  if(matches.length === 0){
    pass('Aucun <select> natif trouvé.');
  } else {
    fail(`${matches.length} occurrence(s) de <select> trouvée(s) — remplacer par le pattern de panneau dépliable inline (voir renderGlobalLeaderboard/toggleLeaderboardStylePanel pour un exemple existant).`);
  }
}

// ---- 2. Aucun confirm()/alert()/prompt() natif dans le code JS ----
['confirm', 'alert', 'prompt'].forEach(fn => {
  const re = new RegExp(`(?:^|[^A-Za-z0-9_.])${fn}\\s*\\(`, 'g');
  const matches = withoutComments.match(re) || [];
  if(matches.length === 0){
    pass(`Aucun appel à ${fn}() natif trouvé.`);
  } else {
    fail(`${matches.length} appel(s) à ${fn}() natif trouvé(s) — bloque le rendu de la page (automatisation ET joueurs mobiles). Utiliser un composant de confirmation inline dans le style du jeu (voir confirmSeasonSetup/autoSelectCalendar pour un exemple existant).`);
  }
});

// ---- 3. Chaque <script> (inline ou src local) est syntaxiquement valide pris isolément ----
// Un navigateur parse chaque balise <script> indépendamment : une découpe qui coupe un
// commentaire ou une chaîne en plein milieu (ex. lors d'une extraction de data/*.js) peut
// rester invisible si on ne vérifie que la concaténation de tout le JS — chaque moitié
// prise séparément est pourtant invalide, et le bloc qui échoue n'exécute plus RIEN,
// y compris les déclarations de fonctions qu'il contient (bug réellement rencontré).
{
  let scriptFailures = 0;
  const scriptRe = /<script(?:\s+src="([^"]+)")?[^>]*>([\s\S]*?)<\/script>/g;
  let sm;
  while((sm = scriptRe.exec(html))){
    const srcAttr = sm[1];
    let code, label;
    if(srcAttr){
      if(/^https?:\/\//.test(srcAttr)) continue;
      code = fs.readFileSync(path.join(__dirname, '..', srcAttr), 'utf8');
      label = srcAttr;
    } else {
      code = sm[2];
      label = `bloc inline à l'offset ${sm.index}`;
    }
    try{
      new Function(code);
    }catch(e){
      scriptFailures++;
      fail(`Erreur de syntaxe dans ${label} (pris isolément) : ${e.message}`);
    }
  }
  if(scriptFailures === 0) pass('Chaque <script> (inline ou src local) est syntaxiquement valide pris isolément.');
}

// ---- Service worker : la liste PRECACHE couvre tout ce que charge index.html ----
/* Un fichier oublié dans service-worker.js ne casse rien en ligne, mais le jeu planterait
   hors-ligne au premier chargement suivant l'installation (script manquant). */
{
  const swPath = path.join(__dirname, '..', 'service-worker.js');
  if(!fs.existsSync(swPath)){
    fail("service-worker.js absent alors qu'index.html l'enregistre.");
  } else {
    const sw = fs.readFileSync(swPath, 'utf8');
    const listMatch = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
    const listed = new Set(listMatch ? [...listMatch[1].matchAll(/'([^']+)'/g)].map(m => m[1]) : []);
    const assetsDir = path.join(__dirname, '..', 'assets');
    /* Récursif : les illustrations sont rangées dans assets/illus/. */
    const listAssets = (dir, rel) => fs.readdirSync(dir, {withFileTypes:true}).flatMap(d =>
      d.isDirectory() ? listAssets(path.join(dir, d.name), rel + d.name + '/') : [rel + d.name]);
    const assetFiles = fs.existsSync(assetsDir) ? listAssets(assetsDir, 'assets/') : [];
    const expected = localSrcFiles.concat(assetFiles, ['index.html', 'manifest.webmanifest']);
    const missing = expected.filter(f => !listed.has(f));
    const extra = [...listed].filter(f => f !== './' && !expected.includes(f));
    if(missing.length) fail(`Fichiers absents de PRECACHE dans service-worker.js (et penser à changer CACHE_VERSION) : ${missing.join(', ')}`);
    if(extra.length) fail(`Fichiers listés dans PRECACHE mais introuvables/non chargés : ${extra.join(', ')}`);
    if(!missing.length && !extra.length) pass(`PRECACHE du service worker synchronisé (${listed.size} entrées).`);
  }
}

// ---- Pas d'image base64 réintégrée dans index.html ----
{
  const b64 = (html.match(/data:image\/[a-z]+;base64,/g) || []).length;
  if(b64 === 0) pass("Aucune image base64 intégrée à index.html (images servies depuis assets/).");
  else fail(`${b64} image(s) base64 intégrée(s) à index.html : les placer dans assets/ (et dans PRECACHE du service worker).`);
}

console.log('');
if(failures > 0){
  console.error(`Lint échoué : ${failures} problème(s).`);
  process.exit(1);
} else {
  console.log('Lint OK.');
}
