import { beforeEach, describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { AIR_LENGTH, BASE, MAP_H, MAP_W, ROAD, ROAD_LENGTH, roadPoint, terrainAt } from '../src/sim/map';
import { ENEMIES, JAM_FIRE_RATE, SALT_FIRE_RATE, SELL_SHARE, START_GLASS, TOWERS, UNDERTOW, WAVES } from '../src/settings';

let game: Game;
beforeEach(() => { game = new Game(); game.glass = 10000; });
const run = (seconds: number, step = 0.05) => { for (let t = 0; t < seconds; t += step) game.tick(step); };
/** A running wave with no scheduled raiders, so tests control the board. */
const quietWave = () => { game.startWave(); game.clearSpawns(); game.spawn('boss').speed = 0; };
// (5,3) is salt beside the road; (5,4) is rock; (1,4) is rock beside the road.
const SALT = { x: 5, y: 3 }, ROCK = { x: 5, y: 4 };

describe('map', () => {
  it('has the terrain the tests rely on', () => {
    expect(terrainAt(SALT.x, SALT.y)).toBe('salt');
    expect(terrainAt(ROCK.x, ROCK.y)).toBe('rock');
    expect(terrainAt(4, 3)).toBe('road');
    expect(terrainAt(BASE.x, BASE.y)).toBe('base');
    expect(terrainAt(-1, 0)).toBeNull();
    expect(terrainAt(MAP_W, MAP_H)).toBeNull();
  });
  it('blocks the ground the refinery stands on', () => {
    for (const [x, y] of [[17, 9], [16, 10], [17, 10]]) expect(terrainAt(x, y)).toBe('base');
  });
  it('walks the road from entrance to refinery', () => {
    expect(roadPoint(0)).toEqual(ROAD[0]);
    expect(roadPoint(ROAD_LENGTH)).toEqual(BASE);
  });
});

describe('building', () => {
  it('charges the price and starts with the configured money', () => {
    expect(new Game().glass).toBe(START_GLASS);
    expect(game.build('bolt', SALT.x, SALT.y)).not.toBeNull();
    expect(game.glass).toBe(10000 - TOWERS.bolt.levels[0].cost);
  });
  it.each([['road', 4, 3], ['refinery', BASE.x, BASE.y], ['off the map', -1, 0], ['between cells', 0.5, 0]])(
    'refuses %s and charges nothing', (_n, x, y) => {
      expect(game.build('bolt', x, y)).toBeNull();
      expect(game.glass).toBe(10000);
    });
  it('refuses an occupied cell', () => {
    game.build('bolt', SALT.x, SALT.y);
    expect(game.build('mist', SALT.x, SALT.y)).toBeNull();
    expect(game.buildings).toHaveLength(1);
  });
  it('refuses when money is short', () => {
    game.glass = TOWERS.bolt.levels[0].cost - 1;
    expect(game.build('bolt', SALT.x, SALT.y)).toBeNull();
  });
  it('allows drums only on salt', () => {
    expect(game.build('drum', ROCK.x, ROCK.y)).toBeNull();
    expect(game.build('drum', SALT.x, SALT.y)).not.toBeNull();
  });
  it('upgrades twice, then no further', () => {
    const b = game.build('bolt', SALT.x, SALT.y)!;
    expect([game.upgrade(b.id), game.upgrade(b.id), game.upgrade(b.id)]).toEqual([true, true, false]);
    expect(b.level).toBe(2);
  });
  it('refunds a share of everything spent', () => {
    const b = game.build('bolt', SALT.x, SALT.y)!;
    game.upgrade(b.id);
    const spent = TOWERS.bolt.levels[0].cost + TOWERS.bolt.levels[1].cost;
    expect(game.sell(b.id)).toBe(true);
    expect(game.glass).toBe(10000 - spent + Math.floor(spent * SELL_SHARE));
    expect(game.sell(b.id)).toBe(false);
  });
});

describe('waves', () => {
  it('has 15 waves with a boss every fifth', () => {
    expect(WAVES).toHaveLength(15);
    WAVES.forEach((w, i) => expect(w.some(x => x.kind === 'boss')).toBe((i + 1) % 5 === 0));
  });
  it('sends more raiders than the first release in every wave', () => {
    const before = [7, 11, 11, 14, 11, 13, 22, 18, 24, 12, 38, 28, 36, 54, 32];
    WAVES.forEach((w, i) => expect(w.reduce((n, x) => n + x.count, 0), `wave ${i + 1}`).toBeGreaterThan(before[i]));
  });
  it('sends the stronger ground raiders from the middle waves on', () => {
    for (const kind of ['breaker', 'jammer'] as const) {
      expect(ENEMIES[kind].flies).toBe(false);
      expect(ENEMIES[kind].health).toBeGreaterThan(ENEMIES.crawler.health);
      expect(WAVES.filter(w => w.some(x => x.kind === kind)).length).toBeGreaterThanOrEqual(4);
    }
  });
  it('starts only one wave when pressed twice', () => {
    expect([game.startWave(), game.startWave()]).toEqual([true, false]);
    expect(game.wave).toBe(1);
  });
  it('spawns everything, charges the toll and returns to building', () => {
    game.hull = 1000;
    game.startWave();
    run(60);
    expect(game.hull).toBe(1000 - WAVES[0][0].count * ENEMIES.skiff.toll);
    expect(game.phase).toBe('build');
  });
  it('is lost at zero refinery health, and then stands still', () => {
    game.hull = 1;
    game.startWave();
    run(60);
    expect(game.phase).toBe('lost');
    expect(game.hull).toBe(0);
    expect(game.startWave()).toBe(false);
    expect(game.build('bolt', SALT.x, SALT.y)).toBeNull();
  });
  it('is won after the last wave', () => {
    game.wave = WAVES.length - 1;
    game.startWave(); game.clearSpawns();
    game.tick(0.05);
    expect(game.phase).toBe('won');
  });
  it('does not let raiders skip past towers after a huge frame', () => {
    game.startWave();
    game.tick(300);
    expect(game.hull).toBe(20);
    expect(game.phase).toBe('wave');
  });
});

describe('towers', () => {
  it('shoot the raider that is furthest along', () => {
    game.build('bolt', SALT.x, SALT.y);
    quietWave(); game.enemies.length = 0;
    const back = game.spawn('crawler'), front = game.spawn('crawler');
    back.speed = front.speed = 0; back.dist = 3; front.dist = 4;
    game.tick(0.05);
    expect(front.health).toBeLessThan(front.maxHealth);
    expect(back.health).toBe(back.maxHealth);
  });
  it('bolts lose damage to armor, cannons do not', () => {
    game.build('cannon', SALT.x, SALT.y);
    quietWave(); game.enemies.length = 0;
    const c = game.spawn('crawler'); c.speed = 0; c.dist = 4;
    game.tick(0.05);
    expect(c.maxHealth - c.health).toBeCloseTo(TOWERS.cannon.levels[0].damage!);
    game = new Game(); game.build('bolt', SALT.x, SALT.y);
    quietWave(); game.enemies.length = 0;
    const d = game.spawn('crawler'); d.speed = 0; d.dist = 4;
    game.tick(0.05);
    expect(d.maxHealth - d.health).toBeCloseTo(TOWERS.bolt.levels[0].damage! - ENEMIES.crawler.armor);
  });
  it('only bolts can hit gliders', () => {
    for (const kind of ['cannon', 'mist', 'bolt'] as const) {
      game = new Game(); game.glass = 1000;
      game.build(kind, 5, 5);
      quietWave(); game.enemies.length = 0;
      const e = game.spawn('glider'); e.dist = AIR_LENGTH * 0.3; const before = e.dist;
      game.tick(0.05);
      expect(e.health < e.maxHealth, kind).toBe(kind === 'bolt');
      expect(e.dist - before).toBeCloseTo(ENEMIES.glider.speed * 0.05);
    }
  });
  it('reach 1.5 times as far as in the first release', () => {
    expect(TOWERS.bolt.levels.map(l => l.range)).toEqual([4.05, 4.5, 5.1]);
    expect(TOWERS.cannon.levels.map(l => l.range)).toEqual([4.35, 4.8, 5.4]);
  });
  /** Shots fired in 20 seconds at a target that cannot die. */
  const shots = (at: { x: number; y: number }, jammer?: number) => {
    game = new Game(); game.build('bolt', at.x, at.y);
    quietWave(); game.enemies.length = 0;
    const e = game.spawn('boss'); e.speed = 0; e.dist = 4; e.health = e.maxHealth = 1e9;
    if (jammer !== undefined) { const j = game.spawn('jammer'); j.speed = 0; j.dist = jammer; j.health = j.maxHealth = 1e9; }
    run(20);
    return game.drainEvents().filter(v => v.type === 'shot').length;
  };
  it('fire faster on salt', () => {
    expect(shots(SALT) / shots(ROCK)).toBeCloseTo(SALT_FIRE_RATE, 1);
  });
  it('fire slower near a jammer, and recover out of its reach', () => {
    expect(shots(ROCK, 4) / shots(ROCK)).toBeCloseTo(JAM_FIRE_RATE, 1);
    expect(shots(ROCK, 20)).toBe(shots(ROCK));
  });
  it('mist slows ground raiders', () => {
    game.build('mist', SALT.x, SALT.y);
    quietWave(); game.enemies.length = 0;
    const e = game.spawn('skiff'); e.dist = 4;
    game.tick(0.05);
    expect(e.dist - 4).toBeCloseTo(ENEMIES.skiff.speed * 0.05 * TOWERS.mist.levels[0].slow!);
  });
  it('kills pay a reward once', () => {
    quietWave(); game.enemies.length = 0;
    game.spawn('boss').speed = 0;
    game.build('cannon', SALT.x, SALT.y);
    const a = game.spawn('skiff'); a.health = 1; a.dist = 4; a.speed = 0;
    const before = game.glass;
    game.tick(0.05);
    expect(game.glass).toBe(before + ENEMIES.skiff.reward);
    expect(game.enemies).not.toContain(a);
  });
  it('harvesters earn only during waves, and double on salt', () => {
    game.build('harvester', 0, 0);
    let before = game.glass;
    run(5);
    expect(game.glass).toBe(before);
    quietWave(); before = game.glass; run(5);
    const salt = game.glass - before;
    game = new Game(); game.build('harvester', ROCK.x, ROCK.y);
    quietWave(); before = game.glass; run(5);
    expect(salt / (game.glass - before)).toBeCloseTo(2, 1);
  });
});

describe('the Undertow', () => {
  const summon = () => { game.noise = UNDERTOW.threshold; game.tick(0.05); };
  it('is never drawn by buildings on rock', () => {
    game.build('harvester', ROCK.x, ROCK.y);
    quietWave(); run(30);
    expect(game.noise).toBe(0);
  });
  it('noise builds on salt and fades when quiet', () => {
    const d = game.build('drum', SALT.x, SALT.y)!;
    quietWave(); run(5);
    const loud = game.noise;
    expect(loud).toBeCloseTo((TOWERS.drum.levels[0].hum! - UNDERTOW.fade) * 5, 0);
    game.sell(d.id); run(2);
    expect(game.noise).toBeLessThan(loud);
  });
  it('gives a full warning, then wrecks salt buildings and raiders but spares rock and gliders', () => {
    const onSalt = game.build('harvester', SALT.x, SALT.y)!;
    const onRock = game.build('harvester', ROCK.x, ROCK.y)!;
    quietWave(); game.enemies.length = 0;
    const ground = game.spawn('boss'), air = game.spawn('glider');
    ground.dist = 4; ground.speed = 0; ground.health = ground.maxHealth = 1e6; air.speed = 0; air.dist = AIR_LENGTH * 0.27;
    summon();
    expect(game.hunt).toMatchObject(SALT);
    run(UNDERTOW.warning - 0.2);
    expect(game.buildings).toContain(onSalt);
    run(0.4);
    expect(game.hunt).toBeNull();
    expect(game.buildings).toEqual([onRock]);
    expect(ground.maxHealth - ground.health).toBeCloseTo(UNDERTOW.damage);
    expect(air.health).toBe(air.maxHealth);
    expect(game.noise).toBeLessThan(5);
  });
  it('hits raiders twice as hard as in the first release, even when it came for a weapon', () => {
    game.build('cannon', SALT.x, SALT.y);
    quietWave(); game.enemies.length = 0;
    const e = game.spawn('boss'); e.speed = 0; e.dist = 4; e.health = e.maxHealth = 1e6;
    summon(); game.buildings[0].wait = 1e9; const before = e.health;
    run(UNDERTOW.warning + 0.1);
    expect(UNDERTOW.damage).toBe(520);
    expect(before - e.health).toBeCloseTo(520);
    expect(game.buildings).toHaveLength(0);
  });
  it('prefers a drum over a louder building', () => {
    game.build('harvester', 0, 0)!.loudness = 999;
    game.build('drum', SALT.x, SALT.y);
    quietWave(); summon();
    expect(game.hunt).toMatchObject(SALT);
  });
  it('spares a fully upgraded drum', () => {
    const d = game.build('drum', SALT.x, SALT.y)!;
    game.upgrade(d.id); game.upgrade(d.id);
    quietWave(); summon(); run(UNDERTOW.warning + 0.1);
    expect(game.buildings).toContain(d);
  });
  it('still strikes the spot if the target is sold during the warning', () => {
    const d = game.build('drum', SALT.x, SALT.y)!;
    quietWave(); game.enemies[0].dist = 4; summon(); game.sell(d.id);
    run(UNDERTOW.warning + 0.1);
    expect(game.hunt).toBeNull();
    expect(game.enemies[0].health).toBeLessThan(game.enemies[0].maxHealth);
  });
  it('a hunt under way when the wave ends finishes without charging the next wave', () => {
    game.build('harvester', 0, 0);
    quietWave(); summon(); game.enemies.length = 0; game.tick(0.05);
    expect(game.phase).toBe('build');
    expect(game.hunt).toBeNull();
  });
});
