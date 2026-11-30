# End-to-end tests (Playwright)

`pnpm test:e2e` drives real Chromium and Firefox browsers through the app:
a few tests per suite, one suite per area. The suites have different needs:

| Suite | Needs | What it checks |
|---|---|---|
| `e2e/oauth.spec.ts` | This app and **the API with Google configured** (skipped otherwise) | "Continue with Google" on `/login`, pointing at the API with the page to return to; the API's redirect to Google with PKCE, the registered return address and the `oauth_state` cookie. Not the sign-in at Google itself, which needs a real Google account: that is a manual test |
| `e2e/sessions.spec.ts` | This app, **the API**, and **Mailpit** | One account signed in on several devices at once, each a browser context of its own (its own cookie, so its own session): `/settings` opening `/settings/account` and one Back leaving the settings; this device first with "This device", the others named with their last use and masked IP; a device signed in meanwhile appearing when the tab comes back; signing one device out without a question, that device then sent to sign in with the plain sentence; "Sign out the other devices" asking with the right count, Cancel changing nothing, the other device told the button's name; changing the password in its dialog leaving only this device; a forgotten current password reset by code in the same dialog ("Forgot password?", the code read from Mailpit), after which a second tab of the same browser carries on with the new session (D-74), this tab still reads "This device" after a reload, and another device is sent to sign in under the password-changed banner. That test is marked `test.slow()`: when the account's last code went out under a minute ago, it waits for "Send again". A device finds out at its next request while the app is open (a reload says nothing for an ending that reads like an expiry, D-65) |
| `e2e/live-servers.spec.ts` | This app, **the API**, and **Mailpit** (accounts and server made through the API) | A server kept live through the socket (D-178): a channel made through the API shows in the other browser's list at once; deleted while open there, that browser goes to the first text channel with "This channel is no longer available". Someone kicked hearing it at once is in `membership.spec.ts` |
| `e2e/voice-rooms.spec.ts` | This app, **the API with LiveKit** (`pnpm test:services:up` in the backend), and **Mailpit** (accounts and server made through the API) | Voice rooms (M4 L3a, L3b, L4b, L5b) in a plain voice room (the template's study room with study mode turned off through the API: a study room opens on its rhythm ring, which the study suite covers), two browsers with a fake microphone and camera (Playwright's launch options): joining from the preview page, the other browser seeing the person under the room in its list and in the room; the mic on showing in the other's tile and list (D-206); the camera turned on before joining, its picture in the other's tile, zoomed in and back with Esc; the dock away from the room, leaving there with its Toast; a reload joining again with the mic off; a second tab of the same account offered "Join here instead", the first then told it is in the room elsewhere; the owner muting the other from the tile's ⋯ (their Toast and disabled Mic, and the owner's `<audio>` of their sound gone: LiveKit took the track), unmuting from the channel list's row, disconnecting them back to the preview page with its Toast; a screen shared (Chrome's fake screen: `--use-fake-ui-for-media-stream` picks it without a picker): the card for the one sharing, the other's stage playing it with its label, Share disabled saying who, full screen left when the share stops, the strip tiles and the channel list's icon, stopped from the card; both pressing Share at once, one screen left, the other told who came first (`voice.share_rejected`, LiveKit muting the later screen for real) |
| `e2e/study.spec.ts` | This app, **the API with LiveKit and `STUDY_MINUTE_MS=1000`** (a study minute lasts a second, D-221; against real minutes it fails at once, saying so), and **Mailpit** (accounts and server made through the API). Chromium only: the Firefox project leaves it out (`testIgnore` in `playwright.config.ts`) | Study sessions (M5), three people in their own browsers: the milestone's "done when" in a study room (An joins, starts the room's 25/5 five seconds later, Bình joins twelve seconds in and sees the clock left of the focus, An in control; the break and the next focus come by themselves; An leaves forty seconds in, asked first who will be in control, with 35 seconds counted through the API, and Bình is told they are in control; once Bình leaves too, the empty room ends the session by itself 5 minutes on; Chi sees the room on the Study page with its phase and people, then gone; An's Stats page lists the room). Studying alone: a 5/1 cycle of one's own, paused with the clock standing still and resumed, the break over until Keep going starts round 2, the 10-minute wait running out, then a Solo ended by joining a room with a shared session after being asked (D-103); the Stats page lists both Solo sessions and the room. Seconds studied are real seconds, so every total is under a minute |
| `e2e/quick-switch.spec.ts` | This app, **the API**, and **Mailpit** (account and server made through the API) | Ctrl+K and Ctrl+/ in a real browser (S-CHAT-06, S-CHAT-07): Ctrl+K from the message box opens the quick switcher, not the browser's search, and Esc gives the focus back with the words kept; the Header's box opens it too; "hoi" finds `hoi-dap` and Enter opens it; "Recent" then starts with the place just left; "phong hoc" finds the study room and Enter opens its page without joining; Ctrl+/ lists the keys and closes with Ctrl+/, Ctrl+K not opening over it |
| `e2e/landing.spec.ts` | This app (no API needed) | The home page for visitors (S-PUB-01): the title and the whole `og:image` address in the HTML before any script (a link preview), `/og-image.png` served; at 1440 the hero picture beside the text and every screenshot loading; at 390 one column, buttons as wide as it, the hero crop square; at 720 (1440 zoomed to 200 %, E13) the same phone layout; at 320 the bar with the logo, language and theme only; no sideways scroll anywhere; `/terms#4` opening at that section, clear of the sticky bar (E14) |
| `e2e/landing-shots.spec.ts` | Not a test: runs only with `LANDING_SHOTS` and `DEMO_PASSWORD` set, right after `pnpm demo:world` in the API repository; **the API with LiveKit and real minutes** (no `STUDY_MINUTE_MS`). Chromium only | Takes the landing page's screenshots from the real app (D-262): nine demo accounts join "Phòng học im lặng" over LiveKit, Tuấn opens the app, An's clock is stopped (`page.clock.setFixedTime`) as it shows 18:42, then the room, `hoi-dap`, Stats and To-do in Vietnamese and in English, written to `src/assets/landing/<screen>-<vi|en>.webp` (WebP encoded by the browser). Times and dates are those of the run; take them on a Sunday for a full week on the Stats chart |
| `e2e/social.spec.ts` | This app, **the API with LiveKit**, and **Mailpit** (three accounts made through the API, sharing no server). Chromium only: the Firefox project leaves it out (`testIgnore` in `playwright.config.ts`) | Friends, DMs and 1-1 calls (M6), the milestone's "done when" in two browsers: An adds Bình by username with a note ("No servers in common" on the card), Bình hears of it in the inbox and accepts on the Friends page with the note shown; An opens their DM from the friend's row, Bình opens it from the messages column with its unread count, and they write to each other; An makes a video call, Bình answers with video, each sees the other's camera, and the call's message lands in the DM on both sides once An ends it. Then Bình closes the tab while An's voice call rings: An is told Bình did not answer once 45 seconds are up (D-245; at least 40 seconds after Bình's card showed, which comes a moment after the ring starts), and Bình, back, finds "Missed call from An" in the inbox, then opens the DM from the messages column: the missed call with Call back, and the inbox count gone once read there. Last, An blocks Bình from the friend's ⋯ after being asked: An's DM shows the blocked strip, Bình's composer and call buttons give way to "You can't send messages to this user", and the API refuses Bình's message and call with the same type, code and words as Chi asking for a DM with An, Chi sharing nothing with An (CANNOT_MESSAGE_USER, D-23). The missed call waits a real 45 seconds |
| `e2e/mascot.spec.ts` | This app only | At 1440 × 900, Rive takes over from the mascot's still picture on `/login`, its WebAssembly from this site, with no page errors; with movement reduced, Rive is never loaded |
| `e2e/account.spec.ts` | This app, **the API**, and the **Mailpit** it sends email to | An account's whole life: create it on `/register` with only the email, type the code read from Mailpit on `/verify` (the address shown; the sixth digit sends it and signs in), then complete it on `/welcome` (any other page sends back there; a password missing two conditions refused; the time zone found by searching "tokyo"); a deep link to `/settings/account` coming back after sign-in, to the page headed "Account"; a reload keeping the session (the refresh cookie crossing origins), with "This device" first in the Sessions group; a forgotten password reset, which signs in (the old password refused after); the profile on `/settings/profile` (a name with an emoji counted as the API counts it, name and bio saved and still there after a reload, leaving with changes asks first, a photo chosen, cropped and uploaded, then removed: **Undo** keeps it, and once Undo runs out the `DELETE` is sent); the account deleted from the Settings page |
| `e2e/account-deletion.spec.ts` | This app, **the API**, and **Mailpit** (the account is made through the API first) | Deleting waits 14 days (D-141), two tests run in order: asking to delete on `/settings/account` (the dialog names the day, 14 days ahead in the account's zone) signs out this device and another one (a browser context each), both on `/login` under the banner with that day, and the email names it too; signing in again stops at the restore dialog ("14 days left"), **Not now** leaves `/login?method=password` signed out with the email still typed and the app's pages sending to sign in, then **Restore account** goes on to the page asked for with "Account restored" |
| `e2e/settings.spec.ts` | This app, **the API**, and **Mailpit** (the account is made through the API first) | The account's settings, each device a browser context and each tab a page of one: on Appearance & language, Dark and Tiếng Việt shown at once and followed by another tab of the same browser, then by another browser once signed in there (its sign-in page still in English); the time zone asking first, then locked for 24 hours with the line said in the new zone, and a second device that still showed it enabled told the same after its try; the switches of Notifications and Privacy saved and still there when the page is opened again |

Any CSP violation or uncaught page error fails a run.

The browser tests are not in CI: they need the whole API
running, with its Mailpit.
Run them before a release, and after changing anything around sign-in, the
API client, the CSP or nginx. They create accounts, so run them against your
own development stack, not a live site.

## Running it

Once, to install the browsers:

```bash
pnpm exec playwright install chromium firefox
```

Start the API with its development stack (in the API repository):

```bash
pnpm docker:dev     # the API on :8888 by default, Postgres, Redis, Mailpit on :8025
```

What the API's `.env.development` needs (its `.env.example` already has the
first three):

