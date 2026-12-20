/**
 * MYTHERIAL RETRO — browser bootstrap, state machine and 60 Hz fixed-tick loop.
 *
 * M2: title -> character creation -> prologue -> living Greyford Marches world
 * (dialogue, trade, training, journal, maps, day/night, full world save).
 * The M1 Ashen Crypt save format stays loadable as a legacy fallback.
 */
import m1Json from "../content/text/m1.json?raw";
import mapText from "../content/maps/ashen_crypt.map.txt?raw";
import chargenJson from "../content/world/chargen.json?raw";
import itemsJson from "../content/world/items.json?raw";
import economyJson from "../content/world/economy.json?raw";
import locationsJson from "../content/world/locations.json?raw";
import npcsJson from "../content/world/npcs.json?raw";
import scenarioJson from "../content/world/scenario.json?raw";
import interactsJson from "../content/world/interacts.json?raw";
import mapsJson from "../content/world/maps.json?raw";
import dialoguesJson from "../content/world/dialogues.json?raw";
import spellsJson from "../content/world/spells.json?raw";
import recipesJson from "../content/world/recipes.json?raw";
import arenaJson from "../content/world/arena.json?raw";
import academyJson from "../content/world/academy.json?raw";
import politicsJson from "../content/world/politics.json?raw";
import underworldJson from "../content/world/underworld.json?raw";
import greyfordMapText from "../content/maps/greyford.map.txt?raw";
import stonebridgeMapText from "../content/maps/stonebridge.map.txt?raw";
import frostmereMapText from "../content/maps/frostmere.map.txt?raw";
import barrowHollowMapText from "../content/maps/barrow_hollow.map.txt?raw";
import mireMapText from "../content/maps/mire.map.txt?raw";
import veylcrestMapText from "../content/maps/veylcrest.map.txt?raw";
import marvonaMapText from "../content/maps/marvona.map.txt?raw";
import saffronRoadMapText from "../content/maps/saffron_road.map.txt?raw";
import { Framebuffer, SCREEN_W, SCREEN_H } from "./engine/video/framebuffer.ts";
import { PALETTE_RGBA } from "./engine/video/palette.ts";
import { loadArtAtlas } from "./engine/assets/loader.ts";
import type { ArtAtlas } from "./engine/video/image.ts";
import { parseMapText } from "./engine/map/compiler.ts";
import type { MapDef } from "./engine/map/types.ts";
import { WorldRenderer } from "./engine/render/renderer.ts";
import { Input } from "./engine/input/input.ts";
import { AudioSystem } from "./engine/audio/audio.ts";
import { SaveStore, loadSettings, saveSettings } from "./engine/save/save.ts";
import type { Settings } from "./engine/save/save.ts";
import { drawText, COL, setTextHighContrast } from "./engine/video/text.ts";
import { GameRuntime, createEmptyInput } from "./game/runtime.ts";
import type { PlayerInput, SaveData } from "./game/runtime.ts";
import { WorldRuntime } from "./game/world-runtime.ts";
import type { ServiceRequest } from "./game/world-runtime.ts";
import { DEFAULT_M1_TEXT } from "./game/m1text.ts";
import type { M1Text } from "./game/m1text.ts";
import { parseWorldContent } from "./sim/contentFiles.ts";
import type { CharacterOptions } from "./sim/character.ts";
import { drawHud, drawWeaponOverlay, applyViewFlash } from "./ui/hud.ts";
import { drawPanel } from "./ui/screens.ts";
import { pal, RAMP } from "./engine/video/palette.ts";
import {
  drawTitleScreen,
  drawHelpScreen,
  helpPageCount,
  drawSettingsScreen,
  settingsItems,
  drawPauseScreen,
  drawDeadScreen,
  drawIntermissionScreen,
  drawStoryPage,
  paginate,
} from "./ui/screens.ts";
import type { MenuItem, TitleItem } from "./ui/screens.ts";
import { drawChargen, createChargenState, updateChargen, chargenOptions } from "./ui/chargen.ts";
import type { ChargenState } from "./ui/chargen.ts";
import { drawDialogue, createDialogueUiState, resetDialogueUi, syncDialogueUi, updateDialogueUi } from "./ui/dialogue.ts";
import type { DialogueUiState } from "./ui/dialogue.ts";
import { drawTrade, createTradeState, updateTrade } from "./ui/trade.ts";
import type { TradeUiState, UiKeys } from "./ui/trade.ts";
import { drawTrain, createTrainState, updateTrain } from "./ui/train.ts";
import type { TrainUiState } from "./ui/train.ts";
import { drawCraft, createCraftState, updateCraft } from "./ui/craft.ts";
import type { CraftUiState } from "./ui/craft.ts";
import { drawArena, createArenaState, updateArena } from "./ui/arena.ts";
import type { ArenaUiState } from "./ui/arena.ts";
import { drawAcademy, createAcademyState, updateAcademy } from "./ui/academy.ts";
import type { AcademyUiState } from "./ui/academy.ts";
import { drawFence, createFenceState, updateFence } from "./ui/fence.ts";
import type { FenceUiState } from "./ui/fence.ts";
import { drawPolitics, createPoliticsState, updatePolitics } from "./ui/politics.ts";
import type { PoliticsUiState } from "./ui/politics.ts";
import { drawJournal, createJournalState, updateJournal } from "./ui/journal.ts";
import type { JournalUiState } from "./ui/journal.ts";
import { drawLocalMap, createLocalMapState } from "./ui/map-overlay.ts";
import type { LocalMapState } from "./ui/map-overlay.ts";

