# Mytherial Retro — World Atlas

> **Status:** Canon v1.0 (M1). Companion to `docs/world-bible.md`. Owned by the
> Lore Writer. The parent project (`../Mytherial/data/**`) is canon for the
> Greyford Marches and is expanded here, never contradicted.
>
> **How to use this atlas.**
> - Each section A–I is a content kit: identity, geography, art/palette keywords,
>   clothing, weapons, NPC roles, **name tables** (copy names from here for NPCs,
>   quests, maps and items), factions, signature systems, story hooks and
>   connections.
> - **Palette keywords** use the real ramp names from
>   `src/engine/video/palette.ts`: GREY, SAND, BROWN, RUST, SKIN, RED, ORANGE,
>   GOLD, GREEN, MOSS, TEAL, SKY, NAVY, PURPLE, MAGENTA, FX. "FX" means fullbright
>   240–255 (fire 240–247, arcane 248–255) and is only for glowing things.
>   A palette line like "GREY + MOSS + BROWN, GOLD accents, RED banners" tells a
>   pixel artist which ramps carry the regional read at a glance.
> - **Places:** all names are original inventions, inspired by real history and
>   geography, never copies of real sacred or famous places. If a future check
>   finds an unintended real-world collision, rename it via the Lead; the tables
>   here are the single source of truth for spellings.
> - **Page order:** Overview map → Greyford Marches anchor → A Eastern
>   Shogunate → B Western Kingdom → C Sestaran Empire → D Oronthos → E Sarvandi
>   Empire → F Lanyu Empire → G Northern Clans → H Northern Eastern Collective
>   State → I Kaweora Isles → Appendices (master place list, glossary, art
>   quick-reference).

---

## 0. Vaelmoor — The Continent in Words

**Mytherial** is the world; **Vaelmoor** is its known continent, a broad land
some four thousand miles from the Sunset Sea in the west to the Dawn Sea in the
east, and three thousand from the Frozen North to the southern ocean.

**The mountain spine.** The **Crownspine** runs north–south through the middle
of Vaelmoor, a jagged wall of grey granite and snow that splits the continent
into a western and an eastern half. Its northern peaks are the highest and
coldest: here, beneath the peak called **the Wardstone**, stands **Veylcrest**,
the Mountain Academy of Magic. The chain tapers south into the red **Broken
Teeth** hills at the edge of the Brass Wastes. Only a handful of passes cross
it: the **Harrow Pass** in the north, the **Grey Pass** above the Greyford
Marches, and the old **Saffron Gates** in the south.

**The waters.**
- The **Sunset Sea** lies west of the continent. Far out in it, a month's
  voyaging from the mainland, lie the **Kaweora Isles**. Closer in, a chain of
  low atolls called the **Stepping Stones** (Havengi, Motukairo, Vaheoro,
  Kaehoro) marks the old voyaging route to the mainland.
- The **Meridian Sea** is the warm inland sea of the south, joined to the
  southern ocean by the strait called the **Brass Gate**. Around it sit the
  Sestaran Empire, the city-state of Oronthos and the western satrapies of
  Sarvand.
- The **Dawn Sea** lies east of the continent. Across the **Jade Strait** from
  the Lanyu coast lie the **Tsukimori Isles**.
- The **Frozen North** (scholars: **the White Reach**) is ice sheet and tundra
  beyond the Northern Clans and the Collective State.

**The great rivers.**
- **The Amberflow** rises in the central Crownspine, runs south-west through
  the Western Kingdom, and reaches the Sunset Sea at the port of **Seamark**.
  Its northern tributary, **the Greywater**, rises below Frostmere Ridge and
  runs south through the **Greyford Marches**.
- **The Kolva** and **the Zolva** drain the north-eastern taiga into the
  northern sea, past the lake towns of the Collective State.
- **The Azure River** ("the Long Serpent") rises on the eastern slopes of the
  Crownspine and runs east through the heart of the Lanyu Empire to the Dawn
  Sea, past the imperial capital **Zifeng**.
- **The Saffron water** is not one river but the chain of wells, qanats and
  oases that carry the **Saffron Road** from Haravan to the Lanyu passes.

**Climate bands.**
- **Frozen North:** ice, polar night in Longnight, reindeer herders, the
  "white nomads" of rumour.
- **Northern belt:** cold boreal forest, fjords and fells (Northern Clans);
  taiga, lakes and bog (Collective State).
- **Temperate west:** the Western Kingdom's river plains; the Sestaran
  peninsula's warm olive-and-vine hills.
- **Temperate east:** the Lanyu river basins (wet, fertile, great cities);
  the Tsukimori Isles (monsoon, typhoon summers, snowy north).
- **Warm south:** the Sarvandi plateau and its irrigated gardens along the
  Meridian Sea; the **Brass Wastes**, the great southern desert, home to the
  **Neshari** caravan clans and older ruins.

**A rough map (north at top):**

```text
             THE FROZEN NORTH - The White Reach (ice, tundra)
   ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
  Sunset       [G] NORTHERN CLANS          CROWNSPINE      [H] NORTHERN EASTERN
   Sea         Rimefjords, Northreach,     ^  (north-south)  COLLECTIVE STATE
   (west)      Heartholm, Pinewatch        |  Veylcrest (*)  Tverd, Ozerin, Lysva,
     |         -----------------------     |                 Morozh, Kolva river
  Kaweora      [B] WESTERN KINGDOM         |                 -------------------
  Isles        Aldermere, Seamark,         |                 [F] LANYU EMPIRE
  [I]          Greyford Marches (**)       |                 Zifeng, Lianhai,
  ~~~                |                     |                 Azure River
  Stepping           |                     |                    |  Jade Strait
  Stones             |                     |                    v
  (atolls)     [C] SESTARAN EMPIRE         |                 [A] TSUKIMORI
               Sestara, Vessara, Marvona   |                 SHOGUNATE (isles)
                     \                     |                 Kazemori, Kazahane,
                      \   MERIDIAN SEA     |                 Hinosu
                       \  [D] ORONTHOS     |
                        \  (Brass Gate)    |     [E] SARVANDI EMPIRE
                         \                 |     Haravan, Tashkar, Zaringar
                          \_______         |________
                                  \  BRASS WASTES (Neshari, dunes, old ruins)
                                   \      southern ocean
```

**Roads and routes.**
- **The Saffron Road:** the great southern caravan route, Meridian ports →
  Tashkar → Zaringar → the Saffron Gates → Lanyu. Silk, salt, lapis, horses,
  letters of credit and rumour travel on it.
- **The Old North Road:** Aldermere → Greyford → Frostmere Ridge → the Clans;
  half road, half cattle-track, neglected since the truce.
- **The Academy Way:** a pilgrimage stair and two perilous passes from any
  direction; most scholars arrive via the Collective State's Tverd road or the
  Western Kingdom's Harrow Pass.
- **The Star Paths:** Kaweora oral sailing directions between the Isles and the
  Stepping Stones; never written down for outsiders.

---

## 0A. The Greyford Marches (M1/M2 Canon Anchor)

Everything in this section comes from the parent project and is fixed.

**The region.** A northern frontier of the **Western Kingdom**, bordering the
**Northern Clans**' highlands. Low hills, sheep pasture, alder and oak woods,
the Greywater river and its broad ford, the **Grey Howes** (barrow hills, where
the Ashen Crypt lies), the **Mire** (wet lowland with caves) to the south-east,
and the snowbound **Frostmere Ridge** on the northern border.

| Place | What it is | Lore colour |
|---|---|---|
| **Greyford** | Neutral market town on the river crossing; old stone bridge | The Grey Stag inn (Mira Thorne); garrison hall (Elric & Sera Vane); smithy (Bram Hollow); shrine (Father Alden); river dock (Jorin Pike) |
| **Stonebridge Hamlet** | Farming village, Western-leaning, on a stone bridge over a brook | Grain, sheep, gossip; supplies hit by the convoy ambush |
| **Pinewatch Camp** | Northern clan encampment and trading post north of Greyford | Seat of the Pinewatch Clan Council; timber hall, hide tents, clan stalls |
| **Frostmere Ridge** | Snowy pass; ambush risk, smugglers' route | The tax convoy was ambushed below here; tracks do not match a clan raiding party |
| **Old Barrow Ruin** | Ancient burial site in the hills; a lesser barrow of the Ash-realm | M2 magic lead; Odrin Vale studies it; seals weak after M1 |
| **Mire Cave** | Cave in the Mire; bandit/deserter hideout | "Red" Cass and the Mire Hollow Band; infiltration or bounty route |
| **Hollow Hermitage** | Isolated hermitage; Odrin Vale's dwelling | Hedge-magic discovery; Odrin's Academy past |
| **The Ashen Crypt** (M1) | Prison-barrow beneath the Grey Howes | The Ashen Warden, the Ashen Crown; see world-bible Section 4 |
| **The Greywater** | River rising below Frostmere Ridge, flowing south through Greyford to the Amberflow | Ferry at Greyford; smuggling by boat |

**Core cast (parent canon):** Captain Elric Vane (garrison captain, pragmatic,
weary, duty-bound); Sera Vane (quartermaster, observant, guarded, principled);
Mira Thorne (innkeeper of the Grey Stag, warm, shrewd, neutral); Bram Hollow
(blacksmith, blunt, hardworking, fair); Father Alden (shrine keeper, moral
voice, local histories); Hrold Fenrick (clan envoy, proud, honourable,
impatient); Ylva Storm-Eye (clan hunter/tracker, sharp, distrustful,
self-reliant); Jorin Pike (ferryman/smuggler contact, charming, opportunistic,
nervous); Tamsin Reed (caravan survivor/witness, frightened, kind, observant);
"Red" Cass (deserter/bandit leader, wanted, ruthless, charismatic, desperate);
Odrin Vale (hedge-mage hermit, curious, eccentric, cautious; origin unknown);
Edda Marsh (herbalist/healer; connects wilderness, injuries, rumours).

**Art keywords for the Marches:** GREY stone (bridge, garrison, shrine), BROWN
timber and thatch, MOSS and GREEN pasture, NAVY/SKY night skies over the
barrows, ember ORANGE/RED fullbright in the Crypt, GOLD for keys, crowns and
shrine ornaments; PINE GREEN-dark and SAND hide for Pinewatch.

**M2 hook (from parent canon).** "The Broken Truce": a tax convoy is ambushed
near Frostmere Ridge; garrison blames clan raiders, clans blame garrison
deserters, and a third hand profits. Resolutions: Garrison Order, Clan Justice,
Negotiated Truce, Chaos Exploited, or Escalation by Inaction. The Lore Writer
will expand Greyford's supporting cast and dialogue in `content/text/` when M2
text is scheduled.

---

## A. Eastern Shogunate — The Tsukimori Shogunate

**Inspiration:** Japan-inspired island realm (original culture, no real clans,
emperors or historical figures). **Position:** the Tsukimori Isles, in the Dawn
Sea east of the Lanyu Empire across the **Jade Strait**.

### Identity
An island realm of warriors, poets, rice-brokers and sigil-keepers. Real power
belongs to the **Shogun** of House **Tsurumori**, who rules from **Kazemori**
in the name of the **Radiant Seat** — a secluded imperial line that blesses
harvests and never governs. Beneath them, the great daimyo clans hold the
provinces; beneath them, everybody else pays for the wars.

**Values:** mastery, duty to one's house, reputation ("name"), ceremony,
seasonal beauty.

### Geography & Climate
- **Tsukimori** (main isle): volcanic spine rising to **Kagiroi-yama** (the
  Emberpeak), cedar forests, terraced rice valleys, sheltered bays, the capital
  **Kazemori** on the eastern shore and the port **Hoshinoura** to the south.
