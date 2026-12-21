# Fang City: Animal Gangs (playable prototype v0.24.32)

Dark, modern-day animal gangster game for phones, played in **landscape**. Build a free-form hideout on an
isometric dusk wasteland (clear junk, place and upgrade buildings, collect cash and Rep), train a mixed
crew of animal troops, then fight turn-based grid battles: PvE missions through the four gang districts, turf
wars, and raids on rival bases.
Plain HTML/CSS/JS ES modules, no build step.

Play: open `index.html` through any static server (`python3 -m http.server`), or the hosted GitHub Pages link.
URL flags: `?reset=1` wipes the save, `?fast=1` skips the splash and speeds up battle animations.

There is **no gang to pick**. Every player starts on the same dusk-wasteland hideout and unlocks the same
shared roster of mixed-species troops (rats, foxes, wolves, snakes, badgers, crocs, bears) as the Training Yard
and The Den level up. The four gangs — Grey Pack, Iron Claw, Swamp Syndicate and Velvet Den — are the enemy
factions you fight in Missions.


## v0.4

- Currencies: Cash, Rep (star medal), and Ice (premium). Collect bubbles show a cash wad or the Rep medal.
- Original procedural music and UI/battle SFX, with a mute toggle (starts on the first tap).
- Unique operators fight 4v4 street battles (action points, half/full cover, hit chance, flanking, overwatch). Home-base troops stay on missions and raids.
- New players start with Rook the wolf and a guided street lesson. Seven more mixed-species operators unlock with 30 shards (bush clears, mission rewards, Ice crates). Pin a target, a weekly feature, a 10-crate pity, and duplicate shards raise star level (or convert to universal shards at 5★).
- Mock shop only — no real payments.

## v0.5

- Operators earn XP from kills, survival and winning, then level up (Rookie through Kingpin) with small stat gains. Every few ranks they pick a new perk.
- Street fights open a loadout screen: pick up to four operators, then load ammo and medkits from base stock and assign Workshop gear.
- Ammo and medkits are finite. The Armoury, Clinic and Workshop are placeable, upgradeable producers with collect bubbles and storage caps (the Armoury also still upgrades troops). Before a fight each operator carries a limited load; each shot spends a round for good; unused rounds come back after the fight; there is no mid-battle refill (empty guns fall back to melee).
- High Stakes is an opt-in mode with a confirm step and triple rewards. It is not permadeath: a KO'd operator stays in the crew, but their level and perks reset and any gear they carried is taken. Normal fights have no such penalty.
- Saves are version 5. Older saves migrate and get a starting ammo / medkit stock.

## v0.24.27 (Battle HUD overlaps fixed on iPhone landscape, painted loot drops)

- Oliver's iPhone playtest showed battle panels sitting on top of each other. Fixed:
  - The sound/mute button sat on the right edge of **End turn**: the top bar now stops short of the mute button, notch inset included.
  - The zoom stack (+ / − / fit) started underneath End turn: it now starts below the top bar.
  - The unit inspector card covered the top bar, the zoom buttons and the Strike/Shoot confirm bar: it now starts below the top bar, ends above the bottom unit bar, and the confirm bar stays to its left. Long inspector text scrolls smoothly instead of being cut off.
  - Hints (including the bottom-right loot hint) now keep clear of the zoom stack and the ability description above the tray.
  - The turn feed no longer touches the turn label; on narrow phones (iPhone SE, 667 wide) the turn-order portraits no longer run under Retreat.
- New painted loot drop on the battle map: an open gunmetal ammo crate with brass cartridges, a strapped leather satchel and a pouch of salvage, with a thin gold pickup ring (`assets/props/docklands/loot-drop.webp`). It is drawn after the lesson spotlight so the gold tile tint doesn't wash it out.
- New `tests/hud_overlap.py`: checks the bounding boxes of every visible battle HUD element in 8 states (plain, inspector, ability tip, attack confirm, confirm + inspector, strike + inspector, loot hint, lesson hint) at 844x390, 844x340, 932x430 and 667x375, with and without iPhone notch insets, and fails on any overlap.

## v0.24.26 (Opening storyboard: Oliver's locked 10 panels)
- The opening storyboard now has the 10 panels Oliver locked with Fang City Story, word for word. New panel 4, "The Awakening", sits between "In the water" and "The Pact", with new painted art (`assets/intro/2e-awakening.webp`): a lion and a hyena fighting with spears in ruined, burning streets.
- Lore: panel 1 is now pig DNA for human organs and engineered viruses; "In the water" is fallout, the leaked virus and a rewrite over generations; present day is "100 years on"; Helix spells out I.C.E. (Induced Cellular Equilibrium).
- The ration line panel no longer says Rook is slipping. The art (`7b-ration.webp`) now shows it instead: Rook's other paw grips his coat lapel with the claws out. The paw sits on his chest, left of the caption boxes, so it stays visible.
- Panel 1 art (`1-spark.webp`) is unchanged: a lab with a syringe, glowing vials and a pig, wolf and horse behind glass. It has no apes or dogs.
- The progress dots, the next-panel preload and the tap flow all follow the panel list, so they handle 10 panels with no code change.
- `tests/v020.py` now checks all 10 panels: tags, images, exact caption text, 10 dots, and that the old wording is gone.

## v0.24.25 (Finished hideout building art)
- Workshop: the hideout showed a flat brown placeholder box. It now has painted art like the other buildings: a brick and tin workshop with a lit bench, tools, a wrench-and-gear sign, scrap, rags, drums and a parts crate.
- Barricade: the plain stone cube is now a concrete barrier with razor wire and sandbags. Barricades in a line turn to follow the line, so a run reads as one wall.
- New buildings going up for the first time stand inside a rusty scaffold with a faint preview of the building, instead of a see-through copy of the finished building.
- Unit test: every hideout building sprite must be real art, not a tiny placeholder.

## v0.24.24 (Overnight polish 24: bigger nav labels, battle monkey)
- The bottom/side tab labels (Hideout, Crew, Ops, Safehouse, City, Market) on short phone screens went from 9px to 10px, and the Next op subtitle from 9px to 9.5px. Nothing overflows at 844x340.
- New `tests/battle_monkey.py`: random taps inside a real fight (canvas, ability bar, panels), then checks the fight can still be finished normally. Clean at both heights.
- The fuzz unit test now finds its script from any working directory.

## v0.24.23 (Overnight polish 23: save field fuzz)
- New `tests/savefuzz.py`: deletes each field of a post-prologue save in turn (165 variants), loads it and visits every tab, checking for errors.
- Fixed: a save missing its `daily`, `boosts`, `jobs`, `stats`, `purchases` group or the base building/obstacle lists crashed the boot. Missing groups are now topped up from a fresh game. Real saves always had these, so this protects against half-written or hand-edited saves.

## v0.24.22 (Overnight polish 22: battle fuzz)
- New `tests/fuzz_battle.mjs` (also run from the unit tests): plays real op, prologue and street-lesson setups with every operator, mixing the AI's moves with random junk actions (wrong targets, unknown abilities, off-map tiles, ghost units). Checks nothing throws, HP/AP/ammo stay sane and every fight finishes. 20,000 fights are clean.
- Hardening: a shot whose mode is not an attack (a forged or stale tap) is now refused instead of throwing. The normal buttons never send it.

## v0.24.21 (Overnight polish 21: random-tap monkey test)
- New `tests/monkey.py`: taps random visible buttons for hundreds of taps on a post-prologue save and fails on any page error or a screen with nothing tappable. It found one real bug on its first long run.
- Fixed: in an operator's gear screen, tapping a salvage item (Scrap bundle, Torn jacket, battery, radio, Helix case) threw an error and could leave the screen half drawn. Salvage can't be worn, so the tap now says "Break it down in the Workshop." New `tests/salvage_tap.py` covers it.

## v0.24.20 (Overnight polish 20: whole-prologue playthrough)
- New `tests/full_prologue.py`: one continuous run from a brand-new game through the real UI (storyboard, mission 1, build, Workshop, equip, mission 2, hideout tour, missions 3 to 5 with Anvil joining), played by the game's own AI. It checks the flow (no dead ends, stuck states or errors), not difficulty.
- Fixed: if a first-battle tour was still on screen when the fight ended, its click-catching layer could sit over the result screen. It is now cleared when the fight finishes.
- Result screens of free-ammo fights (tutorial, prologue, ops) no longer say "Unused loadout returned: 0 ammo, 0 medkits".

## v0.24.19 (Overnight polish 19: full storage)
- If the phone's storage for the site is full or blocked, saving no longer throws an error out of whatever you just tapped (which could leave that action half done). The game keeps going and warns once that progress may not be saved. Unit test plus tests/fullstorage.py.

