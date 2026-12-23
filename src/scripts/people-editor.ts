// The people box: badges around a text input. Add (Enter or a pasted list), edit a name in place, remove (× or
// Backspace twice) and, with turns, mark someone as not here. app.ts owns the store; this module only asks for changes.
import { MAX_PEOPLE, activeList, addPeople, removePerson, renamePerson, type ListStore, type Person } from '../lib/lists';
import { confirmAction } from './confirm';
import { $, t } from './dom';

interface PeopleOptions {
  store(): ListStore;
  /** Saves `next` and refreshes everything that shows the people, this box included. */
  commit(next: ListStore): void;
  absent(): Set<string>;
  toggleAbsent(id: string): void;
  say(message: string): void;
}

export function createPeopleEditor(host: PeopleOptions) {
  const tagbox = $('people');
  const input = $<HTMLInputElement>('person-input');
  const inputItem = input.parentElement!;
  const hint = $('names-hint');
  const template = $<HTMLTemplateElement>('person-template');

  let shown = new Set<string>(); // person ids already on screen, so only new badges animate
  let selectedId: string | null = null; // badge selected by the first Backspace

  const list = () => activeList(host.store());
  const people = () => list().people;

  /** Shows a problem under the box (and announces it), or restores the usual hint. */
  function warn(message: string | null) {
    hint.textContent = message ?? t.peopleHint;
    hint.classList.toggle('is-warning', Boolean(message));
    if (message) host.say(message);
  }

  // Names are set as text, never as HTML.
  function chip(person: Person): HTMLElement {
    const item = (template.content.firstElementChild as HTMLElement).cloneNode(true) as HTMLLIElement;
    item.dataset.id = person.id;
    item.classList.toggle('is-new', !shown.has(person.id));
    item.classList.toggle('is-selected', person.id === selectedId);
    const away = host.absent().has(person.id);
    item.classList.toggle('is-away', away);
    const name = item.querySelector<HTMLButtonElement>('.person-name')!;
    name.textContent = person.name;
    name.setAttribute('aria-label', t.personEdit(person.name));
    item.querySelector('.person-x')!.setAttribute('aria-label', t.personRemove(person.name));
    const toggle = item.querySelector<HTMLButtonElement>('.person-away')!;
    if (list().turns) {
      toggle.setAttribute('aria-pressed', String(away));
      toggle.setAttribute('aria-label', away ? t.awayBackToggle(person.name) : t.awayToggle(person.name));
    } else toggle.remove(); // absences only exist with turns
    return item;
  }

  // Badges are replaced around the input, never the input itself, so it keeps focus. A focused badge button
  // (the away toggle, say) goes back to the same person and control.
  function render() {
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusedId = focused?.closest<HTMLElement>('.person')?.dataset.id;
    const focusedClass = focused?.className;
    tagbox.querySelectorAll('.person').forEach((node) => node.remove());
    inputItem.before(...people().map(chip));
    shown = new Set(people().map((p) => p.id));
    if (focusedId && focusedClass) tagbox.querySelector<HTMLElement>(`[data-id="${CSS.escape(focusedId)}"] .${focusedClass}`)?.focus();
  }

  function select(id: string | null) {
    selectedId = id;
    render();
  }

  /** Adds what is new, reports what was skipped. Returns whether anything was added. */
  function addNames(raw: string[]): boolean {
    const { store: next, added, skipped } = addPeople(host.store(), list().id, raw);
    const single = raw.length === 1 ? (people().length >= MAX_PEOPLE ? t.peopleFull(MAX_PEOPLE) : t.personExists(skipped[0] ?? raw[0]!)) : null;
    const problem = skipped.length ? (single ?? t.peopleSkipped(skipped.length)) : null;
    if (added.length) host.commit(next);
    warn(problem);
    if (added.length) {
      const done = added.length === 1 ? t.personAdded(added[0]!) : t.peopleAdded(added.length);
      host.say(problem ? `${done} ${problem}` : done); // one announcement, not two that cut each other off
    }
    return added.length > 0;
  }

  function startEdit(item: HTMLElement) {
    const person = people().find((p) => p.id === item.dataset.id);
    if (!person) return;
    const field = document.createElement('input');
    field.className = 'person-edit';
    field.value = person.name;
    field.maxLength = 40;
    field.size = Math.max(6, person.name.length + 1);
    field.setAttribute('aria-label', t.personEditLabel(person.name));
    item.replaceChildren(field);
    field.focus();
    field.select();
    let finished = false; // Enter re-renders, and removing the focused field fires blur too
    const finish = (apply: boolean) => {
      if (finished) return;
      finished = true;
      const value = field.value.trim();
      if (apply && value && value !== person.name) {
        const result = renamePerson(host.store(), list().id, person.id, value);
        if (result.error === 'duplicate') warn(t.personExists(value));
        else {
          host.commit(result.store);
          host.say(t.personRenamed(person.name, value));
          return;
        }
      }
      render();
    };
    field.addEventListener('blur', () => finish(true));
    field.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== 'Escape') return;
      event.preventDefault();
      finish(event.key === 'Enter');
      tagbox.querySelector<HTMLElement>(`[data-id="${person.id}"] .person-name`)?.focus();
    });
  }

  /** Asks first: adding the name again makes a new person, without the saved days. `fromInput`: removed with Backspace, so the focus stays in the input for the next one. */
  async function removeAt(id: string, fromInput = false) {
    const index = people().findIndex((p) => p.id === id);
    const person = people()[index];
    if (!person) return;
    if (!(await confirmAction({ title: t.personRemoveTitle(person.name), body: t.personRemoveBody, confirm: t.personRemoveConfirm }))) return;
    selectedId = null;
    host.commit(removePerson(host.store(), list().id, id));
    host.say(t.personRemoved(person.name));
    const nextPerson = people()[Math.min(index, people().length - 1)];
    const target = !fromInput && nextPerson && tagbox.querySelector<HTMLElement>(`[data-id="${nextPerson.id}"] .person-name`);
    (target || input).focus();
  }

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault(); // inside the form, Enter would draw
      const value = input.value.trim();
      if (value && addNames([value])) input.value = '';
    } else if (event.key === 'Backspace' && !input.value) {
      const lastPerson = people().at(-1);
      if (!lastPerson) return;
      event.preventDefault();
      if (selectedId) removeAt(selectedId, true);
      else {
        select(lastPerson.id);
        host.say(t.personSelected(lastPerson.name));
      }
    } else if (event.key === 'Escape') {
      input.value = '';
      warn(null);
    } else if (selectedId && event.key !== 'Shift') {
      select(null);
    }
  });

  input.addEventListener('input', () => {
    if (hint.classList.contains('is-warning')) warn(null);
  });

  // Not a re-render: it could swallow the click that caused the blur (the x of a badge).
  input.addEventListener('blur', () => {
    selectedId = null;
    tagbox.querySelector('.is-selected')?.classList.remove('is-selected');
  });

  input.addEventListener('paste', (event) => {
    const text = event.clipboardData?.getData('text') ?? '';
    if (!/[\r\n]/.test(text.trim())) return; // a single name pastes into the input as usual
    event.preventDefault();
    addNames(text.split(/\r?\n/));
  });

  tagbox.addEventListener('click', (event) => {
    const target = event.target as Element;
    const item = target.closest<HTMLElement>('.person');
    if (target.closest('.person-away') && item) host.toggleAbsent(item.dataset.id!);
    else if (target.closest('.person-x') && item) removeAt(item.dataset.id!);
    else if (target.closest('.person-name') && item) startEdit(item);
    else if (!item) input.focus(); // clicking the empty part of the box
  });

  return {
    input,
    render,
    /** Another list is on screen: its badges are not an entrance, and nothing is selected or half typed. */
    reset() {
      shown = new Set(people().map((p) => p.id));
      selectedId = null;
      input.value = '';
      warn(null);
    },
    /** The list was emptied: nothing stays selected and the input is ready for the next name. */
    cleared() {
      selectedId = null;
      input.focus();
    },
  };
}
