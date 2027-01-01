/* The app asks this when it is opened: is this phone still signed in? A yes also starts its 90 days again. */
const { signedIn, sessionCookie } = require('./_google.js');

module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const email = signedIn((req.headers || {}).cookie);
  if (!email) return res.status(401).json({ ok: false });
  res.setHeader('Set-Cookie', sessionCookie(email));
  return res.status(200).json({ ok: true });
};
