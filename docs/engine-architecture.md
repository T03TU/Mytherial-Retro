# Mytherial Retro — Engine Architecture

> Living document. Updated by the Lead as modules land. See `docs/milestones.md` for scope.

## 1. Rendering — 320×200 indexed software renderer

- **Framebuffer:** `320×200` `Uint8Array`, each byte a palette index into `src/engine/video/palette.ts`. View area is the top `320×168`; the bottom 32 rows are the HUD. Presented via one `ImageData` → `putImageData` on an offscreen 320×200 canvas → nearest-neighbour `drawImage` onto the visible canvas.
- **Palette lighting:** 32 light levels (0 = full bright … 31 = darkest/fog) built as colormaps `colormap[level*256 + index]`. Fullbright indices 240–255 bypass colormaps. A *mood* = fog colour + fog strength + tint; built-in moods are `crypt`, `moss`, `day`, `dusk`, `night`, `rain`, `fog`, `snow`, `snow_night` (M1 maps use `crypt`; M2 outdoor maps select a mood every frame from the sim clock/weather via `outdoorMood(clock)`, plus an ambient light multiplier from `outdoorLight(clock)`). Per-sector base light × ambient + distance fog choose the level; `LevelRuntime.setAtmosphere(mood, sky, ambient)` applies M2 atmosphere without rebuilding the level.
- **World geometry:** maps compile to axis-aligned rectangular **sectors** (convex), each with `x, y, w, h` (world units), `floorZ`, `ceilZ`, floor/ceiling textures, light, flags. Grid cells (64×64 units) reference sectors. Rendering is a depth-buffered portal flood-fill from the camera sector:
  - each sector is drawn once per frame (visited set) through all portal walls whose neighbour is not yet visited (breadth-first, depth-limited);
  - floors/ceilings via per-row world-space scanning; walls via per-column texture mapping with upper/lower step sections for height changes;
  - a per-pixel `Float32Array` z-buffer (forward depth) resolves all occlusion, including sprites;
  - sky: after geometry, pixels with `z = ∞` receive the panoramic sky texture from the map's sky definition, tinted through the active mood colormap (so night/rain/dusk read correctly).
- **Sprites:** camera-facing billboards with 8-rotation rows, animation column index, per-pixel depth test, palette/fullbright handling. Drawn far-to-near; per-pixel z-test.
- **2D layer:** weapon view-sprite, HUD, menus, fonts drawn with 2D blits into the same framebuffer. Weapon overlays sit bottom-centre at y=168 and are sheets `128×120×4`, `136×128×4`, `128×132×3`, `96×88×3` (column 0 idle, columns 1+ attack).
- **Camera:** yaw + pitch (y-shear, Build-style). Projection: `x = 160 + F * (u / z)`, `y = 84 + pitchShift - F * (h / z)` with `F = 160` (90° horizontal FOV), `u` = right component, `z` = forward component, `h` = height above eye (for the view area centre y=84).

## 2. Coordinate system & units

- World units: 1 cell = 64×64 units. Player radius 16, height 56, eye height 41, crouch eye 28 / height 36, max step-up 24. Typical room 256–512 units.
- Movement: walk 165 u/s, run 290 u/s (Shift), jump, crouch (C/Ctrl).
- Axes: `x` east (right), `y` south (down on the automap); angle `0` = east, increasing clockwise on the map (+y). Heights: `z` up, floor `0` is the reference level.
- Tick: 60 Hz fixed simulation (`STEP = 1/60 s`), up to 5 sub-steps per rendered frame; rendering runs once per animation frame.

## 3. Map format (grid + sector legend)

Maps are text files `content/maps/<name>.map.txt` compiled by `src/engine/map/compiler.ts` into a runtime `MapDef` (used identically by browser and Node tests). **The compiler header comment is the authoritative grammar.** Current shape:

