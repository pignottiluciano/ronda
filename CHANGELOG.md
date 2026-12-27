# Changelog

Notable changes to Ronda. Versions follow semver; dates are when the release reached `main`.

## 0.5.0 — 2026-12-27

### Changed
- **Removing people asks first.** The × on a person, Backspace twice and **Clear list** now open a confirmation: someone removed leaves the ranking, and adding the name again does not bring their saved days back.
- **Backup moved into Settings.** Export and Import are the last section of the gear's menu, no longer at the bottom of the page.
- **On a wide screen only the people scroll during a day.** The clock and the buttons to finish or discard stay in sight, and the list follows whoever gets the floor. Short windows and phones scroll as before.
- **Start turns starts the clock.** The first person's time runs at once, with no second "Start" to press; **Undo** goes back to the setup with the same order.
- **A shorter setup on a phone.** A list that already has people shows them folded into one line with **Edit**, so the start button is on the first screen.
- **The explanations in the setup go away after the first saved day.** With the order *As listed* the note stays, because moving people there changes the list.
- **The ranking opens on the podium.** How it is scored and the image buttons moved below the table.
- **Only the people who matter now have color in the turns list.** The rings of those waiting or done are grey; coral, green and amber are for whoever is next, speaking or paused.
- **"Not here" has a clearer icon:** a crossed-out person instead of a "no entry" sign.
- **List tabs on a phone fade where they scroll**, and with several lists the add button is just "+", so more names fit.
- **More people fit on screen during a day.** Same layout with less air: shorter rows and tighter margins around the header, the tabs and the clock.
- **The day's total time is gone** from above the clock: it took a row and nobody needed it during the meeting.

### Fixed
- **Backup messages show on lists without turns.** The result of an export or an import error was only announced to screen readers there.

## 0.4.0 — 2026-12-18

### Added
- **A cat and a bomb next to the clock, if you want them.** Off by default; the switch is in Settings, under *General*. While someone speaks, a cat tries to defuse a bomb and gets more nervous as the time is used, on the page and in the floating window (which then opens at 320×230 to fit it). When the speaker finished in time, **Next** (also when it saves the day) stops the clock, the cat cuts the wire and only then the floor passes; pressing again skips it. Undo goes back to the clock running; going over sets the bomb off once, with no sound, and leaves the cat singed while the clock keeps counting. Nothing is cut off and the ranking does not change. With reduced motion it only changes pose and Next passes at once.
- **Settings.** A gear at the top right opens a menu (a sheet from the bottom on a phone). *This list* has three switches, kept per list and off by default: show who is next in the floating window, show who is next on the page (with a drawn order) and open the drawn order unfolded. *General* has keep the screen on while someone speaks (on by default), theme and language. Changes apply right away, also in the middle of a day.

### Changed
- **Turns and Ranking are tabs in the right column's title.** The segmented bar under the list text is gone; the column heading is now **Turns | Ranking**, next to what it changes. The list column keeps only the list and the people. On a phone the tabs come after the people box.
- **Theme and language moved into Settings.** The header is now the help link and the gear (on a phone, the brand and the gear, with the help link inside the menu); the theme button and the "⋯" menu are gone.
- **The floating window shows who is next only if you ask.** It still hides it by default, now with a switch, and whatever the order.

## 0.3.0 — 2026-12-16

### Changed
- **A drawn order stays secret.** After **Draw the order**, today's order is folded so nobody sees who opens or who follows; open it to review or move people. **Draw again** folds it again. The start button reads just "Start turns", the tiles follow the list instead of the line, nobody is marked as next, and **Next** does not name who is up. The floating window never names who is next, whatever the order, since it is what gets shown around.
- **Meeting mode takes less room.** During a day, on a phone, the list tabs, name and modes step aside and the speaker clock stays pinned at the top, so the clock and the turns fit on one screen. They come back when the day is finished or discarded. On a desktop the people box folds to one line and the clock is bigger.
- **Ranking on a phone** folds the people box to one line, so the ranking is on the first screen.
- **Undo message at the top** during a day, so it no longer covers the speaker's row.

