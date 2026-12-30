import assert from "node:assert/strict";
import { test } from "node:test";
import {
  attacksToDefeat,
  BONE_ARCHER_AIM_SECONDS,
  BONE_ARCHER_RANGE,
  BOAR_CHARGE_WINDUP_SECONDS,
  damageAfterArmor,
  getRegularEnemyAttackCooldown,
  getRegularEnemyChampionChance,
  getProgressionBossCombatStats,
  getRegularEnemyCombatStats,
  getRegularEnemyMoveSpeed,
  getRegularEnemyMoveSpeedScale,
  getSavageDamageMultiplier,
  maySpawnSavageChampion,
  MAX_BONE_ARCHER_ARROWS,
  REGULAR_ENEMY_CHAMPION_CHANCE,
  rollRegularEnemyKind,
  type ChampionAffix,
} from "./combatBalance";

const cryptEnemies = ["skeleton", "slime", "bat", "goblin", "boneArcher"] as const;
const championAffixes: ChampionAffix[] = ["SAVAGE", "SWIFT", "ARMORED", "CURSED"];

function simulateMeleePack(affixes: Array<ChampionAffix | null>) {
  const build = { hp: 62, attack: 23, defense: 11 };
  const enemies = affixes.map((affix) => ({
    ...getRegularEnemyCombatStats("skeleton", 5, affix),
    nextAttackMs: 0,
  }));
  let hp = build.hp;
  let incomingHits = 0;

  // Match the basic-attack and melee cooldowns used by the real-time combat loop.
  for (let elapsedMs = 0; elapsedMs < 15_000 && hp > 0; elapsedMs += 50) {
    if (elapsedMs % 350 === 0) {
      const target = enemies
        .filter((enemy) => enemy.hp > 0)
        .sort(
          (a, b) =>
            damageAfterArmor(b.dmg, build.defense) -
              damageAfterArmor(a.dmg, build.defense) ||
            b.hp - a.hp,
        )[0];
      if (target) target.hp -= build.attack;
    }

    for (const enemy of enemies) {
      if (enemy.hp <= 0 || elapsedMs < enemy.nextAttackMs) continue;
      hp -= damageAfterArmor(enemy.dmg, build.defense);
      incomingHits++;
      enemy.nextAttackMs += 900;
    }

    if (enemies.every((enemy) => enemy.hp <= 0)) {
      return { hp, incomingHits };
    }
  }

  return { hp, incomingHits };
}

function simulateWildPack(
  members: Array<{ kind: "wolf" | "wisp" | "ogre" | "boar"; affix?: ChampionAffix }>,
  build: { hp: number; attack: number; defense: number },
  depth: number,
) {
  const enemies = members.map(({ kind, affix }) => ({
    ...getRegularEnemyCombatStats(kind, depth, affix),
    nextAttackMs: 0,
  }));
  let hp = build.hp;
  let hitsTaken = 0;
  for (let elapsedMs = 0; elapsedMs < 20_000 && hp > 0; elapsedMs += 50) {
    if (elapsedMs % 350 === 0) {
      const target = enemies
        .filter((enemy) => enemy.hp > 0)
        .sort(
          (a, b) =>
            damageAfterArmor(b.dmg, build.defense) -
              damageAfterArmor(a.dmg, build.defense) ||
            b.hp - a.hp,
        )[0];
      if (target) target.hp -= build.attack;
    }
    for (const enemy of enemies) {
      if (enemy.hp <= 0 || elapsedMs < enemy.nextAttackMs) continue;
      hp -= damageAfterArmor(enemy.dmg, build.defense);
      hitsTaken += 1;
      enemy.nextAttackMs += 900;
    }
    if (enemies.every((enemy) => enemy.hp <= 0)) {
      return { survived: hp > 0, hp, hitsTaken, defeated: enemies.length };
    }
  }
  return {
    survived: hp > 0,
    hp,
    hitsTaken,
    defeated: enemies.filter((enemy) => enemy.hp <= 0).length,
  };
}

