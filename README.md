# MYTHERIAL RETRO

**A DOOM-inspired retro fantasy open-world RPG built from scratch in TypeScript.**

Mytherial Retro is a first-person 2.5D role-playing game rendered at 320×200 with an 8-bit palette-indexed software renderer. There is no game engine and no runtime library: the renderer, map compiler, physics, combat, AI, audio pipeline and living-world simulation are all built in-house.

**Current status:** M2 (*The Greyford Marches*) is complete and playable. M3 (*Systems & wonders*) is in progress as an expanded vertical slice: the M3 data/schema/UI foundations, three hub maps, and the first M3-sized region packs (Crownspine + Sestara/Sarvandi frontier) are playable, with runtime traversal/companion depth landed. Full M4-per-region coverage and some deep simulation loops remain deferred (see roadmap/notes).

---

## The game

You arrive in the Greyford Marches, a wet border country where the Western Kingdom's writ is thin and the Northern Clans watch from the pines. A tax convoy has been ambushed, the garrison wants a culprit, and everyone with a sword has an opinion about who burned it.

Create a character from one of nine cultural origins, choose one of four backgrounds per origin (36 total), and make a living in a region that keeps moving without you. NPCs follow daily schedules, remember what you tell them, spread rumours, raise or lower prices, and react to the crisis around them. Investigate the ambush in any order, choose whom to trust, and live with the consequences. "The Broken Truce" has five materially different outcomes — including the one where you do nothing and the border burns.

The M3 slice also opens three new travel hubs: **Veylcrest Academy** (spell lessons/enrolment), the **Marvona Iron Ring** (arena bouts), and the **Saffron Road Caravanserai** (crafting/travel hub). It now includes M3-sized region packs around them: **Crownspine Pass** and **The Wardstone Depths** (Veylcrest), plus **Brass Gate Road**, **The Sunken Aqueduct** and **Saffron Dunes** (Marvona/Saffron frontier), with new NPCs, side quests, evidence, encounters and deep-water traversal.

The presentation is deliberately DOOM-1993: a 320×200 framebuffer, palette-indexed textures and sprites, fullbright fire and magic, chunky pixel UI, and an original synthesized soundtrack.

### Features

- **From-scratch engine** — 2.5D sector renderer with a per-pixel depth buffer, textured walls/floors/ceilings, sky, billboard sprites, palette lighting/fog moods, doors, lifts, secrets and a 60 Hz fixed-step simulation.
- **Living region** — 13 connected maps: the Greyford Marches (Greyford, Stonebridge, Frostmere/Pinewatch, Barrow Hollow/Hermitage, Mire), Veylcrest Academy, Crownspine Pass, The Wardstone Depths, Marvona Arena Ward, Brass Gate Road, The Sunken Aqueduct, Saffron Road Caravanserai and Saffron Dunes. 86 named locations and 50 named NPCs, including 18 core cast members with schedules, homes, relationships, memories and knowledge.
- **Character creation** — name, gender presentation, face, hair, skin and build; 9 origins (Western Kingdom, Northern Clans, Sestaran Empire, Oronthos, Sarvandi Empire, Lanyu Empire, Tsukimori Shogunate, Collective State, Kaweora Isles); 4 backgrounds per origin (36 total), each with kit, skills, relationships and leads.
- **Choices with consequences** — out-of-order evidence, wanted posters and bounties ("Red" Cass), Mire Cave infiltration, Old Barrow magic discovery, relationship side quests, faction off-screen events and five endings that change patrols, prices, NPC behaviour and the state of the Marches.
- **Use-based skills** — sword & shield, polearms, two-handed axes, archery, sneak/infiltration, speech/trade, survival/tracking, smithing/craft, alchemy, cooking/herbalism, veil magic, and scholarship/lore (12 skills), improved by practice or paid training.
- **M3 systems (vertical slice)** — crafting/alchemy/cooking recipes via crafting benches; spell school data + Academy enrolment/lesson UI (Veylcrest); arena league board + deterministic bouts (Marvona Iron Ring); politics/underworld data contracts; companions (recruit/follow/assist), mount speed travel, swim/boat deep-water traversal and ladder climb points; expanded faction/origin/spell/recipe/arena/academy data; world save v3 with v2 migration.
- **Dynamic world systems** — day/night cycle, weather, merchant stock and prices, faction standing, tension, rumours, quests and a deadline that keeps running while you explore.
- **Retro presentation** — palette-only pixel art, 53 retro sound effects, 4 music tracks and a 320×200 UI rendered entirely into the framebuffer.
- **Deterministic and testable** — simulation code is DOM-free, seeded and covered by Node tests; the whole world can be saved and loaded.
- **Zero runtime dependencies** — only TypeScript, Vite and Node type definitions are used in development.

