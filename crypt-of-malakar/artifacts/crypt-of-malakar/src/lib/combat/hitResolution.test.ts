import assert from "node:assert/strict";
import { test } from "node:test";
import { applyEnemyHit, applyPlayerDamage, advanceCombatTimers } from "./hitResolution";
import type { Enemy } from "./types";
import { createBellkeepersEchoItem } from "../inventory/itemGeneration";
import { isBellkeepersEcho } from "../gearAffixes";
import { PLAYER_CLASS_IDS } from "../playerClasses";

function makeEnemy(hp: number): Enemy {
  return {
    id: 1,
    kind: "goblin",
    x: 10,
    y: 10,
    hp,
    maxHp: hp,
    dmg: 1,
    spd: 1,
    atkCd: 0,
    hurtT: 0,
    dir: "down",
    xp: 1,
    gold: 1,
  };
}

function hitContext(killed: () => void) {
  return {
    bossRoomSealed: false,
    critChance: 0,
    lifesteal: 0,
    maxHp: 10,
    spawnParticles: () => {},
    playSound: () => {},
    isInGuardianChamber: () => true,
    onKilled: killed,
  };
}

test("a killing blow does not add a hit-stop pause after the enemy dies", () => {
  const enemy = makeEnemy(5);
  const hero = { hp: 10, hitStopT: 0 };
  const state = { hitStopRateLimitT: 0, floats: [], shake: 0 };
  let killed = 0;

  applyEnemyHit(
    state,
    hero,
    {},
    enemy,
    5,
    0,
    0,
    "#ffffff",
    hitContext(() => { killed += 1; }),
  );

  assert.equal(killed, 1);
  assert.equal(hero.hitStopT, 0);
  assert.equal(enemy.hitStopT, undefined);
  assert.equal(state.hitStopRateLimitT, 0);
  assert.equal(state.floats[0].color, "#ffffff");
  assert.equal(state.floats[0].y, enemy.y - 28);
  assert.equal(state.floats[0].life, 0.8);
});

test("a nonlethal hit still uses the normal rate-limited hit-stop", () => {
  const enemy = makeEnemy(10);
  const hero = { hp: 10, hitStopT: 0 };
  const state = { hitStopRateLimitT: 0, floats: [], shake: 0 };

  applyEnemyHit(
    state,
    hero,
    {},
    enemy,
    1,
    0,
    0,
    "#ffffff",
    hitContext(() => assert.fail("nonlethal hit must not kill")),
  );

  assert.equal(hero.hitStopT, 0.05);
  assert.equal(enemy.hitStopT, 0.05);
  assert.equal(state.hitStopRateLimitT, 0.12);
});

test("boss damage numbers float above the taller boss sprite", () => {
  const enemy = { ...makeEnemy(10), boss: true, kind: "malakar" };
  const state = { hitStopRateLimitT: 0, floats: [], shake: 0 };

  applyEnemyHit(
    state,
    { hp: 10, hitStopT: 0 },
    {},
    enemy,
    1,
    0,
    0,
    "#ffffff",
    hitContext(() => assert.fail("nonlethal hit must not kill")),
  );

  assert.equal(state.floats[0].y, enemy.y - 64);
});

test("high defense reduces enemy hits with diminishing returns instead of reducing them to one", () => {
  const takeHit = (defense: number, amount: number) => {
    const hero = { hp: 100, x: 5, y: 6, hitProtectionT: 0 };
    const state = { floats: [], shake: 0 };
    applyPlayerDamage(state, hero, amount, "melee", {
      defense,
      damageReduction: 0,
      bloodColor: "#f00",
      healthColor: "#f88",
      playSound: () => {},
      playHurt: () => {},
      spawnParticles: () => {},
      save: () => {},
      onDeath: () => {},
    });
    return 100 - hero.hp;
  };

  assert.equal(takeHit(0, 8), 8);
  assert.equal(takeHit(20, 8), 5);
  assert.equal(takeHit(40, 8), 4);
  assert.equal(takeHit(80, 8), 3);
});

test("Bellkeeper's Echo halves one incoming hit every eight seconds for every class", () => {
  const noOpDamageEffects = {
    defense: 0,
    damageReduction: 0,
    bloodColor: "#f00",
    healthColor: "#f88",
    playSound: () => {},
    playHurt: () => {},
    spawnParticles: () => {},
    save: () => {},
    onDeath: () => {},
  };

  for (const classId of PLAYER_CLASS_IDS) {
    const hero = {
      classId,
      equip: { amulet: createBellkeepersEchoItem() },
      hp: 100,
      x: 5,
      y: 6,
      hitProtectionT: 0,
    };
    const state = { t: 0, hero, enemies: [], floats: [], shake: 0 };
    const echoActive = isBellkeepersEcho(hero.equip.amulet);

    applyPlayerDamage(state, hero, 10, "melee", {
      ...noOpDamageEffects,
      bellkeepersEchoActive: echoActive,
    });
    assert.equal(hero.hp, 95, `${classId} should receive the bell ward`);
    assert.equal(hero.bellkeepersEchoCooldownT, 8);

    hero.hitProtectionT = 0;
    applyPlayerDamage(state, hero, 10, "projectile", {
      ...noOpDamageEffects,
      bellkeepersEchoActive: echoActive,
    });
    assert.equal(hero.hp, 85, `${classId} should take normal damage during cooldown`);

    advanceCombatTimers(state, 8);
    hero.hitProtectionT = 0;
    applyPlayerDamage(state, hero, 10, "melee", {
      ...noOpDamageEffects,
      bellkeepersEchoActive: echoActive,
    });
    assert.equal(hero.hp, 80, `${classId} should receive the bell ward again when ready`);
  }
});

test("ordinary amulets do not activate Bellkeeper's Echo", () => {
  const ordinaryAmulet = { name: "Bone Charm", base: "Bone Charm" };
  const hero = { hp: 100, x: 5, y: 6, hitProtectionT: 0 };
  const state = { floats: [], shake: 0 };

  assert.equal(isBellkeepersEcho(ordinaryAmulet), false);
  applyPlayerDamage(state, hero, 10, "melee", {
    defense: 0,
    damageReduction: 0,
    bellkeepersEchoActive: isBellkeepersEcho(ordinaryAmulet),
    bloodColor: "#f00",
    healthColor: "#f88",
    playSound: () => {},
    playHurt: () => {},
    spawnParticles: () => {},
    save: () => {},
    onDeath: () => {},
  });
  assert.equal(hero.hp, 90);
  assert.equal(hero.bellkeepersEchoCooldownT, undefined);
});
