# Changelog

## 0.27.0 — Blocks break in four

- **Blocks split into four equal smaller blocks.** A hard hit used to turn a block into uneven, jagged chunks that looked like rocks. Now it splits into four equal pieces with straight edges and the same material: a cube goes two by two, a long beam in a row. Pieces of a 1 m block do not break again (unless the Shatter dial is ×2 or more); pieces of big slabs still can. Glass, ice and crystal still shatter into shards.
- **"Blocks break apart" switch.** In Settings and at the top of the destruction dials. Off, hits and blasts still knock blocks around but every block stays whole, glass included, so a big build never gains extra pieces to simulate. TNT still explodes. Levels, dailies and duels always break, like the other dials.

## 0.26.0 — Your character

Character mode, parts 3 and 4 of 4, and its first release: it includes 0.25.0 below.

- **Character creator.** The character button (top right, while on foot) opens it. Characters are built from a build (4), a head (4), a face (8), hair or a hat (10), a pack (5) and four colours from a palette of 12. The character turns on a stand and changes with every tap; drag the stand to turn it yourself. "Surprise me" rolls a random one.
- **Six saved characters.** Tap one to make it the character you play as. A new player starts with one ready-made character, Rook.
- **The weapon in hand.** The selected weapon is carried in the character's right hand in third person and shown at the bottom right of the view in first person. The hammer shows while slot 1 is selected.
- **Footsteps and landings.** Steps sound as the character moves; running kicks up dust; landing from a drop thumps, shakes the view a little and raises dust.
- **Cost.** Measured on the test machine: the game side of walking takes about 0.1 ms a frame, and the character adds about 0.3 ms to a physics step on Grand Castle and about 0.2 ms walking on top of the Monolith. The engine refreshes its index of where things are only when something was added, removed or is moving, not every step.

Fixed while testing: a quick tap of Space between two frames did not jump.

## 0.25.0 — On foot

Character mode, parts 1 and 2 of 4: walk into any Free Play build as a character and take it apart at arm's length. Not released on its own; it shipped with 0.26.0.

- **Walk in.** "Walk in" in the Smash row, or the "On foot" tile on the home screen. Works on the game's builds, your own, and mega builds. Leave with the button at the top right or Esc.
- **Movement.** Walk 4.5 m/s, run 7.5 m/s, jump 1.4 m. The character walks up single blocks and over rubble without Jump, and a jump gets it onto a two-block wall (not a three-block one). Standing walls stop it and walking never moves a block. Small rubble is kicked aside.
- **Camera.** Third person over the right shoulder; it pulls in when something stands behind the character, so it never looks through a wall. One button (or V) switches to first person.
- **Phone controls.** Left thumb: a move stick that appears where you touch. Right thumb: drag to look. Fire (hold to charge a throw; dragging while held still turns the view), Jump, and a row of six weapon slots.
- **Desktop controls.** WASD or arrows, mouse look, Space, click to fire, 1 to 6, V, Esc. Shift walks.
- **Weapons in hand.** Slot 1 is a sledgehammer. Slots 2 to 6 hold any weapon you have, including bombs designed in the Bomb Lab: tap the selected slot to change it. Throws leave the character's hand and land on the point under the crosshair. A placed charge goes on the surface under the crosshair within 5 m.
- **Sledgehammer.** Reach 2.6 m. One swing breaks glass, ice, crystal and wood; brick takes 2, stone and marble 3, concrete 4, steel and obsidian 6; gold never breaks. A swing that does not break a block shoves it and its neighbours.
- **Blasts knock the character back.** There is no health in this version.

Under the hood: the physics engine gained a character controller (a capsule the game steers), and the player's own shots pass through the character.

## 0.24.0 — Test on any build

Fifth and last part of Bomb Lab 2.

- **Any build as the target.** In the lab, "Any build…" beside the chambers lists every build in the game and the builds you saved in your three slots. Pick one and the lab loads it in place of a chamber. Each keeps its own record.
- **A/B comparison.** "Keep as A" on a report keeps that result. Every later report on the same target shows A beside the new result with the change: damage, destroyed, knocked loose, blast reach, efficiency. "Replace A" swaps it.
- **Reach preview.** A placed charge shows a faint sphere for how far its first blast reaches, and the bar above reads its reach and enclosure, before you press Detonate. Tap elsewhere to move it and both update.

