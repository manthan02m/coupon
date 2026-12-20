# Sponsor Coupon Scanner — Vercel single page (White / Gold / Green)

One page · **sponsor identity from the URL** (`?sponsor=xyz`) · **password-gated**
(first visit registers it, every later visit signs in before the scanner appears) ·
no "who are you" selection · no signal-check button · atomic redemption via your
existing Google Apps Script backend (Sheets + `LockService`).

```
browser (index.html — greets sponsor from URL, lock screen, then scanner)
   │  sponsor_state / register_sponsor / unlock / redeem …   {stallId, password, …}
   ▼
Vercel serverless (api/exec.js)  ──►  Apps Script web app  ──►  Google Sheets
   same origin, no CORS                LockService atomic          audit log + pw_hash
```# Sponsor Coupon Scanner — Vercel (phone-first)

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


**Why the proxy exists:** Apps Script's ContentService can't send CORS headers, so a
page hosted on Vercel can't read `script.google.com` responses directly. The
server-side function also keeps the Apps Script URL out of the browser.

---

## Deploy (≈15 minutes)

1. **Backend first** — follow `../coupon-system/README.md`: paste `Code.gs` into
   Apps Script, run `setup()` (existing sheets are migrated — it appends the
   `pw_hash` column), add attendees + stalls, `generateCodes()`, `sendInvites()`,
   then **Deploy ▸ New deployment ▸ Web app**
   (*Execute as: Me*, *Access: **Anyone***). Copy the `/exec` URL.
   Default `MODE` is **`PER_STALL`**: one QR per student, scanned at *every* stall,
   one dynamic entry per stall.
2. **Deploy this folder** to Vercel (dashboard git import, or `npx vercel`).
3. **Env var**: Vercel ▸ Project ▸ Settings ▸ Environment Variables
   `APPS_SCRIPT_URL` = your `/exec` URL → **redeploy**.
4. **Hand each sponsor their link** and have the volunteer do first-time setup
   on the stall phone: open link → *Create a password* → scanner unlocks →
   test-scan a code → undo with the PIN.

---

## The password gate (first-time registration)

| Visit | What happens |
|---|---|
| **First open** of `?sponsor=xyz` | Page asks the server (`sponsor_state`) → not registered → **"Create a password"** (4–64 chars + confirm). Stored as **salted SHA-256** in the Stalls sheet's `pw_hash` (salt = stall id). *First registration wins* — a second device gets "already has a password — enter it instead". Scanner unlocks immediately. |
| **Every later open** | **"Sponsor sign-in"** — enter the password → server verifies (`unlock`) → *only then* does the scanner (camera + manual entry) appear. No unlock, no scanning. |
| **Every scan** | The redeem request carries the password and the server **re-verifies it inside the atomic check** (`LOCKED` if wrong) — so calling the API directly without the password never returns `VALID`. |

Notes:
- The password lives **only in the volunteer's head** — nothing is saved in the
  browser (it's held in memory for the session and re-sent per request).
- **Sign-in needs signal once** at the start of the shift; if signal drops
  mid-shift the offline queue still works (queued payloads carry the password).
- **Reset a password:** clear the cell in `Stalls.pw_hash` → that sponsor's next
  open shows "Create a password" again.
- **Prefer to choose passwords yourself?** Edit the `PRESET` block in
  `presetSponsorPasswords()` (in `Code.gs`) and run it once from the Apps Script
  editor — it writes the salted hashes for you. **Never type a plain password
  into the `pw_hash` cell** (it stores hashes only; plain text will never match).
- **Don't change a `stall_id` after registration** — it salts the hash.
- The old Apps Script-hosted page (`employee.html`) is **retired** — `Code.gs` no longer requires any HTML file, and it could not redeem once sponsor passwords exist. This Vercel page is the only scanner.

---

## Sponsor links — identity lives in the URL (no dropdown, no name field)

| URL | Effect |
|---|---|
| `https://<app>.vercel.app/?sponsor=xyz` | greets **"Welcome, xyz"** and locks redemption to that sponsor |
| `https://<app>.vercel.app/sponsor/xyz` | same, pretty path (via `vercel.json` rewrite) |

- **`xyz`** matches the Stalls sheet case-insensitively by **`stall_id`** (`S3`) *or*
  **`sponsor_name`** (`Chaayos`); quotes tolerated (`?sponsor="xyz"`).
- The greeted name is the sheet's `sponsor_name`, shown in the header, the lock
  screen, and every status sub-line.
- Missing link → setup banner (no scanner); unknown link → "Unknown sponsor" and
  the server would reject that `stallId` anyway.

---

## Event semantics (backend `Code.gs`, Settings ▸ `MODE`)

| `MODE` | Behaviour |
|---|---|
| **`PER_STALL`** *(default)* | One QR scanned at every stall; fresh `Redemptions` row per stall ("entry #2, #3" on the green banner); same-stall re-scan → `ALREADY USED HERE` |
| `MULTI_STALL` | Once per stall, capped at `max_uses` total |
| `SINGLE_USE` | One redemption ever — first stall wins |

Every attempt (valid or not) is logged with stall, device and timestamp —
including wrong-password attempts (`DENIED`), which count toward the 8/min/device
rate limit that also brakes password brute-forcing.

---

## Theme — White / Gold / Green

White cards on warm cream, champagne-gold accents (header rule, viewfinder,
lock card, "checking" banner), deep green for primary actions and **VALID**
(`#157f4f` + white text). Already-used = gold-amber, invalid/locked = crimson,
queued = warm grey. All colors are CSS variables at the top of `index.html`:

```css
:root {
  --paper: #ffffff; --cream: #fbf9f3;   /* surfaces */
  --gold: #c9a227;  --gold-deep: #8f7318; /* accent (text variant is AA on white) */
  --green: #157f4f; --green-deep: #0f6b42; /* primary + valid */
  --red: #c0392b;   --amber: #a8811a;      /* invalid / already used */
}
```

---

## Security notes (honest)

- **Apps Script URL is server-side only** (env var) — browsers only see `/api/exec`.
- **Link = identity, password = authorization.** The sponsor link itself is still
  not a secret (it replaces the dropdown); the password is what stops anyone who
  has it from scanning. It's verified server-side on sign-in *and* on every redeem.
- **Hashing is SHA-256, salted by stall id** — fast to brute-force in theory.
  What makes it event-safe: 8 attempts/min/device rate limit (shared with code
  scanning), 4+ char minimum, and a one-day window. Apps Script has no bcrypt —
  this is the honest ceiling of the platform, fine for non-cash coupons.
- Keep the Apps Script deployment at *Access: Anyone* (the proxy calls it
  anonymously) but **never share** that raw `/exec` URL.
- Offline queue is queued, not atomic — first flush wins; sign-in needs signal
  once at shift start.
- Hobby-tier Vercel is fine for ~100 attendees (one function, <1 s typical).

## Failure modes

Camera permission / glare / spotty signal / duplicate scans / wrong-link codes —
see `../coupon-system/README.md` §4. New event-day case: **forgotten sponsor
password** → organiser clears that row's `pw_hash` cell and the volunteer
re-registers on the spot (takes 10 seconds).
