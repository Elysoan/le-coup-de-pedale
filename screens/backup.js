/* ---------- ÉCRAN SAUVEGARDE : export / import ----------
   Accessible depuis le menu principal uniquement (aucune carrière chargée) : un import
   remplace toute la progression, il ne doit jamais tomber au milieu d'une course. */

const LAST_EXPORT_KEY = 'coupDePedale_lastExport_v1';
function backupKeys(){ return [GLOBAL_KEY, SLOTS_KEY, SETTINGS_KEY, WEEKLY_KEY]; }

let PENDING_IMPORT = null;   // résultat de parseBackup() en attente de confirmation
let BACKUP_MESSAGE = null;   // {ok:boolean, text} affiché en haut de l'écran

function lastExportDate(){
  try { return localStorage.getItem(LAST_EXPORT_KEY); } catch(e){ return null; }
}

function formatBackupDate(iso){
  if(!iso) return '';
  const d = new Date(iso);
  if(isNaN(d.getTime())) return '';
  return d.toLocaleDateString(SETTINGS.lang==='en' ? 'en-GB' : 'fr-FR', {day:'numeric', month:'long', year:'numeric'});
}

function backupErrorText(code){
  switch(code){
    case 'not_json':
    case 'not_ours': return tf('backupErrNotOurs',"Ce fichier n'est pas une sauvegarde du Coup de Pédale.");
    case 'too_new': return tf('backupErrTooNew',"Cette sauvegarde vient d'une version plus récente du jeu — recharge la page pour mettre le jeu à jour, puis réessaie.");
    case 'corrupt': return tf('backupErrCorrupt',"Cette sauvegarde est endommagée : rien n'a été modifié.");
    case 'too_big': return tf('backupErrTooBig',"Ce fichier est trop volumineux pour être une sauvegarde du jeu.");
    default: return tf('backupErrEmpty',"Cette sauvegarde est vide : rien n'a été modifié.");
  }
}

function renderBackupScreen(){
  if(PENDING_IMPORT) return renderImportConfirm();
  const last = lastExportDate();
  const msg = BACKUP_MESSAGE;
  BACKUP_MESSAGE = null;
  setHTML(`
    ${heroHTML('💾 '+tf('backupTitle','Sauvegarde'), tf('backupDesc',"Ta progression est enregistrée dans ce navigateur. Exporte-la dans un fichier pour ne jamais la perdre, ou pour la transférer sur un autre appareil."))}
    ${msg ? `<div class="card" role="status" style="border:1.5px solid ${msg.ok?'var(--green-dark)':'var(--red)'};background:${msg.ok?'var(--green-light)':'var(--red-light)'};"><p style="margin:0;">${msg.text}</p></div>` : ''}
    <div class="card">
      <h3>📤 ${tf('backupExportTitle','Exporter')}</h3>
      <p class="small">${tf('backupExportDesc',"Télécharge un fichier contenant tes carrières en cours, ton historique, tes trophées et tes réglages.")}</p>
      <p class="small" style="font-weight:700;">${last ? tf('backupLastExport','Dernier export :')+' '+formatBackupDate(last) : tf('backupNeverExported',"Tu n'as encore jamais exporté ta progression.")}</p>
      <button class="btn" onclick="exportSave()">📤 ${tf('backupExportBtn','Exporter ma progression')}</button>
    </div>
    <div class="card">
      <h3>📥 ${tf('backupImportTitle','Importer')}</h3>
      <p class="small">${tf('backupImportDesc',"Restaure une progression depuis un fichier exporté. Tu verras ce qu'il contient avant de confirmer.")}</p>
      <input type="file" id="backup-file" accept=".json,application/json" style="display:none;" onchange="onBackupFileChosen(this)">
      <button class="btn ghost" onclick="document.getElementById('backup-file').click()">📥 ${tf('backupImportBtn','Choisir un fichier de sauvegarde')}</button>
    </div>
    <button class="btn ghost" onclick="renderMainMenu()">${tf('back','← Retour')}</button>
  `);
}

