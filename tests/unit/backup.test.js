'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createSandbox } = require('./helpers/sandbox');

const ctx = createSandbox(['lib/backup.js']);
const KEYS = ['coupDePedale_global_v1', 'coupDePedale_slots_v1', 'coupDePedale_settings_v1', 'coupDePedale_weekly_v1'];

function fakeStorage(init){
  const m = new Map(Object.entries(init || {}));
  return {getItem: k => (m.has(k) ? m.get(k) : null)};
}

const SLOTS = JSON.stringify([{state: {rider: {name: 'Léa Martin'}}, creation: {}}, null, null]);
const GLOBAL = JSON.stringify({careerHistory: [{name: 'A'}, {name: 'B'}]});

describe('buildBackup / parseBackup', () => {
  test('aller-retour complet : les valeurs brutes sont restituées à l\'identique', () => {
    const storage = fakeStorage({coupDePedale_slots_v1: SLOTS, coupDePedale_global_v1: GLOBAL, autre_cle: '"x"'});
    const backup = ctx.buildBackup(storage, KEYS, new Date('2026-12-19T10:00:00Z'));
    assert.equal(backup.exportedAt, '2026-12-19T10:00:00.000Z');
    assert.equal(backup.data.autre_cle, undefined);
    const res = ctx.parseBackup(JSON.stringify(backup), KEYS);
    assert.equal(res.ok, true);
    assert.equal(res.data.coupDePedale_slots_v1, SLOTS);
    assert.equal(res.data.coupDePedale_global_v1, GLOBAL);
    assert.deepEqual(JSON.parse(JSON.stringify(res.summary)), {slots: 1, careers: 2, riders: ['Léa Martin']});
  });
  test('refuse un fichier qui n\'est pas une sauvegarde du jeu', () => {
    assert.equal(ctx.parseBackup('', KEYS).error, 'empty');
    assert.equal(ctx.parseBackup('pas du json', KEYS).error, 'not_json');
    assert.equal(ctx.parseBackup(JSON.stringify({app: 'autre', data: {}}), KEYS).error, 'not_ours');
  });
  test('refuse une version de format plus récente que le jeu', () => {
    const txt = JSON.stringify({app: 'le-coup-de-pedale', format: 99, data: {coupDePedale_slots_v1: SLOTS}});
    assert.equal(ctx.parseBackup(txt, KEYS).error, 'too_new');
  });
  test('refuse une valeur corrompue plutôt que de l\'écrire', () => {
    const txt = JSON.stringify({app: 'le-coup-de-pedale', format: 1, data: {coupDePedale_slots_v1: '{cassé'}});
    assert.equal(ctx.parseBackup(txt, KEYS).error, 'corrupt');
  });
  test('ignore les clés inconnues ; sans clé connue, la sauvegarde est vide', () => {
    const txt = JSON.stringify({app: 'le-coup-de-pedale', format: 1, data: {inconnue: '1'}});
    assert.equal(ctx.parseBackup(txt, KEYS).error, 'no_data');
  });
  test('nom de fichier daté', () => {
    assert.equal(ctx.backupFileName(new Date(2026, 0, 5)), 'coup-de-pedale-sauvegarde-2026-01-05.json');
  });
});
