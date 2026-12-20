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

  var payload = req.body;
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload); } catch (e) { payload = {}; }
  }
  payload = payload || {};
  if (!ALLOWED[String(payload.action || '')]) {
    return res.status(400).json({ state: 'INVALID', message: 'Unknown action' });
  }

  try {
    var r = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Apps Script reads e.postData.contents
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: AbortSignal.timeout(20000)
    });
    var data = await r.json();
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(data);
  } catch (e) {
    return res.status(502).json({ state: 'ERROR', message: 'Backend unreachable' });
  }
};