function exportSave(){
  /* Écrire d'abord l'état courant : sans carrière chargée (menu principal), saveGame()
     n'écrit que la progression globale, ce qui est exactement ce qu'on veut. */
  saveGame();
  const now = new Date();
  const backup = buildBackup(localStorage, backupKeys(), now);
  const blob = new Blob([JSON.stringify(backup)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName(now);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
  try { localStorage.setItem(LAST_EXPORT_KEY, now.toISOString()); } catch(e){}
  trackEvent('backup_export');
  BACKUP_MESSAGE = {ok:true, text: tf('backupExported',"✅ Fichier de sauvegarde téléchargé. Range-le en lieu sûr (Drive, e-mail, ordinateur…).")};
  renderBackupScreen();
}

function onBackupFileChosen(input){
  const file = input.files && input.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const result = parseBackup(String(reader.result||''), backupKeys());
    if(!result.ok){
      BACKUP_MESSAGE = {ok:false, text: '⚠️ '+backupErrorText(result.error)};
      renderBackupScreen();
      return;
    }
    PENDING_IMPORT = result;
    renderImportConfirm();
  };
  reader.onerror = () => {
    BACKUP_MESSAGE = {ok:false, text: '⚠️ '+tf('backupErrRead',"Impossible de lire ce fichier.")};
    renderBackupScreen();
  };
  reader.readAsText(file);
}

function renderImportConfirm(){
  const imp = PENDING_IMPORT;
  if(!imp) return renderBackupScreen();
  const s = imp.summary;
  setHTML(`
    <div class="card center">
      <h1 class="h1-as-h2">📥 ${tf('backupConfirmTitle','Restaurer cette sauvegarde ?')}</h1>
      ${imp.exportedAt ? `<p class="small">${tf('backupExportedOn','Sauvegarde du')} <strong>${formatBackupDate(imp.exportedAt)}</strong></p>` : ''}
      <div class="grid2" style="margin:10px 0;">
        <div class="stat-tile"><span class="stat-tile-num">${s.slots}</span><span class="stat-tile-label">${tf('backupSlotsInFile','emplacement(s) occupé(s)')}</span></div>
        <div class="stat-tile"><span class="stat-tile-num">${s.careers}</span><span class="stat-tile-label">${tf('backupCareersInFile','carrière(s) terminée(s)')}</span></div>
      </div>
      ${s.riders.length ? `<p class="small">🚴 ${s.riders.map(escapeHtml).join(' · ')}</p>` : ''}
      <p>${tf('backupConfirmWarn',"Elle <strong>remplacera toute ta progression actuelle</strong> sur cet appareil. Pense à exporter d'abord ta progression actuelle si tu veux la garder.")}</p>
      <button class="btn" style="background:var(--red);box-shadow:0 6px 0 #C23B3B, 0 10px 20px -8px rgba(194,59,59,0.45);" onclick="applyImport()">${tf('backupConfirmBtn','Remplacer ma progression')}</button>
      <button class="btn ghost" onclick="cancelImport()">${tf('cancel','← Annuler')}</button>
    </div>
  `);
}

function cancelImport(){
  PENDING_IMPORT = null;
  renderBackupScreen();
}

function applyImport(){
  const imp = PENDING_IMPORT;
  if(!imp) return renderBackupScreen();
  try {
    backupKeys().forEach(k=>localStorage.removeItem(k));
    Object.keys(imp.data).forEach(k=>localStorage.setItem(k, imp.data[k]));
  } catch(e){
    BACKUP_MESSAGE = {ok:false, text: '⚠️ '+tf('backupErrWrite',"Ton navigateur a refusé l'écriture (stockage plein ou bloqué).")};
    PENDING_IMPORT = null;
    renderBackupScreen();
    return;
  }
  trackEvent('backup_import');
  /* Rechargement complet : le chargement habituel (migrations, compléments de champs,
     déblocages) s'applique ainsi aux données importées comme à n'importe quelle visite. */
  location.reload();
}