test("ordinary enemy health and damage scale predictably from the first to late crypt floors", () => {
  const expectedByDepth = {
    1: {
      skeleton: { hp: 10, dmg: 3 },
      slime: { hp: 7, dmg: 2 },
      bat: { hp: 5, dmg: 2 },
      goblin: { hp: 8, dmg: 2 },
      boneArcher: { hp: 9, dmg: 1 },
    },
    5: {
      skeleton: { hp: 20, dmg: 5 },
      slime: { hp: 16, dmg: 4 },
      bat: { hp: 14, dmg: 4 },
      goblin: { hp: 17, dmg: 4 },
      boneArcher: { hp: 18, dmg: 3 },
    },
  } as const;

  for (const depth of [1, 5] as const) {
    for (const kind of cryptEnemies) {
      assert.deepEqual(getRegularEnemyCombatStats(kind, depth), expectedByDepth[depth][kind]);
    }
  }
});

test("crypt floors introduce goblins and telegraphed archers before wild boars", () => {
  const at = (depth: number, value: number, version = 5) =>
    rollRegularEnemyKind(depth, () => value, version);
  assert.equal(at(1, 0.1), "skeleton");
  assert.equal(at(2, 0.9), "goblin");
  assert.equal(at(3, 0.9), "boneArcher");
  assert.equal(at(4, 0.9), "boneArcher");
  assert.equal(at(5, 0.9), "boar");
  assert.equal(at(5, 0.9, 4), "boneArcher");
  assert.equal(at(7, 0.1), "wolf");
  assert.equal(at(8, 0.9), "boar");
  assert.equal(at(9, 0.6, 4), "ogre");
  assert.equal(at(10, 0.9, 4), "boar");

  assert.deepEqual(getRegularEnemyCombatStats("goblin", 1), { hp: 8, dmg: 2 });
  assert.deepEqual(getRegularEnemyCombatStats("boneArcher", 5), { hp: 18, dmg: 3 });
  assert.deepEqual(getRegularEnemyCombatStats("boar", 9), { hp: 32, dmg: 7 });
  assert.ok(BONE_ARCHER_AIM_SECONDS >= 0.7, "archers should give a clear dodge window");
  assert.ok(BOAR_CHARGE_WINDUP_SECONDS >= 0.6, "boars should telegraph before charging");
  assert.equal(BONE_ARCHER_RANGE, 122);
  assert.equal(MAX_BONE_ARCHER_ARROWS, 2, "limit arrows in flight for readable dodging");
  assert.equal(rollRegularEnemyKind(9, () => 0.5), "advancedGoblin");
  assert.ok(
    getRegularEnemyCombatStats("advancedGoblin", 10).hp >
      getRegularEnemyCombatStats("goblin", 10).hp,
  );
  assert.ok(
    getRegularEnemyCombatStats("advancedGoblin", 10).dmg >
      getRegularEnemyCombatStats("goblin", 10).dmg,
  );
  assert.ok(getRegularEnemyMoveSpeed("advancedGoblin") < getRegularEnemyMoveSpeed("goblin"));
});

test("each champion's health and damage are checked at early and late crypt depths", () => {
  for (const depth of [1, 5]) {
    for (const kind of cryptEnemies) {
      for (const affix of championAffixes) {
        const normal = getRegularEnemyCombatStats(kind, depth);
        const champion = getRegularEnemyCombatStats(kind, depth, affix);
        assert.ok(champion.hp >= normal.hp, `${affix} ${kind} should not lose champion health`);
        assert.ok(champion.dmg >= normal.dmg, `${affix} ${kind} should not lose champion damage`);
      }
    }
  }

  assert.deepEqual(getRegularEnemyCombatStats("skeleton", 1, "SAVAGE"), { hp: 16, dmg: 5 });
  assert.deepEqual(getRegularEnemyCombatStats("skeleton", 5, "ARMORED"), { hp: 56, dmg: 6 });
  assert.deepEqual(getRegularEnemyCombatStats("skeleton", 5, "SAVAGE"), { hp: 32, dmg: 9 });
});

