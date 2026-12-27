/** All game rules. No drawing and no browser code, so it can be tested on its own. */
import {
  ENEMIES, EnemyKind, HEALTH_GROWTH, JAM_FIRE_RATE, Level, ROCK_INCOME_SHARE, SALT_FIRE_RATE, SELL_SHARE, START_GLASS, START_HULL,
  TOWERS, TowerKind, UNDERTOW, WAVES, WAVE_BONUS,
} from '../settings';
import { AIR_LENGTH, Point, ROAD_LENGTH, airPoint, roadPoint, terrainAt } from './map';

export interface Building extends Point {
  id: number;
  kind: TowerKind;
  level: number;
  spent: number;
  onSalt: boolean;
  /** Seconds until it can fire again. */
  wait: number;
  /** A jammer is slowing it down right now. */
  jammed: boolean;
  /** Recent noise, used by the Undertow to pick a target. */
  loudness: number;
}

export interface Enemy extends Point {
  id: number;
  kind: EnemyKind;
  health: number;
  maxHealth: number;
  speed: number;
  /** Distance travelled along the road, or along the flight line. */
  dist: number;
  slow: number;
}

export interface Hunt extends Point {
  /** Seconds until the strike. */
  timeLeft: number;
  bait: number;
}

export type Phase = 'build' | 'wave' | 'won' | 'lost';

export type GameEvent =
  | { type: 'shot'; id: number; kind: TowerKind; from: Point; to: Point; air: boolean }
  | { type: 'kill'; at: Point; kind: EnemyKind; reward: number }
  | { type: 'leak'; toll: number }
  | { type: 'hunt'; at: Point }
  | { type: 'strike'; at: Point; crushed: number; wrecked: number }
  | { type: 'waveCleared'; bonus: number };

const near = (a: Point, b: Point, r: number) => Math.hypot(a.x - b.x, a.y - b.y) <= r;
/** Longest slice of time simulated at once. A stalled browser tab pauses the game instead of skipping it. */
const MAX_STEP = 0.1;

export class Game {
  glass = START_GLASS;
  hull = START_HULL;
  /** Waves started so far. */
  wave = 0;
  phase: Phase = 'build';
  noise = 0;
  buildings: Building[] = [];
  enemies: Enemy[] = [];
  hunt: Hunt | null = null;

  private queue: { kind: EnemyKind; at: number }[] = [];
  private clock = 0;
  private nextId = 1;
  private events: GameEvent[] = [];

  get over() { return this.phase === 'won' || this.phase === 'lost'; }

  stats(b: Building): Level { return TOWERS[b.kind].levels[b.level]; }
  sellValue(b: Building) { return Math.floor(b.spent * SELL_SHARE); }
  upgradeCost(b: Building): number | null { return TOWERS[b.kind].levels[b.level + 1]?.cost ?? null; }

  /** Why this cannot be built here, or null if it can. */
  canBuild(kind: TowerKind, x: number, y: number): string | null {
    if (this.over) return 'The battle is over';
    const terrain = terrainAt(x, y);
    if (terrain !== 'salt' && terrain !== 'rock') return 'Build on salt or rock';
    if (this.buildings.some(b => b.x === x && b.y === y)) return 'Something is already here';
    if (kind === 'drum' && terrain !== 'salt') return 'Drums only work on salt';
    if (this.glass < TOWERS[kind].levels[0].cost) return 'Not enough glass';
    return null;
  }

  build(kind: TowerKind, x: number, y: number): Building | null {
    if (this.canBuild(kind, x, y)) return null;
    const cost = TOWERS[kind].levels[0].cost;
    this.glass -= cost;
    const b: Building = {
      id: this.nextId++, kind, x, y, level: 0, spent: cost,
      onSalt: terrainAt(x, y) === 'salt', wait: 0, jammed: false, loudness: 0,
    };
    this.buildings.push(b);
    return b;
  }

