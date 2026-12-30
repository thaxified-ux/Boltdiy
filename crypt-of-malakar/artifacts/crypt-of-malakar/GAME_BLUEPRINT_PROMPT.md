# Crypt of Malakar — Game Blueprint / AI Prompt

Copy the prompt below into another AI when you want it to understand the current game before making changes.

---

## Copy/paste prompt

You are helping continue an existing game called **Crypt of Malakar**. Treat this document as a description of the current game, not permission to replace it or invent unimplemented systems. If the project source is available, inspect it first and preserve its existing architecture, save compatibility, art assets, and gameplay unless the user explicitly asks for a change.

### Game identity

Crypt of Malakar is a real-time, top-down, pixel-art action RPG inspired by 8-bit and Game Boy Advance-era dungeon crawlers. It is designed for **Android phones in portrait orientation only**. The screen places a compact, wide gameplay view inside a vertical phone layout, with touch controls below it. Do not optimize for desktop or landscape as alternate product layouts.

The visual language is crisp pixel art, pixel fonts, dark stone and crypt browns, muted greens in the wilderness, and readable gold-accented GBA-style panels. Keep pixel art sharp when scaled. Avoid blurry glows, busy ground decoration, or UI text that overlaps or becomes too small on a phone.

### Core play loop

1. Explore a floor, fight monsters in real time, and avoid readable attacks such as archer shots and boar charges.
2. Collect gold, gear, experience, potions, and puzzle rewards. Level up and choose perks.
3. Inspect gear in the inventory, compare it with the equipped item, and choose whether to equip, keep, sort, or sell it. Gear is never equipped automatically.
4. Use shrines for healing or temporary buffs, and merchants for supplies and gear.
5. Meet the floor’s stair objective: defeat a depth-scaled number of monsters and the marked elite target. Find the stairs to move down, or use the stairs back up to revisit earlier floors and recover forgotten loot.
6. Solve rune-gate puzzles, collect Ancient Relics, and unlock the major boss encounters.

There are ten floors:

- **Depths 1–6:** the Crypt, culminating in Malakar on depth 6.
- **Depths 7–10:** the Wilds beyond the crypt, culminating in Thornlord on depth 10.
- Defeating Malakar opens the route/portal to the Wilds. Defeating Thornlord completes the run at the final exit.

### Maps, puzzles, and progression

- Floor layouts are fixed and repeat by depth across new games; a New Game resets the run, not the map design. Enemy and loot details can still vary.
- Crypt maps use a versioned catalog of larger, irregular cave chambers and winding passages. Keep the catalog version with the save so older runs retain their remembered geometry. Do not randomize a new map on every New Game.
- Previously visited floors retain their own world state when revisited: enemies, drops, opened chests, shrine use, and puzzle progress. Stairs go both up and down.
- Stair requirements rise gradually with depth (three to seven ordinary kills) and also require defeating a designated elite shown to the player.
- Rune gates appear on relic floors. Each presents three rune symbols and a clue for their order. Solving the puzzle opens the gate and reveals a reward chamber.
- A reward chamber stays clear while the player approaches its chest. **Opening the chest** closes the gate and spawns exactly two elite enemies. Killing both reopens the gate. Do not trigger this ambush from merely entering or approaching the chamber, and do not let ordinary enemies spawn or wander into it.
- Ancient Relics are gained from puzzle rewards on depths 2, 4, and 6. A relic can be spent at Malakar’s seal on depth 6 to open the boss encounter. Preserve relic balances and already-reached boss access in compatible older saves.
- This is an objective-driven progression system, not a broad quest-journal system. Do not describe additional quests or puzzle types as existing unless the code has been updated to implement them.

### Combat and enemies

Combat is real-time, close-range action with a basic attack, cooldown skills, HP/MP resources, and occasional ranged or charged enemy attacks.

Current skill buttons:

- **SPIN / Whirlwind:** 4 MP.
- **DASH / Charge:** 5 MP.
- **NOVA / Soul Nova:** 8 MP.

HP and MP are restored manually with potions; do not add automatic refills or passive recovery. Potions, gear, and perk choices should remain explicit player decisions.

Enemies are themed by region and become stronger with depth:

- Crypt: skeletons, slimes, bats, goblins, and bone archers.
- Wilds: wolves, wisps, ogres, and boars.
- Champions can have SAVAGE, SWIFT, ARMORED, or CURSED modifiers.
- Bosses: Malakar (depth 6) and Thornlord (depth 10).

Keep enemy attacks readable and dodgeable. Bone archers telegraph before firing; boars have a charge wind-up. Balance health and damage for the intended depth rather than scaling them without limit.

### Gear, bag, and economy

- The bag holds **24 items** in a **6-column by 4-row grid**.
- Equipment slots are weapon, armor, and helmet. Gear can change attack, defense, and maximum health; items have rarity and pixel-art icons.
- The inventory screen combines equipped gear and stored items. It includes sorting, explicit comparison with currently equipped gear, drag-to-equip, drag-to-sell, and a SELL drop area.
- The comparison should make stat gains and losses clear. Selecting an item must not auto-equip it.
- When the bag is full, the **AUTO-SELL** preference controls safe low-value gear handling. It must protect upgrades, the selected item, and rare/epic/legendary gear. If every item is protected, leave the new pickup on the floor; do not silently delete protected equipment.
- Merchant purchases must check affordability and bag capacity. Keep the merchant preview read-only until the player confirms.
- Keep the bag at 24 slots and persist its contents, equipment, drops, gold, merchant stock, and puzzle rewards without breaking older saves.

### Controls and settings

The portrait phone interface provides touch movement, basic attack, the three skills, HP/MP potions, BAG/INVENTORY, and MENU. Touch controls can be resized, repositioned, reduced/hidden, and adapted for left-handed play. Keyboard bindings are also supported for testing and accessibility.

The bag title bar includes separate MUSIC, AUTO-SELL, and SOUND toggles. Preferences persist locally. Background music streams from `public/crypt-theme.mp3`; sound effects are synthesized with WebAudio. Keep music and effects independently controllable and preserve the current browser-audio unlock behavior.

### Technical handoff

This is a React + TypeScript + Vite mobile web game, not a native Android application. The main game component is `src/components/GbaDiablo.tsx`; it owns the canvas game loop, HUD, touch UI, and major game flows. Supporting systems live under `src/lib/`, including combat balance, gate puzzles, relic progression, floor history, stair objectives, loot, inventory comparison, controls, and audio. Visual components such as item icons and touch-control layout live under `src/components/`.

Before changing a system:

1. Search the current code and tests; do not assume this prompt is newer than the source.
2. Keep changes focused on the user’s request. Do not redesign other screens as collateral work.
3. Preserve portrait-only mobile behavior, repeatable maps, saved-floor state, and old-save compatibility.
4. Add or update a regression test for gameplay changes.
5. Run `pnpm --filter @workspace/crypt-of-malakar run typecheck` and `pnpm --filter @workspace/crypt-of-malakar run test`. For a production build, provide the required `PORT` and `BASE_PATH` environment variables.
6. Report what changed and what was actually tested. Separate implemented behavior from future ideas.

---

## Short summary

**A portrait-only GBA-style action RPG:** explore ten repeatable crypt-and-wilderness floors, fight biome-specific monsters, improve gear and perks, solve rune gates, collect relics, revisit earlier floors for missed loot, and defeat Malakar and Thornlord.
