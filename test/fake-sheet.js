/* A small stand-in for Google's sheet, so google-sheet/Code.gs can run here. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fakeSheet() {
  const tabs = [];
  const zone = 'Asia/Calcutta';

  const column = (letters) => letters.charCodeAt(0) - 64;
  function makeTab(name) {
    const cells = [];
    let max = 1000;
    const at = (r, c) => (cells[r - 1] && cells[r - 1][c - 1] !== undefined ? cells[r - 1][c - 1] : '');
    /* As the real thing does: a leading ' marks text, and a typed date in column A becomes a date. */
    const stored = (v, c) => {
      if (typeof v !== 'string') return v;
      if (v.startsWith("'")) return v.slice(1);
      if (v.startsWith('=')) return '#FORMULA!';
      return c === 1 && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00+05:30`) : v;
    };
    const tab = {
      cells,
      getName: () => name,
      setName(next) { name = next; return tab; },
      getLastRow() {
        for (let r = cells.length; r > 0; r--) if (cells[r - 1] && cells[r - 1].some((v) => v !== undefined && v !== '')) return r;
        return 0;
      },
      getMaxRows: () => max,
      insertRowsAfter(_row, n) { max += n; },
      setFrozenRows() {},
      setColumnWidth() {},
      deleteRow(r) { cells.splice(r - 1, 1); max--; },
      insertColumnAfter(c) { cells.forEach((line) => line.splice(c, 0, '')); },
      getRange(a, b, rows = 1, cols = 1) {
        let r = a;
        let c = b;
        if (typeof a === 'string') {
          const m = /^([A-G])(\d+)(?::([A-G])(\d*))?$/.exec(a);
          r = Number(m[2]);
          c = column(m[1]);
          cols = m[3] ? column(m[3]) - c + 1 : 1;
          rows = m[3] ? (m[4] ? Number(m[4]) - r + 1 : max - r + 1) : 1;
        }
        if (r + rows - 1 > max) throw new Error('out of the sheet');
        const range = {
          getValues: () => Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => at(r + i, c + j))),
          getDisplayValue: () => String(at(r, c)),
          setValues(values) {
            if (values.length !== rows || values.some((v) => v.length !== cols)) throw new Error('wrong size');
            values.forEach((line, i) => line.forEach((v, j) => { (cells[r + i - 1] ||= [])[c + j - 1] = stored(v, c + j); }));
            return range;
          },
          setNumberFormat: () => range,
          setFontWeight: () => range,
        };
        return range;
      },
    };
    tabs.push(tab);
    return tab;
  }

  makeTab('Sheet1');
  const ss = {
    getSheetByName: (n) => tabs.find((t) => t.getName() === n) || null,
    insertSheet: makeTab,
    getSpreadsheetTimeZone: () => zone,
  };
  const context = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
    Utilities: {
      getUuid: () => require('node:crypto').randomUUID(),
      formatDate: (d, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d),
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'google-sheet', 'Code.gs'), 'utf8'), context);
  context.setup();

  return {
    setup: () => context.setup(),
    code: () => ss.getSheetByName('Connect').getRange('B1').getDisplayValue(),
    post: (body) => JSON.parse(context.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text),
    tab: (name) => ss.getSheetByName(name),
    /** The records as the family sees them, without the heading. */
    rows: () => ss.getSheetByName('Plan').cells.slice(1).filter(Boolean),
    notes: () => ss.getSheetByName('Day Notes').cells.slice(1).filter(Boolean),
  };
}

module.exports = fakeSheet;
