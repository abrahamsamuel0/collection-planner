const test = require('node:test');
const assert = require('node:assert');
const fakeSheet = require('./fake-sheet.js');
const api = require('../api/sheet.js');
const createSheetLink = require('../sheet.js');
const Core = require('../core.js');
process.env.ALLOWED_EMAILS = 'dad@example.com';
process.env.SHEET_URL = 'https://script.google.com/macros/s/TEST/exec';
const headers = { cookie: require('../api/_google.js').sessionCookie('dad@example.com').split(';')[0] };

const entry = (id, more) => ({ id, amount: 40, who: 'Ravi', date: '2027-01-01', note: '', at: 1, ...more });
const row = (id, more) => Core.toRow(entry(id, more));

test('setup makes the tabs and a code once and keeps it', () => {
  const sheet = fakeSheet();
  assert.match(sheet.code(), /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const first = sheet.code();
  sheet.setup();
  assert.strictEqual(sheet.code(), first);
  for (const name of ['Collections', 'Day Notes', 'Connect']) assert.ok(sheet.tab(name), name);
});

test('nothing is read or written without the code', () => {
  const sheet = fakeSheet();
  for (const code of [undefined, '', 'AAAA-AAAA-AAAA', sheet.code().slice(0, -1)]) {
    assert.deepStrictEqual(sheet.post({ code, save: [row('a1')], remove: [], days: [['2027-01-01', 'x']], all: true }), { ok: false, error: 'code' });
  }
  assert.strictEqual(sheet.rows().length, 0);
  assert.strictEqual(sheet.notes().length, 0);
  assert.strictEqual(sheet.post('not json').error, 'bad');
});

test('saves, changes, removes and reads back collections', () => {
  const sheet = fakeSheet();
  const code = sheet.code().toLowerCase().replaceAll('-', ' ');
  sheet.post({ code, save: [row('a1'), row('a2', { amount: 100, who: '=HYPERLINK("x")' }), row('a3', { note: '10/12' })] });
  assert.strictEqual(sheet.rows().length, 3);
  assert.ok(sheet.rows()[0][0] instanceof Date, 'the sheet holds a real date');
  assert.strictEqual(sheet.rows()[1][1], '=HYPERLINK("x")', 'kept as text, not run');
  sheet.post({ code, save: [row('a1', { amount: 55 })], remove: ['a2'] });
  assert.deepStrictEqual(sheet.rows().map((r) => [r[4], r[2]]), [['a1', 55], ['a3', 40]]);
  sheet.post({ code, save: [row('a1', { amount: 55 })] });
  assert.strictEqual(sheet.rows().length, 2, 'sending again adds nothing');
  const back = Core.fromRows(sheet.post({ code, save: [], all: true }).entries);
  assert.deepStrictEqual(back.map((e) => [e.id, e.date, e.amount, e.who, e.note]), [['a1', '2027-01-01', 55, 'Ravi', ''], ['a3', '2027-01-01', 40, 'Ravi', '10/12']]);
});

test('one row for each day with a note: added, changed, removed', () => {
  const sheet = fakeSheet();
  const code = sheet.code();
  sheet.post({ code, days: [['2026-12-30', 'one'], ['2026-12-31', '- two\nlines'], ['2027-01-01', 'three']] });
  assert.strictEqual(sheet.notes().length, 3);
  assert.strictEqual(sheet.notes()[1][1], '- two\nlines');
  sheet.post({ code, days: [['2026-12-30', ''], ['2027-01-01', 'three, changed']] });
  const back = sheet.post({ code, all: true }).days;
  assert.deepStrictEqual(back, [['2026-12-31', '- two\nlines'], ['2027-01-01', 'three, changed']]);
  sheet.post({ code, days: [['2026-12-31', ''], ['2027-01-01', ''], ['2025-01-01', '']] });
  assert.strictEqual(sheet.notes().length, 0);
});

test('bad rows are left out, and many rows fit', () => {
  const sheet = fakeSheet();
  const code = sheet.code();
  sheet.post({ code, save: [['x'], [row('bad')[0], 'x', -5, '', 'bad'], row('ok2')], days: [['nonsense', 'x'], ['2027-01-01', 5]] });
  assert.deepStrictEqual(sheet.rows().map((r) => r[4]), ['ok2']);
  assert.strictEqual(sheet.notes().length, 0);
  sheet.post({ code, save: Array.from({ length: 1500 }, (_, i) => row(`m${i}`)) });
  assert.strictEqual(sheet.rows().length, 1501);
});

/* The whole way: phone → /api/sheet → script → sheet. */
function phone(sheet, { online = () => true } = {}) {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
  let book = { entries: [], days: {} };
  const post = async (body) => {
    if (!online()) throw new Error('offline');
    let answer;
    const res = { setHeader() {}, status() { return res; }, json(v) { answer = v; } };
    await api({ method: 'POST', headers, body: JSON.parse(JSON.stringify(body)) }, res);
    return answer;
  };
  const link = createSheetLink({
    storage,
    post,
    rows: (ids) => (ids ? book.entries.filter((e) => ids.includes(e.id)) : book.entries).map(Core.toRow),
    dayRows: (dates) => (dates || Object.keys(book.days)).map((d) => [d, book.days[d] || '']),
    onStatus() {},
  });
  const change = (next) => { const before = book; book = { ...book, ...next }; link.note(before, book); };
  return { link, change };
}

test('the phone and the sheet, the whole way', async (t) => {
  const sheet = fakeSheet();
  process.env.SHEET_URL = 'https://script.google.com/macros/s/TEST/exec';
  const realFetch = global.fetch;
  global.fetch = async (_url, options) => ({ json: async () => sheet.post(options.body) });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => { global.fetch = realFetch; delete process.env.SHEET_URL; });

  let up = true;
  const dad = phone(sheet, { online: () => up });
  dad.change({ entries: [entry('a1')], days: { '2027-01-01': 'first note' } });
  assert.strictEqual(sheet.rows().length, 0, 'nothing is sent before it is connected');
  assert.deepStrictEqual(await dad.link.connect('WRONG'), { error: 'code' });
  await dad.link.connect(sheet.code());
  assert.strictEqual(sheet.rows().length, 1, 'connecting sends what is already there');
  assert.strictEqual(sheet.notes()[0][1], 'first note');

  up = false;
  dad.change({ entries: [entry('a1', { amount: 70 }), entry('a2')], days: { '2027-01-01': 'changed' } });
  await dad.link.send();
  assert.strictEqual(dad.link.status().waiting, 3);
  up = true;
  await dad.link.send();
  assert.strictEqual(dad.link.status().waiting, 0);
  assert.deepStrictEqual(sheet.rows().map((r) => r[2]), [70, 40]);
  assert.strictEqual(sheet.notes()[0][1], 'changed');

  const newPhone = phone(sheet);
  const got = await newPhone.link.connect(sheet.code());
  assert.strictEqual(got.rows.length, 2, 'a new phone gets the collections back');
  assert.deepStrictEqual(got.days, [['2027-01-01', 'changed']], 'and the notes');
  assert.strictEqual(sheet.rows().length, 2, 'an empty phone does not empty the sheet');
  assert.strictEqual(sheet.notes().length, 1);

  dad.change({ entries: [entry('a2')], days: {} });
  await dad.link.send();
  assert.deepStrictEqual(sheet.rows().map((r) => r[4]), ['a2']);
  assert.strictEqual(sheet.notes().length, 0);
});

test('the relay says when no sheet is set, and refuses odd requests', async () => {
  const ask = async (req) => {
    const out = {};
    const res = { setHeader() {}, status(s) { out.status = s; return res; }, json(v) { out.body = v; } };
    await api(req, res);
    return out;
  };
  delete process.env.SHEET_URL;
  assert.deepStrictEqual((await ask({ method: 'GET' })).body, { ready: false });
  assert.strictEqual((await ask({ method: 'POST', body: { code: 'x' } })).status, 503);
  process.env.SHEET_URL = 'https://evil.example/exec';
  assert.deepStrictEqual((await ask({ method: 'GET' })).body, { ready: false });
  process.env.SHEET_URL = 'https://script.google.com/macros/s/TEST/exec';
  assert.strictEqual((await ask({ method: 'POST', body: { code: 'x' } })).status, 401, 'not signed in');
  assert.strictEqual((await ask({ method: 'POST', headers, body: {} })).status, 400);
  assert.strictEqual((await ask({ method: 'PUT' })).status, 405);
  delete process.env.SHEET_URL;
});
