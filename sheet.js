/*
 * Keeps the family's Google Sheet up to date. The phone stays the main book: each change is noted here
 * and sent when there is internet. A phone with nothing on it sends nothing, so it cannot empty the sheet.
 */
(function (root) {
  'use strict';
  const KEY = 'collection-sheet';
  /** A quiet moment before sending, so a note being typed is sent once. */
  const QUIET = 2000;

  /**
   * `rows(ids)` gives the plan's lines as sheet rows (all of them without ids).
   * `dayRows(dates)` gives [date, note] pairs, with '' for a note that was removed (all notes without dates).
   */
  function createSheetLink({ storage, post, rows, dayRows, onStatus }) {
    let memory = null;
    let busy = false;
    let timer = 0;

    const read = () => {
      if (!storage) return memory && JSON.parse(memory);
      try { const s = JSON.parse(storage.getItem(KEY)); return s && s.code ? s : null; } catch { return null; }
    };
    const write = (state) => {
      memory = JSON.stringify(state);
      try { storage.setItem(KEY, memory); } catch {}
      onStatus();
    };
    const count = (s) => Object.keys(s.save).length + Object.keys(s.remove).length + Object.keys(s.days).length;
    const soon = () => { clearTimeout(timer); timer = setTimeout(send, QUIET); };
    const differs = (a, b) => ['date', 'kind', 'title', 'place', 'note', 'done'].some((f) => a[f] !== b[f]);

    /** Notes what changed between two books. */
    function note(before, after) {
      const s = read();
      if (!s) return;
      const old = new Map(before.items.map((e) => [e.id, e]));
      let changed = false;
      for (const e of after.items) {
        const was = old.get(e.id);
        old.delete(e.id);
        if (was && !differs(was, e)) continue;
        s.save[e.id] = ++s.n;
        delete s.remove[e.id];
        changed = true;
      }
      for (const id of old.keys()) {
        s.remove[id] = ++s.n;
        delete s.save[id];
        changed = true;
      }
      for (const date of new Set([...Object.keys(before.days), ...Object.keys(after.days)])) {
        if (before.days[date] === after.days[date]) continue;
        s.days[date] = ++s.n;
        changed = true;
      }
      if (!changed) return;
      write(s);
      soon();
    }

    async function send(leaving) {
      clearTimeout(timer);
      const s = read();
      if (!s || s.rejected || busy || !count(s)) return;
      busy = true;
      let answer = null;
      try {
        answer = await post({ code: s.code, save: rows(Object.keys(s.save)), remove: Object.keys(s.remove), days: dayRows(Object.keys(s.days)) }, leaving === true);
      } catch {}
      busy = false;
      const now = read();
      if (!now || now.code !== s.code) return;
      if (answer && answer.ok) {
        // Only what has not changed again while it was on its way.
        for (const list of ['save', 'remove', 'days']) for (const [id, n] of Object.entries(s[list])) if (now[list][id] === n) delete now[list][id];
        write(now);
        if (count(now)) soon();
      } else if (answer && answer.error === 'code') {
        now.rejected = true;
        write(now);
      }
    }

    /** Sends everything on the phone and fetches everything in the sheet. */
    async function connect(code) {
      const old = read();
      let answer;
      try {
        // Notes removed while the old code was refused must be removed in the sheet too.
        const days = new Map([...(old ? dayRows(Object.keys(old.days)) : []), ...dayRows()]);
        answer = await post({ code, save: rows(), remove: old ? Object.keys(old.remove) : [], days: [...days], all: true });
      } catch {
        return { error: 'net' };
      }
      if (!answer || !answer.ok) return { error: (answer && answer.error) || 'sheet' };
      write({ code, save: {}, remove: {}, days: {}, n: 0 });
      return { rows: answer.entries || [], days: answer.days || [] };
    }

    function forget() {
      clearTimeout(timer);
      memory = null;
      try { storage.removeItem(KEY); } catch {}
    }

    function status() {
      const s = read();
      return s ? { connected: true, rejected: !!s.rejected, waiting: count(s) } : { connected: false, rejected: false, waiting: 0 };
    }

    return { note, send, connect, forget, status };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = createSheetLink;
  else root.createSheetLink = createSheetLink;
})(this);
