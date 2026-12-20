import test from "node:test";
import assert from "node:assert/strict";
import { WEAPONS, ENEMIES } from "../src/game/defs.ts";
import { readManifest } from "./helpers.ts";

interface ArtManifest {
  version: number;
  textures: Record<string, { file: string }>;
  sprites: Record<string, { file: string; fw: number; fh: number; cols: number; rows: number; worldW: number; worldH: number; anims?: Record<string, { frames: number[]; fps: number; loop: boolean }> }>;
  ui: Record<string, { file: string; fw: number; fh: number; cols: number; rows: number; anims?: Record<string, { frames: number[]; fps: number; loop: boolean }> }>;
}

interface AudioManifest {
  version: number;
  sfx: Record<string, { file: string; volume?: number }>;
  music: Record<string, { file: string; volume?: number; bpm?: number }>;
}

test("art manifest covers textures, sprites, UI and weapon overlays used by the game", () => {
  const art = readManifest<ArtManifest>("assets/art/manifest.json");
  assert.equal(art.version, 1);
  const textures = Object.keys(art.textures);
  assert.equal(textures.length, 49);
  for (const req of [
    "wall_brick_grey", "wall_brick_moss", "wall_crypt", "wall_wood", "wall_iron", "wall_banner", "wall_skull", "wall_rock",
    "door_wood", "door_gold", "door_secret", "switch_off", "switch_on",
    "floor_flag", "floor_cobble", "floor_moss", "floor_blood", "floor_wood", "floor_metal", "floor_dirt",
    "water_0", "water_1", "water_2", "water_3", "ceil_dark", "ceil_wood", "ceil_crypt", "ceil_rock",
    // M2 Greyford Marches textures.
    "floor_grass", "floor_reed", "floor_marsh", "floor_snow", "floor_snow_path", "floor_pine", "floor_ice",
    "floor_barrow", "floor_cave", "wall_plaster", "wall_hedge", "wall_palisade", "wall_pine", "wall_snow_rock",
    "wall_reeds", "wall_barrow", "sky_marches",
    // M3 regional textures (Sestara marble, Sarvandi sand and sandstone).
    "floor_sand", "wall_sandstone", "floor_marble", "wall_marble",
  ]) {
    assert.ok(art.textures[req], `texture ${req}`);
    assert.match(art.textures[req]!.file, /^textures\/.+\.png$/);
  }

  // Enemy sheets: 8 rotations, required animations.
  const enemyAnims: Record<string, string[]> = {
    ghoul: ["walk", "attack", "pain", "die"],
    skeleton: ["walk", "attack", "pain", "die"],
    spider: ["walk", "attack", "pain", "die"],
    cultist: ["walk", "attack", "pain", "die"],
    warden: ["walk", "slam", "cast", "pain", "die"],
    bandit: ["walk", "attack", "pain", "die"],
    bruiser: ["walk", "attack", "pain", "die"],
    soldier: ["walk", "attack", "pain", "die"],
    raider: ["walk", "attack", "pain", "die"],
  };
  for (const [kind, anims] of Object.entries(enemyAnims)) {
    const sh = art.sprites[kind];
    assert.ok(sh, `sprite ${kind}`);
    assert.equal(sh.rows, 8, `${kind} has 8 rotations`);
    for (const a of anims) {
      const anim = sh.anims?.[a];
      assert.ok(anim, `${kind}.${a} animation`);
      assert.ok(anim.frames.length >= 1);
      if (a === "walk") assert.equal(anim.frames[0], 0, `${kind}.walk starts at frame 0`);
      if (a === "attack" || a === "slam" || a === "cast") assert.ok(anim.frames[0]! >= 4, `${kind}.${a} uses attack columns`);
      for (const f of anim.frames) assert.ok(f >= 0 && f < sh.cols, `${kind}.${a} frame ${f} fits in sheet`);
    }
    // Every animation frame maps to an actual rotation row cell.
    assert.ok(sh.cols * sh.rows > 0);
  }

  // Projectiles, FX, items, props referenced by the runtime.
  for (const sp of [
    "arrow", "fireball", "darkbolt", "boss_fire", "ember_burst", "heal_glow",
    "potion_health", "mana_crystal", "arrows_bundle", "gold_pile", "key_gold", "key_iron", "tome_heal", "armor_chain",
    "weapon_axe", "weapon_bow", "torch", "brazier", "barrel", "bones", "chest",
  ]) {
    assert.ok(art.sprites[sp], `sprite ${sp}`);
  }
  assert.ok(art.sprites.torch!.anims?.burn);
  assert.ok(art.sprites.brazier!.anims?.burn);
  assert.ok(art.sprites.fireball!.anims?.burn);
  assert.ok(art.sprites.ember_burst!.anims?.burst);
  assert.ok(art.sprites.heal_glow!.anims?.glow);

  // UI sheets.
  for (const ui of [
    "title_bg", "title_logo", "hud_bar", "hud_face", "hud_key_gold", "hud_key_iron",
    "wpn_sword", "wpn_axe", "wpn_bow", "wpn_spell_fire", "wpn_spell_heal", "font_main",
  ]) {
    assert.ok(art.ui[ui], `ui sheet ${ui}`);
  }
  assert.equal(art.ui.title_bg!.fw, 320);
  assert.equal(art.ui.title_bg!.fh, 200);
  assert.equal(art.ui.hud_bar!.fw, 320);
  assert.equal(art.ui.hud_bar!.fh, 32);
  assert.equal(art.ui.hud_face!.cols, 6);
  assert.equal(art.ui.font_main!.cols, 95);
  assert.equal(art.ui.font_main!.fw, 8);

  // Every weapon view sprite exists with enough columns for its attack frames.
  for (const w of WEAPONS) {
    const sh = art.ui[w.uiSheet];
    assert.ok(sh, `weapon sheet ${w.uiSheet}`);
    const attack = sh.anims?.[w.animAttack];
    assert.ok(attack, `${w.uiSheet} attack anim`);
    assert.equal(attack.frames.length, w.attackColCount, `${w.uiSheet} attack frame count`);
    assert.equal(attack.fps, w.attackFps, `${w.uiSheet} attack fps`);
    assert.ok(sh.cols >= 1 + w.attackColCount, `${w.uiSheet} columns cover idle + attack`);
    assert.ok(w.attackColCount + 1 <= sh.cols);
    assert.ok(Math.abs(w.animSeconds - w.attackColCount / w.attackFps) < 1e-9);
  }
});