| API setting | Why |
| --- | --- |
| `CORS_ORIGINS` includes `http://localhost:3001`, `CORS_CREDENTIALS=true` | The browser may call the API, and send the refresh cookie |
| `FRONTEND_URL=http://localhost:3001` | The return from Google (the OAuth suite) comes back to this app |
| `EMAIL_*` pointing at Mailpit | The codes are read from Mailpit. The API's development stack sets this up |
| `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | Only for the OAuth suite, which is skipped without them |
| `STUDY_MINUTE_MS=1000` | Only for the study suite, which fails without it: a study minute lasts a second, so a 25-minute focus takes 25 seconds. Set it in the shell that starts the API for that run, not in `.env.development`: trying the app by hand needs real minutes |
| Trusts one proxy hop | `asOwnClient()` gives each browser its own address with `X-Forwarded-For` ([below](#how-the-account-suite-avoids-the-apis-limits)). The API starter trusts one hop by default |

Then this app, and the tests.

**Against the dev server** (quickest, but no CSP):

```bash
pnpm dev          # http://localhost:3001
pnpm test:e2e
```

**Against the production image** (where the CSP and nginx apply — do this
before a release):

```bash
docker build --target prod -t react-starter:e2e .
docker run -d --name react-e2e -p 127.0.0.1:3001:8080 \
  -e VITE_API_URL=http://localhost:8888/api/v1 react-starter:e2e