test("the first crypt floor has no champions, gentler stats, and a slower first attack cadence", () => {
  assert.equal(getRegularEnemyChampionChance(1), 0);
  assert.equal(getRegularEnemyChampionChance(2), 0.02);
  assert.equal(getRegularEnemyChampionChance(5), 0.08);
  assert.deepEqual(getRegularEnemyCombatStats("skeleton", 1), { hp: 10, dmg: 3 });
  assert.deepEqual(getRegularEnemyCombatStats("skeleton", 2), { hp: 12, dmg: 3 });
  assert.deepEqual(getRegularEnemyCombatStats("skeleton", 5), { hp: 20, dmg: 5 });
  assert.ok(getRegularEnemyCombatStats("skeleton", 1).hp < getRegularEnemyCombatStats("skeleton", 2).hp);
  assert.ok(getRegularEnemyCombatStats("skeleton", 2).hp < getRegularEnemyCombatStats("skeleton", 3).hp);
  assert.ok(getRegularEnemyCombatStats("skeleton", 3).hp < getRegularEnemyCombatStats("skeleton", 4).hp);
  assert.ok(getRegularEnemyCombatStats("skeleton", 4).hp < getRegularEnemyCombatStats("skeleton", 5).hp);
  assert.equal(getRegularEnemyMoveSpeedScale(1), 0.85);
  assert.ok(Math.abs(getRegularEnemyMoveSpeedScale(2) - 0.8875) < 1e-9);
  assert.ok(Math.abs(getRegularEnemyMoveSpeedScale(3) - 0.925) < 1e-9);
  assert.ok(Math.abs(getRegularEnemyMoveSpeedScale(4) - 0.9625) < 1e-9);
  assert.equal(getRegularEnemyMoveSpeedScale(5), 1);
  assert.equal(getRegularEnemyAttackCooldown(1, 0.9), 1.4);
  assert.ok(Math.abs(getRegularEnemyAttackCooldown(5, 0.9) - 1.12) < 1e-9);
  assert.ok(Math.abs(getRegularEnemyAttackCooldown(8, 0.9) - 0.91) < 1e-9);
});

test("ordinary and SWIFT crypt enemies leave enough approach time at early and late depths", () => {
  // Spawn placement allows enemies at exactly five tiles from the entrance.
  // Regular enemies begin chasing inside 100px and attack inside 12px; this
  // deliberately measures the closest possible spawn with a clear approach.
  const minimumSpawnDistance = 5 * 16;
  const meleeReach = 12;
  const shortestReactionWindowSeconds = 1.5;

  for (const depth of [1, 5]) {
    for (const kind of cryptEnemies) {
      const ordinarySpeed = getRegularEnemyMoveSpeed(kind);
      const swiftSpeed = getRegularEnemyMoveSpeed(kind, "SWIFT");
      const ordinaryApproachSeconds = (minimumSpawnDistance - meleeReach) / ordinarySpeed;
      const swiftApproachSeconds = (minimumSpawnDistance - meleeReach) / swiftSpeed;

      assert.ok(
        swiftApproachSeconds < ordinaryApproachSeconds,
        `SWIFT ${kind} should close the gap faster than an ordinary enemy at depth ${depth}`,
      );
      assert.ok(
        swiftApproachSeconds >= shortestReactionWindowSeconds,
        `SWIFT ${kind} should leave at least ${shortestReactionWindowSeconds}s to react at depth ${depth}`,
      );
    }
  }

  assert.equal(getRegularEnemyMoveSpeed("bat"), 34);
  assert.equal(getRegularEnemyMoveSpeed("bat", "SWIFT"), 44);
});

test("late Wilds SWIFT wolf reaction window is measured and remains a documented risk", () => {
  const minimumSpawnDistance = 5 * 16;
  const meleeReach = 12;
  const targetReactionSeconds = 1.5;
  const speed = getRegularEnemyMoveSpeed("wolf", "SWIFT");
  const reactionSeconds = (minimumSpawnDistance - meleeReach) / speed;

  assert.equal(speed, 55);
  assert.ok(reactionSeconds > 1.2 && reactionSeconds < 1.3);
  assert.ok(
    reactionSeconds < targetReactionSeconds,
    `measured ${reactionSeconds.toFixed(2)}s, below the ${targetReactionSeconds.toFixed(1)}s target`,
  );
});

