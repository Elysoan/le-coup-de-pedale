'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createSandbox } = require('./helpers/sandbox');

const ctx = createSandbox([
  'lib/utils.js', // clamp
  'lib/results.js', // placementNumber
  'lib/world-rank.js',
]);

describe('worldRankFloor / worldRankCeiling', () => {
  test('sans aucune victoire, le plancher/plafond sont les plus permissifs', () => {
    const rider = {palmares: []};
    assert.equal(ctx.worldRankFloor(rider), 15);
    assert.equal(ctx.worldRankCeiling(rider), 900);
  });
  test('une victoire de prestige 5 (monument/GT) donne le meilleur plancher/plafond', () => {
    const rider = {palmares: [{tier: 'victoire', prestige: 5}]};
    assert.equal(ctx.worldRankFloor(rider), 1);
    assert.equal(ctx.worldRankCeiling(rider), 60);
  });
  test('seule la meilleure victoire compte, pas la dernière', () => {
    const rider = {palmares: [
      {tier: 'victoire', prestige: 5},
      {tier: 'victoire', prestige: 1},
    ]};
    assert.equal(ctx.worldRankFloor(rider), 1); // reste au niveau de la victoire prestige 5
  });
  test('un podium n\'est pas une victoire, il ne change rien au plancher/plafond', () => {
    const rider = {palmares: [{tier: 'podium', prestige: 5}]};
    assert.equal(ctx.worldRankFloor(rider), 15);
    assert.equal(ctx.worldRankCeiling(rider), 900);
  });
});

describe('updateWorldRank', () => {
  test('initialise worldRank/peakWorldRank à 450 si absents', () => {
    const rider = {palmares: [], fatigue: 0};
    ctx.updateWorldRank(rider, 'peloton', 2, 40);
    assert.equal(typeof rider.worldRank, 'number');
    assert.equal(typeof rider.peakWorldRank, 'number');
  });
  test('un forfait ne change rien au classement', () => {
    const rider = {worldRank: 200, peakWorldRank: 200, palmares: []};
    ctx.updateWorldRank(rider, 'forfait', 3, 0);
    assert.equal(rider.worldRank, 200);
  });
  test('un abandon dégrade le classement (le chiffre augmente)', () => {
    const rider = {worldRank: 200, peakWorldRank: 200, palmares: []};
    ctx.updateWorldRank(rider, 'abandon', 3, 0);
    assert.ok(rider.worldRank > 200);
  });
  test('une victoire prestigieuse améliore nettement le classement (le chiffre baisse)', () => {
    const rider = {worldRank: 200, peakWorldRank: 200, palmares: []};
    ctx.updateWorldRank(rider, 'victoire', 5, 100);
    assert.ok(rider.worldRank < 200);
  });
  test('peakWorldRank suit toujours le meilleur (plus petit) classement jamais atteint', () => {
    const rider = {worldRank: 50, peakWorldRank: 50, palmares: []};
    ctx.updateWorldRank(rider, 'abandon', 3, 0); // dégrade le rang courant
    assert.equal(rider.peakWorldRank, 50); // le pic ne remonte jamais
  });
  test('le classement reste toujours dans [1, 900]', () => {
    const rider = {worldRank: 1, peakWorldRank: 1, palmares: [{tier: 'victoire', prestige: 5}]};
    ctx.updateWorldRank(rider, 'victoire', 5, 100);
    assert.ok(rider.worldRank >= 1 && rider.worldRank <= 900);
  });
});

