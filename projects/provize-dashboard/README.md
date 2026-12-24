# Provizní dashboard

**Status:** in progress
**Created:** 2026-11-21

## What it is
Commission calculator for advisory deals: BJ paid up front and yearly trail BJ per client, converted to CZK for each career position.

## How to run / view
- On the site: `/provize-dashboard/` (behind the login). Data is saved only in your browser (localStorage).
- Locally: open `index.html` in a browser.
- As a claude.ai artifact, deals and settings are saved in the viewer's private artifact storage.

## Artifacts
- [Provizní dashboard](https://claude.ai/artifact/KaWKPmJmJqDvJTuNDaGC5j) (private). That version has the real rates filled in.

## Notes
- **This public copy contains no commission rates.** The repo is public, so the EUR→CZK rate, the EUR/BJ value for each position, the bonus and the product rates are all 0 / placeholders. Enter yours on the "Provizní listina" page. They are saved only in your browser and never in this repo.
- No client data is ever stored in this repo.
- **Sample clients:** "Vložit 5 ukázkových klientů" adds five fictional clients marked "(ukázka)", with 7 deals across Conseq, Simplea and Renta, to try the dashboard. They are saved in the browser like any other deal. A banner then offers "Smazat ukázkové klienty", which removes only them.
- Next step: model product commission rules in more detail (e.g. pension contribution bands, payouts split over several years).
