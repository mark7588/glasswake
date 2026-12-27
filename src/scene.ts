/** Draws the game with Phaser and turns clicks into map cells. It never changes the rules. */
import * as Phaser from 'phaser';
import { ART } from './art';
import { TILE_H, TILE_W, VIEW_H, VIEW_W, liftAt, paintGround, toCell, toView } from './ground';
import { ENEMIES, TOWERS, UNDERTOW } from './settings';
import type { Building, Enemy, GameEvent } from './sim/game';
import { BASE, MAP_H, MAP_W, Point, ROAD, terrainAt } from './sim/map';
import type { Session } from './session';

/** Extra sharpness of the picture. */
const SHARP = 1.6;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TURNING = new Set(['bolt', 'cannon', 'skiff', 'crawler', 'glider', 'breaker', 'jammer', 'boss']);
/** On-screen width of each picture. */
const WIDTH: Record<string, number> = {
  bolt: 40, cannon: 50, mist: 36, drum: 48, harvester: 66, skiff: 44, crawler: 58, glider: 54, breaker: 78, jammer: 52, boss: 96,
};
/** Height above the ground for each raider. */
const hover = (e: Enemy) => (ENEMIES[e.kind].flies ? 46 : e.kind === 'boss' ? 6 : 4);

const facing = (dx: number, dy: number) =>
  Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'SE' : 'NW') : dy >= 0 ? 'SW' : 'NE';

export class BoardScene extends Phaser.Scene {
  private built = new Map<number, Phaser.GameObjects.Image>();
  private raiders = new Map<number, Phaser.GameObjects.Image>();
  private overlay!: Phaser.GameObjects.Graphics;
  private bars!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Image;
  private hover: Point | null = null;

  constructor(private session: Session) { super('board'); }

  preload() {
    for (const [name, url] of Object.entries(ART)) {
      if (name === 'undertow') this.load.svg(name, url, { width: 540, height: 390 });
      else if (name === 'drum') this.load.svg(name, url, { width: 140, height: 120 });
      else this.load.image(name, url);
    }
  }