test("late crypt champions remain manageable against expected level-five equipment", () => {
  // A representative level-five build: 54 level-based HP plus 8 gear HP,
  // 14 level-based attack plus an 8-attack weapon and 1 armor attack,
  // and 6 armor + 3 helmet + 2 ward defense.
  const expectedBuild = { hp: 62, attack: 23, defense: 11 };

  for (const kind of cryptEnemies) {
    for (const affix of championAffixes) {
      const champion = getRegularEnemyCombatStats(kind, 5, affix);
      const incomingDamage = damageAfterArmor(champion.dmg, expectedBuild.defense);

      assert.ok(
        attacksToDefeat(champion.hp, expectedBuild.attack) <= 4,
        `${affix} ${kind} should take no more than four basic attacks`,
      );
      assert.ok(
        incomingDamage <= expectedBuild.hp * 0.2,
        `${affix} ${kind} should deal no more than one fifth of expected HP per hit`,
      );
    }
  }
});

test("a realistic five-enemy late-floor pack stays survivable through overlapping melee", () => {
  // Fifteen enemies spawn on floor five. Five engaged together is a dense pack;
  // a five-enemy pack averages 0.6 champions at the live 12% spawn frequency.
  assert.equal(5 * REGULAR_ENEMY_CHAMPION_CHANCE, 0.6);

  for (const affix of championAffixes) {
    const result = simulateMeleePack([affix, null, null, null, null]);
    assert.ok(result.incomingHits > 5, `${affix} pack should include repeated melee hits`);
    assert.ok(
      result.hp > 62 / 2,
      `${affix} champion plus four skeletons should leave at least half of expected HP`,
    );
  }

  // Two SAVAGE champions in one pack are an uncommon but plausible spike. The
  // player stands their ground and keeps basic attacks aimed at the biggest threat.
  const stackedResult = simulateMeleePack(["SAVAGE", "SAVAGE", null, null, null]);
  assert.ok(stackedResult.incomingHits > 5, "stacked champions should receive repeated hits");
  assert.ok(
    stackedResult.hp > 62 / 2,
    "two SAVAGE champions plus three skeletons should leave at least half of expected HP",
  );
});

test("early crypt champions remain survivable with starter-level equipment", () => {
  // A level-one hero with a modest +3 weapon, 3 total defense, and 30 HP.
  const starterBuild = { hp: 30, attack: 9, defense: 3 };

  for (const kind of cryptEnemies) {
    for (const affix of championAffixes) {
      const champion = getRegularEnemyCombatStats(kind, 1, affix);
      const incomingDamage = damageAfterArmor(champion.dmg, starterBuild.defense);

      assert.ok(attacksToDefeat(champion.hp, starterBuild.attack) <= 5);
      assert.ok(incomingDamage <= starterBuild.hp * 0.25);
    }
  }
});

test("wild-region regular enemy stats rise steadily with depth", () => {
  assert.deepEqual(getRegularEnemyCombatStats("wolf", 9), { hp: 34, dmg: 8 });
  assert.deepEqual(getRegularEnemyCombatStats("wisp", 9), { hp: 28, dmg: 7 });
  assert.deepEqual(getRegularEnemyCombatStats("ogre", 9), { hp: 50, dmg: 12 });
  assert.deepEqual(getRegularEnemyCombatStats("ogre", 9, "ARMORED"), { hp: 140, dmg: 14 });
});

test("weak-geared late Wilds packs are measured without changing balance", () => {
  // Conservative diagnostic: level-4/5 health, weak attack/defence, no skill,
  // potion, dodge, hit-protection, or healing. Every enemy attack lands every
  // 900ms. This is a face-tanking stress case, not a prediction of skilled play.
  const weakBuild = { hp: 52, attack: 15, defense: 5 };
  const ordinaryPack = simulateWildPack([
    { kind: "wolf" },
    { kind: "wolf" },
    { kind: "wisp" },
    { kind: "boar" },
    { kind: "ogre" },
  ], weakBuild, 7);
  const championPack = simulateWildPack([
    { kind: "wolf", affix: "SAVAGE" },
    { kind: "ogre", affix: "ARMORED" },
    { kind: "boar" },
  ], weakBuild, 7);

  assert.equal(ordinaryPack.survived, false);
  assert.equal(championPack.survived, false);
  assert.ok(ordinaryPack.defeated < 5);
  assert.ok(championPack.defeated < 3);
});

