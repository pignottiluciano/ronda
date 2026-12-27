import { draw, formatResult, validateDraw, type DrawResult } from '../lib/draw';
import type { Messages } from '../i18n/messages';
import { $, t, useMessages } from './dom';
import {
  activeList, addList, clearPeople, movePerson, removeList, renameList, setActive, setTurns, updateList, type ListStore,
} from '../lib/lists';
import { NOTICE_KEY, readStore, writeStore } from './storage';
import { confirmAction } from './confirm';
import { notify } from './notify';
import { createPeopleEditor } from './people-editor';
import { shareText } from './share';
import { initTurns } from './turns';

const form = $<HTMLFormElement>('draw-form');
const groups = $<HTMLInputElement>('groups');
const count = $('count');
const error = $('error');
const results = $('results');
const output = $('output');
const resultActions = $('result-actions');
const status = $('status');
const tabs = $('tabs');
const listName = $('list-name');
const listNameInput = $<HTMLInputElement>('list-name-input');
const saved = $('saved');
const deleteDialog = $<HTMLDialogElement>('delete-dialog');
const turnsToggle = $<HTMLButtonElement>('turns-toggle');
const lede = $('lede');
const peopleSummary = $('people-summary-text');

const emptyState = output.firstElementChild!.cloneNode(true);
let store: ListStore; // read in start(), once the page's language is set
let last: DrawResult | null = null;

let turns: ReturnType<typeof initTurns>;

function setStatus(message: string, undo?: () => void) {
  status.textContent = message;
  notify(message, undo);
  $('toast').dataset.echo = ''; // the status line shows it too
}

function persist() {
  const ok = writeStore(store);
  saved.hidden = !ok;
  if (!ok) setStatus(t.saveFailed);
}

// Names are set as text, never as HTML.
function renderTabs(scrollToActive = false) {
  tabs.replaceChildren(
    ...store.lists.map((list) => {
      const count = list.people.length;
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'tab';
      tab.dataset.id = list.id;
      tab.setAttribute('aria-label', `${list.name}, ${t.participant(count)}`);
      if (list.id === store.activeId) tab.setAttribute('aria-current', 'true');
      const small = document.createElement('small');
      small.textContent = String(count);
      tab.append(list.name, small);
      return tab;
    }),
  );
  if (scrollToActive) tabs.querySelector('[aria-current]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

const people = () => activeList(store).people;

function save() {
  store = updateList(store, activeList(store).id, { groups: Math.max(1, parseInt(groups.value, 10) || 1) });
  persist();
  renderTabs();
}

const present = () => people().filter((p) => !turns.absent().has(p.id));

function updateCount() {
  const away = people().length - present().length;
  count.textContent = away ? t.participantsAway(present().length, away) : t.participant(people().length);
  peopleSummary.textContent = count.textContent;
}

// The text under the title follows the mode: a list with turns has no draw or groups to talk about.
function updateLede() {
  lede.textContent = activeList(store).turns ? t.ledeTurns : t.lede;
}

function showError(message: string | null) {
  error.textContent = message ?? '';
  error.hidden = !message;
  peopleEditor.input.setAttribute('aria-invalid', String(Boolean(message) && present().length < 2));
}

function commit(next: ListStore) {
  store = next;
  persist();
  renderTabs();
  turns.refresh(); // drops people who left from the day in progress
  peopleEditor.render();
  updateCount();
  markStale();
}

const peopleEditor = createPeopleEditor({
  store: () => store,
  commit,
  absent: () => turns.absent(),
  toggleAbsent: (id) => turns.toggleAbsent(id),
  say: (message) => setStatus(message),
});

function staggered<T extends HTMLElement>(node: T, index: number): T {
  node.classList.add('enter');
  node.style.setProperty('--i', String(index));
  return node;
}

// Names are always set via textContent, never as HTML.
function renderOrder(order: string[]): HTMLElement {
  const list = document.createElement('ol');
  list.className = 'order';
  list.setAttribute('role', 'list'); // list-style: none drops list semantics in Safari
  order.forEach((name, i) => {
    const item = document.createElement('li');
    item.textContent = name;
    list.append(staggered(item, i));
  });
  return list;
}

function renderGroups(result: DrawResult): HTMLElement {
  const grid = document.createElement('div');
  grid.className = 'groups';
  result.forEach((members, i) => {
    const card = document.createElement('article');
    card.className = 'group';
    const header = document.createElement('header');
    const title = document.createElement('h3');
    title.textContent = t.group(i + 1);
    const size = document.createElement('span');
    size.className = 'group-size';
    size.textContent = t.member(members.length);
    header.append(title, size);
    const list = document.createElement('ul');
    for (const name of members) {
      const item = document.createElement('li');
      item.textContent = name;
      list.append(item);
    }
    card.append(header, list);
    grid.append(staggered(card, i));
  });
  return grid;
}

// The empty state is server-rendered; once a draw exists it is only replaced, never restored.
function render(result: DrawResult) {
  output.replaceChildren(result.length === 1 ? renderOrder(result[0]!) : renderGroups(result));
  resultActions.hidden = false;
  results.classList.remove('is-stale');
}

function runDraw(): boolean {
  const list = present().map((p) => p.name);
  const groupCount = Number(groups.value);
  const problem = validateDraw(list.length, groupCount);
  showError(problem && (problem === 'max' ? t.errorMax(list.length) : problem === 'min' ? t.errorMin : t.errorInteger));
  if (problem) return false;
  last = draw(list, groupCount);
  render(last);
  setStatus(
    groupCount === 1 ? t.doneOrder(list.length) : t.doneGroups(groupCount, list.length),
  );
  return true;
}

function scrollToResults() {
  // Desktop shows results side by side; only stacked layouts need to scroll.
  if (!matchMedia('(max-width: 56.1875rem)').matches) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  results.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

function markStale() {
  if (!last || results.classList.contains('is-stale')) return;
  results.classList.add('is-stale');
  setStatus(t.stale);
}

// Switching lists drops the previous result: it belonged to another list.
function loadActive() {
  const list = activeList(store);
  peopleEditor.reset();
  turnsToggle.setAttribute('aria-pressed', String(list.turns));
  updateLede();
  turns.open();
  peopleEditor.render();
  groups.value = String(list.groups);
  listName.textContent = list.name;
  last = null;
  output.replaceChildren(emptyState.cloneNode(true));
  resultActions.hidden = true;
  results.classList.remove('is-stale');
  showError(null);
  setStatus('');
  updateCount();
  renderTabs(true);
}

function startRename() {
  listNameInput.value = activeList(store).name;
  listName.hidden = true;
  listNameInput.hidden = false;
  listNameInput.focus();
  listNameInput.select();
}

function finishRename(apply: boolean) {
  if (listNameInput.hidden) return; // Enter hides the input, which then also fires blur
  listNameInput.hidden = true;
  listName.hidden = false;
  if (!apply) return;
  store = renameList(store, activeList(store).id, listNameInput.value);
  persist();
  listName.textContent = activeList(store).name;
  renderTabs(true);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (runDraw()) scrollToResults();
});

$('again').addEventListener('click', runDraw);

$('share').addEventListener('click', async () => {
  if (!last) return;
  const outcome = await shareText(formatResult(last, t.group));
  if (outcome === 'copied') setStatus(t.copied);
  if (outcome === 'failed') setStatus(t.shareFailed);
});

$('clear').addEventListener('click', async () => {
  const total = people().length;
  if (total && !(await confirmAction({ title: t.clearTitle, body: t.clearBody(total), confirm: t.clearConfirm }))) return;
  showError(null);
  commit(clearPeople(store, activeList(store).id));
  peopleEditor.cleared();
});

groups.addEventListener('input', () => {
  save();
  markStale();
});

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-step]')) {
  button.addEventListener('click', () => {
    const max = Math.max(1, present().length);
    const current = parseInt(groups.value, 10) || 1;
    groups.value = String(Math.min(max, Math.max(1, current + Number(button.dataset.step))));
    save();
    markStale();
  });
}