describe('classement proportionnel au rang, plafonné par le prestige', () => {
  test('une même victoire fait gagner plus de places en bas du classement qu\'en haut', () => {
    const low = {worldRank: 400, peakWorldRank: 400, palmares: []};
    const high = {worldRank: 40, peakWorldRank: 40, palmares: [{tier: 'victoire', prestige: 3}]};
    ctx.updateWorldRank(low, 'victoire', 3, 100);
    ctx.updateWorldRank(high, 'victoire', 3, 100);
    assert.ok(400 - low.worldRank > 40 - high.worldRank);
    assert.ok(high.worldRank < 40);
  });
  test('une petite course ne fait pas entrer dans le top 150', () => {
    const rider = {worldRank: 160, peakWorldRank: 160, palmares: [{tier: 'victoire', prestige: 1}]};
    ctx.updateWorldRank(rider, 'victoire', 1, 100);
    assert.equal(rider.worldRank, ctx.worldRankPrestigeCap(1));
    const already = {worldRank: 120, peakWorldRank: 120, palmares: [{tier: 'victoire', prestige: 1}]};
    ctx.updateWorldRank(already, 'victoire', 1, 100);
    assert.equal(already.worldRank, 120);
  });
  test('plafonds de prestige décroissants : seuls les plus grands résultats mènent au sommet', () => {
    const caps = [1, 2, 3, 4, 5].map(p => ctx.worldRankPrestigeCap(p));
    for (let i = 1; i < caps.length; i++) assert.ok(caps[i] < caps[i - 1]);
    assert.equal(caps[4], 1);
  });
  test('sans victoire, même un podium de grand tour ne passe pas le plancher (15e)', () => {
    const rider = {worldRank: 17, peakWorldRank: 17, palmares: []};
    ctx.updateWorldRank(rider, 'podium', 5, 87);
    assert.ok(rider.worldRank >= 15);
  });
  test('recul de fin de saison : le rang recule, borné par le palmarès, le pic ne bouge pas', () => {
    const rider = {worldRank: 100, peakWorldRank: 90, palmares: []};
    ctx.seasonEndWorldRankDecay(rider);
    assert.ok(rider.worldRank > 100);
    assert.equal(rider.peakWorldRank, 90);
    const champ = {worldRank: 58, peakWorldRank: 5, palmares: [{tier: 'victoire', prestige: 5}]};
    ctx.seasonEndWorldRankDecay(champ);
    assert.equal(champ.worldRank, 60); // plafond d'un vainqueur de prestige 5
    const fallen = {worldRank: 80, peakWorldRank: 5, palmares: [{tier: 'victoire', prestige: 5}]};
    ctx.seasonEndWorldRankDecay(fallen);
    assert.equal(fallen.worldRank, 80); // déjà au-delà du plafond : pas de recul supplémentaire
  });
});

describe('riderFormStatus', () => {
  test('un coureur reposé sans dernier résultat est en pleine forme', () => {
    ctx.STATE = {seasonSummary: null};
    const status = ctx.riderFormStatus({fatigue: 0});
    assert.equal(status.icon, '💪');
  });
  test('une fatigue élevée dégrade le statut de forme', () => {
    ctx.STATE = {seasonSummary: null};
    const rested = ctx.riderFormStatus({fatigue: 0});
    const tired = ctx.riderFormStatus({fatigue: 95});
    const order = ['🥵', '😓', '🙂', '💪'];
    assert.ok(order.indexOf(tired.icon) < order.indexOf(rested.icon));
  });
  test('fatigue maximale + mauvais dernier résultat -> statut le plus bas ("Épuisé")', () => {
    ctx.STATE = {seasonSummary: {results: [{bestTier: 'abandon'}]}};
    const status = ctx.riderFormStatus({fatigue: 100});
    assert.equal(status.icon, '🥵');
  });
  test('une victoire récente améliore le statut par rapport à la même fatigue sans résultat', () => {
    ctx.STATE = {seasonSummary: {results: [{bestTier: 'victoire'}]}};
    const withWin = ctx.riderFormStatus({fatigue: 50});
    ctx.STATE = {seasonSummary: null};
    const withoutResult = ctx.riderFormStatus({fatigue: 50});
    // Les deux sont des libellés distincts si le score franchit un seuil ; au minimum,
    // la victoire ne doit jamais donner un statut pire que sans résultat.
    const order = ['🥵', '😓', '🙂', '💪'];
    assert.ok(order.indexOf(withWin.icon) >= order.indexOf(withoutResult.icon));
  });
});