- **Kazahane** (north): cold, snowbound, salmon rivers, storm coasts, a
  hard frontier garrison; town **Yukizawa**.
- **Hinosu** (south): warm, indigo, sweet reed, orchards, sea-trade; town
  **Hinotsu**.
- **Climate:** monsoon summers with sea-storms; wet Greening (the white
  **shirobana** blossom festival), burning Leafall, snowy northern winters.
- **Small places:** **Suginoura** (cedar bay shipyard), the **Emberpeak trails**,
  the **Mirror Pools** hot springs above Kazemori.

### Architecture & Palette Keywords (for pixel artists)
- Dark curved tile roofs (GREY/NAVY), white plaster walls (SAND/GREY), vermilion
  shrine gates and temple pillars (RED), gold finials and lacquer (GOLD),
  cedar posts and plank floors (BROWN), paper screens and lanterns (SAND lit by
  FX fire 240–247), mossy stone lanterns (GREY + MOSS), stone castle bases with
  white towers (GREY/SAND), pale sliding doors, raked gravel.
- **Ramps:** GREY, NAVY, SAND, RED, GOLD, BROWN, MOSS/GREEN; PURPLE and SKY for
  robes; FX arcane 248–255 for sigil-paper charms and Kagarishi workings.
- Texture ideas: dark roof tiles, plaster and cedar lattice, shoji-style paper
  grid, red shrine boards with gold fittings, moss-veined stone lantern blocks.

### Clothing
Wrapped robes with wide sleeves and sashes (undied SAND, indigo NAVY, moss
GREEN, plum PURPLE); short working jackets and straw leggings for farmers and
fishers; straw rain-capes and wide hats for travellers; lacquered wooden sandals
or straw sandals; silk with GOLD thread for rank; quilted or lacquered coats for
soldiers; travelling players in bold RED/SKY.

### Weapons & Armour
Long curved sabre and short sabre; glaive (pole-arm with curved blade); tall
asymmetric longbow; spear; iron war fan; short-hafted war-club; sigil-paper
charms (Kagarishi). Armour: lacquered lamellar scales laced in RED/BROWN cord,
shoulder guards, thigh guards, horned or crested helms, face masks, no shields.
Forbidden by Concord and custom: firearms of any kind.

### NPC Roles
Shogun, daimyo lord, clan steward, sigil-keeper (Kagarishi), sworn retainer,
masterless warrior (ronin), magistrate, court poet, rice-broker, innkeeper,
hot-spring keeper, fisherman, diver, swordsmith, bowyer, lantern players
(travelling theatre), shrine keeper, old-soldier farmer, merchant-sailor.