```
# name: ashen_crypt
# title: The Ashen Crypt
# mood: crypt            (colormap mood: fog/tint preset)
# sky: sky_marches       (optional sky texture name; M2 world maps use sky_marches)
# par: 720               (par time in seconds, optional)

[zones]
crypt = wall:wall_crypt

[legend]
. = floor:floor_flag ceil:ceil_crypt floorH:0 ceilH:128 light:0.55 zone:crypt
? = floor:floor_flag ceil:ceil_dark floorH:0 ceilH:112 light:0.5 zone:wood door:door_secret manual:no tag:1 secret
L = floor:floor_metal ceil:ceil_dark floorH:48 ceilH:112 light:0.5 zone:iron tag:2
E = floor:floor_flag ceil:ceil_crypt floorH:0 ceilH:160 light:0.82 zone:banner exit
# = solid

[actions]
1 = open_door
2 = move_floor -48 75 wait=8

[things]
player_start 7 37 angle:270
ghoul 9 25
switch 21 10 e tag:1 tex:switch_off alt:switch_on
gold_pile 7 19.5 amount:25

[place]                 (optional object-character layer; spaces = empty)
[map]
#######...####
...
```

- `[map]` rows are cells top-to-bottom (north-to-south). Each non-solid legend character becomes a cell whose sector properties come from that legend line; `#` is solid. Equal adjacent cells are merged into rectangular sectors.
- **Legend line fields:** `floor:<tex> ceil:<tex> floorH:<n> ceilH:<n> light:<0..1> zone:<name>` plus optional `wall:<tex>` override, `anim:<base>`, `water`, `exit`, `flicker`, `sky`, `secret`, `tag:<n>`, `door:<tex>`, `key:gold|iron`, `manual:no`.
- **Doors:** a legend entry with `door:<tex>` compiles to its own sector whose ceiling opens to let the player through. `key:` locks it. `manual:no` makes it switch-only (the `?` secret door). If a door has `tag:<n>` and no matching `[actions]` entry, `open_door` is auto-created. `D` = wood door, `i` = iron-key door, `g` = gold-key door, `?` = secret door (`tag:1`).
- **Sector flags:** `secret` (walk-in secret, counted by `enterSecret`; `1` grotto and `3` reliquary in M1) and `exit` (`E`; requires the Warden dead in M1). A secret door's own cell is also flagged `secret`, so passing through it counts.
- **Switches:** `switch <cellX> <cellY> <n|e|s|w> tag:<n> tex:<before> alt:<after>` — must sit on a walkable cell facing a solid wall (the facing cell `cx+dx, cy+dy` is the wall). The switch replaces that wall face's texture with `alt` when used.
- **Actions:** `[actions]` lines `tag = open_door` or `move_floor|move_ceil <delta> <speed> [wait=<s>] [once]`. `delta` is signed world units (positive = up); `speed` units/s; `wait` seconds to hold at the far end before returning (0 = stay); `once` = do not reverse. Without `once`, the mover is cyclic and resets when the player has left its sectors. M1's lift (`tag:2`, `L`) is a cyclic `move_floor -48 75 wait=8`; the wall switch (`switch 25 14 s tag:2 …`) drives it.
- **Things:** `[things]` lines `kind cellX cellY [key:value | flag ...]` with fractional cell coordinates allowed (converted to world units at `CELL_SIZE = 64`). `angle:<deg>` sets facing (MC convention, 270 = north); `amount:<n>` sets gold pile value; `ambush` marks sleepers. Things must sit on walkable cells (`tests/map.test.ts` enforces this for M1).
- **Compiler output:** `sectors[]` (runtime sectors with resolved textures), `cells[]` (sector id per cell, `-1` solid), `things[]`, `switches[]` (with wall index/tag/textures), `actions` map, `sky`, `mood`, `gridW/H`, title/par.
- **Importing:** `src/main.ts` imports the maps and text with Vite `?raw` (`import mapText from "../content/maps/ashen_crypt.map.txt?raw"`); Node tests read the same files with `fs.readFileSync` in `tests/helpers.ts`. No copy of the data lives in code.
- **World maps (M2+M3):** M2 Marches — `greyford` (town), `stonebridge` (hamlet), `frostmere` (ridge + Pinewatch Camp), `barrow_hollow` (Old Barrow Ruin + Hollow Hermitage), `mire` (Mire Cave + Mire Hollow). M3 hubs/packs — `veylcrest`, `crownspine_pass`, `wardstone_depths` (Crownspine/Veylcrest), `marvona`, `brass_gate`, `sunken_aqueduct`, `saffron_road`, `saffron_dunes` (Sestara/Sarvandi frontier). Outdoor maps use `mood`/`sky` and runtime clock/weather atmosphere (`outdoorMood`/`outdoorLight`); M3 maps may be 44×30. `tests/world-maps.test.ts` validates maps, locations, portals and interact placement. `[things]` support (M2+M3):
  - `spawn_point <cellX> <cellY> id:<name> [angle:<deg>]` — named player start used by map entry and portals (`arrival`, `from_greyford`, …).
  - `portal <cellX> <cellY> to:<mapId> spawn:<spawnId>` — travel trigger; using it calls `sim.travelTo(mapId)` and places the player at the destination `spawn_point`.
  - `interact <cellX> <cellY> id:<interactId>` — world interactable resolved from `content/world/interacts.json` (notice board, wanted posters, ledgers, barrow inscriptions, …); its text/effects are condition-gated (skills, evidence, flags).
  - Enemy things accept the M2 kinds `bandit`, `bruiser`, `soldier`, `raider` (see `src/game/defs.ts`). World NPCs are not map things: `WorldRuntime.refreshNpcs()` places them each map load/refresh from the sim's `npcsOnMap()` schedule into `RenderNpc` billboards with `npc_*` sprites.

