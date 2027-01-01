/* Everything with no screen in it: money, dates, words, and what is kept on the phone. */
(function (root) {
  'use strict';

  /* ---------- money ---------- */

  /** Whole rupees only: one less thing to get wrong. */
  const MAX_DIGITS = 8;
  const MAX = 10 ** MAX_DIGITS - 1;
  const inr = (n) => '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');

  const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  /** The amount in words (lakh, crore), so a zero too many is easy to hear. */
  function rupeeWords(n) {
    if (!n) return '';
    const w = (x) => (x < 20 ? ONES[x] : x < 100 ? [TENS[Math.floor(x / 10)], ONES[x % 10]].filter(Boolean).join(' ') : [ONES[Math.floor(x / 100)] + ' Hundred', w(x % 100)].filter(Boolean).join(' '));
    const indian = (x) =>
      [
        x >= 1e7 ? indian(Math.floor(x / 1e7)) + ' Crore' : '',
        x % 1e7 >= 1e5 ? w(Math.floor((x % 1e7) / 1e5)) + ' Lakh' : '',
        x % 1e5 >= 1e3 ? w(Math.floor((x % 1e5) / 1e3)) + ' Thousand' : '',
        w(x % 1e3),
      ].filter(Boolean).join(' ');
    return `${indian(n)} ${n === 1 ? 'rupee' : 'rupees'}`;
  }

  /* ---------- days, in the phone's own time ---------- */

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fromYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(fromYmd(s)) === s;
  const daysAgo = (n, now = new Date()) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));

  const addDays = (s, n) => { const d = fromYmd(s); return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  /** The Monday of that day's week. */
  const weekStart = (s) => addDays(s, -((fromYmd(s).getDay() + 6) % 7));

  function dayName(s, now = new Date()) {
    if (s === daysAgo(0, now)) return 'Today';
    if (s === daysAgo(1, now)) return 'Yesterday';
    const d = fromYmd(s);
    const year = d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`;
    return `${WEEKDAYS[d.getDay()].slice(0, 3)}, ${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
  }

  /* ---------- names and notes ---------- */

  const WHO_MAX = 40;
  const NOTE_MAX = 60;
  const DAY_NOTE_MAX = 500;
  /** At most `max` characters, never cutting one character in half. */
  const short = (s, max) => {
    let out = '';
    for (const c of s) {
      if (out.length + c.length > max) break;
      out += c;
    }
    return out.trim();
  };
  const cleanWho = (s) => short(String(s || '').replace(/\s+/g, ' ').trim(), WHO_MAX);
  const cleanNote = (s) => short(String(s || '').replace(/\s+/g, ' ').trim(), NOTE_MAX);
  /** The note for a day keeps its lines. */
  const cleanDayNote = (s) => short(String(s || '').replace(/\r\n?/g, '\n').trim(), DAY_NOTE_MAX);
  /** Two spellings that differ only in capitals are the same person. */
  const keyOf = (who) => cleanWho(who).toLowerCase();

  /** The days with one of them changed. An empty note removes the day. */
  function setDayNote(days, date, text) {
    const next = { ...days };
    const note = cleanDayNote(text);
    if (note) next[date] = note;
    else delete next[date];
    return next;
  }

  /* ---------- adding up ---------- */

  const totals = (list) => ({ total: list.reduce((sum, e) => sum + e.amount, 0), count: list.length });
  const newestFirst = (list) => [...list].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);

  /** Who paid: a sum for each name, biggest first. */
  function byPerson(list) {
    const people = new Map();
    for (const e of newestFirst(list)) {
      const key = keyOf(e.who);
      const p = people.get(key) || { key, who: e.who, total: 0, count: 0 };
      p.total += e.amount;
      p.count += 1;
      people.set(key, p);
    }
    return [...people.values()].sort((a, b) => b.total - a.total);
  }

  /** The names written before, the latest used first. */
  function names(list) {
    const seen = new Map();
    for (const e of [...list].sort((a, b) => b.at - a.at)) if (e.who && !seen.has(keyOf(e.who))) seen.set(keyOf(e.who), e.who);
    return [...seen.values()];
  }

  /** The collections inside a stretch of days, from one person ('n:' and their name's key). What is left out is not filtered on. */
  const pickEntries = (list, { from = '', to = '9999-12-31', person = '' } = {}) =>
    list.filter((e) => e.date >= from && e.date <= to && (!person || `n:${keyOf(e.who)}` === person));

  /* ---------- what is kept ---------- */

  const KEY = 'collection-book-v1';
  const emptyBook = () => ({ entries: [], days: {}, big: false, small: false, copiedAt: 0, name: '' });

  const APP_NAME = 'My Daily Collection';
  /** A name typed in Help: one line, short enough for the top of the screen. */
  const cleanName = (s) => Array.from(String(s || '').replace(/\s+/g, ' ').trim()).slice(0, 24).join('').trim();

  function cleanEntry(r) {
    if (!r) return null;
    const amount = Math.round(Number(r.amount));
    const date = String(r.date);
    const id = String(r.id || '');
    if (!(amount >= 1 && amount <= MAX) || !validDate(date) || !/^[\w-]{1,40}$/.test(id)) return null;
    return { id, amount, who: cleanWho(r.who), date, note: cleanNote(r.note), at: Number(r.at) || 0 };
  }

  /** Day notes from anywhere: only real days with something written. */
  function cleanDays(pairs) {
    let days = {};
    for (const [date, text] of pairs) if (validDate(String(date))) days = setDayNote(days, String(date), text);
    return days;
  }

  /** Puts unreadable data aside before anything can be written over it. */
  function keepAside(storage, raw) {
    try { storage.setItem(`${KEY}-damaged-${Date.now()}`, raw); return true; } catch { return false; }
  }

  function readBook(storage) {
    let raw;
    try { raw = storage.getItem(KEY); } catch { return { book: emptyBook(), canSave: false, damaged: false }; }
    if (raw === null || raw === undefined) return { book: emptyBook(), canSave: true, damaged: false };
    try {
      const d = JSON.parse(raw);
      if (!d || !Array.isArray(d.entries)) throw new Error('not a book');
      const entries = d.entries.map(cleanEntry).filter(Boolean);
      const damaged = entries.length < d.entries.length;
      const canSave = damaged ? keepAside(storage, raw) : true;
      return { book: { entries, days: cleanDays(Object.entries(d.days || {})), big: !!d.big, small: !!d.small && !d.big, copiedAt: Number(d.copiedAt) || 0, name: cleanName(d.name) }, canSave, damaged };
    } catch {
      return { book: emptyBook(), canSave: keepAside(storage, raw), damaged: true };
    }
  }

  function writeBook(storage, book) {
    try { storage.setItem(KEY, JSON.stringify(book)); return true; } catch { return false; }
  }

  /* ---------- a record's Id, readable in the sheet: when it was written, and three letters ---------- */

  const ID_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  /** Like 01JAN27-1626-K7Q. `taken` says whether the phone already has that one. */
  function newId(taken = () => false, now = new Date(), random = Math.random) {
    const two = (n) => String(n).padStart(2, '0');
    const when = `${two(now.getDate())}${MONTHS[now.getMonth()].slice(0, 3).toUpperCase()}${two(now.getFullYear() % 100)}-${two(now.getHours())}${two(now.getMinutes())}`;
    let id;
    do id = `${when}-${Array.from({ length: 3 }, () => ID_LETTERS[Math.floor(random() * ID_LETTERS.length)]).join('')}`;
    while (taken(id));
    return id;
  }

  /* ---------- the Google Sheet's rows ---------- */

  /** A collection as a row of the sheet. */
  const toRow = (e) => [e.date, e.who, e.amount, e.note, e.id];
  /* The sheet keeps no time of writing: a lower row counts as the later one. */
  const fromRows = (rows) => rows.map(([date, who, amount, note, id], i) => cleanEntry({ date, who, amount, note, id, at: i + 1 })).filter(Boolean);

  /* ---------- the copy for the family: a CSV that opens in Excel or Google Sheets ---------- */

  const cell = (v) => {
    let s = String(v);
    // Keeps a spreadsheet from running typed text as a formula.
    if (typeof v !== 'number' && /^['=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const HEAD = ['Date', 'Kind', 'Name', 'Amount', 'Note', 'Id'];

  /** One file with everything: each day's note first, then that day's collections. */
  function toCsv(book) {
    const rows = [
      ...Object.entries(book.days).map(([date, text]) => ({ date, at: -1, line: [date, 'Day note', '', '', text, ''] })),
      ...book.entries.map((e) => ({ date: e.date, at: e.at, line: [e.date, 'Collection', e.who, e.amount, e.note, e.id] })),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
    return '\ufeff' + [HEAD, ...rows.map((r) => r.line)].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    const s = text.replace(/^\ufeff/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c !== '"') field += c;
        else if (s[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c !== '\r') field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }

  /** Excel likes to rewrite dates as day/month/year. */
  function readDate(s) {
    const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s;
  }

  /** A stable id for a row typed by hand, so bringing the same file back twice adds nothing twice. */
  function hashId(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return 'h' + (h >>> 0).toString(36);
  }

  function fromCsv(text) {
    const [head, ...rows] = parseCsv(text);
    const heads = (head || []).map((h) => h.trim().toLowerCase());
    const at = (name) => heads.indexOf(name);
    if (['date', 'name', 'amount'].some((n) => at(n) < 0)) throw new Error('This is not a My Daily Collection copy.');
    const seen = new Map();
    const entries = [];
    const notes = [];
    let skipped = 0;
    for (const [index, r] of rows.entries()) {
      const get =(name) => (at(name) < 0 ? '' : String(r[at(name)] ?? '').trim().replace(/^'(?=['=+\-@])/, ''));
      const date = readDate(get('date'));
      if (get('kind').toLowerCase() === 'day note') {
        if (validDate(date) && get('note')) notes.push([date, get('note')]);
        else skipped++;
        continue;
      }
      const row = { date, who: get('name'), amount: get('amount').replace(/[₹,\s]/g, ''), note: get('note'), id: get('id'), at: index + 1 };
      if (!row.id) {
        const key = [row.date, row.amount, row.who, row.note].join('|');
        seen.set(key, (seen.get(key) || 0) + 1);
        row.id = hashId(`${key}|${seen.get(key)}`);
      }
      const entry = cleanEntry(row);
      if (entry) entries.push(entry); else skipped++;
    }
    return { entries, days: cleanDays(notes), skipped };
  }

  /** Adds what isn't there yet. Nothing on the phone is changed or removed. */
  function merge(mine, theirs) {
    const have = new Set(mine.map((e) => e.id));
    const added = theirs.filter((e) => !have.has(e.id) && have.add(e.id));
    return { entries: [...mine, ...added], added: added.length };
  }

  /** The same for day notes: a day already written on the phone stays as it is. */
  function mergeDays(mine, theirs) {
    const added = Object.keys(theirs).filter((date) => !mine[date]);
    const days = { ...mine };
    for (const date of added) days[date] = theirs[date];
    return { days, added: added.length };
  }

  const core = { MAX, MAX_DIGITS, inr, rupeeWords, MONTHS, WEEKDAYS, ymd, fromYmd, validDate, daysAgo, addDays, weekStart, dayName, WHO_MAX, NOTE_MAX, DAY_NOTE_MAX, cleanWho, cleanNote, cleanDayNote, keyOf, setDayNote, cleanDays, totals, newestFirst, byPerson, names, pickEntries, KEY, emptyBook, APP_NAME, cleanName, readBook, writeBook, newId, toRow, fromRows, HEAD, toCsv, fromCsv, merge, mergeDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.Core = core;
})(this);
