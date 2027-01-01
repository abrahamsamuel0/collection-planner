const test = require('node:test');
const assert = require('node:assert');
const fakeSheet = require('./fake-sheet.js');
const api = require('../api/sheet.js');
const createSheetLink = require('../sheet.js');
const Core = require('../core.js');
process.env.ALLOWED_EMAILS = 'dad@example.com';
process.env.SHEET_URL = 'https://script.google.com/macros/s/TEST/exec';
const headers = { cookie: require('../api/_google.js').sessionCookie('dad@example.com').split(';')[0] };

const item = (id, more) => ({ id, kind: 'visit', date: '2027-01-01', title: 'Ravi', place: '', note: '', done: false, at: 1, ...more });
const row = (id, more) => Core.toRow(item(id, more));

test('setup makes the tabs and a code once and keeps it', () => {
  const sheet = fakeSheet();
  assert.match(sheet.code(), /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const first = sheet.code();
  sheet.setup();
  assert.strictEqual(sheet.code(), first);
  for (const name of ['Plan', 'Day Notes', 'Connect']) assert.ok(sheet.tab(name), name);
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

test('saves, ticks off, removes and reads back the plan', () => {
  const sheet = fakeSheet();
  const code = sheet.code().toLowerCase().replaceAll('-', ' ');
  sheet.post({ code, save: [row('a1'), row('a2', { title: '=HYPERLINK("x")' }), row('a3', { kind: 'work', place: '12/4', note: '10/12' })] });
  assert.strictEqual(sheet.rows().length, 3);
  assert.ok(sheet.rows()[0][0] instanceof Date, 'the sheet holds a real date');
  assert.strictEqual(sheet.rows()[1][2], '=HYPERLINK("x")', 'kept as text, not run');
  sheet.post({ code, save: [row('a1', { done: true })], remove: ['a2'] });
  assert.deepStrictEqual(sheet.rows().map((r) => [r[6], r[5]]), [['a1', 'Yes'], ['a3', '']]);
  sheet.post({ code, save: [row('a1', { done: true })] });
  assert.strictEqual(sheet.rows().length, 2, 'sending again adds nothing');
  const back = Core.fromRows(sheet.post({ code, save: [], all: true }).entries);
  assert.deepStrictEqual(back.map((i) => [i.id, i.kind, i.date, i.title, i.place, i.note, i.done]), [['a1', 'visit', '2027-01-01', 'Ravi', '', '', true], ['a3', 'work', '2027-01-01', 'Ravi', '12/4', '10/12', false]]);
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
  sheet.post({ code, save: [['x'], ['2027-01-01', 'Other', 'x', '', '', '', 'bad1'], ['2027-01-01', 'Visit', '', '', '', '', 'bad2'], row('ok2')], days: [['nonsense', 'x'], ['2027-01-01', 5]] });
  assert.deepStrictEqual(sheet.rows().map((r) => r[6]), ['ok2']);
  assert.strictEqual(sheet.notes().length, 0);
  sheet.post({ code, save: Array.from({ length: 1500 }, (_, i) => row(`m${i}`)) });
  assert.strictEqual(sheet.rows().length, 1501);
});

test('a sheet from before Place gets the column, and old rows stay lined up', () => {
  const sheet = fakeSheet();
  const code = sheet.code();
  const cells = sheet.tab('Plan').cells;
  cells.splice(0, cells.length, ['Date', 'Type', 'What', 'Note', 'Done', 'Id'], ['2027-01-01', 'Visit', 'Meena', 'after lunch', 'Yes', 'old1']);
  sheet.post({ code, save: [row('new1', { place: 'Market Road' }), ['2027-01-01', 'Visit', 'Joseph', 'n', '', 'stale1']] });
  assert.deepStrictEqual([...cells[0]], Core.HEAD);
  assert.deepStrictEqual(sheet.rows().map((r) => [r[2], r[3], r[4], r[5], r[6]]), [
    ['Meena', '', 'after lunch', 'Yes', 'old1'],
    ['Ravi', 'Market Road', '', '', 'new1'],
    ['Joseph', '', 'n', '', 'stale1'],
  ]);
  sheet.setup();
  assert.strictEqual(cells[0].length, 7, 'the column is put in only once');
});

/* The whole way: phone → /api/sheet → script → sheet. */
function phone(sheet, { online = () => true } = {}) {
  const kept = new Map();
  const storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
  let book = { items: [], days: {} };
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
    rows: (ids) => (ids ? book.items.filter((i) => ids.includes(i.id)) : book.items).map(Core.toRow),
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
  dad.change({ items: [item('a1')], days: { '2027-01-01': 'first note' } });
  assert.strictEqual(sheet.rows().length, 0, 'nothing is sent before it is connected');
  assert.deepStrictEqual(await dad.link.connect('WRONG'), { error: 'code' });
  await dad.link.connect(sheet.code());
  assert.strictEqual(sheet.rows().length, 1, 'connecting sends what is already there');
  assert.strictEqual(sheet.notes()[0][1], 'first note');

  up = false;
  dad.change({ items: [item('a1', { done: true }), item('a2')], days: { '2027-01-01': 'changed' } });
  await dad.link.send();
  assert.strictEqual(dad.link.status().waiting, 3);
  up = true;
  await dad.link.send();
  assert.strictEqual(dad.link.status().waiting, 0);
  assert.deepStrictEqual(sheet.rows().map((r) => r[5]), ['Yes', '']);
  assert.strictEqual(sheet.notes()[0][1], 'changed');

  const newPhone = phone(sheet);
  const got = await newPhone.link.connect(sheet.code());
  assert.strictEqual(got.rows.length, 2, 'a new phone gets the plan back');
  assert.deepStrictEqual(got.days, [['2027-01-01', 'changed']], 'and the notes');
  assert.strictEqual(sheet.rows().length, 2, 'an empty phone does not empty the sheet');
  assert.strictEqual(sheet.notes().length, 1);

  dad.change({ items: [item('a2')], days: {} });
  await dad.link.send();
  assert.deepStrictEqual(sheet.rows().map((r) => r[6]), ['a2']);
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