## 4. Module map

| Path | Responsibility |
|---|---|
| `src/engine/core/` | RNG (`rng.ts`), math helpers (`math.ts`) |
| `src/engine/video/` | palette, colormap, framebuffer/blitter, PNG→indexed image decoding, font text + wrapping, textures |
| `src/engine/map/` | map text parser/compiler, grid queries (`sectorAtPoint`), LOS (`hasLineOfSight`), A* (`findPath`) |
| `src/engine/render/` | world renderer (sector portal + z-buffer + sprites), sky |
| `src/engine/audio/` | WebAudio playback (buffers, looping music, variants, volumes, ducking) |
| `src/engine/input/` | keyboard + mouse (pointer lock) state + bindings |
| `src/engine/assets/` | manifest loading (art/audio) |
| `src/engine/save/` | localStorage slots, export/import, settings persistence |
| `src/game/` | `defs.ts` (numbers/weapons/enemies/pickups incl. M2 enemy kinds), `level.ts` (LevelRuntime: sectors, doors, movers, switches, secrets, `setAtmosphere`), `physics.ts`, `runtime.ts` (GameRuntime: player, combat, AI, projectiles, pickups, run state, NPC billboards, portals/interacts/spawn points), `world-runtime.ts` (WorldRuntime: sim↔runtime bridge, focus/use, dialogue/services/encounters, NPC placement, atmosphere, v2 world save/load), `m1text.ts` |
| `src/sim/` | DOM-free M2 world simulation: `content.ts` + `contentFiles.ts` (schemas, validation, raw JSON bundle), `skills.ts`, `clock.ts`, `factions.ts`, `knowledge.ts`, `quests.ts`, `character.ts`, `npcs.ts`, `economy.ts`, `conditions.ts`, `events.ts`, `scenario.ts` (The Broken Truce beats/evidence/outcomes/off-screen events), `dialogue.ts`, `world.ts` (`WorldSim`), all deterministic/seeded |
| `src/ui/` | `hud.ts` (face, bars, weapons, messages, banner, boss bar; M2 status strip, objective/deadline/WANTED line, reading panel, focus prompt), `screens.ts` (title, help, settings, intro/story pages, pause, dead, intermission, victory), `chargen.ts` (character creation), `dialogue.ts` (typewriter dialogue + portraits + choices + conversation log), `trade.ts`, `train.ts`, `journal.ts` (QUESTS / HERO / MAP fast travel / RECORD tabs) |
| `src/main.ts` | browser bootstrap, asset load, M2 content/map loading, state machine, input→runtime, overlay routing, audio drain/music, v2+v1 save handling |

## 5. Asset loading & validation

