/* Passes the app's records on to the Google Sheet's script. Its address stays here, as SHEET_URL. */
const { signedIn } = require('./_google.js');

const ADDRESS = /^https:\/\/script\.google\.com\/[\w./-]+\/exec$/;

module.exports = async (req, res) => {
  const url = String(process.env.SHEET_URL || '').trim();
  const ready = ADDRESS.test(url);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ ready });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  if (!ready) return res.status(503).json({ ok: false, error: 'setup' });
  // Only a signed-in phone may reach the sheet, whichever address it came in by.
  if (!signedIn((req.headers || {}).cookie)) return res.status(401).json({ ok: false, error: 'signin' });
  if (!req.body || typeof req.body !== 'object' || !req.body.code) return res.status(400).json({ ok: false, error: 'bad' });
  try {
    // Apps Script answers with a redirect to the result, which fetch follows.
    const answer = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req.body), signal: AbortSignal.timeout(25000) });
    return res.status(200).json(await answer.json());
  } catch {
    return res.status(502).json({ ok: false, error: 'sheet' });
  }
};
