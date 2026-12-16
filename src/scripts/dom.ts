// Shared by every script: `$` finds an element by id, `t` is the page's text.
// The page's language: app.ts start() sets it, called by each page's entry (home-es.ts, home-en.ts)
// before anything reads it.
import type { Messages } from '../i18n/messages';

export let t: Messages;

export function useMessages(messages: Messages) {
  t = messages;
}

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