- Art: `GET art/manifest.json` → PNG files decoded into RGBA → each opaque pixel mapped to a palette index (exact RGB match; mismatch throws). Images become `Texture`/`SpriteSheet`/`UiSheet` objects of `Uint8Array` indices. `assets/art/manifest.json` is the contract (12 UI sheets incl. `font_main.png`/`title_logo.png`, 45 textures incl. M2 terrain/sky, 48 sprites incl. M2 `npc_*`, M2 enemy/item/prop sprites).
- Audio: `GET audio/manifest.json` → WAV files decoded with `AudioContext.decodeAudioData` → `AudioBuffer`s. Browsers require a user gesture to start audio; the title screen's first key/click resumes the context. 53 SFX (incl. M2 creature/NPC one-shots) + 4 music tracks (`title`, `dungeon`, `combat`, `boss`).
- Text: `GET text/m1.json` merged over defaults in `src/game/m1text.ts` (`DEFAULT_M1_TEXT`) — used by the M1 legacy path and story screens; M2 content lives in `content/world/*.json` (see §6) imported with `?raw` in `src/main.ts`.
- Validation: `node tools/check-assets.ts` checks manifest/dimensions/palette. Current: **checked 162, missing 0, errors 0, warnings 0** (M1 baseline was 120; M2 added 17 textures, 22 sprites, 3 SFX and regenerated the title logo as `THE GREYFORD MARCHES`). Art generators live in `tools/art/` (`gen-title-logo.ts`, `gen-textures-m2.ts`, `gen-sprites-m2.ts`, `lib/humanoid-m2.ts`, …); audio generators in `tools/audio/` (recipes in `tools/audio/recipes/`). `tools/art/contact-sheet.ts` renders previews into `tools/art/preview/`.

## 6. World simulation & M2 content

`src/sim/**` is DOM-free, deterministic (seeded `Rng` only; no `Math.random()` or wall clock) and Node-testable. `WorldState` is plain JSON-serialisable data: `version`, `seed`, `character`, `clock`, `knowledge` (evidence, flags, rumours, per-NPC knowledge, counters), `factions`, `npcStates`, `scenario`, `quests`, `economy`, `currentMap`, `discoveredMaps`, `visitedLocations`, `playSeconds`, `kills`. Rendering consumes read-only views; gameplay dispatches commands to `WorldSim`.

### Content bundle (`content/world/*.json`)

`parseWorldContent(texts)` in `src/sim/contentFiles.ts` parses the world files (`WORLD_FILES`: `chargen`, `items`, `economy`, `locations`, `npcs`, `scenario`, `interacts`, `maps`, `dialogues`, plus M3 `spells`, `recipes`, `arena`, `academy`) and `buildWorldContent()` in `content.ts` validates them into `WorldContent`:

- `chargen.json` — `appearance` option lists (gender presentation, face, hair, skin, build), `origins` (`west` Western Kingdom, `north` Northern Clans), `backgrounds` (3 per origin: commoner/merchant/soldier; hunter/sailor/retainer) with `desc`, `kitText`, `items`, `gold`, `unlockWeapons`, `arrows`, `armor`, `skills`, `relationships`, `factionDeltas`, `lead` hint and intro text.
- `items.json` / `economy.json` — item defs and merchants (`stock`, price modifiers, restock); dynamic prices via `WorldSim.buyPrice/sellPrice/stockOf`.
- `locations.json` — 47 named locations across the 5 maps: `{id, name, map, cx, cy, angle, outdoor}`. Outdoor locations use the outdoor clock atmosphere.
- `npcs.json` — 30 named NPCs (12 core cast): `id, name, shortName, role, origin, faction, sprite, personality, values, home, schedule, weatherLoc, knowledgeTags, social, core, trains, desc`. Schedules resolve to a location per time phase (with weather fallback); `npcsOnMap()`/`WorldSim.npcsHere()` return who is present; `npcStates` tracks state (`alive`, relocated/hiding/left/dead), memory/relationship deltas.
- `scenario.json` — "The Broken Truce": `beats`, `evidence`, `secondSparks`, `offscreenEvents`, `outcomes` (5, including `OUT_DEFAULT_ESCALATION`), `quests`, `deadline`, `defaultEscalationMinute`, `secondSpark*` tunables. Clues may be discovered in any order; every outcome is reachable and materially changes patrols/hostiles/prices/NPC states/messages (`resolveOutcome`, `tickScenario`).
- `dialogues.json` — per-NPC `{entry: [{cond?, node}], nodes: {id: DialogueNode}}`. Nodes have `speaker?`, `text: TextSpec` (string or condition-selected variants), `choices` (`text`, `next`, `cond?`, `effects?`, `once?`, `tag?`) and `effects?`. Effect types cover evidence, flags, relationships, faction standing, tension, gold, items, rumours, skill practice, quest/beat progress, path commitments, outcome resolution, combat encounters, services (trade/train), NPC state, spell unlock, messages, heal, price shock and dialogue end. `DialogueSession` tracks `npcId, nodeId, speakerName, text, choices, done, entered, pending`.
- `interacts.json` — `interacts` (per-id speaker + condition-selected `text` variants + `effects`; skill/evidence-gated alternatives resolved by `useInteract`) and `triggers` (map-enter / beat triggers with conditions, effects and texts).
- `maps.json` — `startMap` (`greyford`), `startSpawn` (`arrival`) and per-map metadata (`name, region, desc, wx, wy, links, outdoor`).

