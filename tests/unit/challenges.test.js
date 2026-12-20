'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('vm');
const { createSandbox } = require('./helpers/sandbox');

const ctx = createSandbox([
  'lib/utils.js',
  'data/countries.js',
  'data/styles.js',
  'data/teams.js',
  'data/races.js', // RACE_DEFS()
  'lib/challenges.js',
]);

describe('isoWeekId', () => {
  test('respecte les cas limites de la norme ISO 8601', () => {
    assert.equal(ctx.isoWeekId(new Date(Date.UTC(2026, 11, 19))), '2026-W51'); // samedi
    assert.equal(ctx.isoWeekId(new Date(Date.UTC(2026, 11, 21))), '2026-W52'); // lundi
    assert.equal(ctx.isoWeekId(new Date(Date.UTC(2027, 0, 1))), '2026-W53');   // vendredi 1er janvier : semaine 53 de 2026
    assert.equal(ctx.isoWeekId(new Date(Date.UTC(2027, 0, 4))), '2027-W01');
    assert.equal(ctx.isoWeekId(new Date(Date.UTC(2024, 11, 30))), '2025-W01'); // lundi 30/12/2024
  });
  test('change de semaine le lundi à 00:00 UTC', () => {
    assert.equal(ctx.isoWeekId(new Date('2026-12-20T23:59:59Z')), '2026-W51');
    assert.equal(ctx.isoWeekId(new Date('2026-12-21T00:00:00Z')), '2026-W52');
  });
  test('previousWeekId et weekStartUTC', () => {
    assert.equal(ctx.previousWeekId(new Date(Date.UTC(2027, 0, 5))), '2026-W53');
    assert.equal(ctx.weekStartUTC(new Date('2026-12-19T15:00:00Z')).toISOString(), '2026-12-14T00:00:00.000Z');
  });
});

describe('générateur déterministe', () => {
  test('mulberry32 : même graine, même suite ; valeurs dans [0, 1[', () => {
    const a = ctx.mulberry32(42), b = ctx.mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      assert.equal(x, b());
      assert.ok(x >= 0 && x < 1);
    }
  });
  test('withSeededRandom remplace Math.random puis le restaure, même en cas d\'erreur', () => {
    // Le code du jeu tourne dans le contexte vm : c'est SON Math.random qui est remplacé.
    const SandboxMath = vm.runInContext('Math', ctx);
    const original = SandboxMath.random;
    const r1 = ctx.withSeededRandom(7, () => [SandboxMath.random(), SandboxMath.random()]);
    const r2 = ctx.withSeededRandom(7, () => [SandboxMath.random(), SandboxMath.random()]);
    assert.deepEqual(r1, r2);
    assert.equal(SandboxMath.random, original);
    assert.throws(() => ctx.withSeededRandom(7, () => { throw new Error('boom'); }));
    assert.equal(SandboxMath.random, original);
  });
});

describe('pickWeeklySetup', () => {
  const setupFor = w => ctx.pickWeeklySetup(w, ctx.STYLES, ctx.COUNTRIES, ctx.TEAMS);
  test('identique pour une même semaine, valide, équipe Continentale', () => {
    const a = setupFor('2026-W51'), b = setupFor('2026-W51');
    assert.deepEqual(a, b);
    assert.ok(ctx.STYLES.some(s => s.id === a.styleId));
    assert.ok(ctx.COUNTRIES.some(c => c.code === a.countryCode));
    assert.equal(ctx.TEAMS.find(t => t.id === a.teamId).tier, 'Continentale');
    assert.ok(ctx.WEEKLY_OBJECTIVE_IDS.includes(a.objId));
  });
  test('objectif toujours tiré parmi ceux adaptés au style de la semaine', () => {
    const seen = new Set();
    for (let w = 1; w <= 200; w++) {
      const s = setupFor('2027-W' + w);
      assert.ok(ctx.weeklyObjectivesFor(s.styleId).includes(s.objId), `${s.styleId} / ${s.objId}`);
      seen.add(s.objId);
    }
    assert.deepEqual([...seen].sort(), [...ctx.WEEKLY_OBJECTIVE_IDS].sort());
  });
  test('chaque style a au moins 2 objectifs, tous connus de challengeObjCheck et nommés', () => {
    ctx.STYLES.forEach(st => {
      const ids = ctx.weeklyObjectivesFor(st.id);
      assert.ok(ids.length >= 2, st.id);
      ids.forEach(id => assert.ok(ctx.WEEKLY_OBJECTIVE_IDS.includes(id), id));
    });
  });
  test('varie d\'une semaine à l\'autre', () => {
    const keys = new Set();
    for (let w = 1; w <= 20; w++) {
      const s = setupFor('2027-W' + String(w).padStart(2, '0'));
      keys.add(s.styleId + s.countryCode + s.teamId + s.objId);
    }
    assert.ok(keys.size >= 15, `seulement ${keys.size} tirages distincts sur 20 semaines`);
  });
});

describe('challengeObjCheck', () => {
  const rider = (o) => Object.assign({palmares: [], stageWins: 0, season: 1, worldRank: 450, peakWorldRank: 450}, o);
  test('objectifs de victoire par type (champ type, ou retrouvé via RACE_DEFS)', () => {
    assert.equal(ctx.challengeObjCheck('win_grandtour', rider({palmares: [{tier: 'victoire', raceId: 'tdf'}]})), true);
    assert.equal(ctx.challengeObjCheck('win_grandtour', rider({palmares: [{tier: 'podium', raceId: 'tdf'}]})), false);
    assert.equal(ctx.challengeObjCheck('win_classique', rider({palmares: [{tier: 'victoire', type: 'classique', raceId: '?'}]})), true);
    assert.equal(ctx.challengeObjCheck('podium_monument', rider({palmares: [{tier: 'podium', type: 'monument'}]})), true);
    const semi = {tier: 'victoire', type: 'semitour'};
    assert.equal(ctx.challengeObjCheck('win_2semitours', rider({palmares: [semi]})), false);
    assert.equal(ctx.challengeObjCheck('win_2semitours', rider({palmares: [semi, {tier: 'podium', type: 'semitour'}]})), false);
    assert.equal(ctx.challengeObjCheck('win_2semitours', rider({palmares: [semi, semi]})), true);
  });
  test('compteurs et classements', () => {
    assert.equal(ctx.challengeObjCheck('win_3races', rider({palmares: [1, 2, 3].map(() => ({tier: 'victoire', type: 'crit'}))})), true);
    assert.equal(ctx.challengeObjCheck('stage_win', rider({stageWins: 1})), true);
    assert.equal(ctx.challengeObjCheck('top100_peak', rider({worldRank: 300, peakWorldRank: 90})), true);
    assert.equal(ctx.challengeObjCheck('top50_world', rider({worldRank: 60, peakWorldRank: 10})), false);
    assert.equal(ctx.challengeObjCheck('survive_8', rider({season: 9})), true);
  });
  test('id inconnu ou coureur absent : échec, sans planter', () => {
    assert.equal(ctx.challengeObjCheck('nope', rider({})), false);
    assert.equal(ctx.challengeObjCheck('win_3races', null), false);
  });
  test('weeklyScore ajoute le bonus seulement si l\'objectif est rempli', () => {
    assert.equal(ctx.weeklyScore(120, false), 120);
    assert.equal(ctx.weeklyScore(120, true), 120 + ctx.WEEKLY_OBJECTIVE_BONUS);
  });
});