## 0.23.0 — New parts for the Bomb Lab

Fourth part of Bomb Lab 2, and its first release: it includes 0.22.0, 0.21.0 and 0.20.0 below. Each part has a test for the one thing it is for.

- **Fillers.** *Cutter* breaks far more than it throws; *Heaver* throws far more than it breaks. *Thermobaric* gets round cover: behind a concrete wall it reaches targets with at least half its strength (standard: 15%). *Thermite* has no blast: it burns straight down through one to four blocks (by charge) in three seconds and throws nothing.
- **Casings.** *Notched steel*: many even fragments. *Tungsten*: fragments go through two blocks. *Plastic*: no fragments, blast +15%. *Penetrator nose*: the bomb punches through up to four blocks, and unlocks the Depth trigger (fire after one to four blocks, once clear of the last one), so a dropped bomb can go off under a roof.
- **Shapes.** *Line* pushes left and right along the wall you face; *Plate* throws the whole blast forward as a wide front.
- **Payloads.** *Mines*: four mines that wait for something to move past (they are not on the Detonate button). *Fire gel* sets what is close alight. *Hard foam* glues the blocks around it to each other. Cluster bomblets and bouncers are now small designed bombs, so their blasts are waves too and cover counts for them.
- **Fragments** go through what their casing can break (steel and nose: glass, ice, crystal, wood; tungsten: brick too), plough through rubble, skip off stone or metal at a shallow angle, and otherwise bury themselves.

Differs from the plan: a fragment's ability to go through a block depends on its casing and on still moving faster than 12 m/s, not on the square of its remaining speed (with that rule a tungsten fragment could never have gone through a second wooden block).

## 0.22.0 — Stages, triggers and deliveries

Third part of Bomb Lab 2. Not released on its own; it shipped with 0.23.0.

- **Stages.** A bomb has one to three stages. Each stage has its own filler, shape, payload and charge (0.5 to 5 kg; 8 kg for the whole bomb). A "Door knocker" (a small shaped charge, then the main charge 0.4 s later) puts more than twice the blast into a room than the main charge alone against the unbroken wall.
- **Triggers.** Stage 1: impact, timer (0.2–5 s), proximity (1.5–4 m), height (2–20 m) or remote. Later stages: timer or remote. A proximity bomb in flight goes off near any block; one lying in wait is a tripwire, set off by a block that moves past and not by the wall it sits on. Remote stages use the Detonate button; up to 8 bombs can wait at once.
- **Failsafe.** A bomb in flight fires 8 s after launch. Once its first stage has fired, each later stage fires at most 8 s after the one before. A placed or stuck charge that has not fired yet waits as long as you like.
- **Deliveries.** Placed, dropped, thrown, rocket (straight line, 60 m/s), mortar (steep arc onto the aimed point), sticky (rides the block it lands on) and carpet (three bombs in a line, a third of the charge each).
- **Workbench.** The bomb is shown as its parts. Tap a part to open its choices in place and tap one to choose it: two taps a change. Charge and trigger settings have − and + buttons. The report lists what each stage did.
- **Fragments cut, the blast pushes.** Fragments are now light. One goes through a block it can break (steel fragments: glass, ice, crystal, wood) and loses speed, skips off stone or metal at a shallow angle, and otherwise buries itself. Before, fragments weighed more than a stone block and hammered a wall's face back in against the blast.
- **Craters.** A charge on the face of a thick solid throws the face blocks straight back out, and the layer under them after. On the Monolith a 5 kg surface charge leaves a shallow crater and nothing moves in the far half.

Fixed while testing: a sticky bomb was as heavy as a thrown one and smashed the block it should have stuck to; rigid chunks of crater blocks wedged in the hole they came from.

## 0.21.0 — A realistic blast for designed bombs

Second part of Bomb Lab 2. Not released on its own; it shipped with 0.23.0. Stock weapons keep the old blast; nothing about them changes.

A bomb you design now sends out a pressure wave instead of pushing everything in reach at once:

