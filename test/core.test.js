// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const C = require('../core.js');

const box = (start = {}) => {
  const kept = new Map(Object.entries(start));
  return { kept, getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
};
const item = (id, more) => ({ id, kind: 'visit', date: '2027-01-01', title: 'Ravi Stores', place: '', note: '', done: false, at: 1, ...more });

test('a day keeps the order written, and ticking does not move a line', () => {
  const items = [item('b', { at: 2, done: true }), item('a', { at: 1 }), item('c', { at: 3, kind: 'work', title: 'Current bill' }), item('d', { date: '2027-01-02' })];
  assert.deepEqual(C.forDay(items, '2027-01-01', 'visit').map((i) => i.id), ['a', 'b']);
  assert.deepEqual(C.forDay(items, '2027-01-01').map((i) => i.id), ['a', 'b', 'c']);
});

test('what was not finished earlier, and what is coming', () => {
  const items = [item('old', { date: '2026-12-30' }), item('done', { date: '2026-12-31', done: true }), item('now'), item('next', { date: '2027-01-02' }), item('later', { date: '2027-01-09', kind: 'work' })];
  assert.deepEqual(C.leftOver(items, '2027-01-01').map((i) => i.id), ['old']);
  assert.deepEqual(C.coming({ items, days: { '2027-01-05': 'bank holiday' } }, '2027-01-01'), [
    { date: '2027-01-02', visit: 1, work: 0, note: false },
    { date: '2027-01-05', visit: 0, work: 0, note: true },
    { date: '2027-01-09', visit: 0, work: 1, note: false },
  ]);
});

test('names are offered once, latest first, and only from visits', () => {
  const items = [item('a', { title: 'Meena', at: 1 }), item('b', { title: 'ravi', at: 2 }), item('c', { title: 'Ravi', at: 3 }), item('d', { kind: 'work', title: 'Bank', at: 4 })];
  assert.deepEqual(C.names(items), ['Ravi', 'Meena']);
});

test('the place last written for a name is remembered', () => {
  const items = [item('a', { place: 'Old Road', at: 1 }), item('b', { title: 'ravi stores', place: 'Market Road', at: 2 }), item('c', { at: 3 }), item('d', { kind: 'work', place: 'Bank', at: 4 })];
  assert.equal(C.lastPlace(items, 'Ravi Stores'), 'Market Road');
  assert.equal(C.lastPlace(items, 'Meena'), '');
});

test('day names', () => {
  const now = new Date(2027, 0, 1);
  assert.equal(C.dayName('2027-01-01', now), 'Today');
  assert.equal(C.dayName('2027-01-02', now), 'Tomorrow');
  assert.equal(C.dayName('2026-12-31', now), 'Yesterday');
  assert.equal(C.dayName('2027-01-04', now), 'Mon, 4 January');
});

test('a day note keeps its lines, and an empty one removes the day', () => {
  const days = C.setDayNote({}, '2027-01-01', '  Rain.\r\nShop closed.  ');
  assert.deepEqual(days, { '2027-01-01': 'Rain.\nShop closed.' });
  assert.equal(C.setDayNote(days, '2027-01-02', 'x'.repeat(1500))['2027-01-02'].length, 1000);
  assert.deepEqual(C.setDayNote(days, '2027-01-01', '   '), {});
});

test('what is saved comes back, and damaged data is put aside first', () => {
  const store = box();
  const book = { ...C.emptyBook(), items: [item('a', { done: true })], days: { '2027-01-01': 'Rain' }, big: true };
  assert.ok(C.writeBook(store, book));
  assert.deepEqual(C.readBook(store).book, book);

  const bad = box({ [C.KEY]: '{not json' });
  const read = C.readBook(bad);
  assert.equal(read.damaged, true);
  assert.equal(read.canSave, true);
  assert.ok([...bad.kept.keys()].some((k) => k.startsWith(`${C.KEY}-damaged-`)));
});

test('a copy file brings back everything, once', () => {
  const book = { ...C.emptyBook(), items: [item('a', { title: '=SUM(A1)', place: '=Market Road', note: 'take "the file", and receipt', done: true }), item('b', { kind: 'work', title: 'രവിയെ വിളിക്കുക', date: '2026-12-31' })], days: { '2027-01-01': 'Rain.\nShop closed.', '2026-12-30': '- nothing today' } };
  const csv = C.toCsv(book);
  assert.ok(!/(^|,)=SUM/m.test(csv), 'typed text is not left to run as a formula');
  const found = C.fromCsv(csv);
  assert.equal(found.skipped, 0);
  assert.deepEqual(found.days, book.days);
  const byId = (list) => list.map((i) => [i.id, i.kind, i.date, i.title, i.place, i.note, i.done]).sort();
  assert.deepEqual(byId(found.items), byId(book.items));
  assert.equal(C.merge(book.items, found.items).added, 0);
  assert.equal(C.mergeDays(book.days, found.days).added, 0);
});

test('takes rows typed by hand, and refuses the expense book', () => {
  const found = C.fromCsv('Date,Type,What,Note,Done,Id\n02/01/2027,visit,Meena,,,\n');
  assert.deepEqual(found.items.map((i) => [i.date, i.kind, i.title, i.done]), [['2027-01-02', 'visit', 'Meena', false]]);
  assert.equal(found.items[0].place, '', 'a copy made before places existed still comes back');
  assert.throws(() => C.fromCsv('Date,Type,For,Amount,Note,Id\n2027-01-01,Got,Salary,5,,x\n'), /not a My Collection Planner/);
});
