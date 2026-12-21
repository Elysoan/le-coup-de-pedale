'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createSandbox } = require('./helpers/sandbox');

const ctx = createSandbox(['data/races.js', 'lib/stage-profiles.js'], {});

describe('profils d\u2019étape', () => {
  test('au moins 3 profils par type, ids uniques, données cohérentes', () => {
    const ids = ctx.STAGE_PROFILES.map(p => p.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const type of Object.keys(ctx.STAGE_PROFILE_TYPES)) {
      assert.ok(ctx.STAGE_PROFILES.filter(p => p.type === type).length >= 3, type);
    }
    ctx.STAGE_PROFILES.forEach(p => {
      assert.ok(ctx.STAGE_PROFILE_TYPES[p.type], p.id);
      assert.equal(p.pts.length, 17, p.id);
      p.pts.forEach(v => assert.ok(v >= 0 && v <= 100, p.id));
      assert.ok(p.key >= 0 && p.key < p.pts.length, p.id);
      (p.climbs || []).forEach(i => assert.ok(i >= 0 && i < p.pts.length, p.id));
      (p.sectors || []).forEach(([a, b]) => assert.ok(a <= b && b < p.pts.length, p.id));
      assert.ok(p.fr && p.en, p.id);
    });
  });

  test('type déduit du texte avant la qualité dominante', () => {
    assert.equal(ctx.stageProfileTypeFor('Contre-la-montre en montée vers le sommet', ['montagne']), 'clm');
    assert.equal(ctx.stageProfileTypeFor('Les secteurs pavés du Nord', ['classiques']), 'paves');
    assert.equal(ctx.stageProfileTypeFor('Arrivée au sommet', ['resistance']), 'montagne');
    assert.equal(ctx.stageProfileTypeFor('Étape de moyenne montagne', ['montagne']), 'moyenne');
    assert.equal(ctx.stageProfileTypeFor('Un final plat le long de la côte, sprint massif', ['sprint']), 'plat');
    assert.equal(ctx.stageProfileTypeFor('Texte neutre', ['sprint']), 'plat');
    assert.equal(ctx.stageProfileTypeFor('Texte neutre', ['classiques']), 'vallonne');
    assert.equal(ctx.stageProfileTypeFor('Time trial along the coast', ['clm']), 'clm');
  });

  test('profil stable pour une même étape, mot-clé prioritaire', () => {
    const a = ctx.stageProfileFor('Étape vallonnée', ['classiques'], 'tdu|x');
    const b = ctx.stageProfileFor('Étape vallonnée', ['classiques'], 'tdu|x');
    assert.equal(a.id, b.id);
    assert.equal(ctx.stageProfileFor('Arrivée au sommet', ['montagne'], 's').id, 'hm-sommet');
    assert.equal(ctx.stageProfileFor('Les strade bianche', ['classiques'], 's').id, 'pav-blancs');
  });

  test('chaque étape du jeu reçoit un profil, et tous les profils servent', () => {
    const used = new Set();
    for (const r of ctx.RACE_DEFS()) for (const d of r.eventDefs) for (const v of d.variants) {
      const p = ctx.stageProfileFor(v.title + ' ' + v.desc, d.focus, r.id + '|' + v.title);
      assert.ok(p && p.id, v.title);
      used.add(p.id);
    }
    assert.equal(used.size, ctx.STAGE_PROFILES.length);
  });

  test('SVG sans valeur indéfinie, position bornée', () => {
    ctx.STAGE_PROFILES.forEach(p => {
      [0, 0.5, 1, -1, 2, ctx.stageProfileProgress(p, true, 0), ctx.stageProfileProgress(p, false, 0)].forEach(pr => {
        const svg = ctx.stageProfileSVG(p, pr, { label: 'x' });
        assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
        assert.ok(!/undefined|NaN/.test(svg), p.id);
      });
    });
    const p = ctx.STAGE_PROFILES[0];
    assert.ok(ctx.stageProfileProgress(p, true, 10) <= 0.45);
  });
  test('chaque terrain et chaque moment a son illustration', () => {
    const root = path.join(__dirname, '..', '..');
    for (const type of Object.keys(ctx.STAGE_PROFILE_TYPES)) {
      const url = ctx.terrainIllusURL(type);
      assert.ok(url && fs.existsSync(path.join(root, url)), type);
    }
    assert.equal(ctx.terrainIllusURL('inconnu'), null);
    for (const key of ctx.MOMENT_ILLUS) {
      const html = ctx.momentIllusHTML(key);
      const src = html.match(/src="([^"]+)"/)[1];
      assert.ok(fs.existsSync(path.join(root, src)), key);
    }
    assert.equal(ctx.momentIllusHTML('inconnu'), '');
  });
});