- **It travels.** The front leaves the centre at 90 m/s and each block is hit when the front reaches it. In the lab's slow motion you can watch it cross.
- **Cover.** Every block on the straight line from the charge lets only part of the wave through: glass 60%, wood 40%, brick 25%, stone 20%, concrete 15%, steel 8%, down to a floor of 3%. Measured: behind a three-thick brick wall the targets get 3% of the blast and move less than a quarter as fast as in the open. A wave reads the scene as it stood at detonation, so a wall it shatters has still soaked up the blast; the breach is there for the next stage.
- **Enclosure.** Lines are cast 5 m from the charge. The share that meet a block multiplies the blast by up to 2.2 (the middle of the sealed Concrete bunker gets the full 2.2); sitting on the ground adds a further 1.3 and lifts what it hits.
- **Mass.** The push on a block goes with the area it shows the blast, so its speed goes with area over mass, calibrated so a 1 m concrete cube moves as it does under the stock blast. Wood is thrown more than four times as fast as steel.
- **Breaking** is by the pressure that reaches a block against the material's strength, not by distance and chance.
- **On mega builds** frozen blocks get the same computed push through the existing wake-up and budget rules. A 5 kg charge on one face of the Monolith leaves the far half untouched, with or without a budget.

In the lab: the report shows the enclosure multiplier and how many blocks were shielded, a placed charge shows its enclosure before you fire, and there are two new views beside the heatmap. **Pressure** tints a dot for every block by the pressure that reached it, with rings at 75, 50 and 25% of the blast's strength. **Cover** shows the blocks that were shielded.

Chamber records start again, because the new blast makes old scores incomparable.

Two details differ from the spec as first written, and the spec has been updated: enclosure lines are 5 m long, not 3 m (3 m could not see the walls of a room wider than 4 m), and cover is fixed for the length of one wave (letting broken blocks stop giving cover at once made a wall vanish layer by layer in a single blast).

## 0.20.0 — My bombs: designs from the Bomb Lab are weapons

First part of Bomb Lab 2 (spec: Tower Smash 3D — Bomb Lab 2 Spec).

- **My bombs in the weapon tray.** Switch on "In my arsenal" for a design on the workbench and it becomes a weapon under a new My bombs tab, usable on any Free Play or mega build. Thrown and dropped designs fire like any weapon; placed ones wait for the Detonate button, so several can be set first. Press and hold one in the tray to open it on the workbench. Up to 12 in the tray, 24 saved. They are free, and they stay out of campaign levels and challenges.
- **One bomb runtime.** The lab and the tray fire a design through the same code, so a bomb does in the field what it did in the chamber (a test compares the two).
- **Designs are staged.** A design is now a body (casing, delivery) and a list of stages. Today's workbench edits one stage; "Second blast" is a timed second stage. Old designs are converted when they load. Up to 8 bombs can be armed at once; a ninth sets off the oldest. A stage left waiting after the first has fired goes off by itself after 8 seconds.
- Saved designs are listed by name with what they are made of, and are updated as you edit them.

(0.20.0 was not released on its own; it shipped with 0.23.0.)

## 0.19.4 — A nuke on Monolith no longer hangs the game

Found while measuring 0.19.3 for the engine trial: a nuke-sized blast on the solid 50,653-block Monolith got through 0.2 seconds of simulation in three and a half minutes. 0.19.3 let very large cut-off pieces fall as real sections again, and two things went wrong with pieces that big jammed inside a solid build:

- **Runaway spin.** Blocks broken off a jammed section could leave spinning at 20,000 rad/s. The engine capped speed but not spin. It now caps spin too (60 rad/s for a block, 20 for a whole section).
- **Runaway wake-up search.** Each frame, every moving block looks for dormant blocks it is about to reach, and the reach counted spin as if it were travel: a wildly spinning block searched a kilometre of empty cells, 100 seconds for one frame. Spin now adds at most the block's own size, and a falling section searches once for all its blocks instead of once per block.

Same blast after the fix, on the test machine: 8 seconds of simulation in 61 seconds, with the physics engine itself now the slow part (about 100 ms a step with 9,000 blocks in jammed sections). That is slow, not hung, and it is the case the engine trial is aimed at.

Also: flying debris moves in steps of 0.4 m at most (a long fall could skip over a block), is tested against where each block is now, and settles on top of a piece that has just landed in the same spot instead of inside it.

## 0.19.3 — Bombs damage what they hit again

0.19.2 made mega builds worse to play: a bomb on one side of a build could blow out the other side. Three of its changes caused that, and all three are undone:

