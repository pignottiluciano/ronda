# Ronda

Static Astro site, no backend: draws an order or even groups from a list of names, and runs timed speaking turns with each person's average use of their time (Participation). Everything the user creates lives in their browser (`localStorage`). Spanish (`/`) and English (`/en/`). Live at <https://ronda-dusky.vercel.app>.

Read before working: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (code layout, stored data, offline) and [docs/DESIGN.md](docs/DESIGN.md) (tokens, look). What the app does: [README.md](README.md).

## Commands

- `npm start`: dev server on port 4710 (also `.claude/launch.json` → preview `ronda`).
- `npm test`: unit tests for `src/lib` (`tests/*.test.mjs`).
- `npm run check`: type-check (`astro check`, also `.astro` files).
- `npm run build`: production build. Run it and `npm run check` before saying a change is done.

## Rules

- `src/lib/` is pure logic (no DOM, storage or clock of its own) and has tests. `src/scripts/` only wires the DOM to it. New logic goes in `lib` with a test.
- Every user-facing string lives in `src/i18n/es.ts` and `en.ts` (`en` is typed as `Messages`, so a missing key fails the build). Scripts read the text through `t` from `src/scripts/dom.ts`, which is set when the page starts: never read `t` at the top level of a module.
- No new runtime dependencies. HTML and CSS before JavaScript; no UI frameworks.
- Mobile first: check 375px and 1280px.
- Accessible: real buttons and labels, visible focus, `prefers-reduced-motion`.

## Product decisions (do not undo without asking)

- No sound: the clock only changes color.
- Going over time is never cut off or punished; it just counts. The cat and the bomb on the speaker card are a joke, not a penalty: silent, no text, no effect on time or averages, and off by default.
- No accounts, no backend. Names, lists and times never leave the browser; only visits are measured (Vercel Web Analytics). Any new claim or tracker must match the privacy page (`Privacy.astro`).
- Participation is neutral: list order, no places, no winner. The podium is an opt-in per list, off by default. Overtime is "Extra time", never a fault.
- A drawn order is not shown during the day.

## When behavior changes

If a change alters what the user sees or does, run the **`ronda-docs`** skill before committing: it updates the help page (es and en), README, CHANGELOG and, when needed, ARCHITECTURE. Internal refactors skip it.

To check a UI change in the browser and take screenshots, use the **`ronda-verify`** skill.

## Git

- Work on `development`; `main` is production (Vercel). Releases go through a PR `development` → `main`.
- Conventional commits in English (`feat:`, `fix:`, `docs:`, `chore:`).
- Do not commit or push unless asked.

## Astro reference

<https://docs.astro.build>: [routing](https://docs.astro.build/en/guides/routing/), [components](https://docs.astro.build/en/basics/astro-components/), [content collections](https://docs.astro.build/en/guides/content-collections/), [styling](https://docs.astro.build/en/guides/styling/), [i18n](https://docs.astro.build/en/guides/internationalization/).
