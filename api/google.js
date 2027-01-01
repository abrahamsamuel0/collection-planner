/*
 * Google sends the person here after they choose an account (the "authorised redirect URI").
 * An allowed account gets the cookie and goes back to the app; anyone else goes back with nothing.
 */
const { allowed, emailFrom, sessionCookie, cookie } = require('./_google.js');

const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
let saved = { keys: [], until: 0 };

/** Google's public keys. They change now and then, so they are kept only as long as Google says. */
async function googleKeys() {
  if (saved.until > Date.now()) return saved.keys;
  const answer = await fetch(CERTS, { signal: AbortSignal.timeout(10000) });
  const { keys } = await answer.json();
  const seconds = Number((/max-age=(\d+)/.exec(answer.headers.get('cache-control') || '') || [])[1] || 300);
  saved = { keys, until: Date.now() + seconds * 1000 };
  return keys;
}

module.exports = async (req, res) => {
  const go = (to, cookies) => {
    res.statusCode = 303;
    res.setHeader('Cache-Control', 'no-store');
    if (cookies) res.setHeader('Set-Cookie', cookies);
    res.setHeader('Location', to);
    res.end();
  };
  if (req.method !== 'POST') return go('/');
  try {
    const body = typeof req.body === 'string' ? Object.fromEntries(new URLSearchParams(req.body)) : req.body || {};
    // Google's own guard against another site sending this form: the same value in the form and in a cookie.
    const guard = cookie(req.headers.cookie, 'g_csrf_token');
    if (!guard || guard !== body.g_csrf_token) return go('/?signin=again');
    const email = emailFrom(body.credential, await googleKeys());
    if (!email) return go('/?signin=again');
    if (!allowed().includes(email)) return go('/?signin=other');
    // The second cookie only tells the app that sign-in worked. The app removes it at once.
    return go('/', [sessionCookie(email), 'collection_in=1; Path=/; Max-Age=600; Secure; SameSite=Lax']);
  } catch {
    return go('/?signin=again');
  }
};
