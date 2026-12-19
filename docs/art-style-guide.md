# Mytherial Retro — Art Style Guide & Asset Contract

**Look:** a lost 1993 VGA fantasy FPS/RPG — DOOM, Heretic, Hexen, Daggerfall-era pixel art. Dark, gritty, readable, hand-crafted feel. Limited colour, strong silhouettes, atmospheric lighting. Never modern, never smooth/vector, never anti-aliased with non-palette colours.

## 1. Hard rules (runtime depends on these)

1. **Palette only.** Every opaque pixel must be one of the 256 RGB colours in `src/engine/video/palette.ts` (`RAMPS`, `PALETTE_RGB`). The runtime maps PNG pixels back to palette indices by exact RGB match; any other colour fails validation.
2. **Transparency = PNG alpha 0.** Use the RGBA PNG encoder in `tools/art/lib/png.ts` (via `PixelCanvas.savePng`). Never use a palette colour as a transparency key.
3. **Fullbright ramp (indices 240–255) only for glowing things:** 240–247 fire ramp, 248–255 arcane cold/lightning ramp. These bypass lighting. Everything else is remapped by the light colormaps, so ordinary art must use ramps 0–14 only.
4. **Index layout:** `index = ramp * 16 + shade`; shade 0 = darkest, 15 = brightest. Use `pi(ramp, shade)` from `tools/art/lib/pixel.ts`. Import `RAMP` names from the palette module.
5. **Manifest is the contract.** `assets/art/manifest.json` lists every asset, its file, frame grid and animations. When you generate a PNG it must match the manifest's dimensions (`fw * cols` × `fh * rows`). If you must change dimensions/animation frames, update the manifest too (and tell the Lead in your report).
6. Do **not** edit `src/`, `tools/art/lib/`, or other agents' files. Only work in `tools/art/**` (excluding `lib/`) and `assets/art/**`.

## 2. How to make art

- Write generator scripts in TypeScript under `tools/art/` (e.g. `tools/art/gen-textures.ts`, `tools/art/gen-sprites-enemies.ts`, `tools/art/gen-ui.ts`, `tools/art/gen-sprites-items.ts`). Run with `node tools/art/gen-xxx.ts` (Node 26 executes TypeScript directly; **use explicit `.ts` extensions in relative imports**).
- Build sprites from reusable helper functions (palette-ramp shading, pixel clusters, dithering, brick/stone pattern generators, limb/body primitives) — but tune each asset by hand. Deterministic seeded randomness only (same output every run).
- Add a `tools/art/preview/` contact-sheet generator (`node tools/art/contact-sheet.ts [out.png]`) that renders every manifest asset scaled 3× on a dark background with labels so a human/Lead can review it. Preview files are work products, not shipped assets.
- Run `node tools/check-assets.ts` (provided by the Lead) to verify completeness and palette validity.

### Shading conventions
- Light from top-left. Colour ramps give volume: highlight (shade 12–14), mid (8–11), shadow (4–7), deep outline (1–3). Use dark outlines that are coloured (darkest shade of the local ramp), not pure black everywhere.
- Texture at 64×64 must read at a glance and tile seamlessly on all four edges (wrap coordinates). Avoid one flat fill; use brick/block/plank patterns with per-brick shade variation, mortar lines, cracks, chips, moss/rust/blood accents. Contrast should survive darkening: keep important shapes in shades 6–13 with deep gaps at 1–4.
- Dithering allowed between adjacent shades. Avoid noisy single-pixel "static" fills.
- Sprites: strong readable silhouette, exaggerated proportions (retro), 1px dark outline on the outer silhouette where it helps separation. Doom-style sprites are chunky and expressive, not tiny stick figures — fill the frame.

