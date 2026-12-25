# Website setup (Cloudflare Pages + login)

The site is hosted on Cloudflare Pages (free). Every page and file is behind a login:
**Sign in with Google** (only allowed emails) **or** the shared **password**.

## 1. Create the Cloudflare Pages project
1. Sign up / log in at <https://dash.cloudflare.com>.
2. **Workers & Pages → Create → Pages → Connect to Git** → pick GitHub → select `private-claude`.
3. Build settings:
   - Production branch: the repo's default branch
   - Framework preset: **None**
   - Build command: `./tools/build-site.sh _site`
   - Build output directory: `_site`
4. Save and deploy. You get an address like `https://private-claude-xyz.pages.dev`.

## 2. Create a Google sign-in client
1. Open <https://console.cloud.google.com> → create a project (any name).
2. **APIs & Services → OAuth consent screen**: choose **External**, fill in app name and your email, save.
   Under **Audience / Test users**, add every Google account that should get in.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → type **Web application**.
4. **Authorized redirect URI**: `https://<your-site>.pages.dev/__auth/callback`
   (add your custom domain's `/__auth/callback` too, if you set one up).
5. Copy the **Client ID** and **Client secret**.

## 3. Add the settings in Cloudflare
**Workers & Pages → your project → Settings → Variables and Secrets** (Production). Add each as type **Secret**:

| Name | Value |
|---|---|
| `SESSION_SECRET` | a long random string (40+ characters), e.g. from a password manager |
| `SITE_PASSWORD` | the shared password for people without Google access |
| `GOOGLE_CLIENT_ID` | from step 2 |
| `GOOGLE_CLIENT_SECRET` | from step 2 |
| `ALLOWED_EMAILS` | comma-separated, e.g. `me@gmail.com,friend@gmail.com` |

Optional: `SESSION_DAYS` (default 30), how long a login lasts.

### Password lockout (KV)
After **20 wrong passwords** from one network (an IPv4 address or an IPv6 /64), password sign-in is blocked for that network for **4 hours**. While it is blocked, even the right password is refused, though Google sign-in still works. A correct password clears the counter.

1. **Workers & Pages → KV → Create a namespace**, for example `private-claude-login`.
2. **Your Pages project → Settings → Bindings → Add → KV namespace**: variable name `LOGIN_KV`, pick that namespace. Add it for Production (and Preview if you use it).

Without `LOGIN_KV` the site still works, just without a lockout. A warning is written to the Functions log.
To unblock a network early, delete its `fail:<ip>` key in the KV namespace.

The same namespace also stores the private commission sheet of `/provize-dashboard/` under the key `provize-dashboard:listina`. `functions/api/provize-listina.js` serves it only to signed-in visitors, and only a Google account on `ALLOWED_EMAILS` can change it (from the dashboard). Without `LOGIN_KV` the dashboard keeps its sheet only in the browser.

The ratings of `/plnost-zivota/` are there too, one record per Google account (key `plnost-zivota:<email>`). `functions/api/plnost-zivota.js` serves each record only to its own account; someone with the shared password rates only in their browser.

Then go to **Deployments**, find the deployment marked **Production** (branch `main`) and choose **⋯ → Retry deployment** so the settings take effect. The list also shows previews of other branches; retrying one of those does not update the live site.

## Notes
- Leave out `SITE_PASSWORD` to allow Google only, or the two Google values to allow password only.
- To give someone access: add their email to `ALLOWED_EMAILS` (and as a Google test user), or give them the password.
- To lock everyone out (e.g. after a leaked password): change `SESSION_SECRET` and `SITE_PASSWORD`, then redeploy.
- Sign out: visit `/__auth/logout`.
