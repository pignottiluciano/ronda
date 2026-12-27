# Design - Ronda

Source of truth for tokens is `src/styles/base.css` (imported by `global.css`). This file records the decisions behind them and
the rules for the turns and ranking feature. Mocks: `docs/turnos.html` (proposals A, B, C; chosen: A with B's turns and podium) and `docs/inicio-y-paletas.html`
(turn order control and dark palettes; chosen: B, the per-list "Order" control, with palette 2, "Noche tinta") and
`docs/ordenar.html` (reordering the list; chosen: C, the editable line in the turns setup, plus an away toggle per row) and
`docs/documentacion.html` (the help page) and `docs/mejoras-diseno.html` (nine refinements, all built: header menu, one clock, rows on phones, ranking).

## Direction
Utility app for groups, mobile first, used live in meetings and classes. Calm editorial: warm near-neutral
paper and charcoal, bordered surfaces without shadows, Fraunces for names and titles, Figtree for the rest,
one coral accent.
Dials: density 5, variance 3, motion 3. Mostly a tool people glance at while talking, so it stays predictable
and quiet; motion only confirms state changes (who is speaking, time over, saved).

## Principles
- **One accent, used for state.** Coral marks "now" (active speaker, active mode, primary action, filled ring). Never decoration.
- **Numbers carry the meaning.** Every ring, bar and podium step has the value as text next to it; the graphic is secondary.
- **Opt-in complexity.** Turns, ranking and history appear only on lists where the user turned them on. A list without turns looks exactly like today's.
- **Neutral about who "wins".** The ranking says "speaks less"; no medals, trophies or shaming. Overtime is shown, not punished.
- **Phone on a table.** The speaker's clock is readable from a distance (at least 3rem on mobile) and every control is at least 44px (2.75rem). Exception: the parts of a person badge are 32px (2rem) high (they sit in a wrapping box); the x, which deletes, keeps a 44px hit area through a pseudo-element, and the name button only edits (reversible).

## Color
Light keeps the warm paper. Dark is "Noche tinta": a cool ink neutral (hue 255) under the same coral, so the accent
stands out and cards separate from the background. Contrast measured in OKLCH to sRGB with WCAG 2.x (light / dark):

| Role | Use | Contrast |
| --- | --- | --- |
| `--ink` on `--bg` / `--surface` | body text | 15.4 / 16.0 and 15.3 / 13.0 |
| `--muted` on `--bg` / `--surface` / `--accent-soft` | secondary text | 5.6 / 9.1, 6.0 / 7.7, 5.0 / 6.2 |
| `--accent-ink` on `--surface` / `--accent-soft` | accent text, active labels | 5.6 / 7.4, 4.7 / 5.9 |
| `--on-accent` on `--accent` | primary button text | 5.1 / 7.8 |
| `--danger` on `--bg` / `--surface` | errors, overtime text | 7.6 / 6.5, 8.1 / 5.5 |
| `--accent` vs `--surface` / `--accent-soft` | filled ring and bar (non-text, 3:1) | 5.2 / 6.8, 4.3 / 5.5 |

New token:

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| `--control` | oklch(0.62 0.02 50) | oklch(0.62 0.02 255) | border of editable controls (tag box, inputs, steppers): 3.4:1+ on `--bg` and `--surface` in both themes (dark: 5.2 / 4.4) |

Known gap, not part of this feature: the existing `.names` and `.stepper` borders use `--line` (1.4:1). Move them to
`--control` when touching them; the new tag box uses `--control` from the start.

Ring track and bar track use `--line` (decorative, 1.4:1) because the time is always printed as text.
Overtime uses `--danger` for text and the ring turns full with a `+m:ss` label, never color alone.

## Typography
Families: Fraunces (names, titles, podium numbers), Figtree (everything else). Scale ratio 1.2 (`--t-xs` to `--t-xl`).
New sizes use existing tokens plus two display sizes, both with `font-variant-numeric: tabular-nums` so clocks do not jitter:

| Use | Size | Weight |
| --- | --- | --- |
| Speaker clock, active card | `3rem` (the floor for reading it from across a table) | 700 |
| Tile clock inside a ring | `--t-sm` | 700 |
| Podium score | `--t-xl`, Fraunces | 600 |
| Table numbers | `--t-sm` | 400, 700 for the first row |

## Units
Sizes are `rem`, with 1rem = 16px, so raising the browser's or the phone's default text size grows the boxes around the text
and nothing gets cramped (at the normal size nothing moves). Never set `html { font-size: 62.5% }`: it overrides that setting.
Stay in `px`: 1 to 3px lines (borders, outlines, offsets), `999px` and `50%` radii, the thin `.bar` tracks, the share image
canvas (1080x1350 is a fixed image) and the floating window request. Media queries use rem too (24.9375, 29.9375 and
56.25rem; the JS `matchMedia` in `app.ts` repeats 56.1875rem), and browsers evaluate them against the browser's default text
size, not the page's. Grids with a minimum column use `minmax(min(Xrem, 100%), 1fr)` so a big text size cannot push the page
wider than the screen; the ranking table scrolls sideways inside its own region when it does not fit.

## Space, shape, elevation
Spacing scale 4, 8, 12, 16, 24, 32, 48, 64 (existing). Radius: `--radius` 16 for cards and tiles, `--radius-sm` 10 for
controls, 999px for person badges and mode pills (nested elements use the smaller radius). No shadows; elevation is
border plus `--surface` over `--bg`. Container 1120px (70rem). Desktop layout is two columns (list left, active mode right).

## Motion
Durations: fast 150ms, base 250ms. Easing `--ease-out`. Motion is used for: a badge entering and leaving, the active
tile border, ring progress (updates per tick, no CSS transition), the podium steps on first show.
Reduced motion: no entrance or step animation; changes are instant. The ring and bar keep updating because they carry data.
No sound anywhere.

## Components
**Person badge (tag box).** A bordered box (`--control`, accent border and `--accent-soft` outline on focus-within) holding a
list of badges followed by the input. Badge: 32px (2rem) pill, `--accent-soft` fill, name button plus a 28px x button.
States: default; selected (second step of Backspace, accent outline); absent today (dashed border, struck-through,
only on lists with turns); editing (the name becomes an input in place). Name button edits, x removes after a confirmation (a removed person loses their place in the ranking).
Enter adds, pasted lines add one badge each, duplicates and empty names are rejected with a hint, never silently.
Labels: x is "Remove Ana"; the live region announces "Ana added" and "Ana removed".

**Mode control.** Segmented control with three options (Draw, Turns, Ranking) built from native radio inputs, so
keyboard and screen reader behavior is free. Shown only on lists with turns on; otherwise the list shows today's draw
form with no control. The switch "Use turns" lives in the list tools next to rename and delete.

**Turn row.** Every screen shows the people of the day as one list (chosen from `docs/turnos-lista.html`, option 1; not chosen: sections "coming up / done / not here", option 2). Each person is a 48px row in speaking order: a 32px conic ring (`aria-hidden`), name and state, the time on the right, and the away toggle as a 44px icon. Tiles in a grid were dropped: at 1280px they took the same height (400px for six) but read in a zigzag and repeated "Not here" on each one.
One clock everywhere, like the card: time left for whoever is speaking, paused or waiting (the ring drains), time used for whoever already spoke ("Done · used"). Over time: ring full and `+m:ss` in `--danger`. State labels: "Done · used", "Speaking · left", "Paused · left", "Up now", "Next" (in `--accent-ink`), "Waiting", "Not here" (name struck through, dashed border). A done person has no away toggle.
The ring is `--control` grey for waiting and done, so color marks only who is next, has the floor, is paused or went over.
The row's main part is a `<button>` that gives the floor to that person and pauses the previous one; the active one has `aria-current="true"`.
Controls: a square icon button for the clock (▶ green to start, ⏸ neutral to pause, ▶ amber to resume) and a wide Next button (coral; outlined while the clock is the next press, so two filled buttons never sit together). "Not here" lives on each row; Finish is secondary and Discard is red text. State colors: `--go` speaking, `--accent` up now, `--hold` paused, `--danger` over time. **Speaker card.** One strip (chosen from `docs/tarjeta-compacta.html`, option B; not chosen: name and clock side by side under a header, option A): the clock first at 3rem, then the label, the name and "of 05:00", and Float as a 44px icon button (its name as label and title). The bar and the controls go below. About 163px high instead of 300. In the DOM the name comes before the clock, so it is read first.
**Time steps.** The clock and the bar change together: green while there is time, amber (`--hold-ink`) in the last 20% (`LATE_SHARE`, `data-late`), red once over, with the bar full again. Each color means one thing; the clock text stays the data. Not chosen: a continuous green-to-red mix (it looked red before anyone was over). Color changes fade in 600ms and the bar drains with a 250ms linear transition; reduced motion keeps the colors and drops the transitions.
The floating card (320×170, or 320×230 with the cat) uses the same strip without the label, "of 05:00" and the Float button.

**The cat and the bomb.** A joke at the side of the speaker card: a cat behind a square bomb, inline SVG with CSS, so it follows the theme and works offline. Chosen from `docs/gatito.html` (A, at the side, in SVG); not chosen: above the clock (it pushes the clock down), Blender frames (about 1 MB for a small gain at 150px) and three.js (a runtime dependency heavier than the whole app). With the cat the name goes under the clock.
The cat is a tabby drawn close to a real one (mock: `docs/gatito-real.html`, against the first, flatter version): green eyes whose pupils open with fear, ears that flatten, a tail that waves from its base and puffs up, breathing that speeds up, a tremor in bursts. Burnt stays a cartoon (white eyes with dots) so it is funny and not sad.
Poses follow the share of the time used: calm, in doubt from 40%, nervous from 60%, panic from 80% (with the amber clock), then one explosion and singed while over. When the speaker finished in time, Next stops the clock and waits 1.8s while the cat cuts the wire and cheers; then the floor passes. The label says "Done in time" and a second press skips the scene. Tapping a person passes at once, with no scene. Paused freezes it.
It is the one exception to "motion only confirms state changes" and must stay a joke about the cat, not about the person: no text, no sound, nothing cut off, no effect on the ranking. It is `aria-hidden` (the clock is the data), blinks at most twice a second, keeps still poses with reduced motion, and it is off until someone turns it on in Settings.

**Drawn order review.** With the order "Drawn" the button reads "Draw the order"; pressing it shows the same line (title "Today's order · drawn") with a "Draw again" ghost button and "Start turns" as the primary, which also starts the first clock. Moves change only today's order (`ListTurns.draft`, kept across reloads, dropped on start or when the order setting changes); the list is untouched. Drawing again or switching to "As listed" asks first only if someone was moved. Chosen from `docs/orden-sorteado.html` (A); not chosen: pinning first/last before the draw (B) and "let them go next" during the day (C). The setup block stops at 32rem so the line, the hint and the buttons share one right edge.

**Today's line (Fila de hoy).** Shown in the turns setup only when the order is "As listed" and no day is in progress,
because that is the only place where list order changes anything (the draw shuffles anyway). One row per person in list
order: drag handle, name, away toggle, up and down buttons (44px each). The number counts present people only, so it is
the real speaking order; an absent row shows "–", a dashed `--control` border and a struck-through name (not color alone).
The away toggle is the same data as the badge one. Moving a row moves the person in the list, so the badges follow.
Keyboard and screen readers use the arrows (the handle is `aria-hidden` and not focusable); after a move the focus stays
on the same person, on the other arrow when its own got disabled at an edge, and the live region says "Diego, position 2 of 5".
Drag uses pointer events on the handle (touch and mouse, no library); release reports the move once, a cancelled pointer
restores the order. Height caps at `min(60vh, 28rem)` with scroll for long lists.
Not chosen: a separate "Sort" mode on the badges (A: one more mode, far from where order matters) and tap-to-place (B: less
obvious the first time).

**Podium.** Shown from the third saved day (`PODIUM_MIN_DAYS`); before that, a note and the table alone, with no bold first row. The three lowest averages, lowest in the middle and tallest, Fraunces percentages inside the steps; fewer than
three people shows only those. The podium opens the panel; the scoring note and the image buttons come after the table. Below the podium, the ranking table: position, name, bar plus percent, days present.
People under the minimum days appear after the table under "Not enough data". Ties share a position.

**Percentages** are whole numbers, with one decimal only on rows that rounding would make look equal while holding different places (`rankPercents`); real ties stay whole.

**Folded people (phones).** While a day is in progress the people box and the lede fold into one line, "5 participants · 1 not here" plus an Edit button, so the clock is on the first screen. Wide screens keep the box. The setup folds it too on a phone when the list opens with two or more people (`data-folded`); a list being filled stays open.

**Ranking table.** Columns: position, person, average (bar plus text), days. Row of the first place in bold. Absent-only people are not ranked.

**Share image.** 1080x1350 (4:5) PNG made on a canvas: list name and date, podium, up to 10 table rows ("and N more"),
Ronda mark at the bottom. Uses the light palette always (it leaves the app), Fraunces and Figtree, text at least 28px.

## Layout and responsive
Breakpoint 900px = 56.25rem (existing). Below it everything stacks (the list first, then the right column); the badge box is
full width. From 56.25rem the list column is `minmax(20rem, 25rem)` and the right column shows the selected mode; Ranking
replaces Turns in that column rather than adding a third one. The mode control is the title of that column: two tabs, **Turns | Ranking**, in the heading face with an accent underline on the active one (Fraunces at `--t-xl`; the panels' own headings stay for screen readers). It moved there from a full-width segmented bar under the list text, which sat far from what it changes and cost a row; on a phone the tabs now come after the people box. Mock: `docs/pestanas.html`. The people of a day in progress are one list of rows on every width; from 56.25rem wide and 46rem tall the page fits the window and only that list scrolls.
Verify at 320, 375, 768 and 1280px, and with the text size at 125% and 150%: no horizontal scroll, 44px targets.

## Content
Voice: plain, direct, Spanish first (`es`) with `en` parity in `src/i18n/messages.ts`. Sentence case, specific verbs
("Give the floor", "Finish and save the day"). Mock data in `docs/turnos.html` is labelled as example. No invented metrics.

**Help page.** One page per language (`/documentation/`, `/en/documentation/`) with a table of contents and seven short
sections. Text only, written for the person using the app, with the app's own icons inline (`.ic`, a 1.4em box centered
on the line) and keys as `<kbd>`. Button names match the labels in `messages.ts` so people find them on screen; when a
feature changes, update `DocsEs.astro` and `DocsEn.astro`. Not chosen: screenshots (they go stale) and live mocks (cost).
The header is the brand, the help link and a gear. The gear opens the settings menu: a popover under the button from 640px (40rem), a sheet from the bottom under it. Under 40rem the help link moves into the menu, so the header is the brand and the gear. The menu has *This list* (named with the list, shown first and only when the list has turns) *General* (screen lock, theme, language) and *Backup* (export, import); switches apply at once, with no Save. Chosen from three mocks (`docs/ajustes.html`): the popover was the lightest; a dialog and a tabbed side panel were not chosen.

## Generic-tells review
- Podium: kept because it makes the score scannable and is the base of the share image; there are no medals or confetti.
- Rings: kept because time left per person is the core data; each has its number printed.
- Pills and chips: kept because badges are the interaction (add, remove, edit); radius follows the 999px pill rule only for badges and mode pills.
- Dark stage with a giant clock (proposal C): dropped. It inverted theme per screen and broke the "one theme per page" rule.
- No gradients, glass, blobs, shadows, icon rows or centered marketing copy.

## Don't
- Don't rank by raw total time: it rewards attending. The score is the average share of the budget over days present.
- Don't use color alone for state (overtime, absent, speaking): pair it with text.
- Don't show turns UI on lists that did not opt in.
- Don't add sound or notifications: the app has no backend and the timer is silent by decision.
