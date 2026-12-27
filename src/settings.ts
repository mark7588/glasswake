/**
 * GAME SETTINGS: change numbers here to rebalance the game.
 * Distances are in map cells, times in seconds, money in "glass".
 */

export type TowerKind = 'bolt' | 'cannon' | 'mist' | 'drum' | 'harvester';
export type EnemyKind = 'skiff' | 'crawler' | 'glider' | 'breaker' | 'jammer' | 'boss';

export const START_GLASS = 220;
export const START_HULL = 20;
/** Selling returns this share of everything spent on a building. */
export const SELL_SHARE = 0.7;
/** Reward for clearing a wave: base + perWave x wave number. */
export const WAVE_BONUS = { base: 25, perWave: 5 };

/** One entry per level: [as built, first upgrade, second upgrade]. */
export interface Level {
  cost: number;
  range?: number;
  damage?: number;
  /** Seconds between shots. */
  reload?: number;
  /** Cannon only: blast radius. */
  splash?: number;
  /** Mist only: speed multiplier (0.6 = 40% slower). */
  slow?: number;
  /** Harvester only: glass per second on salt, while a wave is running. */
  income?: number;
  /** Noise added per shot. */
  shotNoise?: number;
  /** Noise added every second. */
  hum?: number;
  /** Drum only: Undertow damage multiplier when this drum is the target. */
  bait?: number;
  /** Drum only: is not destroyed by the Undertow. */
  sturdy?: boolean;
}

export interface TowerInfo {
  name: string;
  blurb: string;
  hitsAir: boolean;
  /** Shots ignore this share of armor. */
  pierce: number;
  levels: [Level, Level, Level];
}

export const TOWERS: Record<TowerKind, TowerInfo> = {
  bolt: {
    name: 'Bolt Thrower',
    blurb: 'Quiet. Hits ground and air, weak against armor.',
    hitsAir: true,
    pierce: 0,
    levels: [
      { cost: 60, range: 4.05, damage: 11, reload: 0.7, shotNoise: 0.5 },
      { cost: 55, range: 4.5, damage: 19, reload: 0.62, shotNoise: 0.5 },
      { cost: 110, range: 5.1, damage: 34, reload: 0.52, shotNoise: 0.5 },
    ],
  },
  cannon: {
    name: 'Cannon',
    blurb: 'Loud. Blasts groups and ignores armor. Ground only.',
    hitsAir: false,
    pierce: 1,
    levels: [
      { cost: 110, range: 4.35, damage: 34, reload: 1.9, splash: 0.9, shotNoise: 5 },
      { cost: 95, range: 4.8, damage: 60, reload: 1.8, splash: 1.0, shotNoise: 5.5 },
      { cost: 180, range: 5.4, damage: 110, reload: 1.6, splash: 1.2, shotNoise: 6 },
    ],
  },
  mist: {
    name: 'Mist Sprayer',
    blurb: 'Slows every ground raider in range. No damage.',
    hitsAir: false,
    pierce: 0,
    levels: [
      { cost: 75, range: 2.5, slow: 0.65, hum: 0.6 },
      { cost: 60, range: 2.9, slow: 0.52, hum: 0.6 },
      { cost: 100, range: 3.4, slow: 0.4, hum: 0.6 },
    ],
  },
  drum: {
    name: 'Decoy Drum',
    blurb: 'Salt only. Calls the Undertow to itself. Place it by the road.',
    hitsAir: false,
    pierce: 0,
    levels: [
      { cost: 50, hum: 6, bait: 1 },
      { cost: 45, hum: 7, bait: 1.5 },
      { cost: 90, hum: 8, bait: 2, sturdy: true },
    ],
  },
  harvester: {
    name: 'Harvester',
    blurb: 'Earns glass during waves. Double pay on salt, but it hums.',
    hitsAir: false,
    pierce: 0,
    levels: [
      { cost: 80, income: 1.8, hum: 1.5 },
      { cost: 70, income: 3.2, hum: 1.8 },
      { cost: 120, income: 5.2, hum: 2.2 },
    ],
  },
};

/** Weapons on open salt fire this many times as fast: the reward for risking the noise. */
export const SALT_FIRE_RATE = 1.25;

