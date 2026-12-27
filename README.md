# Glasswake

An original desert tower defense game for the browser. Protect the water refinery from 15 waves of
raiders. Towers on rock are safe. Towers on salt can reach better spots, but their noise draws the
Undertow, which wrecks your towers and crushes raiders.

## Run it

Needs [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints. `npm test` checks the rules and balance. `npm run build` makes a
`dist` folder that you can put on any web host.

## Change it

| To change | Edit |
|---|---|
| Prices, damage, noise, enemies, waves | `src/settings.ts` |
| Pictures | Replace a file in `src/art/`, keeping its name |
| The map and road | `src/sim/map.ts` |
| Colors and layout of the controls | `src/style.css` |
| The rules | `src/sim/game.ts` |
| How the map and effects are drawn | `src/ground.ts`, `src/scene.ts` |

The page updates as you save. After changing numbers, run `npm test`: it plays the whole game with a
scripted player and tells you if it has become unwinnable or too easy.

## Keys

`1`–`5` choose a building, `Esc` cancel, `U` upgrade, `N` next wave, `P` pause.

Image sources and licenses are in [CREDITS.md](CREDITS.md).
