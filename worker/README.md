# Classement mondial — backend Cloudflare Worker

Petite API sans serveur à gérer, sur le plan gratuit de Cloudflare, qui stocke les
scores publiés depuis le jeu et sert le top N.

- `POST /submit` : enregistre le score d'une carrière terminée.
- `GET /leaderboard?limit=50&style=grimpeur&country=FR` : renvoie les meilleurs
  scores. Deux paramètres optionnels, combinables : `style` (valeurs possibles :
  `grimpeur`, `sprinteur`, `rouleur`, `puncheur`, `polyvalent`) et `country`
  (code pays à 2 lettres, ex. `FR`, `BE`, `IT`). Omis ou invalide, chaque
  paramètre est simplement ignoré — le classement reste alors non filtré sur
  cette dimension.
- `POST /weekly/submit` : enregistre le score d'une carrière du défi de la semaine
  (accepté pour la semaine en cours, ou la précédente pendant 48 h après le lundi).
- `GET /weekly/leaderboard?limit=50&week=2026-W51` : classement d'une semaine ISO
  (semaine en cours si `week` est omis ou invalide).

Aucun compte joueur, aucune authentification — juste une validation de plausibilité
des valeurs reçues et une limite d'une soumission par minute et par IP.

## Déploiement (à faire une seule fois, depuis ton compte Cloudflare)

1. Installer l'outil en ligne de commande Cloudflare et se connecter :
   ```bash
   npm install -g wrangler
   wrangler login
   ```
   (ouvre une page dans le navigateur pour créer/connecter un compte Cloudflare gratuit — pas besoin de carte bancaire pour ce plan)

2. Créer la base de données D1 :
   ```bash
   cd worker
   wrangler d1 create coupdepedale
   ```
   La commande affiche un bloc avec un `database_id` — colle cette valeur dans
   `wrangler.toml`, à la place de `REPLACE_AFTER_WRANGLER_D1_CREATE`.

3. Créer les tables :
   ```bash
   wrangler d1 execute coupdepedale --remote --file=./schema.sql
   ```

4. Déployer le Worker :
   ```bash
   wrangler deploy
   ```
   La commande affiche l'URL publique du Worker, du type :
   `https://coupdepedale-api.<ton-sous-domaine>.workers.dev`

5. Dans `index.html`, remplacer la valeur de la constante `LEADERBOARD_API_URL`
   (recherche `REPLACE_WITH_WORKER_URL`) par cette URL. Tant que cette constante
   n'est pas une URL valide, le classement reste entièrement masqué dans le jeu
   (bouton "Publier au classement" et écran "Classement mondial" absents) — aucun
   risque d'afficher une fonctionnalité cassée en attendant le déploiement.

## Optionnel : URL avec ton propre domaine

Par défaut l'étape 4 donne une URL en `*.workers.dev`, qui fonctionne très bien
telle quelle. Pour avoir une URL du type `api.lecoupdepedale.com` à la place, il
faut faire pointer les *nameservers* du domaine (acheté chez OVH) vers Cloudflare
— gratuit, tu restes propriétaire du domaine chez OVH, seule la gestion DNS
change de prestataire. Cette étape est indépendante du reste et peut se faire
plus tard sans rien changer au code.

## Maintenance

- Pas de serveur à surveiller ni à mettre à jour.
- Pour voir le contenu de la base : `wrangler d1 execute coupdepedale --remote --command="SELECT * FROM leaderboard ORDER BY score DESC LIMIT 20;"`
- Pour modérer/supprimer une entrée : `wrangler d1 execute coupdepedale --remote --command="DELETE FROM leaderboard WHERE id = <id>;"`

## Mettre à jour un Worker déjà déployé

### Automatiquement, via GitHub Actions (recommandé)

Le workflow `.github/workflows/deploy-worker.yml` redéploie le Worker tout seul à
chaque modification de `worker/` arrivée sur `main` : il retrouve l'identifiant de la
base D1 par son nom, ré-applique `schema.sql`, publie le Worker puis vérifie que
`/leaderboard` et `/weekly/leaderboard` répondent. Il se lance aussi à la demande
(onglet **Actions** → *Déploiement du worker* → **Run workflow**).

À faire une seule fois :

1. Sur le tableau de bord Cloudflare : **My Profile → API Tokens → Create Token →
   Custom token**, avec les permissions **Account › Workers Scripts › Edit** et
   **Account › D1 › Edit** sur ton compte. Copier le jeton affiché.
2. Noter l'**Account ID** (colonne de droite de la page *Workers & Pages*).
3. Sur GitHub, dans le dépôt : **Settings → Secrets and variables → Actions →
   New repository secret**, créer `CLOUDFLARE_API_TOKEN` (le jeton) et
   `CLOUDFLARE_ACCOUNT_ID` (l'identifiant de compte).

Le jeton reste dans les secrets GitHub : il n'apparaît ni dans les journaux ni dans le
dépôt. Pour le révoquer, le supprimer côté Cloudflare.

### À la main

Après toute modification de `worker.js` ou `schema.sql` (par exemple le filtre par
style), redéployer depuis `worker/` :

```bash
wrangler d1 execute coupdepedale --remote --file=./schema.sql   # ré-applique le schéma (sans danger, IF NOT EXISTS)
wrangler deploy                                                  # publie la nouvelle version du Worker
```

Tant que ce redéploiement n'a pas été fait, `index.html` continue de fonctionner
normalement : le paramètre `style` est simplement ignoré côté serveur (le
classement affiché reste "tous styles confondus" même après avoir cliqué sur un
filtre) — aucune régression, juste la fonctionnalité de filtre inactive.

### Défi de la semaine (décembre 2026)

Le défi de la semaine ajoute la table `weekly_leaderboard` et les routes `/weekly/*`.
Les deux commandes ci-dessus suffisent (le schéma ne fait qu'ajouter une table).
Tant qu'elles n'ont pas été lancées, le défi reste jouable dans le jeu : seul le
classement de la semaine affiche « pas encore ouvert sur le serveur » et la
publication du score échoue proprement (le joueur peut réessayer plus tard, son
score reste en attente sur son appareil pendant la semaine).

- Voir le classement d'une semaine : `wrangler d1 execute coupdepedale --remote --command="SELECT * FROM weekly_leaderboard WHERE week_id = '2026-W51' ORDER BY score DESC LIMIT 20;"`
