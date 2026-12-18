// Ranking UI: podium, table, history and settings for one list. The maths lives in src/lib/turns.ts;
// turns.ts owns the stored data and hands it over through `RankingHost`.
import { $, t } from './dom';
import type { SavedList } from '../lib/lists';
import { MAX_MIN_DAYS, PODIUM_MIN_DAYS, inListOrder, rankPercents, ranking, removeSession, resetSessions, setMinDays, type ListTurns, type Ranking, type Session } from '../lib/turns';
import { confirmAction } from './confirm';
import { canCopyImage, canShareImageFile, copyImage, downloadBlob, shareImage } from './share';
import { MAX_IMAGE_ROWS, renderRankingImage } from './share-image';

export interface RankingHost {
  list(): SavedList;
  turns(): ListTurns;
  update(next: ListTurns): void;
  say(message: string): void;
}

const lang = document.documentElement.lang === 'en' ? 'en' : 'es';
const dayFormat = new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' });

export function initRanking(host: RankingHost) {
  const empty = $('rank-empty');
  const body = $('rank-body');
  const meta = $('rank-meta');
  const how = $('rank-how');
  const podium = $('podium');
  const early = $('rank-early');
  const none = $('rank-none');
  const table = $('rank-scroll'); // the scrollable wrapper of the table: hiding it hides both
  const grid = $('rank-table');
  const rows = $('rank-rows');
  const few = $('rank-few');
  const fewHint = $('rank-few-hint');
  const fewList = $('rank-few-list');
  const history = $('history');
  const historyBox = $('rank-history');
  const historyEdit = $<HTMLButtonElement>('history-edit');
  const minDays = $<HTMLInputElement>('min-days');
  const shareButton = $<HTMLButtonElement>('rank-share');
  const copyButton = $<HTMLButtonElement>('rank-copy');
  const downloadButton = $<HTMLButtonElement>('rank-download');
  const copyable = canCopyImage();
  const shareable = canShareImageFile();
  const resetButton = $<HTMLButtonElement>('rank-reset');
  // Drawn ahead of the click: sharing must start inside the tap, and fonts and canvas take a moment.
  let prepared: Promise<Blob> | null = null;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function renderPodium(top: Ranking['rows'], percent: Map<string, string>) {
    // Lowest in the middle, second on the left, third on the right.
    const slots = [top[1], top[0], top[2]].filter((row): row is Ranking['rows'][number] => row !== undefined);
    podium.replaceChildren(
      ...slots.map((row) => {
        const item = el('div', 'podium-item');
        item.dataset.pos = String(row.position);
        item.append(el('span', 'podium-av', ([...row.name][0] ?? '').toLocaleUpperCase()), el('span', 'podium-name', row.name), el('span', 'podium-step', percent.get(row.personId) ?? ''));
        return item;
      }),
    );
    podium.hidden = slots.length === 0;
  }

  function renderRows(list: Ranking['rows'], percent: Map<string, string>, podiumShown: boolean) {
    rows.replaceChildren(
      ...list.map((row) => {
        const tr = el('tr');
        tr.dataset.first = String(podiumShown && row.position === 1);
        const avg = el('td');
        avg.title = t.rankAvgLabel(percent.get(row.personId) ?? '');
        const cell = el('div', 'rank-avg');
        const bar = el('span', 'bar');
        const fill = el('i');
        fill.style.transform = `scaleX(${Math.min(1, row.score)})`;
        bar.append(fill);
        cell.append(bar, el('span', undefined, percent.get(row.personId) ?? ''));
        avg.append(cell);
        tr.append(el('td', undefined, String(row.position)), el('td', undefined, row.name), avg, el('td', undefined, String(row.days)));
        return tr;
      }),
    );
  }

  const dateOf = (session: Session) => dayFormat.format(new Date(session.endedAt));

  // Deleting a day is rare and cannot be undone, so the buttons only show while editing.
  function setHistoryEditing(on: boolean) {
    historyBox.dataset.editing = String(on);
    historyEdit.setAttribute('aria-pressed', String(on));
    historyEdit.textContent = on ? t.peopleEditDone : t.peopleEdit;
  }

  function renderHistory(turns: ListTurns) {
    history.replaceChildren(
      ...[...turns.sessions].reverse().map((session) => {
        const item = el('li');
        const date = dateOf(session);
        const time = timeFormat.format(new Date(session.endedAt));
        const present = session.entries.filter((e) => !e.absent);
        const over = present.filter((e) => e.spokenMs > session.budgetMs).length;
        const minutes = Math.max(1, Math.round(present.reduce((sum, e) => sum + e.spokenMs, 0) / 60_000));
        const main = el('div', 'history-main');
        const when = el('span', 'history-date', date);
        when.append(el('span', 'history-time', ` · ${time}`));
        const facts = el('div', 'history-facts');
        facts.append(el('span', 'fact', t.rankDayPresent(present.length, session.entries.length)), el('span', 'fact', t.rankDayMinutes(minutes)));
        if (over > 0) facts.append(el('span', 'fact fact-over', t.rankDayOver(over)));
        main.append(when, facts);
        const remove = el('button', 'btn btn-small history-delete', t.rankDayDeleteConfirm);
        remove.type = 'button';
        remove.dataset.id = session.id;
        remove.setAttribute('aria-label', t.rankDeleteDay(`${date} · ${time}`)); // two days can share a date
        item.append(main, remove);
        return item;
      }),
    );
  }

  function prepareImage(list: SavedList, rk: Ranking, turns: ListTurns, percent: Map<string, string>, podiumShown: boolean) {
    if (rk.rows.length === 0) return null;
    const shown = rk.rows.slice(0, MAX_IMAGE_ROWS);
    const last = turns.sessions.at(-1);
    const image = renderRankingImage({
      title: list.name,
      subtitle: turns.reveal.podium ? t.imageSubtitlePodium : t.imageSubtitle,
      dateLabel: last ? dayFormat.format(new Date(last.endedAt)) : '',
      podium: podiumShown,
      rows: shown.map((row) => ({ position: turns.reveal.podium ? row.position : null, name: row.name, percent: percent.get(row.personId) ?? '', days: t.imageDays(row.days) })),
      more: rk.rows.length > shown.length ? t.imageMore(rk.rows.length - shown.length) : null,
      footer: location.host,
    });
    image.catch(() => {}); // reported when someone actually asks for it
    return image;
  }

  function render() {
    const list = host.list();
    const turns = host.turns();
    const has = turns.sessions.length > 0;
    empty.hidden = has;
    body.hidden = !has;
    resetButton.hidden = !has;
    for (const button of [shareButton, copyButton, downloadButton]) button.hidden = true;
    minDays.value = String(turns.minDays);
    prepared = null;
    if (!has) {
      setHistoryEditing(false);
      return;
    }

    const ranked = turns.reveal.podium;
    const sorted = ranking(turns, list.people);
    const rk = ranked ? sorted : { rows: inListOrder(sorted.rows, list.people), fewData: inListOrder(sorted.fewData, list.people) };
    how.textContent = ranked ? t.rankHowPodium : t.rankHow;
    grid.dataset.ranked = String(ranked); // the place column
    meta.textContent = t.rankMeta(turns.sessions.length, turns.minDays);
    none.hidden = rk.rows.length > 0;
    table.hidden = rk.rows.length === 0;
    const percents = rankPercents(rk.rows, lang);
    const percent = new Map(rk.rows.map((row, i) => [row.personId, percents[i]!]));
    const podiumShown = ranked && turns.sessions.length >= PODIUM_MIN_DAYS;
    early.hidden = !ranked || podiumShown || rk.rows.length === 0;
    early.textContent = t.rankEarly(turns.sessions.length);
    renderPodium(podiumShown ? rk.rows.slice(0, 3) : [], percent);
    renderRows(rk.rows, percent, podiumShown);
    few.hidden = rk.fewData.length === 0;
    fewHint.textContent = t.rankFewHint(turns.minDays);
    fewList.replaceChildren(...rk.fewData.map((row) => el('li', undefined, `${row.name} · ${t.imageDays(row.days)}`)));
    renderHistory(turns);
    prepared = prepareImage(list, rk, turns, percent, podiumShown);
    shareButton.hidden = prepared === null || !shareable;
    copyButton.hidden = prepared === null || !copyable;
    downloadButton.hidden = prepared === null;
  }

  copyButton.addEventListener('click', async () => {
    if (!prepared) return;
    host.say((await copyImage(prepared)) === 'copied' ? t.imageCopied : t.imageCopyFailed);
  });

  downloadButton.addEventListener('click', async () => {
    if (!prepared) return;
    try {
      host.say(downloadBlob(await prepared, t.imageFile) ? t.imageDownloaded : t.imageFailed);
    } catch {
      host.say(t.imageFailed);
    }
  });

  shareButton.addEventListener('click', async () => {
    if (!prepared) return;
    try {
      const outcome = await shareImage(await prepared, t.imageFile, host.list().name);
      if (outcome === 'shared') host.say(t.imageDone);
      else if (outcome === 'failed') host.say(t.imageFailed);
    } catch {
      host.say(t.imageFailed);
    }
  });

  minDays.max = String(MAX_MIN_DAYS);
  minDays.addEventListener('change', () => host.update(setMinDays(host.turns(), Number(minDays.value)))); // invalid: the field goes back

  setHistoryEditing(false);
  historyEdit.addEventListener('click', () => setHistoryEditing(historyEdit.getAttribute('aria-pressed') !== 'true'));

  history.addEventListener('click', async (event) => {
    const button = (event.target as Element).closest<HTMLElement>('button[data-id]');
    const session = button && host.turns().sessions.find((s) => s.id === button.dataset.id);
    if (!session) return;
    const date = dateOf(session);
    if (!(await confirmAction({ title: t.rankDayDeleteTitle(date), body: t.rankDayDeleteBody, confirm: t.rankDayDeleteConfirm }))) return;
    host.update(removeSession(host.turns(), session.id));
    host.say(t.rankDayDeleted(date));
  });

  resetButton.addEventListener('click', async () => {
    if (!(await confirmAction({ title: t.rankResetTitle, body: t.rankResetBody, confirm: t.rankResetConfirm }))) return;
    host.update(resetSessions(host.turns()));
    host.say(t.rankResetDone);
  });

  return { render };
}

export type RankingView = ReturnType<typeof initRanking>;
