# Provizní dashboard

**Status:** in progress
**Created:** 2026-11-21

## What it is
Commission calculator for advisory deals: BJ paid up front and yearly trail BJ per client, converted to CZK for each career position.

## How to run / view
- On the site: `/provize-dashboard/` (behind the login).
- Locally: open `index.html` in a browser (no web copy of the sheet there, see below).
- As a claude.ai artifact, deals and settings are saved in the viewer's private artifact storage.

## Artifacts
- [Provizní dashboard](https://claude.ai/artifact/KaWKPmJmJqDvJTuNDaGC5j) (private). That older version has the real positions filled in, but sample product rates.

## Notes
- **This public copy contains no commission rates.** The repo is public, so the code ships with an empty sheet ("provizní listina"): EUR→CZK rate, EUR/BJ per position and product rates are all 0.
- **Where the real sheet lives:** on the site it is stored privately in Cloudflare KV (`LOGIN_KV`, key `provize-dashboard:listina`) and served by `functions/api/provize-listina.js` only to signed-in visitors. The owner (Google sign-in on `ALLOWED_EMAILS`) changes it right on the "Provizní listina" page and every change is saved there; a password sign-in gets the sheet read-only, and its edits stay in that browser. The newer of the web copy and the browser copy wins.
- **Loading a sheet:** paste a backup into "Záloha listiny", or open `/provize-dashboard/#listina=<data>`, where `<data>` is the sheet JSON, deflate-raw compressed and base64url encoded (plain base64url JSON works too). The part after `#` never reaches the server. Sign in first: the login redirect drops it.
- **Deals (clients) stay in the browser only** (localStorage). No client data is ever stored on the server or in this repo.
- **What a product can model:** up-front BJ per 1 000 Kč of a base (lump sum, invested amount with a cap in years, annual premium) or fixed BJ by monthly-contribution band; payout at once, split over years (e.g. 20/20/20/20/20), or with each deposit ("vklady"), with a separate split for novices ("Jsem nováček"); a coefficient on the BJ price, also per position; products without the production bonus; trailing from AUM or the annual premium, in BJ or as a % straight in CZK, from a given year and only for the positions entitled to it; the state contribution for pension savings (20 % of 500–1 700 Kč a month) is added to the AUM.
- **Trailing without entitlement:** when the current position is not entitled to a product's trailing commission, the deal shows "bez nároku" plus what it would bring on the first entitled position (e.g. "od M1"); the summary adds those up, and the per-position panel shows the trailing part for each position.
- **Expected return** accepts a number (`6`) or a step (`6/12` = 6 % for the first 6 years, then 12 %).
- **Sample clients:** "Vložit 5 ukázkových klientů" adds five fictional clients marked "(ukázka)", 7 deals picked by product type (investment, insurance, pension), so they fit any sheet. "Obnovit ukázku" rebuilds them for the current sheet, "Smazat ukázkové klienty" removes only them.
- Not modelled yet: contribution increases, mortgages and other products the sheet lists separately.