### Simulation modules (`src/sim/`)

- `clock.ts` — day/minute clock, phases `dawn/day/evening/night`, weather `clear/rain/fog/snow`, deterministic weather roll per 6-hour block, `outdoorMood(clock)`, `outdoorLight(clock)`.
- `skills.ts` — six use-based skills (`SKILL_SWORD_SHIELD`, `SKILL_TWO_HANDED_AXES`, `SKILL_ARCHERY`, `SKILL_SNEAK_INFILTRATION`, `SKILL_SPEECH_TRADE`, `SKILL_SURVIVAL_TRACKING`), XP practice, level-up bonuses, training costs.
- `factions.ts`, `knowledge.ts`, `quests.ts`, `character.ts`, `npcs.ts`, `economy.ts`, `conditions.ts`, `events.ts`, `dialogue.ts`, `scenario.ts` — standing and off-screen faction events; evidence/flags/rumours/NPC knowledge; quest log; character state (gold/items/weapons/skills/arrows/armor/mana); NPC placement; merchant pricing/stock; condition evaluation + text variants; effect application; dialogue graph runner; scenario beats/outcomes. `world.ts` (`WorldSim`) orchestrates: `newCharacter`, `advance(minutes)`, `travelTo`, `mapEnterEvents`, `discoverMap`, `visitLocation`, `startDialogue/chooseDialogue`, `useInteract`, `buyItem/sellItem`, `trainingOffers/train`, `serialize`.
- Tests: `tests/sim-content.test.ts`, `tests/sim-world.test.ts`, `tests/world-maps.test.ts`, `tests/world-runtime.test.ts`.

### M3 vertical-slice additions (2026-12-20)

- `WORLD_FILES` / `parseWorldContent` now also load M3 bundles: `spells.json`, `recipes.json`, `arena.json`, `academy.json`, `politics.json`, `underworld.json`.
- `WorldContent` indexes M3 defs: `spells`, `recipes`, `arena` (fighters/events), `academy` (courses), politics/underworld data. `SkillId` expanded to 12 skills; `FactionId` expanded for the nine-civilisation set (+ `FAC_ASH_KINDLED`); `OriginId` expanded to 9 origins; `SPELL_SCHOOLS` added.
- New condition/effect support: spell/recipe/companion/arena/academy/crime/travel conditions (incl. `arenaWinsMin`, `hasCompanion`/`notHasCompanion`); effects `learnRecipe`, `craft`, `enrollAcademy`, `academyLesson`, `arenaBout`, `companion`, `dismissCompanion`, `mount`, `unlockTravel`, `crime`; service requests extended with `craft|academy|arena|spellbook|fence|politics`.
- `WorldSim` save bumped to **v3** (`WORLD_SAVE_VERSION = 3`) with v2 load migration; state adds `academy`, `arena`, `crime`/politics hooks and character M3 fields (`recipes`, `companions`, `mounts`, `activeMount`, `travel`).
- `WorldRuntime.serializeWorld()` writes **WorldSave v3** (`{version:3,runtime,world,curMap}`) and accepts v2/v3 on load. Runtime mirrors sim travel modes (`syncTravelToRuntime`) and supports deep-water swim/boat gating, mount speed bonus, ladder climb (`thing.kind === "ladder"`), and companion follow/assist billboards.
- Region packs (M3): 13 total maps, 50 NPCs, 86 locations, 71 items, 11 quests, 14 evidence, 46 interact defs. New textures `floor_sand`, `wall_sandstone`, `floor_marble`, `wall_marble`; new NPC sprites `npc_scholar`, `npc_legion`, `npc_sarvan`, `npc_preacher`.

