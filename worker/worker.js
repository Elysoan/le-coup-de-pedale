/* API du classement mondial du Coup de Pédale — Cloudflare Worker + D1.
   Classement mondial : POST /submit (enregistre un score) et GET /leaderboard (top N).
   Défi de la semaine : POST /weekly/submit et GET /weekly/leaderboard?week=2026-W51.
   Aucune authentification : la protection repose sur une validation de plausibilité
   des valeurs reçues et un rate-limit par IP, pas sur CORS (CORS ne protège que les
   requêtes venant d'un navigateur, pas un script qui appelle l'API directement). */

const ALLOWED_STYLES = ['grimpeur', 'sprinteur', 'rouleur', 'puncheur', 'polyvalent'];
const MAX_NAME_LEN = 40;
const RATE_LIMIT_SECONDS = 60;

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders() },
  });
}

function isPlausible(body) {
  if (typeof body.riderName !== 'string' || body.riderName.trim().length === 0) return false;
  if (!ALLOWED_STYLES.includes(body.styleId)) return false;
  if (typeof body.countryCode !== 'string' || body.countryCode.length !== 2) return false;
  const nums = [body.wins, body.podiums, body.stageWins, body.finalReputation, body.seasons, body.score];
  if (nums.some(n => typeof n !== 'number' || !Number.isFinite(n) || n < 0)) return false;
  if (body.wins > 300 || body.podiums > 400 || body.stageWins > 300) return false;
  if (body.finalReputation > 100) return false;
  if (body.seasons > 25) return false;
  if (body.bestRank !== undefined && body.bestRank !== null) {
    if (typeof body.bestRank !== 'number' || body.bestRank < 1) return false;
  }
  return true;
}

/* ---- Défi de la semaine ----
   Même calcul de semaine ISO (UTC) que lib/challenges.js côté jeu. Un score est accepté
   pour la semaine en cours, ou pour la précédente pendant WEEKLY_GRACE_HOURS après le
   lundi (une carrière commencée dimanche soir peut se terminer lundi matin). */
const WEEKLY_SEASONS = 5;
const WEEKLY_GRACE_HOURS = 48;
const WEEK_ID_RE = /^\d{4}-W\d{2}$/;

function isoWeekId(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return d.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
}

function acceptedWeekIds(now) {
  const ids = [isoWeekId(now)];
  const earlier = new Date(now.getTime() - WEEKLY_GRACE_HOURS * 3600 * 1000);
  const prev = isoWeekId(earlier);
  if (!ids.includes(prev)) ids.push(prev);
  return ids;
}

function isPlausibleWeekly(body) {
  if (!isPlausible(body)) return false;
  if (typeof body.weekId !== 'string' || !WEEK_ID_RE.test(body.weekId)) return false;
  if (body.seasons > WEEKLY_SEASONS) return false;
  if (body.wins > 80 || body.podiums > 120 || body.stageWins > 80) return false;
  if (typeof body.objectiveMet !== 'boolean') return false;
  return true;
}

/* Rate-limit partagé avec /submit : renvoie true si l'IP a soumis trop récemment. */
async function isRateLimited(env, ip, now) {
  const rl = await env.DB.prepare('SELECT last_submit FROM rate_limit WHERE ip = ?').bind(ip).first();
  if (!rl) return false;
  return (now.getTime() - new Date(rl.last_submit).getTime()) / 1000 < RATE_LIMIT_SECONDS;
}

