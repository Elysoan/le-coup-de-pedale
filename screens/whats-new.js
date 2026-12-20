/* ---------- QUOI DE NEUF ----------
   Bandeau affiché en haut du menu principal, une seule fois par version, et seulement
   aux joueurs qui ont déjà joué (un nouveau joueur n'a rien à « redécouvrir »).
   Pour annoncer une nouvelle version : changer WHATS_NEW_VERSION et WHATS_NEW_ITEMS. */

const WHATS_NEW_VERSION = '2026-12b';

function whatsNewItems(){
  return [
    {icon:'🗓️', text: tf('wn1',"<strong>Défi de la semaine</strong> : le même coureur pour tout le monde, 5 saisons, et un classement remis à zéro chaque lundi.")},
    {icon:'💾', text: tf('wn2',"<strong>Sauvegarde</strong> : exporte ta progression dans un fichier, et restaure-la sur n'importe quel appareil.")},
    {icon:'📶', text: tf('wn3',"<strong>Hors-ligne</strong> : une fois chargé, le jeu fonctionne sans connexion, et démarre plus vite.")},
    {icon:'🌍', text: tf('wn5',"<strong>Classement mondial plus réaliste</strong> : grimper au sommet demande de grandes victoires, et une partie des points expire chaque saison.")},
    {icon:'🎯', text: tf('wn4',"<strong>Mode défi corrigé</strong> : l'équipe tirée au sort est bien celle que tu rejoins, et un défi repris après une pause est correctement évalué.")},
  ];
}

function whatsNewCardHTML(hasPlayedBefore){
  if(SETTINGS.whatsNewSeen === WHATS_NEW_VERSION) return '';
  if(!hasPlayedBefore){
    /* Nouveau joueur : on marque la version comme vue sans rien afficher. */
    SETTINGS.whatsNewSeen = WHATS_NEW_VERSION;
    saveSettings();
    return '';
  }
  return `<div class="card" id="whats-new" style="border:2px solid var(--orange);">
    <h3 style="margin-top:0;">✨ ${tf('whatsNewTitle','Quoi de neuf ?')}</h3>
    ${whatsNewItems().map(it=>`<p class="small" style="margin:6px 0;">${it.icon} ${it.text}</p>`).join('')}
    <div class="grid2" style="margin-top:10px;">
      <button class="btn" onclick="dismissWhatsNew();renderWeeklyChallenge()">🗓️ ${tf('whatsNewTryWeekly','Voir le défi')}</button>
      <button class="btn ghost" onclick="dismissWhatsNew();renderMainMenu()">${tf('whatsNewOk','Compris')}</button>
    </div>
  </div>`;
}

function dismissWhatsNew(){
  SETTINGS.whatsNewSeen = WHATS_NEW_VERSION;
  saveSettings();
}
