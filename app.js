/* The screens. One thing at a time, big buttons, and a word beside every picture. */
(function () {
  'use strict';
  const { MAX_DIGITS, inr, rupeeWords, MONTHS, WEEKDAYS, ymd, fromYmd, validDate, daysAgo, addDays, weekStart, dayName, WHO_MAX, NOTE_MAX, DAY_NOTE_MAX, cleanWho, cleanNote, keyOf, setDayNote, cleanDays, totals, newestFirst, byPerson, names, pickEntries, KEY, readBook, writeBook, newId, toRow, fromRows, toCsv, fromCsv, merge, mergeDays, APP_NAME, cleanName } = window.Core;

  const ICONS = {
    back: '<path d="m15 18-6-6 6-6"/>',
    next: '<path d="m9 18 6-6-6-6"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    del: '<path d="M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"/><path d="m12 9 6 6"/><path d="m18 9-6 6"/>',
    trash: '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    edit: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/>',
    cal: '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4"/><path d="m15.4 6.5-6.8 4"/>',
    upload: '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
    rupee: '<path d="M6 3h12"/><path d="M6 8h12"/><path d="m6 13 8.5 8"/><path d="M6 13h3a5 5 0 0 0 0-10"/>',
  };
  const icon = (name, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  /** Lets the style sheet shrink a long amount to fit on one line. */
  const fit = (n) => `style="--len:${Math.max(5, inr(n).length)}"`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const times = (n) => (n === 1 ? '1 collection' : `${n} collections`);

  const app = document.getElementById('app');
  const toastBox = document.getElementById('toast');
  /* Inside another page (a preview), sharing and downloading are blocked. */
  const framed = (() => { try { return window.self !== window.top; } catch { return true; } })();
  let storage = null;
  try { storage = window.localStorage; } catch {}
  let { book, canSave, damaged } = readBook(storage);
  const appName = () => book.name || APP_NAME;
  /** True while something is being typed: drawing again would close the keyboard. */
  const typing = () => ['code', 'appname', 'daynote', 'who', 'note'].includes(document.activeElement?.id);

  /* ---------- moving between screens. The phone's own Back button works too. ---------- */

  let stack = [{ name: 'home' }];
  let useHistory = true;
  let shownAt = 0;
  let drawnDay = '';
  let moving = false;
  /** What to do once the Home screen is reached again. */
  let afterHome = null;
  const top = () => stack[stack.length - 1];

  try { history.replaceState({ d: 0 }, ''); } catch { useHistory = false; }
  function open(screen) {
    stack.push(screen);
    if (useHistory) try { history.pushState({ d: stack.length - 1 }, ''); } catch { useHistory = false; }
    render();
  }
  function swap(screen) { stack[stack.length - 1] = screen; render(); }
  function arrived() {
    if (stack.length !== 1 || !afterHome) return;
    const then = afterHome;
    afterHome = null;
    then();
  }
  function backBy(n) {
    n = Math.min(n, stack.length - 1);
    if (!n) { render(); return arrived(); }
    if (useHistory) {
      moving = true;
      setTimeout(() => { moving = false; }, 800);
      return history.go(-n);
    }
    stack.length -= n;
    render();
    arrived();
  }
  const back = () => backBy(top().name === 'saved' ? stack.length - 1 : 1);
  const goHome = () => backBy(stack.length - 1);
  addEventListener('popstate', (e) => {
    moving = false;
    const depth = (e.state && e.state.d) || 0;
    if (depth >= stack.length) return history.go(-depth);
    const wasSaved = top().name === 'saved';
    stack.length = depth + 1;
    // Back from "Saved" goes all the way home, not into the finished steps.
    if (wasSaved && depth) return history.go(-depth);
    render();
    arrived();
  });

  /* ---------- keeping records ---------- */

  function commit(next, fromSheet) {
    const before = book;
    book = next;
    const ok = canSave && writeBook(storage, book);
    if (!fromSheet) link.note(before, book);
    return ok;
  }

  /* ---------- the family's Google Sheet ---------- */

  async function post(body, leaving) {
    const text = JSON.stringify(body);
    const res = await fetch('api/sheet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text, keepalive: leaving && text.length < 60000 });
    if (res.status === 401) signIn.forget();
    return res.json();
  }
  const link = window.createSheetLink({
    storage,
    post,
    rows: (ids) => (ids ? book.entries.filter((e) => ids.includes(e.id)) : book.entries).map(toRow),
    dayRows: (dates) => (dates || Object.keys(book.days)).map((date) => [date, book.days[date] || '']),
    onStatus: () => { if (top().name === 'help' && !typing()) render(true); },
  });

  /** True once this site has been given a sheet to write to. */
  let sheetReady = false;
  async function lookForSheet() {
    if (framed || sheetReady) return;
    try { sheetReady = !!(await (await fetch('api/sheet')).json()).ready; } catch {}
    if (sheetReady && top().name === 'help' && !document.getElementById('code') && !typing()) render(true);
  }

  const SHEET_ERRORS = { code: 'That code is not right. Look in the Connect tab of the sheet.', net: 'No internet. Please try again.', setup: 'The sheet is not set up yet.', signin: 'Please close the app, open it again and sign in with Google.' };

  async function connectSheet(button) {
    const input = document.getElementById('code');
    const say = (text) => { const el = document.getElementById('code-err'); if (el) el.textContent = text; };
    const code = input.value.trim();
    if (!code) return say('First type the code.');
    say('');
    button.disabled = true;
    button.textContent = 'Connecting…';
    input.blur();
    const result = await link.connect(code);
    if (result.error) {
      button.disabled = false;
      button.textContent = 'Connect';
      return say(SHEET_ERRORS[result.error] || 'The sheet did not answer. Please try again.');
    }
    const next = merge(book.entries, fromRows(result.rows));
    const notes = mergeDays(book.days, cleanDays(result.days));
    if (next.added || notes.added) commit({ ...book, entries: next.entries, days: notes.days }, true);
    toast(next.added ? `Connected. ${times(next.added)} brought from the sheet.` : 'Connected to the family sheet.');
    if (top().name === 'help') render(true);
  }

  function sheetCard() {
    const s = link.status();
    if (!s.connected && !sheetReady) return '';
    let inside;
    if (s.connected && !s.rejected) {
      inside = s.waiting
        ? `<p class="mut">${s.waiting === 1 ? '1 change is' : `${s.waiting} changes are`} waiting to be sent. This happens by itself when there is internet.</p>`
        : '<p class="mut">Connected. Every collection and note is also in the Google Sheet.</p>';
    } else {
      inside = `<p class="mut">${s.rejected ? 'The sheet no longer takes the old code. Type the new one.' : 'Family does this once: type the connect code from the Google Sheet.'}</p>
        <input class="field" id="code" aria-label="Connect code" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="20">
        <p class="err" id="code-err" role="alert"></p>
        <button type="button" class="btn" data-act="connect">Connect</button>`;
    }
    return `<section class="card"><h2>Family sheet</h2>${inside}</section>`;
  }

  const find = (id) => book.entries.find((e) => e.id === id);
  const without = (id) => ({ ...book, entries: book.entries.filter((e) => e.id !== id) });
  /** A draft's day is 'today', 'yesterday', or a date. */
  const dateOf = (day) => (day === 'today' ? daysAgo(0) : day === 'yesterday' ? daysAgo(1) : day);
  const dayOf = (date) => (date === daysAgo(0) ? 'today' : date === daysAgo(1) ? 'yesterday' : date);
  const newDraft = (day = 'today') => ({ digits: '', day, who: '', note: '' });

  function save(draft, who) {
    const old = draft.id ? find(draft.id) : null;
    const known = names(book.entries).find((n) => keyOf(n) === keyOf(who));
    const entry = { id: draft.id || newId(find), amount: Number(draft.digits), who: known || cleanWho(who), date: dateOf(draft.day), note: draft.note || '', at: old ? old.at : Date.now() };
    const entries = old ? book.entries.map((e) => (e.id === entry.id ? entry : e)) : [...book.entries, entry];
    const ok = commit({ ...book, entries });
    draft.id = entry.id;
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (navigator.vibrate) try { navigator.vibrate(40); } catch {}
    swap({ name: 'saved', id: entry.id, ok, changed: !!old, day: draft.day });
  }

  function toast(message) {
    const el = document.createElement('div');
    el.textContent = message;
    toastBox.replaceChildren(el);
    setTimeout(() => el.remove(), 4000);
  }

  /* ---------- pieces used on more than one screen ---------- */

  const head = (title, sub = '') => `
    <header class="top"><button type="button" class="btn back" data-act="back">${icon('back')}Back</button></header>
    <h1 tabindex="-1">${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}`;

  const warning = () => {
    if (!canSave) return '<p class="notice" role="alert">This phone is not saving your records. Please ask your family for help.</p>';
    if (damaged) return '<p class="notice" role="alert">Some old records could not be read. They are kept aside. Please ask your family for help.</p>';
    return '';
  };

  const TONES = ['sky', 'indigo', 'ice', 'steel'];
  const tone = (who) => TONES[Array.from(keyOf(who)).reduce((n, c) => n + c.codePointAt(0), 0) % TONES.length];
  /** A round mark with the first letter of the name. */
  const avatar = (who) => `<span class="dot ${tone(who)}" aria-hidden="true">${who ? esc(Array.from(who)[0].toUpperCase()) : icon('rupee', 22)}</span>`;

  const row = (e) => `<li><button type="button" class="rowbtn" data-act="detail" data-id="${esc(e.id)}">
      ${avatar(e.who)}
      <span class="mid">
        <span class="grow"><span class="t">${esc(e.who) || 'No name'}</span>${e.note ? `<span class="s">${esc(e.note)}</span>` : ''}</span>
        <span class="end num">${inr(e.amount)}</span>
      </span>
      <span class="go">${icon('next', 18)}</span>
    </button></li>`;
  const rows = (list) => `<ul class="rows">${newestFirst(list).map(row).join('')}</ul>`;

  const totalTile = (t) => `<div class="tile sky total"><span class="lbl">Collected<small>${times(t.count)}</small></span><span class="amt num">${inr(t.total)}</span></div>`;

  /** The box for a day's note. It saves as it is typed. */
  const noteBox = (date, lines) => `
    <textarea class="field area" id="daynote" data-date="${date}" rows="${lines}" maxlength="${DAY_NOTE_MAX}" aria-label="Note for the day" placeholder="Write anything about the day. For example: Ravi shop was closed, will pay tomorrow.">${esc(book.days[date] || '')}</textarea>`;

  /** A note already written, shown as a button that opens it. */
  const noteShown = (date) => `<button type="button" class="daytext" data-act="daynote" data-date="${date}" aria-label="Change the note for ${dayName(date)}">${icon('edit', 18)}<span>${esc(book.days[date])}</span></button>`;

  /** "28 Dec – 3 Jan" for the week that starts on `from`. */
  function weekRange(from) {
    const a = fromYmd(from);
    const b = fromYmd(addDays(from, 6));
    const dayMonth = (d) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
    const year = b.getFullYear() === new Date().getFullYear() ? '' : ` ${b.getFullYear()}`;
    return `${a.getMonth() === b.getMonth() ? a.getDate() : dayMonth(a)} – ${dayMonth(b)}${year}`;
  }

  /** The "from whom" choices. */
  function personPicker(chosen) {
    const people = new Map(names(book.entries).map((n) => [`n:${keyOf(n)}`, n]));
    if (book.entries.some((e) => !e.who)) people.set('n:', 'No name');
    const options = [...people].sort((a, b) => a[1].localeCompare(b[1]));
    return `<select class="field pick" id="person" aria-label="From whom"><option value="">Everyone</option>${options.map(([value, label]) => `<option value="${esc(value)}"${value === chosen ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
  }

  /** Names to press instead of typing. `typed` narrows them down. */
  function chips(draft, typed = '') {
    const wanted = keyOf(typed);
    return names(book.entries)
      .filter((n) => keyOf(n).includes(wanted))
      .slice(0, 12)
      .map((n) => `<button type="button" class="chip" data-act="pick" data-who="${esc(n)}" aria-pressed="${keyOf(n) === keyOf(draft.who)}">${avatar(n)}<span>${esc(n)}</span></button>`)
      .join('');
  }

  /* ---------- the screens ---------- */

  const SCREENS = {
    home() {
      const now = new Date();
      const today = ymd(now);
      const day = book.entries.filter((e) => e.date === today);
      const month = book.entries.filter((e) => e.date.startsWith(today.slice(0, 7)));
      const t = totals(day);
      const before = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastMonth = ymd(before).slice(0, 7);
      const last = book.entries.filter((e) => e.date.startsWith(lastMonth));
      const yesterdayDate = daysAgo(1);
      const yesterday = book.entries.filter((e) => e.date === yesterdayDate);
      return `
        <header class="top">
          <span class="brand">${esc(appName())}</span>
          <button type="button" class="btn sm" data-act="help">${icon('help', 20)}Help</button>
        </header>
        ${warning()}
        <h1 class="date" tabindex="-1">${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}</h1>
        <section class="hero" aria-label="Today and this month">
          <div class="hero-top">
            <p class="hero-label">Collected today</p>
            <span class="big hero-figure num" ${fit(t.total)}>${inr(t.total)}</span>
            <p class="hero-note">${t.count ? times(t.count) : 'No collection yet'}</p>
          </div>
          <div class="hero-sheet">
            <h2>${MONTHS[now.getMonth()]} so far</h2>
            ${totalTile(totals(month))}
            ${last.length ? `<button type="button" class="last" data-act="older" data-month="${lastMonth}">
              <span class="grow"><span class="t">${MONTHS[before.getMonth()]}</span><span class="s">Collected <b class="num">${inr(totals(last).total)}</b></span></span>${icon('next', 20)}
            </button>` : ''}
          </div>
        </section>
        <section class="card notecard">
          <div class="card-head"><h2>Note for today</h2><span class="mut small" id="daynote-state" aria-live="polite">Saves by itself</span></div>
          ${noteBox(today, 3)}
        </section>
        <section class="card${day.length ? '' : ' today-none'}">
          <h2>Today</h2>
          ${day.length ? `${rows(day)}<p class="mut hint">Press a line to change or remove it.</p>` : '<p class="mut">Nothing collected yet. Press the blue button below.</p>'}
        </section>
        ${yesterday.length || book.days[yesterdayDate] ? `<section class="card"><div class="card-head"><h2>Yesterday</h2>${yesterday.length ? `<span class="mut">${inr(totals(yesterday).total)}</span>` : ''}</div>${book.days[yesterdayDate] ? noteShown(yesterdayDate) : ''}${yesterday.length ? rows(yesterday) : ''}</section>` : ''}
        <button type="button" class="btn wide" data-act="older">${icon('cal', 22)}See today, week and month</button>
        <div class="dock">
          <button type="button" class="act add" data-act="start">${icon('plus', 24)}<span>Add collection</span></button>
        </div>`;
    },

    amount({ draft }) {
      const earlier = draft.day !== 'today' && draft.day !== 'yesterday';
      const chip = (day, label) => `<button type="button" data-act="day" data-day="${day}" aria-pressed="${day === 'other' ? earlier : draft.day === day}">${label}</button>`;
      return `
        ${head('Amount collected')}
        <output class="amount-big num" id="amount" aria-live="polite"></output>
        <p class="words mut" id="words"></p>
        <div class="seg wide" role="group" aria-label="Which day">
          ${chip('today', 'Today')}${chip('yesterday', 'Yesterday')}${chip('other', earlier ? dayName(draft.day) : 'Other day')}
        </div>
        <input type="date" id="date" class="field" aria-label="Pick the day" max="${daysAgo(0)}" value="${earlier ? draft.day : ''}"${earlier ? '' : ' hidden'}>
        <div class="pad">
          ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'].map((k) => `<button type="button" data-act="key" data-key="${k}"${k === 'del' ? ' aria-label="Rub out last number"' : ''}>${k === 'del' ? icon('del', 30) : k}</button>`).join('')}
        </div>
        <p class="err" id="err" role="alert"></p>
        <button type="button" class="btn accent big-btn" data-act="amount-done">Next${icon('next', 22)}</button>`;
    },

    who({ draft }) {
      const known = names(book.entries).length;
      return `
        ${head('Who gave it?', `<b class="num">${inr(Number(draft.digits))}</b> · ${dayName(dateOf(draft.day))}. ${known ? 'Press a name, or type a new one.' : 'Type the name.'}`)}
        <div class="chips" id="chips">${chips(draft)}</div>
        <input class="field" id="who" maxlength="${WHO_MAX}" aria-label="Name" placeholder="${known ? 'Type a new name' : 'Name of person or shop'}" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${esc(draft.who)}">
        <p class="err" id="err" role="alert"></p>
        <button type="button" class="btn accent big-btn" data-act="save-who">${icon('check', 22)}Save</button>
        <button type="button" class="link" data-act="no-name">Save without a name</button>`;
    },

    saved({ id, ok, changed }) {
      const e = find(id);
      if (!e) return SCREENS.home();
      return `
        <div class="done">
          <span class="done-mark${ok ? '' : ' bad'}">${icon(ok ? 'check' : 'help', 56)}</span>
          <h1 tabindex="-1">${ok ? (changed ? 'Changed' : 'Saved') : 'Not saved on this phone'}</h1>
          <p class="said"><b class="num">${inr(e.amount)}</b>${e.who ? ` from ${esc(e.who)}` : ''}<br>${dayName(e.date)}</p>
          ${ok ? '' : '<p class="notice" role="alert">It will be lost when you close this. Please ask your family for help.</p>'}
          ${e.note ? `<input class="field" id="note" maxlength="${NOTE_MAX}" aria-label="A few words" value="${esc(e.note)}">` : `<button type="button" class="link" data-act="add-note">${icon('edit', 20)}Write a few words (if you want)</button><input class="field" id="note" maxlength="${NOTE_MAX}" aria-label="A few words" placeholder="For example: half paid" hidden>`}
          ${changed
            ? '<button type="button" class="btn pri big-btn" data-act="home">OK</button>'
            : `<button type="button" class="btn accent big-btn" data-act="add-next">${icon('plus', 22)}Add next one</button>
               <button type="button" class="btn pri big-btn" data-act="home">Done</button>
               <button type="button" class="link danger" data-act="undo">Mistake? Remove it</button>`}
        </div>`;
    },

    detail({ id }) {
      const e = find(id);
      if (!e) return SCREENS.home();
      return `
        ${head('Collection')}
        <section class="card one">
          ${avatar(e.who)}
          <span class="big num" ${fit(e.amount)}>${inr(e.amount)}</span>
          <p class="said">${esc(e.who) || 'No name'}<br>${dayName(e.date)}</p>
          ${e.note ? `<p class="mut">${esc(e.note)}</p>` : ''}
        </section>
        <button type="button" class="btn big-btn" data-act="change">${icon('edit', 22)}Change it</button>
        <button type="button" class="btn danger big-btn" data-act="ask-remove">${icon('trash', 22)}Remove it</button>`;
    },

    remove({ id }) {
      const e = find(id);
      if (!e) return SCREENS.home();
      return `
        ${head('Remove this?')}
        <section class="card one">
          <span class="big num" ${fit(e.amount)}>${inr(e.amount)}</span>
          <p class="said">${esc(e.who) || 'No name'}<br>${dayName(e.date)}</p>
        </section>
        <button type="button" class="btn pri big-btn" data-act="back">No, keep it</button>
        <button type="button" class="btn danger big-btn" data-act="remove">Yes, remove it</button>`;
    },

    daynote({ date }) {
      return `
        ${head('Note for the day', '<span id="note-day"></span>')}
        <input type="date" id="notedate" class="field" aria-label="Pick the day" max="${daysAgo(0)}" value="${date}">
        <section class="card notecard">
          ${noteBox(date, 8)}
          <span class="mut small" id="daynote-state" aria-live="polite">Saves by itself</span>
        </section>
        <button type="button" class="btn pri big-btn" data-act="back">OK</button>`;
    },

    older(screen) {
      const today = daysAgo(0);
      const now = today.slice(0, 7);
      const thisWeek = weekStart(today);
      const noteDates = Object.keys(book.days);
      const oldest = [...book.entries.map((e) => e.date), ...noteDates].reduce((m, d) => (d < m ? d : m), today);
      const span = (screen.span ||= screen.month ? 'month' : 'day');
      const month = (screen.month ||= now);
      const week = (screen.week ||= thisWeek);
      const person = screen.person || '';
      const period = span === 'day' ? { from: today, to: today } : span === 'week' ? { from: week, to: addDays(week, 6) } : span === 'month' ? { from: `${month}-01`, to: `${month}-31` } : { from: '', to: '9999-12-31' };
      const list = pickEntries(book.entries, { ...period, person });

      const arrow = (by, label, show, ico) => `<button type="button" class="round" data-act="step" data-by="${by}" aria-label="${label}"${show ? '' : ' style="visibility:hidden"'}>${icon(ico, 28)}</button>`;
      const monthName = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
      const weekName = week === thisWeek ? 'This week' : week === addDays(thisWeek, -7) ? 'Last week' : '';
      const stepper = span === 'week'
        ? `<div class="months">${arrow(-1, 'Week before', week > weekStart(oldest), 'back')}<h2>${weekName || weekRange(week)}${weekName ? `<small>${weekRange(week)}</small>` : ''}</h2>${arrow(1, 'Week after', week < thisWeek, 'next')}</div>`
        : span === 'month'
          ? `<div class="months">${arrow(-1, 'Month before', month > oldest.slice(0, 7), 'back')}<h2>${monthName}</h2>${arrow(1, 'Month after', month < now, 'next')}</div>`
          : '';
      const choice = (value, label) => `<button type="button" data-act="span" data-value="${value}" aria-pressed="${value === span}">${label}</button>`;

      const when = span === 'day' ? 'today' : span === 'month' ? `in ${monthName}` : span === 'all' ? 'yet' : week === thisWeek ? 'this week' : 'in that week';
      const people = person ? [] : byPerson(list);
      const days = new Map();
      for (const e of newestFirst(list)) days.set(e.date, [...(days.get(e.date) || []), e]);
      // A day with only a note is shown too, unless one person is being looked at.
      const dates = new Set(days.keys());
      if (!person) for (const d of noteDates) if (d >= period.from && d <= period.to) dates.add(d);
      return `
        ${head('Your records')}
        <div class="seg wide" role="group" aria-label="How long">
          ${choice('day', 'Today')}${choice('week', 'Week')}${choice('month', 'Month')}${choice('all', 'All')}
        </div>
        ${stepper}
        ${book.entries.length ? personPicker(person) : ''}
        ${list.length ? totalTile(totals(list)) : `<p class="empty">Nothing collected ${when}.</p>${person ? '<button type="button" class="btn wide" data-act="clear">Show everyone</button>' : ''}`}
        ${people.length ? `<section class="card"><h2>Who paid</h2><ul class="went">${people.map((p) => `<li><button type="button" class="went-row" data-act="person" data-key="${esc(p.key)}">${avatar(p.who)}<span class="grow"><span class="line"><span>${esc(p.who) || 'No name'}</span><span class="num">${inr(p.total)}</span></span><span class="meter"><i style="width:${Math.max(3, (p.total / people[0].total) * 100)}%"></i></span></span></button></li>`).join('')}</ul></section>` : ''}
        ${[...dates].sort().reverse().map((date) => {
          const items = days.get(date) || [];
          const note = person ? '' : book.days[date] ? noteShown(date) : `<button type="button" class="link add-note" data-act="daynote" data-date="${date}">${icon('edit', 18)}Add a note for this day</button>`;
          return `<section class="card"><div class="card-head"><h2>${dayName(date)}</h2>${items.length ? `<span class="mut">${inr(totals(items).total)}</span>` : ''}</div>${note}${items.length ? rows(items) : ''}</section>`;
        }).join('')}
        ${person ? '' : `<button type="button" class="btn wide" data-act="daynote" data-date="${today}">${icon('edit', 20)}Write a note for any day</button>`}`;
    },

    help() {
      const copied = book.copiedAt ? dayName(ymd(new Date(book.copiedAt))) : 'never';
      const empty = !book.entries.length && !Object.keys(book.days).length;
      return `
        ${head('How to use')}
        <section class="card">
          <ol class="steps">
            <li>Got money? Press the blue <b>Add collection</b> button.</li>
            <li>Press the numbers. Then press <b>Next</b>.</li>
            <li>Press the name, or type a new one. It is saved.</li>
            <li>Anything to remember about the day? Write it in <b>Note for today</b>. It saves by itself.</li>
          </ol>
          <p class="mut">Made a mistake? Press that line, then change it or remove it.</p>
          <p class="mut">To see a week, a month or one person, press <b>See today, week and month</b>.</p>
        </section>
        <section class="card">
          <h2>Letter size</h2>
          <div class="seg wide" role="group" aria-label="Letter size">
            <button type="button" data-act="size" data-size="small" aria-pressed="${book.small}">Small</button>
            <button type="button" data-act="size" data-size="normal" aria-pressed="${!book.small && !book.big}">Normal</button>
            <button type="button" data-act="size" data-size="big" aria-pressed="${book.big}">Bigger</button>
          </div>
        </section>
        <section class="card">
          <h2>App name</h2>
          <input class="field" id="appname" maxlength="24" aria-label="App name" autocomplete="off" enterkeyhint="done" value="${esc(appName())}">
          <button type="button" class="btn" data-act="rename">Save name</button>
        </section>
        <section class="card">
          <h2>PIN</h2>
          <p class="mut">The app asks for your 4-number PIN when you open it, and again each time you come back to it.</p>
          <button type="button" class="btn" data-act="pin">Change PIN</button>
        </section>
        ${sheetCard()}
        <section class="card">
          <h2>For family</h2>
          <p class="mut">${link.status().connected ? 'The records are on this phone and in the family sheet. A copy file is an extra.' : 'The records are kept only on this phone. Send a copy to someone every week, so nothing is lost.'}</p>
          ${framed ? '<p class="mut">Sending a copy works after the app is on the phone, not in this preview.</p>' : `<button type="button" class="btn" data-act="send"${empty ? ' disabled' : ''}>${icon('share', 20)}Send a copy</button>
          <p class="mut small">Last copy: ${copied}</p>`}
          <label class="btn">${icon('upload', 20)}Bring back a copy<input type="file" id="file" class="sr" accept=".csv,text/csv,text/comma-separated-values,application/vnd.ms-excel"></label>
        </section>`;
    },
  };

  /* ---------- drawing ---------- */

  function render(keepPlace) {
    const screen = top();
    document.title = appName();
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', book.name || 'My Collection');
    const y = scrollY;
    drawnDay = daysAgo(0);
    document.documentElement.classList.toggle('bigger', book.big);
    document.documentElement.classList.toggle('smaller', book.small);
    app.className = `app s-${screen.name}${keepPlace ? ' still' : ''}`;
    app.innerHTML = SCREENS[screen.name](screen);
    scrollTo(0, keepPlace ? y : 0);
    if (screen.name === 'amount') showAmount();
    if (screen.name === 'daynote') showNoteDay();
    if (!keepPlace) {
      shownAt = Date.now();
      const title = app.querySelector('h1');
      if (title) title.focus({ preventScroll: true });
    }
  }

  function showAmount() {
    const n = Number(top().draft.digits || 0);
    const shown = document.getElementById('amount');
    shown.textContent = inr(n);
    shown.style.setProperty('--len', Math.max(5, inr(n).length));
    document.getElementById('words').textContent = rupeeWords(n);
    document.getElementById('err').textContent = '';
  }

  /** Shows which day is chosen, without drawing the screen again: that would close the phone's date picker. */
  function markDay() {
    const { draft } = top();
    const earlier = draft.day !== 'today' && draft.day !== 'yesterday';
    for (const b of app.querySelectorAll('[data-act="day"]')) {
      const other = b.dataset.day === 'other';
      b.setAttribute('aria-pressed', String(other ? earlier : draft.day === b.dataset.day));
      if (other) b.textContent = earlier ? dayName(draft.day) : 'Other day';
    }
  }

  /** The same for the day whose note is open. */
  function showNoteDay() {
    const { date } = top();
    const box = document.getElementById('daynote');
    box.dataset.date = date;
    box.value = book.days[date] || '';
    const t = totals(book.entries.filter((e) => e.date === date));
    document.getElementById('note-day').textContent = `${dayName(date)}${t.count ? ` · ${inr(t.total)} collected` : ''}`;
  }

  function press(key) {
    const draft = top().draft;
    if (key === 'del') draft.digits = draft.digits.slice(0, -1);
    else draft.digits = (draft.digits + key).replace(/^0+/, '').slice(0, MAX_DIGITS);
    showAmount();
  }

  /* ---------- what each button does ---------- */

  const ACTIONS = {
    back,
    home: goHome,
    help: () => { open({ name: 'help' }); lookForSheet(); },
    connect: connectSheet,
    older: (b) => open({ name: 'older', month: b.dataset.month }),
    daynote: (b) => open({ name: 'daynote', date: b.dataset.date }),
    start: () => open({ name: 'amount', draft: newDraft() }),
    'add-next': () => {
      const { day } = top();
      afterHome = () => open({ name: 'amount', draft: newDraft(day) });
      goHome();
    },
    key: (b) => press(b.dataset.key),
    day: (b) => {
      const draft = top().draft;
      const input = document.getElementById('date');
      if (b.dataset.day === 'other') {
        input.hidden = false;
        try { input.showPicker(); } catch { input.focus(); }
        return;
      }
      draft.day = b.dataset.day;
      render(true);
    },
    'amount-done': () => {
      const { draft } = top();
      if (!Number(draft.digits)) return void (document.getElementById('err').textContent = 'First press the numbers.');
      open({ name: 'who', draft });
    },
    pick: (b) => save(top().draft, b.dataset.who),
    'save-who': () => {
      const who = cleanWho(document.getElementById('who').value);
      if (!who) return void (document.getElementById('err').textContent = 'Type the name, or press “Save without a name”.');
      save(top().draft, who);
    },
    'no-name': () => save(top().draft, ''),
    'add-note': (b) => {
      const input = document.getElementById('note');
      b.hidden = true;
      input.hidden = false;
      input.focus();
    },
    undo: () => {
      commit(without(top().id));
      goHome();
      toast('Removed.');
    },
    detail: (b) => open({ name: 'detail', id: b.dataset.id }),
    change: () => {
      const e = find(top().id);
      open({ name: 'amount', draft: { id: e.id, digits: String(e.amount), day: dayOf(e.date), who: e.who, note: e.note } });
    },
    'ask-remove': () => open({ name: 'remove', id: top().id }),
    remove: () => {
      commit(without(top().id));
      backBy(2);
      toast('Removed.');
    },
    span: (b) => {
      top().span = b.dataset.value;
      render(true);
    },
    step: (b) => {
      const screen = top();
      if (screen.span === 'week') screen.week = addDays(screen.week, 7 * Number(b.dataset.by));
      else {
        const d = fromYmd(`${screen.month}-01`);
        d.setMonth(d.getMonth() + Number(b.dataset.by));
        screen.month = ymd(d).slice(0, 7);
      }
      render(true);
    },
    person: (b) => {
      top().person = `n:${b.dataset.key}`;
      render(true);
    },
    clear: () => {
      top().person = '';
      render(true);
    },
    size: (b) => {
      commit({ ...book, big: b.dataset.size === 'big', small: b.dataset.size === 'small' });
      render(true);
    },
    rename: () => {
      const input = document.getElementById('appname');
      const name = cleanName(input.value);
      const ok = commit({ ...book, name: name === APP_NAME ? '' : name });
      input.blur();
      render(true);
      toast(ok ? `The name is now ${appName()}.` : 'This phone could not save the name.');
    },
    send: sendCopy,
    pin: () => lock.change(),
  };

  async function sendCopy() {
    const name = `my-daily-collection-${daysAgo(0)}.csv`;
    const file = new File([toCsv(book)], name, { type: 'text/csv' });
    const done = () => {
      commit({ ...book, copiedAt: Date.now() });
      if (top().name === 'help') render(true);
    };
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: appName() });
        return done();
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    done();
    toast('Copy saved in Downloads.');
  }

  app.addEventListener('click', (e) => {
    const button = e.target.closest('[data-act]');
    if (!button || moving) return;
    const act = button.dataset.act;
    // A second tap from a double tap must not land on the next screen's button. Number keys are exempt.
    if (act !== 'key' && Date.now() - shownAt < 350) return;
    ACTIONS[act](button);
  });

  app.addEventListener('input', (e) => {
    const input = e.target;
    if (input.id === 'note') {
      const id = top().id;
      commit({ ...book, entries: book.entries.map((x) => (x.id === id ? { ...x, note: cleanNote(input.value) } : x)) });
    }
    if (input.id === 'daynote') {
      const ok = commit({ ...book, days: setDayNote(book.days, input.dataset.date, input.value) });
      document.getElementById('daynote-state').textContent = ok ? 'Saved' : 'Not saved on this phone';
    }
    if (input.id === 'who') {
      const { draft } = top();
      document.getElementById('chips').innerHTML = chips(draft, input.value);
      document.getElementById('err').textContent = '';
    }
  });

  app.addEventListener('change', async (e) => {
    const input = e.target;
    if (input.id === 'person') {
      top().person = input.value;
      return render(true);
    }
    if (input.id === 'notedate') {
      if (!validDate(input.value) || input.value > daysAgo(0)) return;
      top().date = input.value;
      return showNoteDay();
    }
    if (input.id === 'date') {
      const day = input.value;
      if (!validDate(day)) return;
      const err = document.getElementById('err');
      if (day > daysAgo(0)) {
        input.value = '';
        err.textContent = 'That day has not come yet.';
        return;
      }
      err.textContent = '';
      top().draft.day = dayOf(day);
      markDay();
    }
    if (input.id === 'file' && input.files[0]) {
      try {
        const found = fromCsv(await input.files[0].text());
        const next = merge(book.entries, found.entries);
        const notes = mergeDays(book.days, found.days);
        if (!commit({ ...book, entries: next.entries, days: notes.days })) throw new Error('This phone could not save the copy.');
        toast(`${times(next.added)} and ${notes.added === 1 ? '1 day note' : `${notes.added} day notes`} brought back.${found.skipped ? ` ${found.skipped} could not be read.` : ''}`);
        render(true);
      } catch (err) {
        toast(err.message);
      }
      input.value = '';
    }
  });

  addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'code') return app.querySelector('[data-act="connect"]').click();
    if (e.key === 'Enter' && e.target.id === 'appname') return app.querySelector('[data-act="rename"]').click();
    if (e.key === 'Enter' && e.target.id === 'who' && !e.isComposing) return app.querySelector('[data-act="save-who"]').click();
    if (lock.locked || e.ctrlKey || e.metaKey || e.altKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'Escape') return back();
    if (top().name !== 'amount') return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
  });

  // A new day, or another tab saved: draw again.
  const refresh = () => { if (['home', 'older'].includes(top().name) && !typing()) render(true); };
  document.addEventListener('visibilitychange', () => {
    link.send(document.hidden);
    if (!document.hidden) {
      refresh();
      signIn.check();
    }
  });
  addEventListener('online', () => link.send());
  setInterval(() => {
    link.send();
    if (drawnDay !== daysAgo(0)) refresh();
  }, 60000);
  addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    ({ book, canSave, damaged } = readBook(storage));
    refresh();
  });

  /** For a forgotten PIN: the records go too, or the lock would mean nothing. */
  function eraseAll() {
    try {
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);
        if (key && key.startsWith(KEY)) storage.removeItem(key);
      }
    } catch {}
    link.forget();
    ({ book, canSave, damaged } = readBook(storage));
    goHome();
  }

  const lock = window.createLock({ box: document.getElementById('gate'), storage, icon, onOpen: () => render(), onChanged: () => toast('PIN changed.'), onErase: eraseAll });
  const signIn = window.createSignIn({ box: document.getElementById('gate'), storage, mark: window.createLock.mark });
  render();
  if (signIn.needed()) signIn.show();
  else {
    lock.start();
    signIn.check();
  }
  link.send();
  lookForSheet();

  // Opens without internet once it has been opened once.
  if ('serviceWorker' in navigator && !framed && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