async function touchRateLimit(env, ip, now) {
  await env.DB.prepare(
    `INSERT INTO rate_limit (ip, last_submit) VALUES (?, ?)
     ON CONFLICT(ip) DO UPDATE SET last_submit = excluded.last_submit`
  ).bind(ip, now.toISOString()).run();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders() });
    }

    if (url.pathname === '/leaderboard' && request.method === 'GET') {
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10) || 50));
      const styleParam = url.searchParams.get('style');
      const style = ALLOWED_STYLES.includes(styleParam) ? styleParam : null;
      const countryParam = url.searchParams.get('country');
      const country = (typeof countryParam === 'string' && /^[A-Za-z]{2}$/.test(countryParam))
        ? countryParam.toUpperCase() : null;

      // Filtres combinables : style et pays peuvent s'appliquer ensemble (ex. grimpeurs français).
      const conditions = [];
      const params = [];
      if (style) { conditions.push('style_id = ?'); params.push(style); }
      if (country) { conditions.push('country_code = ?'); params.push(country); }
      const whereClause = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
      params.push(limit);

      const { results } = await env.DB.prepare(
        `SELECT rider_name, style_id, country_code, wins, podiums, stage_wins,
                final_reputation, seasons, best_rank, score, submitted_at
         FROM leaderboard${whereClause} ORDER BY score DESC LIMIT ?`
      ).bind(...params).all();
      return json({ entries: results });
    }

    if (url.pathname === '/weekly/leaderboard' && request.method === 'GET') {
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10) || 50));
      const weekParam = url.searchParams.get('week');
      const week = (typeof weekParam === 'string' && WEEK_ID_RE.test(weekParam)) ? weekParam : isoWeekId(new Date());
      const { results } = await env.DB.prepare(
        `SELECT rider_name, style_id, country_code, wins, podiums, stage_wins,
                final_reputation, seasons, best_rank, objective_met, score, submitted_at
         FROM weekly_leaderboard WHERE week_id = ? ORDER BY score DESC, submitted_at ASC LIMIT ?`
      ).bind(week, limit).all();
      return json({ week, entries: results });
    }

    if (url.pathname === '/weekly/submit' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch (e) {
        return json({ error: 'invalid_json' }, 400);
      }
      if (!isPlausibleWeekly(body)) return json({ error: 'invalid_data' }, 400);
      const now = new Date();
      if (!acceptedWeekIds(now).includes(body.weekId)) return json({ error: 'week_closed' }, 400);

      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (await isRateLimited(env, ip, now)) return json({ error: 'rate_limited' }, 429);

      const scoreValue = Math.round(body.score);
      await env.DB.prepare(
        `INSERT INTO weekly_leaderboard
           (week_id, rider_name, style_id, country_code, wins, podiums, stage_wins, final_reputation, seasons, best_rank, objective_met, score)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        body.weekId,
        String(body.riderName).trim().slice(0, MAX_NAME_LEN),
        body.styleId,
        body.countryCode.toUpperCase(),
        Math.round(body.wins),
        Math.round(body.podiums),
        Math.round(body.stageWins || 0),
        Math.round(body.finalReputation),
        Math.round(body.seasons),
        body.bestRank ? Math.round(body.bestRank) : null,
        body.objectiveMet ? 1 : 0,
        scoreValue
      ).run();
      await touchRateLimit(env, ip, now);

      const rankRow = await env.DB.prepare(
        'SELECT COUNT(*) + 1 AS rank FROM weekly_leaderboard WHERE week_id = ? AND score > ?'
      ).bind(body.weekId, scoreValue).first();
      return json({ ok: true, rank: rankRow ? rankRow.rank : null });
    }

    if (url.pathname === '/submit' && request.method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch (e) {
        return json({ error: 'invalid_json' }, 400);
      }
      if (!isPlausible(body)) return json({ error: 'invalid_data' }, 400);

      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const now = new Date();
      const rl = await env.DB.prepare('SELECT last_submit FROM rate_limit WHERE ip = ?').bind(ip).first();
      if (rl) {
        const elapsedSeconds = (now.getTime() - new Date(rl.last_submit).getTime()) / 1000;
        if (elapsedSeconds < RATE_LIMIT_SECONDS) {
          return json({ error: 'rate_limited' }, 429);
        }
      }

      await env.DB.prepare(
        `INSERT INTO leaderboard
           (rider_name, style_id, country_code, wins, podiums, stage_wins, final_reputation, seasons, best_rank, score)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        String(body.riderName).trim().slice(0, MAX_NAME_LEN),
        body.styleId,
        body.countryCode.toUpperCase(),
        Math.round(body.wins),
        Math.round(body.podiums),
        Math.round(body.stageWins || 0),
        Math.round(body.finalReputation),
        Math.round(body.seasons),
        body.bestRank ? Math.round(body.bestRank) : null,
        Math.round(body.score)
      ).run();

      await env.DB.prepare(
        `INSERT INTO rate_limit (ip, last_submit) VALUES (?, ?)
         ON CONFLICT(ip) DO UPDATE SET last_submit = excluded.last_submit`
      ).bind(ip, now.toISOString()).run();

      const scoreValue = Math.round(body.score);
      const rankRow = await env.DB.prepare(
        'SELECT COUNT(*) + 1 AS rank FROM leaderboard WHERE score > ?'
      ).bind(scoreValue).first();

      return json({ ok: true, rank: rankRow ? rankRow.rank : null });
    }

    return json({ error: 'not_found' }, 404);
  },
};
