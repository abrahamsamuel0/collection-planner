/*
 * My Collection Planner: keeps this Google Sheet in step with the app on the phone.
 *
 * 1. In the sheet, open Extensions → Apps Script, replace everything with this file and save.
 * 2. Choose "setup" at the top and press Run. Allow the permission Google asks for.
 *    The tabs "Plan", "Day Notes" and "Connect" appear. "Connect" holds the connect code.
 * 3. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.
 * 4. Give the app the web app address (it ends in /exec) as SHEET_URL.
 *
 * Nothing is read or written without the connect code.
 */

/** @OnlyCurrentDoc  Google then asks for this one spreadsheet only, not all of them. */
const PLAN = 'Plan';
const NOTES = 'Day Notes';
const CONNECT = 'Connect';
const HEAD = ['Date', 'Type', 'What', 'Place', 'Note', 'Done', 'Id'];
const NOTE_HEAD = ['Date', 'Note for the day'];
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  planTab(ss);
  notesTab(ss);
  const tab = ss.getSheetByName(CONNECT) || ss.insertSheet(CONNECT);
  if (tidy(tab.getRange('B1').getDisplayValue())) return;
  tab.getRange('A1:B2').setValues([['Connect code', newCode()], ['On the phone: Help → Family sheet → type this code. Do not share it.', '']]);
  tab.setColumnWidth(1, 130);
  tab.setColumnWidth(2, 220);
}

function doGet() {
  return ContentService.createTextOutput('Collection Planner sheet is ready.');
}

function doPost(e) {
  let ask;
  try {
    ask = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: 'bad' });
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply({ ok: false, error: 'busy' });
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const connect = ss.getSheetByName(CONNECT);
    const code = connect ? tidy(connect.getRange('B1').getDisplayValue()) : '';
    if (code.length < 12 || tidy(ask.code) !== code) return reply({ ok: false, error: 'code' });
    const tab = planTab(ss);
    const notes = notesTab(ss);
    keep(tab, ss, (ask.save || []).map(widen).filter(good), ask.remove || []);
    keepDays(notes, ss, (ask.days || []).filter(goodDay));
    return reply(ask.all ? { ok: true, entries: readAll(tab, ss), days: readDays(notes, ss) } : { ok: true });
  } finally {
    lock.releaseLock();
  }
}

