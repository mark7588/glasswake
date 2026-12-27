import * as Phaser from 'phaser';
import './style.css';
import { VIEW_H, VIEW_W } from './ground';
import { createHud } from './hud';
import { BoardScene } from './scene';
import { Session } from './session';

const session = new Session();
createHud(session);
const scene = new BoardScene(session);
const hudRestart = session.onRestart;
session.onRestart = () => { hudRestart(); scene.reset(); };

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'board',
  backgroundColor: '#0e1845',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: VIEW_W * 1.6, height: VIEW_H * 1.6 },
  input: { touch: { capture: false } },
  banner: false,
  audio: { noAudio: true },
  scene,
});
document.getElementById('stage')!.addEventListener('scroll', () => game.scale.refresh());

if (import.meta.env.DEV) Object.assign(window, { session });