## 7. Run state, input, save, and QA hooks

### Main state machine (`src/main.ts`)

`mode` is one of `title | help | settings | chargen | intro | playing | dialogue | trade | train | journal | paused | dead | intermission | victory`.

- **Boot:** load art/audio manifests and font, `m1.json`, parse `content/world/*.json` via `parseWorldContent` (raw imports with `?raw`), compile the 8 M3-slice world maps plus the M1 `ashen_crypt` fallback, construct `WorldRuntime(worldContent, worldMaps, text, undefined, "mytherial")`, enter `title` (`audio.playMusic("title")`).
- **Title:** `NEW GAME` → `chargen`; `CONTINUE` (if a quick-save exists) → `quickLoad()`; `HOW TO PLAY` (help pages); `SETTINGS`. Returning from help/settings restores the prior menu index. Title logo now reads `MYTHERIAL — THE GREYFORD MARCHES`.
- **Chargen (`chargen.ts`):** rows for NAME (keyboard letters/space/backspace via raw key presses; Enter leaves the field), ORIGIN, BACKGROUND, gender presentation, face, hair, skin, build, START, BACK. Up/Down (or W/S) moves rows; Left/Right (A/D) cycles options; START creates the character on the sim (`newCharacter`) and calls `startWorldWith(opts, false)`.
- **Intro (`intro`):** paginated `drawStoryPage` pages built from `origin.intro`, `background.lead`, `Lead: <leadHint>` and `Kit: <kitText> (<gold> gold)`; Enter advances, Esc skips, then `beginPlaying()` enters `playing`, requests pointer lock and starts music.
- **Playing:** fixed `STEP` sub-steps call `wr.update(step, buildPlayerInput())`; `WorldRuntime.update` advances the sim clock (`dt * scenario.minutesPerSecond`), applies clock/weather atmosphere (`setAtmosphere(outdoorMood, sky, outdoorLight)`), mirrors character↔player fields, updates focus and drains sim events (messages, banners, evidence, outcomes, combat encounters, services, heal). `use` triggers `wr.handleUse()` (talk to focused NPC / read focused interactable / use focused portal). `Tab` opens the journal. `F5`/`F9` quick-save/quick-load. `Esc` pauses. Runtime `status === "dead"` after `statusT > 1.0` enters `dead`.
- **Dialogue (`dialogue.ts`):** opened by `wr.talkTo(npcId)`. Full-panel overlay with speaker name, typewriter body, decoration divider, choices (scrollable, Up/Down or number keys 1–9, Enter picks, Esc leaves). The current speaker's `npc_*` sprite is shown in a framed portrait box left of the choices; `L` toggles a scrollable conversation log (`UP/DOWN SCROLL  ESC CLOSE`). Choosing a tagged `TRADE`/`TRAIN` choice emits a service event handled by `openService()`; combat/outcome events close the dialogue or update the world.
- **Trade / Train (`trade.ts`, `train.ts`):** overlays operate directly on `WorldSim` (`buyItem/sellItem`, `train`), showing merchant stock/prices/gold or training offers; closing calls `wr.refreshFromSim()` so the runtime HUD matches.
- **Journal (`journal.ts`, `Tab`):** four tabs `QUESTS` (main + side quests with current step), `HERO` (background, attributes, skills, equipment), `MAP` (discovered/visited/undiscovered maps with world links; Enter on a discovered map calls `wr.fastTravel(mapId)` for 90 sim minutes), `RECORD` (tension, deadline, faction standing, evidence, rumours).
- **Pause (Esc or pointer-lock loss):** `RESUME`, `SAVE GAME`, `LOAD GAME` (when a quick-save exists), `SETTINGS`, `HOW TO PLAY`, `QUIT TO TITLE`. Simulation is frozen while paused.
- **Dead:** `RETRY FROM START` (fresh world at the start of Greyford), `LOAD LAST SAVE`, `QUIT TO TITLE`.
- **Legacy M1 path:** a v1 quick-save (or `ashen_crypt`) constructs a standalone `GameRuntime` in `legacyRt` (`activeRt()` returns `legacyRt ?? wr.runtime`); M1 intro/death/intermission/victory screens remain available for it.
- **Pointer lock** does not engage under automation; the "CLICK TO CAPTURE MOUSE" hint stays visible in automated screenshots. Mouse look depends on the browser's pointer-lock/`movementX`, which is untested in automation — manual verification needed.

