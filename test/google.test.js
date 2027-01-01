// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
process.env.ALLOWED_EMAILS = 'son@example.com, Dad@example.com';
process.env.SHEET_URL = 'https://script.google.com/macros/s/TEST/exec';
const google = require('../api/_google.js');

const pair = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const ours = pair();
const keys = [{ ...ours.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }];
const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (patch = {}, key = ours.privateKey, head = { alg: 'RS256', kid: 'k1' }) => {
  const text = `${part(head)}.${part({ iss: 'https://accounts.google.com', aud: google.CLIENT_ID, exp: Date.now() / 1000 + 600, email: 'dad@example.com', email_verified: true, ...patch })}`;
  return `${text}.${crypto.sign('RSA-SHA256', Buffer.from(text), key).toString('base64url')}`;
};

test('only a token Google really made for this app is taken', () => {
  assert.equal(google.emailFrom(token(), keys), 'dad@example.com');
  assert.equal(google.emailFrom(token({ aud: 'another-app' }), keys), null);
  assert.equal(google.emailFrom(token({ iss: 'https://example.com' }), keys), null);
  assert.equal(google.emailFrom(token({ exp: Date.now() / 1000 - 1 }), keys), null);
  assert.equal(google.emailFrom(token({ email_verified: false }), keys), null);
  assert.equal(google.emailFrom(token({}, pair().privateKey), keys), null);
  assert.equal(google.emailFrom(token({}, ours.privateKey, { alg: 'none', kid: 'k1' }), keys), null);
  assert.equal(google.emailFrom('nonsense', keys), null);
});

test('the signed-in cookie cannot be changed, outlived, or kept after someone is removed', () => {
  const header = google.sessionCookie('dad@example.com').split(';')[0];
  assert.equal(google.signedIn(`a=1; ${header}`), 'dad@example.com');
  assert.equal(google.signedIn(header.slice(0, -3) + 'AAA'), '');
  assert.equal(google.signedIn(''), '');
  assert.equal(google.signedIn(header, Date.now() + 91 * 864e5), '');
  process.env.ALLOWED_EMAILS = 'son@example.com';
  assert.equal(google.signedIn(header), '');
  process.env.ALLOWED_EMAILS = 'son@example.com, Dad@example.com';
});

const call = async (api, req) => {
  const out = { headers: {}, statusCode: 200 };
  const res = {
    setHeader: (k, v) => { out.headers[k] = v; },
    end: () => {},
    status(code) { out.statusCode = code; return res; },
    json(body) { out.body = body; },
    set statusCode(code) { out.statusCode = code; },
  };
  await api(req, res);
  return out;
};

test('coming back from Google: the right account gets in, others do not', async () => {
  global.fetch = async () => ({ json: async () => ({ keys }), headers: { get: () => 'max-age=3600' } });
  const signIn = require('../api/google.js');
  const post = (credential, guard = 'x1') => call(signIn, { method: 'POST', headers: { cookie: 'g_csrf_token=x1' }, body: { credential, g_csrf_token: guard } });
  const good = await post(token());
  assert.equal(good.statusCode, 303);
  assert.equal(good.headers.Location, '/');
  assert.match(good.headers['Set-Cookie'][0], /^collection_session=.+HttpOnly; Secure/);
  const other = await post(token({ email: 'stranger@example.com' }));
  assert.equal(other.headers.Location, '/?signin=other');
  assert.equal(other.headers['Set-Cookie'], undefined);
  assert.equal((await post(token(), 'forged')).headers.Location, '/?signin=again');
});

test('the sheet answers only a signed-in phone, by any address', async () => {
  global.fetch = async () => ({ json: async () => ({ ok: true }) });
  const sheet = require('../api/sheet.js');
  const post = (headers) => call(sheet, { method: 'POST', headers, body: { code: 'AAAA' } });
  const cookie = google.sessionCookie('dad@example.com').split(';')[0];
  for (const host of ['mydailycollection.vercel.app', 'another-address.vercel.app', 'localhost']) {
    assert.equal((await post({ host })).statusCode, 401);
    assert.equal((await post({ host, cookie })).body.ok, true);
  }
});

test('opening the app checks the sign-in and starts its days again', async () => {
  const me = require('../api/me.js');
  const yes = await call(me, { headers: { cookie: google.sessionCookie('dad@example.com').split(';')[0] } });
  assert.equal(yes.statusCode, 200);
  assert.match(yes.headers['Set-Cookie'], /^collection_session=.+Max-Age=7776000; HttpOnly; Secure/);
  const no = await call(me, { headers: {} });
  assert.equal(no.statusCode, 401);
  assert.equal(no.headers['Set-Cookie'], undefined);
});
