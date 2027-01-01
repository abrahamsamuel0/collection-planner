/* Everything with no screen in it: days, words, the plan, and what is kept on the phone. */
(function (root) {
  'use strict';

  /* ---------- days, in the phone's own time ---------- */

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fromYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(fromYmd(s)) === s;
  const daysAgo = (n, now = new Date()) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  const addDays = (s, n) => { const d = fromYmd(s); return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

  /** Like "Sat, 2 January". */
  function longDay(s, now = new Date()) {
    const d = fromYmd(s);
    const year = d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`;
    return `${WEEKDAYS[d.getDay()].slice(0, 3)}, ${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
  }

  function dayName(s, now = new Date()) {
    if (s === daysAgo(0, now)) return 'Today';
    if (s === daysAgo(1, now)) return 'Yesterday';
    if (s === daysAgo(-1, now)) return 'Tomorrow';
    return longDay(s, now);
  }

  /* ---------- words ---------- */

  const TITLE_MAX = 100;
  const PLACE_MAX = 60;
  const NOTE_MAX = 200;
  const DAY_NOTE_MAX = 1000;
  /** At most `max` characters, never cutting one character in half. */
  const short = (s, max) => {
    let out = '';
    for (const c of s) {
      if (out.length + c.length > max) break;
      out += c;
    }
    return out.trim();
  };
  const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const cleanTitle = (s) => short(oneLine(s), TITLE_MAX);
  const cleanNote = (s) => short(oneLine(s), NOTE_MAX);
  const cleanPlace = (s) => short(oneLine(s), PLACE_MAX);
  /** The note for a day keeps its lines. */
  const cleanDayNote = (s) => short(String(s || '').replace(/\r\n?/g, '\n').trim(), DAY_NOTE_MAX);
  /** Two spellings that differ only in capitals are the same name. */
  const keyOf = (s) => cleanTitle(s).toLowerCase();

  /** The days with one of them changed. An empty note removes the day. */
  function setDayNote(days, date, text) {
    const next = { ...days };
    const note = cleanDayNote(text);
    if (note) next[date] = note;
    else delete next[date];
    return next;
  }

  /* ---------- the plan: people to visit, and work to finish ---------- */

  /** What the sheet and the copy file call each kind. */
  const TYPES = { visit: 'Visit', work: 'Work' };
  const kindOf = (type) => Object.keys(TYPES).find((k) => TYPES[k].toLowerCase() === String(type).trim().toLowerCase()) || '';

  /** One day's list of one kind, in the order written. Ticking one off does not move it. */
  const forDay = (items, date, kind) => items.filter((i) => i.date === date && (!kind || i.kind === kind)).sort((a, b) => a.at - b.at);

  /** Written for an earlier day and never ticked off, oldest first. */
  const leftOver = (items, today) => items.filter((i) => !i.done && i.date < today).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);

  /** The next days after today that have something written. */
  function coming(book, today, most = 5) {
    const dates = new Set([...book.items.map((i) => i.date), ...Object.keys(book.days)].filter((d) => d > today));
    return [...dates].sort().slice(0, most).map((date) => ({
      date,
      visit: forDay(book.items, date, 'visit').length,
      work: forDay(book.items, date, 'work').length,
      note: !!book.days[date],
    }));
  }

  /** Names visited before, the latest written first. */
  function names(items) {
    const seen = new Map();
    for (const i of [...items].sort((a, b) => b.at - a.at)) if (i.kind === 'visit' && !seen.has(keyOf(i.title))) seen.set(keyOf(i.title), i.title);
    return [...seen.values()];
  }

  /** Where this name was last visited, if a place was ever written. */
  function lastPlace(items, name) {
    const found = [...items].sort((a, b) => b.at - a.at).find((i) => i.kind === 'visit' && i.place && keyOf(i.title) === keyOf(name));
    return found ? found.place : '';
  }

  /* ---------- what is kept ---------- */

  const KEY = 'planner-v1';
  const emptyBook = () => ({ items: [], days: {}, big: false, small: false, copiedAt: 0, name: '' });

  const APP_NAME = 'My Collection Planner';
  /** A name typed in Help: one line, short enough for the top of the screen. */
  const cleanName = (s) => Array.from(oneLine(s)).slice(0, 24).join('').trim();

  function cleanItem(r) {
    if (!r || !TYPES[r.kind]) return null;
    const date = String(r.date);
    const id = String(r.id || '');
    const title = cleanTitle(r.title);
    if (!title || !validDate(date) || !/^[\w-]{1,40}$/.test(id)) return null;
    return { id, kind: r.kind, date, title, place: cleanPlace(r.place), note: cleanNote(r.note), done: !!r.done, at: Number(r.at) || 0 };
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
      if (!d || !Array.isArray(d.items)) throw new Error('not a plan');
      const items = d.items.map(cleanItem).filter(Boolean);
      const damaged = items.length < d.items.length;
      const canSave = damaged ? keepAside(storage, raw) : true;
      return { book: { items, days: cleanDays(Object.entries(d.days || {})), big: !!d.big, small: !!d.small && !d.big, copiedAt: Number(d.copiedAt) || 0, name: cleanName(d.name) }, canSave, damaged };
    } catch {
      return { book: emptyBook(), canSave: keepAside(storage, raw), damaged: true };
    }
  }

  function writeBook(storage, book) {
    try { storage.setItem(KEY, JSON.stringify(book)); return true; } catch { return false; }
  }

  /* ---------- a line's Id, readable in the sheet: when it was written, and three letters ---------- */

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

  /* ---------- the Google Sheet's rows, and the CSV copy, which look the same ---------- */

  const HEAD = ['Date', 'Type', 'What', 'Place', 'Note', 'Done', 'Id'];
  const toRow = (i) => [i.date, TYPES[i.kind], i.title, i.place || '', i.note, i.done ? 'Yes' : '', i.id];
  const fromRow = ([date, type, title, place, note, done, id], at) => cleanItem({ date, kind: kindOf(type), title, place, note, done: String(done).trim().toLowerCase() === 'yes', id, at });
  /* The sheet keeps no time of writing: a lower row counts as the later one. */
  const fromRows = (rows) => rows.map((r, n) => fromRow(r, n + 1)).filter(Boolean);

  const cell = (v) => {
    let s = String(v);
    // Keeps a spreadsheet from running typed text as a formula.
    if (/^['=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  /** One file with everything: each day's note first, then that day's visits and work. */
  function toCsv(book) {
    const rows = [
      ...Object.entries(book.days).map(([date, text]) => ({ date, at: -1, line: [date, 'Day note', '', '', text, '', ''] })),
      ...book.items.map((i) => ({ date: i.date, at: i.at, line: toRow(i) })),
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
    if (['date', 'type', 'what'].some((n) => at(n) < 0)) throw new Error('This is not a My Collection Planner copy.');
    const seen = new Map();
    const items = [];
    const notes = [];
    let skipped = 0;
    for (const [index, r] of rows.entries()) {
      const get = (name) => (at(name) < 0 ? '' : String(r[at(name)] ?? '').trim().replace(/^'(?=['=+\-@])/, ''));
      const date = readDate(get('date'));
      if (get('type').toLowerCase() === 'day note') {
        if (validDate(date) && get('note')) notes.push([date, get('note')]);
        else skipped++;
        continue;
      }
      const line = [date, get('type'), get('what'), get('place'), get('note'), get('done'), get('id')];
      if (!line[6]) {
        // The place counts only when written, so that copies from before it existed keep the same ids.
        const key = [date, get('type'), get('what'), get('note'), get('place')].filter((v, n) => n < 4 || v).join('|');
        seen.set(key, (seen.get(key) || 0) + 1);
        line[6] = hashId(`${key}|${seen.get(key)}`);
      }
      const item = fromRow(line, index + 1);
      if (item) items.push(item); else skipped++;
    }
    return { items, days: cleanDays(notes), skipped };
  }

  /** Adds what isn't there yet. Nothing on the phone is changed or removed. */
  function merge(mine, theirs) {
    const have = new Set(mine.map((i) => i.id));
    const added = theirs.filter((i) => !have.has(i.id) && have.add(i.id));
    return { items: [...mine, ...added], added: added.length };
  }

  /** The same for day notes: a day already written on the phone stays as it is. */
  function mergeDays(mine, theirs) {
    const added = Object.keys(theirs).filter((date) => !mine[date]);
    const days = { ...mine };
    for (const date of added) days[date] = theirs[date];
    return { days, added: added.length };
  }

  const core = { MONTHS, WEEKDAYS, ymd, fromYmd, validDate, daysAgo, addDays, longDay, dayName, TITLE_MAX, PLACE_MAX, NOTE_MAX, DAY_NOTE_MAX, cleanTitle, cleanPlace, cleanNote, cleanDayNote, keyOf, setDayNote, cleanDays, TYPES, forDay, leftOver, coming, names, lastPlace, KEY, emptyBook, APP_NAME, cleanName, readBook, writeBook, newId, HEAD, toRow, fromRows, toCsv, fromCsv, merge, mergeDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.Core = core;
})(this);
