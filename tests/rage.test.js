const test = require('node:test');
const assert = require('node:assert/strict');

globalThis.SiXiang = {
  Config: { PARAMS: {}, TROOP_CARDS: [] },
  Platform: { LOGICAL_W: 960 },
};
require('../src/engine/battleEngine.js');
const engine = SiXiang.BattleEngine;

function setup(count) {
  const hero = {
    kind: 'general', side: 'player', id: 'hero', uid: 1, name: 'hero',
    x: 400, y: 285, facing: 1, alive: true, hp: 5000, maxHp: 5000, rage: 100,
    atk: 800, def: 10, crit: 0, atkTimer: 10, range: 80, spd: 80,
    cfg: { isFullscreenSkill: true, skillType: 'aoe', skillPower: 3, skillName: 'test', skillMechanic: {} },
  };
  const soldiers = Array.from({ length: count }, (_, i) => ({
    ...hero, uid: i + 2, kind: 'soldier', side: 'enemy', id: 'troop',
    hp: 1, maxHp: 1, def: 0, atk: 1, x: 480 + i, rage: 0,
  }));
  const battle = {
    mode: 'city', status: 'fighting', level: {}, cameraX: 0, speedMult: 1, introTimer: 0,
    round: 1, totalRounds: 1, units: [hero, ...soldiers], playerGenerals: [hero],
    enemyBase: { alive: true, x: 1680 }, towers: [], lineupMechs: {}, bazhenMods: {},
    floatTexts: [], projectiles: [], sparks: [], skillEffects: [], dyingUnits: [], dustParticles: [],
    aoeZones: [], autoTroops: [], autoSkill: false, timeLeft: 90,
  };
  return { hero, battle, soldiers };
}

test('skill kills diminish, with a separate capped tiger bonus', () => {
  for (const [count, standard, tiger] of [[1, 1.2, 2.4], [3, 3.6, 6.6], [5, 4.8, 7.8], [10, 6.6, 9.6], [50, 6.6, 9.6]]) {
    for (const active of [false, true]) {
      const { hero, battle, soldiers } = setup(count);
      battle.lineupMechs.baihu_execute_rend = active;
      assert.ok(engine.triggerPlayerGeneralSkill(battle, hero));
      assert.ok(soldiers.every(u => !u.alive));
      assert.equal(hero.rage, active ? tiger : standard);
    }
  }
});

test('refund and chained kills share a budget, ally grants stay independent', () => {
  const { hero, battle, soldiers } = setup(20);
  soldiers[0].hp = soldiers[0].maxHp = 1000000;
  const ally = { ...hero, uid: 99, rage: 94 };
  battle.units.push(ally);
  hero.cfg.skillMechanic = { selfRageRefund: 16, teamRageGrant: 20, bonusHits: 2 };
  battle.bazhenMods = { rageRefund: 12, killRage: 5, skillChainLightning: 1 };
  battle.lineupMechs.baihu_execute_rend = 1;
  assert.ok(engine.triggerPlayerGeneralSkill(battle, hero));
  assert.equal(hero.rage, 12);
  assert.equal(ally.rage, 100);
  assert.equal(battle.status, 'fighting');
  assert.ok(engine.canCastUltimate(battle, ally));
  hero.rage = 100;
  assert.equal(engine.executeGeneralSkillAt(battle, hero, 480, 285), false);
  assert.equal(engine.cooldownLeft(battle, hero), 3);
  battle.rageTime = 3;
  assert.ok(engine.canCastUltimate(battle, hero));
});

test('beast cooldown and pause', () => {
  const { hero, battle } = setup(15);
  const beast = { ...hero, kind: 'beast', uid: 55, beastCfg: { skillPower: 3 } };
  battle.units.push(beast);
  battle.playerBeastUnit = beast;
  assert.ok(engine.triggerPlayerBeastSkill(battle));
  assert.equal(engine.cooldownLeft(battle, beast), 5);
  beast.rage = 100;
  battle.userPaused = true;
  engine.updateBattle(battle, 0.05);
  assert.equal(engine.cooldownLeft(battle, beast), 5);
  battle.userPaused = false;
  battle.speedMult = 2;
  engine.updateBattle(battle, 0.05);
  assert.equal(engine.cooldownLeft(battle, beast), 4.9);
  assert.equal(engine.castBeastUltimate(battle, beast), false);
});

test('incoming damage uses a rolling one-second window, including enemy generals', () => {
  const { hero, battle, soldiers } = setup(1);
  const target = soldiers[0];
  target.kind = 'general';
  target.hp = target.maxHp = 1000000;
  hero.cfg.skillMechanic.bonusHits = 8;
  for (const [time, expected] of [[0, 2.4], [0.95, 2.4], [1, 4.8]]) {
    battle.rageTime = time;
    const caster = { ...hero, uid: battle.units.length + 10 };
    battle.units.push(caster);
    assert.ok(engine.triggerPlayerGeneralSkill(battle, caster));
    assert.equal(target.rage, expected);
  }
});

test('delayed damage keeps the original kill tiers and total cap', () => {
  for (const key of ['burnDpsPct', 'poisonDpsPct', 'bleedDpsPct']) {
    const { hero, battle, soldiers } = setup(14);
    hero.cfg.skillMechanic[key] = 1;
    for (const enemy of soldiers.slice(3)) enemy.hp = enemy.maxHp = 1000000;
    assert.ok(engine.triggerPlayerGeneralSkill(battle, hero));
    assert.equal(hero.rage, 3.6);
    for (const enemy of soldiers.slice(3, 13)) enemy.hp = 1;
    for (let i = 0; i < 20; i++) engine.updateBattle(battle, 0.05);
    assert.equal(hero.rage, 6.6, key);
  }
});

test('auto cast waits for the configured cooldown even when refilled', t => {
  const previous = SiXiang.Config.PARAMS;
  t.after(() => { SiXiang.Config.PARAMS = previous; });
  SiXiang.Config.PARAMS = { rageGeneralCooldown: 1.5, rageSkillKillCap: 7 };
  const { battle, hero, soldiers } = setup(10);
  soldiers[0].hp = soldiers[0].maxHp = 1000000;
  battle.autoSkill = true;
  engine.updateBattle(battle, 0.05);
  assert.equal(hero.rage, 2.1);
  hero.rage = 100;
  for (let i = 0; i < 29; i++) engine.updateBattle(battle, 0.05);
  assert.equal(hero.rage, 100);
  assert.equal(battle.skillCastId, 1);
  engine.updateBattle(battle, 0.05);
  assert.equal(battle.skillCastId, 2);
  assert.equal(hero.rage, 0);
});

test('unassisted basic attacks from empty: previous rate vs default and configured rates', t => {
  const previous = SiXiang.Config.PARAMS;
  t.after(() => { SiXiang.Config.PARAMS = previous; });
  for (const [params, attacks] of [[{ rageGainPercent: 100 }, 9], [{}, 28], [{ rageGainPercent: 30 }, 28]]) {
    SiXiang.Config.PARAMS = params;
    const { hero, battle, soldiers } = setup(1);
    hero.rage = 0;
    hero.range = 160;
    battle.generalOrder = 'attack';
    soldiers[0].hp = soldiers[0].maxHp = 1000000;
    for (let i = 1; i <= attacks; i++) {
      hero.atkTimer = 0;
      hero.atkProg = 0;
      engine.updateBattle(battle, 0.05);
      assert.equal(hero.rage >= 100, i === attacks, 'attack ' + i);
    }
  }
});