  upgrade(id: number): boolean {
    const b = this.buildings.find(o => o.id === id);
    const cost = b && this.upgradeCost(b);
    if (!b || !cost || this.over || this.glass < cost) return false;
    this.glass -= cost;
    b.spent += cost;
    b.level++;
    return true;
  }

  sell(id: number): boolean {
    const b = this.buildings.find(o => o.id === id);
    if (!b || this.over) return false;
    this.glass += this.sellValue(b);
    this.buildings = this.buildings.filter(o => o !== b);
    return true;
  }

  startWave(): boolean {
    if (this.phase !== 'build') return false;
    this.phase = 'wave';
    this.clock = 0;
    this.queue = WAVES[this.wave]
      .flatMap(g => Array.from({ length: g.count }, (_, i) => ({ kind: g.kind, at: g.delay + i * g.gap })))
      .sort((a, b) => a.at - b.at);
    this.wave++;
    return true;
  }

  /** Raiders not yet on the map in this wave. */
  get waiting() { return this.queue.length; }
  clearSpawns() { this.queue = []; }

  spawn(kind: EnemyKind): Enemy {
    const health = Math.round(ENEMIES[kind].health * HEALTH_GROWTH ** Math.max(0, this.wave - 1));
    const e: Enemy = {
      id: this.nextId++, kind, health, maxHealth: health, speed: ENEMIES[kind].speed, dist: 0, slow: 1, ...roadPoint(0),
    };
    this.enemies.push(e);
    return e;
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  tick(elapsed: number) {
    if (this.phase !== 'wave') return;
    const dt = Math.min(elapsed, MAX_STEP);
    this.clock += dt;
    while (this.queue.length && this.queue[0].at <= this.clock) this.spawn(this.queue.shift()!.kind);
    this.moveEnemies(dt);
    if (this.over) return;
    this.runBuildings(dt);
    this.runUndertow(dt);
    this.collectKills();
    if (!this.enemies.length && !this.queue.length) this.endWave();
  }

  private moveEnemies(dt: number) {
    const mists = this.buildings.filter(b => b.kind === 'mist');
    for (const e of this.enemies) {
      const flies = ENEMIES[e.kind].flies;
      e.slow = 1;
      if (!flies) {
        const here = roadPoint(e.dist);
        for (const m of mists) if (near(m, here, this.stats(m).range!)) e.slow = Math.min(e.slow, this.stats(m).slow!);
      }
      e.dist += e.speed * e.slow * dt;
      Object.assign(e, flies ? airPoint(e.dist) : roadPoint(e.dist));
    }
    const through = this.enemies.filter(e => this.progress(e) >= 1);
    if (!through.length) return;
    this.enemies = this.enemies.filter(e => !through.includes(e));
    const toll = through.reduce((sum, e) => sum + ENEMIES[e.kind].toll, 0);
    this.hull = Math.max(0, this.hull - toll);
    this.events.push({ type: 'leak', toll });
    if (this.hull === 0) this.phase = 'lost';
  }

  private progress(e: Enemy) { return e.dist / (ENEMIES[e.kind].flies ? AIR_LENGTH : ROAD_LENGTH); }

  private runBuildings(dt: number) {
    const jammers = this.enemies.filter(e => ENEMIES[e.kind].jams);
    for (const b of this.buildings) {
      const s = this.stats(b);
      b.jammed = !!s.damage && jammers.some(j => near(j, b, ENEMIES[j.kind].jams!));
      b.loudness = Math.max(0, b.loudness - UNDERTOW.fade * dt);
      this.addNoise(b, (s.hum ?? 0) * dt);
      if (s.income) this.glass += s.income * (b.onSalt ? 1 : ROCK_INCOME_SHARE) * dt;
      if (s.damage) this.fire(b, s, dt);
    }
  }

  private fire(b: Building, s: Level, dt: number) {
    b.wait -= dt * (b.onSalt ? SALT_FIRE_RATE : 1) * (b.jammed ? JAM_FIRE_RATE : 1);
    if (b.wait > 0) return;
    const info = TOWERS[b.kind];
    let target: Enemy | null = null;
    for (const e of this.enemies) {
      if (e.health <= 0 || !near(b, e, s.range!) || (ENEMIES[e.kind].flies && !info.hitsAir)) continue;
      if (!target || this.progress(e) > this.progress(target)) target = e;
    }
    if (!target) { b.wait = 0; return; }
    b.wait += s.reload!;
    const hits = s.splash
      ? this.enemies.filter(e => !ENEMIES[e.kind].flies && near(target, e, s.splash!))
      : [target];
    for (const e of hits) e.health -= Math.max(1, s.damage! - ENEMIES[e.kind].armor * (1 - info.pierce));
    this.addNoise(b, s.shotNoise ?? 0);
    this.events.push({
      type: 'shot', id: b.id, kind: b.kind, from: { x: b.x, y: b.y }, to: { x: target.x, y: target.y },
      air: ENEMIES[target.kind].flies,
    });
  }

  /** Rock swallows all noise. While the Undertow is hunting, the meter holds still. */
  private addNoise(b: Building, amount: number) {
    if (!b.onSalt) return;
    b.loudness += amount;
    if (!this.hunt) this.noise = Math.min(UNDERTOW.threshold, this.noise + amount);
  }

  private runUndertow(dt: number) {
    if (this.hunt) {
      this.hunt.timeLeft -= dt;
      if (this.hunt.timeLeft <= 0) this.strike(this.hunt);
      return;
    }
    if (this.noise >= UNDERTOW.threshold) {
      const salt = this.buildings.filter(b => b.onSalt);
      const drums = salt.filter(b => b.kind === 'drum');
      const [target] = (drums.length ? drums : salt).sort((a, b) => b.loudness - a.loudness);
      if (target) {
        this.hunt = { x: target.x, y: target.y, timeLeft: UNDERTOW.warning, bait: this.stats(target).bait ?? 1 };
        this.events.push({ type: 'hunt', at: { x: target.x, y: target.y } });
        return;
      }
    }
    this.noise = Math.max(0, this.noise - UNDERTOW.fade * dt);
  }

  private strike(hunt: Hunt) {
    const damage = UNDERTOW.damage * hunt.bait * UNDERTOW.damageGrowth ** Math.max(0, this.wave - 1);
    const crushed = this.enemies.filter(e => !ENEMIES[e.kind].flies && near(hunt, e, UNDERTOW.radius));
    for (const e of crushed) e.health -= damage;
    const wrecked = this.buildings.filter(b => b.onSalt && !this.stats(b).sturdy && near(hunt, b, UNDERTOW.radius));
    this.buildings = this.buildings.filter(b => !wrecked.includes(b));
    this.events.push({ type: 'strike', at: { x: hunt.x, y: hunt.y }, crushed: crushed.length, wrecked: wrecked.length });
    this.hunt = null;
    this.noise = 0;
    for (const b of this.buildings) b.loudness = 0;
  }

  private collectKills() {
    const dead = this.enemies.filter(e => e.health <= 0);
    if (!dead.length) return;
    for (const e of dead) {
      const reward = ENEMIES[e.kind].reward;
      this.glass += reward;
      this.events.push({ type: 'kill', at: { x: e.x, y: e.y }, kind: e.kind, reward });
    }
    this.enemies = this.enemies.filter(e => e.health > 0);
  }

  private endWave() {
    this.hunt = null;
    if (this.wave >= WAVES.length) { this.phase = 'won'; return; }
    const bonus = WAVE_BONUS.base + WAVE_BONUS.perWave * this.wave;
    this.glass += bonus;
    this.noise = 0;
    for (const b of this.buildings) b.jammed = false;
    this.phase = 'build';
    this.events.push({ type: 'waveCleared', bonus });
  }
}
