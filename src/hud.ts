/** The HTML controls around the map. */
import { ART } from './art';
import { ENEMIES, EnemyKind, SALT_FIRE_RATE, START_HULL, TOWERS, TowerKind, UNDERTOW, WAVES } from './settings';
import type { Session } from './session';
import type { Building } from './sim/game';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const KINDS = Object.keys(TOWERS) as TowerKind[];
const picture = (k: TowerKind) => ART[k] ?? ART[`${k}_SW`];
const setText = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };

export function createHud(session: Session) {
  const shop = $('shop'), detail = $('detail'), go = $<HTMLButtonElement>('go'), toast = $('toast');
  const dialog = $<HTMLDialogElement>('dialog'), noise = $('noise');

  const cards = KINDS.map((kind, i) => {
    const t = TOWERS[kind], card = document.createElement('button');
    card.type = 'button';
    card.className = 'card';
    card.title = `${t.blurb} (key ${i + 1})`;
    card.innerHTML = `<img src="${picture(kind)}" alt=""><b>${t.name}</b><span>${t.levels[0].cost}</span><small>${t.blurb}</small>`;
    card.onclick = () => session.arm(kind);
    shop.append(card);
    return card;
  });

  let toastTimer = 0;
  const say = (text: string, alarm = false) => {
    toast.textContent = text;
    toast.className = alarm ? 'show alarm' : 'show';
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.className = ''; }, alarm ? 3500 : 1800);
  };
  session.say = say;

  const open = (title: string, body: string, button: string, then: () => void) => {
    dialog.innerHTML = `<h1>${title}</h1>${body}<button type="button">${button}</button>`;
    dialog.onclose = then;
    dialog.querySelector('button')!.onclick = () => dialog.close();
    dialog.showModal();
  };

  const nextWave = () => { if (session.game.startWave()) session.paused = false; };
  const togglePause = () => { session.paused = !session.paused; };
  const upgrade = () => { const b = session.selected; if (b && !session.game.upgrade(b.id)) say('Not enough glass'); };
  go.onclick = nextWave;
  $('pause').onclick = togglePause;
  $('speed').onclick = () => { session.fast = !session.fast; };
  $('restart').onclick = () => {
    if (session.game.wave === 0) { session.restart(); return; }
    const wasPaused = session.paused;
    let sure = false;
    session.paused = true;
    open('Start over?', '<p>This clears the map and returns to the first wave.</p>', 'Keep playing', () => {
      if (sure) session.restart(); else session.paused = wasPaused;
    });
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.id = 'yes';
    yes.textContent = 'Start over';
    yes.onclick = () => { sure = true; dialog.close(); };
    dialog.append(' ', yes);
  };

  addEventListener('keydown', e => {
    if (dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
    const n = Number(e.key);
    if (n >= 1 && n <= KINDS.length) session.arm(KINDS[n - 1]);
    else if (e.key === 'Escape') session.disarm();
    else if (e.key === 'p') togglePause();
    else if (e.key === 'u') upgrade();
    else if (e.key === 'n') nextWave();
  });

  const describe = (b: Building, level: number) => {
    const s = TOWERS[b.kind].levels[level], out: string[] = [];
    if (s.damage) out.push(`${s.damage} damage every ${+(s.reload! / (b.onSalt ? SALT_FIRE_RATE : 1)).toFixed(2)}s`);
    if (s.slow) out.push(`slows by ${Math.round((1 - s.slow) * 100)}%`);
    if (s.income) out.push(`${(s.income * (b.onSalt ? 1 : 0.5)).toFixed(1)} glass a second`);
    if (s.bait) out.push(`Undertow strikes ${s.bait}× as hard${s.sturdy ? ', drum survives' : ''}`);
    if (s.range) out.push(`range ${s.range}`);
    return out.join(', ');
  };
  let detailKey = '';
  const showDetail = (b: Building | null) => {
    shop.hidden = !!b;
    detail.hidden = !b;
    const cost = b && session.game.upgradeCost(b);
    const key = b ? `${b.id}/${b.level}` : '';
    if (key !== detailKey) {
      detailKey = key;
      if (!b) return;
      detail.innerHTML = `<div class="about"><b>${TOWERS[b.kind].name}, level ${b.level + 1}</b>
        <p>Now: ${describe(b, b.level)}</p>${cost ? `<p>Next: ${describe(b, b.level + 1)}</p>` : ''}
        <p>${b.onSalt ? `On salt: ${TOWERS[b.kind].levels[0].damage ? 'fires faster, but ' : ''}its noise carries.` : 'On rock: silent and safe.'}</p></div>
        <div class="acts">${cost ? `<button type="button" data-do="up">Upgrade for ${cost}</button>` : ''}
        <button type="button" data-do="sell">Sell for ${session.game.sellValue(b)}</button>
        <button type="button" data-do="close">Back</button></div>`;
    }
    const up = detail.querySelector<HTMLButtonElement>('[data-do=up]');
    if (up && cost) up.disabled = session.game.glass < cost;
  };
  detail.onclick = e => {
    const what = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (what === 'up') upgrade();
    if (what === 'sell' && session.selected) session.game.sell(session.selected.id);
    if (what === 'sell' || what === 'close') session.disarm();
  };

  let ended = false;
  session.onRestart = () => { ended = false; };
  session.announce = e => {
    if (e.type === 'hunt') say('The Undertow is coming. Sell what you can, or let it feed.', true);
    if (e.type === 'waveCleared') say(`Wave cleared, +${e.bonus} glass`);
    if (e.type === 'strike') {
      const n = (c: number, one: string, many: string) => `${c} ${c === 1 ? one : many}`;
      say(`The Undertow hit ${n(e.crushed, 'raider', 'raiders')} and wrecked ${n(e.wrecked, 'building', 'buildings')}`, e.wrecked > 0);
    }
  };

  /** What the player should know the first time each of these appears. */
  const ADVICE: Partial<Record<EnemyKind, string>> = {
    crawler: 'Crawlers have armor. Cannons go straight through it.',
    glider: 'Gliders fly over the road. Only Bolt Throwers can hit them.',
    boss: 'A Siege Hauler is coming. It costs 10 refinery health if it gets through.',
    breaker: 'Breakers have the thickest armor. Bring cannons, or the Undertow.',
    jammer: 'Jammers halve the fire rate of weapons in their purple ring.',
  };
  const next = $('next');
  let previewed = -1;
  const showNext = (wave: number) => {
    if (previewed === wave) return;
    previewed = wave;
    const count = new Map<EnemyKind, number>();
    for (const g of WAVES[wave]) count.set(g.kind, (count.get(g.kind) ?? 0) + g.count);
    const fresh = [...count.keys()].filter(k => ADVICE[k] && !WAVES.slice(0, wave).some(w => w.some(g => g.kind === k)));
    next.innerHTML = `<h2>Next wave</h2><ul>${[...count].map(([k, c]) =>
      `<li><img src="${ART[`${k}_SE`]}" alt=""><b>${c}</b> ${ENEMIES[k].name}${c > 1 ? 's' : ''}</li>`).join('')}</ul>
      ${fresh.map(k => `<p>${ADVICE[k]}</p>`).join('')}`;
  };

  session.refresh = () => {
    const { game } = session;
    setText($('glass'), String(Math.floor(game.glass)));
    setText($('hull'), `${game.hull}/${START_HULL}`);
    $('hull').classList.toggle('low', game.hull <= START_HULL * 0.35);
    setText($('wave'), `${game.wave}/${WAVES.length}`);
    const level = Math.round(game.noise);
    $('noise-fill').style.transform = `scaleX(${game.noise / UNDERTOW.threshold})`;
    $('noise-track').setAttribute('aria-valuenow', String(level));
    noise.classList.toggle('loud', level >= 60);
    noise.classList.toggle('hunting', !!game.hunt);
    setText($('noise-label'), game.hunt ? `Undertow in ${Math.ceil(game.hunt.timeLeft)}` : 'Noise');
    setText($('pause'), session.paused ? 'Resume' : 'Pause');
    $('speed').setAttribute('aria-pressed', String(session.fast));
    cards.forEach((c, i) => {
      const on = String(session.armed === KINDS[i]);
      if (c.getAttribute('aria-pressed') !== on) c.setAttribute('aria-pressed', on);
      c.classList.toggle('poor', game.glass < TOWERS[KINDS[i]].levels[0].cost);
    });
    showDetail(session.selected);
    go.disabled = game.phase !== 'build';
    setText(go, game.phase === 'build' ? `Start wave ${game.wave + 1}` : `${game.enemies.length + game.waiting} raiders left`);
    next.hidden = game.phase !== 'build';
    if (game.phase === 'build') showNext(game.wave);
    if (game.over && !ended) {
      ended = true;
      if (game.phase === 'won') open('The refinery stands', `<p>All ${WAVES.length} waves broken, with ${game.hull} of ${START_HULL} refinery health left.</p>`, 'Play again', () => session.restart());
      else open('The refinery has fallen', `<p>You held until wave ${game.wave}. Mist Sprayers slow a crowd for your cannons, new towers matter as much as upgrades, and a drum beside the road turns the Undertow on the raiders.</p>`, 'Try again', () => session.restart());
    }
  };

  open('Glasswake', `<p>Raiders want the last water refinery on the salt flats. Hold them off for ${WAVES.length} waves.</p>
    <ul><li>Pick a tower below, then a cell on the map. Dotted cells are the safe choice.</li>
    <li><b>Blue rock</b> muffles noise, so it is safe. <b>White salt</b> lets weapons fire faster, but noise carries.</li>
    <li>Fill the noise meter and the <b>Undertow</b> strikes your loudest building on salt. It crushes raiders too, so a Decoy Drum by the road is a trap.</li></ul>`,
    'Take command', () => {});
}
