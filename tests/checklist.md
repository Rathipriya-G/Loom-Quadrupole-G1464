# Loom Quadrupole (G1464) — Test Checklist

Zero-dependency verification checklist covering startup, controls, physics, collisions, scoring, levels, responsive layout, and accessibility.

## Automated Checks

1. **Static & Simulation Suite** (`python tests/verify.py`):
   - Resolves `css/style.css` and `js/main.js` references in `index.html`.
   - Verifies all `querySelector("#...")` targets in `js/main.js` exist in `index.html`.
   - Verifies accessibility landmarks (`skip-link`, `#a11y-announcer`, `#help-button`, `#controls-panel` dialog, `#game-canvas` `tabindex`), CSS `prefers-reduced-motion`, zero empty `catch` blocks, and JS brace/paren balance.
   - Parses `Settings` directly from `js/main.js` and verifies geometry invariants (chute openings, node bounds, hazard gap clearances).
   - Simulates full Level 1 (`A → B`) and Level 2 (`A → B → A → B`) completions at `dt = 1/60` and `dt = 0.05`, plus loss triggers (`tangled warp threads`, `chute fork wall`, `quadrupole chamber wall`, `misrouted`, `winding tube wall`), scoring, and `OutputBalance`.

2. **Interactive Browser Runner** (`tests/runner.html` served over local HTTP, e.g. `python -m http.server`):
   - Startup snapshot (`state === "title"`, `levelNumber === 1`, `score === 0`, `soundEnabled === false`).
   - Help overlay (`H` / `?` / `#help-button` / `Esc`) opens and closes without advancing `elapsed`, launching ions, or changing `state`.
   - Field controls (`1`, `2`, `Tab`, `ArrowUp`, `ArrowDown`, `+`, `-`, `W/A/S/D`, last-pole lock, canvas `click` hit-testing).
   - Ion launch, winding tube travel, and trail growth (`activeIons === 1`, `trailLength > 0`).
   - Pause/Resume (`Esc`, `P`, `#pause-button`) freezes `elapsed` and ion `(x, y)`.
   - Sound toggle (`M`, `#sound-button`, `#header-sound-button`) syncs `aria-pressed` and `LoomGame.getSnapshot().soundEnabled`.
   - Restart (`R`) resets score, chutes, level, and fields back to Level 1; Return to Title (`T`) returns to `#title-screen`.
   - Responsive resize (`>= 760px` wide HUD vs `< 760px` `#game-status-hud` and `#touch-controls`).

## Manual Browser Spot-Check

- [ ] **Startup**: Title screen visible over live loft backdrop; `Sound: Off`; `Play`, `Controls`, `Sound` focusable via `Tab`.
- [ ] **Controls & Field Switching**: `1`/`2` and `Tab` switch Node 1 / Node 2; `↑`/`↓` flips direction; `+`/`-` tunes `65%–135%`; `W/D/S/A` toggles poles (refusing to turn off the last pole with a warning message); mouse clicks on nodes/poles/HUD arrow/strength bar work.
- [ ] **Ion Movement & Trails**: Smooth motion along `TubeRoute` (Level 1) and `AdvancedTubeRoute` (Level 2); smooth glowing trail; no trail/particle glitches.
- [ ] **Collisions & Scoring**: Wall/fork/hazard hits display red impact marker, specific loss reason, and subtract `100` (escape) or `50` (other loss), floored at `0`. Focus bonus (`100–150`) and delivery (`+300`) award once per ion.
- [ ] **Level 1 (`First Selvedge`)**: Deliver Ion 1 to Chute A (`1/3`) and Ion 2 to Chute B (`1/3`); verify `LEVEL 1 WON` screen and `Enter`/`Space` advance to Level 2.
- [ ] **Level 2 (`Twin Current`)**: Verify pulsing warp-thread warning and 2 curtains; deliver `A → B → A → B` cleanly through gaps; verify `3/3` in both chutes (`15%` tolerance) and `TWIN CURRENT COMPLETE`.
- [ ] **Pause / Resume / Restart / Title / Resize**: `Esc`/`P` freezes ion & timer; `R` restarts immediately; `T` returns to title; resizing across `760px` switches between canvas HUD and compact `#game-status-hud` + `#touch-controls` cleanly.