### Names
**Given (20):** Kaede, Sayo, Rin, Tsubaki, Aoi, Mio, Fuyuko, Ayame, Akari,
Suzume, Chiyo, Haruka, Kaito, Ren, Yuma, Isamu, Noboru, Toshi, Kazuma, Soran.
**Clan / family (12):** Tsurumori (shogun's house), Arashiro, Shirae, Fuyuse,
Hoshikage, Mizunoe, Yanagiura, Kuginami, Tatsumine, Kazamine, Momosawa,
Kagerou.
**Places (10):** Kazemori, Hoshinoura, Yukizawa, Hinotsu, Suginoura,
Kagiroi-yama, the Jade Strait, the Mirror Pools, Shirobana Vale, the Emberpeak
Trails.
*Naming note:* original compounds only; no real clans, historical figures,
temples or shrines. Daimyo are addressed as "Lord [clan]" or "Lady [clan]".

### Factions & Politics
- **House Tsurumori (the Shogunate):** needs the daimyo's taxes and cannot
  trust their armies.
- **The Radiant Seat:** the imperial line at Kazemori; sacred, powerless, and
  quietly courted by whoever needs legitimacy.
- **Daimyo clans** (Arashiro, Shirae, Fuyuse, Hoshikage...): each with its own
  grudge, port and army; a "**Season Court**" system (spring blossom, autumn
  maple) brings them to Kazemori to compete in poetry, patronage and polite
  insults.
- **The Kagarishi:** the order of Veil-sigil keepers; half court office, half
  Academy-affiliated scholars; keep the sigil-seals and the charm trade. Tied to
  the Academy's Ward discipline by a two-century exchange of letters.
- **Hoshinoura Port Guilds:** shipowners and rice-brokers; they want open
  trade with Lanyu and the Kaweora voyagers, to the shogun's suspicion.
- **The Northern Wardens of Kazahane:** frontier soldiers who resent court
  indifference.
- **Ronin and peasant leagues:** masterless swordsmen and over-taxed villages;
  recruits for any desperate cause, including (rarely) the Kindled.

### Signature Systems
- **Kagarishi sigils (Academy link):** paper charms and ward-signs drawn in
  Veyl Script variants; M4 charm-crafting and ward spells; exchange scholars
  between Kazemori and Veylcrest.
- **Debt-of-name:** reputation and obligation track for clan, ronin and court
  NPCs; repayment opens doors and duels.
- **Season Courts:** seasonal social tournaments (patronage, poetry, gifts)
  driving daimyo politics.
- **Sea-gate shipyards:** shipbuilding for Dawn Sea trade and cross-strait
  travel.

### Story Hooks
- A ronin arrives in Kazemori carrying a stolen Kagarishi seal-box that hums at
  night; the Kagarishi want it back, the Shogun's agents want it opened.
- A Hoshinoura guildmaster offers a fortune for a chart to the Kaweora Isles;
  the Kaweora navigator in his service has her own plans.
- A daimyo's heir wants to sit the Academy entrance tests at Veylcrest; her
  mother wants a marriage alliance instead.
- A sea-storm wrecks a foreign ship on Kazahane with one survivor — a Kindled
  acolyte who only says the warmth is coming.
- In Hinotsu, indigo merchants and sweet-reed growers feud over water rights
  while a shrine's dawn-blossom festival is boycotted.

### Connections to Neighbours
- **West across the Jade Strait:** Lanyu Empire — writing, printed classics,
  the exam model, and a long habit of looking down on "the island lords";
  trade is rich and touchy.
- **North across the strait:** the Northern Eastern Collective State's eastern
  fur ports — salmon, furs and seal-oil for rice and iron; mutual wariness.
- **South and east:** open Dawn Sea; Hoshinoura ships reach the Saffron Road
  ports and, rarely, bring tales of western lands and the Mountain Academy.

---

## B. Western Kingdom

**Inspiration:** medieval European (knights, levy soldiers, merchants, village
life); canon from the parent project's Western Kingdom and Western backgrounds.
**Position:** west-central Vaelmoor, north to the **Greyford Marches**.

### Identity
A feudal monarchy of river plains, wool towns and old oath-bound lordships.
The crown sits at **Aldermere** on the Amberflow; the ageing **King Osric III**
rules a court of stewards, lords and guild embassies. On the northern frontier
the kingdom's writ is thin: the **Greyford Marches** are held by a garrison,
a market town and a truce with the clans next door.

**Values (canon):** order, duty, oath, trade.

### Geography & Climate
- **The Heartland:** rolling farmland, oak and alder woods, watermills along the
  **Amberflow**; capital **Aldermere** at the great river bend.
- **The Seamark Coast:** the river mouth and the kingdom's trade window to the
  Sunset Sea; port city **Seamark**, with shipyards and foreign quarters.
- **The Southmark:** the Wynn river borderlands facing the Sestaran Empire;
  garrison towns and toll forts.
- **Harrowvale:** the eastern valley under the **Harrow Pass** of the
  Crownspine, where scholars and pack-trains bound for Veylcrest set out.
- **The Greyford Marches (canon):** Greyford town on the Greywater; Stonebridge
  Hamlet; Pinewatch Camp (clan); Frostmere Ridge; Old Barrow Ruin; Mire Cave;
  Hollow Hermitage; the **Grey Howes** barrow hills and **the Ashen Crypt**.
- **Other places:** **Wychford** (shrine town and market), **Redfern Abbey**
  (shrine house and scriptorium), **Kestrel Tor** (southern beacon hill).
- **Climate:** cool temperate; wet Leafall, cold Longnight, fog on the Marches;
  snow at Frostmere Ridge and in the Harrowvale winters.

### Architecture & Palette Keywords (for pixel artists)
- Stone keeps, garrison halls and bridges (GREY, charcoal mortar), timber-frame
  houses with daub and thatch (BROWN, SAND), slate and shingle roofs (NAVY,
  GREY), market squares of worn flagstones, shrine chapels with round
  dawn-wheel stones (SAND/GREY, GOLD glint), wool sheds, palisades, tavern
  signs (RED/GOLD), hearth fire and torches (FX fire).
- **Ramps:** GREY, BROWN, GREEN, MOSS, SAND, NAVY, SKY; GOLD accents; RED for
  insignia, banners and inn signs; FX fire for hearths, torches, braziers.
- Texture ideas: grey ashlar and brick (crypt entry), mossy damp brick,
  vertical oak planks and iron bands, flagstones, cobbles, thatch, wooden
  shutters, ploughed field furrows, wool bales.

### Clothing
Wool cloaks (MOSS, BROWN, GREY), patched hoods, linen shirts, padded gambesons
(oatmeal/BROWN-GREY), leather belts and pouches, arming gloves, wrapped
bracers, hose and sturdy boots, kirtles and aprons, fur hats in winter, muted
RED thread or patch for garrison insignia (see the parent brief for the former
soldier's palette: gambeson oatmeal/brown-grey, cloak olive/moss, leather dark
brown, iron matte grey, accent muted red).

### Weapons & Armour
Arming sword (canon), spear, longbow, dagger, woodcutter's axe, bill-hook,
quarterstaff; heater shield and small round shield (canon); gambeson, chainmail
hauberk and coif, kettle helm, nasal helm, partial plate for lords, leather
jacks. Crossbows in garrison use. No firearms.

### NPC Roles
Garrison captain (Elric Vane), quartermaster (Sera Vane), innkeeper (Mira
Thorne), blacksmith (Bram Hollow), shrine keeper (Father Alden), ferryman/
smuggler contact (Jorin Pike), caravan survivor (Tamsin Reed), deserter/bandit
leader ("Red" Cass), herbalist (Edda Marsh), hedge-mage (Odrin Vale); plus
miller, reeve, wool merchant, toll-keeper, scribe, shrine acolyte, stablehand,
town crier, poacher, caravan guard, candle-maker, ale-wife, shrine almoner,
crown tax-man, lord's steward.

### Names
**Given (18):** Elric, Sera, Mira, Bram, Alden, Tamsin, Jorin, Edda, Rowan
(parent brief's placeholder hero name), Osric, Maud, Wilfred, Alys, Godfrey,
Hettie, Corwin, Mabel, Hal.
**Family (18):** Vane, Thorne, Hollow, Pike, Reed, Marsh, Hale, Ashby,
Merrick, Rooke, Carter, Draper, Fletcher, Mason, Weller, Fenwold, Bell, Crane.
**Places (14):** Aldermere, Seamark, Greyford, Stonebridge, Wychford, Redfern,
Harrowvale, Kestrel Tor, the Southmark, the Greywater, the Amberflow, the Grey
Howes, the Ashen Crypt, the Old North Road.
*Naming note:* plain English-style surnames, often crafts or landscape; given
names may double as family names (Alden). Keep spellings exactly as in parent
canon.

### Factions & Politics
- **The Crown (King Osric III, court at Aldermere):** ageing king, no settled
  heir; needs money and the Marches quiet.
- **The March Lords:** northern lords who hold the passes and talk of "the
  Marches question" over wine.
- **The Shrine of the Hearth:** keepers who tend hearth-stones and burials;
  respected, poor, and quietly alarmed by the old barrows (Father Alden's
  circle).
- **Seamark Guilds:** wool, wine and shipping merchants; want peace with the
  Sestaran Empire and a share of the western trade.
- **The Garrison Companies:** crown-paid soldiers on the frontiers; in Greyford
  they are the only law (`FAC_GREYFORD_GARRISON`).
- **The Southmark Wardens:** watch the Sestaran border; suspicious of the
  imperial legions' spring manoeuvres.
- **The Townfolk of Greyford** (`FAC_TOWNFOLK_GREYFORD`) and the **Mire Hollow
  Band** (`FAC_MIRE_HOLLOW_BAND`) are canon local factions; **Pinewatch Clan
  Council** (`FAC_PINEWATCH_CLAN`) is across the border.

### Signature Systems
- **Mustering and levy:** garrison musters, village levies, watch-bells, toll
  gates and the Old North Road wayhouses (M2/M4 road and checkpoint system).
- **Shrine keeping:** hearth-stones, burial rites, dawn-wheel tokens; shrine
  NPCs give moral weight, local history and healing.
- **Oath and law:** oath-taking, bail, outlawry and bounty posters (canon:
  "Red" Cass's wanted poster); later, assize courts.
- **The Broken Truce (M2):** faction tension between garrison, clan, town and
  bandits, with dynamic prices, patrols and rumours.

### Story Hooks
- An empty barrow seal in the Grey Howes is reported broken a week after the
  Warden falls; a Grey Quill arrives in Greyford asking who went into the crypt.
- A Seamark wool merchant hires guards for a caravan to the Southmark fair, and
  the cargo manifest does not match the bales.
- In Aldermere, two claimants court the March Lords while the king coughs.
- A Shrine acolyte in Wychford is preaching that the barrows should be opened
  "to let the dead warm themselves"; the keepers think she has been listening
  to someone.
- A Sestaran legion cohort "on manoeuvres" camps a mile inside the Wynn border.

### Connections to Neighbours
- **North:** Northern Clans beyond Frostmere Ridge; the truce, trade at
  Pinewatch and the Old North Road.
- **South:** Sestaran Empire across the Wynn and the Southmark; legions,
  traders, and a border that has been quiet for a generation (too quiet).
- **East:** Harrow Pass over the Crownspine to the Mountain Academy and the
  Collective State.
- **West:** Seamark and the Sunset Sea; the Grey Howes, the Crypt, and the old
  barrow roads.

---

## C. Sestaran Empire

**Inspiration:** Roman Empire (senate, legions, aqueducts, arena); original
culture, no real places, gods or historical figures. **Position:** the warm
south-western peninsula of Vaelmoor, the Vessa valley and the northern shore of
the **Meridian Sea**, facing Oronthos across the water.

### Identity
An old, rich, self-satisfied empire that still calls itself "the youngest
nation". A **Senate** of ancient families debates in Sestara; an **Emperor**
(when the legions agree) rules; below them a million provincials farm, trade,
build aqueducts and go to the games. The Empire's genius is law, roads, concrete
and spectacle; its disease is that everything is for sale, including justice.

**Values:** order (*ordo*), dignity (*gravitas*), patronage, public display,
the favour of the **Undying Sun**.

### Geography & Climate
- **Sestara:** the capital, a city of marble, tile, hills and aqueducts on the
  river **Vessa**, twenty miles from the sea.
- **Vessara:** the great port on the Sunset Sea; grain quays, foreign quarters,
  the Harbour Arena.
- **Marvona:** legion city facing the Brass Gate and Oronthos; the Iron Ring
  arena; the legions' **Southmark** camps facing the Western Kingdom along the
  Wynn.
- **Caldessa** (aqueduct town), **Tolvenna** (hot-spring resort), **Vellonum**
  (wine town).
- **Climate:** hot dry summers, mild wet winters, the hot **Ember Wind** in
  Embermoon; olives, vines, grain, cypress, goats. Cool hill country in the
  north toward the Western Kingdom.

### Architecture & Palette Keywords (for pixel artists)
- Marble and pale limestone (SAND, GREY), terracotta roofs (RUST/ORANGE),
  colonnades, stepped arenas, aqueduct arcades, mosaic floors (SAND/RED/NAVY
  tesserae), frescoed walls, bronze doors (RUST/GOLD), purple hanging cloth
  (PURPLE), gilded standards and eagle-topped poles (GOLD), cypress and garden
  GREEN/MOSS, harbour NAVY/TEAL water.
- **Ramps:** SAND, GREY, RUST, ORANGE, RED (roofs, cloaks, banners), GOLD,
  PURPLE (rank), GREEN/MOSS, NAVY/SKY/TEAL; FX fire for braziers and arena
  beacons; FX arcane for sunwarden rites.
- Texture ideas: marble block, travertine, mosaic tile patterns, red roof tile,
  fresco band with sun-disc motif, sanded arena floor with blood-sand, arched
  aqueduct brick.

### Clothing
Wool togas (off-white SAND, PURPLE border for rank), tunics and long robes,
women's pleated stolas in SAND/RED/PURPLE, military cloak (RED) over mail or
banded plate, marching boots (*caligae* style, strapped), sandals, leather
wrist wraps for scribes and fighters, wreaths of laurel/olive at festivals,
gladiator kit: loincloth, broad belt, one arm-guard and one greave at most.

### Weapons & Armour
Legion: short stabbing sword, heavy javelin, spear, large curved tower shield,
banded plate, mail shirt, bronze or iron helm with transverse crest for
officers. Auxiliaries: composite bow, sling, light shield. Arena: short sword,
trident and net, hook-blade, heavy rectangular shield, spear, flail, beast-
fighter's spear. No firearms.

### NPC Roles
Senator, magistrate, legion legate, centurion, legionary, standard-bearer,
sunwarden (priest of the Undying Sun), Games-master (arena sponsor), fencing-
school master, gladiator, gladiator's physician, bath-keeper, mosaic artist,
aqueduct builder, wine-grower, fish-paste merchant, patron and client, freedman
scribe, fortune-teller, slave (written with humanity and agency), herald,
tavern-keeper, harbour-master, **Neshari** stablehand, arena beast-handler.

### Names
**Given (20):** Varro, Caelus, Titus, Marius, Livius, Quintus, Decimus, Rufus,
Albus, Severo; Livia, Aurelia, Valeria, Junia, Flavia, Sabina, Tullia, Domitia,
Marcia, Verina.
**Family / house (12):** Valerion, Cassaron, Marvello, Sestrio, Tullian,
Fabricor, Ventoros, Corvallo, Ormino, Vessano, Lucano, Tremaro.
**Places (12):** Sestara, Vessara, Marvona, Caldessa, Tolvenna, Vellonum, the
Vessa, the Sunbowl, the Iron Ring, the Harbour Arena, the Meridian Sea, the
Brass Gate.
*Naming note:* tripartite names for citizens ("Varro Valerion Maro"); one name
for slaves and provincials until freed; gladiators take stage names ("Spur",
"The Anchor", "Grey Wolf", "Little Storm").

### Factions & Politics
- **The Emperor (Lucan II, of the Sestrio line by adoption):** a jurist and
  tired administrator; his authority rests on the legions and the Sun cult.
- **The Senate:** old houses (Valerion, Cassaron, Marvello, Tullian) divided
  between "Old Sun" conservatives, the "Gilded Order" of merchant-knights, and
  a small reforming circle.
- **The Legions:** loyal to their generals first; the Southmark legions watch
  the Western Kingdom; the Meridian fleet watches Oronthos.
- **The Undying Sun:** civic faith of the empire; sunwardens keep the beacons
  and bless the games and the legions. Tolerant of other cults so long as the
  sun is honoured.
- **The Arena Guilds:** fencing-school masters, Games-masters, physicians,
  sponsors and gamblers — a power in every city.
- **Provincial assemblies & tax-farmers:** grumble, petition, occasionally
  revolt.

### Signature Systems — The Gladiator League (M3 flagship)
- **Arenas:** the **Sunbowl of Sestara** (largest; imperial games), the **Iron
  Ring at Marvona** (soldiers' arena, brutal and honest), the **Harbour Arena
  at Vessara** (foreign fighters, sailors' crowds), plus smaller provincial
  rings.
- **Fencing schools (styles):**
  - *School of the Shield* — heavy shield, short sword, patient; high poise.
  - *School of the Net* — net and trident, evasive, control.
  - *School of the Hook* — small shield, curved hook-blade, fast aggressive.
  - *School of the Spear* — round shield and spear, reach and footwork.
  - *School of the Beast* — beast-fighters and hunters, bows, spears, traps.
- **Careers (simulated NPCs):** train (conditioning, weapon skill, showmanship)
  → bouts (pairings by style, crowd mood, wagers, sponsors) → purse and
  reputation ("the crowd's name") → injury, bondage or freedom → retirement,
  teaching, or death. Defeated fighters usually yield; death is a choice made
  by crowd and Games-master, and it matters.
- **Player roles:** hired *peregrine* (foreign fighter), freed gladiator, or
  non-fighting roles — physician, Games-master's fixer, sponsor. Betting,
  bribery, match-fixing and poisoning are all real temptations.
- **Social position:** gladiators are legally "infamous" (no vote, no oath-
  giving) yet adored; some are slaves in debt-bondage, some free volunteers,
  some women who fight under stage names — treat them as professionals, not
  victims or toys.
- **Academy link:** the Academy's Light discipline has students at the Sunbowl
  serving as arena physicians on rotation (a classic M3 crossover).

### Story Hooks
- A champion of the Iron Ring wants to buy his contract and retire to an olive
  farm; his Games-master has no intention of letting the crowd's favourite go.
- A legate is quietly recruiting gladiators into a "special century" — for the
  Emperor or for a coup?
- A sunwarden in Vessara preaches that the Undying Sun and the Kindled's First
  Fire are one light; the fencing schools are split over whether to denounce or
  profit.
- A Sestaran senator with Seamark ties wants a Grey Quill's report on the
  Marches barrows before the Academy gets it.
- In Tolvenna, three mages are struck with sudden "thin days" after a
  crystal-seller passes through.

### Connections to Neighbours
- **North:** the Western Kingdom across the Wynn and the Southmark; the peace
  is a generation old and the legions are bored.
- **East across the Meridian Sea:** **Oronthos** — the old rival, and the
  humiliating Khelon Pass; the Brass Gate is watched by both.
- **South-east:** sea lanes to the Sarvandi satrapies and the Saffron Road.
- **West:** Vessara and the Sunset Sea; Sestaran coins, sunwardens and
  fortune-tellers ride with the fleets toward the Kaweora Isles.

---

## D. Oronthos (Spartan-Inspired City-State)

**Inspiration:** Sparta (militarised citizen body, agoge, ephors, dual kings,
phalanx, and the tension with its underclass); original culture, no real names.
**Position:** the rocky **Oronthos Peninsula** on the southern shore of the
Meridian Sea, commanding the **Brass Gate** strait.

### Identity
A small, proud city of soldiers who believe that comfort is a kind of
carelessness. Every male citizen trains from boyhood in the **agoge**; the
shield wall is the measure of a man; the state comes before father, mother and
comfort. Beneath the citizens stand two groups the citizens prefer not to
discuss: the **Dwellers**, free artisans and traders with no vote, and the
**Bondsmen**, bound farm workers who tend the olive and iron of the peninsula.
Oronthos is admired, feared and quietly criticised from Sestara to Sarvand.

**Values:** discipline, endurance, equality among citizens, the shield, the
city's name.

### Geography & Climate
- **Oronthos (city):** five unwalled villages joined around the **Shield
  Stoa** and the **Hall of the Two Kings**; the **Black House** of the Five
  Watchers.
- **Tharos:** naval harbour on the strait; the small Oronthian fleet and the
  Dwellers' shipyards.
- **Khelon:** pass fort above the **Khelon Pass**, where three hundred Equals
  and their allies held a Sarvandi host for three days in 1094 CR.
- **Ironback Ridge:** iron veins, ice in winter; **the Black Siphon** ravine.
- **Climate:** hot dry summers; cold, windy winters on the ridge; olive, vine,
  goats, iron; dry scrub and cypress.

### Architecture & Palette Keywords (for pixel artists)
- Plain stone and cut timber, no marble show: grey ashlar barracks, red-tiled
  roofs, round bronze shields hung on walls (RUST/GOLD), soot-blackened
  forges (GREY/NAVY/RUST), scarlet cloaks against grey stone (RED), olive
  terraces (MOSS/GREEN), iron ore (RUST/NAVY), simple furniture, drill yards
  of packed earth (SAND/BROWN).
- **Ramps:** GREY, RUST, RED, BROWN, SAND, MOSS; bronze RUST/GOLD; FX fire for
  forges and watchfires; FX arcane only for the rare Oronthian Veil-work (the
  city distrusted formal magic until recently; the Academy keeps a small house
  in Tharos).
- Texture ideas: rough ashlar, oak plank, bronze shield boss with lambda-like
  invented emblem (**the Twin Spears** of Oronthos), forge-glow, red wool,
  olive-bark, scorched ravine rock.

### Clothing
Short wool cloaks (RED for Equals on campaign; dark BROWN/GREY for agoge
youths), plain tunics, leather sandals and greaves-straps, no jewellery for
citizens (sumptuary rule; Dwellers may wear it and are mocked for it). Women of
the Equals wear simple robes (SAND/BROWN/NAVY) with their hair bound up; they
own estates, run households and are famously outspoken. Bonded workers wear
undyed SAND/BROWN with a bronze-stitched neck cord.

### Weapons & Armour
Long spear (the chief weapon), large round bronze shield, short thrusting
sword, javelins; full-helm with horsehair crest, bronze cuirass, greaves.
Citizens do not use bows (allied Dweller archers and slingers do). Officers
wear a transverse-crest helm. No firearms.

### NPC Roles
Equal (citizen-soldier), agoge youth, Drill-master, one of the Five Watchers
(overseer), one of the Two Wardens (kings/commanders), White Councillor
(elder), Equal mother or wife, Dweller artisan, Dweller merchant, Bonded farm
worker, iron miner, shield-maker, smith, flute-player (who keeps the phalanx
in step), physician, **Night Watch** scout, Olympic-style contest judge
("**Shield Games**" judge), cook, storyteller, reformist, exile.

### Names
**Given (20):** Kheles, Oron, Tharos, Damos, Pylas, Skirion, Melanthos,
Dorion, Kiras, Alkon; Hekare, Oronia, Tharisa, Damia, Pyla, Kiria, Melantho,
Skiria, Alka, Thera.
**House / family / place (12):** House Khelon, House Alkon, House Thera,
House Skirion, House Dorion, House Kiras, House Oron, House Pylas, Ironback,
the Black Siphon, the Shield Stoa, the Brass Gate.
*Naming note:* people usually go by given name plus house ("Damos of House
Khelon") or patronymic ("Damos, son of Oron"). No real Spartan names.

### Factions & Politics
- **The Two Wardens:** joint war-leaders from two old houses; one leads the
  field, one stays; they quarrel.
- **The Five Watchers:** elected overseers with power even over Wardens;
  guardians of the "old shield".
- **The White Council:** the elders; the court of last appeal.
- **The Assembly of Equals:** votes on war and peace by shout and acclamation.
- **The Dwellers:** free non-citizens; wealthy, useful, resentful; their
  artisans and archers keep the city fed.
- **The Bondsmen:** bound farm workers; outnumber the Equals; every year the
  Watchers declare the **Proclamation**, a ritual warning against plots that
  the Night Watch enforces with real cruelty. This is the city's open wound.
- **The New Measure:** a reform circle (secretly growing) that wants
  citizenship for Dweller veterans and the end of the Proclamation.
- **The Old Shield:** traditionalists; the Watchers' allies.

### Signature Systems
- **Agoge ladder:** staged training (from age seven: running, wrestling,
  spear-drill, cold endurance, stealing without getting caught) as a companion
  and youth-skill system; NPC Equals remember who passed "the Red Field".
- **Shield Games:** competitive phalanx drills, wrestling and spear contests
  at the festival of the same name; unit-cohesion mechanics for companions.
- **Dual kingship & ephorate politics:** twin Wardens and Five Watchers as a
  faction-simulation demo; one can be courted, blackmailed or deposed.
- **The Bondsmen question:** visible tension; plots to revolt, plots to reform,
  and a player choice about whom to believe.
- **Mercenary export:** Oronthian spear-hands abroad (Sestara, Sarvand) bring
  coin and trouble home.

### Story Hooks
- The Proclamation is due at the next Highsun; a Bonded elder asks the player
  to carry word to the New Measure — and a Watcher is already listening.
- A Warden's second son was failed at the Red Field and now drinks in Tharos
  with Night Watch spies; he wants a way back into the city's story.
- A Sarvandi envoy is hiring Oronthian spears for a satrapal war; the
  Watchers will not stop him, the Dwellers will not survive the coin.
- A Sestaran fencing-school recruiter is signing Dweller youths for the
  Sunbowl; the Five Watchers call it "bleeding the city's sinews".
- Among the Bondsmen, a hidden Hearth whispers that the old fire needs no
  masters.

### Connections to Neighbours
- **North across the Meridian Sea:** the **Sestaran Empire** — trade, envy,
  and the memory of the Khelon Pass; Sestaran legions camp at Marvona.
- **East across the Brass Gate:** sea lanes to the Sarvandi satrapies; the
  Sarvandi court has hired Oronthian spears for a century.
- **South:** the Brass Wastes and the Neshari caravan clans come to Tharos to
  trade hides, salt and iron.
- **West:** Dweller traders along the Sestaran coast; a trickle of Oronthian
  exiles and mercenaries all the way to Greyford and Veylcrest.

---

## E. Sarvandi Empire

**Inspiration:** Persian empires (satraps, qanats, caravanserais, gardens,
mounted archers, poetry, tilework); original culture, no real dynasties,
prophets or sacred places. **Position:** the warm south-centre plateau east of
the Crownspine, the eastern shore of the Meridian Sea, and the northern rim of
the Brass Wastes.

### Identity
The Empire of Satrapies: a mosaic of provinces held together by irrigation,
roads, poetry and the long habit of paying taxes on time. The **Padishah** of
the house of **Sarvandi** — whose realm the world shortens to **Sarvand** —
sits in the garden city of **Haravan**; satraps govern
the provinces; the **Saffron Road** carries the empire's wealth and its ideas.
Sarvandi courtesy is famous, Sarvandi feuds are patient, and Sarvandi gardens
are the standard by which every other people judges paradise.

**Values:** hospitality, the given word, refinement, balance, courage in
mounted combat, water.

### Geography & Climate
- **The Zarun valley:** snowmelt river from the Crownspine feeding the
  irrigated heartland; **Haravan** (capital: gardens, cisterns, tile domes,
  the Padishah's palace).
- **Tashkar:** caravan crossroads of the Saffron Road; caravanserais, moneylenders'
  houses, a hundred tongues.
- **Zaringar:** silver-working city of the northern hills.
- **Parvash** and **Dilvara:** river and garden cities of the eastern satrapies.
- **Keshmar:** oasis gateway at the north edge of the Brass Wastes; the desert
  satrapy's seat and the Neshari clans' trading point.
- **Climate:** arid plateau; blazing Embermoon, cold Crownspine winters; rains
  in Thawmoon; autumn saffron bloom; hot winds full of dust; cold clear nights.

### Architecture & Palette Keywords (for pixel artists)
- Mud-brick and fired brick in SAND/ORANGE/RUST, glazed tile domes and arches
  (TEAL + NAVY + GOLD + white), tall wind-towers (badgir-like: call them "**wind
  towers**"), gardens quartered by water channels (TEAL/GREEN), cypress
  (MOSS/GREEN dark), bazaar awnings and carpets (RED/NAVY/GOLD/PURPLE),
  caravanserai courtyards, mirrored pavilions, brass lamps (GOLD/RUST, FX
  fire), Neshari tents (BROWN/SAND).
- **Ramps:** SAND, GOLD, TEAL, NAVY, RED, ORANGE, GREEN, PURPLE, BROWN, RUST;
  FX fire for braziers and hearths; FX arcane for Veil-poet workings (often
  coloured catching the light of lamp-glass).
- Texture ideas: glazed tile star patterns, patterned brick, plaster with
  painted flowers, mosaic mirror-work, carpet motifs, qanat stone rings, palm
  bark, dust-caked mud brick.

### Clothing
Long open coats over tunics, wide trousers, sashes, soft leather boots with
pointed toes, wrapped head-cloths and soft caps, long veils for sun and dust;
silks, brocade and layered colour (TEAL, PURPLE, RED, GOLD thread) for those
who can afford it; plain SAND and BROWN wool for workers; Neshari burnoose-
style wraps and indigo veils for sand-storms. Men and women both wear the
long coat; rank is read from the sash and the rings.

### Weapons & Armour
Curved sabre, composite horse-bow, lance, mace, spear, long dagger; lamellar
and mail, pointed helms with mail aventails, small round shields; cataphract
horses in scale barding (RUST/GOLD). Foot soldiers use spear and large
rectangular shield. No firearms.

### NPC Roles
Padishah, satrap, steward (wazir), Veil-poet, hearth-tender (keeper of the
ceremonial flame), caravan master, camel-driver, guide, qanat-digger, water-
master, gardener, tile-maker, carpet-weaver, silk merchant, money-changer,
astrolabe-maker, astronomer, physician, apothecary, tale-keeper (storyteller),
court musician, gate-keeper, tea-house keeper, Neshari tracker, horse-dealer,
soldier, scribe, tax collector.

### Names
**Given (20):** Farzan, Roshan, Zavan, Aras, Tahir, Jahan, Voshan, Kerman,
Sohran, Kavash; Roshana, Zaria, Farzana, Kavina, Sohra, Tahira, Anvara, Shevra,
Harvina, Zarifa.
**House / family / place (14):** Sarvandi (dynasty), Haravani, Tashkari,
Zaringari, Dilvar, Parvash, Vahran, Zarun, Keshvari, Roshani, Farzani, Sohrani,
the Saffron Road, the Saffron Gates.
*Naming note:* original compounds; no prophets', kings' or real dynasties'
names. Use "of House X" for nobles, "of [city]" for townsfolk.

### Factions & Politics
- **The Padishah (Aras Sarvandi):** young, cultured, overshadowed by his own
  chancellor; writes passable verse and signs what is put before him.
- **The Grand Steward's office:** the bureaucracy that actually runs the
  irrigation, the roads and the taxes.
- **The Satraps:** half hereditary, half appointed; some loyal, some quietly
  withholding revenue, one openly building a private army.
- **The Veil-poets:** scholar-mages who work the Veil through recited verse,
  metre and metaphor; they exchange letters with Veylcrest and regard the
  Academy as clever but tone-deaf. Their verses are the closest thing the
  south has to formal spell-craft.
- **Hearth-tenders:** keepers of the ceremonial flame, a symbol of right order
  and clear sight; respected, poor, watchful. A few have been listening to
  Kindled preaching.
- **Caravan houses:** Tashkar's great trading families; fund roads, bribe
  satraps, and honour each other's letters of credit from Haravan to Lianhai.
- **The Neshari clans:** desert nomads of the Brass Wastes; guides, herders and
  raiders; tribute is paid in salt and never quite enough.
- **The Saffron Gates command:** frontier garrison facing Lanyu.

### Signature Systems
- **The Saffron Road:** caravan simulation — route choice, guides, tolls,
  letters of credit, banditry, weather; the player can guard, guide, rob or
  bankroll caravans.
- **Verse-weaving (Academy link):** Sarvandi magic as composed recitation;
  Veil-poets as M4 spell-teachers in a distinct style; poetry contests as
  social duels.
- **Water law:** qanats, water-masters and canal shares; disputes over water
  are the empire's real politics.
- **Star-tables:** astrolabe and star-chart mini-systems shared with
  Sestaran and Kaweora scholars (contacts on the Saffron Road).

### Story Hooks
- A satrap in Dilvara has stopped sending tax caravans; the Grand Steward
  sends the player as a neutral courier and the satrap offers a better price.
- A Veil-poem has been stolen from the Haravan library; it is not art but a
  sealed sigil, and its last line is missing.
- In Keshmar, the Neshari are withholding guides after a water-master sold
  their well to a caravan house.
- A hearth-tender in Tashkar writes to a Grey Quill about "a cold iron box that
  came from the western marches and sings when the brazier is lit".
- In Zaringar, silver miners strike over lamp-oil rations, and a Quiet Fan
  agent from Lanyu is buying their grievance.

### Connections to Neighbours
- **West across the Meridian Sea:** Sestaran ports and Oronthos; trade in
  grain, silver, mercenaries and poetry.
- **South:** the Brass Wastes and the Neshari clans; deep-desert ruins that
  even the Neshari avoid.
- **East:** the Saffron Gates into Lanyu; silk, porcelain and paper for
  horses, lapis and saffron.
- **North-west:** the Broken Teeth and the Crownspine; the Academy's Grey
  Quills pass through Tashkar on their way south.
- **North-east:** the steppe fringe of the Collective State; horse-trading and
  border raids.

---

## F. Lanyu Empire

**Inspiration:** Chinese empires (civil examinations, canal and river economy,
guilds, silk, porcelain, calligraphy, imperial bureaucracy); original culture,
no real dynasties, places or figures. **Position:** the east-central river
valleys, from the eastern slopes of the Crownspine to the Dawn Sea and the
Jade Strait.

### Identity
The oldest continuous state in Vaelmoor: a scholar-empire of the **Azure
River**, ruled by the house of **Zhaolin** through a hierarchy of province,
prefecture and county staffed by examination. Emperors rise and fall; the
bureaucracy endures; the river is the real sovereign. Lanyu is rich, refined,
immensely self-assured and convinced that it invented everything worth having.

**Values:** learning, filial duty, harmony through right order, craft, face.

### Geography & Climate
- **The Azure River** ("the Long Serpent"): rises on the eastern Crownspine,
  flows east through rice plains and lakes to the Dawn Sea.
- **Zifeng:** the imperial capital on the Azure River: palace walls (RED/GOLD),
  grey-tiled halls, canals, examination compounds, lantern districts.
- **Jinxi:** brocade and silk city upstream; looms, dye-houses, guild halls.
- **Shuiguan:** canal-gate town on the **Long Canal**, which links the Azure
  River to the southern coast.
- **Lianhai:** great port on the southern shore; foreign quarter (Sarvandi,
  Tsukimori and a handful of Western and Kaweora traders).
- **Guanbei:** cold northern garrison town facing the Collective State.
- **Physical features:** Mirror Lake, the Bamboo Sea, the terraced hills of the
  Azure Valley, the **Saffron Gates** pass in the west, the **Jade Strait** east.
- **Climate:** wet monsoon; humid Embermoon, plum rains in Greening, typhoon
  coast in Leafall, mild dry winters.

### Architecture & Palette Keywords (for pixel artists)
- Sweeping dark tile roofs with upturned eaves (NAVY/GREY), vermilion timber
  halls and pillars (RED), gold roof finials (GOLD), whitewashed courtyard
  houses with grey caps, glazed "river-tower" pagodas (GREY/NAVY/GOLD), moon
  gates, lattice screens, ink-wash stone (GREY), bamboo (GREEN/MOSS), ponds and
  canals (TEAL), blue-and-white porcelain (SKY/NAVY/SAND), silk (RED/GOLD/SKY),
  paper lanterns (SAND + FX fire).
- **Ramps:** RED, GOLD, NAVY, SKY, TEAL, GREEN, GREY, SAND, BROWN; PURPLE for
  the imperial house; FX fire for lanterns, incense, forges; FX arcane for
  seal-scholar workings (drawn in cinnabar-red ink, glowing arcane).
- Texture ideas: grey roof tile ribs, red lacquer with gold studs, lattice
  window grids, whitewashed brick, carved stone railings, bamboo, blue-and-
  white porcelain shards, ink-stained paper, wet rice terraces.

### Clothing
Cross-collared long robes with wide sleeves (SAND, NAVY, GREEN, RED), silk
brocade with rank squares for officials (birds for scholars, beasts for
generals), sashes and jade-like ornaments, cloth shoes, straw or bamboo
sandals, conical bamboo rain hats, quilted winter coats, hair bound up with
pins; working dress in short jackets and trousers.

### Weapons & Armour
Straight double-edged sword, single-edged sabre, spear, halberd, glaive,
composite bow, crossbow (including a repeating magazine type), sling;
lacquered lamellar armour in RED/NAVY/BROWN, rattan helmets and breastplates,
round and rectangular shields. No firearms or gunpowder weapons.

### NPC Roles
Emperor or empress, chancellor, provincial magistrate, county officer,
examination candidate, examiner, scribe, seal-scholar (Academy-linked),
general, garrison soldier, canal-boat captain, silk weaver, merchant-guild
head, tea-house keeper, apothecary, physician, herbalist, court physician,
potter, salt official, lantern-maker, kite-maker, opera-troupe player,
ancestor-keeper, storyteller, farmer, fisher, bandit, Quiet Fan agent.

### Names
**Given (18):** Lian, Yun, Mei, Xue, Lan, Qiu, Zhen, Ming, Hao, Bo, Jian, Rui,
Yan, Fen, Ting, Wen, Zhe, Su.
**Family / house (14):** Zhaolin (imperial house), Bai, Duan, Fang, Han, Jin,
Lin, Luo, Ning, Pei, Shen, Song, Wei, Xia.
**Places (12):** Zifeng, Lianhai, Jinxi, Shuiguan, Guanbei, the Azure River, the
Long Canal, Mirror Lake, the Bamboo Sea, the Saffron Gates, the Jade Strait,
the Azure Valley.
*Naming note:* family name first in formal speech ("Bai Yun"), given name
first in the King's Tongue ("Yun Bai"). Officials are titled by post ("Magistrate
Bai", "Chancellor Shen").

### Factions & Politics
- **The Imperial Court (Emperor Zhaolin Wen and the Empress):** the emperor is
  studious and indecisive; the empress and the chancellor govern in practice.
- **The Exam Hall:** scholar-officials who rose by examination; believe in
  merit, procedure and their own rectitude.
- **The Old Houses:** hereditary nobles who still hold the best posts and
  resent examination upstarts.
- **The Guilds (Jinxi silk, Lianhai shipping, Shuiguan canal):** money,
  private guards and flexible loyalty.
- **The Salt Office:** controls a vast revenue and is rotten to the ledger.
- **The Seal-Scholars:** keepers of Lanyu's sigil-script magic; correspond with
  Veylcrest in a tone of polite superiority; disagree among themselves about
  whether the Academy's "open teaching" is dangerous.
- **The Quiet Fan:** a secret fraternity of failed candidates, small officials,
  smugglers and a few honest men; part mutual aid society, part conspiracy.
- **The Western Command (Guanbei):** bored border garrison facing the
  Collective State.

### Signature Systems
- **Examinations:** a study-and-exam progression (three tiers: county,
  prefecture, palace) with study, patronage, luck and essay-choice mini-events;
  a career ladder of posts and reputations. Doubles as a template for the
  Academy's own exams.
- **Seal-script (Academy link):** Lanyu's signed-seal magic; spells prepared in
  advance as written seals that release when broken. Exchanged with Veylcrest
  over polite protest.
- **Canal and guild trade:** commodity flow (silk, porcelain, salt, grain) and
  guild contracts; river piracy and toll fraud.
- **Ancestor rites:** household shrines and festival days; family reputation
  across generations.

### Story Hooks
- A county candidate fails his third examination and is recruited by the Quiet
  Fan to carry a message into the palace; the message is a seal that should
  not exist.
- The Salt Office's ledger shows a Lianhai guild paying a debt in "cold iron
  marks" to a Tashkar house — with a seal from the Marches.
- A seal-scholar is smuggling a singing iron box upriver to Zifeng, and the
  Seal-Scholars' council wants it stopped before the Court sees it.
- A Lianhai shipowner finances a voyage to the Kaweora Isles; her Kaweora
  navigator has her own commission from home.
- At Guanbei, a Collective State river council diverts water from a shared
  ford; a magistrate wants it settled by law, the garrison wants it settled by
  fire.

### Connections to Neighbours
- **East across the Jade Strait:** the Tsukimori Shogunate — trade, shared
  writing, and a long condescension that the Shogunate cheerfully returns.
- **South:** Lianhai's fleets and the Saffron Road east end; sea routes to
  Sarvandi ports; foreign traders in the Lianhai quarter.
- **West:** the Saffron Gates and the Crownspine; Sarvandi caravans.
- **North:** the Collective State along the northern rivers; fur, timber and
  water disputes.
- **North-west highlands:** Academy scholars come down from the passes for
  paper, ink and arguments.

---

## G. Northern Clans

**Inspiration:** Viking/Norse frontier culture, expanding the parent project's
Northern Clans (original, respectful, not caricature). **Position:** the
north-west of Vaelmoor — the **Rimefjords**, the **Northreach** fells and the
**Longwood** — with the **Pinewatch** clans holding the border beside the
Western Kingdom's Greyford Marches.

### Identity
Kinship first, then reputation, then everything else. The Clans are seafarers,
hunters, traders, shipwrights and hard-headed freeholders scattered through
fjord steadings and fell-side halls. Their law is spoken at the **Long Moot**;
their wealth is silver arm-rings, good iron and a name that outlives them. They
are not savages at the edge of the map: they are the map's other half, and they
remember when the Western Kingdom paid them tribute.

**Values (canon):** kinship, honour, endurance, reputation.

### Geography & Climate
- **The Rimefjords:** west-coast fjords, fishing steadings, tarred boat-houses,
  the sea-road.
- **The Northreach:** fells, heather moors, sheep and cattle, stone-and-turf
  halls; **Heartholm**, the neutral stead where the Long Moot meets each
  Midsummer.
- **The Longwood:** the great pine forest reaching east to the Crownspine;
  hunting runs, charcoal camps, timber floated south by river.
- **Clan seats (examples):** Skarnfell (Skarn), Ormstrand (Orm), Dagnystead
  (Dagny), Ravnsey (Ravn), Halvard's Howe (Halvard), Vinterness (Vinter).
- **Border with the Western Kingdom:** **Pinewatch Camp** (canon clan
  encampment and trading post; Pinewatch Clan Council), **Frostmere Ridge**
  (snowy pass), the headwaters of the **Greywater**.
- **Climate:** long dark winters (the **Winter Fires** — aurora — across the
  sky), short fierce summers, sea fog, northern gales; snow on the fells from
  Leafall to Thawmoon.

### Architecture & Palette Keywords (for pixel artists)
- Timber halls with carved doorposts and shingled roofs (BROWN, NAVY, GREY),
  turf roofs over longhouses (MOSS/GREEN over BROWN), tarred boats and
  boat-houses by the water (BROWN/NAVY), hide tents at Pinewatch (SAND/BROWN),
  shields hung on gables (RED/NAVY/GOLD/RUST), carved clan-marks painted RED
  and SAND, iron-bound chests (GREY/RUST), bone and bronze brooches (GOLD/RUST),
  forge glow (FX fire), smoke, sea-fret (GREY/TEAL), snow and pack-ice
  (NAVY/SKY/GREY).
- **Ramps:** BROWN, NAVY, GREY, MOSS/GREEN, SAND, RED, TEAL, GOLD/RUST; FX
  fire for hearths, forges and torches; the aurora ("Winter Fires") uses
  GREY/TEAL/SKY high shades, never fullbright.
- Texture ideas: dark tarred planks, carved timber with interlace knotwork,
  hanging shields, stretched hide, turf-and-stone wall, pine bark, wet sea
  rock, woolen wall-hangings.

### Clothing
Furs (BROWN, SAND, GREY), woven tunics (RED, NAVY, MOSS) belted with leather,
wool cloaks pinned with bone or bronze brooches, leg-wraps, leather boots,
hoods and fur caps, silver arm-rings for the successful; long gowns and
apron-dresses with a ring of keys for free women; skin aprons and bracers for
smiths; undyed wool and soot for charcoal-burners.

### Weapons & Armour
Bearded axe (canon), hand axe, round shield (canon), seax (canon), hunting bow
(canon), spear, javelin; mail shirt, leather and hide, banded helm or leather
cap; no plate. Ship crews carry hooks, oars and boarding axes.

### NPC Roles
Clan chieftain, clan retainer (canon background), clan envoy (Hrold Fenrick),
hunter/tracker (Ylva Storm-Eye), sailor (canon background), shipwright,
boat-builder, smith, word-smith (lore-keeper and poet), law-speaker, herb-wife
(healer), trader, ferryman, fisher, charcoal-burner, shield-woman, Moot-warden,
outlaw/ranker (clanless), mark-carver.

### Names
**Given (20):** Hrold, Ylva (canon), Halvard, Skarli, Torger, Brynja, Dagny,
Runa, Ingmar, Solveig, Havard, Torgrim, Signe, Gudrun, Orrin, Sigrun, Kalf,
Revna, Halla, Trygg.
**Clan / family (12):** Fenrick (canon), Skarn, Orm, Ravn, Halvard, Dagny,
Torger, Solva, Kalf, Vinter; plus bynames such as Storm-Eye (canon) and
Wolf-Hand.
**Places (12):** Heartholm, Skarnfell, Ormstrand, Dagnystead, Ravnsey,
Vinterness, the Northreach, the Rimefjords, the Longwood, Pinewatch,
Frostmere Ridge, the Greywater headwaters.
*Naming note:* Northerners go by given name and clan ("Hrold of the Fenrick")
or by a deed-byname ("Ylva Storm-Eye"); outsiders write "Hrold Fenrick". No
real Norse gods' or legendary heroes' names.

### Factions & Politics
- **The Long Moot:** annual all-clan assembly at Heartholm; makes law, settles
  blood-feuds by compensation, declares outlawry and war. Every free householder
  may speak (and does).
- **The Pinewatch Clan Council (canon, `FAC_PINEWATCH_CLAN`):** the Marches
  clans' standing council, led by Fenrick; Hrold Fenrick is its envoy to
  Greyford, proud, honourable, impatient.
- **Word-smiths and law-speakers:** the memory and courts of the Clans; their
  words can make or break a chieftain.
- **Ship-lords:** sea-trading clans of the Rimefjords, rich on fish, timber,
  amber and the western routes.
- **The Young Axes:** young retainers who think the truce with the Westerners
  is cowardice and the Long Moot is a talking-shop.
- **Outlaws (rankers):** clanless men; some drift to the Mire Hollow Band.
- **The Kindled at the Moot:** rare wandering preachers who speak of a fire
  that needs no wood, and find listeners in the winter-poor.

### Signature Systems
- **The Long Moot:** clan law and feud mechanics; compensation, outlawry,
  honour-price; player can speak, plead or challenge.
- **Deed-bynames:** clan reputation ladder; heroic or shameful acts earn
  bynames that NPCs use.
- **River and sea voyaging:** longships and riverboats; raids, trade voyages
  and the western sea-route (ties to Kaweora contact).
- **Hospitality and gift-debt:** guest-right rules; breaking them is a serious
  crime with ripple effects in clan dialogue.

### Story Hooks
- A hunter of Skarn is found dead on Fenrick land; the feud is one insult from
  war, and the signs point to a third hand.
- A ship-lord returns from the western sea with a Kaweora navigator aboard and
  half his crew speaking of a sea-route no one has sailed before.
- A word-smith at Pinewatch says the Frostmere tracks were made by Western
  boots, not clan ones; the Young Axes call him a liar.
- The Young Axes plan a raid "to remind Greyford of the old tribute"; Hrold
  needs a witness who can stop it without dishonouring the clan.
- At the Long Moot, a Kindled preacher heals a sick child in front of the
  assembly and asks only for a hearing.

### Connections to Neighbours
- **South:** the Western Kingdom across Frostmere Ridge and the Greywater;
  trade at Pinewatch, the Old North Road, the truce (M2's Broken Truce).
- **West:** the Rimefjords and the Sunset Sea; longships ride the coast south
  toward Sestara and west toward the Stepping Stones.
- **East:** the Longwood and the northern Crownspine; trails to the Collective
  State's fur towns and the Academy's Harrow Pass.
- **North:** the Frozen North; reindeer herders and the "white nomads" of
  rumour.

---

## H. Northern Eastern Collective State

**Inspiration:** pre-industrial free-town leagues and village assemblies of the
north (Slavic and Finno-Ugric flavoured, original culture). **Strict rule:**
pre-industrial fantasy only — no modern technology, no firearms, no machinery,
no 20th-century terminology or institutions (see world-bible Section 13).
**Position:** the north-east of Vaelmoor: the Kolva and Zolva river basins, the
Thousand Lakes, the taiga and the northern steppe edge.

### Identity
Formally **The Northern Eastern Collective State**; everyone calls it **the
Collective**. A federation of some forty free towns and their village
communes, stretching from the lake country to the northern steppe. No prince,
no king: each town sends delegates to the **Grand Assembly** at **Tverd**,
which chooses a **Speaker** for one year and, in war, a **Fieldwarden**. The
Collective's pride is its **book-houses** (every town teaches its children to
read), its communal **granaries** and its **Free Host** of citizen militia. Its
weakness is that forty towns can argue for a season and decide nothing while
the snow comes.

**Values:** the common weal, self-rule, literacy, plain dealing, endurance.

### Geography & Climate
- **Tverd:** the Assembly town on the Kolva; timber hall with the tally-bell,
  the Granary Row, the School Green.
- **Ozerin:** lake town among the **Thousand Lakes**; fishing fleets, bath-
  houses, boat-builders.
- **Lysva:** iron town on the Zolva; bog-iron bloomeries, forges, smiths.
- **Morozh:** northernmost town; furs, salt fish, sled-roads in winter.
- **Kolod:** well-town at the steppe edge; horse fair and herders' market.
- **Zarech:** river-port facing Lanyu's northern rivers; customs house and
  ferry.
- **Wilds:** the **Grey Fens** (peat bog, wild fowl, will-o'-wisps), the
  taiga (pine, fir, birch), the **Northern Steppe** (herders, horse-riders),
  the **North Road** to Veylcrest with its wardens' wayhouses.
- **Climate:** long snowy winters (sleds and snow-bridges), short hot summers
  full of mosquitoes and honey, mud in Thawmoon and Leafall, the Winter Fires
  overhead.

### Architecture & Palette Keywords (for pixel artists)
- Log walls and stockades (BROWN, weathered GREY), steep shingle roofs, carved
  window frames and shutters painted TEAL, RED and GREEN (a distinctive local
  signature), assembly halls with a small bell-cote, raised log granaries
  (SAND/BROWN), bath-houses with steam, wooden bridges and causeways over bog
  and ice, watchtowers, tally-boards with notches, wood smoke (GREY), forge
  glow (FX fire), snow (SKY/SAND/GREY), birch trunks (SAND/GREY), rye fields
  (GOLD/GREEN).
- **Ramps:** BROWN, GREY, GREEN/MOSS, SAND, NAVY/SKY, TEAL, RED, GOLD (grain,
  brass bells, honey), FX fire for forges, bath-houses and watchfires.
- Texture ideas: weathered log ends, painted shutter slats (teal/red), carved
  lintels with sun-wheel and tree motifs, straw-thatched granary roofs, ice-
  cracked river, felt wall-hangings with stitched patterns, bog-oak.

### Clothing
Linen shirts and blouses with embroidered collars and cuffs (RED and TEAL
thread on SAND), belted tunics and pinafore dresses, felt caps and fur hats,
sheepskin coats (SAND/BROWN/GREY), felt boots and soft leather boots, woven
sashes, headscarves for married women, long braids; militia wear quilted
coats, iron-plated felt caps, and carry tall wooden shields painted with
their town's mark.

### Weapons & Armour
Spear, axe, bow, sling, war-scythe (scythe blade set straight on a pole),
short sword for officers; quilted coats, leather, scale caps, tall wooden
shields, round shields. No crossbows of the southern pattern? — simple
crossbows exist among hunters. No firearms. Herders of the steppe edge use
short composite bows from horseback.

### NPC Roles
Speaker of the Assembly, town elder, council scribe, book-house keeper
(teacher), tally-keeper, granary keeper, militia captain, Fieldwarden, smith,
bog-iron digger, forester, hunter, trapper, beekeeper, river boatman, ferry-
warden, bridge-warden, salt-fish curer, bath-house keeper, herb-wife, midwife,
wandering tinker, herder, miller, potter, carpenter, envoy (to Veylcrest or
Lanyu).

### Names
**Given (20):** Dobrin, Miron, Radan, Vlas, Svetan, Lubin, Ostromir, Gostim,
Zorin, Yasen; Radmila, Zorina, Dobrina, Lyubina, Mirna, Veselina, Snezhana,
Tikhana, Yasna, Vlasta.
**Family / town / commune (14):** Tverd, Ozerin, Lysva, Morozh, Kolod, Zarech;
families Vlasov, Radanov, Mironov, Dubin, Kamen, Medov, Berezov, Snegov.
**Places (10):** the Kolva, the Zolva, the Thousand Lakes, the Grey Fens, the
Northern Steppe, the North Road, the Long Ford, Tally Row (Tverd), School
Green (Tverd), the Granary Row.
*Naming note:* townsfolk use given name plus town ("Miron of Lysva") or family
name ("Miron Radanov"); delegates are "Delegate [name] of [town]". No real
Slavic deities, rulers or modern political words.

### Factions & Politics
- **The Grand Assembly:** delegates of forty towns; decides by spoken
  argument and tally; slow, noisy, stubbornly fair.
- **The Speaker:** chosen for one year; carries the tally-bell, sets the
  agenda, has no sword.
- **The Fieldwarden:** chosen only in war; commands the Free Host; answerable
  to the Assembly after.
- **Book-house keepers:** literate, respected, opinionated; many learned
  letters from Grey Quills.
- **The Broadening:** reformers who want the landless, herders and labourers
  represented and book-houses opened to all; regarded as dangerous dreamers
  by some, as the future by others.
- **Hearth-and-Field:** traditionalists; each town sovereign in local matters,
  wary of Tverd's growing reach and of foreign ways.
- **North Road wardens:** keep the wayhouses and the pass to Veylcrest; proud
  of the Academy link, suspicious of pilgrim strangers.
- **The Free Host:** citizen militia; brave, badly drilled, and knows it.

### Signature Systems
- **The Grand Assembly:** consensus-politics system — petitions, speeches,
  delegates' moods, tally-bells; the player can address the Assembly, serve as
  a delegate's aide or petition for a town.
- **Granary and tally:** communal stores and notched-stick accounts; famine
  relief, debt and levy simulations; "a town's word is its tally".
- **Book-houses:** public literacy; any townsperson may learn letters; skills
  training and scholarship leads to the Academy.
- **The Free Host:** militia muster and town-by-town contributions.

### Story Hooks
- A town refuses the Assembly's grain levy: its own granary is short because
  Lanyu fishers diverted the shared ford at the Long Ford.
- A Broadening candidate for Speaker is touring the lake towns; Hearth-and-
  Field elders try to bar her from their halls.
- In Morozh, a grieving village shelters a Kindled preacher who healed the
  sick during the winter; the North Road wardens want him taken for questioning.
- A Fieldwarden finds "cold-marks" cut into wayhouse doors along the North
  Road — Kindled signs pointing toward Veylcrest.
- A steppe herding camp raids a Collective horse fair over a well dispute;
  Kolod wants war, Tverd wants a parley.

### Connections to Neighbours
- **South-west:** the Crownspine and the North Road to the Academy; the
  Collective's scholars are the Academy's most numerous foreign students.
- **South:** the Lanyu Empire along the northern rivers; water rights, timber
  and watched borders.
- **East:** the fur coast facing Tsukimori's Kazahane; salmon, furs and seal-
  oil for rice and iron.
- **North:** the Frozen North and the Northern Steppe herders.
- **West:** northern Crownspine passes to the Longwood and the Northern Clans.

---

## I. Kaweora Isles (Polynesian Island Civilisations)

**Inspiration:** Samoan and Maori voyaging cultures, honoured with care and
kept distinct. **Strict rule:** the Isles are **two cultural families**, not one
blend — **Tawenga** (Maori-inspired) in the north and **Savaelu** (Samoan-
inspired) in the south — linked by a shared voyaging civilisation. All
player-facing terms are invented (see glossary below and world-bible Section
13). **Position:** an archipelago of some thirty islands far out in the Sunset
Sea, west of Vaelmoor, reached by the Stepping Stones atolls.

### Identity
The Kaweora are the greatest seafarers in the known world. Their double-hulled
voyaging canoes cross open ocean by star-path, swell, wind, bird and cloud,
carrying people, mats, news and marriage between islands a week's sail apart.
They are gardeners, carvers, weavers, poets and negotiators; they are not
overawed by mainland empires, and mainland empires have learned to bring gifts
to **Tavailoa** harbour.

- **Tawenga (north):** fortified hill villages (**tawhiu**), carved meeting
  houses (**taurare**), canoe yards, lineage pride, tattoo marks (**hiri**)
  recording descent and deed; elders of the carved house speak for the village.
- **Savaelu (south):** lagoon islands of open meeting houses (**taualoa**) on
  the village green, titled elders (**uloa**) whose titles are granted (and can
  be withheld) by the extended family (**elu**), ceremonial fine mats as
  wealth, tattoo marks (**tavau**) for title and service.
- **Shared:** the **Star Ladder** (wayfinding knowledge), the **tavaka**
  voyaging canoe, the **Cup of Words** (**roau**) ceremony and the triennial
  **Gathering of Hulls** at Havengi.

**Values:** hospitality, courage at sea, generosity, lineage and
responsibility, skill, keeping one's word.

### Geography & Climate
- **Tawenga Isles:** **Rautara** (largest; the stone **star circle**, great
  canoe yards, the carved house of Taurare-nui; the volcanic cone **Kaahi**,
  "the Firecap"); **Kawemaro** (timber and lagoon fisheries); **Tauwhiri** (bird
  cliffs, featherwork, strong winds).
- **Savaelu Isles:** **Tavailoa** (wide lagoon, the harbour where mainland
  ships anchor, meeting green of the great taualoa); **Nuvalu** (taro and sweet
  potato gardens); **Sanaele** (fine-mat weavers); **Lautolu** (deep-sea
  fishing fleet, star-circle of the south).
- **The Stepping Stones:** low atolls between the Isles and the mainland —
  **Havengi** (the neutral isle of the Gathering), **Motukairo** (turtle
  beaches, rain-water cisterns), **Vaheoro** (the last landfall before the
  mainland), **Kaehoro** (twin palm islets).
- **Climate:** warm all year; the trade-wind season (voyaging time) and the
  hot **still season** when canoes are built and repaired; great storms at the
  change of seasons; rain on the volcanic isles, drought on the atolls.

### Architecture & Palette Keywords (for pixel artists)
- Open-sided houses on stone platforms under steep thatched roofs (SAND thatch,
  BROWN posts), carved meeting houses with painted gable boards (RED, GOLD,
  SAND, NAVY interlace and ancestor figures), terraced hill forts with palisades
  (MOSS/GREEN/GREY), stone fish-ponds (GREY/TEAL), long thatched canoe sheds,
  the great **tavaka** hulls (BROWN/NAVY, SAND/RED crab-claw sails), woven mats
  patterned in RED/GREEN/SAND, shell and bone ornaments (SAND/GOLD), lagoon
  water (TEAL/SKY), coral sand (SAND), feather cloaks (RED/BROWN/GOLD),
  volcanic rock (GREY/NAVY), palm and taro green (GREEN/MOSS), sunset
  (ORANGE/RED/PURPLE), torches and earth-oven embers (FX fire).
- **Ramps:** TEAL, SKY, SAND, GREEN, MOSS, BROWN, RED, GOLD, ORANGE, NAVY,
  GREY, PURPLE; FX fire for torches, ovens and ceremony fires.
- Texture ideas: thatch, palm-trunk posts, carved red-and-gold interlace
  panels, woven mat patterns, coral stone, wet black volcanic rock, bark
  cloth with geometric print, crab-claw sail weave, fish-scale reef water.

### Clothing
Beaten bark cloth wraps and kilts (SAND with RED/NAVY stamped patterns), woven
fibre mats and waist mats, fine mats with RED/GREEN borders (ceremonial wealth,
worn or gifted), feather cloaks for high rank (Tawenga), shell necklaces and
bone or ivory pendants, woven head-wreaths and feather plumes, fibre sandals,
light rain capes for sailors. Skin is marked by **hiri** (Tawenga) or **tavau**
(Savaelu) at life stages; tattoos are identity and history, never fancy dress.

### Weapons & Armour
Tawenga: long staff-club (two-handed, spear-like), short hand-club of stonewood
or whalebone, spear, shark-tooth knife, sometimes bow. Savaelu: spear, club,
sling, shark-tooth sword-of-splinters; war canoes carry crews of spearmen.
Protection is light: thick woven fibre breast-mats for ceremony and war,
no metal armour. Trade iron now reaches the harbours, and a few voyagers carry
mainland blades as marks of status, not as army kit. No firearms.

### NPC Roles
Tarahau (wayfinder), steersman, sail-master, tavaka builder, canoe carver,
taurare elder, speaker of the taualoa, uloa (titled elder), elu head, hiri-maker
or tavau-maker (tattoo artists), fine-mat weaver, bark-cloth maker, fish-pond
keeper, taro gardener, sweet-potato grower, fisherman, reef-guide, bird-catcher
and feather-worker, shell-worker, stone-worker, cup-keeper (roau ceremony),
storyteller, chant-keeper, harbour interpreter (Tavailoa), trader, warrior,
village teacher, young hothead, returned voyager.

### Names
**Tawenga given (12):** Kahura, Tawhio, Rewai, Tamaku, Tuwira, Mahora, Karuai
(male); Hineko, Rauwehi, Tamaira, Kehiwe, Marotau (female).
**Savaelu given (12):** Lauvea, Tavalu, Nofoa, Saele, Malue, Tualea, Faleu,
Vaiole (male); Avele, Naupo, Tevale, Oleva (female).
**Lineages, titles and places (14):** Line of Kahura, Line of Rewai, the
Taurare, the Tawhiu, the Kaahi, Elu Lauvea, Elu Tavalu, Elu Saele, Elu Malue,
Elu Avele; Rautara, Kawemaro, Tauwhiri, Tavailoa (and see place list: Nuvalu,
Sanaele, Lautolu, Havengi, Motukairo, Vaheoro, Kaehoro).
*Naming note:* people are "X of Rautara" or "X of the Line of Kahura"
(Tawenga); "X, of Elu Saele" or "X, holder of the uloa title of Tavailoa"
(Savaelu). No real iwi, hapu, ancestors, islands or sacred names.

### Glossary of In-World Terms (use these, not real-language terms)
| Term | Meaning |
|---|---|
| **Kaweora** | The Isles and their peoples |
| **Tawenga / Savaelu** | Northern (Maori-inspired) / southern (Samoan-inspired) cultural families |
| **tawhiu** | Tawenga fortified hill village |
| **taurare** | Tawenga carved meeting house (the ancestor figures on it are named and honoured) |
| **taualoa** | Savaelu open meeting house and village green |
| **elu** | Savaelu extended family holding land and titles in common |
| **uloa** | Savaelu titled elder; a title granted or withheld by the elu |
| **hiri / tavau** | Tawenga / Savaelu tattoo traditions, received at life stages and for deeds or titles |
| **tavaka** | Double-hulled ocean voyaging canoe, built by the whole community |
| **korai** | Coastal fishing outrigger canoe |
| **roau** | Mild peppery shared-cup drink; the **Cup of Words** ceremony of welcome and agreement |
| **tarahau** | Wayfinder; trained from youth, keeper of the Star Ladder |
| **Star Ladder** | The body of wayfinding knowledge: stars, swell, winds, currents, birds, clouds; taught by chant and star circle |
| **star circle** | Ring of stones on a beach where tarahau teach star positions |
| **Gathering of Hulls** | Triennial assembly at Havengi of voyaging lineages and island delegates |

### Factions & Politics
- **The Gathering of Hulls:** triennial assembly at neutral Havengi; sets
  voyaging charters, hears disputes between islands, honours those lost at sea,
  and agrees what mainlanders may and may not do at Tavailoa.
- **Tawenga carved-house councils:** elders of each taurare; lineage pride,
  canoe-yard interests, strong sense of what is owed to ancestors.
- **Savaelu elu and uloa titles:** family-based politics; title ceremonies,
  gift exchange, fine-mat wealth; rivalry between elu over who holds the
  speaking title of Tavailoa.
- **The Star Path lineages:** tarahau families and tavaka owners; the
  professional guild of voyaging; they decide routes and train crews.
- **Tavailoa Harbour circle:** Kaweora traders and interpreters who deal with
  Seamark, Vessara and Lanyu ships; worldly, multilingual, suspected by
  traditionalists of selling the Star Path.
- **The Young Hulls:** young voyagers and carvers who want more mainland
  contact, new routes and new goods; a check on the elders, not a rebellion.
- **Mainland interests at Tavailoa:** Western and Sestaran merchants want
  exclusive charters; some would like the Tarahau "licensed". The Kaweora play
  them off against each other with great skill.

### Signature Systems (Voyaging — M4 flagship)
- **Wayfinding (Star Ladder):** the player or NPC navigator reads night sky,
  swell direction, wind shifts, bird flights and cloud over islands; represented
  as a chart-less navigation system: the right readings keep you on course, the
  wrong ones lose days. Taught at star circles; memorised as chant-lists.
- **Tavaka voyaging:** build/refit canoes (carving, lashing, sail-weaving,
  provisioning with dried fish, fermented breadfruit and water gourds); crew
  roles (tarahau, steersman, sail-master, bailers, chant-keeper); weather
  windows and storm risk; landfall signs; ceremonies before and after a voyage.
- **Routes:** Rautara ↔ Tavailoa ↔ Havengi ↔ the Stepping Stones ↔ the
  mainland (Seamark in the Western Kingdom, Vessara in the Sestaran Empire, and
  for the daring, the long southern crossing toward Sarvand).
- **Gathering of Hulls:** triennial political and ceremonial gathering;
  decisions shape which mainland ships are welcome.
- **Gift and fine-mat economy:** fine mats, bark cloth, featherwork and roau
  cups as social currency alongside coin at Tavailoa harbour.
- **Hiri / tavau:** tattoo records (deeds, titles, voyages) visible to NPCs;
  social recognition system.

### Story Hooks
- A young tarahau wants the Gathering's leave to open a regular route to
  Seamark; an elder argues the mainlanders bring nothing but sickness and
  arrogance, and one of them is already here, asking for charts.
- The great tavaka on the stocks at Rautara needs one more tall timber from
  Kawemaro; the Kawemaro elders want a marriage alliance first.
- A Savaelu uloa title is due to be conferred; the elu is split between a
  daughter who has sailed as tarahau and a cousin who has stayed home.
- A Tawenga carver cuts a gable figure he has not been given leave to cut; the
  lineage is deeply offended and the village is split.
- A mainland scholar at Tavailoa turns out to be a Grey Quill of the Academy's
  Sight discipline, genuinely respectful and genuinely after the Star Path's
  star-lists; the harbour circle must decide whether to trade knowledge.
- A storm-blown crew returns after a year with a story of a grey shore under
  a red sky, far to the north-east, where the ground was warm like an oven.

### Connections to Neighbours
- **East across the Sunset Sea:** the Stepping Stones (Havengi, Motukairo,
  Vaheoro, Kaehoro) and then the mainland — **Seamark** (Western Kingdom) and
  **Vessara** (Sestaran Empire) are the chief trade harbours; the route to
  Sarvandi and Lanyu ports is long and rare.
- **The Academy:** Sight scholars exchange star-lists with tarahau; a handful
  of Kaweora students have studied at Veylcrest, and the tarahau are polite
  about the Academy's astronomy and unimpressed by its sailing.
- **The Brighter Edge:** the Kaweora are expanding: more canoes, more routes,
  more mainland contracts — the player's first sight of the Isles is usually
  a harbour argument about exactly that.

---

## Appendix 1 — Art & Content Quick Reference (all nine, plus the Marches)

Ramps are `src/engine/video/palette.ts` names. "FX fire/arcane" = fullbright
240–247 / 248–255 only. Enemy seeds are starting points for M4 content (8+
enemies and 2 bosses per region), consistent with each culture's technology.

| Region | Palette ramps (dominant → accents) | Architecture read at a glance | Enemy seeds (non-human / human) |
|---|---|---|---|
| **Greyford Marches** | GREY, BROWN, GREEN/MOSS, NAVY, SAND → GOLD, RED; FX fire | Stone keep & bridge, thatch & timber, crypt ashlar, barrow hills | Ghoul, Skeleton Warrior, Crypt Spider, Ash Cultist, Ashen Warden (M1 canon); M2: bandits, deserters, wolves, smugglers |
| **A. Tsukimori** | NAVY, GREY, SAND, RED, GOLD, BROWN, MOSS → PURPLE, SKY; FX fire/arcane | Curved dark tile roofs, white plaster, vermilion gates, stone lanterns, castle keeps | Paper-charm revenants, reed-cloaked bog spirits, ronin duellists, Kagarishi rogue sigil-keepers; boss: a sealed sigil-demon |
| **B. Western Kingdom** | GREY, BROWN, GREEN, MOSS, SAND, NAVY → GOLD, RED; FX fire | Stone keeps, timber-and-thatch, shrine chapels with dawn-wheels, palisades | Barrow wights, highway bandits, deserters, corpse-crows, hedge-cursed beasts; boss: a risen March Lord |
| **C. Sestaran Empire** | SAND, GREY, RUST, ORANGE, RED, GOLD, PURPLE, GREEN, NAVY → FX fire | Marble colonnades, terracotta roofs, arenas, aqueducts, mosaics | Arena beasts (great boar, sand-lion), rogue gladiators, catacomb husks, sun-mad cultists; boss: a champion turned beast-fighter's nightmare |
| **D. Oronthos** | GREY, RUST, RED, BROWN, SAND, MOSS → GOLD/RUST bronze; FX fire | Plain grey barracks, red tile, bronze shields on walls, forges, ravine forts | Ironback wolves, deserters of the Night Watch, pit beasts, bronze-clad oath-breakers; boss: a dishonoured Warden's revenant |
| **E. Sarvandi Empire** | SAND, GOLD, TEAL, NAVY, RED, ORANGE, GREEN, PURPLE → FX fire/arcane | Glazed tile domes, wind towers, garden channels, caravanserais, carpets | Sand-wraiths, qanat-crawlers, animated clay guardians, Neshari raiders, ash-addled fire-tenders; boss: a Veil-poet's runaway verse-made |
| **F. Lanyu Empire** | RED, GOLD, NAVY, SKY, TEAL, GREEN, GREY, SAND → FX fire/arcane | Sweeping grey roofs, red pillars, river-towers, moon gates, canals, lanterns | River-serpents, drowned boatmen, rogue seal-scholars' ink-wraiths, bandit river-pirates, tomb guardians of clay; boss: a broken imperial seal |
| **G. Northern Clans** | BROWN, NAVY, GREY, MOSS/GREEN, SAND, RED, TEAL → GOLD/RUST; FX fire | Turf longhouses, carved doorposts, tarred boats, hide tents, shields on gables | Fen draugr, sea-reek, fell-wolves, outlaw rankers, oath-broken berserks; boss: a barrow-king of the old north |
| **H. Collective State** | BROWN, GREY, GREEN/MOSS, SAND, NAVY/SKY → TEAL, RED, GOLD; FX fire | Log towns, painted shutters, tally-bell halls, raised granaries, bath-houses | Bog-wights of the Grey Fens, fen-lights, steppe raiders, starving winter-wolves, oath-breakers; boss: a famine-year revenant |
| **I. Kaweora Isles** | TEAL, SKY, SAND, GREEN, MOSS, BROWN, RED, GOLD, ORANGE, NAVY → PURPLE; FX fire | Thatched open houses, carved red/gold meeting houses, hill terraces, canoe sheds, huge sails | Reef-shadows (great eels, salt-serpents), drowned voyagers, storm-birds, rival war-canoe crews, mainland wreckers; bosses: a storm-herald and a great reef beast |

## Appendix 2 — Cross-World Threads (shared plot furniture)

- **The Ashen Crown:** cold after M1, not dead. Options: buried in the Crypt,
  kept by the player, sold, or taken to Veylcrest's Vault. Every major faction
  would react if it surfaced: the Kindled would converge on it; the Academy
  would seal it; the Sestaran and Lanyu courts would want to study it; the
  Shogunate Kagarishi would call it a "great sigil".
- **The Kindled (Hearths):** at least one hidden Hearth in every land, each
  with a different face: grieving believers (Warm Hearth) and cold opportunists
  (Keeners). They are the connecting antagonist thread, never a single
  moustache-twirling cabal.
- **The Grey Quills:** Academy field scholars; natural quest-givers and
  couriers linking regions, including Odrin Vale's letter of introduction.
- **The Saffron Road:** the spine of southern travel, trade and rumour between
  C, D, E, F and (by sea) I and B.
- **The Star Path:** Kaweora voyaging links the far west to Seamark and
  Vessara; the long sea-road is the last "unlock" of the world map.
- **Lesser barrows of the Marches:** Old Barrow Ruin (M2) and others stir as
  the Warden's Hearth-oath fades. Father Alden, Odrin Vale and the Grey Quills
  each hold one piece of the truth.

## Appendix 3 — Canon Consistency Checklist for Writers

**Spellings that must stay fixed (parent canon + this atlas):**
Greyford Marches, Greyford, Stonebridge Hamlet, Pinewatch Camp, Frostmere
Ridge, Old Barrow Ruin, Mire Cave, Hollow Hermitage, The Grey Stag, Elric Vane,
Sera Vane, Mira Thorne, Bram Hollow, Father Alden, Hrold Fenrick, Ylva
Storm-Eye, Jorin Pike, Tamsin Reed, "Red" Cass, Odrin Vale, Edda Marsh;
faction IDs `FAC_GREYFORD_GARRISON`, `FAC_PINEWATCH_CLAN`,
`FAC_MIRE_HOLLOW_BAND`, `FAC_TOWNFOLK_GREYFORD`, `FAC_INDEPENDENT`;
background IDs from the parent data; "The Broken Truce" and its five outcomes.

**New canon fixed by this atlas:** Vaelmoor; Sunset Sea, Dawn Sea, Meridian
Sea, Brass Gate, Jade Strait; Crownspine, the Wardstone, Veylcrest; Ashfall,
Ashen King (unnamed), Ashen Crown, Ashen Warden, the Kindled, Ember Watch;
Concord Reckoning (CR 1200 present); the nine realms' in-world names and
capitals: Tsukimori (Kazemori), Western Kingdom (Aldermere), Sestara
(Sestara), Oronthos (Oronthos), Sarvandi Empire (Haravan), Lanyu (Zifeng),
Northern Clans (Heartholm), Northern Eastern Collective State (Tverd), Kaweora
Isles (Rautara / Tavailoa); Kaweora terms **tavaka, taurare, taualoa, elu,
uloa, hiri, tavau, roau, tarahau, tawhiu, Star Ladder, Gathering of Hulls**.

**Before inventing a name:** check this atlas's tables and the world-bible
glossary. If you must add a new proper noun, match the culture's phonology,
ASCII only, no real sacred or famous names, and log it in your report so the
Lore Writer can add it here.

**Before writing a scene:** check the technology table (world-bible Section
11) and the sensitivity rules (Section 13). No firearms, no modern words, no
monocultures, no real-world religious symbols.

## Appendix 4 — Open Lore Threads for M2–M4

1. **The fate of the Ashen Crown** — engine-side choice; offer the player the
   bury / keep / send-to-Veylcrest options in M2 dialogue.
2. **Old Barrow Ruin** — a captain's barrow of the Ash-realm; its seal is
   weakening after M1. The M2 magic discovery quest can reveal a second,
   smaller oath-bound thing and a Grey Quill's letter for Odrin Vale.
3. **Odrin Vale's past** — left Veylcrest without his ring; his letter opens
   Academy enrolment in M3.
4. **The Broken Truce's aftermath** — any of the five outcomes can feed a later
   "who profits from war" thread, with the Kindled or Saffron Road houses
   moving into the Marches.
5. **The Kaweora horizon** — rumours of a warm grey shore beyond the Sunset Sea
   from M1/M2 texts can seed the M4 voyaging routes without settling what the
   crew saw.
6. **The Wardstone's silence:** the Academy has not heard from its watch-post
   on the Wardstone since the Warden fell. (Seed for M3's Academy arc; keep
   vague until confirmed with the Lead.)


## Appendix 5 — M3 content-landed place names (2026-12-20)

These names are used by M3 map/content packs and should be treated as fixed spellings once shipped:

- **Crownspine Pass** (Crownspine Mountains, below Veylcrest): pass camp, wind shrine, Wardstone cave mouth.
- **The Wardstone Depths** (beneath Crownspine Pass): Ice Gallery, Shard Nook, Sealed Vault, Deep Chamber.
- **Brass Gate Road** (Sestaran/Sarvandi frontier between Marvona and Saffron Dunes): road oasis, wayhouse, Brass Gate ruins, aqueduct stair.
- **The Sunken Aqueduct** (below Brass Gate Road): marble hall, west cistern, flooded vault.
- **Saffron Dunes** (Sarvandi frontier east of Saffron Road): Saffron oasis, oasis island spring, water-scribes' ruins, dune camp/tent.

Faction/name additions used in content: **The Kindled** (`FAC_ASH_KINDLED`) ash-preachers active on Crownspine/Brass Road.
