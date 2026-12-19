# Mytherial Retro — Audio Style Guide & Asset Contract

**Sound:** classic early-1990s PC audio — Sound Blaster / Sound Canvas / General MIDI nostalgia. Dark fantasy, punchy, limited bandwidth, characterful. No modern cinematic sampling, no real-world recordings.

## 1. Hard rules

1. **Everything is synthesised in-house by Node scripts** under `tools/audio/`. No downloaded samples or libraries. Use only Node built-ins.
2. **WAV format:** PCM, 16-bit signed little-endian, mono. SFX at 22050 Hz (short, 0.08–2.5 s). Music at 22050 Hz, stereo or mono (mono preferred for size), seamless loop, 30–100 s.
3. **Manifest is the contract:** `assets/audio/manifest.json` lists every SFX and music track with file path and volume. Do not rename keys; keep the listed names. Every listed file must exist and be a valid WAV.
4. Only work in `tools/audio/**` and `assets/audio/**`. Do not edit `src/` or other agents' folders.
5. Run `node tools/check-assets.ts` (Lead-provided) to validate WAV headers/durations.

## 2. Music — "MIDI-inspired" custom sequencer

Write a small tracker/sequencer + synth in `tools/audio/lib/` and per-track compositions:
- Channels/voices: e.g. lead (square/pulse), reed/organ (saw/triangle-ish with vibrato), brass/strings pad (detuned saws, slow attack), bass (triangle/square), plucked/harp, choir "aah" (formant-filtered saw), timpani/taiko (pitched sine thump + noise), snare (filtered noise), hi-hat/cymbal (high-passed noise). Limited polyphony is authentic; light echo / simple reverb (feedback delay) adds atmosphere.
- Quantised to a tempo grid; compose real melodies, bass lines, chord progressions and dynamics (not random notes). MIDI-style sequences, loop seamlessly (loop length = whole number of bars, no fade at the end, tail folded back into the start).
- Peak level ≤ -1 dBFS, music RMS moderate (not clipping, not quiet).

### M1 tracks (`music/<name>.wav`)

| Key | Mood | Guidance |
|---|---|---|
| `title` | Ominous heroic main theme | Slow (~80–90 BPM), D minor / D Dorian. Organ/choir pad + noble brass motif + tolling bell or timpani; memorable 4–8 bar melody; MIDI fantasy title-screen energy. |
| `dungeon` | Dark ambient exploration | Slow (~60–70 BPM), sparse low drones, distant choir pad, dripping bell/plucked motif, low drum pulses, long reverb; must loop without getting annoying. D minor / Phrygian colours. |
| `combat` | Fast paced combat | ~150–165 BPM driving bass ostinato, aggressive brass stabs, pounding drums (kick/snare/toms), urgent lead; DOOM-ish E1M1 energy via synth metal/orchestra hybrid. 4/4, ~16–32 bars. |
| `boss` | The Ashen Warden | ~140–150 BPM, heavier and darker than combat: choir + low brass ostinato, big taiko/timpani, dissonant tritone motif, faster lead; menacing boss fight. |

## 3. SFX (`sfx/<name>.wav`)

Retro synthesis: noise bursts, pitch sweeps, FM, square blips, filtered noise, formant growls. Short fades to avoid clicks. Distinct character per sound; normalise sensibly (manifest volumes balance the mix).

| Key | Description |
|---|---|
| `sword_swing` | Quick metallic whoosh (band-passed noise sweep), 0.25 s. |
| `sword_hit` | Sharp slash + meaty thunk, 0.3 s. |
| `sword_wall` | Metal clang on stone, 0.25 s. |
| `axe_swing` | Heavier, lower whoosh, 0.35 s. |
| `axe_hit` | Brutal chop/crunch, deeper than sword, 0.35 s. |
| `axe_wall` | Heavy clang/stone chip, 0.3 s. |
| `bow_shoot` | Bowstring twang + airy release, 0.25 s. |
| `arrow_hit` | Fleshy thwack, 0.2 s. |
| `arrow_wall` | Short woody/stone tick, 0.15 s. |
| `fire_cast` | Whooshing ignition + crackle, 0.4 s. |
| `fire_explode` | Fiery boom (noise + low sine drop + crackle), 0.7 s. |
| `heal_cast` | Rising shimmering chord/arpeggio bells, 0.7 s, soothing. |
| `spell_fail` | Low dull buzz/denied blip, 0.2 s. |
| `enemy_hit` | Wet impact/squish with slight pitch drop, 0.2 s. |
| `player_hurt` | Short gruff male grunt-like formant burst, 0.3 s. |
| `player_die` | Longer falling groan + low thud, 0.9 s. |
| `pickup_health` | Bubbly glug + rising chime, 0.35 s. |
| `pickup_mana` | Glassy rising sparkle, 0.35 s. |
| `pickup_gold` | Bright coin clinks, 0.3 s. |
| `pickup_key` | Metallic jingle + curious two-note motif, 0.45 s. |
| `pickup_weapon` | Solid metallic "shing" + low confirmation tone, 0.5 s. |
| `pickup_armor` | Chainmail rattle + thunk, 0.4 s. |
| `pickup_tome` | Mystic rising arpeggio + shimmer, 0.6 s. |
| `door_open` | Heavy wooden creak + stone rumble, 0.8 s. |
| `door_close` | Heavy wooden slam/thud, 0.5 s. |
| `door_locked` | Rattling lock + dull thunk, 0.35 s. |
| `switch_use` | Mechanical clunk + ratchet, 0.35 s. |
| `secret_found` | **Distinctive secret cue:** mysterious rising 4-note chime fanfare, 0.9 s. |
| `level_exit` | Short triumphant fanfare (brass-like synth), 1.5 s. |
| `footstep_stone` | Short soft boot-on-stone thud, 0.1 s. |
| `footstep_water` | Wet splash step, 0.2 s. |
| `ghoul_alert` | Eerie rising snarl/wail, 0.6 s. |
| `ghoul_pain` | Short choked shriek, 0.3 s. |
| `ghoul_die` | Gurgling dying wail, 0.6 s. |
| `skeleton_alert` | Bone rattle + hollow moan, 0.6 s. |
| `skeleton_pain` | Dry rattling crack, 0.3 s. |
| `skeleton_die` | Bones clattering/collapsing, 0.7 s. |
| `spider_hiss` | Skittering clicky hiss, 0.5 s. |
| `spider_die` | Chittering squeal + pop, 0.45 s. |
| `cultist_alert` | Dark chanting bark (formant), 0.55 s. |
| `cultist_cast` | Eerie rising dark-magic whoosh, 0.4 s. |
| `cultist_pain` | Sharp human-like cry, 0.3 s. |
| `cultist_die` | Falling dark sigh + magical fizz, 0.6 s. |
| `warden_pain` | Deep metallic groan, 0.5 s. |
| `warden_roar` | Massive layered demonic knight roar, 1.2 s. |
| `warden_slam` | Huge ground-shaking impact + debris, 1.0 s. |
| `warden_cast` | Deep crackling fire-whoosh, 0.6 s. |
| `warden_die` | Long collapsing roar, metallic crash, 1.8 s. |
| `menu_move` | Short retro cursor tick/blip, 0.07 s. |
| `menu_select` | Bright two-tone confirm blip, 0.15 s. |

Add a `tools/audio/check-audio.ts` or reuse the Lead's `tools/check-assets.ts` to confirm every manifest entry exists, parses as PCM 16-bit WAV, and report durations/peak levels. Keep total audio size reasonable (≤ ~30 MB).
