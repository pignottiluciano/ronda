// The cat on the speaker card. It only sets `data-cat` (the pose), `--t` (the tension, 0 to 1) and the bomb's digits: cat.css does the rest.
// It lives inside the card, so it travels with it to the floating window.
import { bombGoesOff, catStage, type CatMoment } from '../lib/cat';

const KEY = 'ronda.cat'; // 'on' when the person turned it on; off otherwise
const BOOM_MS = 1100;
const CUT_MS = 500;
const CHEER_MS = 1300;

export function catShown(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

export function setCatShown(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Blocked storage: it just won't persist.
  }
}

/** Short scenes that cover the pose: the explosion, and cutting the wire then cheering. */
type Scene = 'boom' | 'cut' | 'win';

export function createCat(card: HTMLElement) {
  const digits = card.querySelector('.c-led')!;
  let shown = catShown();
  let last: (CatMoment & { clock: string }) | null = null;
  let scene: Scene | null = null;
  let onEnd: (() => void) | null = null;
  let stopTimer = () => {};

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function play(next: Scene, ms: number, then: () => void) {
    stopTimer();
    scene = next;
    const win = card.ownerDocument.defaultView ?? window; // the floating window, if it is there: a hidden tab delays its timers
    const id = win.setTimeout(then, ms);
    stopTimer = () => win.clearTimeout(id);
    draw();
  }

  function draw() {
    if (!shown || !last) return void delete card.dataset.cat;
    card.dataset.cat = scene ?? catStage(last.spokenMs, last.budgetMs);
    card.style.setProperty('--t', scene === 'win' ? '0' : Math.min(1, last.spokenMs / last.budgetMs).toFixed(3));
    digits.textContent = last.clock;
  }

  /** Ends the scene, if any: back to the pose, and on with what was waiting for it. */
  function settle() {
    stopTimer();
    stopTimer = () => {};
    scene = null;
    draw();
    const done = onEnd;
    onEnd = null;
    done?.();
  }

  return {
    paint(moment: CatMoment & { clock: string }) {
      const boom = shown && bombGoesOff(last, moment) && !still();
      last = moment;
      if (boom) play('boom', BOOM_MS, settle);
      else if (scene !== 'boom' && scene && moment.running) settle(); // someone took the floor in the middle of it
      else draw();
    },
    /** Whether there is a wire to cut before the floor passes: the cat is on and the speaker finished within their time. */
    canCut: () => shown && last !== null && last.spokenMs > 0 && last.spokenMs <= last.budgetMs && !still(),
    /** Cuts the wire, cheers, and then calls `then`, once, also if the scene ends early. */
    cutWire(then: () => void) {
      onEnd = then;
      play('cut', CUT_MS, () => play('win', CHEER_MS, settle));
    },
    settle,
    show(on: boolean) {
      shown = on;
      setCatShown(on);
      draw();
    },
  };
}