### Fixed
- **Offline again.** The service worker cached only the scripts a page names, so the chunks those scripts import were missing and the app did not start without a connection. It now also caches what each script imports.

### Performance
- **Lighter first load.** Each page ships only its own language, and Ranking (with its image) and backup load the first time they are used. The main page now loads 17.6 KB of JavaScript (gzip), was 21.9 KB: about 20% less.

## 0.2.0 — 2026-11-22

### Added
- **Undo after passing the floor.** Next, tapping a person and finishing the day show a message with "Undo" for 6 seconds (longer while the pointer or keyboard is on it). Undo puts the turns back as they were, so the time in between counts for whoever had the floor; undoing a finished day removes it from the ranking and returns to Turns. The offer goes away as soon as anything else changes the turns.

### Changed
- The page leaves room at the bottom so the message no longer covers the last controls.

## 0.1.0 — 2026-11-22

### Added
- **Review a drawn order before starting.** With the "Drawn" order, the first press draws and shows the order in the same editor as "Today's queue" (drag, arrows, absent). People can be moved so someone who leaves early speaks first. "Draw again" and switching to the list order ask first when the order was moved. The draft survives a reload (`ListTurns.draft`) and only changes today's order, never the list's.
- **Time steps on the speaker card.** Clock and bar turn amber from 80% of the time used and red once over. The bar empties as time runs out and stays full and red when over. Color changes fade; reduced motion turns the fade off.
- **History details.** Each saved day shows its end time, attendance, duration and how many went over.
- **Rows slide when reordered.** In "Today's queue" and the drawn order, rows slide to their new place (200ms) with the arrows and while dragging. Off under reduced motion.
- **Header menu on phones.** Under 640px the header is the brand plus a "⋯" menu with help, language and theme.

### Changed
- **Rows for the day** on every width instead of ~190px tiles: ring, name, state, time and an icon-only "Absent" button. People who already spoke no longer show "Absent".
- **Compact speaker card:** clock on the left, name in the middle, Float as an icon, bar below.
- **One clock direction:** time left while speaking or waiting, time used once done.
- **Paused state** reads "Paused"; Next turns quiet so Resume is the only filled button.
- **People box folds on phones** during a day to "5 participants · 1 absent · Edit", so the clock is on the first screen.
- **History deletes in edit mode:** day cards with no buttons; "Edit" shows a red "Delete" per day. The delete button's label now includes the time, since two days can share a date.
- **Ranking:** the podium shows from the third saved day (`PODIUM_MIN_DAYS`), with a note before that. Percentages get one decimal only where rounding would make different places look equal (`rankPercents`).
- **Copy follows the mode:** the intro text speaks about turns on lists that use them. Brand and page title read "Turns, draws and groups".
- "Today's queue" and the turns setup are capped at 32rem on desktop.
- Node is pinned to the 22 major (`^22.23.4`), so Vercel no longer jumps to a new major on its own.

### Data
- No storage keys change. Stored data without `draft` loads as `draft: null`, so lists, days and a day in progress survive the update. Backups skip the draft.

### Documentation
- Help page ("How it works", Spanish and English): drawn-order review, rows, compact card, time steps, menu, podium and history.
- `README.md` and `docs/DESIGN.md` updated for the same features.
- `docs/ideas-y-mejoras.md`: design review and product proposals, with done and pending items.
- Mocks in `docs/`: `mejoras-diseno.html`, `orden-sorteado.html` (+ desktop PNG), `turnos-lista.html`, `tarjeta-compacta.html` and `historial.html`.

### Pending (not in this branch)
- Backup inside the "⋯" menu; the toast covering content; the share image still drawing the podium with fewer than three days.
- Product proposals 2, 3 and 5–9 in `docs/ideas-y-mejoras.md`. Metrics are undecided.
