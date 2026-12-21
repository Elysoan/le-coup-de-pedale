/* ---------- NOUVEAUTÉS ----------
   Journal des mises à jour (CHANGELOG, de la plus récente à la plus ancienne), visible par
   tous depuis le lien « 📰 Nouveautés » du menu principal, et bandeau « Quoi de neuf ? »
   en haut du menu, affiché une fois par version aux joueurs qui ont déjà joué (un
   nouveau joueur n'a rien à « redécouvrir ») : il présente les versions sorties depuis
   la dernière vue.
   Pour annoncer une mise à jour : ajouter une entrée EN TÊTE de CHANGELOG (version
   unique), avec ses textes français par défaut et leurs clés anglaises dans data/i18n.js. */

function changelogEntries(){
  return [
    {version:'2026-12d', date:'2026-12-21', title: tf('cl4Title','Le jeu en images'), items:[
      {icon:'🖼️', text: tf('cl4Terrain',"<strong>Illustrations de terrain</strong> : chaque étape s'affiche sur son décor, du plat aux pavés en passant par la haute montagne.")},
      {icon:'🏆', text: tf('cl4Moments',"<strong>Grands moments</strong> : victoire, podium, chute et fin de carrière ont désormais leur illustration.")},
      {icon:'📤', text: tf('cl4Share',"<strong>Nouveau logo</strong> : le pédalier devient un soleil levant sur les cols. Accueil et carte de partage redessinés dans le même esprit d'affiche rétro, sans le filigrane en fond d'écran.")},
    ]},
    {version:'2026-12c', date:'2026-12-20', title: tf('cl3Title','Nouvel écran de course'), items:[
      {icon:'📡', text: tf('cl3Live',"<strong>Course en direct</strong> : un écran de course repensé, façon road-book, avec le récit au micro et des choix numérotés. Un toucher choisit, le bouton valide.")},
      {icon:'⛰️', text: tf('cl3Profiles',"<strong>Profils d'étape</strong> : 19 profils dans 6 familles (plat, vallonné, moyenne et haute montagne, contre-la-montre, pavés et chemins) montrent où tu en es dans l'étape.")},
      {icon:'✨', text: tf('cl3Polish',"<strong>Finitions</strong> : écran de démarrage plus court (un toucher le passe), menu allégé pour les nouveaux joueurs, pied de page compact.")},
    ]},
    {version:'2026-12b', date:'2026-12-20', title: tf('cl2Title','Rééquilibrage du jeu'), items:[
      {icon:'🌍', text: tf('wn5',"<strong>Classement mondial plus réaliste</strong> : grimper au sommet demande de grandes victoires, et une partie des points expire chaque saison.")},
      {icon:'🎯', text: tf('cl2Weekly',"<strong>Défi de la semaine</strong> : l'objectif est désormais adapté au style du coureur, et les objectifs trop faciles laissent place à de vrais défis, comme « Remporte 2 courses par étapes ».")},
      {icon:'🩹', text: tf('cl2Injury',"<strong>Défi de la semaine</strong> : une blessure grave ne met plus fin à ta tentative officielle, elle impose une longue convalescence.")},
    ]},
    {version:'2026-12', date:'2026-12-20', title: tf('cl1Title','Défi de la semaine, sauvegarde et jeu hors-ligne'), items:[
      {icon:'🗓️', text: tf('wn1',"<strong>Défi de la semaine</strong> : le même coureur pour tout le monde, 5 saisons, et un classement remis à zéro chaque lundi.")},
      {icon:'💾', text: tf('wn2',"<strong>Sauvegarde</strong> : exporte ta progression dans un fichier, et restaure-la sur n'importe quel appareil.")},
      {icon:'📶', text: tf('wn3',"<strong>Hors-ligne</strong> : une fois chargé, le jeu fonctionne sans connexion, et démarre plus vite.")},
      {icon:'🎯', text: tf('wn4',"<strong>Mode défi corrigé</strong> : l'équipe tirée au sort est bien celle que tu rejoins, et un défi repris après une pause est correctement évalué.")},
      {icon:'🔧', text: tf('cl1Nav',"<strong>Correctif</strong> : revenir des réglages, du journal ou de l'almanach en pleine saison ne relance plus la saison depuis le début.")},
    ]},
  ];
}

const WHATS_NEW_VERSION = changelogEntries()[0].version;

/* Versions sorties depuis la dernière vue (au plus 2, pour garder un bandeau court). */
function unseenChangelogEntries(){
  const entries = changelogEntries();
  const seenIdx = entries.findIndex(e=>e.version===SETTINGS.whatsNewSeen);
  return entries.slice(0, seenIdx===-1 ? 2 : Math.min(seenIdx, 2));
}

function changelogDateLabel(iso){
  try {
    return new Date(iso+'T12:00:00Z').toLocaleDateString(SETTINGS.lang==='en' ? 'en-GB' : 'fr-FR', {day:'numeric', month:'long', year:'numeric'});
  } catch(e){ return iso; }
}

function whatsNewCardHTML(hasPlayedBefore){
  if(SETTINGS.whatsNewSeen === WHATS_NEW_VERSION) return '';
  if(!hasPlayedBefore){
    /* Nouveau joueur : on marque la version comme vue sans rien afficher. */
    SETTINGS.whatsNewSeen = WHATS_NEW_VERSION;
    saveSettings();
    return '';
  }
  const items = [].concat(...unseenChangelogEntries().map(e=>e.items));
  return `<div class="card" id="whats-new" style="border:2px solid var(--orange);">
    <h3 style="margin-top:0;">✨ ${tf('whatsNewTitle','Quoi de neuf ?')}</h3>
    ${items.map(it=>`<p class="small" style="margin:6px 0;">${it.icon} ${it.text}</p>`).join('')}
    <div class="grid2" style="margin-top:10px;">
      <button class="btn" onclick="dismissWhatsNew();renderWeeklyChallenge()">🗓️ ${tf('whatsNewTryWeekly','Voir le défi')}</button>
      <button class="btn ghost" onclick="dismissWhatsNew();renderMainMenu()">${tf('whatsNewOk','Compris')}</button>
    </div>
    <div style="text-align:center;margin-top:6px;"><button class="footer-link" onclick="renderChangelog()">📰 ${tf('changelogAll','Toutes les nouveautés')}</button></div>
  </div>`;
}

function dismissWhatsNew(){
  SETTINGS.whatsNewSeen = WHATS_NEW_VERSION;
  saveSettings();
}

/* Lien du menu : signale une nouveauté pas encore vue. */
function changelogLinkLabel(){
  const unseen = SETTINGS.whatsNewSeen !== WHATS_NEW_VERSION;
  return `📰 ${tf('changelogTitle','Nouveautés')}${unseen ? ' 🆕' : ''}`;
}

function renderChangelog(){
  if(STATE) STATE._screen = 'changelog';
  dismissWhatsNew();
  setHTML(`
    ${heroHTML('📰 '+tf('changelogTitle','Nouveautés'), tf('changelogDesc',"Les dernières mises à jour du Coup de Pédale."))}
    ${changelogEntries().map(e=>`<div class="card">
      <h3 style="margin-top:0;margin-bottom:2px;">${e.title}</h3>
      <p class="small" style="margin:0 0 8px;color:var(--text-soft);">${changelogDateLabel(e.date)}</p>
      ${e.items.map(it=>`<p class="small" style="margin:6px 0;">${it.icon} ${it.text}</p>`).join('')}
    </div>`).join('')}
    <button class="btn ghost" onclick="renderMainMenu()">${tf('back','← Retour')}</button>
  `);
}
