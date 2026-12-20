'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createSandbox } = require('./helpers/sandbox');

const ctx = createSandbox(['screens/whats-new.js'], {
  saveSettings(){},
  setHTML(){},
  heroHTML(){ return ''; },
});

describe('journal des nouveautés', () => {
  test('versions uniques, la plus récente en tête, chaque entrée datée et non vide', () => {
    const entries = ctx.changelogEntries();
    const versions = entries.map(e => e.version);
    assert.equal(new Set(versions).size, versions.length);
    assert.equal(ctx.WHATS_NEW_VERSION, versions[0]);
    entries.forEach(e => {
      assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(e.title && e.items.length > 0, e.version);
    });
    for (let i = 1; i < entries.length; i++) assert.ok(entries[i - 1].date >= entries[i].date);
  });
  test('le bandeau ne montre que les versions pas encore vues', () => {
    const entries = ctx.changelogEntries();
    ctx.SETTINGS.whatsNewSeen = entries[1] && entries[1].version;
    if (entries[1]) assert.equal(ctx.unseenChangelogEntries().map(e => e.version).join(','), entries[0].version);
    ctx.SETTINGS.whatsNewSeen = undefined; // jamais vu : les deux dernières versions
    assert.equal(ctx.unseenChangelogEntries().length, Math.min(2, entries.length));
    ctx.SETTINGS.whatsNewSeen = ctx.WHATS_NEW_VERSION;
    assert.equal(ctx.unseenChangelogEntries().length, 0);
    assert.equal(ctx.whatsNewCardHTML(true), '');
  });
  test('nouveau joueur : version marquée vue sans bandeau', () => {
    ctx.SETTINGS.whatsNewSeen = undefined;
    assert.equal(ctx.whatsNewCardHTML(false), '');
    assert.equal(ctx.SETTINGS.whatsNewSeen, ctx.WHATS_NEW_VERSION);
  });
});