---

## Running the game

### Prerequisites

- **Node.js 26+** (the project is developed and tested on Node 26; tools and tests execute TypeScript directly through Node's native support).
- **npm** (bundled with Node).

There are no runtime libraries. `npm install` only fetches the development toolchain (`typescript`, `vite`, `@types/node`).

### Install

From the repository root:

```powershell
npm install
```

### Development server

```powershell
npm run dev
```

Open **http://127.0.0.1:5173/** and click the game view to capture the mouse.

For a deterministic host/port (useful for playtests and automation):

```powershell
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

### Production build

```powershell
npm run build
npm run preview
```

Open **http://127.0.0.1:4173/**. The production build is written to `dist/`; because Vite uses a relative base, `dist/` can also be served by any static file server.

### Verify the project

```powershell
npm run typecheck
npm test
npm run assets:check
```

Expected results: clean typecheck, **92/92 tests passing**, and **170 assets checked with 0 errors**.

Optional asset tooling:

```powershell
npm run art:contact    # render art preview sheets into tools/art/preview/
npm run audio:check    # validate generated audio files
```

### Saves

Quick-saves use browser `localStorage` under `mytherial_retro_quick`; settings use `mytherial_retro_settings`. Clearing site data removes both. Use **F5** to save and **F9** to load.

---

## Controls

### Exploration and combat

| Input | Action |
|---|---|
| Mouse | Look around (click the game view to capture the pointer) |
| W / A / S / D | Move and strafe |
| Arrow keys or Q / R | Turn left / right without the mouse |
| Shift | Run |
| Alt | Walk slowly |
| Space | Jump |
| C or Ctrl | Crouch |
| Left mouse button | Attack with the current weapon |
| E or F | Talk, read, use, craft/arena/academy boards, or travel through a portal |
| 1 – 5 | Select weapon/spell: Sword, Axe, Bow, Ember Bolt, Healing Light |
| Mouse wheel | Cycle unlocked weapons |
| Tab | Open the journal |
| M | Open/close local navigation map (streets/areas/portals/NPCs) |
| F5 / F9 | Quick-save / quick-load |
| Esc | Pause menu |

Only unlocked weapons can be selected. The Ember Bolt is discovered in the Old Barrow; Healing Light is part of several starting kits.

### Menus and overlays

| Screen | Controls |
|---|---|
| Title / pause / death | Up/Down or W/S to choose, Enter to confirm, Esc to go back |
| Character creation | Type a name, Up/Down to move rows, Left/Right to change options, Enter to confirm, Esc to go back |
| Dialogue | Up/Down or number keys 1–9 to choose, Enter to reveal text / confirm, Esc to leave, **L** to open the conversation log |
| Trade | Up/Down to select, Enter to buy or sell, Tab to switch between buy and sell, Esc to leave |
| Training | Up/Down to select, Enter to train, Esc to leave |
| Crafting | Up/Down to select recipe, Enter to craft, Esc to leave |
| Arena | Up/Down to select bout, Enter to fight, Esc to leave |
| Academy | Up/Down to select course, Enter to enrol/attend, Esc to leave |
| Journal | Left/Right to change tabs (QUESTS / HERO / MAP / RECORD), Up/Down to select, Enter to fast-travel on the MAP tab, Esc to close |

---

## Project structure

```
src/
  engine/      rendering, map compiler, physics support, audio, input, save, asset loading
  game/        runtime gameplay: player, combat, AI, items, level runtime, world bridge
  sim/         DOM-free living-world simulation: NPCs, dialogue, quests, factions, economy
  ui/          HUD, menus, character creation, dialogue, trade, training, craft/arena/academy and journal screens
  main.ts      browser bootstrap, asset loading and game state machine
content/
  maps/        map source files compiled by the in-house map compiler
  world/       world data: characters, NPCs, locations, dialogue, items, economy, scenario, spells, recipes, arena, academy
  text/        narrative and UI text
assets/
  art/         palette-indexed textures, sprites, UI art and manifests
  audio/       synthesized SFX, music and manifests
tools/
  art/         art generators and preview/contact-sheet tooling
  audio/       audio generators and validation tooling
  check-assets.ts
tests/         Node test suites for engine, simulation, content and saves
docs/          design and technical documentation
```

### Documentation

| Document | Contents |
|---|---|
| [`docs/engine-architecture.md`](docs/engine-architecture.md) | Renderer, map format, simulation contracts, state machine, save format and QA hooks |
| [`docs/milestones.md`](docs/milestones.md) | Scope and status of M0–M4 |
| [`docs/world-bible.md`](docs/world-bible.md) | World lore and canon |
| [`docs/world-atlas.md`](docs/world-atlas.md) | Regions, settlements and geography |
| [`docs/art-style-guide.md`](docs/art-style-guide.md) | Palette and pixel-art rules |
| [`docs/audio-style-guide.md`](docs/audio-style-guide.md) | Music and SFX direction |
| [`AGENTS.md`](AGENTS.md) | Repository conventions and contributor/agent handbook |

---

## Development conventions

- **Zero runtime dependencies.** Development dependencies are limited to TypeScript, Vite and Node type definitions.
- **Explicit `.ts` extensions** on all relative imports; no path aliases.
- **Pure simulation.** `src/sim/**` must stay DOM-free and deterministic — seeded PRNGs only, no `Math.random()` or wall-clock reads.
- **Data-driven content.** Maps live in `content/maps/`, world data in `content/world/`; engine code avoids hard-coded content numbers.
- **Palette-indexed rendering only.** The framebuffer is 320×200 with 8-bit palette indices; no canvas 2D shapes or anti-aliased text in the game view.
- **Tests before "done".** Typecheck, tests and asset validation must pass. Visual changes should be exercised in the browser.
- **Assets are generated and validated.** `npm run assets:check` verifies manifests, dimensions and palette compliance.

---

## Roadmap

- **M0 — Studio setup** ✅ Complete
- **M1 — "The Ashen Crypt"** ✅ Complete: engine proof and first playable dungeon.
- **M2 — "Greyford Marches"** ✅ Complete: character creation, living region, "The Broken Truce", connected maps, dialogue/quests/trade/training, weather and full world saves.
- **M3 — Systems & wonders** 🚧 In progress (expanded vertical slice): 9 origins × 4 backgrounds (36), 12-skill set, crafting/alchemy/cooking recipes + crafting UI, spell school/recipe/arena/academy/politics/underworld data contracts, Veylcrest Academy + Marvona Iron Ring + Saffron Road hubs, Crownspine/Sestara/Sarvandi M3 region packs (5 new maps, new NPCs/quests/evidence/interacts), runtime companion follow/assist, mount speed travel, deep-water swim/boat gate, ladder climb points, world save v3 (v2 migration), local navigation map (M) + HUD area labels + signs. Deferred: full dynamic kingdom wars/succession/conspiracies simulation loops, full criminal underworld economy loops, mounted combat/boats-as-vehicles, full arena career/NPC independent simulation, full Academy timetable/assignments/exams/rivals simulation, full 3–4 region M4-checklist build-out.
- **M4 — The Nine Realms (v1.0):** all nine civilisations, their regions, dungeons, quests, politics and signature systems; the world-spanning main story, balance, polish and packaging.

See [`docs/milestones.md`](docs/milestones.md) for the full breakdown.

---

## Notes and limitations

- Mouse-look requires pointer lock; click the game view first. Pointer lock cannot be exercised by headless automation, so mouse-look is verified manually.
- Audio starts after the first user interaction, as required by browser autoplay rules.
- M2 is a complete vertical slice and remains playable. M3 is currently a **partial vertical slice**: origins/backgrounds, skills, crafting/academy/arena UIs, hubs, first region packs, and runtime companion/mount/swim-ladder traversal are wired, but deeper simulation loops (kingdom politics/crime economies, full arena/academy simulation, mounted combat/boat vehicles) and full M4-per-region content coverage are not complete.
- The project currently has no declared open-source license.
