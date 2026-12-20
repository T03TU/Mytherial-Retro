# Mytherial Retro — Milestones

## M0 — Studio setup ✅ (complete)
- Git repo, Vite + TypeScript dev tooling (dev dependencies only: `typescript`, `vite`, type-only `@types/node`; zero runtime libraries).
- Agent studio definitions in `.opencode/agents/`, `AGENTS.md`.
- Art/audio contracts and manifests, master palette, asset validation tooling.

## M1 — "The Ashen Crypt" (engine proof, first playable) ✅ (complete)
**Goal:** prove the DOOM-like feel, renderer, art and audio direction in a small complete dungeon crawl (10–15 minutes).

**Status:** complete and committed as the M1 baseline. `npm run typecheck` clean, `npm test` 36 pass, `node tools/check-assets.ts` 120/120 clean, `npm run build` succeeds. Browser playtest verified title/help/settings, new game + intro, movement/doors/keys, all 5 weapons, secrets, boss phases (3/5/7-bolt volleys, slam, ghoul/skeleton summons), death/retry, exit gating, intermission and victory pages.

Acceptance criteria:
- Browser build runs at 60 FPS at 320×200 internal resolution, nearest-neighbour upscaled; title screen with pixel logo + music.
- First-person movement: walk, run, strafe, mouse-look (yaw + pitch shear), jump, crouch; fast Doom-style speed; smooth wall sliding; step-up stairs; water (wading/swimming flag).
- Sector renderer: textured walls with upper/lower step sections, floors/ceilings, sky, palette light/fog colormaps, depth-buffered billboard sprites, 8-rotation enemies, animated textures/sprites, fullbright FX.
- One complete map "The Ashen Crypt": ~20+ rooms/areas, doors (wood + gold-key locked door), a secret door + switch, a lift/mover or two, water cistern, traps/ambushes, 3 secrets tracked.
- 5 weapon/spell slots: Iron Sword, Bearded Axe, Hunting Bow (arrows ammo), Ember Bolt (mana), Healing Light (mana); each with view-sprite animation, distinct sound, stats, and hit rules. Pickups unlock Axe, Bow, Healing Light.
- Enemies: Ghoul, Skeleton Warrior, Crypt Spider, Ash Cultist (ranged), boss The Ashen Warden (multi-phase: slam, fire volley, summons).
- Items: health potions, mana crystals, arrows, gold, keys (gold + iron), tome, armor; HUD with face, health/armor/mana, keys, weapon name, messages, damage flash, pickup flash.
- Game flow: Title → New Game/Continue → intro lore → play → death (retry) → exit trigger → results screen (kills/items/secrets/time) → victory text. Pause menu, F5 quick-save, F9 quick-load (localStorage), settings: mouse sensitivity + SFX/music volume, controls help.
- Audio: 4 music tracks (title, dungeon, combat, boss) with state switching, 50 SFX, spatial-ish attenuation by distance for monster sounds.
- All M1 art/audio manifest entries present and valid (`tools/check-assets.ts` strict passes).
- Automated tests: map compiler, physics, combat damage rules, save/load round-trip, asset manifest; browser playtest verified with screenshots.

## M2 — "Greyford Marches" vertical slice (the first real RPG) ✅ (complete)
**Status:** complete. `npm run typecheck` clean, `npm test` 75 pass, `node tools/check-assets.ts` 162/162 clean, `npm run build` succeeds. Browser playtest verified title (`MYTHERIAL — THE GREYFORD MARCHES`), chargen (name/origin/background/appearance, all 6 backgrounds available), intro pages, playing HUD (status strip, objective/deadline, messages, focus prompt), dialogue (typewriter, portrait, choices, number picks, conversation log, effects), reading panels with skill-gated variants, trade buy/sell, training, portal travel + journal MAP fast travel, day/night/rain atmosphere, "The Broken Truce" default escalation (patrols + hostile raiders + WANTED line + Aftermath objective), death screen/retry, F5/F9 world save/load, with zero console errors.

**Delivered:**
- Character creation: name, gender presentation, face, hair, skin, build; Western Kingdom & Northern Clans origins; 3 backgrounds each (Commoner/Travelling Merchant/Former Soldier; Hunter/Sailor/Clan Retainer) with kit, gold, weapons/arrows/armor, skills, relationships, faction deltas and lead hints.
- Living region: 5 connected maps — Greyford, Stonebridge Hamlet, Frostmere Ridge (Pinewatch Camp), Old Barrow Ruin + Hollow Hermitage, Mire Cave/Mire Hollow — with 47 named locations, 30 named NPCs (12 core cast) with schedules, homes, relationships, knowledge, rumour spread and states.
- "The Broken Truce": 6 beats, out-of-order evidence, "Red" Cass wanted posters/bounty, Mire Cave infiltration, Old Barrow Ember Bolt discovery, relationship side quests, 5 outcomes incl. `OUT_DEFAULT_ESCALATION` with visible consequences (patrols/hostiles, prices/stock, NPC relocation/hiding, WANTED/lines, ambience), off-screen faction events and deadline escalation.
- Systems: dynamic merchant prices/stock, 6 use-based skills with training, day/night + weather atmosphere (moods + sky tint + ambient light), full v2 world save/load (`WorldSaveV2`) with v1 M1 save fallback.
- UI: chargen, story intro, M2 HUD extensions, journal (QUESTS / HERO / MAP fast travel / RECORD), dialogue (portrait + conversation log), trade, train; title logo regenerated as `THE GREYFORD MARCHES`.
- Assets: +17 textures, +22 sprites (incl. 18 `npc_*`), +3 enemy SFX; 162/162 assets valid.
- Note: companions are deferred to M3 (as are the remaining origins/backgrounds beyond the 6 above); Hollow Hermitage is a location within `barrow_hollow`.