/** Harvesters on rock earn this share of their salt income. */
export const ROCK_INCOME_SHARE = 0.5;

export interface EnemyInfo {
  name: string;
  health: number;
  speed: number;
  /** Taken off every hit, down to a minimum of 1 damage. */
  armor: number;
  reward: number;
  /** Refinery health lost if it gets through. */
  toll: number;
  flies: boolean;
  /** Weapons within this many cells fire more slowly. See JAM_FIRE_RATE. */
  jams?: number;
}

/** Weapons near a jammer fire at this share of their normal speed. */
export const JAM_FIRE_RATE = 0.5;

export const ENEMIES: Record<EnemyKind, EnemyInfo> = {
  skiff: { name: 'Skiff', health: 42, speed: 1.5, armor: 0, reward: 6, toll: 1, flies: false },
  crawler: { name: 'Crawler', health: 120, speed: 0.75, armor: 8, reward: 12, toll: 2, flies: false },
  glider: { name: 'Glider', health: 55, speed: 1.15, armor: 0, reward: 9, toll: 1, flies: true },
  breaker: { name: 'Breaker', health: 300, speed: 0.6, armor: 14, reward: 24, toll: 3, flies: false },
  jammer: { name: 'Jammer', health: 170, speed: 0.8, armor: 4, reward: 20, toll: 2, flies: false, jams: 2.6 },
  boss: { name: 'Siege Hauler', health: 850, speed: 0.5, armor: 12, reward: 90, toll: 10, flies: false },
};

/** Enemy health is multiplied by this for each wave after the first. */
export const HEALTH_GROWTH = 1.13;

/** Each group: which raider, how many, seconds between them, seconds before the group starts. */
export interface Group {
  kind: EnemyKind;
  count: number;
  gap: number;
  delay: number;
}
const g = (kind: EnemyKind, count: number, gap: number, delay = 0): Group => ({ kind, count, gap, delay });

export const WAVES: Group[][] = [
  [g('skiff', 10, 1.09)],
  [g('skiff', 16, 0.82)],
  [g('skiff', 12, 0.74), g('crawler', 5, 1.8, 5)],
  [g('glider', 10, 1.09), g('skiff', 13, 0.7, 4)],
  [g('boss', 1, 1), g('skiff', 17, 0.67, 3)],
  [g('crawler', 13, 1.14), g('glider', 10, 0.93, 5), g('breaker', 1, 0.71, 9)],
  [g('skiff', 41, 0.34), g('jammer', 3, 3.42, 3)],
  [g('glider', 23, 0.62), g('crawler', 12, 1.05, 4), g('breaker', 3, 2.63, 7)],
  [g('crawler', 24, 0.76), g('skiff', 24, 0.38, 7), g('jammer', 3, 3.8, 4)],
  [g('boss', 3, 8), g('glider', 21, 0.61, 4), g('breaker', 5, 1.83, 10)],
  [g('skiff', 61, 0.25), g('crawler', 19, 0.76, 5), g('jammer', 5, 2.35, 4)],
  [g('glider', 40, 0.37), g('crawler', 21, 0.62, 5), g('breaker', 9, 1.42, 7)],
  [g('crawler', 46, 0.47), g('skiff', 36, 0.27, 7), g('jammer', 7, 2.2, 4)],
  [g('glider', 38, 0.32), g('skiff', 60, 0.22, 4), g('crawler', 26, 0.53, 7), g('breaker', 11, 1.17, 9)],
  [g('boss', 6, 6), g('crawler', 31, 0.57, 5), g('glider', 35, 0.39, 9), g('breaker', 12, 1.29, 8), g('jammer', 8, 2.58, 6)],
];

export const UNDERTOW = {
  name: 'The Undertow',
  /** It hunts when noise reaches this. */
  threshold: 100,
  /** Noise fades by this much each second. */
  fade: 1.5,
  /** Seconds of warning before it strikes. */
  warning: 4,
  /** Strike radius in cells. */
  radius: 2.3,
  /** Dealt to every ground raider in the radius, whatever the Undertow came for. */
  damage: 520,
  /** Extra strike damage per wave after the first, as a multiplier. */
  damageGrowth: 1.12,
};
