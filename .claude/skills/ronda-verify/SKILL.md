---
name: ronda-verify
description: Checks a Ronda UI change in the real app - starts the dev server, loads a test list, walks the affected flow (draw, turns, ranking) and takes phone (375x812) and desktop (1280x800) screenshots. Use after changing Ronda's markup, CSS or scripts, or when asked to "verify", "probar", "show screenshots" or "mostrame cómo queda".
---

# ronda-verify

Verify in the browser, then show proof. Never ask the user to check by hand.

## 1. Start

- Built-in browser: `preview_start` with name `ronda` (from `.claude/launch.json`, `npm start` on port 4710). Otherwise run `npm start` in the background and open `http://localhost:4710`.
- Data lives in the preview browser's `localStorage`. If it already has a list with people, reuse it; do not wipe the user's own browser.

## 2. Test data

If there is no list: add the people Ana, Bruno, Carla, Diego and Eva. Type each name and press the `Return` key separately (a typed `\n` does not submit, and the names merge into one).

To test turns: the clock button next to the list name turns them on; pick a time, start, pass the floor a few times. Finish and save one day to fill the Ranking.

## 3. Walk the change

Exercise only the flows the change touches, in both sizes:

- Phone: `resize_window` preset `mobile` (375x812). Check that the speaker clock is on the first screen during a day.
- Desktop: preset `desktop`.
- Read state with `read_page` or `javascript_tool` (for example `document.getElementById('layout').dataset` gives `mode`, `live`, `editing`). Check the console for errors.
- If the change is in text, also check `/en/`.
- If colors changed, check both light and dark (theme menu in the header).

## 4. Proof

- Screenshots go in `.claude/capturas/` (git-ignored), named `<n>-<celular|escritorio>-<what>.jpg`. For before/after, take "before" first with the change undone or stashed only if the user asked for a comparison.
- Send them to the user and describe in 2-3 lines what you checked and what you could not.
- Reset the viewport with preset `desktop` when done. Stop only the server you started.