function reply(answer) {
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

function tidy(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function newCode() {
  let code = '';
  for (let i = 0; i < 12; i++) code += LETTERS[parseInt(Utilities.getUuid().slice(0, 8), 16) % LETTERS.length];
  return code.replace(/(.{4})(?=.)/g, '$1-');
}

/* The first empty tab is renamed rather than left lying about. */
function newTab(ss, name) {
  const first = ss.getSheetByName('Sheet1');
  return first && !first.getLastRow() ? first.setName(name) : ss.insertSheet(name);
}

function planTab(ss) {
  let tab = ss.getSheetByName(PLAN);
  if (tab) return addPlace(tab);
  tab = newTab(ss, PLAN);
  tab.getRange('A1:G1').setValues([HEAD]).setFontWeight('bold');
  tab.setFrozenRows(1);
  tab.getRange('A2:A').setNumberFormat('dd mmm yyyy');
  tab.getRange('B2:G').setNumberFormat('@');
  tab.setColumnWidth(3, 240);
  tab.setColumnWidth(4, 200);
  tab.setColumnWidth(5, 320);
  tab.setColumnWidth(7, 140);
  return tab;
}

/* A sheet made before there was a Place gets the column put in, moving nothing else out of its row. */
function addPlace(tab) {
  if (tab.getRange('D1').getDisplayValue() !== 'Note') return tab;
  tab.insertColumnAfter(3);
  tab.getRange('D1').setValues([['Place']]).setFontWeight('bold');
  tab.getRange('D2:D').setNumberFormat('@');
  tab.setColumnWidth(4, 200);
  return tab;
}

function notesTab(ss) {
  let tab = ss.getSheetByName(NOTES);
  if (tab) return tab;
  tab = newTab(ss, NOTES);
  tab.getRange('A1:B1').setValues([NOTE_HEAD]).setFontWeight('bold');
  tab.setFrozenRows(1);
  tab.getRange('A2:A').setNumberFormat('dd mmm yyyy');
  tab.getRange('B2:B').setNumberFormat('@');
  tab.setColumnWidth(2, 480);
  return tab;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/* A phone still running the app from before Place sends rows without it. */
function widen(r) {
  return Array.isArray(r) && r.length === HEAD.length - 1 ? r.slice(0, 3).concat('', r.slice(3)) : r;
}

/** A row is [date, Visit or Work, what, place, note, Yes or empty, id]. */
function good(r) {
  return Array.isArray(r) && r.length === HEAD.length && DAY.test(r[0]) && (r[1] === 'Visit' || r[1] === 'Work') &&
    String(r[2]).length >= 1 && String(r[2]).length <= 100 && String(r[3]).length <= 60 && String(r[4]).length <= 200 &&
    (r[5] === 'Yes' || r[5] === '') && /^[\w-]{1,40}$/.test(r[6]);
}

/** A day's note is [date, text]. Empty text removes it. */
function goodDay(d) {
  return Array.isArray(d) && d.length === 2 && DAY.test(d[0]) && typeof d[1] === 'string' && d[1].length <= 1000;
}

/* Typed text must never run as a formula. */
function safe(row) {
  return row.map((v) => (typeof v === 'string' && /^['=+\-@]/.test(v) ? "'" + v : v));
}

function plain(ss, row) {
  const zone = ss.getSpreadsheetTimeZone();
  return row.map((v) => (Object.prototype.toString.call(v) === '[object Date]' ? Utilities.formatDate(v, zone, 'yyyy-MM-dd') : v));
}

function append(tab, rows) {
  if (!rows.length) return;
  const start = tab.getLastRow() + 1;
  const short = start + rows.length - 1 - tab.getMaxRows();
  if (short > 0) tab.insertRowsAfter(tab.getMaxRows(), short);
  tab.getRange(start, 1, rows.length, rows[0].length).setValues(rows);
}

/* Changes rows where they are, adds new ones at the bottom, and deletes removed ones. */
function keep(tab, ss, rows, gone) {
  const drop = new Set(gone.map(String));
  const last = tab.getLastRow();
  const have = last > 1 ? tab.getRange(2, 1, last - 1, HEAD.length).getValues() : [];
  for (let i = have.length - 1; i >= 0; i--) {
    if (!drop.has(String(have[i][6]))) continue;
    tab.deleteRow(i + 2);
    have.splice(i, 1);
  }
  const at = new Map(have.map((r, i) => [String(r[6]), i]));
  const fresh = new Map();
  for (const row of rows) {
    const i = at.get(row[6]);
    if (i === undefined) fresh.set(row[6], safe(row));
    else if (plain(ss, have[i]).join('\u0001') !== row.join('\u0001')) tab.getRange(i + 2, 1, 1, HEAD.length).setValues([safe(row)]);
  }
  append(tab, [...fresh.values()]);
}

/* One row for each day that has a note. */
function keepDays(tab, ss, days) {
  if (!days.length) return;
  const want = new Map(days);
  const last = tab.getLastRow();
  const have = last > 1 ? tab.getRange(2, 1, last - 1, 2).getValues().map((r) => plain(ss, r)) : [];
  // From the bottom up, so that deleting a row does not move the ones still to be looked at.
  for (let i = have.length - 1; i >= 0; i--) {
    const date = String(have[i][0]);
    if (!want.has(date)) continue;
    const text = want.get(date);
    want.delete(date);
    if (!text) tab.deleteRow(i + 2);
    else if (String(have[i][1]) !== text) tab.getRange(i + 2, 2, 1, 1).setValues([safe([text])]);
  }
  append(tab, [...want].filter((d) => d[1]).sort().map(safe));
}

function readAll(tab, ss) {
  const last = tab.getLastRow();
  if (last < 2) return [];
  return tab.getRange(2, 1, last - 1, HEAD.length).getValues().filter((r) => r[6] !== '').map((r) => plain(ss, r));
}

function readDays(tab, ss) {
  const last = tab.getLastRow();
  if (last < 2) return [];
  return tab.getRange(2, 1, last - 1, 2).getValues().filter((r) => r[0] !== '' && r[1] !== '').map((r) => plain(ss, r));
}