test("D5-D6 Wilds limit Savage champions to one spawn group and halve their bonus damage", () => {
  assert.equal(maySpawnSavageChampion(5, 6, false), true);
  assert.equal(maySpawnSavageChampion(5, 6, true), false);
  assert.equal(maySpawnSavageChampion(6, 6, true), false);
  assert.equal(maySpawnSavageChampion(7, 6, true), true);
  assert.equal(maySpawnSavageChampion(5, 4, true), true, "legacy D5 is still Crypt");
  assert.equal(getSavageDamageMultiplier(5, 6), 1.4);
  assert.equal(getSavageDamageMultiplier(6, 6), 1.4);
  assert.equal(getSavageDamageMultiplier(7, 6), 1.8);
  assert.deepEqual(getRegularEnemyCombatStats("ogre", 6, "SAVAGE", 1.4), { hp: 70, dmg: 15 });
  assert.deepEqual(getRegularEnemyCombatStats("wolf", 6, "SAVAGE", 1.4), { hp: 45, dmg: 10 });
  assert.deepEqual(getRegularEnemyCombatStats("ogre", 8, "SAVAGE", 1.8), { hp: 77, dmg: 22 });
  assert.deepEqual(getRegularEnemyCombatStats("wolf", 8, "SAVAGE", 1.8), { hp: 51, dmg: 14 });
});

test("Malakar stays challenging but survivable for expected crypt-depth-six builds", () => {
  const boss = getProgressionBossCombatStats("malakar");
  // Level 4 with modest depth-five gear, then level 5 with a stronger weapon,
  // rare HP gear, two defense pieces, and one ward perk.
  const undergearedBuild = { hp: 52, attack: 22, defense: 9 };
  const typicalBuild = { hp: 62, attack: 25, defense: 12 };

  assert.equal(boss.hp, 380);
  assert.equal(boss.dmg, 12);

  for (const build of [undergearedBuild, typicalBuild]) {
    const meleeDamage = damageAfterArmor(boss.dmg, build.defense);
    const rageShotDamage = damageAfterArmor(boss.rageProjectileDamage, build.defense);
    assert.ok(attacksToDefeat(boss.hp, build.attack) >= 15);
    assert.ok(attacksToDefeat(boss.hp, build.attack) <= 20);
    assert.ok(meleeDamage <= build.hp * 0.2, "one melee hit should stay below one fifth of HP");
    assert.ok(rageShotDamage <= build.hp * 0.2, "one rage shot should stay below one fifth of HP");
  }
});

test("Thornlord stays challenging without a late-depth damage spike for expected wilds builds", () => {
  const boss = getProgressionBossCombatStats("thornlord");
  // Level 8 with rare wilds gear, then level 9 with a stronger weapon and
  // armor; both builds include one ward perk and two rare HP items.
  const typicalBuild = { hp: 88, attack: 36, defense: 16 };
  const strongBuild = { hp: 94, attack: 41, defense: 18 };

  assert.equal(boss.hp, 680);
  assert.equal(boss.dmg, 18);
  assert.equal(boss.normalVolleyCount, 3);
  assert.equal(boss.rageVolleyCount, 5);
  assert.equal(boss.normalProjectileDamage, 7);
  assert.equal(boss.rageProjectileDamage, 10);
  assert.equal(boss.rageThreshold, 0.45);

  for (const build of [typicalBuild, strongBuild]) {
    const meleeDamage = damageAfterArmor(boss.dmg, build.defense);
    const rageShotDamage = damageAfterArmor(boss.rageProjectileDamage, build.defense);
    const attacks = attacksToDefeat(boss.hp, build.attack);
    assert.ok(attacks >= 15, "the boss should not fall to a short burst of basic attacks");
    assert.ok(attacks <= 22, "a well-equipped arrival build should not need an excessive number of hits");
    assert.ok(meleeDamage <= build.hp * 0.2, "one melee hit should stay below one fifth of HP");
    assert.ok(rageShotDamage <= build.hp * 0.2, "one rage shot should stay below one fifth of HP");
  }
});
