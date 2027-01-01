/* The screens. One thing at a time, big buttons, and a word beside every picture. */
(function () {
  'use strict';
  const { MONTHS, WEEKDAYS, ymd, fromYmd, validDate, daysAgo, addDays, longDay, dayName, TITLE_MAX, PLACE_MAX, NOTE_MAX, DAY_NOTE_MAX, cleanTitle, cleanPlace, cleanNote, keyOf, setDayNote, cleanDays, forDay, leftOver, coming, names, lastPlace, KEY, readBook, writeBook, newId, toRow, fromRows, toCsv, fromCsv, merge, mergeDays, APP_NAME, cleanName } = window.Core;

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
    visit: '<path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    work: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  };
  const icon = (name, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /** The words for each kind of line. */
  const KINDS = {
    visit: { card: 'To visit', add: 'Add visit', ask: 'Whom to visit?', one: 'Visit', none: 'Nobody to visit yet.', field: 'Name of person or shop', example: 'For example: collect the papers', missing: 'First type the name.' },
    work: { card: 'Work to do', add: 'Add work', ask: 'What work?', one: 'Work', none: 'No work written yet.', field: 'For example: pay the current bill', example: 'For example: before 5 o’clock', missing: 'First type the work.' },
  };
  const counted = (visit, work) => [visit ? `${visit} to visit` : '', work ? `${work} work` : ''].filter(Boolean).join(' · ');

  const app = document.getElementById('app');
  const toastBox = document.getElementById('toast');
  /* Inside another page (a preview), sharing and downloading are blocked. */
  const framed = (() => { try { return window.self !== window.top; } catch { return true; } })();
  let storage = null;
  try { storage = window.localStorage; } catch {}
  let { book, canSave, damaged } = readBook(storage);
  const appName = () => book.name || APP_NAME;
  /** True while something is being typed: drawing again would close the keyboard. */
  const typing = () => ['code', 'appname', 'daynote', 'title', 'place', 'itemnote'].includes(document.activeElement?.id);

  /* ---------- moving between screens. The phone's own Back button works too. ---------- */

  let stack = [{ name: 'home' }];
  let useHistory = true;
  let shownAt = 0;
  let drawnDay = '';
  let moving = false;
  const top = () => stack[stack.length - 1];

  try { history.replaceState({ d: 0 }, ''); } catch { useHistory = false; }
  function open(screen) {
    stack.push(screen);
    if (useHistory) try { history.pushState({ d: stack.length - 1 }, ''); } catch { useHistory = false; }
    render();
  }
  function backBy(n) {
    n = Math.min(n, stack.length - 1);
    if (!n) return render();
    if (useHistory) {
      moving = true;
      setTimeout(() => { moving = false; }, 800);
      return history.go(-n);
    }
    stack.length -= n;
    render();
  }
  const back = () => backBy(1);
  const goHome = () => backBy(stack.length - 1);
  addEventListener('popstate', (e) => {
    moving = false;
    const depth = (e.state && e.state.d) || 0;
    if (depth >= stack.length) return history.go(-depth);
    stack.length = depth + 1;
    render();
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
    rows: (ids) => (ids ? book.items.filter((i) => ids.includes(i.id)) : book.items).map(toRow),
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
    const next = merge(book.items, fromRows(result.rows));
    const notes = mergeDays(book.days, cleanDays(result.days));
    if (next.added || notes.added) commit({ ...book, items: next.items, days: notes.days }, true);
    toast(next.added ? `Connected. ${next.added} lines brought from the sheet.` : 'Connected to the family sheet.');
    if (top().name === 'help') render(true);
  }

  function sheetCard() {
    const s = link.status();
    if (!s.connected && !sheetReady) return '';
    let inside;
    if (s.connected && !s.rejected) {
      inside = s.waiting
        ? `<p class="mut">${s.waiting === 1 ? '1 change is' : `${s.waiting} changes are`} waiting to be sent. This happens by itself when there is internet.</p>`
        : '<p class="mut">Connected. The plan and the notes are also in the Google Sheet.</p>';
    } else {
      inside = `<p class="mut">${s.rejected ? 'The sheet no longer takes the old code. Type the new one.' : 'Family does this once: type the connect code from the Google Sheet.'}</p>
        <input class="field" id="code" aria-label="Connect code" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="20">
        <p class="err" id="code-err" role="alert"></p>
        <button type="button" class="btn" data-act="connect">Connect</button>`;
    }
    return `<section class="card"><h2>Family sheet</h2>${inside}</section>`;
  }

  /* ---------- changing the plan ---------- */

  const find = (id) => book.items.find((i) => i.id === id);
  const change = (id, more) => commit({ ...book, items: book.items.map((i) => (i.id === id ? { ...i, ...more } : i)) });
  const remove = (id) => commit({ ...book, items: book.items.filter((i) => i.id !== id) });
  const newDraft = (kind, date) => ({ kind, date, title: '', place: '', note: '' });

  /** Keeps what is on the form. Says why not, and returns false, if there is nothing to keep. */
  function save(draft) {
    const title = cleanTitle(draft.title);
    if (!title) {
      document.getElementById('err').textContent = KINDS[draft.kind].missing;
      return false;
    }
    const old = draft.id ? find(draft.id) : null;
    const item = { id: draft.id || newId(find), kind: draft.kind, date: draft.date, title, place: cleanPlace(draft.place), note: cleanNote(draft.note), done: old ? old.done : false, at: old ? old.at : Date.now() };
    const items = old ? book.items.map((i) => (i.id === item.id ? item : i)) : [...book.items, item];
    const ok = commit({ ...book, items });
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    toast(ok ? `Saved for ${dayName(item.date)}.` : 'This phone could not save it. Please ask your family for help.');
    return true;
  }

  function toast(message) {
    const el = document.createElement('div');
    el.textContent = message;
    toastBox.replaceChildren(el);
    setTimeout(() => el.remove(), 4000);
  }

  /* ---------- pieces used on more than one screen ---------- */

  const head = (title) => `
    <header class="top"><button type="button" class="btn back" data-act="back">${icon('back')}Back</button></header>
    <h1 tabindex="-1">${title}</h1>`;

  const warning = () => {
    if (!canSave) return '<p class="notice" role="alert">This phone is not saving your plan. Please ask your family for help.</p>';
    if (damaged) return '<p class="notice" role="alert">Some old lines could not be read. They are kept aside. Please ask your family for help.</p>';
    return '';
  };

  /** The place of a visit, on its own line under the name. */
  const where = (i) => (i.place ? `<span class="p">${icon('visit', 15)}<span>${esc(i.place)}</span></span>` : '');

  /** A line of the plan: a circle to tick it off, and the words, which open it. */
  const row = (i, showDay) => {
    const under = [showDay ? `${KINDS[i.kind].one} · ${dayName(i.date)}` : '', i.note].filter(Boolean).join(' · ');
    return `<li class="item${i.done ? ' done' : ''}">
      <button type="button" class="tick" data-act="tick" data-id="${esc(i.id)}" aria-pressed="${i.done}" aria-label="Done: ${esc(i.title)}">${icon('check', 24)}</button>
      <button type="button" class="rowbtn" data-act="detail" data-id="${esc(i.id)}">
        <span class="grow"><span class="t">${esc(i.title)}</span>${where(i)}${under ? `<span class="s">${esc(under)}</span>` : ''}</span>
        <span class="go">${icon('next', 18)}</span>
      </button>
    </li>`;
  };

  const kindCard = (kind, date) => {
    const list = forDay(book.items, date, kind);
    const done = list.filter((i) => i.done).length;
    return `<section class="card">
      <div class="card-head"><h2>${icon(kind, 22)}${KINDS[kind].card}</h2>${list.length ? `<span class="mut">${done} of ${list.length} done</span>` : ''}</div>
      ${list.length ? `<ul class="rows">${list.map((i) => row(i)).join('')}</ul>` : `<p class="mut">${KINDS[kind].none}</p>`}
    </section>`;
  };

  /** The box for a day's note. It saves as it is typed. */
  const noteCard = (date) => `
    <section class="card notecard">
      <div class="card-head"><h2>Note for ${date === daysAgo(0) ? 'today' : 'the day'}</h2><span class="mut small" id="daynote-state" aria-live="polite">Saves by itself</span></div>
      <textarea class="field area" id="daynote" data-date="${date}" rows="3" maxlength="${DAY_NOTE_MAX}" aria-label="Note for the day" placeholder="Write anything about the day.">${esc(book.days[date] || '')}</textarea>
    </section>`;

  const dock = (date) => `
    <div class="dock">
      <button type="button" class="act add" data-act="add" data-kind="visit" data-date="${date}">${icon('visit', 22)}<span>Add visit</span></button>
      <button type="button" class="act second" data-act="add" data-kind="work" data-date="${date}">${icon('work', 22)}<span>Add work</span></button>
    </div>`;

  /** Names visited before, to press instead of typing. `typed` narrows them down. */
  function chips(draft, typed = '') {
    const wanted = keyOf(typed);
    return names(book.items)
      .filter((n) => keyOf(n).includes(wanted))
      .slice(0, 8)
      .map((n) => `<button type="button" class="chip" data-act="name" data-name="${esc(n)}" aria-pressed="${keyOf(n) === keyOf(draft.title)}">${esc(n)}</button>`)
      .join('');
  }

  /* ---------- the screens ---------- */

  const SCREENS = {
    home() {
      const now = new Date();
      const today = ymd(now);
      const list = forDay(book.items, today);
      const left = list.filter((i) => !i.done);
      const done = list.length - left.length;
      const earlier = leftOver(book.items, today);
      const next = coming(book, today);
      return `
        <header class="top">
          <span class="brand">${esc(appName())}</span>
          <button type="button" class="btn sm" data-act="help">${icon('help', 20)}Help</button>
        </header>
        ${warning()}
        <h1 class="date" tabindex="-1">${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}</h1>
        <section class="hero" aria-label="Today">
          <p class="hero-label">Today</p>
          <span class="big">${!list.length ? 'Nothing planned' : !left.length ? 'All done' : `${left.length} left`}</span>
          <p class="hero-note">${left.length ? counted(left.filter((i) => i.kind === 'visit').length, left.filter((i) => i.kind === 'work').length) : list.length ? 'Well done.' : 'Add a visit or some work below.'}</p>
          ${list.length ? `<span class="meter" role="img" aria-label="${done} of ${list.length} done"><i style="width:${(done / list.length) * 100}%"></i></span>` : ''}
        </section>
        ${kindCard('visit', today)}
        ${kindCard('work', today)}
        ${noteCard(today)}
        ${earlier.length ? `<section class="card"><h2>Not finished earlier</h2><ul class="rows">${earlier.map((i) => row(i, true)).join('')}</ul><button type="button" class="btn" data-act="move-all">Move ${earlier.length === 1 ? 'it' : `all ${earlier.length}`} to today</button></section>` : ''}
        ${next.length ? `<section class="card"><h2>Coming up</h2><ul class="rows">${next.map((d) => `<li><button type="button" class="rowbtn" data-act="open-day" data-date="${d.date}"><span class="grow"><span class="t">${dayName(d.date)}</span><span class="s">${counted(d.visit, d.work) || 'A note'}</span></span><span class="go">${icon('next', 18)}</span></button></li>`).join('')}</ul></section>` : ''}
        <button type="button" class="btn wide" data-act="open-day" data-date="${addDays(today, 1)}">${icon('cal', 22)}Plan another day</button>
        ${dock(today)}`;
    },

    day({ date }) {
      return `
        ${head('Plan for a day')}
        <div class="days">
          <button type="button" class="round" data-act="step" data-by="-1" aria-label="Day before">${icon('back', 28)}</button>
          <h2>${dayName(date)}${dayName(date) === longDay(date) ? '' : `<small>${longDay(date)}</small>`}</h2>
          <button type="button" class="round" data-act="step" data-by="1" aria-label="Day after">${icon('next', 28)}</button>
        </div>
        <input type="date" id="pickday" class="field" aria-label="Pick the day" value="${date}">
        ${kindCard('visit', date)}
        ${kindCard('work', date)}
        ${noteCard(date)}
        ${dock(date)}`;
    },

    form({ draft }) {
      const words = KINDS[draft.kind];
      const today = daysAgo(0);
      const tomorrow = addDays(today, 1);
      const other = draft.date !== today && draft.date !== tomorrow;
      const chip = (value, label, on) => `<button type="button" data-act="when" data-value="${value}" aria-pressed="${on}">${label}</button>`;
      return `
        ${head(draft.id ? 'Change it' : words.ask)}
        <div class="seg wide" role="group" aria-label="Which day">
          ${chip(today, 'Today', draft.date === today)}${chip(tomorrow, 'Tomorrow', draft.date === tomorrow)}${chip('other', other ? dayName(draft.date) : 'Other day', other)}
        </div>
        <input type="date" id="date" class="field" aria-label="Pick the day" value="${draft.date}"${other ? '' : ' hidden'}>
        ${draft.kind === 'visit' ? `<div class="chips" id="chips">${chips(draft)}</div>` : ''}
        <input class="field" id="title" maxlength="${TITLE_MAX}" aria-label="${words.ask}" placeholder="${words.field}" autocomplete="off" autocapitalize="${draft.kind === 'visit' ? 'words' : 'sentences'}" enterkeyhint="done" value="${esc(draft.title)}">
        ${draft.kind === 'visit' ? `<input class="field" id="place" maxlength="${PLACE_MAX}" aria-label="Place, if you want" placeholder="Place, if you want" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${esc(draft.place)}">` : ''}
        <textarea class="field area" id="itemnote" rows="2" maxlength="${NOTE_MAX}" aria-label="Note" placeholder="Note, if you want. ${words.example}">${esc(draft.note)}</textarea>
        <p class="err" id="err" role="alert"></p>
        <button type="button" class="btn accent big-btn" data-act="save">${icon('check', 22)}Save</button>
        ${draft.id ? '' : '<button type="button" class="link" data-act="save-more">Save and add another</button>'}`;
    },

    detail({ id }) {
      const i = find(id);
      if (!i) return SCREENS.home();
      const today = daysAgo(0);
      const moveTo = i.done ? '' : i.date < today ? today : i.date === today ? addDays(today, 1) : '';
      return `
        ${head(KINDS[i.kind].one)}
        <section class="card one">
          <span class="dot">${icon(i.done ? 'check' : i.kind, 36)}</span>
          <p class="said">${esc(i.title)}</p>
          ${where(i)}
          ${i.note ? `<p class="mut">${esc(i.note)}</p>` : ''}
          <p class="mut">${dayName(i.date)} · ${i.done ? 'Done' : 'Not done yet'}</p>
        </section>
        <button type="button" class="btn accent big-btn" data-act="tick" data-id="${esc(i.id)}">${i.done ? 'Not done after all' : `${icon('check', 22)}Done`}</button>
        <button type="button" class="btn big-btn" data-act="edit">${icon('edit', 22)}Change it</button>
        ${moveTo ? `<button type="button" class="btn big-btn" data-act="move" data-date="${moveTo}">${icon('cal', 22)}Move to ${dayName(moveTo).toLowerCase()}</button>` : ''}
        <button type="button" class="btn danger big-btn" data-act="ask-remove">${icon('trash', 22)}Remove it</button>`;
    },

    remove({ id }) {
      const i = find(id);
      if (!i) return SCREENS.home();
      return `
        ${head('Remove this?')}
        <section class="card one">
          <p class="said">${esc(i.title)}</p>
          ${where(i)}
          <p class="mut">${KINDS[i.kind].one} · ${dayName(i.date)}</p>
        </section>
        <button type="button" class="btn pri big-btn" data-act="back">No, keep it</button>
        <button type="button" class="btn danger big-btn" data-act="remove">Yes, remove it</button>`;
    },

    help() {
      const copied = book.copiedAt ? dayName(ymd(new Date(book.copiedAt))) : 'never';
      const empty = !book.items.length && !Object.keys(book.days).length;
      return `
        ${head('How to use')}
        <section class="card">
          <ol class="steps">
            <li>Someone to go and see? Press <b>Add visit</b>. The place can be written too.</li>
            <li>Something to finish? Press <b>Add work</b>.</li>
            <li>Finished one? Press the round circle beside it.</li>
            <li>Anything else to remember? Write it in <b>Note for today</b>. It saves by itself.</li>
            <li>For tomorrow or later, press <b>Plan another day</b>.</li>
          </ol>
          <p class="mut">To change or remove a line, press on its words.</p>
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
          <p class="mut">${link.status().connected ? 'The plan is on this phone and in the family sheet. A copy file is an extra.' : 'The plan is kept only on this phone. Send a copy to someone every week, so nothing is lost.'}</p>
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
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', book.name || 'My Planner');
    const y = scrollY;
    drawnDay = daysAgo(0);
    document.documentElement.classList.toggle('bigger', book.big);
    document.documentElement.classList.toggle('smaller', book.small);
    app.className = `app s-${screen.name}${keepPlace ? ' still' : ''}`;
    app.innerHTML = SCREENS[screen.name](screen);
    scrollTo(0, keepPlace ? y : 0);
    if (!keepPlace) {
      shownAt = Date.now();
      const title = app.querySelector('h1');
      if (title) title.focus({ preventScroll: true });
    }
  }

  /** Shows which day is chosen on the form, without drawing it again: that would close the phone's date picker. */
  function markDay() {
    const { draft } = top();
    const today = daysAgo(0);
    const tomorrow = addDays(today, 1);
    const other = draft.date !== today && draft.date !== tomorrow;
    for (const b of app.querySelectorAll('[data-act="when"]')) {
      const isOther = b.dataset.value === 'other';
      b.setAttribute('aria-pressed', String(isOther ? other : draft.date === b.dataset.value));
      if (isOther) b.textContent = other ? dayName(draft.date) : 'Other day';
    }
  }

  /* ---------- what each button does ---------- */

  let ticked = { id: '', at: 0 };

  const ACTIONS = {
    back,
    help: () => { open({ name: 'help' }); lookForSheet(); },
    connect: connectSheet,
    'open-day': (b) => open({ name: 'day', date: b.dataset.date }),
    step: (b) => {
      top().date = addDays(top().date, Number(b.dataset.by));
      render(true);
    },
    add: (b) => open({ name: 'form', draft: newDraft(b.dataset.kind, b.dataset.date) }),
    when: (b) => {
      const { draft } = top();
      const input = document.getElementById('date');
      if (b.dataset.value === 'other') {
        input.hidden = false;
        try { input.showPicker(); } catch { input.focus(); }
        return;
      }
      draft.date = b.dataset.value;
      input.value = draft.date;
      input.hidden = true;
      markDay();
    },
    name: (b) => {
      const { draft } = top();
      draft.title = b.dataset.name;
      document.getElementById('title').value = draft.title;
      // The place last written for this name comes along. A place typed by hand is left as it is.
      if (!draft.place || draft.placeFilled) {
        draft.place = lastPlace(book.items, draft.title);
        draft.placeFilled = !!draft.place;
        document.getElementById('place').value = draft.place;
      }
      document.getElementById('err').textContent = '';
      document.getElementById('chips').innerHTML = chips(draft);
    },
    save: () => { if (save(top().draft)) back(); },
    'save-more': () => {
      const screen = top();
      if (!save(screen.draft)) return;
      screen.draft = newDraft(screen.draft.kind, screen.draft.date);
      render();
    },
    tick: (b) => {
      const i = find(b.dataset.id);
      // A double tap must not tick and then untick.
      if (!i || (ticked.id === i.id && Date.now() - ticked.at < 500)) return;
      ticked = { id: i.id, at: Date.now() };
      change(i.id, { done: !i.done });
      if (!i.done && navigator.vibrate) try { navigator.vibrate(40); } catch {}
      render(true);
      // An older line leaves the first screen once ticked: say so, and where it went.
      if (!i.done && i.date < daysAgo(0) && top().name === 'home') toast(`Done. It is kept under ${dayName(i.date)}.`);
    },
    detail: (b) => open({ name: 'detail', id: b.dataset.id }),
    edit: () => {
      const { id, kind, date, title, place, note } = find(top().id);
      open({ name: 'form', draft: { id, kind, date, title, place, note } });
    },
    move: (b) => {
      change(top().id, { date: b.dataset.date });
      toast(`Moved to ${dayName(b.dataset.date).toLowerCase()}.`);
      back();
    },
    'move-all': () => {
      const today = daysAgo(0);
      const ids = new Set(leftOver(book.items, today).map((i) => i.id));
      commit({ ...book, items: book.items.map((i) => (ids.has(i.id) ? { ...i, date: today } : i)) });
      render(true);
    },
    'ask-remove': () => open({ name: 'remove', id: top().id }),
    remove: () => {
      remove(top().id);
      backBy(2);
      toast('Removed.');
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
    const name = `my-collection-planner-${daysAgo(0)}.csv`;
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
    // A second tap from a double tap must not land on the next screen's button.
    if (Date.now() - shownAt < 350) return;
    ACTIONS[button.dataset.act](button);
  });

  app.addEventListener('input', (e) => {
    const input = e.target;
    if (input.id === 'daynote') {
      const ok = commit({ ...book, days: setDayNote(book.days, input.dataset.date, input.value) });
      document.getElementById('daynote-state').textContent = ok ? 'Saved' : 'Not saved on this phone';
    }
    if (input.id === 'itemnote') top().draft.note = input.value;
    if (input.id === 'place') Object.assign(top().draft, { place: input.value, placeFilled: false });
    if (input.id === 'title') {
      const { draft } = top();
      draft.title = input.value;
      document.getElementById('err').textContent = '';
      const list = document.getElementById('chips');
      if (list) list.innerHTML = chips(draft, input.value);
    }
  });

  app.addEventListener('change', async (e) => {
    const input = e.target;
    if (input.id === 'pickday' && validDate(input.value)) {
      top().date = input.value;
      return render(true);
    }
    if (input.id === 'date' && validDate(input.value)) {
      top().draft.date = input.value;
      markDay();
    }
    if (input.id === 'file' && input.files[0]) {
      try {
        const found = fromCsv(await input.files[0].text());
        const next = merge(book.items, found.items);
        const notes = mergeDays(book.days, found.days);
        if (!commit({ ...book, items: next.items, days: notes.days })) throw new Error('This phone could not save the copy.');
        toast(`${next.added} lines and ${notes.added === 1 ? '1 day note' : `${notes.added} day notes`} brought back.${found.skipped ? ` ${found.skipped} could not be read.` : ''}`);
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
    if (e.key === 'Enter' && ['title', 'place'].includes(e.target.id) && !e.isComposing) return app.querySelector('[data-act="save"]').click();
    if (lock.locked || e.ctrlKey || e.metaKey || e.altKey || ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'Escape') return back();
  });

  // A new day, or another tab saved: draw again.
  const refresh = () => { if (['home', 'day'].includes(top().name) && !typing()) render(true); };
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

  /** For a forgotten PIN: the plan goes too, or the lock would mean nothing. */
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
