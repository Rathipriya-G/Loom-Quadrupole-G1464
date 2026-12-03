# G1464: Loom Quadrupole

A lightweight browser game foundation built with HTML5 Canvas, CSS, and vanilla JavaScript.

## Run

Open `index.html` in a modern browser. No build step or external dependencies are required.

The responsive canvas initializes on page load and resizes with its game container. The
tapestry loft is rendered on every animation frame and remains visible behind the game UI.

## Controls

- **Enter** or **Space**: begin, resume, or weave again
- **Up / Down**: choose the quadrupole field direction
- **Escape** or **P**: pause or resume
- **R**: reset to the title screen

## Game systems

`js/main.js` keeps the project dependency-free and groups the game into settings, state,
level, input, ion, field, collision, HUD, renderer, and animation-loop systems. The
`LoomGame.getSnapshot()` browser API provides a read-only view of the current state.
