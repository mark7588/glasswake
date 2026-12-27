# Glasswake: design

Status: approved in conversation, 2026-12-27.

## Intent
A web tower defense game with the feel of epic desert science fiction, where the
desert itself is the most dangerous thing on the map. The owner should find it
easy to rebalance and re-skin.

## Goals
- Protect a water refinery on a cobalt-and-white salt desert through 15 waves.
- Raiders follow a winding canyon road. Towers go on firm rock (safe) or loose salt (better positions, risky).
- Every tower makes noise. Noise on loose salt draws the Undertow, a broad, finned,
  armor-plated burrower that wrecks towers and also crushes raiders. Avoid it or bait it.
- Harvesters earn more on salt, but are loud.
- Towers: Bolt Thrower (quiet), Cannon (loud), Mist Sprayer (slows), Decoy Drum (lures). Two upgrades each.
- Enemies: Skiff (fast), Crawler (armored), Glider (flying), and a boss every fifth wave.
- Mouse and touch; pause, double speed, restart.

## Non-goals
Accounts, multiplayer, saves, several maps, mobile app packaging.

## Anti-goals
Using names, creatures, factions, art or music from Dune or any existing game.

## Constraints
- Costs, damage and waves live in one settings file; images live in one folder.
- Third-party images must be free to use, with source and license recorded.

## Approaches
1. **Phaser + TypeScript + Vite (picked).** Mature 2D engine: input, scaling, sprites, scenes. Larger download.
2. Plain canvas. No dependency, but input, scaling and effects are all hand-made, so harder to change.
3. Godot web export. Good editor, but heavier and needs a separate tool to change anything.

## Builder's calls
- Rules live in a simulation with no Phaser imports, so they can be tested quickly; Phaser only draws and takes input.
- Gliders ignore the road and the Undertow; Mist and Cannon cannot hit them.
- The Undertow gives a visible warning before it strikes.
- Art that cannot be sourced is drawn as original SVG.

## Changes after first play (requested by the owner)
- Every wave has more raiders. Two stronger ground raiders join from wave 6: the Breaker (thick
  armor) and the Jammer (halves the fire rate of weapons near it).
- The Undertow hits every ground raider in its radius for twice the first release's damage, whatever it came for.
- Bolt Thrower and Cannon range is 1.5 times larger; Mist Sprayer range and the Undertow's radius about 1.25 times.
- Builder's calls: weapons on salt fire 25% faster, because longer range removed the old reason to
  risk salt; the next wave is shown before it starts, with advice on new raiders.
