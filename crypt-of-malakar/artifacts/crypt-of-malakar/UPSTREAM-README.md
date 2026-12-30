# Crypt of Malakar

A GBA-style (240x160) touchscreen action RPG: Diablo-style combat, procedural
crypts and an outdoor forest world, randomized loot with drag-and-drop
equipment, champions, shrines, a wandering merchant, boss portals, perks, and
a chiptune soundtrack. Play is touch-only — on-screen D-pad, attack, skills,
potions, bag and menu buttons.

## Requirements

- [Bun](https://bun.sh) 1.x (or Node 20+ with npm)
- No API keys or accounts needed — everything runs locally

## Run it

```bash
bun install
bun run dev
```

Then open the printed local address (usually http://localhost:8080) on a phone
or in a browser with touch/mobile emulation enabled.

To make a production build:

```bash
bun run build
bun run preview
```

## Where things are

| Path | What it does |
| --- | --- |
| `src/components/GbaDiablo.tsx` | The whole game: maps, combat, loot, menus, save/load |
| `src/components/forestScenery.ts` | Forest decoration: ponds, fences, signposts, flowers, trail |
| `src/components/itemIcons.tsx` | Procedural 16x16 pixel-art icons for every item |
| `src/lib/gameAudio.ts` | Chiptune music and sound effects (WebAudio) |
| `src/assets/title-keyart.jpg` | Title screen artwork |
| `src/routes/` | App entry points and page metadata |
| `src/styles.css` | Tailwind v4 theme, glow animations, Game Boy styling |

## Notes

- Progress (gold, level, gear, depth) is saved in the browser's localStorage.
- The game needs no backend. `src/lib/lovable-error-reporting.ts` and
  `src/lib/error-page.ts` are optional hosting integrations and can be removed
  if you deploy elsewhere.
