/* Mesure de l'équilibrage du défi de la semaine : joue N carrières express (5 saisons,
   équipe Continentale imposée) avec le bot de simulate.js et, en fin de carrière, évalue
   les objectifs hebdomadaires possibles (actuels et anciens) sur le même coureur. Comme challengeObjCheck()
   ne dépend que du palmarès, une seule carrière renseigne tous les objectifs à la fois.
   Les styles tournent (carrière i → STYLES[i % 5]) ; nationalité, équipe et graine du
   coureur sont tirées au hasard, comme d'une semaine à l'autre.

   Usage : node tests/weekly-balance.js [carrières=200] [probaBoutonPrincipal=0.6] [sortie.json]
   Le bot clique au hasard : les taux obtenus sont un plancher, pas ceux d'un bon joueur. */
const { chromium } = require('playwright');
const http = require('http');
const path = require('path');
const fs = require('fs');

const NUM = Number(process.argv[2] || 200);
const PRIMARY_PROB = Number(process.argv[3] || 0.6);
const OUT = process.argv[4] || null;
const REPO_ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function startServer(){
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = decodeURIComponent(req.url.split('?')[0]);
      const filePath = path.join(REPO_ROOT, reqPath === '/' ? '/index.html' : reqPath);
      if (!filePath.startsWith(REPO_ROOT)) { res.writeHead(403); res.end(); return; }
      fs.readFile(filePath, (err, data) => {
        if (err) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

(async () => {
  const server = await startServer();
  const port = server.address().port;
  const launchOpts = process.env.PW_EXEC ? { executablePath: process.env.PW_EXEC } : {};
  const browser = await chromium.launch(launchOpts);
  const page = await browser.newPage({ viewport: { width: 400, height: 850 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e && e.message || e)));
  page.on('dialog', d => d.dismiss());
  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'load' });
  await page.waitForTimeout(3000);

  const t0 = Date.now();
  const result = await page.evaluate(async ({num, primaryProb}) => {
    const BLOCKED = ['renderMainMenu','renderRaceAlmanac','renderTutorialScreen','renderSettingsScreen',
      'renderHallOfFame','renderTrophiesScreen','renderCareerComparator','renderChallenge',
      'renderSeasonHistory','openShareCard','renderCareerJournal','downloadShareCard','nativeShareCard',
      'setLang','setFontSize','toggleHighContrast','toggleReduceMotion','confirmDeleteSlot','resetGame',
      'toggleCalMonth','toggleHelp','startChallenge','startWeeklyChallenge',
      'renderWeeklyChallenge','renderWeeklyLeaderboard','publishWeeklyScore',
      'renderBackupScreen','exportSave','dismissWhatsNew','renderChangelog'];
    const ALL_IDS = ['win_3races','win_classique','win_semitour','win_2semitours','stage_win','top100_peak','podium_monument'];
    const cont = TEAMS.filter(t => t.tier === 'Continentale');
    const rnd = arr => arr[Math.floor(Math.random() * arr.length)];
    const out = [];
    resetGame();
    for (let i = 0; i < num; i++){
      const style = STYLES[i % STYLES.length];
      const setup = { weekId: '2026-W01', styleId: style.id, countryCode: rnd(COUNTRIES).code,
        teamId: rnd(cont).id, objId: 'win_3races', seed: (Math.random() * 4294967296) >>> 0 };
      currentWeeklySetup = () => setup;
      SLOTS[0] = null; SLOTS[1] = null; SLOTS[2] = null;
      WEEKLY.attempts = {};
      let steps = 0, crashed = null, lastKey = null, same = 0;
      try { startWeeklyChallenge(); } catch(e){ crashed = 'start: ' + e.message; }
      while (!crashed && steps < 3000){
        if (STATE && STATE.rider && STATE.rider.retired) break;
        const key = (STATE && STATE._screen) + ':' + (STATE && STATE.rider && STATE.rider.season);
        same = key === lastKey ? same + 1 : 0; lastKey = key;
        if (same > 150) { crashed = 'stuck ' + key; break; }
        const cand = Array.from(document.querySelectorAll('#app [onclick]:not([disabled])'))
          .filter(el => !BLOCKED.some(fn => (el.getAttribute('onclick') || '').indexOf(fn + '(') === 0));
        if (!cand.length) { crashed = 'no candidates ' + key; break; }
        const primary = cand.filter(el => el.tagName === 'BUTTON' && el.classList.contains('btn') && !el.classList.contains('ghost'));
        const pool = (primary.length && Math.random() < primaryProb) ? primary : cand;
        const attr = rnd(pool).getAttribute('onclick') || '';
        try { (0, eval)(attr); } catch(e){ crashed = e.message + ' @ ' + attr; break; }
        steps++;
        if (steps % 25 === 0) await new Promise(r => setTimeout(r, 0));
      }
      const r = STATE && STATE.rider;
      const row = { style: style.id, team: setup.teamId, steps, crashed };
      if (r){
        const wins = (r.palmares || []).filter(p => p.tier === 'victoire');
        row.retired = !!r.retired;
        row.reason = r.retireReason || null;
        row.seasons = (r.season || 1) - 1;
        row.wins = wins.length;
        row.winTypes = wins.map(p => _palmaresType(p));
        row.podiumTypes = (r.palmares || []).filter(p => p.tier === 'podium').map(p => _palmaresType(p));
        row.stageWins = r.stageWins || 0;
        row.peakRank = r.peakWorldRank || r.worldRank;
        row.endTeamTier = (TEAMS.find(t => t.id === r.teamId) || {}).tier || null;
        row.obj = {};
        ALL_IDS.forEach(id => { row.obj[id] = challengeObjCheck(id, r); });
        row.drawnOk = weeklyObjectivesFor(style.id).map(id => row.obj[id]);
        const cr = window._creation || {};
        row.score = cr.weekly && typeof cr.weekly.score === 'number' ? cr.weekly.score : null;
      }
      out.push(row);
      try { resetGame(); } catch(e){}
    }
    return out;
  }, { num: NUM, primaryProb: PRIMARY_PROB });

  await browser.close(); server.close();
  const secs = Math.round((Date.now() - t0) / 1000);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(result, null, 1));

  const ok = result.filter(r => !r.crashed && r.retired);
  const ids = Object.keys((ok[0] || {}).obj || {});
  const styles = [...new Set(result.map(r => r.style))];
  const pct = (rows, id) => rows.length ? Math.round(100 * rows.filter(r => r.obj[id]).length / rows.length) + '%' : '-';
  console.log(`${result.length} carrières en ${secs}s · terminées ${ok.length} · crash/bloquées ${result.filter(r=>r.crashed).length} · pageErrors ${pageErrors.length} · probaBouton ${PRIMARY_PROB}`);
  console.log('Fin de carrière :', JSON.stringify(ok.reduce((a, r) => (a[r.reason] = (a[r.reason]||0)+1, a), {})));
  console.log(['objectif'.padEnd(16), 'TOUS', ...styles.map(s => s.slice(0, 9))].join('\t'));
  ids.forEach(id => console.log([id.padEnd(16), pct(ok, id), ...styles.map(s => pct(ok.filter(r => r.style === s), id))].join('\t')));
  /* Taux de réussite de l'objectif réellement tiré : chaque objectif du style a la même
     chance d'être tiré, donc moyenne des taux par objectif, puis moyenne sur les styles. */
  const drawn = styles.map(s => { const rs = ok.filter(r => r.style === s); if (!rs.length) return 0;
    const k = rs[0].drawnOk.length; let t = 0; for (let j = 0; j < k; j++) t += rs.filter(r => r.drawnOk[j]).length / rs.length; return t / k; });
  console.log(['OBJECTIF TIRÉ'.padEnd(16), Math.round(100 * drawn.reduce((a, b) => a + b, 0) / drawn.length) + '%', ...drawn.map(d => Math.round(100 * d) + '%')].join('\t'));
  console.log(['n'.padEnd(16), ok.length, ...styles.map(s => ok.filter(r => r.style === s).length)].join('\t'));
})();
