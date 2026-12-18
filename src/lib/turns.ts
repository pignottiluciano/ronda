// Turns: pure state transitions for the speaking-time game, no DOM, no storage, no clock of its own
// (`now` is always passed in). A running turn stores when it started, not a counter, so it stays right
// if the tab is throttled or reloaded.

const MINUTE = 60_000;

export const BUDGET_PRESETS = [2, 3, 5, 10, 15] as const;
export const DEFAULT_BUDGET_MINUTES = 5;
export const MAX_BUDGET_MINUTES = 60;

/** The day in progress. `spoken` holds finished turns only; the running one is `activeSince`. */
export interface CurrentSession {
  startedAt: number;
  budgetMs: number;
  order: string[]; // person ids, speaking order
  spoken: Record<string, number>;
  activeId: string | null;
  activeSince: number | null; // null while paused
}

export interface Entry {
  personId: string;
  name: string; // as it was that day, so history reads right after a rename or a removal
  spokenMs: number;
  absent: boolean;
}

export interface Session {
  id: string;
  endedAt: number;
  budgetMs: number;
  entries: Entry[];
}

/** How the speaking order is set when a day starts: drawn again, or as the list is. */
export type TurnOrder = 'draw' | 'list';

/** What the list shows that it otherwise keeps back. All off by default. */
export interface Reveal {
  nextOnPage: boolean; // with a drawn order, who is next (the "Next" button and the rows)
  nextOnFloat: boolean; // in the floating window, whatever the order
  draft: boolean; // the drawn order opens unfolded
  podium: boolean; // Participation as a ranking: podium, places and sorted by time used
}

export interface ListTurns {
  budgetMs: number; // equal for everyone
  order: TurnOrder;
  reveal: Reveal;
  minDays: number; // used by the ranking
  draft: string[] | null; // a drawn order waiting to be reviewed (moved around) before the day starts
  absent: string[]; // not here today; they stay out of the draw and of the turns
  sessions: Session[];
  current: CurrentSession | null;
}

/** Turn data by list id. */
export type TurnsStore = Record<string, ListTurns>;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const elapsed = (since: number, now: number) => Math.max(0, now - since);

export const emptyTurns = (): ListTurns => ({
  budgetMs: DEFAULT_BUDGET_MINUTES * MINUTE,
  order: 'draw',
  reveal: { nextOnPage: false, nextOnFloat: false, draft: false, podium: false },
  minDays: 1,
  draft: null,
  absent: [],
  sessions: [],
  current: null,
});

export const isValidBudgetMinutes = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_BUDGET_MINUTES;

/** The budget can only change between days. Invalid values are ignored. */
export function setBudgetMinutes(turns: ListTurns, minutes: number): ListTurns {
  return turns.current || !isValidBudgetMinutes(minutes) ? turns : { ...turns, budgetMs: minutes * MINUTE };
}

export const setReveal = (turns: ListTurns, key: keyof Reveal, value: boolean): ListTurns => ({ ...turns, reveal: { ...turns.reveal, [key]: value } });

/** Whether the name of who is next stays off screen. The card is in one place at a time: the floating window or the page, where a drawn order hides it. */
export const hidesNext = (turns: ListTurns, floating: boolean): boolean =>
  floating ? !turns.reveal.nextOnFloat : turns.order === 'draw' && !turns.reveal.nextOnPage;

/** Changing how the order is set drops a drawn order that was waiting. */
export const setOrder = (turns: ListTurns, order: TurnOrder): ListTurns => ({ ...turns, order, draft: null });

/** Keeps a drawn order for review. Everyone is in it: the absent keep their place and are skipped when speaking. */
export function drawDraft(turns: ListTurns, order: readonly string[]): ListTurns {
  return turns.current ? turns : { ...turns, draft: [...order] };
}

export const clearDraft = (turns: ListTurns): ListTurns => (turns.draft === null ? turns : { ...turns, draft: null });

/** The drawn order as it is now: people who left the list are out, newcomers go last. Null when nothing was drawn. */
export function draftOrder(turns: ListTurns, ids: readonly string[]): string[] | null {
  if (turns.draft === null) return null;
  const known = turns.draft.filter((id) => ids.includes(id));
  return [...known, ...ids.filter((id) => !known.includes(id))];
}

