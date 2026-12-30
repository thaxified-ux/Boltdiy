# Gemini prompts for Bellwater's secret areas

The game draws its town backgrounds as 384×258 pixel-art maps. These prompts target that exact canvas and use screen-aligned, four-way paths so they match the game's up/down/left/right controls.

## Mosslight Fen — area background

Create a seamless-looking 384×258 pixel-art background for a Game Boy Advance-era action RPG, viewed from a screen-aligned top-down camera. Show a secret marsh called Mosslight Fen at blue hour: dark teal water, reeds, soft green moonmoss, crooked cypress trees, a small raised hut directly north of the center route, and a lantern. Design the walkable boardwalk as a four-way grid: one straight horizontal route connects the west entrance to the east exit through the center. Connect the hut to this route with a straight vertical boardwalk and an exact 90-degree landing. Optional branches to the three pale-green moonmint clearings must also use straight horizontal/vertical segments and exact 90-degree turns. Every walkable path edge must be parallel to the image borders. Do not draw diagonal paths, diagonal bridges, angled boardwalks, angled hut stairs, or implied diagonal shortcuts. Use crisp 16-bit GBA pixel-art clusters and a restrained blue-green palette with amber highlights. Full-bleed background only: no characters, text, labels, UI, borders, or isometric perspective. Output exactly 384×258 pixels.

## Fixing the generated Fen image in Gemini Edit

Edit the existing Mosslight Fen image. Preserve its colors, trees, hut, water, and GBA pixel-art style, but replace the diagonal walkway to the hut with a route made only of straight horizontal and vertical segments. Connect it to the main bridge with an exact 90-degree turn; move the hut if needed so its entrance lines up with the vertical segment. Remove every angled or diagonal boardwalk, bridge, stair, and walkable shortcut. All walkable paths must run parallel to the image edges and be traversable using only up, down, left, and right. Do not change the rest of the scene or add text or UI.

## Sunken Bell Shrine — area background

Create a 384×258 pixel-art background for a GBA-era action RPG, viewed from a screen-aligned top-down camera. Show a hidden shrine drowned beneath Lake Ashmere: a central stone bell chamber, shallow reflective water, broken blue-gray pillars, worn mosaics, faint cyan light from cracks, and warm gold reflections from a bronze bell. Make the west entrance and east exit easy to read, joined by a straight horizontal dry-stone causeway. Any branch to the bell chamber or quest plinth must run vertically or horizontally and turn at exact 90-degree corners. Align every walkable path with the image borders; do not draw diagonal paths, angled causeways, or diagonal shortcuts. Leave clear walkable space around the chamber and an empty plinth near the lower-right. Use crisp, uncluttered GBA pixel art in deep navy, slate, turquoise, and brass. Keep paths distinct from deep water. Background only: no characters, words, labels, UI, borders, or isometric perspective. Output exactly 384×258 pixels.

## Nera — Fen Warden NPC

Create one full-body character sprite cell for Nera, the Fen Warden: a practical marsh guide wearing a dark teal hooded rain cape, reed-woven shoulder mantle, short boots, and a tiny amber lantern. Friendly, observant expression; muted green and ochre accents; no weapon. GBA-era 16-bit pixel art, 3/4 top-down view consistent with a classic handheld action RPG. Transparent 104×100 pixel canvas, single pose facing down toward the player, centered, with feet at the bottom baseline. Keep the character silhouette compact and readable when the entire cell is drawn about 18 game pixels tall. No text, no scenery, no ground shadow, no extra characters.

## Orin — Sunken Bellkeeper NPC

Create one full-body character sprite cell for Orin, the Bellkeeper: an elderly, gentle spirit in a faded blue-gray ceremonial robe, a small brass bell charm at the chest, and a very subtle cyan edge-light. Calm rather than frightening; no weapon. GBA-era 16-bit pixel art, 3/4 top-down view consistent with a classic handheld action RPG. Transparent 104×100 pixel canvas, single pose facing down toward the player, centered, with feet at the bottom baseline. Keep the character silhouette compact and readable when the entire cell is drawn about 18 game pixels tall. No text, no scenery, no ground shadow, no extra characters, no bloom or blur.

## Integration note

Ask Gemini to return the backgrounds as separate images rather than a collage. For NPCs, keep transparency and the exact 104×100 cell; the game uses one static cell per NPC. If Gemini returns a larger image, crop the character to a transparent 104×100 cell and preserve its bottom-aligned feet.