  create() {
    this.cameras.main.setZoom(SHARP).centerOn(VIEW_W / 2, VIEW_H / 2);
    const ground = this.textures.createCanvas('painted', VIEW_W * SHARP, VIEW_H * SHARP)!;
    paintGround(ground.context, this.textures.get('ground').getSourceImage() as HTMLImageElement, SHARP);
    ground.refresh();
    this.add.image(0, 0, 'painted').setOrigin(0).setScale(1 / SHARP).setDepth(-10);

    const dot = this.make.graphics({}, false);
    dot.fillStyle(0xffffff).fillCircle(16, 16, 16).generateTexture('dot', 32, 32).destroy();

    this.scenery();
    this.overlay = this.add.graphics().setDepth(-1);
    this.bars = this.add.graphics().setDepth(900);
    this.ghost = this.add.image(0, 0, 'mist').setAlpha(0.7).setVisible(false).setDepth(800);

    const cellOf = (p: Phaser.Input.Pointer) => {
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      // Rock tops are drawn higher, so check them first.
      const raised = toCell({ x: w.x, y: w.y + 12 });
      const cell = liftAt(raised.x, raised.y) ? raised : toCell(w);
      return terrainAt(cell.x, cell.y) ? cell : null;
    };
    // Browsers send a pretend mouse click after each tap. Ignore it, or one tap would count twice.
    let lastTouch = -Infinity;
    const pretend = (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) lastTouch = performance.now();
      return !p.wasTouch && performance.now() - lastTouch < 800;
    };
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (!pretend(p) && !p.wasTouch) this.hover = cellOf(p); });
    this.input.on('gameout', () => { if (performance.now() - lastTouch > 800) this.hover = null; });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (pretend(p)) return;
      if (p.getDistance() > 12) return; // A drag, such as panning on a phone.
      if (p.button === 2) { this.session.disarm(); return; }
      const cell = cellOf(p);
      // Touch has no hover: the first tap previews, a second tap on the same cell builds.
      const seen = !!cell && this.hover?.x === cell.x && this.hover?.y === cell.y;
      this.hover = cell;
      if (cell) this.session.pick(cell, !p.wasTouch || seen);
    });
    this.input.mouse?.disableContextMenu();
  }

  private place(img: Phaser.GameObjects.Image, p: Point, lift: number) {
    const v = toView(p);
    img.setPosition(v.x, v.y - lift);
    return img;
  }

  private scenery() {
    const b = toView(BASE);
    this.add.image(b.x + 22, b.y + 16, 'refinery').setOrigin(0.5, 0.75).setScale(150 / 330).setDepth(BASE.x + BASE.y + 0.5);
    this.add.image(b.x + 62, b.y - 34, 'tank').setOrigin(0.5, 0.8).setScale(0.4).setDepth(BASE.x + BASE.y - 0.5);
    this.add.image(b.x - 34, b.y + 50, 'dish').setOrigin(0.5, 0.8).setScale(0.42).setDepth(BASE.x + BASE.y + 1);
    const start = toView(ROAD[0]);
    const flag = this.add.triangle(start.x - 46, start.y - 22, 0, 0, 0, 24, 22, 12, 0xe0224f);
    if (!calm) this.tweens.add({ targets: flag, x: '+=9', duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    // Outcrops standing just off the map, so no buildable cell is hidden.
    const props: [string, number, number, number][] = [
      ['rockA', 3, -1.3, 0.75], ['rockB', 9.5, -1.4, 0.9], ['crystal', 14, -1.3, 0.7], ['rockA', 18.3, 3, 0.8],
      ['crystal', -1.4, 8, 0.7], ['rockB', -1.5, 1, 0.65],
    ];
    for (const [key, x, y, s] of props) this.place(this.add.image(0, 0, key), { x, y }, 0).setOrigin(0.5, 0.7).setScale(s).setDepth(-5);
  }

  /** Clears every sprite, for a restart. */
  reset() {
    for (const m of [this.built, this.raiders]) { m.forEach(s => s.destroy()); m.clear(); }
  }

  update(_time: number, ms: number) {
    this.session.advance(ms / 1000);
    const { game } = this.session;
    for (const e of game.drainEvents()) { this.show(e); this.session.announce(e); }
    this.syncBuildings(game.buildings);
    this.syncRaiders(game.enemies);
    this.drawOverlay();
    this.session.refresh();
  }

  private syncBuildings(list: Building[]) {
    const ids = new Set(list.map(b => b.id));
    this.built.forEach((s, id) => { if (!ids.has(id)) { s.destroy(); this.built.delete(id); } });
    for (const b of list) {
      let s = this.built.get(b.id);
      if (!s) {
        s = this.add.image(0, 0, TURNING.has(b.kind) ? `${b.kind}_SW` : b.kind).setOrigin(0.5, 0.78).setDepth(b.x + b.y);
        this.place(s, b, liftAt(b.x, b.y));
        this.built.set(b.id, s);
      }
      s.setScale((WIDTH[b.kind] / s.width) * (1 + b.level * 0.1));
    }
  }

  private syncRaiders(list: Enemy[]) {
    const ids = new Set(list.map(e => e.id));
    this.raiders.forEach((s, id) => { if (!ids.has(id)) { s.destroy(); this.raiders.delete(id); } });
    this.bars.clear();
    for (const e of list) {
      let s = this.raiders.get(e.id);
      if (!s) {
        s = this.add.image(0, 0, `${e.kind}_SE`).setOrigin(0.5, 0.65);
        s.setScale(WIDTH[e.kind] / s.width).setData({ x: e.x, y: e.y });
        this.raiders.set(e.id, s);
      }
      const dx = e.x - s.getData('x'), dy = e.y - s.getData('y');
      if (Math.abs(dx) + Math.abs(dy) > 0.0001) s.setTexture(`${e.kind}_${facing(dx, dy)}`).setData({ x: e.x, y: e.y });
      const flies = ENEMIES[e.kind].flies;
      this.place(s, e, hover(e)).setDepth(e.x + e.y + (flies ? 300 : 0.2));
      if (e.slow < 1) s.setTint(0x9ff5ff); else s.clearTint();
      if (e.health < e.maxHealth) {
        const w = e.kind === 'boss' ? 60 : 30, top = s.y - s.displayHeight * 0.65 - 8;
        this.bars.fillStyle(0x0c1238).fillRect(s.x - w / 2 - 1, top - 1, w + 2, 6);
        this.bars.fillStyle(0xff5674).fillRect(s.x - w / 2, top, w * Math.max(0, e.health / e.maxHealth), 4);
      }
    }
  }

  private cell(g: Phaser.GameObjects.Graphics, p: Point, color: number, alpha: number) {
    const v = toView(p), y = v.y - liftAt(p.x, p.y), w = TILE_W / 2 - 2, h = TILE_H / 2 - 1;
    const pts = [[v.x, y - h], [v.x + w, y], [v.x, y + h], [v.x - w, y]].map(([px, py]) => new Phaser.Math.Vector2(px, py));
    g.fillStyle(color, alpha).fillPoints(pts, true).lineStyle(2, color, 1).strokePoints(pts, true);
  }

  /** A circle on the map looks like an ellipse from this angle. */
  private ring(p: Point, radius: number, color: number, fill: number) {
    const v = toView(p), w = radius * TILE_W * Math.SQRT2, h = radius * TILE_H * Math.SQRT2;
    this.overlay.fillStyle(color, fill).fillEllipse(v.x, v.y, w, h, 48).lineStyle(2.5, color, 0.9).strokeEllipse(v.x, v.y, w, h, 48);
  }

  private drawOverlay() {
    const { game, armed, selected } = this.session;
    const o = this.overlay.clear();
    this.ghost.setVisible(false);

    for (const e of game.enemies) {
      const v = toView(e), flies = ENEMIES[e.kind].flies;
      const jams = ENEMIES[e.kind].jams;
      if (jams) this.ring(e, jams, 0xa02be0, 0.09);
      o.fillStyle(0x0c1238, flies ? 0.22 : 0.3).fillEllipse(v.x, v.y + 2, WIDTH[e.kind] * 0.75, WIDTH[e.kind] * 0.3);
    }
    for (const b of game.buildings) {
      const v = toView(b), y = v.y - liftAt(b.x, b.y);
      for (let i = 0; i < b.level; i++) o.fillStyle(0xf09a00).fillCircle(v.x - 5 + i * 10 + (b.level === 1 ? 5 : 0), y + 13, 3.4);
      if (b.jammed) o.lineStyle(3, 0xa02be0, 0.9).strokeEllipse(v.x, y + 2, 50, 25);
      if (b.kind === 'mist' && game.phase === 'wave') {
        const r = game.stats(b).range!;
        o.fillStyle(0x36cfe0, 0.13).fillEllipse(v.x, v.y, r * TILE_W * Math.SQRT2, r * TILE_H * Math.SQRT2, 48);
      }
    }
    if (armed) {
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
        const t = terrainAt(x, y);
        if ((t === 'rock' && armed !== 'drum') || (t === 'salt' && armed === 'drum')) {
          const v = toView({ x, y });
          o.fillStyle(0xffb02e, 0.55).fillCircle(v.x, v.y - liftAt(x, y), 2.6);
        }
      }
      if (this.hover) {
        const ok = !game.canBuild(armed, this.hover.x, this.hover.y);
        const range = armed === 'drum' ? UNDERTOW.radius : TOWERS[armed].levels[0].range;
        if (range && ok) this.ring(this.hover, range, 0x2b48d8, 0.1);
        this.cell(o, this.hover, ok ? 0x16b8a4 : 0xe0224f, 0.4);
        const key = TURNING.has(armed) ? `${armed}_SW` : armed;
        if (ok) {
          this.ghost.setTexture(key).setOrigin(0.5, 0.78).setVisible(true);
          this.place(this.ghost, this.hover, liftAt(this.hover.x, this.hover.y)).setScale(WIDTH[armed] / this.ghost.width);
        }
      }
    } else if (selected) {
      const range = selected.kind === 'drum' ? UNDERTOW.radius : game.stats(selected).range;
      if (range) this.ring(selected, range, 0x2b48d8, 0.1);
      this.cell(o, selected, 0xffb02e, 0.45);
    }
    if (game.hunt) {
      const t = 1 - game.hunt.timeLeft / UNDERTOW.warning;
      this.ring(game.hunt, UNDERTOW.radius, 0xe0224f, 0.12 + 0.16 * t);
      // The wake: a moving mound that closes in from the open salt.
      const to = toView(game.hunt), from = { x: to.x < VIEW_W / 2 ? to.x - 380 : to.x + 380, y: to.y + 150 };
      for (let i = 0; i < 9; i++) {
        const k = Math.max(0, t - i * 0.035), size = 1 - i / 10;
        const x = Phaser.Math.Linear(from.x, to.x, k), y = Phaser.Math.Linear(from.y, to.y, k) + Math.sin(k * 26) * 6;
        o.fillStyle(0x2a3a91, 0.42 * size).fillEllipse(x, y, 92 * size, 34 * size);
        o.fillStyle(0xffffff, 0.75 * size).fillEllipse(x, y - 5, 66 * size, 18 * size);
      }
    }
  }

  private puff(x: number, y: number, count: number, color: number, spread: number, size: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, d = spread * (0.4 + Math.random() * 0.6);
      const s = this.add.image(x, y, 'dot').setTint(color).setDepth(700).setScale((size * (0.5 + Math.random())) / 32);
      this.tweens.add({
        targets: s, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.6 - spread * 0.3, scale: 0, alpha: 0.2,
        duration: 320 + Math.random() * 320, ease: 'Quad.Out', onComplete: () => s.destroy(),
      });
    }
  }

  private float(x: number, y: number, text: string, color: string) {
    const t = this.add.text(x, y, text, { fontFamily: 'system-ui, sans-serif', fontSize: '15px', fontStyle: 'bold', color, stroke: '#0c1238', strokeThickness: 4, resolution: 2 })
      .setOrigin(0.5).setDepth(950);
    this.tweens.add({ targets: t, y: y - 26, alpha: 0, duration: 900, onComplete: () => t.destroy() });
  }

  private show(e: GameEvent) {
    if (e.type === 'shot') {
      const from = toView(e.from), to = toView(e.to);
      from.y -= liftAt(e.from.x, e.from.y) + 24;
      to.y -= e.air ? 46 : 10;
      this.built.get(e.id)?.setTexture(`${e.kind}_${facing(e.to.x - e.from.x, e.to.y - e.from.y)}`);
      const cannon = e.kind === 'cannon';
      const shot = this.add.image(from.x, from.y, 'dot').setTint(cannon ? 0x1a2454 : 0xffb02e).setDepth(750);
      shot.setRotation(Math.atan2(to.y - from.y, to.x - from.x)).setScale(cannon ? 0.32 : 0.6, cannon ? 0.32 : 0.12);
      this.tweens.add({
        targets: shot, x: to.x, y: to.y, duration: cannon ? 150 : 90,
        onComplete: () => { shot.destroy(); this.puff(to.x, to.y, cannon ? 10 : 2, cannon ? 0xffb02e : 0xffe3a6, cannon ? 34 : 10, cannon ? 14 : 6); },
      });
    } else if (e.type === 'kill') {
      const v = toView(e.at), y = v.y - (ENEMIES[e.kind].flies ? 46 : 8);
      this.puff(v.x, y, e.kind === 'boss' ? 26 : 8, 0xff5674, e.kind === 'boss' ? 80 : 30, 14);
      this.float(v.x, y - 14, `+${e.reward}`, '#ffcf6b');
    } else if (e.type === 'leak') {
      const v = toView(BASE);
      this.float(v.x, v.y - 60, `−${e.toll}`, '#ff8ba0');
      if (!calm) this.cameras.main.shake(160, 0.004);
    } else if (e.type === 'strike') {
      this.surface(e.at);
    }
  }

  private surface(at: Point) {
    const v = toView(at);
    this.puff(v.x, v.y, 46, 0xffffff, 130, 30);
    this.puff(v.x, v.y, 20, 0x8fa0e6, 100, 24);
    if (!calm) this.cameras.main.shake(420, 0.009);
    const beast = this.add.image(v.x, v.y + 30, 'undertow').setOrigin(0.5, 0.8).setDepth(720).setScale(0.12).setAlpha(0.6);
    this.tweens.chain({
      targets: beast,
      tweens: [
        { y: v.y + 6, scale: 0.42, alpha: 1, duration: 240, ease: 'Back.Out' },
        { angle: 5, duration: 260, yoyo: true },
        { y: v.y + 34, scale: 0.16, alpha: 0, duration: 420, ease: 'Quad.In', onStart: () => this.puff(v.x, v.y, 18, 0xffffff, 70, 22) },
      ],
      onComplete: () => beast.destroy(),
    });
  }
}
