# Glasswake Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 15-wave browser tower defense game where noise on loose salt summons a burrowing predator.

**Architecture:** `src/sim` holds all rules, has no Phaser or DOM imports, and advances by `game.tick(dt)`, emitting events. `src/scene.ts` draws the sim with Phaser on an isometric grid. `src/hud.ts` is plain HTML controls.

**Tech Stack:** TypeScript, Phaser, Vite, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-27-glasswake-design.md`

## Global Constraints

- Costs, damage and waves live only in `src/settings.ts`; images live only in `src/art/`.
- No names, creatures, factions, art or music from Dune or any existing game.
- Third-party images must be free to use; source and license go in `CREDITS.md`.

## Rules settled here

- Time runs only while a wave is active, so harvesters cannot be farmed between waves.
- Rock muffles all noise. On salt, shots and running machines add noise; it fades steadily.
- At 100 noise the Undertow picks a drum if one is on salt, else the loudest salt building, and
  strikes after a 4 s warning. Salt buildings and ground raiders in range are hit; rock buildings and gliders are not.

## Review Focus

- Selling the hunted building during the warning: the strike still lands on that spot, with no crash.
- Restarting in the middle of a strike: everything resets.
- A slow or backgrounded tab returning a huge frame: enemies must not teleport past towers.
- Pressing "start wave" twice: only one wave starts.
- Building on the road, an occupied cell, off the map, or without funds: refused, nothing charged.

---

### Task 1: Rules engine
**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `src/settings.ts`, `src/sim/map.ts`, `src/sim/game.ts`; Test `tests/game.test.ts`

**Interfaces — Produces:** `class Game { glass; hull; wave; phase: 'build'|'wave'|'won'|'lost'; noise; buildings; enemies; hunt: Hunt|null; canBuild(kind,x,y): string|null; build(kind,x,y): Building|null; upgrade(id): boolean; sell(id): boolean; startWave(): boolean; tick(dt): void; drainEvents(): GameEvent[] }`, `terrainAt(x,y): 'salt'|'rock'|'road'|'base'|null`

- [ ] Write failing tests: placement, economy, targeting, slowing, air rules, noise, hunt, all Review Focus lines, win and loss
- [ ] Run `npx vitest run`; expect FAIL (modules missing)
- [ ] Implement; run again; expect PASS; commit

### Task 2: Balance
**Files:** Test `tests/balance.test.ts`; Modify `src/settings.ts`

- [ ] Tests: no towers loses by wave 3; a sensible scripted player reaches 15 and wins; bolt throwers alone do not win
- [ ] Tune settings until PASS; commit

### Task 3: Art
**Files:** Create `src/art/*`, `CREDITS.md`, `scripts/prepare_art.py`

- [ ] Crop and recolor Kenney Space Kit sprites (raiders crimson, rocks blue-grey), shrink one Poly Haven texture, draw the Undertow as original SVG; commit

### Task 4: Playable page
**Files:** Create `index.html`, `src/main.ts`, `src/scene.ts`, `src/hud.ts`, `src/style.css`, `README.md`

- [ ] Draw map, buildings, enemies, effects and the Undertow warning; controls for build, upgrade, sell, wave, pause, double speed and restart
- [ ] Drive it with Playwright using mouse and touch: build, upgrade, sell, pause, strike, lose, win, restart; look at desktop and phone screenshots; no console errors
- [ ] `npm run build` passes; commit
