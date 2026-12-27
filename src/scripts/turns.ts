// Turns UI. State transitions live in src/lib/turns.ts; this file reads the clock and updates the DOM.
// app.ts owns the lists and hands this module what it needs through `TurnsHost`.
import { $, t } from './dom';
import { formatClock, formatRemaining } from '../lib/clock';
import { shuffle } from '../lib/draw';
import type { SavedList } from '../lib/lists';
import {
  BUDGET_PRESETS, LATE_SHARE, MAX_BUDGET_MINUTES, cancelSession, draftOrder, drawDraft, emptyTurns, finish, handOver, hidesNext, isValidBudgetMinutes, moveDraft,
  nextId, pause, queue, setAbsent, setBudgetMinutes, setOrder, setReveal, speak, spokenMs, startSession, syncPeople, type ListTurns, type TurnsStore,
} from '../lib/turns';
import { catShown, createCat } from './cat';
import { confirmAction } from './confirm';
import { createFloat, floatSupported } from './float';
import { createQueueEditor } from './queue-editor';
import type { RankingView } from './ranking';
import { readTurns, writeTurns } from './storage';
import { createTiles, type TileState } from './tiles';
import { holdScreen, releaseScreen, screenKept, setScreenKept } from './wakelock';

export interface TurnsHost {
  list(): SavedList;
  listIds(): string[];
  /** `undo`: the message offers to take the last step back. */
  say(message: string, undo?: () => void): void;
  /** Absences changed: badges, the count and the draw must follow. */
  absenceChanged(): void;
  /** Puts a person at `toIndex` in the list (the list order is the speaking order with "as listed"). */
  movePerson(id: string, toIndex: number): void;
}

type Mode = 'draw' | 'turns' | 'ranking';

// Before the general timer was replaced by turns, it kept its state here.
try {
  localStorage.removeItem('ronda.timer.v1');
} catch {
  // Blocked storage: nothing to clean.
}

