/* Used by the server functions: who may use the app, checking Google's sign-in, and the "signed in" cookie. */
const crypto = require('node:crypto');

/* The client ID is public: every browser that shows the button sees it. The app has no use for a client secret. */
const CLIENT_ID = '815234994147-n0ci4qlessdv726n7v2hc418fg13k9v7.apps.googleusercontent.com';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const COOKIE = 'collection_session';
/** A phone stays signed in this long after it was last used. */
const SECONDS = 90 * 24 * 60 * 60;

/** The Gmail addresses that may sign in, from ALLOWED_EMAILS. They are kept out of the code. */
const allowed = () => String(process.env.ALLOWED_EMAILS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);

const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

/** The email in a Google ID token, or null unless Google really signed it, for this app, and it has not run out. */
function emailFrom(token, keys, now = Date.now()) {
  try {
    const [head, body, signature, extra] = String(token).split('.');
    if (!signature || extra !== undefined) return null;
    const { alg, kid } = decode(head);
    const key = alg === 'RS256' && keys.find((k) => k.kid === kid);
    if (!key) return null;
    const genuine = crypto.verify('RSA-SHA256', Buffer.from(`${head}.${body}`), crypto.createPublicKey({ key, format: 'jwk' }), Buffer.from(signature, 'base64url'));
    const claims = genuine && decode(body);
    if (!claims || claims.aud !== CLIENT_ID || !ISSUERS.includes(claims.iss) || !(claims.exp * 1000 > now)) return null;
    if (claims.email_verified !== true && claims.email_verified !== 'true') return null;
    return String(claims.email || '').toLowerCase() || null;
  } catch {
    return null;
  }
}

/* The cookie is signed with SESSION_SECRET, or else with the sheet's address, which only the server knows. */
function mac(text) {
  const secret = process.env.SESSION_SECRET || process.env.SHEET_URL;
  if (!secret) throw new Error('Nothing to sign with');
  return crypto.createHmac('sha256', `collection-session:${secret}`).update(text).digest();
}

function sessionCookie(email, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ email, until: now + SECONDS * 1000 })).toString('base64url');
  return `${COOKIE}=${body}.${mac(body).toString('base64url')}; Path=/api; Max-Age=${SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

const cookie = (header, name) => (new RegExp(`(?:^|;\\s*)${name}=([^;]*)`).exec(String(header || '')) || [])[1] || '';

/** Who is signed in: their email if the request carries our cookie and they are still allowed, else ''. */
function signedIn(header, now = Date.now()) {
  try {
    const [body, signature] = cookie(header, COOKIE).split('.');
    const given = Buffer.from(signature || '', 'base64url');
    const right = mac(body);
    if (given.length !== right.length || !crypto.timingSafeEqual(given, right)) return '';
    const { email, until } = decode(body);
    return until > now && allowed().includes(email) ? email : '';
  } catch {
    return '';
  }
}

module.exports = { CLIENT_ID, allowed, emailFrom, sessionCookie, signedIn, cookie };
