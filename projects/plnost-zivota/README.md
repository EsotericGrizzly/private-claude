# Plnost života

**Status:** done
**Created:** 2026-12-25

## What it is
Wheel of life: how full life feels at a glance. Rate every area 1 to 10, see where to go next and how it changes over time.

## How to run / view
- On the site: `/plnost-zivota/` (behind the login).
- Locally: `npm install`, then `npm run dev`. There is no web store there, so ratings stay in the browser.
- Checks: `npm test` (Node 22.18 or newer) and `npm run typecheck`. The site build runs `npm run build` by itself.

## Artifacts
- none, the page lives only on the site

## Notes
- **This repo is public, so nobody's ratings or goals go into the code.** `src/starter.ts` holds only the general set a new board starts with.
- **Where the ratings live:** in Cloudflare KV (`LOGIN_KV`, key `plnost-zivota:<email>`), served by `functions/api/plnost-zivota.js` only to the Google account they belong to. The browser keeps a copy, so the page opens at once and works offline. With the shared password the ratings stay only in the browser.
- **Several devices:** every browser remembers the last version it shared with the web. When two devices change something, `merge` in `src/board.ts` compares both with that version, so an old open tab cannot undo newer ratings.
- **How it counts:** a gauge ("měřák") is a whole number from 1 to 10. An area is the average of its rated gauges, the whole life is the average of its areas, whatever number of gauges they have.
- **"Kam teď"** is the lowest gauge; in a tie, the one from the weaker area. Gold is used only for the goal (ten) and for the next step.
- **"Vývoj"** has one point per rating day and shows today's set of areas: a gauge rated for the first time later counts with that value from the start, so the line moves only when a rating really changes.
- React, TypeScript and Vite. The wheel and the chart are plain SVG (`src/dial.ts`, `src/components/`).
- Font: [Jost](https://github.com/indestructible-type/Jost) (SIL Open Font License 1.1), bundled by `@fontsource-variable/jost`.
