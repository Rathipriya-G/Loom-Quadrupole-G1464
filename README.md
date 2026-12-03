# G1464: Loom Quadrupole

A lightweight browser game foundation built with HTML5 Canvas, CSS, and vanilla JavaScript.

## Run

Open `index.html` in a modern browser. No build step or external dependencies are required.

The responsive canvas initializes on page load and resizes with its game container. The
tapestry loft is rendered on every animation frame and remains visible behind the accessible
title and controls screens.

## Controls

- **Play**: begin the first trial
- **Controls**: open the field guide and keyboard/mouse instructions
- **Sound**: toggle quiet, synthesized game tones on or off. Sound starts only after
  activating the control, and remains off by default. Node/field, launch, delivery, win, and
  loss cues use the browser's Web Audio API; if audio is unavailable, the game remains
  playable without sound.
- **Enter** or **Space**: begin, resume, continue to the next level, or retry
- **1 / 2**: directly select Node 1 or Node 2
- **Tab**: advance to the next node once per press; holding it does not repeat
- **Up / Down**: set the selected node's field direction
- **+ / -**: adjust the selected node's field strength
- **W / D / S / A**: toggle its top / right / bottom / left pole
- **Mouse**: click a node to select it, a pole to toggle it, the HUD arrow to reverse direction,
  or the strength bar to set power
- **Touch**: on compact or touch-enabled screens, open the in-game Touch controls panel to
  select nodes, set field direction and strength, and toggle each pole
- **Escape** or **P**: pause or resume; Escape returns to title from a result screen
- **R**: instantly restart from Level 1 with score, ions, fields, and level progress reset
- **T**: return to title from play, pause, or a result screen

Each node shows its selected/standby state and field orientation; the selected node is
outlined and its pole states and strength are shown in the HUD. Direct number selection and
single-step Tab cycling make rapid changes predictable. Menu buttons support normal keyboard
focus and activation.

## Levels

- **First Selvedge**: introductory, single-screen trial. Guide its fixed two-ion supply
  into A, then B. The woven warp is decorative; it does not tangle or obstruct ions.
- **Twin Current**: advanced single-screen trial with a longer serpentine tube, a faster
  four-ion supply, and active warp-thread curtains with narrow safe gaps. Use both
  quadrupole nodes to reposition between the hazards and alternate between A and B.

The output-balance HUD tracks actual ion entries independently: both chutes target 3
deliveries across the trials (one each in Level 1, two each in Level 2). Each ion must
cross the chute opening while moving forward and fit within its opening. Completion
requires both quotas and normalized chute throughput within tolerance: 25% in Level 1,
tightening to 15% in Level 2. The meter identifies which chute is over- or under-supplied
while the weave is in progress.

Each level has a clear win screen; the next level starts with Enter/Space. A lost ion ends the
attempt with its collision reason shown. Pausing freezes ion motion and game timers. Restart
clears the run and begins Level 1 immediately; return to title clears the run without starting.

Level 2 warns of two visible warp-thread curtains before launch. Their collisions are
swept against the ion's path; a strike ends the ion's run and applies the standard
50-point non-escape penalty. Level 1 has no active thread hazards.

## Game systems

`js/main.js` keeps the project dependency-free and groups the game into settings, state,
level, input, ion, field, collision, HUD, renderer, and animation-loop systems. Each of the
two field nodes has four independently switchable alternating poles and an adjustable
strength. Ions have bounded drift and field-driven motion, damping, a capped motion trail,
and guarded traveling/delivered/lost lifecycle states; only one ion can be active at a time.
Ions follow the level-specific drawn winding tube from its source to the quadrupole, where
chamber and chute-fork walls are checked before either output is scored. Escapes display a
red impact marker and a specific loss message. The `LoomGame.getSnapshot()` browser API
provides a read-only view of the current state, node settings, active ion properties, and
loss feedback.

Scoring records each ion's launch, accurate focus, delivery, escape, and loss once. A focused
ion earns 100–150 points based on alignment, a successful delivery earns 300, and an escape
loses 100 points (other losses subtract 50; score never drops below zero). HUD accuracy is
focused ions divided by launches; delivered progress tracks all six level objectives.
Output chute counts are separate from level scoring and are incremented only when an ion
actually crosses a chute opening.

The HUD shows the level, score, remaining ion supply, both chute counts, balance status,
active node and field orientation, and overall objective progress. Delivery, field changes,
collisions, escapes, hazards, wins, and losses produce colored feedback. At compact widths,
the detailed HUD moves to a readable status panel above the canvas to avoid scaling text into
overlapping or unreadable labels.

The canvas preserves its 960×540 logical scene at every size, letterboxing when the container
is not 16:9. Pointer input is mapped through the current canvas bounds and letterbox offsets;
the mobile touch panel provides full-size controls when on-canvas poles are too small to tap.
