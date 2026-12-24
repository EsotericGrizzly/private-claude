# Strom dovedností

**Status:** done
**Created:** 2026-11-30

## What it is
Skill tree you can zoom and pan: what you know, what you're learning and what comes next. Includes the path of a new financial adviser.

## How to run / view
- On the site: `/strom-dovednosti/` (behind the login). Data is saved only in your browser (localStorage).
- Locally: open `index.html` in a browser. One file, no build step.
- As a claude.ai artifact, the trees are saved in the viewer's private artifact storage and follow them across devices.
- To move trees between the two: **Data** → copy the backup in one, paste and load it in the other.

## Artifacts
- [Strom dovedností](https://claude.ai/artifact/J8cJjXKCVtuPusXipoSQEw) (private)

## Notes
- **This repo is public, so personal trees never go into the code.** The sample "Můj strom" is neutral on purpose. Load your own tree as a backup instead.
- Interface in Czech. Two kinds of tree:
  - **Volný strom**: a constellation; skills are placed by dragging.
  - **Cesta po fázích**: steps and milestones from top to bottom, laid out automatically; a vertical list on phones.
- Trees it starts with (`SPEC` and `NOV` in `index.html`): **Můj strom** (neutral sample) and **Nováček ve financích** (Certifikace → Supervize → Poradenství → Konzultant). Older saves are upgraded when the page opens.
- Steps can have a status, progress, notes, icon, colour, a counter (such as 6 / 10) and the marks *important* and *want to learn*. Finished steps remember their date.
- Keyboard: `Tab` between steps, `Enter` opens one, arrows move the map, `N` adds a step, `Delete` removes it, `F` shows the whole tree, `+` and `-` zoom, `Esc` closes things. Ctrl/Cmd+Z is undo.
- Icons: [Lucide](https://lucide.dev) (ISC License), some derived from [Feather](https://feathericons.com) (MIT License). The notice is kept in `index.html`.
- Moved here on 2026-12-24 from the former `project-02` repository.