/** Moves one person inside the drawn order. Only the order of today changes; the list does not. */
export function moveDraft(turns: ListTurns, ids: readonly string[], id: string, toIndex: number): ListTurns {
  const line = draftOrder(turns, ids);
  const from = line?.indexOf(id) ?? -1;
  if (!line || from < 0 || toIndex < 0 || toIndex >= line.length || toIndex === from) return turns;
  line.splice(toIndex, 0, ...line.splice(from, 1));
  return { ...turns, draft: line };
}

/** Adds the running turn to the person who had it and stops the clock. */
function settle(current: CurrentSession, now: number): CurrentSession {
  if (current.activeId === null || current.activeSince === null) return current;
  const spoken = (current.spoken[current.activeId] ?? 0) + elapsed(current.activeSince, now);
  return { ...current, spoken: { ...current.spoken, [current.activeId]: spoken }, activeSince: null };
}

/** `order` (the draw, if there is one) goes first; everyone else follows in list order. */
export function startSession(turns: ListTurns, ids: readonly string[], now: number, order: readonly string[] = []): ListTurns {
  if (turns.current) return turns;
  const known = order.filter((id, i) => ids.includes(id) && order.indexOf(id) === i);
  const current: CurrentSession = {
    startedAt: now,
    budgetMs: turns.budgetMs,
    order: [...known, ...ids.filter((id) => !known.includes(id))],
    spoken: {},
    activeId: null,
    activeSince: null,
  };
  return { ...turns, draft: null, current };
}

/** Who is up, in order, without the people who are not here. Newcomers to the list go last. */
export function queue(turns: ListTurns, ids: readonly string[]): string[] {
  const known = (turns.current?.order ?? []).filter((id) => ids.includes(id));
  const rest = ids.filter((id) => !known.includes(id));
  return [...known, ...rest].filter((id) => !turns.absent.includes(id));
}

/** Gives the floor to `id` (resuming if they were paused). The previous speaker keeps what they used. */
export function speak(turns: ListTurns, id: string, now: number): ListTurns {
  const current = turns.current;
  if (!current || turns.absent.includes(id)) return turns;
  if (current.activeId === id && current.activeSince !== null) return turns;
  const settled = settle(current, now);
  const order = settled.order.includes(id) ? settled.order : [...settled.order, id];
  return { ...turns, current: { ...settled, order, activeId: id, activeSince: now } };
}

/** Gives the floor to `id` without starting their clock: whoever runs the day starts it with another click. */
export function handOver(turns: ListTurns, id: string, now: number): ListTurns {
  const current = turns.current;
  if (!current || turns.absent.includes(id) || current.activeId === id) return turns;
  const settled = settle(current, now);
  const order = settled.order.includes(id) ? settled.order : [...settled.order, id];
  return { ...turns, current: { ...settled, order, activeId: id, activeSince: null } };
}

export function pause(turns: ListTurns, now: number): ListTurns {
  return turns.current ? { ...turns, current: settle(turns.current, now) } : turns;
}

/** Works before a day starts too. Marking the speaker absent stops their clock. */
export function setAbsent(turns: ListTurns, id: string, absent: boolean, now: number): ListTurns {
  if (absent === turns.absent.includes(id)) return turns;
  const next = { ...turns, absent: absent ? [...turns.absent, id] : turns.absent.filter((other) => other !== id) };
  return absent && next.current?.activeId === id ? { ...next, current: settle(next.current, now) } : next;
}

export function spokenMs(turns: ListTurns, id: string, now: number): number {
  const current = turns.current;
  if (!current) return 0;
  const running = current.activeId === id && current.activeSince !== null ? elapsed(current.activeSince, now) : 0;
  return (current.spoken[id] ?? 0) + running;
}

/** The next present person who has not spoken yet, going on from whoever has the floor and wrapping around. */
export function nextId(turns: ListTurns, ids: readonly string[]): string | null {
  const current = turns.current;
  if (!current) return null;
  const line = queue(turns, ids);
  const from = current.activeId === null ? 0 : line.indexOf(current.activeId) + 1;
  for (let i = 0; i < line.length; i++) {
    const id = line[(from + i) % line.length]!;
    if (id !== current.activeId && (current.spoken[id] ?? 0) === 0) return id;
  }
  return null;
}

