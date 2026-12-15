const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.SiXiang = {
  Config: { PARAMS: {}, TROOP_CARDS: [] },
  Platform: { LOGICAL_W: 960 },
};
require('../src/engine/battleEngine.js');
const engine = SiXiang.BattleEngine;

function setup() {
  const hero = {
    uid: 1, kind: 'general', side: 'player', id: 'zhaoyun', name: 'Zhao Yun',
    x: 1400, y: 338, facing: 1, alive: true, hp: 5000, maxHp: 5000, rage: 100,
    atk: 150, def: 10, crit: 0, atkTimer: 0, atkProg: 0, runPhase: 0, range: 56, spd: 90,
    cfg: { skillType: 'aoe', skillPower: 1, skillName: 'dash', skillMechanic: { dashAdvance: 175 } },
  };
  const guard = {
    ...hero, uid: 2, kind: 'soldier', side: 'enemy', id: 'guard', x: 1430, facing: -1, rage: 0,
  };
  const base = { kind: 'prop', isProp: true, isBase: true, isMainBase: true, alive: true, hp: 9000, maxHp: 9000, def: 10 };
  const playerBase = { ...base, uid: 3, side: 'player', x: 176, y: 340 };
  const enemyBase = { ...base, uid: 4, side: 'enemy', x: 1584, y: 338 };
  const battle = {
    mode: 'city', status: 'fighting', level: {}, cameraX: 0, speedMult: 1, introTimer: 0,
    round: 1, totalRounds: 1, units: [hero, guard, playerBase, enemyBase], playerGenerals: [hero],
    playerBase, enemyBase, towers: [], lineupMechs: {}, bazhenMods: {}, enemyWaveTimer: 100,
    floatTexts: [], projectiles: [], sparks: [], skillEffects: [], dyingUnits: [], dustParticles: [],
    aoeZones: [], autoTroops: [], autoSkill: false, timeLeft: 90,
  };
  return { battle, hero, guard, playerBase, enemyBase };
}

function advance(battle, frames) {
  for (let i = 0; i < frames; i++) engine.updateBattle(battle, 0.05);
}

test('a dash stops at the enemy gate where a melee guard can hit back', () => {
  const { battle, hero, guard } = setup();
  assert.ok(engine.triggerPlayerGeneralSkill(battle, hero));
  assert.equal(hero.x, 1450);
  advance(battle, 30);
  assert.ok(guard.alive && hero.hp < hero.maxHp);
});

test('melee units and rams can damage the enemy camp from outside its gate', () => {
  for (const isRam of [false, true]) {
    const { battle, hero, guard, enemyBase } = setup();
    guard.alive = false;
    const attacker = isRam
      ? { ...hero, kind: 'prop', uid: 5, isProp: true, isRam: true, range: 62 }
      : hero;
    if (isRam) {
      hero.x = 400;
      battle.units.push(attacker);
    }
    attacker.x = 1330;
    attacker.y = 220;
    advance(battle, 60);
    assert.ok(attacker.x <= 1450);
    assert.ok(enemyBase.hp < enemyBase.maxHp);
  }
});

test('enemy melee can attack the player camp without crossing its gate', () => {
  const { battle, hero, guard, playerBase } = setup();
  hero.x = 1050;
  guard.x = 430;
  advance(battle, 40);
  assert.ok(guard.x >= 320);
  assert.ok(playerBase.hp < playerBase.maxHp);
});

test('an already trapped hero returns to the gate even while stunned', () => {
  const { battle, hero, enemyBase } = setup();
  hero.x = enemyBase.x;
  hero.stunTimer = 2;
  advance(battle, 1);
  assert.equal(hero.x, 1450);
  advance(battle, 15);
  assert.ok(hero.hp < hero.maxHp);
});

test('ranged troops keep their normal firing distance and can still attack in fog', () => {
  for (const rangeMult of [1, 0.6]) {
    const { battle, hero, guard, enemyBase } = setup();
    guard.alive = false;
    hero.range = 200;
    hero.x = 1300;
    battle.weather = { rangeMult };
    advance(battle, 1);
    assert.ok(hero.moving);
    advance(battle, 75);
    assert.ok(hero.x <= 1450 && enemyBase.hp < enemyBase.maxHp);
  }
});