### 8-rotation convention (enemy sprites, `rows: 8`)
Row index is the character's facing relative to the viewer, clockwise on screen, starting from facing the viewer:
- **row 0** — facing the camera (front view)
- **row 1** — facing front-left (turned ~45° toward the viewer's left)
- **row 2** — profile facing the viewer's left
- **row 3** — back-left (mostly back, turned to the viewer's left)
- **row 4** — back view (facing away)
- **row 5** — back-right
- **row 6** — profile facing the viewer's right
- **row 7** — front-right
Mirroring is acceptable for symmetric designs, but vary at least the weapon/arm side where feasible. Column index = animation frame (see manifest `anims`). Frame 0 of `walk` should be a neutral standing/contact pose. Last `die` frame must be a corpse pile that looks fine lying on the floor.

## 3. M1 Art Pack — "The Ashen Crypt"

All entries already exist in `assets/art/manifest.json`. File paths are relative to `assets/art/`.

### 3.1 Textures — 64×64, opaque, seamless tiling (`textures/<name>.png`)

Walls (drawn on 64×64 vertical surfaces; shade for lighting):
- `wall_brick_grey` — aged grey stone brick, crypt entry; chipped bricks, dark mortar.
- `wall_brick_moss` — darker wet brick with moss/lichen streaks (cistern, spider nest).
- `wall_crypt` — large dark blue-grey ashlar blocks with cracks and damp stains (deep crypt).
- `wall_wood` — vertical dark wooden planks with iron nails and grain (storage rooms, doors).
- `wall_iron` — riveted dark iron plates with rust streaks (vault, boss arena).
- `wall_banner` — crypt stone wall with a hanging tattered crimson banner bearing a gold crown/ash sigil.
- `wall_skull` — dark crypt masonry with carved niches / embedded skulls and bones.
- `wall_rock` — rough natural dark cave rock with cracks (chasm/nest edges, boss arena).
- `door_wood` — heavy closed door: iron-banded vertical oak planks, ring handle. Used as upper/door texture.
- `door_gold` — same style door with a large gold lock-plate and gold trim (gold key door).
- `door_secret` — looks like ordinary `wall_crypt` masonry (subtle, slightly cleaner block); used when a secret door is closed.
- `switch_off` — stone wall with an iron lever/plate in the ON position (off state): lever angled up/left, riveted brass plate.
- `switch_on` — same panel with lever pulled down/right, red glow accents.

Floors (seen in perspective; avoid tiny noisy detail):
- `floor_flag` — worn grey flagstones, large slabs with dark joints.
- `floor_cobble` — dark rounded cobblestones.
- `floor_moss` — flagstones overgrown with damp moss and green puddles.
- `floor_blood` — crypt slabs with dark dried blood stains and scratches.
- `floor_wood` — horizontal wooden planks with nails.
- `floor_metal` — riveted iron plates/grate pattern, dark.
- `floor_dirt` — packed earth with pebbles (spider nest).
- `water_0`…`water_3` — 4-frame animated murky teal water surface (ripple highlights move between frames; mostly teal/navy shades 2–9, highlights ≤ 12; keep bright pixels sparse).

Ceilings:
- `ceil_dark` — dark stone ceiling slabs.
- `ceil_wood` — heavy wooden beams with dark planks.
- `ceil_crypt` — dark ribbed vault stone (deep crypt).
- `ceil_rock` — rough cave rock ceiling, darker than `wall_rock`.

### 3.2 Enemy & FX sprites

Enemies (`rows: 8`, grid sizes in manifest). Animations: 12 cols = walk 0–3, attack 4–6, pain 7, die 8–11. Boss `warden`: walk 0–3, slam 4–7, cast 8–10, pain 11, die 12–16.

- `ghoul` (40×56, world 40×56) — gaunt pale undead husk, hunched, long clawed arms, ragged loincloth, faint glowing eyes (use 1–2 fullbright arcane pixels at most), greenish-grey skin (GREY/SAND/MOSS mixes). Fast, feral.
- `skeleton` (44×60, world 42×58) — armoured skeleton warrior: dented iron cap, rotted leather/cloth remnants, notched rusty sword held in right hand + small round shield or free arm; bone colour SAND/GOLD light shades with dark eye sockets (tiny red or arcane glint).
- `spider` (56×40, world 52×38) — large crypt spider, bulbous dark abdomen with red markings, 8 jointed legs spread wide, pale fangs. Low to the ground.
- `cultist` (40×60, world 40×58) — hooded robed cultist, deep PURPLE/RED robe with gold trim, pale gaunt face inside hood shadow; attack frames with arms raised and arcane glow (248–255) between hands.
- `warden` (96×112, world 96×110) — **boss**: colossal charred undead knight, blackened iron armour (GREY/RUST/NAVY shade mixes) cracked with glowing fire seams (240–244), horned great-helm with burning eye slits, tattered crimson cape, massive two-handed cleaver/greatsword. Should dominate the frame; slightly taller in walk frames' silhouette.

FX / projectiles (`rows: 1`):
- `arrow` (16×8) — steel-tipped fletched arrow/bolt, reads as a flying shaft.
- `fireball` (16×16 ×3 frames) — swirling fireball using FX fire ramp 240–247 with a bright core.
- `darkbolt` (16×16 ×2 frames) — crackling purple/arcane orb (purple/magenta + arcane 248–255 core).
- `boss_fire` (24×24 ×3 frames) — larger, angrier fireball.
- `ember_burst` (32×32 ×4 frames) — explosion expanding then fading (fire ramp).
- `heal_glow` (32×48 ×4 frames) — rising golden/white sparkles and soft cross/plus light (FX arcane 250–255 + gold).

### 3.3 Items & props (`rows: 1`; world size in manifest)

- `potion_health` (16×20) — round glass flask of red healing potion, cork, highlight glint.
- `mana_crystal` (16×20) — faceted blue/cyan glowing crystal with arcane fullbright core/highlights.
- `arrows_bundle` (18×18) — quiver or bundle of arrows with fletching.
- `gold_pile` (20×14) — small pile of gold coins with sparkle.
- `key_gold` (16×20) — ornate golden key with crown-shaped bow.
- `key_iron` (16×20) — heavy dark iron key.
- `tome_heal` (20×20) — thick spellbook, pale leather cover, gold cross/sun emblem, slight arcane glow (248–255 pixels in runes/edges).
- `armor_chain` (24×24) — chainmail hauberk icon (steel mesh shading).
- `weapon_axe` (32×32) — bearded war axe (world pickup).
- `weapon_bow` (32×40) — tall hunting bow with string + quiver silhouette.
- `torch` (16×40 ×4 frames) — standing iron torch/wooden post (base in BROWN/GREY) with animated flame top in FX fire ramp; base height ~24px, flame ~14px. `burn` loop.
- `brazier` (24×36 ×4 frames) — iron tripod bowl with glowing coals and animated flames.
- `barrel` (24×32) — iron-hooped wooden barrel.
- `bones` (28×12) — scattered skull and bones lying on the floor (drawn flat).
- `chest` (32×28) — iron-bound treasure chest, closed.

### 3.4 UI art (`ui/<name>.png`, drawn 1:1 at 320×200)

- `title_bg` (320×200) — full-screen title illustration: moonlit mountain ridge / brooding crypt gate with pillars, cold navy/sky night tones, black silhouettes, embers, a distant tiny warrior silhouette or glowing gate. Leave the upper-middle readable (logo is overlaid at y≈18) and the lower area darker for menu text.
- `title_logo` (320×64, transparent) — big pixel-art wordmark **"MYTHERIAL"** in ancient stone/metal letters with gold highlights (shade ramps GREY/GOLD, dark outline, subtle highlight); smaller subtitle **"THE ASHEN CRYPT"** beneath in gold/white with dark outline. Fits 320 wide, centred.
- `hud_bar` (320×32) — bottom status bar, DOOM-like: dark iron/stone frame occupying all 32 rows. Reserved insets (draw dark recessed boxes/panels at these positions; the engine overlays text/graphics):
  - face frame: x 2–27 (26 wide)
  - HEALTH box: x 30–92
  - ARMOR box: x 94–146
  - MANA box: x 148–200
  - KEYS box: x 206–252
  - WEAPON box: x 256–318
  Add rivets, skull ornaments or carved dividers in gaps (e.g., x 28–30, 93, 147, 201–206, 253–256) and a top border line. Keep insets dark (shades 1–4) so light text reads clearly.
- `hud_face` (24×29 ×6 frames, transparent bg) — hero portrait bust in a dark frame look (engine places it inside the face frame): rugged dark-haired warrior. Frames: `idle` = 0 (neutral), 1 (blink/look), 2 hurt (grimace, blood/bruise), 3 attack (fierce shout), 4 pickup (grin), 5 dead (eyes closed, pale).
- `hud_key_gold` (12×16), `hud_key_iron` (12×16) — small key icons for the HUD, transparent background.
- `wpn_sword` (128×120, 4 frames: idle 0, attack 1–3) — first-person view weapon: armoured/leather-gloved right hand gripping an iron longsword held at the lower right; frame 1 windup, frame 2 big diagonal slash sweep across centre (draw a motion-blur arc using pale grey/steel shades), frame 3 follow-through low-left. Steel GREY ramp, leather BROWN, gold crossguard. Sprite bottom edge = screen bottom of the 168px view; it is centred horizontally.
- `wpn_axe` (136×128, 4 frames: idle 0, attack 1–3) — bearded two-handed war axe with wooden haft and broad steel head; windup high right, crushing overhead/left sweep with arc blur, recovery.
- `wpn_bow` (128×132, 3 frames: idle 0, attack 1–2) — wooden hunting bow held upright left-of-centre by a gloved hand with an arrow nocked; frame 1 drawn string + pulled arrow, frame 2 released (string straight, arrow gone / motion streak).
- `wpn_spell_fire` (96×88, 3 frames: idle 0, attack 1–2) — open/raised left hand, leather bracer, with a small flame in the palm (FX fire ramp); frames 1–2 flare larger.
- `wpn_spell_heal` (96×88, 3 frames: idle 0, attack 1–2) — raised hand with golden/white rising glow and sparkles (gold ramp + arcane fullbright).
- `font_main` (8×8 cells × 95 glyphs = 760×8, transparent) — bitmap font for ASCII 32..126 in order (space, `!"#$%&'()*+,-./`, `0-9`, `:;<=>?@`, `A-Z`, `[\]^_`` `, `a-z`, `{|}~`). Glyph pixels use palette index **14** (GREY shade 14) only; transparent elsewhere. Readable at 1× (caps ~5–6 px wide, 7 px tall, baseline row 6), 1px spacing inside the cell. Lowercase letters must be distinct and legible. The engine recolours index 14 per draw call.

## 4. Review loop

1. Generate assets → run the contact sheet → inspect it with the `read` tool (it renders images).
2. Fix anything that reads poorly (muddy silhouettes, non-tiling texture seams, faces unclear, frames not distinct).
3. Re-run generators, run `node tools/check-assets.ts`, then report what's complete and anything you deliberately changed in the manifest.
