import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { getSkillIconUrl } from "./skillIcons";

const expectedIcons = {
  whirlwind: "icon-skill-whirlwind.png",
  charge: "icon-skill-charge.png",
  soulNova: "icon-skill-soul-nova.png",
  piercingShot: "icon-skill-piercing-shot.png",
  evasiveRoll: "icon-skill-evasive-roll.png",
  arrowVolley: "icon-skill-arrow-volley.png",
  arcaneBolt: "icon-skill-arcane-bolt.png",
  fireball: "icon-skill-fireball.png",
  blink: "icon-skill-blink.png",
  graveWave: "icon-skill-grave-wave.png",
} as const;

test("all class skills map to transparent icons at their class-specific source sizes", () => {
  for (const [skillId, fileName] of Object.entries(expectedIcons)) {
    const url = getSkillIconUrl(skillId);
    assert.equal(url, `/skill-icons/${fileName}`);

    const filePath = resolve(process.cwd(), "public", "skill-icons", fileName);
    assert.equal(existsSync(filePath), true, `${fileName} is installed`);
    const png = readFileSync(filePath);
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a", `${fileName} is a PNG`);
    const size = ["piercingShot", "evasiveRoll", "arrowVolley", "fireball", "graveWave"].includes(skillId) ? 128 : 32;
    assert.equal(png.readUInt32BE(16), size, `${fileName} source width`);
    assert.equal(png.readUInt32BE(20), size, `${fileName} source height`);
    assert.equal(png[25], 6, `${fileName} has an RGBA alpha channel`);
  }
});

test("unknown skills fail explicitly instead of silently selecting the wrong icon", () => {
  assert.throws(() => getSkillIconUrl("missingSkill"), /Missing skill icon mapping/);
});

test("Arcanist uses its new class skill icons without changing Warrior icons", () => {
  assert.equal(getSkillIconUrl("fireball", "arcanist"), "/skill-icons/icon-skill-fireball.png");
  assert.equal(getSkillIconUrl("blink", "arcanist"), "/skill-icons/icon-skill-blink-arcanist.png");
  assert.equal(getSkillIconUrl("graveWave", "arcanist"), "/skill-icons/icon-skill-grave-wave.png");
  assert.equal(getSkillIconUrl("soulNova", "warrior"), "/skill-icons/warrior/icon-skill-soul-nova.png");
  const blink = readFileSync(resolve(process.cwd(), "public", "skill-icons", "icon-skill-blink-arcanist.png"));
  assert.equal(blink.readUInt32BE(16), 128);
  assert.equal(blink.readUInt32BE(20), 128);
  const blink64 = readFileSync(resolve(process.cwd(), "public", "skill-icons", "icon-skill-blink-64.png"));
  assert.equal(blink64.readUInt32BE(16), 64);
  assert.equal(blink64.readUInt32BE(20), 64);
});

test("all nine live class skills use transparent 128px icons matching their actual class", () => {
  const activeClassIcons = [
    ["whirlwind", "warrior", "warrior/icon-skill-whirlwind-tornado.png"],
    ["charge", "warrior", "warrior/icon-skill-charge.png"],
    ["soulNova", "warrior", "warrior/icon-skill-soul-nova.png"],
    ["piercingShot", "ranger", "icon-skill-piercing-shot.png"],
    ["evasiveRoll", "ranger", "icon-skill-evasive-roll.png"],
    ["arrowVolley", "ranger", "icon-skill-arrow-volley.png"],
    ["fireball", "arcanist", "icon-skill-fireball.png"],
    ["blink", "arcanist", "icon-skill-blink-arcanist.png"],
    ["graveWave", "arcanist", "icon-skill-grave-wave.png"],
  ] as const;

  for (const [skillId, classId, fileName] of activeClassIcons) {
    assert.equal(
      getSkillIconUrl(skillId, classId),
      `/skill-icons/${fileName}`,
      `${classId} ${skillId} selects its class-specific icon`,
    );
    const png = readFileSync(resolve(process.cwd(), "public", "skill-icons", fileName));
    assert.equal(png.readUInt32BE(16), 128, `${fileName} width`);
    assert.equal(png.readUInt32BE(20), 128, `${fileName} height`);
    assert.equal(png[25], 6, `${fileName} retains transparent RGBA pixels`);
  }
});