/** Saves the day (everyone in `people`, absent ones flagged) and clears the day and today's absences. */
export function finish(turns: ListTurns, people: readonly { id: string; name: string }[], now: number): ListTurns {
  if (!turns.current) return turns;
  const current = settle(turns.current, now);
  const entries = people.map((p) => ({
    personId: p.id,
    name: p.name,
    spokenMs: current.spoken[p.id] ?? 0,
    absent: turns.absent.includes(p.id),
  }));
  const session: Session = { id: newId(), endedAt: now, budgetMs: current.budgetMs, entries };
  return { ...turns, sessions: [...turns.sessions, session], current: null, absent: [] };
}

/** Share of the budget after which the clock and the bar turn amber: the last 20% is the time to wrap up. */
export const LATE_SHARE = 0.8;

export const MAX_MIN_DAYS = 99;

/** Days needed before someone enters the ranking. Invalid values are ignored. */
export function setMinDays(turns: ListTurns, days: number): ListTurns {
  return Number.isInteger(days) && days >= 1 && days <= MAX_MIN_DAYS ? { ...turns, minDays: days } : turns;
}

export function removeSession(turns: ListTurns, sessionId: string): ListTurns {
  return { ...turns, sessions: turns.sessions.filter((s) => s.id !== sessionId) };
}

/** Forgets every saved day; the budget, the minimum and the day in progress stay. */
export function resetSessions(turns: ListTurns): ListTurns {
  return { ...turns, sessions: [] };
}

export function cancelSession(turns: ListTurns): ListTurns {
  return { ...turns, current: null };
}

/** People who left the list leave the day and the absences. */
export function syncPeople(turns: ListTurns, ids: readonly string[]): ListTurns {
  const keep = (id: string) => ids.includes(id);
  const absent = turns.absent.filter(keep);
  const current = turns.current;
  if (!current) return absent.length === turns.absent.length ? turns : { ...turns, absent };
  const dropActive = current.activeId !== null && !keep(current.activeId);
  const spoken = Object.fromEntries(Object.entries(current.spoken).filter(([id]) => keep(id)));
  return {
    ...turns,
    absent,
    current: {
      ...current,
      order: current.order.filter(keep),
      spoken,
      activeId: dropActive ? null : current.activeId,
      activeSince: dropActive ? null : current.activeSince,
    },
  };
}

// ---- Ranking ----

export interface RankRow {
  personId: string;
  name: string;
  score: number; // spoken / budget over the days present; 0.5 is half the time they were given
  spokenMs: number;
  days: number; // days present
}

export interface Ranking {
  rows: (RankRow & { position: number })[]; // lowest score first; ties share a position
  fewData: RankRow[]; // present fewer days than the minimum
}

/**
 * Who speaks less, on average. Only the days a person was there count, and each day weighs by its own
 * budget, so missing a day neither helps nor hurts. People who never came, or who left the list, are not listed.
 */
export function ranking(turns: ListTurns, people: readonly { id: string; name: string }[], minDays = turns.minDays): Ranking {
  const totals = new Map<string, { spoken: number; budget: number; days: number }>();
  for (const session of turns.sessions) {
    for (const entry of session.entries) {
      if (entry.absent) continue;
      const total = totals.get(entry.personId) ?? { spoken: 0, budget: 0, days: 0 };
      total.spoken += entry.spokenMs;
      total.budget += session.budgetMs;
      total.days += 1;
      totals.set(entry.personId, total);
    }
  }
  const all = people.flatMap((p): RankRow[] => {
    const total = totals.get(p.id);
    return total ? [{ personId: p.id, name: p.name, score: total.spoken / total.budget, spokenMs: total.spoken, days: total.days }] : [];
  });
  const byScore = (a: RankRow, b: RankRow) => a.score - b.score || a.name.localeCompare(b.name);
  const rows: Ranking['rows'] = [];
  for (const row of all.filter((r) => r.days >= minDays).sort(byScore)) {
    const previous = rows.at(-1);
    const tied = previous !== undefined && Math.abs(previous.score - row.score) < 1e-9;
    rows.push({ ...row, position: tied ? previous.position : rows.length + 1 });
  }
  return { rows, fewData: all.filter((r) => r.days < minDays).sort(byScore) };
}

