// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const C = require('../core.js');

const box = (start = {}) => {
  const kept = new Map(Object.entries(start));
  return { kept, getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
};
const entry = (id, more) => ({ id, amount: 500, who: 'Ravi', date: '2027-01-01', note: '', at: 1, ...more });

test('money and words', () => {
  assert.equal(C.inr(123456), '₹1,23,456');
  assert.equal(C.rupeeWords(1500), 'One Thousand Five Hundred rupees');
  assert.equal(C.rupeeWords(1), 'One rupee');
});

test('adds up a day and each person, whatever the capitals', () => {
  const list = [entry('a', { who: 'Ravi', at: 1 }), entry('b', { who: 'ravi', amount: 100, at: 2 }), entry('c', { who: 'Meena', amount: 900, at: 3 }), entry('d', { who: '', amount: 50, at: 4 })];
  assert.deepEqual(C.totals(list), { total: 1550, count: 4 });
  assert.deepEqual(C.byPerson(list).map((p) => [p.who, p.total, p.count]), [['Meena', 900, 1], ['ravi', 600, 2], ['', 50, 1]]);
  assert.deepEqual(C.names(list), ['Meena', 'ravi']);
  assert.deepEqual(C.pickEntries(list, { person: 'n:ravi' }).map((e) => e.id), ['a', 'b']);
  assert.deepEqual(C.pickEntries(list, { person: 'n:' }).map((e) => e.id), ['d']);
});

test('a day note keeps its lines, and an empty one removes the day', () => {
  let days = C.setDayNote({}, '2027-01-01', '  Rain.\r\nShop closed.  ');
  assert.deepEqual(days, { '2027-01-01': 'Rain.\nShop closed.' });
  assert.equal(C.setDayNote(days, '2027-01-02', 'x'.repeat(900))['2027-01-02'].length, 500);
  assert.deepEqual(C.setDayNote(days, '2027-01-01', '   '), {});
});

test('what is saved comes back, and damaged data is put aside first', () => {
  const store = box();
  const book = { ...C.emptyBook(), entries: [entry('a')], days: { '2027-01-01': 'Rain' }, big: true };
  assert.ok(C.writeBook(store, book));
  assert.deepEqual(C.readBook(store).book, book);

  const bad = box({ [C.KEY]: '{not json' });
  const read = C.readBook(bad);
  assert.equal(read.damaged, true);
  assert.equal(read.canSave, true);
  assert.ok([...bad.kept.keys()].some((k) => k.startsWith(`${C.KEY}-damaged-`)));
});

test('a copy file brings back everything, once', () => {
  const book = { ...C.emptyBook(), entries: [entry('a', { who: '=SUM(A1)', note: 'said "half", rest later' }), entry('b', { who: 'രവി', date: '2026-12-31' })], days: { '2027-01-01': 'Rain.\nShop closed.', '2026-12-30': '- nothing today' } };
  const csv = C.toCsv(book);
  assert.ok(!/(^|,)=SUM/m.test(csv), 'typed text is not left to run as a formula');
  const found = C.fromCsv(csv);
  assert.equal(found.skipped, 0);
  assert.deepEqual(found.days, book.days);
  const byId = (list) => list.map((e) => [e.id, e.date, e.who, e.amount, e.note]).sort();
  assert.deepEqual(byId(found.entries), byId(book.entries));
  assert.equal(C.merge(book.entries, found.entries).added, 0);
  assert.equal(C.mergeDays(book.days, found.days).added, 0);
});

test('takes the sheet downloaded as CSV, and refuses the expense book', () => {
  const found = C.fromCsv('Date,Name,Amount,Note,Id\n01/01/2027,Ravi,"1,500",,\n');
  assert.deepEqual(found.entries.map((e) => [e.date, e.who, e.amount]), [['2027-01-01', 'Ravi', 1500]]);
  assert.throws(() => C.fromCsv('Date,Type,For,Amount,Note,Id\n2027-01-01,Got,Salary,5,,x\n'), /not a My Daily Collection/);
});
