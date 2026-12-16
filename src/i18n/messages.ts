// All user-facing text, one file per language (es.ts, en.ts). Pages read both here at build time; the browser
// gets only its own language through src/scripts/home-es.ts or home-en.ts.
import { en } from './en';
import { es, type Messages } from './es';

export type Lang = 'es' | 'en';
export const LANGS: readonly Lang[] = ['es', 'en'];
export type { Messages };
export const messages: Record<Lang, Messages> = { es, en };
