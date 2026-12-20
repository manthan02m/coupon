// Vercel serverless proxy: browser -> /api/exec -> Google Apps Script web app -> Sheets
//
// Why a proxy:
//  1. CORS — Apps Script ContentService cannot send CORS headers, so a page on
//     vercel.app could not read script.google.com responses directly. Server-to-
//     server fetch has no CORS problem.
//  2. Secrecy — the Apps Script URL never appears in the browser; it lives only
//     in this function's environment variable.
//
// Configure: Vercel ▸ Project ▸ Settings ▸ Environment Variables
//   APPS_SCRIPT_URL = https://script.google.com/macros/s/<DEPLOY_ID>/exec
// (changing env vars requires a redeploy)

var ALLOWED = {
  stalls: 1, ping: 1, redeem: 1, undo: 1, flush: 1,
  sponsor_state: 1, register_sponsor: 1, unlock: 1
};

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ state: 'INVALID', message: 'POST only' });
  }

  var target = String(process.env.APPS_SCRIPT_URL || '').trim();
  if (!target) {
    return res.status(500).json({
      state: 'CONFIG',
      message: 'Set APPS_SCRIPT_URL in Vercel env vars, then redeploy.'
    });
  }
  try {
    var upstream = new URL(target);
    if (upstream.protocol !== 'https:' || upstream.hostname !== 'script.google.com' ||
        !/^\/macros\/s\/[^/]+\/exec$/.test(upstream.pathname)) throw new Error('bad target');
  } catch (e) {
    return res.status(500).json({ state: 'CONFIG', message: 'APPS_SCRIPT_URL must be the Apps Script /exec URL.' });
  }

  // Block browser-origin cross-site requests to this proxy (direct server calls may omit Origin).
  var origin = req.headers && req.headers.origin;
  var host = req.headers && req.headers.host;
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return res.status(403).json({ state: 'DENIED', message: 'Cross-site request blocked.' });
    } catch (e) {
      return res.status(403).json({ state: 'DENIED', message: 'Invalid request origin.' });
    }
  }

  var payload = req.body;
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload); } catch (e) { payload = {}; }
  }
  payload = payload || {};
  if (!Object.prototype.hasOwnProperty.call(ALLOWED, String(payload.action || ''))) {
    return res.status(400).json({ state: 'INVALID', message: 'Unknown action' });
  }
  if (String(payload.action) === 'flush' &&
      (!Array.isArray(payload.items) || payload.items.length > 25)) {
    return res.status(400).json({ state: 'INVALID', message: 'Flush accepts at most 25 items.' });
  }
  if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > 20000) {
    return res.status(413).json({ state: 'INVALID', message: 'Request is too large.' });
  }

  try {
    var r = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Apps Script reads e.postData.contents
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: AbortSignal.timeout(7500)
    });
    if (!r.ok) throw new Error('upstream status ' + r.status);
    var data = await r.json();
    return res.status(200).json(data);
  } catch (e) {
    return res.status(502).json({ state: 'ERROR', message: 'Backend unreachable' });
  }
};
