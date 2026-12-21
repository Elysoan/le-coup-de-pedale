/* Service worker du Coup de Pédale — jeu jouable hors-ligne.

   Stratégie :
   - fichiers du jeu (même origine) : réseau d'abord, avec repli sur le cache. Le joueur
     connecté a toujours la dernière version (pas de mélange d'anciens et de nouveaux
     modules), et le cache est rafraîchi à chaque chargement réussi. Si le réseau est
     absent ou trop lent (> NETWORK_TIMEOUT_MS), la version en cache prend le relais.
   - polices Google : cache d'abord (elles ne changent pas), réseau en tâche de fond.
   - tout le reste (classement mondial, statistiques) : jamais intercepté — ces appels
     n'ont pas de sens hors-ligne et le jeu gère déjà leur échec.

   PRECACHE doit lister tous les fichiers chargés par index.html : tests/lint-source.js
   vérifie que chaque <script src> local et chaque fichier de assets/ y figure.
   Changer CACHE_VERSION à chaque modification de cette liste. */

const CACHE_VERSION = 'cdp-v5';
const FONT_CACHE = 'cdp-fonts-v1';
const NETWORK_TIMEOUT_MS = 4000;

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/banner.png',
  'assets/bike-corner.png',
  'assets/icon-512.png',
  'assets/logo.png',
  'assets/illus/f-share.webp',
  'assets/illus/f-splash.webp',
  'assets/illus/m-chute.webp',
  'assets/illus/m-fin.webp',
  'assets/illus/m-podium.webp',
  'assets/illus/m-victoire.webp',
  'assets/illus/t-clm.webp',
  'assets/illus/t-montagne.webp',
  'assets/illus/t-moyenne.webp',
  'assets/illus/t-paves.webp',
  'assets/illus/t-plat.webp',
  'assets/illus/t-vallonne.webp',
  'data/countries.js',
  'data/stat-keys.js',
  'data/i18n.js',
  'screens/lang.js',
  'data/stat-labels.js',
  'data/stat-icons.js',
  'data/name-pools.js',
  'lib/rider-generation.js',
  'data/teammate-archetypes.js',
  'data/teammate-archetype-labels.js',
  'data/teammate-events.js',
  'lib/rivals.js',
  'lib/economy.js',
  'data/teams.js',
  'data/personal-events.js',
  'data/rival-events.js',
  'data/national-events.js',
  'data/styles.js',
  'data/style-badge-colors.js',
  'data/style-badge-icons.js',
  'lib/style-helpers.js',
  'data/races.js',
  'lib/race-data.js',
  'data/tier-order.js',
  'data/tier-label.js',
  'data/tier-value.js',
  'data/tier-narrative.js',
  'lib/results.js',
  'data/injury-reasons.js',
  'data/risk-label.js',
  'lib/utils.js',
  'lib/eligibility.js',
  'lib/season-prep.js',
  'data/buzz-chance-by-prestige.js',
  'data/weather-types.js',
  'lib/weather.js',
  'lib/race-resolution.js',
  'data/risk-fatigue-mult.js',
  'lib/fatigue.js',
  'lib/injury-risk.js',
  'lib/injury.js',
  'lib/progression.js',
  'data/stat-peak-age.js',
  'data/team-tier-order.js',
  'data/style-team-specialty.js',
  'lib/starter-team.js',
  'lib/transfers.js',
  'lib/race-records.js',
  'lib/misc-pure-helpers.js',
  'screens/leaderboard.js',
  'lib/career-legacy.js',
  'lib/challenges.js',
  'lib/career-history.js',
  'data/achievements.js',
  'screens/settings.js',
  'screens/save-slots.js',
  'screens/main-menu.js',
  'lib/backup.js',
  'screens/backup.js',
  'screens/whats-new.js',
  'screens/achievements.js',
  'data/legacy-title-fr.js',
  'data/months.js',
  'data/type-label.js',
  'core/ui.js',
  'lib/stat-display.js',
  'data/global-rating-weights.js',
  'core/rider-cards.js',
  'screens/creation.js',
  'screens/tutorial.js',
  'screens/challenge-mode.js',
  'screens/weekly-challenge.js',
  'screens/records.js',
  'screens/comparator.js',
  'lib/sparkline.js',
  'lib/stage-profiles.js',
  'screens/season-flow.js',
  'data/sponsor-brands.js',
  'screens/mentor-sponsor.js',
  'data/rider-roles.js',
  'data/role-recommended-types.js',
  'data/role-salary-mult.js',
  'lib/role-assignment.js',
  'data/season-objectives.js',
  'lib/season-objectives-logic.js',
  'data/side-challenges.js',
  'data/stage-pairs.js',
  'data/career-cap-types.js',
  'lib/career-caps.js',
  'screens/season-setup.js',
  'data/vestiaire-pool.js',
  'screens/personal-events.js',
  'data/world-events.js',
  'data/pivot-events.js',
  'screens/world-events.js',
  'screens/calendar.js',
  'data/bonus-phase-pool.js',
  'data/rival-race-events.js',
  'data/rival-duel-feedback.js',
  'screens/race-start.js',
  'data/gt-jerseys.js',
  'lib/celebration-theme.js',
  'screens/role-choice.js',
  'data/wacky-choice-labels.js',
  'lib/world-rank.js',
  'screens/current-event.js',
  'data/confrerie-poisse-events.js',
  'data/stage-type-labels.js',
  'screens/race-result.js',
  'data/interview-reactions.js',
  'screens/interview.js',
  'screens/season-end.js',
  'screens/career-end.js',
  'screens/share-card.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      /* cache: 'reload' : contourne le cache HTTP du navigateur pour ne pas pré-cacher une
         version périmée d'un fichier. Un fichier manquant ne bloque pas l'installation
         (sinon un seul 404 empêcherait tout le mode hors-ligne). */
      .then(cache => Promise.all(PRECACHE.map(url =>
        fetch(new Request(url, {cache: 'reload'}))
          .then(res => { if(res.ok) return cache.put(url, res); })
          .catch(() => {})
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(k => k !== CACHE_VERSION && k !== FONT_CACHE)
        .map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function networkFirst(request){
  return caches.open(CACHE_VERSION).then(cache => {
    const network = fetch(request).then(res => {
      if(res && res.ok) cache.put(request, res.clone());
      return res;
    });
    const timeout = new Promise(resolve => setTimeout(resolve, NETWORK_TIMEOUT_MS));
    const fromCache = () => cache.match(request, {ignoreSearch: true})
      .then(hit => hit || (request.mode === 'navigate' ? cache.match('index.html') : undefined));

    /* Réseau lent : si une copie existe en cache, on la sert après le délai, sinon on
       continue d'attendre le réseau. Réseau en échec : repli sur le cache. */
    return Promise.race([
      network.catch(() => null),
      timeout.then(() => fromCache()),
    ]).then(res => res || network.catch(() => fromCache()))
      .then(res => res || fromCache())
      .then(res => res || new Response('Hors-ligne', {status: 503, statusText: 'Offline'}));
  });
}

function cacheFirst(request){
  return caches.open(FONT_CACHE).then(cache => cache.match(request).then(hit => {
    const network = fetch(request).then(res => {
      if(res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
      return res;
    }).catch(() => hit);
    return hit || network;
  }));
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if(request.method !== 'GET') return;
  const url = new URL(request.url);
  if(url.origin === self.location.origin){
    event.respondWith(networkFirst(request));
  } else if(url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'){
    event.respondWith(cacheFirst(request));
  }
});
