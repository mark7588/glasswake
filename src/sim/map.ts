/** 'base' is the two-by-two block the refinery stands on. */
export type Terrain = 'salt' | 'rock' | 'road' | 'base';
export interface Point { x: number; y: number }

/** The map. '.' = loose salt, '#' = firm rock. The road is drawn over it from ROAD. */
const ROWS = [
  '..................',
  '.##........###....',
  '...........###..#.',
  '..............###.',
  '.##..##........#..',
  '.###.##...........',
  '..##......##......',
  '..........##..##..',
  '..##..........##..',
  '...##..##.........',
  '....#..###...##...',
  '..................',
];

/** Corner points of the road, in cells. Raiders enter at the first and head for the last. */
export const ROAD: Point[] = [
  { x: 0, y: 3 }, { x: 4, y: 3 }, { x: 4, y: 7 }, { x: 8, y: 7 }, { x: 8, y: 2 },
  { x: 13, y: 2 }, { x: 13, y: 5 }, { x: 11, y: 5 }, { x: 11, y: 9 }, { x: 16, y: 9 },
];

export const MAP_W = ROWS[0].length;
export const MAP_H = ROWS.length;
export const BASE = ROAD[ROAD.length - 1];

const roadCells = new Set<string>();
/** Distance from the start of the road to each corner. */
const cornerDist = [0];
for (let i = 1; i < ROAD.length; i++) {
  const a = ROAD[i - 1], b = ROAD[i];
  const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
  for (let s = 0; s <= len; s++) roadCells.add(`${a.x + dx * s},${a.y + dy * s}`);
  cornerDist.push(cornerDist[i - 1] + len);
}
export const ROAD_LENGTH = cornerDist[cornerDist.length - 1];
export const AIR_LENGTH = Math.hypot(BASE.x - ROAD[0].x, BASE.y - ROAD[0].y);

export function terrainAt(x: number, y: number): Terrain | null {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
  if (x >= BASE.x && x <= BASE.x + 1 && y >= BASE.y && y <= BASE.y + 1) return 'base';
  if (roadCells.has(`${x},${y}`)) return 'road';
  return ROWS[y][x] === '#' ? 'rock' : 'salt';
}

export function roadPoint(dist: number): Point {
  for (let i = 1; i < ROAD.length; i++) {
    if (dist <= cornerDist[i]) {
      const t = (dist - cornerDist[i - 1]) / (cornerDist[i] - cornerDist[i - 1]);
      const a = ROAD[i - 1], b = ROAD[i];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
  }
  return { ...BASE };
}

export function airPoint(dist: number): Point {
  const t = Math.min(1, dist / AIR_LENGTH);
  return { x: ROAD[0].x + (BASE.x - ROAD[0].x) * t, y: ROAD[0].y + (BASE.y - ROAD[0].y) * t };
}
