/** Paints the still parts of the map (salt, rock shelves, canyon road) onto one canvas. */
import { MAP_H, MAP_W, Point, terrainAt } from './sim/map';

export const TILE_W = 72, TILE_H = 36;
export const VIEW_W = 1200, VIEW_H = 680;
const ORIGIN_X = VIEW_W / 2 - ((MAP_W - MAP_H) / 2) * (TILE_W / 2), ORIGIN_Y = 92;
const ROCK_LIFT = 12;

/** Map cell to position on the picture. Whole numbers are cell centers. */
export const toView = (p: Point): Point => ({
  x: ORIGIN_X + (p.x - p.y) * (TILE_W / 2),
  y: ORIGIN_Y + (p.x + p.y) * (TILE_H / 2),
});
export const toCell = (v: Point): Point => {
  const a = (v.x - ORIGIN_X) / (TILE_W / 2), b = (v.y - ORIGIN_Y) / (TILE_H / 2);
  return { x: Math.round((a + b) / 2), y: Math.round((b - a) / 2) };
};
export const liftAt = (x: number, y: number) => (terrainAt(x, y) === 'rock' ? ROCK_LIFT : 0);

export function paintGround(ctx: CanvasRenderingContext2D, texture: CanvasImageSource, scale: number) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = '#0e1845'; // Same as the page behind it.
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const path = (points: Point[]) => { ctx.beginPath(); points.forEach(p => ctx.lineTo(p.x, p.y)); ctx.closePath(); };
  const diamond = (x: number, y: number, lift = 0, grow = 0.6) => {
    const c = toView({ x, y }), w = TILE_W / 2 + grow, h = TILE_H / 2 + grow / 2;
    return [{ x: c.x, y: c.y - h - lift }, { x: c.x + w, y: c.y - lift }, { x: c.x, y: c.y + h - lift }, { x: c.x - w, y: c.y - lift }];
  };
  const corner = (x: number, y: number) => toView({ x: x - 0.5, y: y - 0.5 });
  const [n, e, s, w] = [corner(0, 0), corner(MAP_W, 0), corner(MAP_W, MAP_H), corner(0, MAP_H)];

  // Thickness of the salt slab.
  const deep = 30;
  ctx.fillStyle = '#5c6cb8'; path([w, s, { x: s.x, y: s.y + deep }, { x: w.x, y: w.y + deep }]); ctx.fill();
  ctx.fillStyle = '#43529c'; path([s, e, { x: e.x, y: e.y + deep }, { x: s.x, y: s.y + deep }]); ctx.fill();

  ctx.save();
  path([n, e, s, w]); ctx.clip();
  const salt = ctx.createLinearGradient(n.x, n.y, s.x, s.y);
  salt.addColorStop(0, '#f6f8ff'); salt.addColorStop(1, '#d3dcfb');
  ctx.fillStyle = salt; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Wind ripples.
  for (let i = 0; i < 74; i++) {
    const y = 60 + i * 8.4;
    ctx.strokeStyle = i % 3 ? 'rgba(112,132,205,.13)' : 'rgba(112,132,205,.26)';
    ctx.lineWidth = i % 3 ? 1.2 : 2;
    ctx.beginPath();
    for (let x = 0; x <= VIEW_W; x += 14) ctx.lineTo(x, y + Math.sin(x / 61 + i * 0.55) * 5 + Math.sin(x / 23 + i) * 1.3);
    ctx.stroke();
  }
  // Sunken road. Its outline is kept, so wall shadows can be cut off where the road ends.
  const roadShape = new Path2D();
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const t = terrainAt(x, y);
    if (t !== 'road' && t !== 'base') continue;
    ctx.fillStyle = '#5a69b4'; path(diamond(x, y)); ctx.fill();
    diamond(x, y).forEach((p, i) => (i ? roadShape.lineTo(p.x, p.y) : roadShape.moveTo(p.x, p.y)));
    roadShape.closePath();
  }
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (terrainAt(x, y) !== 'road' && terrainAt(x, y) !== 'base') continue;
    const open = (dx: number, dy: number) => { const t = terrainAt(x + dx, y + dy); return t === 'road' || t === 'base' || t === null; };
    const [top, right, bottom, left] = diamond(x, y, 0, 0);
    // Shadowed walls on the far sides, then bright lips on the near sides.
    ctx.save(); ctx.clip(roadShape);
    ctx.fillStyle = '#35428c';
    if (!open(0, -1)) { path([top, right, { x: right.x, y: right.y + 9 }, { x: top.x, y: top.y + 9 }]); ctx.fill(); }
    if (!open(-1, 0)) { path([left, top, { x: top.x, y: top.y + 9 }, { x: left.x, y: left.y + 9 }]); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    const line = (a: Point, b: Point) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
    if (!open(0, 1)) line(left, bottom);
    if (!open(1, 0)) line(bottom, right);
  }
  ctx.restore();

  // Raised rock shelves, back to front.
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (terrainAt(x, y) !== 'rock') continue;
    const low = diamond(x, y), top = diamond(x, y, ROCK_LIFT);
    ctx.fillStyle = '#3a4895'; path([top[3], top[2], low[2], low[3]]); ctx.fill();
    ctx.fillStyle = '#2b3677'; path([top[2], top[1], low[1], low[2]]); ctx.fill();
    ctx.fillStyle = (x + y) % 2 ? '#8290d4' : '#7a88cd'; path(top); ctx.fill();
  }

  // Fine grain from the photographed texture.
  ctx.save();
  path([n, e, { x: e.x, y: e.y + deep }, { x: s.x, y: s.y + deep }, { x: w.x, y: w.y + deep }, w]); ctx.clip();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = ctx.createPattern(texture, 'repeat')!;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();
}
