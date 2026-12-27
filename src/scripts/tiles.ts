// The day's rows, one per person ("tiles"). Built from the <template> in Home.astro, rebuilt only when who is shown,
// their order or a name changes, and repainted on every tick with what turns.ts works out.
import { $ } from './dom';

export type TileState = 'absent' | 'speaking' | 'holding' | 'paused' | 'done' | 'next' | 'waiting';

export interface TileView {
  state: TileState;
  over: boolean;
  /** 0 to 100: how full the ring is. */
  ring: number;
  time: string;
  stateText: string;
  giveLabel: string;
  awayLabel: string;
  active: boolean;
}

interface TileParts {
  li: HTMLElement;
  main: HTMLButtonElement;
  time: HTMLElement;
  state: HTMLElement;
  ring: HTMLElement;
  away: HTMLButtonElement;
}

export function createTiles() {
  const list = $('tiles');
  const template = $<HTMLTemplateElement>('tile-template');
  let parts = new Map<string, TileParts>();
  let key = '';
  let followed: string | null = null; // the active person last brought into sight

  // Names are set as text, never as HTML.
  function build(id: string, name: string): TileParts {
    const li = (template.content.firstElementChild as HTMLElement).cloneNode(true) as HTMLLIElement;
    li.dataset.id = id;
    const part = <T extends HTMLElement>(selector: string) => li.querySelector<T>(selector)!;
    part('.tile-name').textContent = name;
    return { li, main: part('.tile-main'), time: part('.tile-time'), state: part('.tile-state'), ring: part('.ring'), away: part('.tile-away') };
  }

  return {
    list,
    ids: () => parts.keys(),

    /** The people of the day, in the order shown. */
    show(line: { id: string; name: string }[]) {
      const next = line.map(({ id, name }) => `${id}\u0000${name}`).join('\u0001');
      if (next === key) return; // same people, order and names: the tick repaints them
      key = next;
      followed = null;
      const focused = document.activeElement instanceof HTMLElement && list.contains(document.activeElement) ? document.activeElement : null;
      const focusedId = focused?.closest<HTMLElement>('.tile')?.dataset.id;
      const focusedAway = focused?.classList.contains('tile-away') ?? false;
      parts = new Map(line.map(({ id, name }) => [id, build(id, name)]));
      list.replaceChildren(...[...parts.values()].map((p) => p.li));
      // Rebuilding drops the focus; give it back to the same person and control.
      if (focusedId) {
        const tile = parts.get(focusedId);
        (focusedAway ? tile?.away : tile?.main)?.focus();
      }
    },

    paint(id: string, view: TileView) {
      const tile = parts.get(id);
      if (!tile) return;
      tile.li.dataset.state = view.state;
      tile.li.dataset.over = String(view.over);
      tile.ring.style.setProperty('--p', String(Math.max(0, Math.min(100, view.ring))));
      tile.time.textContent = view.time;
      tile.state.textContent = view.stateText;
      tile.main.disabled = view.state === 'absent';
      tile.main.setAttribute('aria-label', view.giveLabel);
      if (view.active) tile.main.setAttribute('aria-current', 'true');
      else tile.main.removeAttribute('aria-current');
      tile.away.setAttribute('aria-label', view.awayLabel);
    },

    /** On wide screens the rows scroll on their own: brings whoever just got the floor into sight. Call it once the card is painted, since its height sets the list's. */
    follow(id: string | null) {
      if (id === followed || list.clientHeight === 0) return;
      followed = id;
      if (id && list.scrollHeight > list.clientHeight) parts.get(id)?.li.scrollIntoView({ block: 'nearest' });
    },
  };
}