type Mode =
  | "title"
  | "help"
  | "settings"
  | "chargen"
  | "intro"
  | "playing"
  | "dialogue"
  | "trade"
  | "train"
  | "craft"
  | "arena"
  | "academy"
  | "fence"
  | "politics"
  | "journal"
  | "paused"
  | "dead"
  | "intermission"
  | "victory"
  | "goodbye";

const STEP = 1 / 60;
const QUICK_SLOT = "quick";

function boot(): void {
  const bootEl = document.getElementById("boot");
  const canvas = document.getElementById("screen") as HTMLCanvasElement | null;
  if (!canvas) throw new Error("Canvas #screen not found");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("2D canvas context unavailable");

  const fb = new Framebuffer();
  const imageData = ctx.createImageData(SCREEN_W, SCREEN_H);
  const out32 = new Uint32Array(imageData.data.buffer);
  const lut = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = (PALETTE_RGBA[i * 4]! | (PALETTE_RGBA[i * 4 + 1]! << 8) | (PALETTE_RGBA[i * 4 + 2]! << 16) | (0xff << 24)) >>> 0;
  }

  function present(): void {
    const px = fb.pixels;
    for (let i = 0; i < px.length; i++) out32[i] = lut[px[i]!]!;
    ctx!.putImageData(imageData, 0, 0);
  }

  const text: M1Text = { ...DEFAULT_M1_TEXT, ...(JSON.parse(m1Json) as Partial<M1Text>) };

  const run = async (): Promise<void> => {
    const settings: Settings = loadSettings();
    setTextHighContrast(settings.textContrast);
    const artAtlas = await loadArtAtlas("./art/");
    const font = artAtlas.ui.get("font_main");
    if (!font) throw new Error("font_main missing from art manifest");
    const mapDef = parseMapText(mapText, "ashen_crypt");
    const renderer = new WorldRenderer();
    const input = new Input(canvas);
    const audio = new AudioSystem();
    audio.setSfxVolume(settings.sfxVolume);
    audio.setMusicVolume(settings.musicVolume);
    const saves = new SaveStore();

    // ---- M2 world content + maps -----------------------------------------
    const worldContent = parseWorldContent({
      chargen: chargenJson,
      items: itemsJson,
      economy: economyJson,
      locations: locationsJson,
      npcs: npcsJson,
      scenario: scenarioJson,
      interacts: interactsJson,
      maps: mapsJson,
      dialogues: dialoguesJson,
      spells: spellsJson,
      recipes: recipesJson,
      arena: arenaJson,
      academy: academyJson,
      politics: politicsJson,
      underworld: underworldJson,
    });
    const worldMaps: Record<string, MapDef> = {
      greyford: parseMapText(greyfordMapText, "greyford"),
      stonebridge: parseMapText(stonebridgeMapText, "stonebridge"),
      frostmere: parseMapText(frostmereMapText, "frostmere"),
      barrow_hollow: parseMapText(barrowHollowMapText, "barrow_hollow"),
      mire: parseMapText(mireMapText, "mire"),
      veylcrest: parseMapText(veylcrestMapText, "veylcrest"),
      marvona: parseMapText(marvonaMapText, "marvona"),
      saffron_road: parseMapText(saffronRoadMapText, "saffron_road"),
    };

    // Audio loading is non-fatal (e.g. if a track is missing) so the game still runs silently.
    try {
      await audio.load("./audio/manifest.json", "./audio/");
    } catch (e) {
      console.warn("Audio failed to load; continuing without sound.", e);
    }
    input.onAnyGesture = () => audio.unlock();

    // The world runtime owns the living sim + map runtime. `legacyRt` is only
    // set when loading an M1 Ashen Crypt save.
    let wr = new WorldRuntime(worldContent, worldMaps, text, undefined, "mytherial");
    let legacyRt: GameRuntime | null = null;

    // ---- state machine ---------------------------------------------------
    let mode: Mode = "title";
    let returnMode: Mode = "title";
    let titleIndex = 0;
    let pauseIndex = 0;
    let deadIndex = 0;
    let helpPage = 0;
    let settingsIndex = 0;
    let introPages: string[][] = [];
    let introPage = 0;
    let introHeading = "";
    let introSub = "";
    let victoryPages: string[][] = [];
    let victoryPage = 0;
    let intermissionT = 0;
    let timeSec = 0;
    let fps = 60;
    let fpsAccum = 0;
    let fpsFrames = 0;
    let startedMusic = false;

    let chargen: ChargenState = createChargenState();
    let dialogueUi: DialogueUiState = createDialogueUiState();
    let tradeUi: TradeUiState = createTradeState("");
    let trainUi: TrainUiState = createTrainState("", "");
    let craftUi: CraftUiState = createCraftState();
    let arenaUi: ArenaUiState = createArenaState();
    let academyUi: AcademyUiState = createAcademyState();
    let fenceUi: FenceUiState = createFenceState();
    let politicsUi: PoliticsUiState = createPoliticsState();
    let journalUi: JournalUiState = createJournalState();
    let localMap: LocalMapState = createLocalMapState();
    let lastCharOpts: CharacterOptions | null = null;

    // Dev-only QA hook (stripped from production builds): inspect/teleport during playtests.
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__mytherial = {
        get runtime() {
          return legacyRt ?? wr.runtime;
        },
        get world() {
          return wr;
        },
        get sim() {
          return wr.sim;
        },
        get content() {
          return worldContent;
        },
        get mode() {
          return mode;
        },
        get chargen() {
          return chargen;
        },
        get audio() {
          return audio;
        },
        get input() {
          return input;
        },
        startWorld(opts?: Partial<CharacterOptions>, skipIntro = true) {
          const base = chargenOptions(worldContent, chargen);
          const merged: CharacterOptions = {
            ...base,
            ...(opts ?? {}),
            appearance: { ...base.appearance, ...(opts?.appearance ?? {}) },
          };
          startWorldWith(merged, skipIntro);
        },
        setMode(m: Mode) {
          mode = m;
          input.exitPointerLock();
        },
        save: () => quickSave(),
        load: () => quickLoad(),
      };
    }

    const pauseItems = (): MenuItem[] => {
      const items: MenuItem[] = [{ label: "RESUME" }, { label: "SAVE GAME" }];
      if (saves.has(QUICK_SLOT)) items.push({ label: "LOAD GAME" });
      items.push({ label: "SETTINGS" }, { label: "HOW TO PLAY" }, { label: "QUIT TO TITLE" }, { label: "EXIT TO DESKTOP" });
      return items;
    };
    const deadItems = (): MenuItem[] => {
      const items: MenuItem[] = [];
      if (saves.has(QUICK_SLOT)) items.push({ label: "LOAD LAST SAVE" });
      items.push({ label: "RETRY FROM START" }, { label: "QUIT TO TITLE" }, { label: "EXIT TO DESKTOP" });
      return items;
    };
    const titleItems = (): TitleItem[] => {
      const items: TitleItem[] = [{ id: "new", label: "NEW GAME" }];
      if (saves.has(QUICK_SLOT)) items.push({ id: "continue", label: "CONTINUE" });
      items.push({ id: "help", label: "HOW TO PLAY" }, { id: "settings", label: "SETTINGS" }, { id: "exit", label: "EXIT TO DESKTOP" });
      return items;
    };

    function menuMove(delta: number, max: number, current: number): number {
      return (current + delta + max * 100) % max;
    }

    function titleTip(): string {
      const tips = text.tipStrings;
      return tips.length > 0 ? tips[Math.floor(timeSec / 7) % tips.length]! : "";
    }

    function activeRt(): GameRuntime {
      return legacyRt ?? wr.runtime;
    }

    function drainSfx(): void {
      const rt = activeRt();
      for (const ev of rt.sfxQueue) audio.play(ev.name, { gain: ev.gain, pan: ev.pan, pitch: ev.pitch });
      rt.sfxQueue.length = 0;
    }

    function syncMusic(): void {
      const req = activeRt().musicRequest;
      if (req === "none") audio.stopMusic();
      else if (audio.getCurrentMusic() !== req) audio.playMusic(req);
    }

    function startMusicForRuntime(): void {
      const req = activeRt().musicRequest;
      if (req && req !== "none") audio.playMusic(req);
    }

    function beginPlaying(): void {
      mode = "playing";
      input.requestPointerLock();
      startMusicForRuntime();
    }

    function leaveOverlay(): void {
      mode = "playing";
      input.requestPointerLock();
    }

    function buildIntro(): void {
      const c = wr.sim.state.character;
      const origin = worldContent.chargen.origins.find((o) => o.id === c.origin);
      const bg = worldContent.chargen.backgrounds.find((b) => b.id === c.background);
      const paras = [
        origin?.intro ?? "",
        bg?.lead ?? "",
        bg?.leadHint ? `Lead: ${bg.leadHint}` : "",
        bg?.kitText ? `Kit: ${bg.kitText} (${bg.gold} gold)` : "",
      ].filter((s) => s.length > 0);
      introPages = paginate(font!, paras, 272, 10);
      introPage = 0;
      introHeading = `${bg?.name.toUpperCase() ?? "WANDERER"} OF THE ${origin?.name.toUpperCase() ?? "MARCHES"}`;
      introSub = `${c.name} - Greyford Marches`;
    }

    function startWorldWith(opts: CharacterOptions, skipIntro: boolean): void {
      legacyRt = null;
      lastCharOpts = opts;
      wr = new WorldRuntime(worldContent, worldMaps, text, undefined, "mytherial");
      wr.newCharacter(opts);
      drainSfx();
      if (skipIntro) {
        beginPlaying();
        return;
      }
      buildIntro();
      mode = "intro";
      input.exitPointerLock();
    }

    function retryWorld(): void {
      const opts = lastCharOpts ?? chargenOptions(worldContent, chargen);
      legacyRt = null;
      wr = new WorldRuntime(worldContent, worldMaps, text, undefined, "mytherial");
      wr.newCharacter(opts);
      drainSfx();
      beginPlaying();
    }

    function openChargen(): void {
      chargen = createChargenState();
      mode = "chargen";
      input.exitPointerLock();
    }

    function pauseGame(): void {
      if (mode !== "playing" || activeRt().status !== "playing") return;
      mode = "paused";
      pauseIndex = 0;
      input.exitPointerLock();
    }

    function resumeGame(): void {
      if (mode !== "paused") return;
      mode = "playing";
      input.requestPointerLock();
    }

    function quickSave(): void {
      const rt = activeRt();
      let ok: boolean;
      if (legacyRt) ok = saves.write(QUICK_SLOT, legacyRt.serialize(Date.now()));
      else ok = saves.write(QUICK_SLOT, wr.serializeWorld(Date.now()));
      audio.play(ok ? "menu_select" : "spell_fail");
      rt.addMessage(ok ? "Game saved." : "Could not save (storage unavailable).", 2.5);
    }

    function quickLoad(): boolean {
      const data = saves.read<unknown>(QUICK_SLOT);
      const rt = activeRt();
      if (!data) {
        audio.play("spell_fail");
        rt.addMessage("No saved game found.", 2.5);
        return false;
      }
      if (WorldRuntime.isWorldSave(data)) {
        try {
          wr = WorldRuntime.loadWorld(worldContent, worldMaps, text, data);
        } catch (e) {
          console.warn("World save failed to load", e);
          audio.play("spell_fail");
          rt.addMessage("Save data is incompatible with this version.", 3);
          return false;
        }
        legacyRt = null;
        const c = wr.sim.state.character;
        lastCharOpts = {
          name: c.name,
          origin: c.origin,
          background: c.background,
          appearance: { ...c.appearance },
        };
        input.exitPointerLock();
        mode = "playing";
        input.requestPointerLock();
        startMusicForRuntime();
        drainSfx();
        wr.runtime.addMessage("Game loaded.", 2.2);
        return true;
      }
      // Legacy M1 save: The Ashen Crypt.
      const fresh = new GameRuntime(mapDef, text);
      if (!fresh.loadState(data as SaveData)) {
        audio.play("spell_fail");
        rt.addMessage("Save data is incompatible with this version.", 3);
        return false;
      }
      legacyRt = fresh;
      input.exitPointerLock();
      mode = "playing";
      input.requestPointerLock();
      startMusicForRuntime();
      drainSfx();
      legacyRt.addMessage("Game loaded.", 2.2);
      return true;
    }

    function quitToTitle(): void {
      mode = "title";
      titleIndex = 0;
      legacyRt = null;
      input.exitPointerLock();
      audio.playMusic("title");
    }

    function exitToDesktop(): void {
      audio.stopMusic();
      mode = "goodbye";
      input.exitPointerLock();
      try { window.close(); } catch { /* ignore */ }
      try { const w = window.open("", "_self"); w?.close(); } catch { /* ignore */ }
    }

    input.onPointerLockLost = () => {
      if (mode === "playing") pauseGame();
    };

    // Click on the canvas: unlock audio + recapture mouse while playing.
    canvas.addEventListener("mousedown", () => {
      audio.unlock();
      if (mode === "playing" && !input.pointerLocked) input.requestPointerLock();
    });

    // ---- input → runtime -------------------------------------------------
    function buildPlayerInput(first: boolean): PlayerInput {
      const inp = createEmptyInput();
      inp.forward = input.isActionDown("forward");
      inp.back = input.isActionDown("back");
      inp.strafeLeft = input.isActionDown("left");
      inp.strafeRight = input.isActionDown("right");
      inp.turnLeft = input.isActionDown("turnLeft");
      inp.turnRight = input.isActionDown("turnRight");
      inp.run = input.isActionDown("run");
      inp.walk = input.isActionDown("walk");
      inp.crouch = input.isActionDown("crouch");
      if (first) {
        const sens = (settings.mouseSensitivity * Math.PI) / 180;
        inp.lookYaw = input.mouseDX * sens;
        inp.lookPitch = -input.mouseDY * sens * (settings.invertY ? -1 : 1);
        inp.jump = input.wasActionPressed("jump");
        inp.use = input.wasActionPressed("use");
        inp.slot = input.wasActionPressed("slot1")
          ? 0
          : input.wasActionPressed("slot2")
            ? 1
            : input.wasActionPressed("slot3")
              ? 2
              : input.wasActionPressed("slot4")
                ? 3
                : input.wasActionPressed("slot5")
                  ? 4
                  : -1;
        inp.slotNext = input.wasActionPressed("slotNext");
        inp.slotPrev = input.wasActionPressed("slotPrev");
      }
      inp.attack = input.isActionDown("attack");
      return inp;
    }

    function uiKeys(): UiKeys {
      return {
        up: input.wasActionPressed("menuUp"),
        down: input.wasActionPressed("menuDown"),
        left: input.wasActionPressed("menuLeft"),
        right: input.wasActionPressed("menuRight"),
        confirm: input.wasActionPressed("confirm"),
        back: input.wasPressed("Escape") || input.wasPressed("Backspace"),
        tab: input.wasPressed("Tab"),
        pageUp: input.wasPressed("PageUp"),
        pageDown: input.wasPressed("PageDown"),
      };
    }

    function openService(req: ServiceRequest): void {
      wr.lastService = null;
      if (req.service === "trade") {
        let merchantId = req.merchant;
        if (!merchantId && req.npc) merchantId = worldContent.npcs[req.npc]?.merchant;
        if (merchantId && worldContent.merchants[merchantId]) {
          tradeUi = createTradeState(merchantId);
          mode = "trade";
          input.exitPointerLock();
          audio.play("menu_select");
          return;
        }
      } else if (req.service === "train") {
        const npcId = req.npc ?? req.merchant;
        const npc = npcId ? worldContent.npcs[npcId] : undefined;
        if (npcId && npc) {
          trainUi = createTrainState(npcId, npc.name);
          mode = "train";
          input.exitPointerLock();
          audio.play("menu_select");
          return;
        }
      } else if (req.service === "craft") {
        craftUi = createCraftState(req.station ?? "");
        mode = "craft";
        input.exitPointerLock();
        audio.play("menu_select");
        return;
      } else if (req.service === "arena") {
        arenaUi = createArenaState();
        mode = "arena";
        input.exitPointerLock();
        audio.play("menu_select");
        return;
      } else if (req.service === "academy" || req.service === "spellbook") {
        academyUi = createAcademyState();
        mode = "academy";
        input.exitPointerLock();
        audio.play("menu_select");
        return;
      } else if (req.service === "fence") {
        fenceUi = createFenceState();
        mode = "fence";
        input.exitPointerLock();
        audio.play("menu_select");
        return;
      } else if (req.service === "politics") {
        politicsUi = createPoliticsState();
        mode = "politics";
        input.exitPointerLock();
        audio.play("menu_select");
        return;
      }
      wr.runtime.addMessage("They have nothing to offer just now.", 2.5);
    }

    function afterDialogueStep(): void {
      if (wr.lastService) {
        openService(wr.lastService);
        return;
      }
      if (wr.dialogue) {
        syncDialogueUi(dialogueUi, wr.dialogue);
        return;
      }
      leaveOverlay();
    }

    // ---- per-frame input handling ---------------------------------------
    function handleMenuInputs(dt: number): void {
      const up = input.wasActionPressed("menuUp");
      const down = input.wasActionPressed("menuDown");
      const left = input.wasActionPressed("menuLeft");
      const right = input.wasActionPressed("menuRight");
      const confirm = input.wasActionPressed("confirm");
      const back = input.wasActionPressed("menuBack") || input.wasPressed("Escape");

      if (mode === "title") {
        const items = titleItems();
        if (titleIndex >= items.length) titleIndex = items.length - 1;
        if (up) {
          titleIndex = menuMove(-1, items.length, titleIndex);
          audio.play("menu_move");
        } else if (down) {
          titleIndex = menuMove(1, items.length, titleIndex);
          audio.play("menu_move");
        } else if (confirm) {
          audio.unlock();
          audio.play("menu_select");
          const id = items[titleIndex]!.id;
          if (id === "new") openChargen();
          else if (id === "continue") quickLoad();
          else if (id === "help") {
            returnMode = "title";
            helpPage = 0;
            mode = "help";
          } else if (id === "settings") {
            returnMode = "title";
            settingsIndex = 0;
            mode = "settings";
          } else if (id === "exit") {
            exitToDesktop();
          }
        }
        return;
      }

      if (mode === "help") {
        if (confirm) {
          if (helpPage + 1 < helpPageCount()) {
            helpPage++;
            audio.play("menu_move");
          } else {
            audio.play("menu_select");
            mode = returnMode;
          }
        } else if (back) {
          audio.play("menu_select");
          mode = returnMode;
        }
        return;
      }

      if (mode === "settings") {
        const items = settingsItems(settings);
        if (up) {
          settingsIndex = menuMove(-1, items.length, settingsIndex);
          audio.play("menu_move");
        } else if (down) {
          settingsIndex = menuMove(1, items.length, settingsIndex);
          audio.play("menu_move");
        } else if (back) {
          audio.play("menu_select");
          mode = returnMode;
        } else {
          let changed = false;
          const dir = (right ? 1 : 0) - (left ? 1 : 0);
          if (settingsIndex === 0 && dir !== 0) {
            settings.mouseSensitivity = Math.max(0.04, Math.min(0.5, Math.round((settings.mouseSensitivity + dir * 0.02) * 100) / 100));
            changed = true;
          } else if (settingsIndex === 1 && dir !== 0) {
            settings.sfxVolume = Math.max(0, Math.min(1, Math.round((settings.sfxVolume + dir * 0.1) * 100) / 100));
            audio.setSfxVolume(settings.sfxVolume);
            changed = true;
            audio.play("menu_move");
          } else if (settingsIndex === 2 && dir !== 0) {
            settings.musicVolume = Math.max(0, Math.min(1, Math.round((settings.musicVolume + dir * 0.1) * 100) / 100));
            audio.setMusicVolume(settings.musicVolume);
            changed = true;
          } else if (settingsIndex === 3 && (dir !== 0 || confirm)) {
            settings.showFps = !settings.showFps;
            changed = true;
          } else if (settingsIndex === 4 && (dir !== 0 || confirm)) {
            settings.textContrast = !settings.textContrast;
            setTextHighContrast(settings.textContrast);
            changed = true;
          } else if (settingsIndex === 5 && confirm) {
            audio.play("menu_select");
            mode = returnMode;
            return;
          }
          if (changed) {
            saveSettings(settings);
            if (settingsIndex !== 1 && settingsIndex !== 2) audio.play("menu_move");
          }
        }
        return;
      }

      if (mode === "chargen") {
        const action = updateChargen(chargen, worldContent, input);
        if (action === "back") {
          audio.play("menu_select");
          mode = "title";
          return;
        }
        if (action === "start") {
          audio.play("menu_select");
          startWorldWith(chargenOptions(worldContent, chargen), false);
          return;
        }
        if (
          input.wasPressed("ArrowUp") ||
          input.wasPressed("ArrowDown") ||
          input.wasPressed("ArrowLeft") ||
          input.wasPressed("ArrowRight") ||
          (chargen.row !== 0 && (left || right))
        ) {
          audio.play("menu_move");
        }
        return;
      }

      if (mode === "intro") {
        if (confirm) {
          audio.play("menu_select");
          if (introPage + 1 < introPages.length) introPage++;
          else beginPlaying();
        } else if (back) {
          audio.play("menu_select");
          beginPlaying();
        }
        return;
      }

      if (mode === "playing") {
        if (localMap.open) {
          if (input.wasActionPressed("pause") || input.wasPressed("KeyM") || input.wasActionPressed("use")) {
            localMap.open = false;
            audio.play("menu_select");
          }
          return;
        }
        if (input.wasActionPressed("pause")) {
          pauseGame();
          return;
        }
        if (input.wasPressed("F5")) {
          quickSave();
          return;
        }
        if (input.wasPressed("F9")) {
          quickLoad();
          return;
        }
        if (!legacyRt && input.wasPressed("KeyM")) {
          localMap.open = true;
          input.exitPointerLock();
          audio.play("menu_move");
          return;
        }
        if (!legacyRt && input.wasActionPressed("map")) {
          journalUi = createJournalState();
          mode = "journal";
          input.exitPointerLock();
          audio.play("menu_move");
          return;
        }
        return;
      }

      if (mode === "dialogue") {
        const session = wr.dialogue;
        if (!session) {
          leaveOverlay();
          return;
        }
        const res = updateDialogueUi(dialogueUi, session, input, dt);
        if (res === "close") {
          audio.play("menu_select");
          wr.closeDialogue();
          leaveOverlay();
          return;
        }
        if (res === "choose") {
          audio.play("menu_select");
          wr.chooseDialogue(dialogueUi.selected);
          drainSfx();
          afterDialogueStep();
        }
        return;
      }

      if (mode === "trade") {
        const res = updateTrade(tradeUi, wr, uiKeys(), dt);
        if (res.sfx) audio.play(res.sfx);
        if (res.closed) {
          wr.refreshFromSim();
          leaveOverlay();
        }
        return;
      }

      if (mode === "train") {
        const res = updateTrain(trainUi, wr, uiKeys(), dt);
        if (res.sfx) audio.play(res.sfx);
        if (res.closed) {
          wr.refreshFromSim();
          leaveOverlay();
        }
        return;
      }

      if (mode === "craft") {
        const res = updateCraft(craftUi, wr, uiKeys(), dt);
        if (res.sfx) audio.play(res.sfx);
        if (res.closed) { wr.refreshFromSim(); leaveOverlay(); }
        return;
      }
      if (mode === "arena") {
        const res = updateArena(arenaUi, wr, uiKeys(), dt);
        if (res.sfx) audio.play(res.sfx);
        if (res.closed) { wr.refreshFromSim(); leaveOverlay(); }
        return;
      }
      if (mode === "academy") {
        const res = updateAcademy(academyUi, wr, uiKeys(), dt);
        if (res.sfx) audio.play(res.sfx);
        if (res.closed) { wr.refreshFromSim(); leaveOverlay(); }
        return;
      }
      if (mode === "fence") {
        const res = updateFence(fenceUi, wr, uiKeys(), dt);
        if (res.sfx) audio.play(res.sfx);
        if (res.closed) { wr.refreshFromSim(); leaveOverlay(); }
        return;
      }
      if (mode === "politics") {
        const res = updatePolitics(politicsUi, wr, uiKeys(), dt);
        if (res.sfx) audio.play(res.sfx);
        if (res.closed) { wr.refreshFromSim(); leaveOverlay(); }
        return;
      }

      if (mode === "journal") {
        const keys = uiKeys();
        if (keys.confirm && journalUi.tab === "map") {
          const maps = worldContent.maps.maps;
          const sel = maps[journalUi.mapIndex] ?? maps[0];
          if (sel && wr.fastTravel(sel.id)) {
            drainSfx();
            audio.play("door_open");
            leaveOverlay();
          } else {
            audio.play("spell_fail");
          }
          return;
        }
        const closePressed = input.wasPressed("Tab") || keys.back;
        const closed = updateJournal(journalUi, wr, keys, closePressed);
        if (closed) {
          audio.play("menu_select");
          leaveOverlay();
        }
        return;
      }

      if (mode === "paused") {
        const items = pauseItems();
        if (pauseIndex >= items.length) pauseIndex = items.length - 1;
        if (input.wasActionPressed("pause") || back) {
          audio.play("menu_select");
          resumeGame();
          return;
        }
        if (up) {
          pauseIndex = menuMove(-1, items.length, pauseIndex);
          audio.play("menu_move");
        } else if (down) {
          pauseIndex = menuMove(1, items.length, pauseIndex);
          audio.play("menu_move");
        } else if (confirm) {
          const label = items[pauseIndex]!.label;
          audio.play("menu_select");
          if (label === "RESUME") resumeGame();
          else if (label === "SAVE GAME") quickSave();
          else if (label === "LOAD GAME") quickLoad();
          else if (label === "SETTINGS") {
            returnMode = "paused";
            settingsIndex = 0;
            mode = "settings";
          } else if (label === "HOW TO PLAY") {
            returnMode = "paused";
            helpPage = 0;
            mode = "help";
          } else if (label === "QUIT TO TITLE") quitToTitle();
          else if (label === "EXIT TO DESKTOP") exitToDesktop();
        }
        return;
      }

      if (mode === "dead") {
        const items = deadItems();
        if (deadIndex >= items.length) deadIndex = items.length - 1;
        if (up) {
          deadIndex = menuMove(-1, items.length, deadIndex);
          audio.play("menu_move");
        } else if (down) {
          deadIndex = menuMove(1, items.length, deadIndex);
          audio.play("menu_move");
        } else if (confirm) {
          const label = items[deadIndex]!.label;
          audio.play("menu_select");
          if (label === "RETRY FROM START") {
            if (legacyRt) {
              legacyRt = new GameRuntime(mapDef, text);
              beginPlaying();
            } else {
              retryWorld();
            }
          } else if (label === "LOAD LAST SAVE") quickLoad();
          else if (label === "QUIT TO TITLE") quitToTitle();
          else if (label === "EXIT TO DESKTOP") exitToDesktop();
        }
        return;
      }

      if (mode === "intermission") {
        if (confirm && intermissionT > 0.4) {
          audio.play("menu_select");
          victoryPages = paginate(font!, text.victory, 276, 11);
          victoryPage = 0;
          mode = "victory";
          audio.playMusic("title");
        }
        return;
      }

      if (mode === "victory") {
        if (confirm || back) {
          audio.play("menu_select");
          if (victoryPage + 1 < victoryPages.length && confirm) victoryPage++;
          else quitToTitle();
        }
        return;
      }

      if (mode === "goodbye") {
        if (confirm || back || input.wasPressed("Escape")) {
          mode = "title";
          titleIndex = 0;
          audio.playMusic("title");
        }
        return;
      }
    }

    // ---- simulation ------------------------------------------------------
    function simulate(dt: number): void {
      if (mode === "playing") {
        if (legacyRt) {
          let steps = 0;
          let remaining = dt;
          while (remaining > 1e-6 && steps < 5) {
            const step = Math.min(STEP, remaining);
            const pin = buildPlayerInput(steps === 0);
            legacyRt.update(step, pin);
            remaining -= step;
            steps++;
            if (legacyRt.status !== "playing") break;
          }
          drainSfx();
          syncMusic();
          if (legacyRt.status === "dead" && legacyRt.statusT > 1.0) {
            mode = "dead";
            deadIndex = 0;
            input.exitPointerLock();
          } else if (legacyRt.status === "complete" && legacyRt.statusT > 0.9) {
            mode = "intermission";
            intermissionT = 0;
            input.exitPointerLock();
          }
          return;
        }

        let steps = 0;
        let remaining = dt;
        while (remaining > 1e-6 && steps < 5) {
          const step = Math.min(STEP, remaining);
          const pin = buildPlayerInput(steps === 0);
          const rtBefore = wr.runtime;
          wr.update(step, pin);
          remaining -= step;
          steps++;
          if (wr.runtime !== rtBefore || wr.dialogue || wr.lastService || wr.runtime.status !== "playing") break;
        }
        drainSfx();
        syncMusic();
        if (wr.dialogue) {
          resetDialogueUi(dialogueUi, wr.dialogue);
          mode = "dialogue";
          input.exitPointerLock();
        } else if (wr.lastService) {
          openService(wr.lastService);
        } else if (wr.runtime.status === "dead" && wr.runtime.statusT > 1.0) {
          mode = "dead";
          deadIndex = 0;
          input.exitPointerLock();
        }
      } else if (mode === "dead") {
        activeRt().statusT += dt;
        activeRt().sfxQueue.length = 0;
      } else if (mode === "intermission") {
        intermissionT += dt;
        activeRt().statusT += dt;
      } else if (mode === "paused" || mode === "settings" || mode === "help") {
        activeRt().sfxQueue.length = 0;
      }
    }

    // ---- rendering -------------------------------------------------------
    function renderWorld(): void {
      const rt = activeRt();
      const cam = rt.getCamera();
      const sprites = rt.buildSprites(artAtlas, cam.x, cam.y);
      renderer.render(fb, artAtlas, rt.level, cam, sprites, rt.level.time);
      drawWeaponOverlay(fb, artAtlas, rt);
      applyViewFlash(fb, rt);
      drawHud(fb, artAtlas, rt, legacyRt ? undefined : wr);
    }

    function render(): void {
      switch (mode) {
        case "title": {
          drawTitleScreen(fb, artAtlas, font!, titleItems(), titleIndex, timeSec, titleTip());
          break;
        }
        case "help": {
          drawHelpScreen(fb, artAtlas, font!, helpPage);
          break;
        }
        case "settings": {
          drawSettingsScreen(fb, font!, settings, settingsIndex);
          break;
        }
        case "chargen": {
          drawChargen(fb, font!, worldContent, chargen, timeSec);
          break;
        }
        case "intro": {
          const pages = introPages.length > 0 ? introPages : [[""]];
          drawStoryPage(
            fb,
            artAtlas,
            font!,
            introHeading,
            introSub,
            pages[Math.min(introPage, pages.length - 1)]!,
            "ENTER: continue    ESC: skip",
            `${introPage + 1} / ${pages.length}`,
          );
          break;
        }
        case "playing": {
          renderWorld();
          const rt = activeRt();
          if (localMap.open && !legacyRt) {
            drawLocalMap(fb, font!, wr);
          } else if (!input.pointerLocked && !rt.player.dead) {
            drawText(fb, font!, "CLICK TO CAPTURE MOUSE", SCREEN_W / 2, 158, { color: COL.gold, align: "center" });
          }
          if (!localMap.open && !legacyRt) {
            drawText(fb, font!, "M MAP  TAB JOURNAL", 4, 158, { color: COL.dim, maxWidth: 120 });
          }
          break;
        }
        case "dialogue": {
          renderWorld();
          if (wr.dialogue) {
            const npcDef = worldContent.npcs[wr.dialogue.npcId];
            const sheet = npcDef ? artAtlas.sprites.get(npcDef.sprite) : undefined;
            drawDialogue(fb, font!, dialogueUi, wr.dialogue, sheet ? { sheet } : undefined);
          }
          break;
        }
        case "trade": {
          drawTrade(fb, font!, wr, tradeUi);
          break;
        }
        case "train": {
          drawTrain(fb, font!, wr, trainUi);
          break;
        }
        case "craft": {
          drawCraft(fb, font!, wr, craftUi);
          break;
        }
        case "arena": {
          drawArena(fb, font!, wr, arenaUi);
          break;
        }
        case "academy": {
          drawAcademy(fb, font!, wr, academyUi);
          break;
        }
        case "fence": {
          drawFence(fb, font!, wr, fenceUi);
          break;
        }
        case "politics": {
          drawPolitics(fb, font!, wr, politicsUi);
          break;
        }
        case "journal": {
          drawJournal(fb, font!, wr, journalUi);
          break;
        }
        case "goodbye": {
          fb.clear(pal(RAMP.GREY, 0));
          drawPanel(fb, 40, 60, 240, 70);
          drawText(fb, font!, "FAREWELL", SCREEN_W / 2, 72, { color: COL.goldBright, align: "center" });
          drawText(fb, font!, "You may safely close this tab/window.", SCREEN_W / 2, 92, { color: COL.light, align: "center", maxWidth: 220 });
          drawText(fb, font!, "If it did not close automatically,", SCREEN_W / 2, 102, { color: COL.grey, align: "center", maxWidth: 220 });
          drawText(fb, font!, "close it manually. ENTER: title", SCREEN_W / 2, 112, { color: COL.sand, align: "center", maxWidth: 220 });
          break;
        }
        case "paused": {
          renderWorld();
          const title = activeRt().level.map.title;
          drawPauseScreen(fb, font!, pauseItems(), pauseIndex, title.length > 24 ? title.slice(0, 23) + "." : title);
          break;
        }
        case "dead": {
          renderWorld();
          drawDeadScreen(fb, font!, text, deadItems(), deadIndex);
          break;
        }
        case "intermission": {
          if (legacyRt) drawIntermissionScreen(fb, artAtlas, font!, text, legacyRt, timeSec);
          break;
        }
        case "victory": {
          const pages = victoryPages.length > 0 ? victoryPages : [[""]];
          drawStoryPage(fb, artAtlas, font!, "VICTORY", text.subtitle, pages[Math.min(victoryPage, pages.length - 1)]!, "ENTER: finish", `${victoryPage + 1} / ${pages.length}`);
          break;
        }
      }
      if (settings.showFps && (mode === "playing" || mode === "paused" || mode === "dead" || mode === "dialogue" || mode === "trade" || mode === "train" || mode === "craft" || mode === "arena" || mode === "academy" || mode === "journal")) {
        drawText(fb, font!, `${Math.round(fps)} FPS`, SCREEN_W - 4, 3, { color: COL.green, align: "right" });
      }
    }

    // ---- main loop -------------------------------------------------------
    let lastTime = performance.now();
    let acc = 0;
    function frame(now: number): void {
      const real = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      timeSec += real;
      fpsAccum += real;
      fpsFrames++;
      if (fpsAccum >= 0.5) {
        fps = fpsFrames / fpsAccum;
        fpsAccum = 0;
        fpsFrames = 0;
      }
      // Menus keep their keys from triggering browser defaults (e.g. Tab focus).
      input.captureKeys = mode !== "title" && mode !== "help" && mode !== "settings";
      if (!startedMusic) {
        startedMusic = true;
        audio.playMusic("title");
      }
      handleMenuInputs(real);
      if (mode === "playing") {
        if (!localMap.open) {
          acc += real;
          if (acc > 0.25) acc = 0.25;
          simulate(acc);
          acc = 0;
        } else {
          acc = 0;
        }
      } else if (mode === "dead" || mode === "intermission") {
        simulate(real);
      }
      if (mode === "playing" || mode === "dead" || mode === "intermission") {
        if (activeRt().sfxQueue.length > 0) drainSfx();
      }
      if (mode === "playing" || mode === "dialogue" || mode === "trade" || mode === "train" || mode === "craft" || mode === "arena" || mode === "academy" || mode === "fence" || mode === "politics" || mode === "journal") syncMusic();
      render();
      present();
      input.endFrame();
      requestAnimationFrame(frame);
    }

    if (bootEl) bootEl.style.display = "none";
    requestAnimationFrame(frame);
    void pauseItems;
    void STEP;
  };

  run().catch((e) => {
    console.error(e);
    if (bootEl) {
      bootEl.style.display = "flex";
      bootEl.style.whiteSpace = "pre-wrap";
      bootEl.style.padding = "24px";
      bootEl.textContent = `MYTHERIAL failed to start:\n${(e as Error).message ?? String(e)}`;
    }
  });
}

window.addEventListener("DOMContentLoaded", boot);
if (document.readyState !== "loading") {
  // Already loaded (module executed after DOMContentLoaded).
  boot();
}