## M3 — Systems & wonders
- All 9 origins × 4 backgrounds; complete skill set (combat, stealth, magic, crafting, social), crafting/alchemy/cooking/equipment upgrades.
- Full spell schools + the Mountain Academy of Magic (optional discovery/enrolment, instructors, timetabled lessons, assignments, exams, rival students, spell learning).
- Roman Colosseum gladiator league: NPC gladiators with independent training/competition/careers, tournaments, styles, sponsors, crowd reactions, reputation, different arenas.
- Dynamic kingdoms & factions (wars, succession, conspiracies, trade disputes, rebellions), criminal underworld, companions, mounts, boats/swimming/ladders/world travel.
- First 3–4 regions fully built to the per-region checklist.

**Status (2026-12-20): in progress (expanded vertical slice landed, M2 remains playable).**

Landed in this slice:
- Character creation expanded to **9 origins × 4 backgrounds (36)** with new kits/leads/faction deltas.
- Skill set expanded to **12 skills** (added polearms, smithing/craft, alchemy, cooking/herbalism, veil magic, scholarship/lore).
- New M3 world-data contracts/bundles: `content/world/spells.json`, `recipes.json`, `arena.json`, `academy.json`, `politics.json`, `underworld.json` (loaded/validated via `src/sim/content.ts` + `contentFiles.ts`).
- Crafting/alchemy/cooking/upgrade **recipe data + crafting UI/service** wired (bench/interact -> craft overlay; deterministic recipe checks/costs).
- Spell schools + Academy slice: Veylcrest map/NPCs/interacts, enrolment, course attendance, spell learning hooks, Academy UI.
- Arena slice: Marvona Iron Ring map/NPCs/interact, arena board UI, deterministic bout resolution (rank/fame/wins/losses/purse).
- New hubs/maps connected to Marches travel graph: `veylcrest`, `marvona`, `saffron_road`.
- M3-sized region packs authored (13 maps total): **Crownspine Mountains/Veylcrest** — `crownspine_pass` + `wardstone_depths` with pass camp/shrine, missing-survey side quest, Wardstone-flicker quest/evidence chain, deep-water vault, Ashen Warden boss chamber; **Sestara/Marvona + Saffron Road frontier** — `brass_gate` + `sunken_aqueduct` + `saffron_dunes` with Kindled/legion/patron/oasis side quests, evidence chain, deep-water basin/island, new merchants/interacts/triggers.
- Runtime depth landed: companion recruit/follow billboard + assist attacks, mount speed bonus, deep-water swim/boat traversal gate (`floorZ <= -32` water sectors), ladder climb points, travel-mode sync from sim to runtime.
- Faction IDs expanded for the nine-civilisation world (+ `FAC_ASH_KINDLED`); save format bumped to **WorldSave v3** with v2 migration.
- In-game text readability pass: boldened `font_main` glyphs, 8-neighbour outline, brighter HUD/dialogue colors, text backing panels, persisted `settings.textContrast`.
- Navigation UX: **M local map overlay** (top-down current-map view with player/NPC/portal/interact markers + area labels), HUD area/street label, journal map shows selected-map area names and travel tip, and in-world road/ward sign interactables placed on maps.
- Dynamic world simulation slice: deterministic periodic world events (trade disputes, skirmishes, succession/rebellion/conspiracy crises, war rumours, arena festival, academy dispatch, caravan arrival) adjust tension/prices/faction standing and are logged; crime bounty/heat decays over time; active mount reduces travel time.
- Tests/typecheck/assets/build kept green (`npm run typecheck`, `npm test` 92 pass, `node tools/check-assets.ts` 170 checked / 0 missing / 0 errors, `npm run build`).

Deferred / not yet complete (honest):
- Dynamic kingdom/faction simulation loops (wars, succession, conspiracies, trade disputes, rebellions) beyond static data/faction IDs and periodic event text/effects.
- Criminal underworld systems (crime economy/heat loops, fencing, gangs) beyond basic schema/service hooks.
- Mounted combat and boat-as-vehicle movement (current: mount speed bonus; boat/swim are travel capabilities gating deep water).
- Full arena league simulation (independent NPC gladiator careers/training/schedules/tournaments/sponsors/crowd sim) — current bouts are player-facing deterministic resolution.
- Full Academy simulation depth (timetabled daily schedule enforcement, assignments/exams/rival NPC simulation) — current slice is enrol + attend courses.
- Full 3–4 regions built to the M4 per-region checklist (current slice adds M3-sized packs for Crownspine and Sestara/Sarvandi frontier; other realms remain thin).
- New M3-specific audio pass (current slice reuses existing tracks/SFX; new art textures/sprites were added for the region packs).

## M4 — The Nine Realms (v1.0)
- All nine civilisations fully built: per region — 1–2 major settlements with interiors, 2–3 wilderness areas, 2 dungeons/landmarks, 8+ enemies, 2 bosses, 20–30 named simulated NPCs, 6–10 quests, faction politics, architecture/texture/palette kit, music (theme + combat/dungeon variants), secrets, signature system (arena, academy, voyaging).
- Polynesian archipelago by boat, world-spanning main storyline, balance, polish, desktop packaging, full QA pass.
