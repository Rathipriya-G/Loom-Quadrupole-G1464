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
- **Sound**: toggle synthesized game tones on or off
- **Enter** or **Space**: begin, resume, continue, or weave again
- **Up / Down**: tune the quadrupole field toward chute A / B
- **Mouse**: click the upper or lower quadrupole pole to tune its field
- **Escape** or **P**: pause or resume
- **R**: reset to the title screen

## Levels

- **First Selvedge**: route one focused ion into the upper A chute.
- **Twin Current**: balance two ions in sequence through A, then B.

## Game systems

`js/main.js` keeps the project dependency-free and groups the game into settings, state,
level, input, ion, field, collision, HUD, renderer, and animation-loop systems. The
`LoomGame.getSnapshot()` browser API provides a read-only view of the current state.
