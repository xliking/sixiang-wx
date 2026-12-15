const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.SiXiang = { Config: { PARAMS: {}, TROOP_CARDS: [] }, Platform: { LOGICAL_W: 960 } };
require('../src/engine/battleEngine.js');
const engine = SiXiang.BattleEngine;

function setup(mode) {
  const hero = { side: 'player', name: '将', id: 'hero', kind: 'general', alive: true, hp: 0, maxHp: 100 };
  const battle = { mode, status: 'fighting', units: [hero, { ...hero, hp: 100 }], food: 59, uidCounter: 3 };
  return { battle, hero };
}

test('only main story can capture a non-final general', () => {
  for (const mode of ['duel', 'quick', 'ranked', 'arena', 'citywar', 'beast', 'tower', 'bazhen']) {
    const { battle, hero } = setup(mode);
    assert.equal(engine.captureGeneral(battle, hero), false);
    assert.equal(battle.prisoner, undefined);
  }
  const { battle, hero } = setup('city');
  battle.units.pop();
  assert.equal(engine.captureGeneral(battle, hero), false);
});

test('rescue restores the original unit once without spending food', () => {
  const { battle, hero } = setup('city');
  assert.ok(engine.captureGeneral(battle, hero));
  for (let i = 0; i < 3; i++) engine.resolvePrisoner(battle, 'kill');
  assert.equal(hero.hp, 40);
  assert.equal(hero.alive, true);
  assert.equal(battle.food, 59);
  hero.hp = 0;
  assert.equal(engine.captureGeneral(battle, hero), false);
});

test('ransom requires enough food and cannot be charged twice', () => {
  const { battle, hero } = setup('city');
  engine.captureGeneral(battle, hero);
  engine.resolvePrisoner(battle, 'ransom');
  assert.equal(hero.alive, false);
  battle.food = 60;
  engine.resolvePrisoner(battle, 'ransom');
  engine.resolvePrisoner(battle, 'ransom');
  assert.equal(hero.alive, true);
  assert.equal(battle.food, 0);
});

test('defection creates a temporary enemy without changing the original side', () => {
  const { battle, hero } = setup('city');
  engine.captureGeneral(battle, hero);
  engine.resolvePrisoner(battle, 'tick', 18);
  assert.equal(battle.units[2].side, 'enemy');
  assert.equal(battle.units[2].alive, true);
  assert.equal(hero.side, 'player');
  assert.equal(hero.alive, false);
  assert.equal(battle.prisoner, null);
});