tabs.addEventListener('click', (event) => {
  const tab = (event.target as Element).closest<HTMLElement>('[data-id]');
  if (!tab || tab.dataset.id === store.activeId) return;
  store = setActive(store, tab.dataset.id!);
  persist();
  loadActive();
});

$('new-list').addEventListener('click', () => {
  store = addList(store, t.defaultListName(store.lists.length + 1));
  persist();
  loadActive();
  startRename();
});

turnsToggle.addEventListener('click', () => {
  const list = activeList(store);
  store = setTurns(store, list.id, !list.turns);
  persist();
  turnsToggle.setAttribute('aria-pressed', String(!list.turns));
  updateLede();
  turns.refresh();
  peopleEditor.render();
  updateCount();
  setStatus(list.turns ? t.turnsOff : t.turnsOn);
});

$('rename').addEventListener('click', startRename);
listNameInput.addEventListener('blur', () => finishRename(true));
listNameInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    finishRename(true);
    $('rename').focus();
  } else if (event.key === 'Escape') {
    finishRename(false);
    $('rename').focus();
  }
});

// The backup code loads only when someone uses it. The settings menu closes first: it would cover the message.
const settingsMenu = $('settings-menu');
const backupFile = $<HTMLInputElement>('backup-file');
$('backup-export').addEventListener('click', async () => {
  settingsMenu.hidePopover();
  (await import('./backup')).exportBackup();
});
$('backup-import').addEventListener('click', () => {
  settingsMenu.hidePopover();
  backupFile.click();
});
backupFile.addEventListener('change', async () => {
  const file = backupFile.files?.[0];
  backupFile.value = ''; // so choosing the same file again fires change again
  if (file) await (await import('./backup')).importBackup(file);
});

$('delete').addEventListener('click', () => {
  $('delete-title').textContent = t.deleteTitle(activeList(store).name);
  deleteDialog.showModal();
});

deleteDialog.addEventListener('close', () => {
  const confirmed = deleteDialog.returnValue === 'delete';
  deleteDialog.returnValue = '';
  if (!confirmed) return;
  const { id, name } = activeList(store);
  store = removeList(store, id, t.defaultListName(1));
  turns.forget(id);
  persist();
  loadActive();
  setStatus(t.listDeleted(name));
});

/** Starts the page in one language. Called by home-es.ts or home-en.ts, so each page ships only its own text.
 * `t` is set before anything reads it: the store's default list name and every first render need it. */
export function start(messages: Messages) {
  useMessages(messages);
  store = readStore(t.defaultListName(1));
  turns = initTurns({
    list: () => activeList(store),
    listIds: () => store.lists.map((list) => list.id),
    say: (message, undo) => setStatus(message, undo),
    absenceChanged: () => {
      peopleEditor.render();
      updateCount();
      markStale();
    },
    movePerson: (id, toIndex) => commit(movePerson(store, activeList(store).id, id, toIndex)),
  });

  loadActive();

  try {
    const notice = sessionStorage.getItem(NOTICE_KEY);
    sessionStorage.removeItem(NOTICE_KEY);
    if (notice) setStatus(notice);
  } catch {
    // Blocked storage: nothing to show.
  }
}
