---
name: ronda-docs
description: Updates Ronda's documentation after a change in what users see or do - the in-app help page (DocsEs/DocsEn), on-screen hints in src/i18n/es.ts and en.ts, README features, CHANGELOG and, when the code or stored data changed shape, docs/ARCHITECTURE.md. Use after a feature, behavior or text change in Ronda and before committing, or when asked to "document", "update the help", "actualizar la ayuda" or "documentar".
---

# ronda-docs

Keep every place that describes Ronda in step with the code. Work from the diff, not from memory.

## 1. Find what changed for the user

Run `git diff` (and `git diff --staged`) against the last commit, or the range the user names. List each change in one line, in user terms ("Next no longer shows who is up when the order is drawn").

Skip the rest of this skill, and say so, if nothing the user sees or does changed: refactors, performance, tests, tooling.

## 2. Update each place that applies

| Place | Update when | Notes |
|---|---|---|
| `src/components/docs/DocsEs.astro` and `DocsEn.astro` | A feature, control, shortcut or rule changes | **Always both.** Same sections and ids in both. Button names must match the labels in `src/i18n/es.ts` / `en.ts` exactly, so people find them on screen. Use `<b>` for on-screen labels, `<kbd>` for keys, `<Icon>` for icons. Short sentences; Spanish uses voseo ("tocá", "apretá"). |
| `src/i18n/es.ts` and `en.ts` | An on-screen hint or label now says something false | Hints such as `queueHintDraft`. Change es and en together. |
| `README.md` → `## Features` | A feature is added, removed or behaves differently | English. Edit the existing bullet rather than adding a new one when the feature already exists. |
| `CHANGELOG.md` | Any user-visible change | Under `## Unreleased` at the top (create it above the latest version if missing), in `### Added` / `### Changed` / `### Fixed`. One bullet per change: **bold short title**, then what changed and why it matters. English. |
| `docs/ARCHITECTURE.md` | Files moved, stored data changed shape (`ListTurns`, backup format), new module | Only the affected section. |

Do not touch `docs/*.html` mocks or `docs/ideas-y-mejoras.md` unless asked; if a change completes an item there, mention it.

## 3. Check

- `npm run build` passes (a missing key in `en.ts` fails it).
- es and en help say the same thing.
- Report a short list: each file touched and one line on what changed, plus what was left as is and why. Do not commit.