### Input contract (`src/engine/input/input.ts`, `buildPlayerInput`)

- Actions: `forward/back/left/right` (WASD), `turnLeft/turnRight` (arrows/Q/E), `run` (Shift), `walk` (Alt), `jump` (Space), `crouch` (C/Ctrl), `use` (E/F), `attack` (LMB), `spell` (RMB), weapon slots 1–5 (Digit1–5), `slotNext/slotPrev` (wheel), `pause` (Esc), `menuUp/Down/Left/Right`, `confirm` (Enter/Space), `menuBack` (Backspace/Esc), `map` (Tab journal), quick-save `F5`, quick-load `F9`. `pressedEdge` records every keydown code (`wasPressed(code)`) so UI overlays read keys directly (arrow keys in chargen name entry, Digit1–9 in dialogue, `KeyL` for the dialogue log). `captureKeys` is enabled whenever `mode` is not `title`/`help`/`settings` (so Tab/Backspace/arrows don't leak to the browser).
- **Attack is hold-to-attack:** `inp.attack = input.isActionDown("attack")`; the runtime auto-swings while held whenever `attackTimer <= 0`. `mouseup` is listened for on `window` so the button never sticks after the pointer leaves the canvas.
- `lookYaw/lookPitch` come from accumulated mouse deltas × sensitivity. `slotNext/slotPrev` cycle only unlocked weapons; picking up a `weapon_*` returns `selectSlot` from `applyPickup` and auto-selects it (bow pickup grants +10 arrows).
- Menu keys are edge-triggered (`wasActionPressed`) once per physical press; the menu handler runs before the simulation each frame.

### Save & settings (`src/engine/save/save.ts`)

- `localStorage` key `mytherial_retro_quick` holds the JSON save. M2 saves are `WorldSaveV2 { version: 2, runtime: SaveData, world: WorldState, curMap }` written by `WorldRuntime.serializeWorld()`; `WorldRuntime.isWorldSave(raw)` / `WorldRuntime.loadWorld(content, maps, text, raw)` validate and restore the sim, map, runtime (incl. player position/stats, enemies, NPC placements, time) without re-spawning outcome hostiles already present. M1 v1 runtime saves (`version: 1`, `mapName`, `savedAt`, `summary`, `time`, `status`, runtime state) are still accepted and load into the legacy `GameRuntime` on the `ashen_crypt` map. `F5` and pause `SAVE GAME` write it; `F9`, `LOAD GAME`, dead `LOAD LAST SAVE` and title `CONTINUE` read it. Malformed/incompatible saves are rejected without corrupting the current run (`tests/save.test.ts`, `tests/world-runtime.test.ts`).
- Settings key `mytherial_retro_settings`: `{ mouseSensitivity, sfxVolume, musicVolume, invertY, showFps }`; every adjustment persists immediately. Defaults: sensitivity 0.20 (2–50 step 2 in screen units), SFX 0.80, music 0.60, invertY off, showFps off.
- **HUD text wrapping:** `hud.ts` wraps messages with `wrapText(font, text, SCREEN_W - 16)` (last 6 shown in M2, newest in `goldBright`; M1 up to 8) and wraps banners into a multi-line box. M2 HUD adds a status strip (time, gold, weather/phase, objective + deadline or red `WANTED` line), reading panel for interactables, and the focus prompt box at y=143. Help/settings strings are kept within 24 characters per column or shortened to avoid clipping at 320 px.

### Line of sight & enemy wake

- `hasLineOfSight(world, x1, y1, x2, y2, z1, z2, pad)` samples the segment every ≤12 units and fails if any sample is in a solid cell or within `pad` of that sector's floor/ceiling. Callers must pass `(x1, y1, x2, y2, z1, z2)` in that order (a swapped-argument bug in enemy wake/attacks was fixed in M1 and is locked down by `tests/combat.test.ts`: wake-on-sight beyond hearing range for ghoul/cultist/Warden).
- Regular enemies wake by hearing within 150 units or by sight within their sight range (`ENEMIES[kind].sight`) with LOS. The Warden wakes when `dist < 560 && (los || dist < 300)`; he wakes from the arena entrance corridor once LOS exists.
- **Boss phases:** `hp/maxHp > 0.66` phase 1 (3-bolt volley, 6.2 s), `> 0.33` phase 2 (5 bolts, 4.8 s, summons 2 ghouls), else phase 3 (7 bolts, 3.5 s, summons skeleton + ghoul). Volley bolts are `boss_fire` with splash radius 46 / splash damage 8; slam range 104, 22–32 damage, 1.5/1.3/1.05 s cooldown.
- Boss death sets `bossDead = true`, shows `"THE ASHEN WARDEN IS SLAIN"` + `"The way beyond the throne opens."`, and unseals the exit. Entering the exit sector before that shows `"A wall of ember heat seals the way. The Warden must fall first."`.

### Dev-only QA hook

`src/main.ts` exposes, under `if (import.meta.env.DEV)`:

```ts
window.__mytherial = {
  get runtime() { return legacyRt ?? wr.runtime; },
  get world() { return wr; },
  get sim() { return wr.sim; },
  get content() { return worldContent; },
  get mode() { return mode; },
  get chargen() { return chargen; },
  get audio() { return audio; },
  get input() { return input; },
  startWorld(opts?, skipIntro = true) { ... }, // merges opts over current chargen options
  setMode(m) { ... },
  save: () => quickSave(),
  load: () => quickLoad(),
};
```

It is stripped from production builds. Useful runtime fields for playtests: `player` (`x, y, z, yaw, pitch, health, armor, mana, arrows, gold, weapons, curWeapon, dead`), `getCamera()`, `level` (`sectors, cells, sectorAtPoint, mood, sky, ambient, secretSectors, secretFound, secretsFoundCount, switch/wall data, movers`), `enemies` (with `kind, x, y, z, hp, maxHp, state, attackKind, bossPhase, fromMap`, plus M2 `bandit/bruiser/soldier/raider`), `boss`, `bossActive`, `bossDead`, `projectiles`, `pickups`, `props`, `fx`, `messages`, `banner`, `status`, `statusT`, `time`, `stats`, `flash`, `sfxQueue`, `rng`, `musicRequest`, `damagePlayer(n)`, `damageEnemy(...)`, `spawnEnemyAt(...)`, `spawnPoints`, `portals`, `interactPoints`. `WorldRuntime` (world) exposes `sim`, `runtime`, `currentMapId`, `npcs` (`RenderNpc[]`), `focus`, `dialogue`, `reading`, `lastService`, `timeText`, `weatherText`, `phaseText`, `objectiveName`, `deadlineText`, `wantedPoster`, `travel/fastTravel`, `talkTo/chooseDialogue`, `handleUse/useInteract`, `serializeWorld/loadWorld`. `WorldSim` (`sim`) exposes `state`, `npcsHere()`, `view`, `buyPrice/sellPrice/stockOf`, `trainingOffers`, `buyItem/sellItem/train`, `travelTo`, `advance`.

### Commands

| Command | Purpose |
|---|---|
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Node test runner over `tests/*.test.ts` (currently 75 tests) |
| `npm run build` | typecheck + production Vite build into `dist/` |
| `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` | dev server for playtests |
| `node tools/check-assets.ts [--only art\|audio] [--allow-missing]` | validate manifests, dimensions, palette (currently 162 assets clean) |
| `node tools/art/contact-sheet.ts` | render art preview sheets |
| `node tools/art/<gen>.ts` / `node tools/audio/<gen>.ts` | regenerate art/audio assets |