export function initTurns(host: TurnsHost) {
  const layout = $('layout');
  const modes = $<HTMLFieldSetElement>('modes');
  const setup = $('turns-setup');
  const live = $('turns-live');
  const presets = $('budget-presets');
  const custom = $<HTMLInputElement>('budget-custom');
  const days = $('turns-days');
  const startButton = $<HTMLButtonElement>('turns-start');
  const redrawButton = $<HTMLButtonElement>('turns-redraw');
  const orderField = $<HTMLFieldSetElement>('turn-order');
  const orderHint = $('order-hint');
  const startHint = $('start-hint');
  const queueBox = $('queue');
  const queueFold = queueBox.querySelector('details')!;
  const queueCount = $('queue-count');
  const queueTitle = $('queue-title');
  const now = $('now');
  const nowLabel = $('now-label');
  const nowName = $('now-name');
  const nowClock = $('now-clock');
  const nowOf = $('now-of');
  const barFill = $('now-bar').firstElementChild as HTMLElement;
  const pauseButton = $<HTMLButtonElement>('turns-pause');
  const nextButton = $<HTMLButtonElement>('turns-next');
  const nextLabel = $('turns-next-label');
  const tiles = createTiles();
  const announce = $('turns-announce');
  const pageTitle = document.title;
  const floatButton = $<HTMLButtonElement>('turns-float');
  const cat = createCat(now);
  const float = createFloat({
    card: now,
    slot: $('now-slot'),
    height: () => (catShown() ? 230 : 170),
    onChange: () => (cat.settle(), render(), syncRuntime()), // moving the card restarts its animations: no second explosion
  });

  let store: TurnsStore = readTurns(host.listIds());
  const drawOption = modes.querySelector<HTMLElement>('input[value="draw"]')!.parentElement!;
  let mode: Mode = 'draw';
  let shownView = ''; // list, mode and day on screen the last time render() ran
  let ticker: { win: Window; id: number } | undefined;
  const overAnnounced = new Set<string>(); // "startedAt:personId", so a person is told once per day

  const listId = () => host.list().id;
  const ids = () => host.list().people.map((p) => p.id);
  const turns = (): ListTurns => store[listId()] ?? emptyTurns();
  const nameOf = (id: string) => host.list().people.find((p) => p.id === id)?.name ?? '';

  let undoFrom: ListTurns | null = null; // the state an offered undo starts from, while the offer is on screen
  function update(next: ListTurns) {
    if (undoFrom && next !== undoFrom) dropUndo(); // anything else that changes the turns retires the offer
    store = { ...store, [listId()]: next };
    if (!writeTurns(store)) host.say(t.saveFailed);
    render();
  }

  function say(message: string) {
    announce.textContent = message;
  }

  // Passing or taking the floor happens at once, so a wrong tap is undone instead of confirmed. Undo puts back the turns
  // as they were, so the time in between counts for whoever had the floor. It only applies while nothing else
  // changed since (another tap, another list): `after` is the exact state the step left.
  function dropUndo() {
    undoFrom = null;
    host.say('');
  }

  function stepWithUndo(message: string, next: ListTurns, back: () => void = () => {}, before: ListTurns = turns()) {
    update(next);
    const after = turns();
    undoFrom = after;
    host.say(message, () => {
      if (turns() !== after) return; // another list, or the offer outlived its state
      undoFrom = null;
      back(); // before the redraw, which reads it
      update(before);
      host.absenceChanged(); // the step may have cleared today's absences (finishing a day does)
      host.say(t.undoDone);
    });
  }

  // With the cat on, the wire is cut before the floor passes. The clock stops at the press; `state` is the turns as they wait for
  // the scene to end, so if anything else changes them meanwhile the pass is dropped.
  let passing: { state: ListTurns } | null = null;
  const isPassing = () => passing !== null && passing.state === turns();

  function afterCut(step: (before: ListTurns) => void) {
    const before = turns(); // what Undo goes back to: the speaker's clock still running
    if (!cat.canCut()) return step(before);
    const state = pause(before, Date.now());
    passing = { state };
    update(state);
    cat.cutWire(() => {
      const go = isPassing();
      passing = null;
      if (go) step(before);
    });
  }

  // A drawn order waiting to be reviewed (orden "Sorteado", before the day starts). `touched`: someone moved it, so
  // drawing again or switching to the list order asks first. It lives in memory; after a reload the draft stays, the question does not.
  let touched = false;
  const reviewing = (current: ListTurns = turns()) => current.order === 'draw' && !current.current && draftOrder(current, ids()) !== null;
  function linePeople() {
    const people = host.list().people;
    const line = reviewing() ? draftOrder(turns(), ids()) : null;
    return line ? line.map((id) => people.find((p) => p.id === id)!) : people;
  }

  const queueEditor = createQueueEditor({
    list: $<HTMLOListElement>('queue-list'),
    onMove(id, toIndex) {
      if (reviewing()) {
        touched = true;
        update(moveDraft(turns(), ids(), id, toIndex)); // only today's order changes
      } else host.movePerson(id, toIndex); // the list order is the order: app.ts saves the list and refreshes us
      const people = linePeople();
      const away = new Set(turns().absent);
      const present = people.filter((p) => !away.has(p.id));
      const position = away.has(id) ? people.findIndex((p) => p.id === id) + 1 : present.findIndex((p) => p.id === id) + 1;
      say(t.queueMoved(nameOf(id), position, away.has(id) ? people.length : present.length));
    },
    onToggleAway: (id) => toggleAbsent(id),
  });

  // Ranking, and the image it draws, load the first time the mode opens: most visits never get there.
  let rankingView: Promise<RankingView> | undefined;
  const renderRanking = () =>
    (rankingView ??= import('./ranking').then(({ initRanking }) => initRanking({ list: host.list, turns, update, say: host.say }))).then((view) => view.render());

  // ---- Rendering ----

  // Built once: replacing the buttons on every change would drop the keyboard focus.
  presets.replaceChildren(
    ...BUDGET_PRESETS.map((value) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset.minutes = String(value);
      chip.textContent = String(value);
      chip.setAttribute('aria-label', t.turnsPresetLabel(value));
      return chip;
    }),
  );

  function renderBudget(current: ListTurns) {
    const minutes = current.budgetMs / 60_000;
    for (const chip of presets.querySelectorAll<HTMLElement>('.chip')) {
      chip.setAttribute('aria-pressed', String(Number(chip.dataset.minutes) === minutes));
    }
    custom.value = (BUDGET_PRESETS as readonly number[]).includes(minutes) ? '' : String(minutes);
    for (const radio of orderField.querySelectorAll<HTMLInputElement>('input')) radio.checked = radio.value === current.order;
    const review = reviewing(current);
    // The drawn order stays folded, so nobody sees who opens or who follows, unless the list reveals it. The list order is not a secret: open.
    const view = `${listId()}:${review}:${current.reveal.draft}`;
    if (queueBox.dataset.view !== view) {
      queueBox.dataset.view = view;
      queueFold.open = !review || current.reveal.draft;
    }
    orderHint.textContent = current.order === 'list' ? t.queueHint : review ? t.queueHintDraft : t.turnsHintDraw;
    queueBox.hidden = current.order !== 'list' && !review;
    queueTitle.textContent = review ? t.queueTitleDraft : t.queueTitle;
    if (!queueBox.hidden) {
      const away = new Set(current.absent);
      queueCount.textContent = t.queuePresent(ids().filter((id) => !away.has(id)).length);
      const people = linePeople();
      queueEditor.render(people, away);
      startButton.textContent = t.turnsStart;
    } else startButton.textContent = current.order === 'draw' ? t.turnsDraw : t.turnsStart;
    redrawButton.hidden = !review;
    const saved = current.sessions.length;
    // The explanations are for the first day. The list order keeps its own: moving people there changes the list.
    startHint.hidden = saved > 0;
    orderHint.hidden = saved > 0 && current.order !== 'list';
    orderHint.parentElement!.hidden = orderHint.hidden && startHint.hidden;
    days.hidden = saved === 0;
    days.textContent = saved === 0 ? '' : t.turnsDays(saved);
  }

  // Tiles are rebuilt when who is in the day changes; every tick only repaints them.
  function renderTiles(current: ListTurns) {
    const everyone = ids();
    // A drawn order is not given away (unless the list reveals it): the tiles follow the list, not the line.
    const present = hidesNext(current, false) ? everyone.filter((id) => !current.absent.includes(id)) : queue(current, everyone);
    const line = [...present, ...everyone.filter((id) => current.absent.includes(id))];
    tiles.show(line.map((id) => ({ id, name: nameOf(id) })));
  }

  function paint(at: number) {
    const current = turns();
    const session = current.current;
    if (!session) return;
    const budget = session.budgetMs;
    const up = nextId(current, ids());
    const secret = hidesNext(current, false); // who is next stays hidden until they get the floor
    const cutting = isPassing(); // the speaker is done, and the floor passes when the wire is cut
    for (const id of tiles.ids()) {
      const ms = spokenMs(current, id, at);
      const away = current.absent.includes(id);
      const active = session.activeId === id;
      const running = active && session.activeSince !== null;
      const over = !away && ms > budget;
      const holding = active && !running && ms === 0; // has the floor, clock not started
      const state: TileState = away ? 'absent' : running ? 'speaking' : holding ? 'holding' : active && !cutting ? 'paused' : ms > 0 ? 'done' : id === up && !secret ? 'next' : 'waiting';
      // One clock for everyone, like the card: time left, and for someone who already spoke, time used.
      const left = !away && state !== 'done';
      const clock = over ? `+${formatClock(ms - budget)}` : left ? formatRemaining(ms, budget) : formatClock(ms);
      const share = over ? 100 : left ? 100 - (ms / budget) * 100 : (ms / budget) * 100; // the ring drains while there is time left
      tiles.paint(id, {
        state,
        over,
        ring: share,
        time: away ? '—' : clock,
        stateText: over ? t.stateOver : { absent: t.stateAbsent, speaking: t.stateSpeakingLeft, holding: t.turnsUpNext, paused: t.statePausedLeft, done: t.stateDoneUsed, next: t.stateNext, waiting: t.stateWaiting }[state],
        giveLabel: t.tileGive(nameOf(id), clock),
        awayLabel: away ? t.awayBackToggle(nameOf(id)) : t.awayToggle(nameOf(id)),
        active,
      });
    }

    const activeId = session.activeId;
    const activeMs = activeId ? spokenMs(current, activeId, at) : 0;
    const activeOver = activeMs > budget;
    const waiting = activeId !== null && session.activeSince === null && activeMs === 0; // has the floor, clock not started
    now.dataset.state = activeId === null ? 'idle' : session.activeSince !== null || cutting ? 'speaking' : waiting ? 'waiting' : 'paused';
    now.dataset.over = String(activeOver);
    now.dataset.late = String(activeId !== null && !activeOver && activeMs >= budget * LATE_SHARE);
    const paused = activeId !== null && session.activeSince === null && !waiting && !cutting;
    nowLabel.textContent = activeId === null ? '' : waiting ? t.turnsUpNext : paused ? t.statePaused : cutting ? t.turnsInTime : t.turnsNow;
    nowName.textContent = activeId === null ? t.turnsNobody : nameOf(activeId);
    nowClock.textContent = formatRemaining(activeMs, budget);
    cat.paint({ turn: `${session.startedAt}:${activeId}`, spokenMs: activeMs, budgetMs: budget, running: session.activeSince !== null, clock: nowClock.textContent });
    nowOf.textContent = t.turnsOf(formatClock(budget));
    barFill.style.transform = `scaleX(${activeOver ? 1 : Math.max(0, 1 - activeMs / budget)})`; // drains as the time goes; full and red once over
    pauseButton.hidden = activeId === null;
    pauseButton.disabled = cutting;
    const act = session.activeSince !== null || cutting ? 'pause' : waiting ? 'go' : 'resume';
    const actLabel = { pause: t.turnsPause, go: t.turnsGo, resume: t.turnsResume }[act];
    pauseButton.dataset.act = act;
    pauseButton.setAttribute('aria-label', actLabel);
    pauseButton.title = actLabel;
    nextButton.dataset.quiet = String(waiting || paused); // the clock is the next press, so passing the floor steps back
    // The button is in one place at a time, the page or the floating window (which is what gets shown around): each hides the name by its own setting.
    const upName = up === null || hidesNext(current, float.isOpen()) ? undefined : nameOf(up);
    const nextText = up === null ? t.turnsAllSpoke : activeId === null ? t.turnsBegin(upName) : t.turnsNext(upName);
    nextLabel.textContent = nextText;
    nextButton.title = nextText; // a long name is cut to two lines on the button
    tiles.follow(activeId);

    const running = activeId !== null && session.activeSince !== null;
    if (running && activeOver) {
      const key = `${session.startedAt}:${activeId}`;
      if (!overAnnounced.has(key)) {
        overAnnounced.add(key);
        say(t.turnsOver(nameOf(activeId)));
      }
    }
    document.title = running ? `${formatRemaining(activeMs, budget)} · ${nameOf(activeId)} · ${pageTitle}` : pageTitle;
  }

  function syncRuntime() {
    const session = turns().current;
    const running = session !== null && session.activeSince !== null;
    // While floating the tick runs in that window: a hidden tab gets its timers throttled, the floating one does not.
    const host = float.window() ?? window;
    if (ticker && (!running || ticker.win !== host)) {
      try {
        ticker.win.clearInterval(ticker.id);
      } catch {
        // The floating window is already gone, and its timers with it.
      }
      ticker = undefined;
    }
    if (running && !ticker) {
      ticker = { win: host, id: host.setInterval(() => (mode === 'turns' || float.isOpen() ? paint(Date.now()) : syncTitleOnly()), 250) };
    }
    if (running && screenKept()) void holdScreen();
    else releaseScreen();
    if (!running) document.title = pageTitle;
  }

  // The clock keeps running while the draw is on screen; only the tab title follows it.
  function syncTitleOnly() {
    const current = turns();
    const session = current.current;
    if (!session || session.activeId === null || session.activeSince === null) return;
    document.title = `${formatRemaining(spokenMs(current, session.activeId, Date.now()), session.budgetMs)} · ${nameOf(session.activeId)} · ${pageTitle}`;
  }

  function render() {
    const enabled = host.list().turns;
    modes.hidden = !enabled;
    if (!enabled) mode = 'draw';
    else if (mode === 'draw') mode = 'turns'; // starting a day draws the order, so the plain draw is not offered
    drawOption.hidden = enabled;
    layout.dataset.mode = mode;
    for (const radio of modes.querySelectorAll<HTMLInputElement>('input')) radio.checked = radio.value === mode;
    const current = turns();
    const session = current.current !== null;
    setup.hidden = session;
    live.hidden = !session;
    // On a phone a day in progress folds the people box into one line, so the clock is on the first screen.
    layout.dataset.live = String(session && mode === 'turns');
    // Another list, mode or day closes the people box. A list that already has people starts folded on a phone; one being
    // filled stays open, since this does not run again while names are added.
    const view = `${listId()}:${mode}:${session}`;
    if (view !== shownView) {
      shownView = view;
      setEditing(false);
      layout.toggleAttribute('data-folded', ids().length >= 2);
    }
    if (mode === 'turns') renderBudget(current);
    if (!session) float.close();
    else if (mode === 'turns' || float.isOpen()) {
      renderTiles(current);
      paint(Date.now());
    }
    floatButton.hidden = !floatSupported() || !session;
    renderSettings(current);
    const floatLabel = float.isOpen() ? t.floatBack : t.floatOpen;
    floatButton.setAttribute('aria-label', floatLabel);
    floatButton.title = floatLabel;
    if (mode === 'ranking') void renderRanking();
    syncRuntime();
  }

  // ---- Settings (the gear in the header): what this list reveals, and the screen lock ----

  const revealSwitches = { nextOnFloat: $<HTMLInputElement>('set-float'), nextOnPage: $<HTMLInputElement>('set-page'), draft: $<HTMLInputElement>('set-draft') };
  const screenSwitch = $<HTMLInputElement>('set-screen');
  const catSwitch = $<HTMLInputElement>('set-cat');
  $('set-float-row').hidden = !floatSupported(); // there is no floating window to configure in this browser

  function renderSettings(current: ListTurns) {
    $('settings-list').hidden = !host.list().turns; // without turns there is nothing of the list to set
    $('settings-list-name').textContent = host.list().name;
    for (const [key, input] of Object.entries(revealSwitches)) input.checked = current.reveal[key as keyof typeof current.reveal];
    revealSwitches.nextOnPage.disabled = current.order === 'list'; // the list order is already in plain view
    revealSwitches.draft.disabled = current.order === 'list';
    screenSwitch.checked = screenKept();
    catSwitch.checked = catShown();
  }

  for (const [key, input] of Object.entries(revealSwitches)) {
    input.addEventListener('change', () => update(setReveal(turns(), key as keyof typeof revealSwitches, input.checked)));
  }
  $('settings-menu').addEventListener('beforetoggle', () => renderSettings(turns())); // a rename does not render the turns: catch up on open
  screenSwitch.addEventListener('change', () => (setScreenKept(screenSwitch.checked), syncRuntime()));
  catSwitch.addEventListener('change', () => cat.show(catSwitch.checked));

  const editPeople = $<HTMLButtonElement>('people-edit');
  function setEditing(on: boolean) {
    layout.toggleAttribute('data-editing', on);
    editPeople.setAttribute('aria-expanded', String(on));
    editPeople.textContent = on ? t.peopleEditDone : t.peopleEdit;
  }
  editPeople.addEventListener('click', () => setEditing(!layout.hasAttribute('data-editing')));

  // ---- Public ----

  /** The list changed under us (switched, badges edited, flag toggled): drop who left and redraw. */
  function refresh() {
    const current = store[listId()];
    if (current) {
      const synced = syncPeople(current, ids());
      const paused = !host.list().turns && synced.current?.activeSince != null ? pause(synced, Date.now()) : synced;
      if (paused !== current) {
        store = { ...store, [listId()]: paused };
        writeTurns(store);
      }
    }
    render();
  }

  /** A different list is on screen: open on its turns if a day is in progress there, else on the draw. */
  function open() {
    mode = host.list().turns ? 'turns' : 'draw';
    refresh();
  }

  function forget(id: string) {
    const { [id]: _gone, ...rest } = store;
    store = rest;
    writeTurns(store);
  }

  const absent = () => new Set(turns().absent);

  function toggleAbsent(id: string) {
    const away = !turns().absent.includes(id);
    say(away ? t.personAway(nameOf(id)) : t.personBack(nameOf(id)));
    update(setAbsent(turns(), id, away, Date.now()));
    host.absenceChanged();
  }

  // ---- Events ----

  modes.addEventListener('change', (event) => {
    const value = (event.target as HTMLInputElement).value;
    mode = value === 'turns' || value === 'ranking' ? value : 'draw';
    render();
  });

  presets.addEventListener('click', (event) => {
    const chip = (event.target as Element).closest<HTMLElement>('.chip');
    if (chip) update(setBudgetMinutes(turns(), Number(chip.dataset.minutes)));
  });

  custom.addEventListener('change', () => {
    const minutes = Number(custom.value);
    update(isValidBudgetMinutes(minutes) ? setBudgetMinutes(turns(), minutes) : turns()); // invalid: the field goes back
  });
  custom.max = String(MAX_BUDGET_MINUTES);

  orderField.addEventListener('change', async (event) => {
    const order = (event.target as HTMLInputElement).value === 'list' ? 'list' : 'draw';
    if (touched && reviewing() && order === 'list' && !(await confirmAction({ title: t.orderChangeTitle, body: t.orderChangeBody, confirm: t.orderChangeConfirm }))) return render(); // the radio goes back
    touched = false;
    update(setOrder(turns(), order));
  });

  startButton.addEventListener('click', () => {
    const present = ids().filter((id) => !turns().absent.includes(id));
    if (present.length === 0) return host.say(t.turnsNeedPeople);
    const line = turns().order === 'draw' ? draftOrder(turns(), ids()) : null;
    if (turns().order === 'draw' && !line) {
      // A drawn order is drawn first and reviewed; the next press starts the day with it. Everyone is in the draw: the absent keep a place.
      touched = false;
      say(t.queueDrawn);
      return update(drawDraft(turns(), shuffle(ids())));
    }
    // Starting the day starts the first person's clock too; Undo goes back to the setup, order included.
    const wasTouched = touched;
    touched = false;
    const at = Date.now();
    const started = startSession(turns(), ids(), at, line ?? []); // list order needs none (startSession keeps the list's)
    const first = nextId(started, ids())!; // someone is present, checked above
    stepWithUndo(t.turnsSpeaking(nameOf(first)), speak(started, first, at), () => (touched = wasTouched));
  });

  redrawButton.addEventListener('click', async () => {
    if (touched && !(await confirmAction({ title: t.redrawTitle, body: t.redrawBody, confirm: t.redrawConfirm }))) return;
    touched = false;
    say(t.queueDrawn);
    queueFold.open = false; // a new order is folded again
    update(drawDraft(turns(), shuffle(ids())));
  });

  tiles.list.addEventListener('click', (event) => {
    const item = (event.target as Element).closest<HTMLElement>('.tile');
    if (!item) return;
    const id = item.dataset.id!;
    if ((event.target as Element).closest('.tile-away')) return toggleAbsent(id);
    const next = speak(turns(), id, Date.now());
    if (next === turns()) return;
    stepWithUndo(t.turnsSpeaking(nameOf(id)), next);
  });

  // Space starts, pauses or resumes the clock; the right arrow passes the floor. Never while typing or on a focused control,
  // which keep their own keys, and never to close the day by accident.
  function onKey(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (mode !== 'turns' && !float.isOpen()) return;
    const key = event.key === ' ' ? pauseButton : event.key === 'ArrowRight' ? nextButton : null;
    if (!key || key.closest('[hidden]') || (event.target as Element).closest('input, textarea, select, button, a, summary, dialog, [contenteditable]')) return;
    if (key === nextButton && nextId(turns(), ids()) === null) return;
    event.preventDefault();
    if (!event.repeat) key.click(); // holding the key down is one press
  }
  document.addEventListener('keydown', onKey);

  floatButton.addEventListener('click', async () => {
    if (float.isOpen()) return float.close();
    if (!(await float.open())) return host.say(t.floatFailed);
    float.window()?.addEventListener('keydown', onKey);
  });
  $('turns-unfloat').addEventListener('click', float.close);

  // After a pointer click the button lets go of the focus, so Space then drives the clock instead of repeating the last press.
  const letGo = (event: MouseEvent) => event.detail > 0 && (event.currentTarget as HTMLElement).blur();
  pauseButton.addEventListener('click', letGo);
  nextButton.addEventListener('click', letGo);

  pauseButton.addEventListener('click', () => {
    const session = turns().current;
    if (!session?.activeId) return;
    if (session.activeSince === null) {
      say(t.turnsSpeaking(nameOf(session.activeId)));
      update(speak(turns(), session.activeId, Date.now()));
    } else {
      say(t.turnsPaused);
      update(pause(turns(), Date.now()));
    }
  });

  nextButton.addEventListener('click', () => {
    if (isPassing()) return cat.settle(); // pressed again: skip the rest of the scene
    const up = nextId(turns(), ids());
    if (!up) return afterCut(finishDay); // everyone has spoken: the button closes the day
    if (turns().current?.activeId == null) return stepWithUndo(t.turnsSpeaking(nameOf(up)), speak(turns(), up, Date.now())); // the first one starts at once
    afterCut((before) => stepWithUndo(t.turnsUp(nameOf(up)), handOver(turns(), up, Date.now()), undefined, before)); // then each one waits for their own click to start
  });

  function finishDay(before: ListTurns = turns()) {
    const saved = finish(turns(), host.list().people, Date.now());
    mode = 'ranking'; // the day just saved is in the score now
    stepWithUndo(t.turnsSaved(saved.sessions.length), saved, () => (mode = 'turns'), before);
    host.absenceChanged(); // a finished day clears today's absences
  }

  $('turns-finish').addEventListener('click', () => finishDay());

  $('turns-discard').addEventListener('click', async () => {
    if (!(await confirmAction({ title: t.turnsDiscardTitle, body: t.turnsDiscardBody, confirm: t.turnsDiscardConfirm }))) return;
    update(cancelSession(turns()));
    host.say(t.turnsDiscarded);
  });

  // Coming back to a throttled tab: catch up right away and take the screen lock again.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (mode === 'turns') paint(Date.now());
    syncRuntime();
  });

  return { open, refresh, forget, absent, toggleAbsent };
}