- **Collapses are never scripted.** 0.19.2 turned any cut-off piece that didn't fit the budget into loose debris thrown outward from the piece's middle, so a tower hit on one side burst open on the side nobody touched. Every cut-off piece falls as a real rigid section in the physics world again, however big it is.
- **The budget counts moving pieces again, and stays put.** 0.19.2 counted every block inside a falling section and let Auto cut the budget as low as 400 on a slow device, so after the first hit almost everything a bomb threw became non-colliding debris. A falling section is one piece again, and Auto is one fixed number for the device (800 to 2,200), as in 0.19.1.
- **Flying debris can't pass through anything that is still standing.** Past the budget, a blast's extra blocks fly without colliding with each other (as before 0.19.2), but 0.19.2 let a block that started inside a wall travel straight through the build and out the far side. Now every block still in place is solid to them: a block the blast drives into the build rebounds off it and spalls off the face that was hit, debris in flight bounces off walls and ceilings, and it lands on whatever is under it, including ledges, craters and floors inside a tower. Measured on the solid 50,653-block Monolith with no budget at all: 0 blocks pass through a standing block (0.19.2: over 200 in one blast), and the far half of the cube is untouched.

Kept from 0.19.2, because they fix real bugs without changing how a hit behaves: the earthquake that no longer wakes every block, momentum handed to a block a cannonball knocks loose, buried blocks staying out of the physics world, the fresh physics world on clear, sections and rubble that settle, the Build-mode fixes, the toppled counter, and glass that only wakes what is near it.

## 0.19.2 — Mega builds: second review

A full re-check of mega builds: every weapon fired at Mega City and Monolith, earthquakes, tornadoes, Build mode mid-collapse, Rebuild, replays and every Mega setting, with the phone-style background physics and a slowed-down CPU. No errors remained from 0.19.1, but the review found these and fixed them:

- **Earthquake on a mega build** woke every block at once (50,653 on Monolith), which would hang a phone. It now shakes the highest exposed blocks loose in waves, within the device's budget.
- **Kinetic weapons did almost nothing to mega builds.** A cannonball or battering ram that freed a frozen block had already bounced off it as if off solid rock. The hit now hands its momentum to the block (only the head-on part, so debris sliding past a wall doesn't drag the wall along).
- **The physics could fall seconds behind** on a solid build. Fixes: blocks boxed in on all sides stay out of the physics world until uncovered (a black hole beside Monolith used to pull 27,000 of them in); clearing the pad starts a fresh physics world instead of removing tens of thousands of bodies one by one; frozen blocks are no longer pulled out of the world and put back every second during a collapse; and the engine skips a per-step rebuild of a query tree it never uses.
- **The budget now counts awake blocks, not bodies.** A falling tower section counts every block in it, because that is what it costs. A cut-off piece that fits the budget still falls as one real section; one that doesn't (most of a tower) crumbles into flying debris that spreads outward and piles up.
- **Debris piles are real now.** Flying debris lands on a height map of the standing structure and the rubble, bounces off walls instead of passing through them, slumps into slopes, sits square without overlapping, and joins the support graph: knock out what's under a pile and the pile falls.
- **Auto fits itself to the device.** It measures what a moving block really costs on this phone and steers the budget (400–3,000 blocks) toward 13 ms of physics a step, dropping fast when a step runs long. What it learns is remembered.
- **Sections and rubble settle.** A section that has come to rest pins in place (it used to keep thousands of colliders in play), blocks freed from a section can settle too (a stale flag stopped them), and nothing pressed into the ground is pinned there.
- **Switching to Build while debris was in the air** left it hanging there. Mega physics now stays on in Build mode; erasing a block there leaves what it held in place, as in any build. The builder's gravity test switches to classic physics first.
- **The toppled counter** missed blocks that had landed as debris (a 0.19.1 regression).
- **Glass** no longer wakes every body in the world when a pane shatters; only what is near it. Continuous collision switches off again once a fast block slows down. At most a few thousand blocks fly at once; past that a blast throws no more and the rest of a collapsing piece drops straight onto the pile. Rebuilding a mega build drops the old replay buffer, which had kept every removed block in memory for seven seconds.

Measured on the 2-core test machine with background physics and the CPU slowed 2×: firing all 94 weapons at Monolith in a fixed stretch of real time took the simulation through 93 seconds with no stalls (at the start of the review: about 50, with stalls of 7 seconds or more); on Mega City 106 seconds (at the start: 62).

## 0.19.1 — Nukes on mega builds no longer crash

- Fixed: a second nuke (or any later blast) on a mega build could stop the game. Blocks thrown as flying debris had left the support graph, and a later collapse tripped over them inside the frame loop. The look-ups are now guarded, and the frame loop itself survives any error: it's reported once and the next frame runs as usual.
- Fixed: memory climbing until the browser killed the tab on mega builds with solid parts. Blocks hidden inside a solid mass kept a "needs redrawing" flag, so the replay recorder stored all of them 30 times a second (about 44,000 per snapshot on Monolith). Monolith's memory now stays flat after a nuke (about 190 MB instead of climbing past 640 MB).
- Faster on 50,000-block builds: frozen blocks are skipped in the per-frame object loop and the toppled counter, and flying debris no longer allocates every frame. Main-thread time per frame during a Monolith nuke roughly halved.

## 0.19.0 — Mega builds

- Builds of 10,000–50,000 blocks now play smoothly. In builds over 1,500 blocks ("sleeping giants"), standing blocks are frozen: they cost nothing until something can actually move them. Debris bounces off a frozen tower instead of waking it; only a blast strong enough to move a block, a hard hit, or losing everything that held it up sets a block loose.
- Support: every block knows what holds it up. Knock out a tower's base and everything above comes down together, as one rigid falling section that breaks apart where it lands, instead of thousands of separate pieces.
- Blasts: neighbouring blocks a blast throws leave as chunks (up to 48 blocks) that break up on landing. Blocks buried inside a solid mass are shielded.
- Body budget: each device gets a limit on moving pieces (from its cores and memory). Past it, extra debris flies on a simple path and lands in piles, fracture keeps blocks whole, and falling sections stay in one piece, so the game keeps full speed. Settled rubble retires after a moment and costs nothing until hit again.
- Measured in the new Mega Lab (test machine, physics on the main thread): a cannonball into a 10,000-block city went from 9,600 moving bodies and 91 ms of physics per step to 32 bodies and 1 ms; a nuke from 9,900 bodies and 105 ms to 1,700 and 31 ms. A nuke on the 50,653-block Monolith went from 50,653 bodies and 1,131 ms to 66 and 11 ms. A 10,000-domino field, which used to take over a second per frame, now runs its chain reaction with at most 1,500 dominoes moving at once.
- Faster drawing: blocks boxed in on all sides aren't drawn until uncovered (Monolith draws 6,500 of its 50,653 blocks, 6.6× faster), and only blocks that moved are re-uploaded each frame.
- Domino chains of any size: the helper that passes a tip along now checks neighbours through a grid instead of every object (1,500 ms → 8 ms per frame at 10,000 dominoes), and fallen dominoes rest for free.
- Fixed: glass shattering woke every block in the world, which made one cannonball flatten whole mega builds.
- New in Build Library → Mega: Mega City (10,080 blocks), Domino Field (10,050), Great Wall (21,840) and Monolith (50,653).
- Settings → Mega builds: Auto / Smooth / Balanced / Maximum (Maximum = classic physics, every block simulated), "stay real-time" or "slow motion" past the limit, a performance overlay, an X-ray view (frozen blue, moving orange, flying grey) and a benchmark that recommends a mode. Levels, dailies, duels and engineer always use Auto.
- Tested and not adopted: the multi-threaded Jolt physics engine. On 3,000 boxes it was 1.3–1.8× faster than Rapier with two threads, short of the 2× bar, and its stacks sagged at the same solver budget.

## 0.18.0 — Destruction dials

- New dial button beside the camera button in Free Play: seven dials for how everything explodes — Blast power (×0.25–5), Blast size (×0.5–3), Launch speed (×0.5–4), Projectile weight (×0.5–10), Shatter (×0.25–4), Debris lift (×0–2) and Chain reactions (×0.5–3) — plus big-blast slow motion (off / auto / always).
- Presets: Realistic, Arcade (the game as it always was), Action Movie, Chaos and Ludicrous. Any change shows as Custom; double-tap a slider to put it back to ×1.
- Per-weapon tuning: press and hold any weapon in the tray. Every one of the 93 weapons belongs to a family (thrown solid, bomb, timer bomb, volley, beam, sustained beam, strike, field, silly), and each family gets the sliders that make sense for it — Count for volleys (more meteors, more ducks), Reach for beams, Duration for storms and fields, Fuse for timer bombs. Tuned weapons get an orange dot in the tray. Per-weapon settings stack with the global dials.
- Every shot keeps the settings it was fired with, including bomblets, meteors, delayed strikes and storms, even if you change the dials while it is in the air.
- Fair play: Campaign, Daily, Duels and Engineer always play at Arcade settings, and the dial button hides there. Coins: full at Realistic or Arcade, half up to Action Movie, none beyond.
- Feel: big tuned blasts drop into a deep sub-bass rumble, shake harder and buzz the phone; shots faster than 80 m/s leave a streak.
- Safety caps so even Ludicrous stays playable: 220 m/s top speed, 40 m largest blast, 400 pieces per volley, 4,000 fracture chunks, and anything flung past 400 m is cleared. Fast bodies switch on continuous collision so they can’t tunnel through walls. If a device struggles at heavy settings, a one-time tip suggests lowering Shatter or Count.
- Bomb Lab: a new “Use my destruction dials” switch on the workbench (off by default). With non-Arcade dials, results are marked “Modified rules” and don’t set records.

## 0.17.0 — Bomb Lab

- New mode on the home screen: Bomb Lab. Design a bomb on the workbench, test it in a chamber, and read the instruments.
- Workbench: casing (steel, ceramic, glass — different shrapnel), filler (standard, incendiary, plasma, cryo, gravity), shape (sphere, shaped cone that blasts forward, ring that cuts sideways at one height), payload (cluster, nails, bouncers, second blast), delivery (placed with a Detonate button, dropped, thrown) and charge (1–5 kg). Live stat bars, a preview, names and up to 16 saved bombs.
- Six test chambers: concrete bunker, bank vault with gold bars, greenhouse, three-floor test house, bridge and a dummy field.
- Instruments: slow-motion detonation, then a report card — grade, damage %, blocks destroyed / knocked loose / standing, blast reach, furthest debris, top debris speed, fires, efficiency per kg (and gold bars unmoved in the vault) — plus a blast heatmap and a record per chamber.
- Lab bombs are free, so the lab gives no coins.

## 0.16.0 — Smoother big collapses, more realistic rubble

- Physics engine updated (Rapier 0.15): big collapses cost about 25–30% less (972 blocks: 15 → 10 ms per step; 2,960 blocks: 38 → 26 ms).
- Background physics is now on by default on phones with 4+ cores: physics runs on its own thread, so the screen and touch stay smooth while a big collapse is worked out. It falls back to the main thread automatically, and can be turned off in Settings.
- In big collapses (600+ moving blocks), rubble that has nearly stopped settles sooner, so a collapse gets cheaper as it lands (about 15% on a 3,000-block collapse).
- Broken pieces now look like jagged, chipped rubble instead of neat boxes (four shapes, drawn only — physics stays the same).
- Collapse dust: where a lot of mass hits the ground at once, a low dust cloud rolls out, coloured by the material.
- Tested and rejected: running physics at 30 steps a second halved the cost but let blocks sink into the ground, so it stays at 60.

## 0.15.0 — Doodle art style

- New art style, Doodle (Settings → Art style): the whole game drawn like a sketch on notebook paper. Wobbly ink outlines that redraw a few times a second like hand-drawn animation, flat crayon colour, pencil hatching in shadows, paper grain, and a ruled-paper sky with a red margin line. Night turns it into a chalkboard.
- The menus switch too: hand-lettered font, paper cards with ink outlines and wobbly corners, marker shadows, and highlighter yellow for whatever's selected.
- Classic stays the default; switch any time. Reduce motion stops the lines from re-drawing.

## 0.14.0 — Grid designer

- New Grid designer (Build Library → Create, or More build tools): draw a build from above on a grid you size yourself (4 to 48 each way). Each cell is a column of blocks.
- Tools: Paint (drag), Erase, Box and Circle (outline or filled), Fill, Raise and Lower one block, Layer (recolour one layer across many cells — stripes and windows), and Edit cell (set one column's height and material, and recolour any single block in it).
- 14 materials, mirror left/right, front/back or both, undo/redo, a live block count (limit 8,000), an autosaved draft and up to 24 named designs.
- Build it puts the design on the pad, centred, with the bottom edge of the grid facing you.

## 0.13.1 — Weapon crash fixes

- Fixed a crash (the "reload" screen) when using Golf Barrage, Javelin, Steel Girder, Falling Safe, Kitchen Sink, Flying Cow, Jelly Cube or Beach Ball: some sounds were played without a volume. Every sound now has a safe default and bad values are ignored instead of crashing.
- Fixed memory growing with every shot: projectile and effect models are now freed when they're gone, and the Repulsor Beam draws one beam instead of one per frame. This could make phones reset the graphics and reload during long sessions.
- New tests pick every one of the 93 weapons from the tray and fire it with a real press, on Chrome and on iPhone (Safari).

## 0.13.0 — 50 new weapons, bigger explosions

- 50 new weapons, 93 in all. Kinetic: Golf Barrage, Javelin, Saw Blade, Ball Bearings, Falling Safe, Boulder Avalanche, Cannon Volley, Steel Girder, Bowling Barrage, Giant Fist. Explosive: Mortar, MIRV, Landmines, Airstrike, Thermobaric, Firecrackers, Bouncing Bomb, Countdown Megabomb, Chain Bomb, Barrel Drop, Sonic Boom, Rocket Barrage. Elemental: Blizzard, Inferno, Hurricane, Quake Shell, Geyser, Sandstorm, Thermite, Thunderstorm, Ice Lance, Magma Flood. Exotic: White Hole, Time Bubble, Teleporter, Disintegrator, Gravity Well, Rod from God, Plasma Cannon, Repulsor Beam, Levitation Field, Quantum Scatter. Silly: Watermelon, Flying Cow, Jelly Cube, Confetti Cannon, Kitchen Sink, Snowball Volley, Beach Ball, Monster Tire.
- Explosions are bigger and more realistic: 30% more reach, a much harder push near the centre, more shattering, and a staged look — flash, an orange fireball with a white-hot core that cools as it swells, a shockwave, a dust ring racing along the ground, dirt clods, embers and a dark smoke plume that rises and lingers. Big blasts get a white screen flash and a delayed rumble. Effects scale with the graphics setting.

## 0.12.1 — Ten big builds

- Ten new mega builds of 2,000–3,000 blocks: Royal Castle, City Skyline, Sun Pyramid, Grand Colosseum, Labyrinth, Cathedral, Mega Dam, Domino Carpet (2,200 dominoes that fall row by row), Stone Forest and Office Grid. All tested to stand on their own with every block awake.

## 0.12.0 — Phase 2, Milestone 3: campaign, unlocks, engineer challenges

- Campaign worlds: the 50 Blorb levels are now five worlds (Timber Town, Stone Valley, Concrete City, Marble Heights, Golden Citadel) that open at 0, 12, 30, 50 and 75 stars. Worlds you've already played stay open.
- Five new demolition challenges on the ~1,000-block builds: Sky Tower Takedown, Wall Breaker, Arena Rumble, Ziggurat Blast and Bridge Down.
- Unlocks: premium materials unlock with total stars (Brick 5, Ice 10, Marble 20, Rubber 30, Steel 45, Crystal 60, Gold 80, Obsidian 100), with a message when one opens.
- Engineer challenges (Levels → Engineer): build at least a set height within a block budget, then an earthquake, boulders, a tornado or meteors test it. Stars for how much is still standing.

## 0.11.0 — Phase 2, Milestone 2: feel and scoring

- Destruction score: every toppled block scores by material and height, and chain reactions build a combo up to ×5. Live in the top bar, on level results, with a best score kept for every build and level.
- Impact feel: dust where heavy blocks hit the ground, a camera kick on big direct hits, and a beat of slow-motion with a rumble when a chain reaction takes off.
- Rubble settles: blocks that come to rest freeze into scenery until something hits them, so big collapses stop costing physics time. After a 5,000-block Citadel collapse, physics work drops about 20× within 20 seconds.
- Graphics tiers: High, Balanced and a new Light tier for older phones (no shadows, fewer effects). Auto picks one for your device and steps down if the game slows.
- Faster start: shaders compile behind the loading screen; shorter fade.
- Privacy: Settings → Share anonymous stats (on by default, nothing is sent yet), plus a clear note in Help → About & privacy.

## 0.10.0 — Phase 2, Milestone 1: performance core

- Fixed 60 Hz physics: the simulation always advances in exact 1/60 s steps, and drawing blends between steps, so 120 Hz screens and slow-motion stay smooth and slow phones behave the same as fast ones. Game timers (fuses, debris, breakage) follow the physics actually simulated.
- New physics engine layer: Rapier runs behind a small command protocol (engine.js) that works either on the main thread or in a Web Worker. Bonds and earthquakes no longer touch the engine directly.
- Background physics (beta): Settings → Graphics. In a 5,000-block collapse the main thread stays near 50 fps (it was under 5 fps in the same test). Off by default until real-phone numbers confirm it.
- Performance and usage stats: typical and slowest fps, worst frame, peak awake blocks, physics speed and a few key moments are counted on the device and included in feedback reports. Nothing is sent anywhere.
- Tests: worker mode (castle hit, Metropolis standing, earthquake with fused blocks) in Chrome and the iPhone engine; stability at 30 fps; stats in the report.

## 0.9.5 — ~1,000-block builds, material themes, steadier stacks

- Five new mega builds near 1,000 blocks: Sky Tower (972), Great Wall (883), Grand Arena (908), Desert Ziggurat (910) and Stone Viaduct (1,036). Mega builds are now listed smallest to largest.
- Material themes: pick a material in the Build Library (Original, Mixed, Stone, Wood, Glass, Ice, Steel, Gold, Marble, Brick, Concrete, Sand, Rubber, Crystal, Obsidian) and every build loads in it. In Build mode, More → Materials repaints whatever is on the pad, and Rebuild keeps the new material. TNT and dominoes keep their own material.
- Steadier stacks everywhere: preset layers and hand-placed blocks now sit flush (they used to float 4–5 mm apart, so a woken stack free-fell layer by layer and slammed together — the main cause of blocks sinking and bouncing). The physics engine also notices contacts a little further out.
- New tests: no overlapping blocks in any mega build, every new build stands with all blocks awake, material themes and the picker.

## 0.9.4 — Physics back to stable

- Fixed blocks sinking into the floor, bouncing and shooting up in every build. The cause was the "settle-to-sleep" speed-up from 0.9.2, which is removed.
- Back on the physics engine from 0.9.0 (Rapier 0.14). The faster 0.21 engine is shelved until it can be proven stable on iPhone.
- Kept: adaptive fracture detail, calm-rubble dormancy in 1,500+ block scenes, and shadows only redrawn when something moves.
- New stability tests run the real game loop at 60 and 120 fps in Chrome and in Safari's engine (iPhone).

## 0.9.3 — Stability fix

- Fixed builds collapsing on their own: blocks could sink into the floor and pop back up, knocking walls and whole builds down. Calm blocks now only go to sleep together with everything they touch.
- New test checks that builds stand on their own with every block awake.

## 0.9.2 — Performance

- Faster physics engine (Rapier 0.21 SIMD): about 1.8x faster on big collapses.
- Settled blocks go to sleep sooner, and calm rubble leaves the simulation, so a 5,000-block collapse runs with about half the active objects.
- Fracture detail scales with load, so explosions in huge builds no longer spike.
- Shadows are only redrawn when something moves.
- Needs iOS 16.4+ (or a current Chrome, Safari or Firefox); older browsers get a clear message.

## 0.9.0 — tester release (Nov 2026)
- Title screen, Home (Continue, Levels, Free play, Daily, Duels), pause menu, Settings and Help center.
- First-run intro cards, name, and the guided Training Yard; one-time tips for new features.
- Build Library: prefabs, mega builds, my builds and the AI Architect in one place.
- One design system: Nunito font, outline icons, shared sheets, buttons, chips, toasts and dialogs.
- Bottom dock with Build | Smash, tools and the tray; floating buttons reduced from ~25 to under 10.
- Settings: volume, vibration, graphics Auto/High/Light, reduce motion, camera arrows, name, export/import save, reset.
- Tester kit: Send feedback (GitHub, share or copy), crash screen, version and build number, privacy note, welcome page.
- Versioned save with migration; free-play build autosaves; Blorbs get an outline for color-blind players.
- Battery: rendering pauses in the background and drops to every other frame when nothing moves.
- Engineering: CSS split from the page, ESLint, Playwright tests in the repo, CI tests block deploys.

## Earlier
- Structural bonds (glue, weld, anchor), prefabs, Blueprint 2.0, AI builder edits and photo builds, camera modes.
- Builder 2.0 tools, 30 new weapons, new materials, blast effects.
- Duels, 50-level campaign, daily, Armory, fire, fracture, replay, PWA.