/** The neutral view: people in the order of the list, so the table does not say who spoke more or less. */
export function inListOrder<T extends { personId: string }>(rows: readonly T[], people: readonly { id: string }[]): T[] {
  return people.flatMap((p) => rows.find((r) => r.personId === p.id) ?? []);
}

/** Days saved before the podium is worth showing: one day says nothing yet. */
export const PODIUM_MIN_DAYS = 3;

/** The percent to print for each row: whole numbers, with one decimal only where rounding would make two different places look equal. */
export function rankPercents(rows: Ranking['rows'], locale: string): string[] {
  const whole = rows.map((r) => Math.round(r.score * 100));
  return rows.map((r, i) =>
    whole.some((w, j) => w === whole[i] && rows[j]!.position !== r.position)
      ? `${(r.score * 100).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
      : `${whole[i]}%`,
  );
}

// ---- Validating what comes back from storage ----

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isMs = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isBudgetMs = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= MINUTE && (v as number) <= MAX_BUDGET_MINUTES * MINUTE;
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

function parseEntry(v: unknown): Entry | null {
  if (!isRecord(v)) return null;
  const { personId, name, spokenMs: spoken, absent } = v;
  if (typeof personId !== 'string' || typeof name !== 'string' || !isMs(spoken) || typeof absent !== 'boolean') return null;
  return { personId, name, spokenMs: spoken, absent };
}

function parseSession(v: unknown): Session | null {
  if (!isRecord(v) || typeof v.id !== 'string' || !isMs(v.endedAt) || !isBudgetMs(v.budgetMs) || !Array.isArray(v.entries)) return null;
  const entries = v.entries.map(parseEntry);
  return entries.every((e) => e !== null) ? { id: v.id, endedAt: v.endedAt, budgetMs: v.budgetMs, entries } : null;
}

function parseCurrent(v: unknown): CurrentSession | null {
  if (!isRecord(v) || !isMs(v.startedAt) || !isBudgetMs(v.budgetMs) || !isStrings(v.order) || !isRecord(v.spoken)) return null;
  const { activeId, activeSince } = v;
  if (activeId !== null && typeof activeId !== 'string') return null;
  if (activeSince !== null && (!isMs(activeSince) || activeId === null)) return null;
  const entries = Object.entries(v.spoken);
  if (!entries.every(([, ms]) => isMs(ms))) return null;
  return {
    startedAt: v.startedAt,
    budgetMs: v.budgetMs,
    order: v.order,
    spoken: Object.fromEntries(entries) as Record<string, number>,
    activeId,
    activeSince,
  };
}

function parseListTurns(v: unknown): ListTurns | null {
  if (!isRecord(v) || !isBudgetMs(v.budgetMs) || !Number.isInteger(v.minDays) || (v.minDays as number) < 1) return null;
  if (!isStrings(v.absent) || !Array.isArray(v.sessions)) return null;
  const sessions = v.sessions.map(parseSession);
  if (!sessions.every((s) => s !== null)) return null;
  const current = v.current === null ? null : parseCurrent(v.current);
  if (v.current !== null && !current) return null;
  const order: TurnOrder = v.order === 'list' ? 'list' : 'draw'; // saved before the setting existed: drawn, as it always was
  const draft = v.current === null && isStrings(v.draft) ? v.draft : null;
  const reveal = isRecord(v.reveal) ? v.reveal : {};
  const flag = (key: keyof Reveal) => reveal[key] === true;
  return { budgetMs: v.budgetMs, order, reveal: { nextOnPage: flag('nextOnPage'), nextOnFloat: flag('nextOnFloat'), draft: flag('draft'), podium: flag('podium') }, minDays: v.minDays as number, draft, absent: v.absent, sessions, current };
}

/** Keeps the valid lists, and only those in `listIds` when given (turn data of a deleted list goes away). */
export function parseTurnsStore(data: unknown, listIds?: readonly string[]): TurnsStore {
  if (!isRecord(data)) return {};
  const store: TurnsStore = {};
  for (const [id, value] of Object.entries(data)) {
    if (listIds && !listIds.includes(id)) continue;
    const parsed = parseListTurns(value);
    if (parsed) store[id] = parsed;
  }
  return store;
}
