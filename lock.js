/*
 * A 4-number PIN in front of the app, looking like the lock screen of Hustle Vault.
 * The PIN is chosen on the phone and only a scrambled form of it is kept there; it is never sent anywhere.
 * It stops someone who picks up the phone from reading the records. It does not encrypt them.
 */
(function () {
  'use strict';
  const KEY = 'collection-pin';
  const LENGTH = 4;
  const FREE_TRIES = 5;

  /** Dad's account book. */
  const mark = () =>
    '<svg class="mark" viewBox="-2 -1 120 120" aria-hidden="true">' +
    '<rect x="20" y="10" width="76" height="98" rx="14" fill="#2563eb"/>' +
    '<path d="M34 10h2v98h-2a14 14 0 0 1-14-14V24a14 14 0 0 1 14-14z" fill="#1e3a8a"/>' +
    '<path d="M36 90h60v10H36a5 5 0 0 1 0-10z" fill="#fff"/>' +
    '<g transform="translate(66 50) scale(.22) translate(-256 -268)" fill="none" stroke="#fff" stroke-width="32" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M184 168h144"/><path d="M184 220h144"/><path d="M184 168h40c40 0 62 22 62 52s-22 54-62 54h-40l112 94"/></g>' +
    '</svg>';

  async function scramble(pin, salt) {
    const text = `${salt}:${pin}`;
    if (window.crypto && crypto.subtle) {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    // Only on a plain http address, where the browser offers nothing better.
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0).toString(16);
  }

  function createLock({ box, storage, icon, onOpen, onChanged, onErase }) {
    let memory = null;
    let mode = 'enter'; // enter, make, again, old, forgot, sure
    let changing = false;
    let typed = '';
    let first = '';
    let error = '';
    let busy = false;
    let locked = false;
    let started = false;

    const read = () => {
      try {
        const p = JSON.parse(storage.getItem(KEY));
        if (p && p.salt && p.hash) return p;
      } catch {}
      return memory;
    };
    const write = (record) => {
      memory = record;
      try { storage.setItem(KEY, JSON.stringify(record)); } catch {}
    };

    function show(next, message = '') {
      mode = next;
      typed = '';
      error = message;
      locked = true;
      document.body.classList.add('locked');
      box.hidden = false;
      draw();
    }

    function open() {
      locked = false;
      changing = false;
      typed = first = error = '';
      document.body.classList.remove('locked');
      box.hidden = true;
      box.innerHTML = '';
      onOpen();
    }

    const WORDS = {
      enter: ['Welcome back', 'Press your 4-number PIN.'],
      make: ['Make a PIN', 'Press any 4 numbers you will remember.'],
      again: ['Once more', 'Press the same 4 numbers again.'],
      old: ['Change PIN', 'First press your old PIN.'],
    };

    function draw() {
      if (mode === 'forgot' || mode === 'sure') {
        const sure = mode === 'sure';
        box.innerHTML = `<div class="gbox">
          <h1 tabindex="-1">${sure ? 'Remove everything?' : 'Forgot your PIN?'}</h1>
          <p>${sure ? 'All collections and day notes on this phone will be removed. This cannot be undone.' : 'Ask your family to help. To start again, the records on this phone have to be removed. The family sheet, or a copy sent earlier, can bring them back.'}</p>
          <button type="button" class="btn pri big-btn" data-pin="back">${sure ? 'No, go back' : 'Go back'}</button>
          <button type="button" class="btn danger" data-pin="${sure ? 'erase' : 'sure'}">${sure ? 'Yes, remove everything' : 'Start again'}</button>
        </div>`;
      } else {
        const [title, sub] = WORDS[mode];
        box.innerHTML = `<div class="gbox">
          ${mark()}
          <h1 tabindex="-1">${title}</h1>
          <p>${sub}</p>
          <div class="dots" role="status"></div>
          <p class="err" role="alert"></p>
          <div class="pad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']
            .map((k) => (k === '' ? '<span></span>' : `<button type="button" data-pin="${k}"${k === 'del' ? ' class="bare" aria-label="Rub out last number"' : ''}>${k === 'del' ? icon('del', 28) : k}</button>`))
            .join('')}</div>
          ${mode === 'enter' ? '<button type="button" class="link" data-pin="forgot">Forgot PIN?</button>' : changing ? '<button type="button" class="link" data-pin="cancel">Cancel</button>' : ''}
        </div>`;
        paint();
      }
      box.querySelector('h1').focus({ preventScroll: true });
    }

    /** The dots and the message, without drawing the keys again. */
    function paint() {
      const dots = box.querySelector('.dots');
      dots.innerHTML = Array.from({ length: LENGTH }, (_, i) => `<i class="${i < typed.length ? 'on' : ''}"></i>`).join('');
      dots.setAttribute('aria-label', `${typed.length} of ${LENGTH} numbers pressed`);
      box.querySelector('.err').textContent = error;
    }

    const shake = () => {
      const dots = box.querySelector('.dots');
      dots.classList.remove('shake');
      void dots.offsetWidth;
      dots.classList.add('shake');
    };

    async function check(pin) {
      const saved = read();
      const left = (saved.waitUntil || 0) - Date.now();
      if (left > 0) return { ok: false, message: `Too many wrong tries. Wait ${Math.ceil(left / 1000)} seconds.` };
      if ((await scramble(pin, saved.salt)) === saved.hash) {
        write({ salt: saved.salt, hash: saved.hash });
        return { ok: true };
      }
      const fails = (saved.fails || 0) + 1;
      const pause = fails % FREE_TRIES === 0 ? 30000 * (fails / FREE_TRIES) : 0;
      write({ ...saved, fails, waitUntil: pause ? Date.now() + pause : 0 });
      return { ok: false, message: pause ? `Wrong PIN. Wait ${pause / 1000} seconds.` : 'Wrong PIN. Try again.' };
    }

    async function done(pin) {
      if (mode === 'make') {
        first = pin;
        return show('again');
      }
      if (mode === 'again') {
        if (pin !== first) return show('make', 'Those were not the same. Start again.');
        const salt = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
        write({ salt, hash: await scramble(pin, salt) });
        const changed = changing;
        open();
        if (changed) onChanged();
        return;
      }
      const result = await check(pin);
      if (!result.ok) {
        typed = '';
        error = result.message;
        paint();
        return shake();
      }
      return mode === 'old' ? show('make') : open();
    }

    async function press(key) {
      if (busy || mode === 'forgot' || mode === 'sure') return;
      if (key === 'del') typed = typed.slice(0, -1);
      else if (typed.length < LENGTH) typed += key;
      error = '';
      paint();
      if (typed.length < LENGTH) return;
      busy = true;
      // Long enough to see the last dot fill.
      await new Promise((r) => setTimeout(r, 180));
      try { await done(typed); } finally { busy = false; }
    }

    box.addEventListener('click', (e) => {
      const button = e.target.closest('[data-pin]');
      if (!button) return;
      const what = button.dataset.pin;
      if (/^\d$/.test(what) || what === 'del') return press(what);
      if (what === 'forgot') return show('forgot');
      if (what === 'sure') return show('sure');
      if (what === 'back') return show('enter');
      if (what === 'cancel') return open();
      if (what === 'erase') {
        memory = null;
        try { storage.removeItem(KEY); } catch {}
        onErase();
        show('make');
      }
    });

    addEventListener('keydown', (e) => {
      if (!locked || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
    });

    /** Shuts the app if a PIN has been made. A half-done change of PIN is dropped. */
    function shut() {
      if (!started || !read() || (locked && mode !== 'old' && !changing)) return;
      changing = false;
      show('enter');
    }
    /* Locked the moment the app is left: another app, the home screen or the screen off. Never while it is in use.
       Locking on the way out also keeps the money out of the phone's list of recent apps. */
    document.addEventListener('visibilitychange', () => { if (document.hidden) shut(); });

    return {
      start: () => { started = true; show(read() ? 'enter' : 'make'); },
      change: () => { changing = true; show('old'); },
      get locked() { return locked; },
    };
  }

  createLock.mark = mark;
  window.createLock = createLock;
})();