test("audio manifest has the SFX bank + 4 tracks and every gameplay sound key exists", () => {
  const audio = readManifest<AudioManifest>("assets/audio/manifest.json");
  assert.equal(audio.version, 1);
  assert.equal(Object.keys(audio.sfx).length, 53, "53 SFX");
  assert.deepEqual(Object.keys(audio.music).sort(), ["boss", "combat", "dungeon", "title"]);
  for (const [name, entry] of Object.entries(audio.sfx)) {
    assert.match(entry.file, /^sfx\/.+\.wav$/, `sfx ${name} file path`);
    if (entry.volume !== undefined) assert.ok(entry.volume > 0 && entry.volume <= 1.5, `sfx ${name} volume`);
  }
  for (const [name, entry] of Object.entries(audio.music)) {
    assert.match(entry.file, /^music\/.+\.wav$/, `music ${name} file path`);
    if (entry.volume !== undefined) assert.ok(entry.volume > 0 && entry.volume <= 1.5, `music ${name} volume`);
  }

  const requiredSfx = [
    "sword_swing", "sword_hit", "sword_wall", "axe_swing", "axe_hit", "axe_wall", "bow_shoot", "arrow_hit", "arrow_wall",
    "fire_cast", "fire_explode", "heal_cast", "spell_fail", "enemy_hit", "player_hurt", "player_die",
    "pickup_health", "pickup_mana", "pickup_gold", "pickup_key", "pickup_weapon", "pickup_armor", "pickup_tome",
    "door_open", "door_locked", "switch_use", "secret_found", "level_exit", "footstep_stone", "footstep_water",
    "ghoul_alert", "ghoul_pain", "ghoul_die", "skeleton_alert", "skeleton_pain", "skeleton_die",
    "spider_hiss", "spider_die", "cultist_alert", "cultist_cast", "cultist_pain", "cultist_die",
    "warden_roar", "warden_slam", "warden_cast", "warden_pain", "warden_die", "menu_move", "menu_select",
  ];
  for (const key of requiredSfx) assert.ok(audio.sfx[key], `sfx ${key} in manifest`);

  // All sound names referenced by weapon and enemy definitions must exist.
  for (const w of WEAPONS) {
    for (const s of [w.soundHit, w.soundStart, w.soundWall]) if (s) assert.ok(audio.sfx[s], `weapon sound ${s}`);
  }
  for (const e of Object.values(ENEMIES)) {
    for (const s of [e.sounds.alert, e.sounds.pain, e.sounds.die, e.sounds.attack, e.melee?.sound, e.ranged?.sound]) {
      if (s) assert.ok(audio.sfx[s], `enemy ${e.kind} sound ${s}`);
    }
  }
  // Runtime hardcoded sounds.
  for (const s of ["door_open", "door_locked", "switch_use", "secret_found", "level_exit", "spell_fail", "fire_explode", "footstep_stone", "footstep_water", "player_hurt", "player_die", "warden_roar", "warden_slam", "warden_cast"]) {
    assert.ok(audio.sfx[s], `runtime sound ${s}`);
  }
});
