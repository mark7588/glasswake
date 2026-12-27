import { describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { MAP_H, MAP_W, roadPoint, ROAD_LENGTH, terrainAt } from '../src/sim/map';
import { START_HULL, TOWERS, TowerKind } from '../src/settings';

/** How much road a tower here would cover: a stand-in for a player's sense of a good spot. */
const cover = (x: number, y: number, range: number) => {
  let n = 0;
  for (let d = 0; d < ROAD_LENGTH; d += 0.25) { const p = roadPoint(d); if (Math.hypot(p.x - x, p.y - y) <= range) n++; }
  return n;
};
const spots = (kind: TowerKind, where: string) => {
  const out: { x: number; y: number; v: number }[] = [];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
    if (terrainAt(x, y) === where) out.push({ x, y, v: cover(x, y, TOWERS[kind].levels[0].range ?? 2) });
  return out.sort((a, b) => b.v - a.v);
};

/** Repeats a shopping list between waves, upgrading when the list says so. */
function play(list: string[], where: Record<string, string>) {
  const g = new Game();
  let i = 0, strikes = 0;
  const shop = () => {
    for (let guard = 0; guard < 50; guard++) {
      const item = list[Math.min(i, list.length - 1)];
      let ok = false;
      if (item === 'up') {
        const b = g.buildings.filter(o => g.upgradeCost(o)).sort((a, c) => a.level - c.level || a.id - c.id)[0];
        ok = !!b && g.upgrade(b.id);
        if (!b) ok = true;
      } else {
        const kind = item as TowerKind;
        const s = (kind === 'harvester' ? spots(kind, where[kind]).reverse() : spots(kind, where[kind]))
          .find(p => !g.buildings.some(b => b.x === p.x && b.y === p.y));
        ok = !s || !!g.build(kind, s.x, s.y);
      }
      if (!ok) return;
      if (i < list.length - 1) i++;
    }
  };
  while (!g.over) {
    shop();
    g.startWave();
    for (let t = 0; g.phase === 'wave' && t < 20000; t++) {
      g.tick(0.05);
      if (t % 40 === 0) shop();
    }
    strikes += g.drainEvents().filter(e => e.type === 'strike').length;
  }
  return { phase: g.phase, wave: g.wave, hull: g.hull, strikes, left: Math.round(g.glass) };
}
const rock = { bolt: 'rock', cannon: 'rock', mist: 'rock', harvester: 'rock' };
const salt = { bolt: 'salt', cannon: 'salt', mist: 'salt', harvester: 'salt' };
const MIX = ['bolt', 'bolt', 'bolt', 'cannon', 'harvester', 'mist', 'bolt', 'cannon', 'up', 'up', 'bolt', 'up', 'cannon', 'up', 'up',
  'bolt', 'up', 'up', 'cannon', 'up', 'up', 'bolt', 'up', 'up', 'up', 'up'];
/** Keeps adding towers instead of stopping once the first plan is built. */
const GROWING = [...MIX, ...Array.from({ length: 6 }, () => ['bolt', 'up', 'up', 'cannon', 'up', 'up']).flat()];

describe('balance', () => {
  it('no towers loses by wave 3', () => {
    const g = new Game();
    while (!g.over) { g.startWave(); for (let i = 0; g.phase === 'wave' && i < 9999; i++) g.tick(0.1); }
    expect(g.phase).toBe('lost');
    expect(g.wave).toBeLessThanOrEqual(3);
  });
  it('a varied defense that keeps growing can win, but not untouched', () => {
    const r = play(GROWING, rock); console.log('mixed rock', r);
    expect(r.phase).toBe('won');
    expect(r.hull).toBeLessThan(START_HULL);
  });
  it('a defense that stops growing falls in the last waves', () => {
    const r = play(MIX, rock); console.log('mixed, no growth', r);
    expect(r.phase).toBe('lost');
    expect(r.wave).toBeGreaterThanOrEqual(12);
  });
  it('the same defense carelessly on salt gets the Undertow', () => {
    const r = play(MIX, salt); console.log('mixed salt', r);
    expect(r.strikes).toBeGreaterThan(0);
  });
  it('bolt throwers alone do not win', () => {
    const r = play(['bolt', 'bolt', 'bolt', 'bolt', 'up', 'up', 'bolt', 'up', 'bolt', 'up', 'bolt', 'up'], rock); console.log('bolts', r);
    expect(r.phase).toBe('lost');
  });
});
