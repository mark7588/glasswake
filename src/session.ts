/** What the player is doing right now (selected tower, pause, speed), linking the rules to the screen. */
import type { TowerKind } from './settings';
import { Building, Game, GameEvent } from './sim/game';
import type { Point } from './sim/map';

export class Session {
  game = new Game();
  /** Tower chosen in the shop, waiting to be placed. */
  armed: TowerKind | null = null;
  paused = false;
  fast = false;
  private selectedId: number | null = null;

  /** Filled in by the HUD. */
  refresh: () => void = () => {};
  announce: (e: GameEvent) => void = () => {};
  say: (text: string) => void = () => {};
  onRestart: () => void = () => {};

  get selected(): Building | null { return this.game.buildings.find(b => b.id === this.selectedId) ?? null; }

  arm(kind: TowerKind) { this.armed = this.armed === kind ? null : kind; this.selectedId = null; }
  disarm() { this.armed = null; this.selectedId = null; }

  /** The player clicked a map cell. `sure` is false for a first touch, which only previews. */
  pick(cell: Point, sure: boolean) {
    if (!this.armed) {
      this.selectedId = this.game.buildings.find(b => b.x === cell.x && b.y === cell.y)?.id ?? null;
      return;
    }
    const problem = this.game.canBuild(this.armed, cell.x, cell.y);
    if (problem) { this.say(problem); return; }
    if (!sure) { this.say('Tap again to build here'); return; }
    this.game.build(this.armed, cell.x, cell.y);
    this.armed = null;
  }

  advance(seconds: number) {
    if (this.paused) return;
    this.game.tick(seconds);
    if (this.fast) this.game.tick(seconds);
  }

  restart() {
    this.game = new Game();
    this.disarm();
    this.paused = false;
    this.onRestart();
  }
}
