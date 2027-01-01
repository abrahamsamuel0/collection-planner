# My Collection Planner

A very simple planner: whom to visit today, what work to finish, and a note for the day. No money in it. The companion to
[My Daily Kanakku](https://github.com/abrahamsamuel0/dad-expense-tracker), in blue, with the same sign-in and PIN.

- **Add visit**: whom to go and see, with the place and a note if wanted. Names used before can be pressed instead of
  typed, and the place last written for them comes along.
- **Add work**: anything to finish that day.
- A round circle beside each line ticks it off. The card at the top says what is left.
- **Note for today**: free text. It saves as it is typed.
- Plan tomorrow or any later day. What was not finished stays on the first screen until it is done or moved to today.
- Google sign-in once on each phone, then a 4-number PIN on every opening.
- Opens without internet once it has been opened once.

## Set it up (once)

### 1. The sheet

In the **Collection Planner** Google Sheet:

1. **Extensions → Apps Script**, replace everything with [`google-sheet/Code.gs`](google-sheet/Code.gs), save.
2. Choose **setup** at the top, press **Run**, and allow what Google asks. The tabs **Plan**, **Day Notes** and
   **Connect** appear.
3. **Deploy → New deployment → Web app**. Execute as **Me**, who has access **Anyone**. Copy the address ending in `/exec`.

### 2. Vercel

In the `collection-planner` project: **Settings → Environment Variables**, add `SHEET_URL` with that address, then
redeploy. Sign-in does not work until this is set. `ALLOWED_EMAILS` is already there.

### 3. Google sign-in

In Google Cloud, **Google Auth Platform → Clients**, open the client the expense app uses and **add** (keep the old ones):

- Authorised JavaScript origin: `https://mydailycollection.vercel.app`
- Authorised redirect URI: `https://mydailycollection.vercel.app/api/google`

### 4. The phone

1. Open <https://mydailycollection.vercel.app>. **Android (Chrome):** menu **⋮ → Add to Home screen**.
   **iPhone (Safari):** **Share → Add to Home Screen**.
2. Open it from the **My Planner** icon, sign in with Google, and make the PIN (it can be the same 4 numbers as the
   expense app; each app keeps its own).
3. **Help → Family sheet**, type the code from the sheet's **Connect** tab, **Connect**.

## Where the plan is kept

On the phone, and with the sheet connected also in the Google Sheet. The phone is the main book: it works without
internet and sends changes when there is internet. Typing into the sheet does not change the phone.

- **Plan**: Date, Type (Visit or Work), What, Place, Note, Done, Id (one row for each line)
- **Day Notes**: Date, Note (one row for each day that has a note)

**Help → Send a copy** makes a CSV file of everything, and **Help → Bring back a copy** puts it back.

## Who can get in

- Only the addresses in the Vercel environment variable `ALLOWED_EMAILS` (comma separated).
- The sheet answers only a signed-in phone that also knows the connect code.
- **A phone is lost:** set `SESSION_SECRET` in Vercel to any long random text, and redeploy. Every phone has to sign
  in again.

## Change things

- Words on the screens: `app.js`, and `lock.js` for the PIN screen.
- The sheet: `sheet.js` (phone), `api/sheet.js` (Vercel), `google-sheet/Code.gs` (the sheet). If you change
  `Code.gs`, publish it with **Deploy → Manage deployments → Edit → New version**.
- Colours and sizes: `styles.css`.

## Work on it

Plain HTML, CSS and JavaScript. No packages to install.

```bash
python3 -m http.server      # then open http://localhost:8000 (no Google sign-in there)
node --test                 # checks the plan, sign-in and the sheet
```

The Inter font in `fonts/` is under the SIL Open Font License (`fonts/LICENSE.txt`). The icons are from
[Lucide](https://lucide.dev) (ISC).
