# Crypt of Malakar

A portrait-first, GBA-inspired action RPG where players explore crypts and the Wilds, fight monsters and bosses, collect gear, and return to Ashfen.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/crypt-of-malakar/src/lib/render/` — canvas scene drawing, terrain, sprites, effects, lighting, minimap, and HUD.
- `artifacts/crypt-of-malakar/src/lib/combat/` — enemy and boss updates, attacks, and combat rules.
- `artifacts/crypt-of-malakar/src/lib/inventory/` — loot, gear, bag actions, merchant services, and rewards.
- `artifacts/crypt-of-malakar/src/lib/progression/` — floors, stairs, boss arenas, gates, puzzles, retries, and shrines.
- `artifacts/crypt-of-malakar/src/lib/village/` — Ashfen village state, dialogue, and quest runtime.
- `artifacts/crypt-of-malakar/src/lib/input/` — keyboard, touch controls, gamepad, and action routing.
- `artifacts/crypt-of-malakar/src/lib/saveGame.ts` — run and settings persistence, validation, and legacy saves.
- `artifacts/crypt-of-malakar/src/components/` — game coordinator and screen/panel React components.

## Architecture decisions

_Populate as you build — non-obvious choices a reader couldn't infer from the code (3-5 bullets)._

- Layered body and equipment art lives in `artifacts/crypt-of-malakar/public/hero-layers/`; processed action sheets live in `artifacts/crypt-of-malakar/public/hero-animations/`. Uploaded no-shadow CraftPix Unarmed sheets drive pre-class, Ranger, and Arcanist animations and any class without a weapon; the no-shadow Sword set drives only a Warrior with an equipped sword. Sheets use 104×100 cells, four rows ordered down/left/right/up, and their source frame counts (idle 12, walk 6, run 8, hurt 5, death 7; sword attacks 8/6/8). Idle-up has only four authored frames; the installer repeats those into remaining storage cells while the renderer limits playback to four. `scripts/install-craftpix-hero-body.sh` prefers the uploaded Unarmed sheets, copies the matching `shadow-single` and `shadow-death` art, and rebuilds sheets with one nearest-neighbor scale and feet baseline. Sword attacks combine sword-back/body/sword-front/head layers; code-drawn slash effects are intentionally absent. The current upload has no Unarmed Attack sheet, so unarmed attacks safely fall back to the current walk/idle body until real punch art is supplied. The Iron Sword icon is cropped from CraftPix Sword Idle layers. The shared `body.png` and fallback atlas rows 0–11 use Unarmed Walk; village portraits in atlas row 12 are preserved. Armor and helmet layers retain the same cell grid and map gear bases to cloth/leather/mail/plate or hood/cap/helm/crown; unknown armor uses cloth and unknown helmets are skipped. Until matching equipment animation art is added, armor and helmet layers reuse the closest walk frame.
- Uploaded `armor-sets-v1.zip` layers replace the cloth, leather, and mail armor looks and provide per-animation overlays named `armor-<look>-<animation>.png` (walkattack/runattack are written without hyphens). Animated layers must use the same frame and direction row as the matching hero action sheet; validate each sheet against that animation's frame count and the 104×100 cell grid. If an action overlay is missing or fails to load, use the default 6-frame walk layer with the existing equipment walk frame. The three uploaded 32×32 armor icons are used for cloth and leather armor looks, and Chain Mail, Scale Armor, and Druid Mail; plate and remaining mail/robe item icons retain their prior art.
- For a Warrior with an equipped sword, cloth/leather/mail idle, walk, run, hurt, and death overlays prefer the matching `armor-<look>-<animation>-sword.png`; missing sword-aligned sheets fall back to the existing animation sheet. Attack, walk-attack, and run-attack keep their existing sword-aligned overlays. Unarmed style always uses the unsuffixed sheets. The current steel mail upload replaces all nine unsuffixed mail sheets.

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

- Explore Ashfen and Bellwater, a second town unlocked after the Thornlord, with four new NPCs and an optional saved lantern quest.
- After the Thornlord, begin Act III at the Grave Chapel in Ashfen; Bellwater lies along the east road at Lake Ashmere.
- Bellwater's optional moonmint and sunken-bell quests unlock Mosslight Fen and the Sunken Bell Shrine in sequence, ending in a fight with the Drowned Bellwarden; Gemini art prompts are in `artifacts/crypt-of-malakar/docs/gemini-side-area-prompts.md`.
- The quest ledger names only the current story step and errands already available; later bosses and endings stay hidden.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details

## Crypt of Malakar test workflow

- During game development, run `pnpm --filter @workspace/crypt-of-malakar run test:fast`; it excludes browser tests and may run unit-test files in parallel.
- Before finishing every game update, run `pnpm --filter @workspace/crypt-of-malakar run test`, `pnpm --filter @workspace/crypt-of-malakar run typecheck`, and `pnpm --filter @workspace/crypt-of-malakar run build`.
- `test` runs the complete fast suite first, then the sequential browser suite. Do not omit the full suite before delivery.
