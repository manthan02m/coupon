# Sponsor Coupon Scanner — Vercel (phone-first)

Single scanner page with sponsor identity from the URL (`?sponsor=STALL_ID` or
`/sponsor/STALL_ID`), password gate, manual code entry, QR camera, and a
server-side proxy to Apps Script + Google Sheets.

```
Phone browser → same-origin /api/exec → Apps Script /exec → Google Sheets
```

## Deploy from GitHub

1. For review-only changes, use a **non-production GitHub branch** (for example,
   `audit-fixes`) so Vercel creates a Preview deployment. Do not commit to the
   configured Production Branch until the team approves go-live. Framework: **Other**;
   root directory: `./`; no build command.
2. In **Project → Settings → Environment Variables**, set `APPS_SCRIPT_URL` to
   the Apps Script Web App URL ending in `/exec`. Select **Preview + Production**.
   Redeploy after changing the variable. Do not merge/commit to the Production Branch until the team approves. Preview and Production use the same Apps Script sheet if this variable is the same in both; use demo coupons only for preview tests.
3. The repo must include `index.html`, `api/exec.js`, `vercel.json`, `package.json`,
   and the `vendor/` directory. `vendor/html5-qrcode.min.js` is bundled locally
   (Apache-2.0; license included), so the camera decoder doesn't depend on unpkg.
4. Use the Vercel URL with a stall ID, for example `/sponsor/DEMO1`.

## Sponsor sign-in and security

- First open lets a volunteer create a **unique password of at least 8 characters**;
  later opens require that password. New passwords must be 8–64 characters; older passwords shorter than 8 must be reset. The backend verifies it on every redemption.
- **First registration wins.** Anyone who gets an unregistered stall link could
  claim it first. For the real event, either supervise the first registration or
  pre-set sponsor passwords in Apps Script before sharing links.
- Passwords are kept in page memory while signed in, not saved in browser storage.
  They are also re-verified by Apps Script for every redemption.
- Undo asks for a coupon code and Admin PIN and now targets only the stall in the
  current URL. It reverses the latest active `VALID` redemption there; it does not
  delete the audit row or undo another stall's redemption.
- The Apps Script URL is kept in Vercel's server-side environment variable.
  The public `/api/exec` proxy is not a user login system; use strong sponsor
  passwords and don't publish the raw Apps Script URL.

## Phone and offline behaviour

- Layout, buttons, and camera scan box adapt to narrow phone screens. Serve via
  HTTPS (Vercel) and allow camera access in the phone browser.
- Test the actual camera on every stall phone before event doors open. Manual
  entry remains available if the camera, permission, or decoder fails.
- If a request fails twice, the phone can queue a redemption locally. The queue
  stores the code/stall/time/device—not the sponsor password—and flushes in small
  batches after that stall signs in again and connectivity returns.
- **QUEUED is not confirmation and is not a green VALID.** Do not honour the offer
  until the server later confirms `VALID`. Two stalls both offline cannot perform
  an atomic check; reconcile with the sheet when connection returns.
- A phone must connect once to load the page and authenticate. The queue is a
  fallback for a temporary outage after the page is loaded, not a fully offline
  scanner or PWA.

## Redemption rules

- `PER_STALL` (default): one QR per student, one successful redemption at each
  sponsor stall; re-scan at the same stall returns `ALREADY_USED`.
- `MULTI_STALL`: once per stall, up to the attendee's `max_uses` total.
- `SINGLE_USE`: one successful redemption total.
- Failed scan attempts are audit rows but **never consume a coupon or stall cap**.
  Only unreversed rows with `result=VALID` count. Duplicate coupon codes and
  duplicate active `stall_id`s fail closed.

## QA commands (Node.js 18+)

From the repo root:

```sh
node tests/frontend-audit.test.js
node tests/api-audit.test.js
```

The Apps Script mock suite is in `../coupon-system/tests/backend-audit.test.js`.
