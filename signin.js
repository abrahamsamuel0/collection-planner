/*
 * Google sign-in in front of the app, for the people it belongs to. Done once on each phone, then the PIN as usual.
 * The server decides who is allowed (api/google.js). This only shows Google's button and remembers that it worked,
 * so the app still opens without internet afterwards.
 */
(function () {
  'use strict';
  const CLIENT_ID = '815234994147-n0ci4qlessdv726n7v2hc418fg13k9v7.apps.googleusercontent.com';
  /** Google knows only this address, so the button is shown on no other. */
  const HOST = 'mydailycollection.vercel.app';
  const KEY = 'collection-google';
  const PROBLEMS = {
    other: 'That Google account cannot use this app. Choose another one, or ask your family.',
    again: 'Signing in did not work. Please try again.',
    net: 'No internet. Connect to the internet, then try again.',
  };

  function createSignIn({ box, storage, mark }) {
    /** True when this phone still has to sign in. */
    function needed() {
      if (location.hostname !== HOST) return false;
      if (/(?:^|; )collection_in=1/.test(document.cookie)) {
        document.cookie = 'collection_in=; Max-Age=0; Path=/; Secure';
        try { storage.setItem(KEY, '1'); } catch {}
        return false;
      }
      try { return !storage.getItem(KEY); } catch { return true; }
    }

    const say = (text) => { box.querySelector('.err').textContent = text; };
    const retry = () => {
      say(PROBLEMS.net);
      box.querySelector('[data-again]').hidden = false;
    };

    function draw() {
      try {
        window.google.accounts.id.initialize({ client_id: CLIENT_ID, ux_mode: 'redirect', login_uri: `${location.origin}/api/google` });
        window.google.accounts.id.renderButton(box.querySelector('.gbtn'), { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', width: 280 });
      } catch {
        retry();
      }
    }

    function show() {
      const why = PROBLEMS[new URLSearchParams(location.search).get('signin')] || '';
      if (location.search) history.replaceState(history.state, '', location.pathname);
      document.body.classList.add('locked');
      box.hidden = false;
      box.innerHTML = `<div class="gbox">
        ${mark()}
        <h1 tabindex="-1">Sign in</h1>
        <p>Use your Google account. You only do this once on this phone.</p>
        <div class="gbtn"></div>
        <p class="err" role="alert"></p>
        <button type="button" class="btn pri big-btn" data-again hidden>Try again</button>
      </div>`;
      say(why);
      box.querySelector('h1').focus({ preventScroll: true });
      box.querySelector('[data-again]').addEventListener('click', () => location.reload());
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.onload = draw;
      script.onerror = retry;
      document.head.append(script);
    }

    /** The server no longer knows this phone: ask again the next time the app is opened. */
    function forget() {
      try { storage.removeItem(KEY); } catch {}
    }

    /** Asks the server whether this phone is still signed in, and shuts it out if not. Without internet nothing happens. */
    async function check() {
      if (location.hostname !== HOST || needed()) return;
      try {
        const res = await fetch('api/me', { cache: 'no-store' });
        if (res.status !== 401) return;
        forget();
        location.reload();
      } catch {}
    }

    return { needed, show, forget, check };
  }

  window.createSignIn = createSignIn;
})();