pnpm test:e2e

docker rm -f react-e2e
```

## Options

| Variable | Default | Purpose |
| --- | --- | --- |
| `E2E_BASE_URL` | `http://localhost:3001` | The app under test |
| `E2E_API_URL` | `http://localhost:8888/api/v1` | The API, for the account suite |
| `E2E_MAILPIT_URL` | `http://localhost:8025` | Where the codes are read from |
| `LANDING_SHOTS` | unset | Set (to anything) to take the landing page's screenshots: the Chromium project then includes `landing-shots.spec.ts` |
| `DEMO_PASSWORD` | unset | The demo accounts' password, the one `pnpm demo:world` was given; needed with `LANDING_SHOTS` |

Useful flags: `pnpm test:e2e --headed` shows the browsers,
`pnpm test:e2e --project=firefox` runs one browser, `pnpm test:e2e --ui` opens
Playwright's interactive runner. After a failure, screenshots and traces are in
`test-results/`; open a trace with `pnpm exec playwright show-trace <trace.zip>`.

## How the account suite avoids the API's limits

The API limits code emails, wrong codes and failed sign-ins per client
address (30 in 5 minutes each), and every test run comes from `127.0.0.1` —
a few runs in a row would be refused. So each browser gets an address of its own: `asOwnClient()` in
`e2e/helpers.ts` adds a random `X-Forwarded-For` to every request to the API,
which the API trusts from one proxy hop.

The limit per email address (one code email a minute) is met head-on instead:
the reset asks for an email within a minute of the sign-in code's, the page says "We've
sent several codes to this email in the past hour. Try again in N seconds.", and `submitPatiently()` waits that long
and submits again. That checks the message along the way. It is why that test
takes up to a minute.

Each run makes one account per browser (`e2e-chromium…@example.test`). The
account suite deletes its account at the end (that is its last test); since
D-141 a deleted account waits 14 days before it is gone. One
left behind by a failed run is harmless in a development database, and the
`example.test` addresses make it easy to find.

## When it fails

| Message | Cause |
| --- | --- |
| `net::ERR_CONNECTION_REFUSED` | Nothing is serving the app at `E2E_BASE_URL` |
| `The API is not answering at …` | Start the API (`pnpm docker:dev` there) or set `E2E_API_URL` |
| `a "code to create" email to …` (or `a "Reset" email`) timed out | The API could not send mail: look at Mailpit, and at the `auth` queue on the API's `/admin/queues` |
| The reload test finds the user signed out | The refresh cookie is not coming back: the API's `CORS_ORIGINS` or `CORS_CREDENTIALS`, or cookies blocked ([auth/session.md](./auth/session.md)) |
| `port is already allocated` | Something else uses 3001; pick another and set `E2E_BASE_URL` |
| `CSP violation: …` | The policy blocks something the page needs. The directive and the blocked address are in the message; the policy is built by `scripts/csp.mjs` |
| The container exits at once | It was started without `VITE_API_URL`; `docker logs react-e2e` names it |

## Adding a test

Tests live in `e2e/`; shared helpers in `e2e/helpers.ts`:
`watchForProblems(page)` (collects CSP violations and page errors to assert on
at the end), `codeFromEmail()` (reads a code from Mailpit), `asOwnClient()`,
`openAccountMenuItem()`, `solidPng()` (a small real PNG made in code, to upload
without a fixture file). Prefer role and label selectors
(`getByRole('button', { name: 'Sign in' })`) over CSS classes; they also keep
the accessibility labels honest.

Keep these suites to the few flows that must never break. Component behaviour
belongs in the Vitest tests ([testing.md](./testing.md)), which are much
faster.