## v0.24.18 (Overnight polish 18: no dead end on a bad connection)
- If the battle code fails to download (lost signal on the way into a fight), the screen now says so and offers Try again instead of sitting on "Loading the fight…" with no way out. tests/lazyfail.py checks it.

## v0.24.17 (Overnight polish 17: say where it goes)
- After a prologue fight (win, loss or retreat) the result button reads "To the hideout", which is where it takes you, instead of "Continue".

## v0.24.16 (Overnight polish 16: readable squad tags)
- The SQUAD tag on the Crew screen and the seat labels went from 8 px to 9.5 px (they still fit their 34 px column).

## v0.24.15 (Overnight polish 15: iPhone touch)
- Two quick taps on a button no longer zoom the page in iPhone Safari (it ignores the viewport's no-zoom setting), which mattered now Retreat takes two taps. Pinch zoom still works.
- A long press on a button or picture no longer pops up the copy / save-image menu.

## v0.24.14 (Overnight polish 14: no accidental retreats)
- Retreat now takes two taps: the first turns the button red ("Give up?") for 3 seconds. It sits right next to End turn, and one stray tap used to lose the fight on the spot. tests/retreat.py checks it, and that a retreat from a prologue fight lands back at the hideout with the same mission next.

## v0.24.13 (Overnight polish 13: tidy)
- Removed leftovers nothing uses any more: the old idle-rackets table and its constants (from before the free-build hideout), the old recruit odds and roster constants, an unused craft cost, an unused audio helper and an unused tutorial list.
- The Lv badge declares its real (enlarged) tap area, so the UI audit stops flagging it.

## v0.24.12 (Overnight polish 12: battle code loads later)
- The battle screen and its renderer (about 495 kB of script, 143 kB gzipped: tactics UI, yard art, map lights, figures, effects) no longer load before the hideout appears. They load in the background 1.5 s after the hideout is up, or straight away if you go into a fight first (you see "Loading the fight…" for a moment on a slow line). Throttled phone test: first paint 2.61 s → 2.26 s, hideout ready 3.48 s → 3.19 s.
- Ability icons and the Unit style setting moved into small modules of their own (js/ui/abicons.js, js/ui/unitstyle.js) so the Crew screens and Settings do not pull in the battle code.

## v0.24.11 (Overnight polish 11: one way to say it)
- Flanking is described the same way everywhere: "+10 to hit" (it was "+10 aim" in the inspector and lesson, "+10%" in the tip), matching how cover reads ("−20 to hit"). The rule itself is unchanged.

## v0.24.10 (Overnight polish 10: save safety)
- If a save ever fails to load (a bad update or a save cut off mid-write), the game used to start fresh and quietly overwrite it. It now keeps a copy under fangcity.save.broken first, so the crew can be recovered.
- A save missing its districts list no longer fails to load (found by deleting every field of a save in turn; everything else already coped).

## v0.24.9 (Overnight polish 9: x-ray silhouettes)
- The see-through silhouette for a fighter standing behind a prop is now painted on a small scratch canvas the size of one figure instead of a full-screen one. Same picture (pixel diff mean 0.25/765), but Gator Farm's frame cost fell from about 122 ms to about 50 ms in the throttled test (tests/perf.py), and it helps every map where a piece stands behind cover.

## v0.24.8 (Overnight polish 8: close button)
- On short screens the Build list and the Settings theme list kept a card under the round close button once you scrolled, so a tap meant for the card could close the window. Both lists now leave a gutter for it (tests/closebtn.py checks every scrolling window at both sizes).

## v0.24.7 (Overnight polish 7: fonts and defeat tip)
- Fonts are now served from the game itself (assets/fonts, latin subset, all SIL Open Font License or Apache 2.0) instead of Google Fonts. The game no longer needs a third-party site before it can style text, works the same when Google is slow or blocked, and no longer sends players' IP addresses to Google (a known GDPR complaint in the EU). Theme fonts still only download when that theme is picked.
- The defeat screen only tells you to keep the medic close when you actually brought one (prologue crews have no medic).
- Workshop: making or breaking something no longer jumps the list back to the top, and the Make buttons sit clear of the close button when the list is scrolled on a short screen.
- Recruit wording: a locked operator now says "Joins after the street lesson".

## v0.24.6 (Overnight polish 6: memory)
- Leaving the hideout for a battle now hands the hideout's big canvases back to the phone straight away instead of waiting for garbage collection (about 5 MB less held during fights; lowers the risk of iOS Safari reloading the tab).

## v0.24.5 (Overnight polish 5: Gator Farm and backdrop pass)
- The distant backdrop (cranes, far bank, skyline) is now part of the battle's cached ground layer instead of a huge blit every frame; only the blinking crane lights stay live. Docklands draw cost fell ~60%, Gator Farm ~30% (see tests/perf.py).

## v0.24.4 (Overnight polish 4: old saves)
- Fix: an old save that never won Rook's street lesson was sent straight to prologue mission 3 by Next op while Boss's orders still said "win the street lesson". It now plays the lesson first.
- The Story card's mission 1 / 2 rows point at the right place (street lesson, or "Next op" while the intro runs) instead of a Play button that did nothing.
- Result screen button "To the hideout" (no longer wraps onto three lines).
- `tests/reload.py`: reload mid prologue fight (resumes, then back to the hideout with the after-beat) and an old v1 save.

## v0.24.3 (Overnight polish 3: faster start, tidier code)
- index.html preloads the whole JS module graph in parallel (was fetched import-by-import, one round trip per level), and pre-connects to the font host.
- Removed 22 unused exported functions (old troop, league, crafting and drawing helpers).
- `tests/loadtime.py`: cold load to the hideout on a 150 ms / 8 Mbps connection.

## v0.24.2 (Overnight polish 2: clearer battle screen)
- Tap a rival and the board slides so it (and the aim line) sits in the clear part of the screen instead of under the info panel or attack bar (most noticeable at 844x340).
- The Bandage button only appears when this operator or an adjacent ally is bleeding, and a Bandage can't be wasted on someone who isn't.
- Battle portraits use 160 px copies (the 512 px originals were ~45 kB each per fight).
- The Lv badge has a finger-sized tap area.

## v0.24.1 (Overnight polish 1: battle performance)
- Battle canvas renders at most 2x pixel density (a 3x iPhone drew 2.25x the pixels for no visible gain).
- When nothing moves, the battle redraws at ~30 fps instead of 60; walks, effects, numbers and touches stay at full rate.
- The battle loop stops once you leave the battle screen (it used to spin every frame for the rest of the session).
- Story fights (intro and prologue) always return to the hideout, even after reloading mid-fight.
- Balance: the depot (prologue 5) is Anvil plus two grunts (was three).
- `tests/perf.py` (load, draw cost per map) and `tests/soak.py` (plays prologue 3-5 through the real battle UI).

## v0.24.0 (Season 1 prologue + bleeding)
- **Seasons** (`js/core/season.js`): Season 1 is a 5-mission prologue; later seasons hold 10 (length is per-season data). The Ops screen shows each mission as complete / unlocked / locked.
- Prologue 1-2 are the intro fights. **3 The Helix lab** (crew of two: Rook plus Sledge, lent by Hale), **4 The rail yard** (Rail Sidings, Helix guns start on Overwatch, barrels and cover), **5 The depot** (Foundry, boss **Anvil** as a Helix commander). Harder each time, with a loot box after each, and story beats before and after.
- After 3: hideout tour of the Scrap Yard / Stitch Shop / Chem Shed and recruiting. After 4: the Factory and defences. A new crew's buildings stay locked until shown; everything opens after 5.
- Beating Anvil: he joins the crew. New crews no longer get him free at Lv 10; saves that have him keep him.
- **Bleeding**: blades and claw attacks (35%) open a wound (2 stacks, max 4): 1 HP at the start of each turn, blood spatter, a chip on the unit, shown in the stats bar and long-press info. **Bandage** (2 AP, from stash Bandage Rolls, up to 2 a fight) stops it and heals 1. First-time tip.

## v0.23.2 (Loot boxes)

- Every won mission (intro, ops, season) drops a **loot box** on the victory screen. Tap it: it shakes, bursts in its rarity colour and shows one reward.
- Rarity: Common 50%, Uncommon 28%, Rare 14%, Epic 6%, Legendary 2% against Lv 1 foes, tilting to 34 / 27 / 22 / 12 / 5% against Lv 7+ foes.
- Reward kind: gear 40% (an item of the box's rarity, so better stats per tier), materials 30% (4-22 of scrap metal, cloth, chemicals or parts, plus 1-4 Helix circuits from Rare up), Cash 20% (150-2,500) and Ice 10% (2-30).
- **Anything built in the Workshop is always Common.** Uncommon-and-up recipes now make a "(workshop)" Common copy with trimmed stats.

## v0.23.1 (Helix look)

- The three grunts (Rat Cutter, Boar Bruiser, Hound Gunner) now wear one Helix uniform: charcoal grey with teal trim and a teal armband.
- New original **Helix badge** (a teal double helix on a hex patch) on their figures, on their turn-queue portraits and on their info panel, which now says "Helix".

## v0.23.0 (Workshop and salvage)

- **Workshop** is now the place you make things (tap it). Step 1: break salvage down. Step 2: make gear, ammo or medkits from the materials. New games get one in the intro ("Set up a Workshop"), and the hideout tour shows it. Everyone can build one from Den level 1.
- **Salvage** drops at random from fallen rivals: Scrap bundle (3 scrap metal + 1 parts), Torn jacket (3 cloth), Cracked battery (2 chemicals + 1 scrap metal), Busted radio (2 parts + 1 scrap metal) and the rarer **Helix case** (1 Helix circuit + 1 parts). Helix circuits only come from fights.
- **Recipes** use different mixes: Leather Jacket, Work Boots, Bat, Ammo ×6, Medkit, Bandage Roll, Molotov, Stab Vest, plus Night-vision Goggles and Suppressed .22, which need Helix circuits.
- **Resource buildings:** Scrap Yard (scrap metal, Den 1), Stitch Shop (cloth, Den 2) and Chem Shed (chemicals, Den 2). The Workshop still makes parts. Old saves start at 0 of each new material.

## v0.22.5 (Generic enemies)

- Three non-playable hired grunts with their own figurines: **Rat Cutter** (fast skirmisher, pistol + Dash), **Boar Bruiser** (tank: club, riot shield Fortify, armour 1) and **Hound Gunner** (carbine + Overwatch). They are never recruited and never PvP rivals.
- Mission 2 is now a Hound Gunner (starts on Overwatch) plus **Knack** as the named mini-boss. Mission 1 stays the scripted 1-v-1 lesson against **Hook**.
- Every op with 2+ foes now has one named rival as the mini-boss and grunts for the rest.

## v0.22.4 (Storyboard: pig hearts, the leak, the Pact)

- Panel 1: it started with pig hearts, then mixing human DNA into animals for viable organs; cheap muscle stays on the second line.
- Panel 3 is a new painting of a smashed virus canister leaking down a drain (no "gene drive"). The Pact panel now tells the instinct wars (hyenas vs lions, deer vs wolves) and the rebuild. The ration line no longer says "nobody can know".

## v0.22.3 (Mission 2 yard, loot drops, tighter taps)

- Tapping the floor between you and a nearby rival now selects the tile, unless the tap is on the figure’s body.
- Mission 2 is fought in the hideout yard (dusk dirt lot by the Den), matching “defend the hideout”.
- Fallen rivals drop a pouch of ammo and salvage on their tile; walk onto it to collect. A tip explains it the first time.

## v0.22.2 (Aim line)

- Aiming at a rival draws a dashed aim line from the shooter to him: gold with a shield where the shot meets his
  half cover, blue for full, red with a FLANKED tag when nothing covers him from that side. Makes it clear which
  piece you're aiming at and why it's flanked or covered.
- Unit tests for directional cover (straight, both diagonals, behind, side-on, two props).

## v0.22.1 (Cover that matches the art)

- Concrete barriers are waist-high, so they now give half cover (−20 to hit) instead of full. Full cover (−40)
  is for tall things: containers, vans and cars, walls. Crates, barrels, burn barrels, desks and shelves stay half.
- Tapping a piece shows a Cover line in its status panel (Full / Half / None, flanked by whom, and the real
  numbers, against the rivals who can see it); the unit bar shows a short cover chip.
- Hunker on half cover now really counts as full (the extra −20 was being skipped).
- Cover is directional (it always was in the rules; now it's shown): the Cover line lists each rival who can see the
  piece, e.g. "Half vs Knack (−20) · None vs Hook (flanked)". The move preview tile says FULL / HALF / FLANKED
  against the rivals that can see it, with the shield badges on the sides that have cover.
- Flanking pays more: a flanked target has no cover, and the attacker gets +10 aim and now +15% crit, shown in the
  attack bar, the odds panel and the tips. Mission 1 turn 2 now guides Rook round Hook's side when he's out of
  Pounce reach (new l-close step).

## v0.22.0 (Painted props: Docklands sample)

Docklands (also the map for the intro's docks job) now uses painted props instead of shapes drawn in code.
Footprints, cover heights, line of sight and every rule are unchanged; only the look is new.

- **Vehicles:** a grey box truck, a charcoal panel van with a roof rack and a white Luton van. Each has
  weathered paint, chrome, glass, dirt and rust. The headlights glow and throw light onto the ground ahead. A
  blown-up van becomes a burnt-out wreck with embers still glowing in the cargo box.
- **Cover and clutter:** three kinds of loaded pallet (wooden crates, steel cases, shrink-wrapped sacks), stacked
  tyres, two kinds of concrete barrier, red fuel drums (and a burst drum once one explodes), and burn barrels with
  live flames.
- **Dockside:** painted street lamps with a glowing head, a rusty tug (the work boat and dinghy use it at a smaller
  size), iron mooring bollards, and a cluttered site-office desk and shelving unit.
- **Containers:** painted corrugated steel with rust runs, dents and grime on every container, still tinted to each
  container's colour and still showing the clean code-drawn names.
- Every painted prop sits on a soft contact shadow and is lit by the map's lights (the v0.21 light pass).
- The art is 19 WebP files (about 330 KB) in `assets/props/docklands/`. They load only when Docklands is first
  drawn. Until they arrive, or if one fails, the old code-drawn prop is shown.
- Details and how to add another map: `docs/props-art.md`.

## v0.21.1 (Map beauty pass 2: light shafts and live details)

- Street lamps and dock crane floodlights now cast a faint shaft of light down to the ground.
- On the rain map (Neon Strip), rain shows as bright streaks where it falls through the lamp light.
- The faulty neons now cut out properly: their glow goes dark along with the light pool, in short bursts.
- In Club Velvet, a mirror ball throws specks of light that wheel slowly across the dance floor.
- Graffiti is sprayed lower on walls and containers, at arm's reach, so it no longer clashes with painted
  container names.

## v0.21.0 (Map beauty pass: light, shadow and atmosphere)

Every battle map was relit. Rules, cover and line of sight are unchanged. Details are in `docs/map-beauty.md`.

- **Real light.** The ground is darker away from the lights, with soft pools of light round every lamp, burn
  barrel, neon sign, lantern and lit room. Props block the light, so crates, walls and containers throw shadows
  away from each lamp. Windows let light out in patches. All of this is baked once per map, so it costs nothing
  per frame.
- **More lights.** New light sources:
  - prop lights: phone boxes, bus shelters, fish stalls, fish boxes (a cold glow), stills, machine presses
    (furnace glow), crane floodlights, warehouse and garage lamps, shack windows, club speakers and forklifts;
  - a porch or bulkhead light over every outside door.
- **Lit props.** Every prop is shaded by the lights around it: brighter on the side facing the lamp, with a
  touch of the lamp's colour.
- **Atmosphere.**
  - bloom round light heads;
  - burn barrels and lanterns flicker, and a couple of faulty neons buzz and cut out;
  - lights shimmer in the water;
  - steam rises from manholes, foundry pipes, presses and stills, and cold vapour comes off the fish boxes;
  - spot beams sweep the club floor;
  - low fog on the bayou;
  - per map, one of: dust, embers, fireflies, dust motes, falling leaves, or moths round the lamps.
- **Decals.**
  - manholes;
  - zebra crossings, double yellow lines and gutter grime;
  - wet sheen on rain maps;
  - fallen leaves;
  - cigarette ends;
  - rust bleed;
  - metal filings and hazard chevrons in front of the foundry presses;
  - duckweed and lily pads on the bayou;
  - spilled drinks in the club.

  Outward-facing walls and long container runs carry graffiti in real words ("HELIX LIES", "WAKE UP",
  "ICE IS A LEASH"…) or a fang sigil. Outward-facing walls used to show indoor lockers.
- **Colour grade per map.** A cool tint at the top and a warm tint at the bottom, set per map. Examples: teal
  and orange on the docks, purple and teal on the Neon Strip, green on the bayou, orange in the foundry. The
  sky gets a horizon glow and clouds, and the clear nights get stars and a moon.
- **Readability.** Move tiles, threat zones, cover shields and paths are drawn on top of the lighting. Pieces
  are never darkened. The over-layer stays faint.
- **Performance.** The bayou fog is now drawn into a 1/8-size layer and upscaled once per frame, instead of as
  four near-full-screen blobs, so the bayou is no longer the slowest map. `tests/bench.py` on the Neon Strip
  with a 4v4 squad, run interleaved with v0.20.1 on the same box, gave these numbers:

  | | v0.21.0 | v0.20.1 |
  | --- | --- | --- |
  | Battle fps | 56.8 / 59.3 | 56.7 / 60.0 |
  | Draw JS per frame | 0.9 ms | 0.8–1.0 ms |
  | 3x zoom fps | 58–60 | 60 |

- New test: `tests/v021.py`. On all 9 maps it checks the lights, the light map, the grade, that props are lit,
  that the frame loop runs and that move tiles stay readable. New tool: `tests/map_shots.py` takes a default
  and a zoomed shot of every map.

## v0.20.2 (Intro rework from Oliver's notes)

- Story: panel 1 now says how splicing paid off (pig-grown human hearts and kidneys for transplants; apes and dogs
  made smarter and stronger for the worst jobs). New panel 2: World War Three broke out before the work was done
  and the nuclear war wiped out human life; panel 3: the gene-drive virus got loose in the fallout.
- Mission 1 teaches the basics step by step after the UI tour, waiting for the player each time: select Rook,
  blue tiles and AP, the glowing recommended tile, Move here, cover, picking Shoot/Strike, hit %, Pounce, End turn,
  and what the rival does on his turn. Gold tile marker and pulsing buttons show where to tap.
- Mission 2 ("Helix strikes back") explains advanced mechanics once, when they first matter: turn order,
  overwatch (one gun starts on it), cover, threat zones, flanking, statuses, explosive barrels, Hunker, cooldowns,
  healing and ammo.
- After Mission 2 the "you call the shots" handover is gone: back at the hideout a 13-step guided tour shows each
  feature (Den, stall, buildings, builders, supplies, cash, energy, level, Crew, Ops, locked items, ad boost,
  Next op). Each stays locked until shown; the tour ends pointing at Next op, left for the player to start.
- New games start Rook with only the tyre iron and snub revolver and an empty stash. Gear slots open with Rook's
  own level: Lv 1 is weapons, jacket and boots only; locked slots show their unlock level. Old saves unchanged.

## v0.20.1 (Intro fixes from Oliver's notes)

- Storyboard is now 9 panels. Panel 1 explains the splicing and the gene-drive virus; a new panel shows humans at
  war with each other, fallout mutating the virus; the next says their own war finished them. A new ration-line
  panel shows Rook's motive: Helix rations and prices Ice, merc pay can't cover it, and he's secretly slipping;
  the rebels pay in Ice he can't buy anywhere else.
- The rebels have no group name for now ("the Thaw" removed from game text).
- First battle: a 6-step spotlight tour (AP, unit bar, actions, End turn, enemy, deselect), tap to advance, Skip.
- "Action Points (AP)" spelled out on first mention (4 per turn, 1 per tile, ability pips); labelled `AP n/max` pips.
- Pounce explained in plain words; ready tips pulse the actual button; press-and-hold any ability for its description.
- Required equip step after crafting: open Rook, tap the slot, tap the item, see the stat change (Intro 4/5).

## v0.20.0 (Guided intro: first sample)

A rough first pass at the new-player intro, told through **Rook**, for judging the direction. A new game now
opens on it; `?intro=1` replays it on any save (`?reset=1&intro=1` for a clean start). Skip is always there.

- **Storyboard**: seven painted comic panels with slow pans (Ken Burns) and captions in Rook's voice: humans
  spliced themselves into animals, burned their world down, the Waking and the wars, the Pact and Fang City, the
  Slip, Ice and Helix under Augustus Vale, Bracken Hale's rebels hiring Rook for the docks job, and Rook, paid in
  Ice and quietly slipping. Tap shows the captions, tap again turns the page. Skip offers "skip the story" or
  "skip the whole intro".
- **Mission 1, the docks job**: the guided lesson fight retold as a hit on a Helix Ice shipment. A short story
  line opens it, then the v0.19.1 tutorial steps teach turn and AP, moving, cover, abilities, odds and ending the
  turn, one at a time. Teaching steps are re-armed when the intro starts so it always teaches.
- **Base**: a one-panel beat ("Hale paid in Ice...") then a Rook step card on the hideout (Boss's orders wait):
  build a Knock-off Stall, with the Build button glowing.
- **Crafting**: a scrap bench (a light preview of the Lv 7 Factory): 6 parts from the Helix crate, craft two of
  Leather Jacket / Steel-toe Boots / Taped Bat and put them on Rook.
- **Mission 2, Helix strikes back** (placeholder): Vale's beat, then Rook holds the hideout against two hired
  guns. Steps already learned stay quiet, so the hand-holding fades. A closing beat hands over to Boss's orders.
- Saves without the intro (every existing save) never see it. Intro progress is saved (`s.intro`).
- Tests: `tests/v020.py` (new-game start, all panels and captions, skip menu, both missions, build, bench,
  hand-off, replay, old saves untouched, zero 404s/console errors) at 844×390 and 844×340.

## v0.19.1 (Tutorial hints and deselect)

- **Compact, well-timed tutorial hints.** The big lesson pop-up is gone. Every battle tip is now one small
  toast at a screen edge (never over the selected piece, the target or the tile you are previewing). Tap it to
  dismiss; only one shows at a time. Wording is short and in-world, e.g. "Rook hits hardest up close. Walk him 2
  tiles toward Hook, then Pounce."
- **A reusable tutorial-step system** (`js/ui/tutor.js`). Battle tips are an ordered list of steps that teach one
  mechanic at a time, each only when it applies: whose turn it is and AP, moving (blue tiles, 1 AP each),
  cover and threats on the move preview, abilities, picking a target, hit odds, ending the turn, and
  deselecting to inspect pieces. A step is learned once per device (or silently when the player already did
  it), so the hand-holding fades. The coming guided intro will be built on the same steps.
- **Hints know the state.** Ability tips (like Pounce) only appear when the unit has the AP, the ability is off
  cooldown and a target is in range. With no AP left the tip says to end the turn.
- **Deselect.** Tap the selected piece again, tap empty ground, or tap the new ✕ on the unit bar. While
  deselected, tap any piece (enemies too) to see its buffs and debuffs; tap the "is up · tap to select" bar or a
  blue tile to carry on. Move preview, Move here, Undo and the attack bar work as before.
- Tests: a tutorial-step unit test and `tests/v0191.py` (compact hint size and placement, tap-to-dismiss, AP /
  cooldown / range checks, deselect by ✕ / self-tap / empty ground, enemy inspect while deselected, reselect by
  move tap, Move here + Undo, attack bar, zero 404s/console errors) at 844×390 and 844×340.

## v0.19.0 (New Operators Day: five new operators)

Five new in-depth operators, each with a painted noir portrait, a figurine on a story base, full stats, a
passive, a species perk, 3–4 specials that unlock by level, gear preferences, a bio and voice lines. Full lore
handoff in `docs/new-operators-day.md`.

| Operator | Species · role | How to get | Signature kit |
|---|---|---|---|
| **Sledge** *(working name)* | Buffalo · Breaker (rebels) | Joins free at player Lv 12 | Cover Breaker (sledgehammer: knockback + Exposed), Shoulder Up (takes half the hits on a crewmate), Sweeping Cleave, Rebel Yell; Rebel Grit below half HP |
| **Vigil** | Owl · Spotter | 30 shards (crates, pin) | Mark Target (+15 aim, ignores Dodge), Pinning Shot, Flare (marks an area); Night Eyes +1 range |
| **Jinx** | Raccoon · Saboteur | First clear of op “Hot metal” | Flashbang (**Blinded**: −40 aim, no overwatch), Jammer (no abilities), Tripwire (4 dmg + Slowed) |
| **Sable** | Cat · Infiltrator | 30 shards (crates, pin) | Shadow Step (Hidden), Backstab (sure crit from hiding or a flank), Hamstring, Rooftop Run; Alley Ghost dodge |
| **Reed** | Otter · Fixer | Market: 150 Ice (Den Lv 2) | Stim Shot (+1 AP), Resupply (+3 rounds that never bank), Call It In, Pay Off (a foe skips attacking) |

- New statuses: Blinded, Marked, Exposed, Jammed, Paid off, Slowed, Hidden, Stimmed, On the radio, Guarded.
- Each signature special has its own effect on the target: hammer arc + shockwave, silver cross-slash, white
  flashbang burst with dazed stars, red reticle, falling flare glare, static over jammed foes, shield pulse,
  frost-blue stim ring, an envelope tossed to a paid-off rival.
- Two new synergies: Eyes and Knives (Vigil + Sable), Breach and Blind (Sledge + Jinx).
- All five appear in the Operators grid from day one (greyed with a full dossier until recruited). Old saves
  load unchanged; crews already past Lv 12 get Sledge and crews who cleared “Hot metal” get Jinx on load.
- Classic unit style draws the new five from their figurine art (no 404s).

## v0.18.0 (faster, lighter, smoother)

- **Battles hold 60 fps:** a rainy night battle with a full squad went from about 37 fps to a steady 60 fps
  (frame time 33 ms → 16.7 ms), zoomed-in battles too, with the same look. The sky, ground, light pools,
  figurine bases and glows are painted once and reused instead of being rebuilt every frame; the night tint and
  vignette are a CSS layer over the board.
- **Hideout idles cheaply:** about 1.6% CPU instead of 7–8% while you look at the base, and it stops animating
  while a sheet is open or the game is in the background.
- **Smaller download:** first load needs 87 requests instead of 113 and 337 KB of images instead of 840 KB. All
  art is WebP now; unused legacy files are gone (the art folder went from 28 MB to under 7 MB). List, modal and item
  images load lazily, the hideout only fetches the buildings you have placed, and the map editor loads when you
  open it.
- **Medic emblems** on Pact's bag and Stitch's armband are green crosses.
- Old saves keep working: stored image paths are pointed at the new WebP files on load.

## v0.17.0 (easier to use, battles that read at a glance)

- **Why is it 65%?** Targeting a rival now breaks the hit chance down: base aim, cover, range, flank, status and
  perks/kit, as small chips under the attack button and a full list in the rival's panel (with a note when the
  5–95% cap kicks in).
- **Overwatch you can see:** a rival on Overwatch paints its real firing zone on the board (every open tile it can
  see within gun range) as an amber area with a marching outline. If your planned route walks into it, the
  move bar warns "Walks into Overwatch (name)" and the path turns amber. Your own Overwatch shows as a faint
  gold wash.
- **Stance cues:** pieces on Overwatch (gold dashed ring + eye), Brace (steel-blue ring + shield) or taunting
  (orange ring) are marked under their base.
- **Better hops:** figurines crouch, spring up stretched, hang at the top of the arc and squash on landing; they
  turn to face each step with a quick 130 ms pivot instead of snapping.
- **Punchier hits:** a sharper freeze-frame on contact (longer for crits and knockouts), a star flash on the
  target, an "ARMOUR −2" callout when armour, a shield, hide or a bodyguard soaks part of a blow, and coloured
  status tags (Bleeding, Shaken, Taunted, Suppressed, Rallied, Stubborn) that float up over the piece.
- **Snappier rival turns:** shorter pause between rivals, rivals hop a little quicker and recover faster after a
  shot, while the camera still lands on each one before they act.
- **Indoor maps stay dry:** Club Velvet has no rain or drizzle any more; it keeps its warm lights and floor
  reflections (now a warm polished-floor sheen).
- **UI pass on every screen (844×390 and 844×340):** primary buttons are at least 44 px tall (Play, Collect,
  Claim, End turn, Find match, Best gear...), sheet close buttons are a clear 40 px round button that stays
  pinned while you scroll, filter chips and tabs got bigger hit boxes, and an automated audit checks every screen
  for small taps and clipped text.
- **Fewer taps:** the Safehouse has a "Collect all · N ready" button that sweeps the stockpile, finished operator
  jobs, the daily pay-out and finished daily jobs in one go.

## v0.16.0 (every piece is a painted figurine)

- **Figurines for the whole cast:** Pip, Lumen, Brick, Vesper, Ivory, Nile and Marlow, plus every rival (Hook,
  Knack, Slab, Rill, Pact, Bruno, Ash, Mica) now stand on the board as hand-painted miniatures like Rook and Anvil.
- **Lighter battles:** figurine art is WebP (about 65 KB each, was ~400 KB PNG) and a battle only downloads the
  pieces actually on the board (4 files instead of ~170 for a 2v2).
- **Brick's portrait:** the clipboard by the stage door is now a plain guest list with ticks, no garbled lettering.
- **Clinic building:** the placeholder cube on the base is now a painted back-street clinic (brick corner block,
  rooftop tank and AC, lit door, gurney and crates, a green cross on whitewash).
- **Crisp close zoom:** board props are re-cached at a sharper scale as you zoom (2.2 / 4.4 / 7) and the ground
  under the view is repainted at the current zoom once you stop pinching, so 4× zoom stays sharp. Props off
  screen are skipped.
- **Night-city atmosphere:** night maps get a light drizzle (rain maps a heavier two-layer rain with splash
  rings), wet tarmac with twinkling puddle glints, and long rippling reflections under street lamps, burn barrels
  and neon. All of it sits under the pieces, so the board reads the same.

## v0.15.0 (battle UX from the best tactics games)

Research notes: `docs/best-of-turn-based.md` (XCOM 2, Into the Breach, Midnight Suns, Mario + Rabbids, Fire Emblem,
Darkest Dungeon, Demeo, Hard West, Invisible Inc).

- **Move preview (touch):** tap a blue tile to see the exact path, the AP cost, cover at the destination and every
  rival who could hit you there (red line with their % or MELEE, "FLANK" when you'd be in the open). Tap **Move
  here** (or the same tile again) to go. With a mouse, hovering is the preview and one click moves.
- **Undo move:** a plain move that set nothing off (no overwatch shot) can be taken back with **↶ Undo move**.
- **Attack button with the forecast:** tapping a rival shows a big button "Shoot · 70% · 2–4 dmg" (green / yellow /
  red by odds); the status panel lists the modifiers. A mouse click on a rival in reach fires straight away;
  right-click inspects.
- **Rival danger zone:** an inspected rival shows the tiles it can reach this turn in red.
- **Speed toggle 1× / 2×** in the top bar (remembered), for animations and rival turns.
- **Camera follows** the moving piece.
- **End turn pulses** and reads "End turn · 0 AP" when the acting operator has nothing left.
- One-time hints for the board (preview, target, end turn). Ability tips no longer stick on touch screens.
- Reach is cached per board state instead of recomputed every frame.

## v0.14.1 (clean-up)

- Removed the **Shake down** button from the Hideout (a v0.1 idle-clicker leftover worth about $1 a tap) and its daily
  job "Shake down the street 100 times". Old saves load fine: the tap counter is dropped and, if today's jobs still
  had the Shake down job, it is swapped for another job.
- Stitch is no longer tagged as the Season 1 reward (Season 1 ends with Anvil joining; story mode is not built yet,
  so Anvil still joins at player Lv 10 for now). Stitch shows as COMING SOON.

## v0.14.0 (readable fights, operators roster, story backgrounds)

- **Tap any piece** (yours or theirs, any turn) for an XCOM-style panel: portrait, HP, armour, AP, move, aim, ammo,
  weapon, and every buff/debuff with an icon, its name, a plain explanation and turns left. Small status chips sit next
  to each piece's HP bar. Tapping a rival the first time inspects it and shows your hit chance; tap again (or the
  attack button in the panel) to fire. If you picked an attack first, one tap fires as before.
- **Zoom**: pinch on mobile, mouse wheel or the + / − / fit buttons on desktop, from 0.6× to 4.2× (now the same on
  every screen density). Your zoom is kept between turns until you press fit.
- **Movement**: figurines hop tile by tile along the whole path (300 ms a tile) with a dust puff on each landing.
- **Gunshots**: muzzle bloom, a hot tracer with a smoke trail, sparks and grit on a hit; a miss tracer flies past the
  target and kicks up a ricochet behind it. Shotguns throw a spread of pellets.
- **Melee**: the attacker lunges into the target; the target flashes (red for blows, white for bullets), is knocked
  back a little and settles. Rook's specials rake three red claw slashes across the target; Anvil's Gore Charge and
  Horn Slam land with a shockwave ring, ground cracks, grit and a heavy shake. Effects stay glued to the board when
  the camera zooms.
- **Operators** now lists every operator: owned in colour, the rest greyed out with a lock. Tapping a greyed one shows
  a dossier (how to get them, backstory, stats, weapon, passive, species perk, abilities) with no equipping. Planned
  operators are listed too: **Stitch**, the hare medic, is a planned story-mode operator (coming soon). **My Crew** stays separate for
  picking the current squad (squad seats and a + / ✓ SQUAD toggle on each operator).
- **Ops**: a cleared op shows ✓ Complete and a Replay button; replays pay about half (cash ×1 instead of ×2, half Rep,
  half tutorial XP).
- **Sidearm slot removed**: pistols and revolvers are Gun items. Saves move an equipped sidearm into an empty gun slot,
  or into the stash (save v10). Loot and the Factory no longer reference a sidearm slot. Rook's "Sidearm" is now "Shoot".
- **Story backgrounds**: new portraits for Anvil (Harbour Lights club door), Brick (stage door alley) and Marlow
  (scrapyard), plus Stitch's night clinic. Each figurine base is a tiny diorama of that operator's turf (docks, club,
  drain, roof, stage door, clinic, warehouse, quay, scrapyard).

## v0.13.0 (figurine unit style, trial)
- **Demeo-style board pieces in battle (default for the trial).** Every fighter stands on a round tabletop
  base (dark base, team-coloured rim: blue crew, red rivals). Rook and Anvil have new painted-miniature art
  (`assets/actors/<id>-fig.webp`) for every operator and rival.
- **Board-piece animation** (`js/ui/actors.js`, `drawFigurine`): a hop per tile with an arc, landing squash and a
  short settle (190 ms per tile); lean-in on attacks by tilting on the front edge of the base; rocking recoil when
  hit; tips over and lies flat (bounce, desaturated) on KO, and stands back up on revive; gentle idle sway; a
  breathing glow ring on the base for the selected (team colour) and acting (gold) unit; a stomp hop for abilities.
- **Toggle:** Settings (⚙️) → Unit style → Figurines / Classic. Stored on the device (`fangcity.unitStyle`), not in
  the save. `?style=classic` / `?style=fig` in the URL also set it.
- Cutaway, prop fade and x-ray silhouettes work unchanged in both styles. No save change (still v9).
- Test: `tests/figurines.py` (toggle, both styles in one battle, posed hop/attack/hit/KO frames; `VH`, `SHOTS`).

## v0.12.0 (Anvil, rhino Tank)
- **Anvil** (Rhino · Tank), the second hero built on Rook's template (same 13-slot paper doll and rarity gear). Joins **free at player Lv 10** (the 4th op seat); never from shards. `?level=10` adds him for testing.
- Stats: HP 26 base (30 with starter kit), armour 1 base (2 with the Stab Vest), Aim 60, **Speed 4, Move 3** (Rook: 8 / 5). Starter kit: Sawn-off, Taped Bat, Leather Jacket, Stab Vest, Steel-toe Boots (+ Riot Helmet in the stash).
- Abilities: Strike, Shotgun, **Brace** (Lv 1, 1 AP, cd 3: +2 armour and better cover until his next turn), **Gore Charge** (Lv 1, 2 AP, cd 3: charge up to 4 tiles, +2 dmg, +5 aim), **Taunt** (Lv 3, 1 AP, cd 4: foes within 5 tiles aim 25% worse at anyone but Anvil), **Horn Slam** (Lv 5, 3 AP, cd 3: +3 dmg, 1 bleed).
- Passive **Bulwark**: crew next to him take 1 less damage. Species perk **Unshakeable** (Rhino): immune to Shaken and suppression. The AI uses Brace and Taunt too.
- Fix: abilities now unlock in fights at the higher of operator and player level (matching the sheet).
- Save v9 (v8 saves at Lv 10+ get Anvil). New test: `tests/anvil.py`.

## v0.11.0 (items, rarity, Factory, Clinic building)
- **One rarity system:** Common (grey), Uncommon (green), Rare (blue), Epic (purple), Legendary (orange) with colour frames; old quality tiers map onto it. Every item has a level requirement (Common/Uncommon 1, Rare 3, Epic 6, Legendary 10).
- **25 new items** (62 total): guns, sidearms, melee, head, jackets, armour, gloves, boots, accessories, grenades and a med kit. Sources: op loot, **level unlocks** (Crowbar Lv 2, Rain Mac Lv 4, Flare Pistol Lv 6, Combat Boots Lv 8, Kevlar Bomber Lv 12) and **won only** (Gilded Kingpin Rifle, Wolf-Fang Knuckles, Ceramic Plate Carrier, Kingpin's Gold Watch from the Rookie Track, PvP wins and vault crates).
- **Item art:** painted icons for every item in `assets/items/` (no emoji), rarity glow in the stash, paper doll, result screen and Factory.
- **Item detail:** rarity, slot, level, all stats, flavour line, where it comes from, and a stat-by-stat compare with what is equipped.
- **Factory** (base building, player Lv 7): tap it to open the bench. Craft from a blueprint + parts + Cash on a timer (Uncommon 5 min ... Legendary 3 h), Ice to finish now. 15 blueprints drop from op loot (15%), the Rookie Track (Lv 7, Lv 9 steps) and are shown greyed until found. The old random Craft button is gone.
- **Clinic is a building** (player Lv 5): build it, tap it, and its bed panel opens. No Clinic, no beds. 2 beds, 3 from Clinic level 4. It left the Safehouse tab.
- Save v8 (v7 saves keep everything and get the level-unlock items they have earned).
- Tests: `node tests/core.test.js`, `tests/progression.py`, `tests/playthrough.py`, `tests/items_factory.py` (screens at 844x390 / 844x340).

## v0.10.0 (player levels, energy and pacing)

- **Player level** (account level, separate from each operator's level). XP comes from ops and PvP. The three free tutorial ops take you to Lv 3 in the first session; Lv 10 takes roughly 60–70 ops (a few days).
- **Unlocks by level:** Lv 1 Rook, tutorial ops, 4 gear slots, Cash only · Lv 3 Rookie Track, Hideout stockpile, Maul, Ice & Market · Lv 5 Vesper (free medic), 2 v 2, Howl, Clinic · Lv 7 3 v 3, operator jobs, crafting, Rep · Lv 10 4 v 4, all 13 slots, Best gear · Lv 15 High Stakes, PvP vs AI copies · Lv 20 live PvP (coming soon). Locked tabs and buttons show a greyed "Lv X" teaser.
- **Energy:** 10 max, 1 per op (tutorial ops free), +1 every 10 minutes from timestamps, shown in the header. Refill for 20 Ice from Lv 3.
- **Ops tab:** 20 short ops (1–4 foes, both sides start close on the ready-made maps; AI sims end in 3–8 rounds). Long 4 v 4 fights stay in PvP. Story ops replace this list in roadmap step 3.
- **Rookie Track:** 20 goals with small rewards plus a level road of what unlocks next; Lv badge in the header or the Track button.
- **Gear slots** open with operator level (or player level if higher): 4 at the start, all 13 by Lv 10. **Best gear** auto-equips from Lv 10.
- **Safehouse tab:** stockpile (cash + ammo, 12 h cap, one-tap collect also on the Hideout), clinic (2 beds, 10 min per KO'd operator, rush with Ice), operator jobs (1–8 h, operator is away meanwhile).
- **Debug:** `?level=N` jumps the player level, `?energy=N` sets energy.
- Save version 7: older saves get a level from what they have played (capped at 10) and keep everything.

## v0.9.3 (Operators screen for phone landscape)

- **Operators screen redesigned** for iPhone landscape with browser bars (~844x340): one-line header with Squad / universal shards / weekly feature / pin as small chips, the explanation behind an (i) pop-up, and big operator cards (portrait, name, stars, class, level and XP, one perk line, key stats, Gear & abilities / squad buttons) that scroll sideways. Lesson, Docklands PvP and Maps are compact buttons.
- **Recruit pop-up** uses the same sideways cards (perk, stats, shard progress, Pin).
- **Short screens:** the side nav, crew showcase and character sheet slot columns tighten up below 370px tall so nothing is cut off.

## v0.9.2 (Settings + theme picker)

- **Settings** (⚙️ in the top bar): pick from ten UI themes with colour swatches — Rainy Night Cop (default), Original Dark, Neon Noir, Rusted Dockyard, Graphic Novel, Gangster Luxe, Evidence Board, Street Graffiti, Sepia Prohibition, Clean Modern Mafia — plus a sound toggle. The choice applies instantly and is kept on the device (`localStorage` key `fangcity.theme`), so it survives a new game.
- Themes style every menu screen (Hideout HUD, My Crew, character sheet, Missions, City, Jobs, Market, Operators, Loadout, map editor panels, pop-ups). Battles (operations) always keep their original look.
- Theme data lives in `js/core/themes.js`; the CSS is `css/themes.css` (CSS variables per `<html data-theme>`).

## v0.9.1 (hero-only crew, tougher Rook, theme mockups)

- **My Crew is for hero operators only.** New games start with just Rook and no troops. The Crew tab shows the operator list plus a big showcase for the selected operator (portrait, XP, key stats, weapons, armour, ability unlocks, "Gear & abilities" and Street lesson / Docklands fight buttons). Troop training, the training queue, housing and the Armoury upgrades tab are hidden (`TROOPS_UI = false` in `js/ui/crew.js`); the troop code and data stay dormant so hiring can come back from the base later.
- **Troop modes lock gracefully.** Gang missions, raids and turf wars show a "Troop hiring at the base is coming soon" note and won't start without troops. Older saves keep their troops and can still play them.
- **Objectives follow Rook.** Hideout objectives that asked you to train troops, raid, take turf or hire a boss now track the street lesson, equipping gear, Docklands wins, Rook's level and trophies.
- **Tougher Rook portrait:** scarred, heavier brawler in a battered leather jacket with a tyre iron over his shoulder (same outfit as his battle rig).
- **Optional colour themes (not live):** `css/themes.css` adds Neon Noir (`neon`), Rusted Dockyard (`rust`), Graphic Novel (`novel`) and Gangster Luxe (`luxe`) via CSS variables. They do nothing unless `<html data-theme="…">` is set; the game still ships the original dark theme.

## v0.9.0 (Rook the Bruiser, inventory and wolf abilities)

- **One starter, the same for everyone.** A new game's crew is just **Rook**, a wolf **Bruiser**. My Crew shows him alone in the left column; there are no bosses there and no locked placeholders. The Operators screen lists only operators you own, plus a Recruit card for shard progress. Other operators still unlock with shards.
- **Rook is a Bruiser / Fighter.** He is a melee all-rounder: 16 HP base, Tyre Iron 4–6 plus a Snub Revolver backup, and Bruiser Grit (every melee hit heals 1 HP).
- **Character sheet.** Tap Rook in My Crew or Operators to open it:
  - a paper doll with 13 slots: primary, sidearm, melee, head, jacket, body armour, gloves, boots, two accessories, utility, consumable and charm
  - a stash grid with slot filters
  - item cards that compare against what is equipped
  - a live stat panel with ▲/▼ diffs
  - tap to equip; drag and drop works on desktop
- **37 street items** in four quality tiers (Worn, Street, Tuned, Custom); no magic. Gear stats apply in battle: HP, armour, melee and gun damage, aim, crit, dodge, speed, move, ammo and medkit carry, plus a Pipe Bomb throw.
- **Where gear comes from:** fights, missions, Ice crates, and Workshop crafting (10 parts).
- **Wolf abilities** with cooldowns and level unlocks, each with an ability-bar button, animation, sound and callouts:
  - Pounce
  - Second Wind
  - Maul (bleed)
  - Howl (Shaken / Rallied)
- **Street lesson** is Rook alone against Hook. It is rewritten for melee: walk, Sidearm, then Pounce and Strike.
- **Data-driven hero template.** See [docs/hero-template.md](docs/hero-template.md).
- **Saves are version 6.** v5 saves keep every unlocked operator. Rook gets his starter kit and stash, and a Workshop mod that no longer fits his class goes back to stock.
- **High Stakes:** a KO also loses any equipped gear above Worn quality.

## v0.8.0 (locations and prop catalogue)

- **Five locations**, each with its own ground, walls, lighting, weather, backdrop and prop pack:
  - **Docklands:** canal, containers, crane legs, forklifts, warehouse fronts, fish market stalls.
  - **Velvet Den downtown:** neon shopfronts, a club interior, parked cars that explode, dumpsters, bins and phone boxes.
  - **Swamp Syndicate bayou:** black water, boardwalks, mud, reeds, stilt shacks, a gator-farm fence, moonshine stills and a rusty boat.
  - **Iron Claw industrial:** factory floor, catwalk grating, rail track and wagons, machine presses, pipe runs, scrap and gas tanks.
  - **Grey Pack estate:** terraced houses as cut-away rooms, lock-up garages, garden fences and hedges, a corner shop and a park.
- **Shared prop catalogue** (`js/core/catalog.js`): one entry per prop with its name, location tags, category, footprint, height, rotation, cover, line of sight, movement blocking, explosive blast and variants. The battle rules, the renderer and the editor palette all read it. There are 55 placeable props and 20 ground types.
- **Nine ready-made maps**, picked from the Loadout map list (grouped by location) or copied into the editor:
  - Docklands yard and Fish Market Wharf
  - Neon Strip and Club Velvet
  - Gator Farm
  - Foundry Floor and Rail Sidings
  - Back Streets and Corner Shop & Park
- **Editor:**
  - location picker, time of day (dusk/night) and weather (clear/rain/fog)
  - palette grouped by category, with search and a This location / All toggle
  - colour variants for props, and every room style
  - undo/redo, rotate and validation work as before
- The map format is now **v2** (it adds `theme` and `env`). v1 maps and saved maps load unchanged as Docklands.
- The canal and its far-bank warehouses only show on maps that actually have water on the west edge.
- An AI operator with an empty gun now walks the real path to melee range instead of standing on overwatch. This fixes a rare stalemate when both sides ran dry behind a fence.

## v0.7.0 (map editor)

- An in-game map editor, opened from Operators → **Map editor** or Loadout → **Edit maps**. It runs fullscreen at 844×390 and also works on desktop.
- Paint the ground (concrete, water/canal, quay edge, canopy, office and bar floors). Place and rotate single and double containers (1–4 long, 8 colours), vans, crates, explosive and burn barrels, barriers, fences, lamps, walls, doors, counters, shelves and boats. Drag out a Room to get walls and a door automatically.
- Paint player and enemy spawn zones. The editor has an eraser, undo/redo, a map name and three sizes, and you can switch between a top-down grid and a live 3D preview.
- Live validation:
  - errors: spawns too small, spawns on solid tiles, or the two sides not connected
  - warnings: sealed-off areas, lopsided cover, too little cover, spawns too close
- Maps save to localStorage and can be exported or imported as JSON. **Play** starts a practice match with nothing spent or earned. Valid saved maps can be picked for PvP in the Loadout.
- New versioned JSON map format with one string per row for each layer. Docklands is now stored in this format and loads through the same path; a test checks it tile-for-tile against the old builder. See [docs/map-editor.md](docs/map-editor.md).

## v0.6.4 (taller containers, never lose a unit)

- Single containers are now 38 px (1.4x a wolf) and double stacks 77 px. Walls, rooms and the rest are unchanged.
- Units behind tall props stay visible (adapted from the mafia game's cutaway, see `docs/occlusion.md`). Containers in front of the acting or selected unit, its target or your finger drop to a knee-high stub. Other tall props covering a unit fade. Anyone still hidden shows as a blue or red silhouette on top. HP bars and badges are drawn above everything.
- Gameplay (cover, line of sight, hit chance) is unchanged.

## v0.6.3 (unit scale retune)

- Units are back up to 27 px for a wolf or fox, with the same species ratios: Bear 32, Croc 31, Badger 28, Pip 20. That's 1.8 m against the doors and walls. Explosive barrels are smaller (12.5 px, hip height) and crate stacks a little taller (chest height). Buildings and containers are unchanged.
- The rings are slimmer and the size of the footprint. HP bars, the ammo chip, AP pips, hit-chance tags, speech bubbles, damage numbers and callouts are all scaled to the units. Bubbles and hit-chance tags move up instead of overlapping when units are bunched.

## v0.6.2 (unit scale)

- The creatures are now in proportion with the buildings. A wolf or fox stands about 21 px, where it used to be 78 (about 0.7 of a door or container). Bears and crocs are a little bigger and Pip is smaller. See `docs/unit-scale.md`.
- Small-sprite readability: mipmapped part sprites, a slightly larger head and weapon, a team-coloured rim on every unit, and a smaller ring, HP bar and ammo badge. Taps hit the tile or the unit's body box. The battle camera starts a little closer.

## v0.6.1

- Base/city tutorial tips no longer appear over a battle. A tip that would show (or was cut short) while a fight is open waits and shows once you are back at base.
- Brighter site office (lighter panels and floor, stronger ceiling light) and bulkhead wall lights on the back walls of both rooms.

## v0.6.0 (docklands rebuilt as a real place)

- The battle map no longer looks like a board of blocks. The ground is baked once into a textured night-time yard: wet concrete slabs with joints, cracks, puddles reflecting the dusk, oil, tyre marks, painted bay lines and stencils, drains, steel road plates, blood and litter. The tile grid is barely visible; it shows in the movement range and on hover.
- Containers are drawn as whole corrugated runs with rust, dents, corner castings, locking-bar doors and brand/number markings. Stack-2 runs are two boxes.
- The site office and the bar are container-panel rooms: back walls full height with lockers, windows, a fridge, shelves and neon; the near walls are cut away so you see inside.
- New props: chain-link fences (a short gameplay fence blocks movement only), border fences, tyre stacks, wrapped pallets, burn barrels with live fire, shelving, quay bollards, proper vans with cabs and headlights, tugs on the canal. Background: a gantry crane with blinking lights, stacked boxes and far-bank warehouses.
- Lighting: soft cast shadows and contact shadows under every prop, lamp, fire and room light pools, a shimmering canal, a vignette.
- Tall props (containers, full-height walls, shelves) fade when one of your units, a rival, or the hovered tile is just behind them.
- Static props are cached as sprites so the richer map stays fast.

## v0.5.9 (docklands readability)

- Rivals read on the dark docks: their near-black art gets a baked shadow lift plus a red team rim, so leather, fur and kit separate from the asphalt while keeping the rival look. Blue/red team discs under the feet, team-tinted HP bars (rivals' bars are red).
- Camera framing fits the 844x390 landscape view: units are kept inside a HUD-safe area (below the top bar and turn strip, above the dock). Priority is the acting unit, then its whole squad, then the nearest foe. The camera glides to each new operator. Chained shot/explosion pans no longer creep the zoom in.
- Turn-order strip: brighter portraits on a dark pill, blue rings for your crew and red for rivals, HP slivers, KO tags, and a larger gold-glow current unit. It sits in the top bar between the turn label and the timer.
- Hit feedback: HIT/CRIT/MISS callout above the head, a separate red damage number to the side (crits larger and gold), and floats follow camera zoom. Quip bubbles are bigger, team-bordered and readable when zoomed out.
- Explosions: barrels now sit beside the east and south-west vans, so one shot can chain (van → barrel → barrel) with a CHAIN ×N callout and a beat between blasts.
- Rival turns pause briefly on each hand-off so the banner and camera glide can be read. Retreat and End turn stay pinned right when there is no timer.

## v0.5.8 (battle polish)

- Battle dock: hero card (HP bar, AP pips, move/speed/ammo) plus an icon ability tray with AP-cost pips, greyed-out states when you can't afford an ability, and a tooltip. Fits 844x390 landscape without clipping.
- Fight feed: the last three events, newest first, fading out and colour-coded (hit, miss, KO, heal). The "X is up" hand-offs now show as a slide-in turn banner.
- End screen: Victory/Defeat with the squad (MVP and KO tags), a quip, counting Cash/Rep/trophy/shard tiles, and a league bar showing promotion or relegation.
- Marlow and Bruno's Breach is now a thrown **Breach Charge** (4 tiles, radius 1, 4 damage, sets off barrels and vans). Cover is never destroyed; wrecks keep their cover. Range, blast and damage previews are shown on the map.
- Lead rigs: weightier hit react, Brick braces for Hunker/Fortify, Lumen holds a steady aimed shot, Rook sweeps on Overwatch.

## The base (Hideout)
- 40x40 tile isometric map, bigger than the screen: drag to pan, pinch or mouse-wheel to zoom.
- Starts as an unstructured wasteland: dead grass, cracked concrete lots, broken streets, ruins, trees,
  bushes, rubble, scrap, tyres, car wrecks and puddles, with just a shack (The Den, level 1).
- **The Den** (HQ) level gates which buildings exist, how many of each, and their max level (2 x Den level).
- Producers fill a till (collect bubble); **Strongboxes** cap cash and **Ledger Offices** cap Rep.
- **Builders** limit concurrent builds, upgrades and clear-ups (start with 1; 2nd costs 250 Ice or the £3.99 mock pack).
- Clearing junk costs cash and time and sometimes drops Ice. The wasteland slowly grows back.
- **Training Yard** trains troop types over time (a queue, sped up by yard level, a Drill Sergeant or VIP);
  **Bunkhouses** + the Den give housing (space cap); **Armoury** upgrades a whole troop type at once and now also produces and stores ammo;
  **Clinic** makes medkits; **Workshop** makes parts for operator gear;
  **Family Club** is a placeholder for the clan system.
- **Sniper Nests**, **Scrap Cannons** and **Barricades** unlock with Den level 2-3 and are placed freely.
- Every building can be moved; upgrades show a timer bar and a visible level change (sprite tier, glow, plate).

## My Crew
- One shared roster of seven troop types, each with a grid-battle role, housing space, train cost/time and
  a type level (1–10). You unlock them by upgrading the Training Yard (Rats and Foxes at lv 1, Wolf Bruisers
  at lv 2, then Snake Medics, Badger Tanks, Croc Heavies and Bear Breachers).
- **My Crew** is a landscape army screen: your operators on the left (tap one for the character sheet), trained troops with
  counts and levels, a housing counter, the training queue, and a Battle button that jumps to Missions.
- Troops knocked out in a fight are lost and must be retrained; survivors come home.
- Named bosses are collectable heroes with a once-per-battle skill: **Ma Grey** (Rally Howl, Den 2) and
  **Old Scales** (Death Roll, Den 4). If knocked out they rest for 10 minutes; they are never lost.

## Missions
The four gang districts are PvE campaigns of three stages each (Grey Pack at Den 1, Iron Claw at Den 2,
Velvet Den at Den 3, Swamp Syndicate at Den 4). First clears pay more; rematches are allowed for a smaller
payout. Mission battles use the gang’s turf art as the board backdrop.

## Raids
Rival bases are generated with the same building catalogue and layout rules. `raid.js` converts a window of
any base layout into a battle grid: footprints become solid blocks, the Den/storages/defences become structure
units (defences shoot back as turrets), barricades become cover, and loot sits in the storages.
Wreck The Den to win and take everything left; storages pay out as they fall (kept even if you lose).
Stars: Den wrecked, 50% of structures wrecked, every defender down. `playerBaseLayout()` already converts the
player's own base, ready for a "rivals raid you" defence mode.

Saves are version 6. Older v1–v5 saves migrate automatically: a v2 base is kept, individual crew members
become troops of their species, and the old gang choice is dropped.

## Architecture (ready for an online backend)
```
js/core/   pure game rules, no DOM. Runs in the browser and in Node (tests), and later on a server.
  data.js       gear, species, troop types, bosses, missions, districts, jobs, shop SKUs
  buildings.js  building + obstacle catalogue, Den gating tables, cost/time/rate curves
  base.js       map generation, placement, builders, timers, clearing, production, storage caps
  raid.js       rival base generator, base layout -> battle grid conversion, loot split
  rng.js        seeded deterministic RNG stored inside the JSON state
  state.js      newGame(), versioned JSON save (v6) with v1–v5 migration, storage adapter
  economy.js    ticking, offline catch-up (finishes jobs at their own end time), boosts
  crew.js       troop training queue, housing, type upgrades, bosses, battle line-up
  battle.js     grid combat (variable size): AP, LOS, cover, crits, structures/turrets, boss skills, raid scoring
  ai.js         rival AI, one action at a time
  meta.js       daily rewards, jobs, objectives, missions, turf/raid setup, rewards, mock purchases
  progress.js   operator XP, ranks and perk picks
  loadout.js    ammo/medkit carry, Workshop gear, High Stakes commit/return
  items.js      paper-doll slots, item catalogue, stash, equip/unequip, statsFor(), loot rolls
js/ui/     rendering only
  iso.js        canvas renderer for the base: pre-rendered ground, depth-sorted sprites, culling, pan/zoom, ghost
  hideout.js    base HUD, selection panel, build menu, placement, move
  crew.js       My Crew army screen (operator column), training queue, Armoury upgrades
  character.js  operator character sheet: paper doll, stash, stat diff, abilities
  missions.js   four gang-district campaigns
  battle.js     isometric DOM battle board (landscape), raid HUD, scouting preview
assets/base/   cut-out WebP building/obstacle sprites + ground textures (tools/cut_sprites.py)
assets/turf/   gang district concept art used as mission backdrops
tests/         core.test.js (node) and playthrough.py (Playwright, 844x390 landscape)
```

## Tests
`node tests/core.test.js` - placement, builders, Den gating, storage caps vs every upgrade cost, clearing,
offline, troop training and unlocks, bosses, missions, raids (turrets, loot, stars), rival layout validity,
v1 and v2 save migration, balance table.
`python3 tests/playthrough.py` - drives the real UI at 844x390 (pan, wheel + pinch zoom, place by dragging,
clear, upgrade, collect bubbles, move, builders, walls, My Crew, missions, shop, jobs, scout + raid, turf war,
offline, portrait rotate prompt, v1 migration) and saves screenshots to `screenshots/`.

All purchases are mock: nothing charges money. All names, art and UI are original.
