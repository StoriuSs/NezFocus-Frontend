# Sign-in in the code

This page is the map of the sign-in code: which file does what, how the routes
and guards fit together, what the store offers, what the app keeps in the
browser, which tests cover what, and how to add a page. Read it before
changing the code, or to find where something lives.

- [The folder](#the-folder)
- [The files, one by one](#the-files-one-by-one)
- [Outside the feature folder](#outside-the-feature-folder)
- [How the routes fit together](#how-the-routes-fit-together)
- [Protecting a page, or part of one](#protecting-a-page-or-part-of-one)
- [The store](#the-store)
- [`authApi`, call by call](#authapi-call-by-call)
- [What the app keeps in the browser](#what-the-app-keeps-in-the-browser)
- [Tests](#tests)
- [Adding an auth page](#adding-an-auth-page)
- [Calling a new auth route](#calling-a-new-auth-route)

## The folder

Everything about signing in is in `src/features/auth/`, except the API client
(`src/lib/api.ts`) and the app shell that starts the session (`src/app/`).

```
src/features/auth/
├── index.ts               what other features may import (store, ProtectedRoute, RequireRole, AUTH_PATHS, apiSession)
├── auth.store.ts          the session: who is signed in, sign in, sign out, tokens
├── types.ts               the API's auth response shapes
├── routes.tsx             the routes
├── api/
│   ├── auth.api.ts        every call to the API's /auth routes
│   ├── keys.ts            the auth query keys (authKeys)
│   ├── useAuthOptions.ts  GET /auth/options: Google on?
│   ├── useSessions.ts     GET /auth/sessions and signing devices out (the account page's Sessions)
│   └── use*.ts            the other settings mutations, one per file: useChangePassword,
│                          useDeleteAccount
├── hooks/
│   ├── useOAuthProviders.ts   the providers both the API and this app know
│   └── useCodeReset.ts    a new password with an emailed code (the reset page and the change-password dialog); the Sessions list reads again after
├── lib/
│   ├── paths.ts           the pages' paths; safeNext(), withFlow(), afterSignIn()
│   ├── access-token.ts    the access token, in memory
│   ├── tab-sync.ts        telling the other tabs
│   ├── sign-out-reason.ts why a session ended, from the API's data.reason
│   ├── sign-out-notice.ts which reasons the sign-in page's banner says, and the toasts for the rest
│   ├── deletion-date.ts   the day an account waiting to be deleted goes, and the days left
│   ├── reset-code.ts      sendResetCode(): "Forgot password?" in the change-password and delete dialogs
│   ├── session-label.ts   a session's name ("Safari · macOS") and when it was last used
│   ├── sign-in-method.ts  the sign-in page's two ways, and the one this browser remembers
│   ├── page-state.ts      what one page hands the next
│   ├── form-problem.ts    an API refusal → a message kept as a key (every auth page, the change-password dialog)
│   ├── form-errors.ts     formatWait(), RateLimitReason
│   ├── username-prefill.ts    the username "complete your account" starts with
│   ├── schemas.ts         newPasswordIssue(): what is wrong with a new password, as a key
│   ├── password-rules.ts  the API's password rules, mirrored
│   ├── oauth.ts           Google: the button's address, the callback's errors
│   └── code-sent.ts       when a code was last emailed (for the timers)
├── pages/                 the eight pages
├── components/            the pieces the pages share (CodeInput, CodeReset among them), the Sessions and
│                          Delete account groups, the change-password, delete and restore dialogs, and the
│                          route guards (ProtectedRoute, GuestOnlyRoute, IncompleteOnlyRoute, RequireRole)
└── __tests__/             unit tests
```

## The files, one by one

**The session**

| File | What it holds |
|---|---|
| [auth.store.ts](../../src/features/auth/auth.store.ts) | `useAuthStore` (zustand): `isAuthenticated`, `isComplete`, `isSigningOut`, `isLoadingAccount`, `deletesAt`, `user`, and `initAuth`, `signIn`, `startSession`, `resumeFromCookie`, `logout`, `getToken`, `refreshToken`, `markIncomplete`, `markComplete`, `markPendingDeletion`, `restoreAccount`, `setRestoreAside`, `takeSignOutReason`, `peekSignOutReason`, `peekDeletesAt`. Inside: one refresh at a time, sign out once, where a sign-out lands ([session.md](./session.md)) |
| [access-token.ts](../../src/features/auth/lib/access-token.ts) | The access token and when it expires, in a module variable: `setAccessToken`, `clearAccessToken`, `accessTokenValidFor(margin)` |
| [tab-sync.ts](../../src/features/auth/lib/tab-sync.ts) | `tellOtherTabs(message)`, `onOtherTab(listener)`, over a `BroadcastChannel` named `auth`: `signed-in` (whose account), `signed-out` (why, and the day for a deletion), `restored`; `tabMessageOf` drops anything else ([session.md](./session.md#several-tabs)) |
| [sign-out-in-flight.ts](../../src/features/auth/lib/sign-out-in-flight.ts) | `trackSignOut(request)`, `untilSignedOut()`: the sign-out request still on its way. **Not now** in the restore dialog leaves the page as typed; signing in again at once must not have its new cookie cleared by the late sign-out answer, so `login`, `email-code/verify`, `reset-password` and `refresh` wait for it (auth.api.ts) |
| [src/lib/before-sign-out.ts](../../src/lib/before-sign-out.ts) | `onBeforeSignOut(flush)`, `flushBeforeSignOut()`, `tokenNow()`: work that must leave before the token is forgotten (a removed photo still in its Undo wait); the store runs it first in `logout` and `setRestoreAside` |
| [sign-out-reason.ts](../../src/features/auth/lib/sign-out-reason.ts) | The `SignOutReason` names, and `signOutReasonOf(error)`: the API's `data.reason` → a reason (`account_deleted` is `account-deleted` with a `deletes_at`, `account-disabled` without); `deletesAtOf(error)`: that `deletes_at` |
| [sign-out-notice.ts](../../src/features/auth/lib/sign-out-notice.ts) | `sessionEndedOf(reason)`: the sign-in page's banner for a session that ended by itself or elsewhere (`SessionEnded`), or null; `isSessionEnded(reason)`; `announceSignOut(reason)`: the toast for the other reason, `account-disabled` |
| [server-ownership.ts](../../src/features/auth/lib/server-ownership.ts) | The port deleting the account asks the servers feature through: `ServerOwnership` (`owned(queryClient)` → `{ blocking, alone }`, `showBlocked(servers, queryClient)`), `OwnedServer`, `connectServerOwnership` (the AppShell), `serverOwnership()` (throws when unconnected), `blockingServers(error)` (`data.servers` of `OWNERSHIP_TRANSFER_REQUIRED`; null when none can be read) ([account-settings.md](./account-settings.md#an-owner-of-servers)) |
| [deletion-date.ts](../../src/features/auth/lib/deletion-date.ts) | `DELETION_WAIT_MS` (14 days); `deletionDate(deletesAt, timeZone?)` (dd/mm/yyyy in both languages); `deletionDaysLeft(deletesAt, now, timeZone?)` (calendar days, at least 1) ([session.md](./session.md#an-account-waiting-to-be-deleted)) |

**Talking to the API**

| File | What it holds |
|---|---|
| [auth.api.ts](../../src/features/auth/api/auth.api.ts) | `authApi`: one method per route ([below](#authapi-call-by-call)). Every request that makes the API send an email carries `language: currentLanguage()` ([src/i18n/index.ts](../../src/i18n/index.ts)) |
| [types.ts](../../src/features/auth/types.ts) | The types of the answers and bodies, taken from the API's OpenAPI document (`TokenResponse`, `EmailCodeSignIn`, `AccountCompletion`, `AuthOptions`, `SessionList`, `SessionInfo`) |
| [useAuthOptions.ts](../../src/features/auth/api/useAuthOptions.ts) | `useAuthOptions()`: `GET /auth/options` once per page load. `providers` (empty while loading or when the API cannot be asked) |
| [oauth.ts](../../src/features/auth/lib/oauth.ts) | `oauthStartUrl(provider, next)` (sent to the API as `?redirect=`, its name); [useOAuthProviders()](../../src/features/auth/hooks/useOAuthProviders.ts) (the providers both the API and this app know: `google`); `oauthFailure(value)` (the callback's `?error=`) |
| [form-problem.ts](../../src/features/auth/lib/form-problem.ts) | `requestFailure(error)` → `RequestFailure` (`type`, `limit`, `passwordRules`, `offline`, `message`); `Message` (a key and its values); `useMessageText()`. Used by every auth page and the change-password dialog ([forms-and-errors.md](./forms-and-errors.md#messages-kept-as-keys)) |
| [form-errors.ts](../../src/features/auth/lib/form-errors.ts) | `RateLimitReason`; `formatWait(seconds)` for every page and dialog ([forms-and-errors.md](./forms-and-errors.md#turning-a-refusal-into-a-message)) |
| [keys.ts](../../src/features/auth/api/keys.ts) | `authKeys`: `all`, `options()`, `sessions()` |
| [useSessions.ts](../../src/features/auth/api/useSessions.ts) | `useSessions()`: `GET /auth/sessions`, read again on mount and on window focus, no retry; `useRevokeSession()`: one device, its row dropped from the cache on success; `useRevokeOtherSessions()`: every other device, the cache left with this one ([account-settings.md](./account-settings.md#sessions)) |
| [useChangePassword.ts](../../src/features/auth/api/useChangePassword.ts) | `useChangePassword()`; on success it invalidates `authKeys.sessions()`, since the other devices were signed out |
| [useDeleteAccount.ts](../../src/features/auth/api/useDeleteAccount.ts) | `useDeleteAccount()`: resolves to `deletesAt`, when the account goes; no error toast (the dialog says what went wrong) |
| [reset-code.ts](../../src/features/auth/lib/reset-code.ts) | `sendResetCode(email)`: emails a reset code (unless one went under a minute ago) and resolves to what went wrong, or null. For **Forgot password?** in the change-password and delete dialogs |
| [session-label.ts](../../src/features/auth/lib/session-label.ts) | `deviceName(session, t)` ("Safari · macOS", or "Unknown browser"); `lastActiveLabel(when, now, t, timeZone?)` ("Today 21:30", "Yesterday 22:15", "Fri, 16/10/2026", or the date alone after a year), in the account's time zone (`settingsQuery`), the browser's until it has loaded |

**Pages and navigation**

| File | What it holds |
|---|---|
| [paths.ts](../../src/features/auth/lib/paths.ts) | `AUTH_PATHS`, `isSignInFlowPage`, `safeNext`, `withFlow` (keeps `?next` and `?invite`), `signInPath(next?, method?)` (`'password'` adds `?method=password`), `afterSignIn(account, search, method?)` with `SignedInAccount` (`completed`, `pendingDeletion`) ([pages-and-flows.md](./pages-and-flows.md#where-the-person-goes-afterwards-next-and-invite)) |
| [page-state.ts](../../src/features/auth/lib/page-state.ts) | `authPageState(email, { from, via })`, `useAuthPageState()` |
| [sign-in-method.ts](../../src/features/auth/lib/sign-in-method.ts) | `SignInMethod` (`'code'` or `'password'`), `METHOD_PARAM` (`?method=`), `signInMethodOf(search)` (the URL's, else the remembered one), `rememberedSignInMethod()`, `rememberSignInMethod(method)` (D-68) |
| [routes.tsx](../../src/features/auth/routes.tsx) | `authRoutes`: the seven pages outside the app, lazily loaded, each wrapped in its guard; `authAppRoutes`: `/settings/account` (`AUTH_PATHS.settings`), and `/settings`, which redirects there with `replace` |
| [ProtectedRoute.tsx](../../src/features/auth/components/ProtectedRoute.tsx) | `ProtectedRoute` (an account waiting to be deleted goes to sign-in, an incomplete one to `/welcome`), `IncompleteOnlyRoute` (guards `/welcome`), `GuestOnlyRoute` (with `explainIfSignedIn`; shows the lazily loaded restore dialog over the page for an account waiting to be deleted), and the "You're already signed in" card |
| [RequireRole.tsx](../../src/features/auth/components/RequireRole.tsx) | `RequireRole`, `useHasRole` |

**Forms**

| File | What it holds |
|---|---|
| [schemas.ts](../../src/features/auth/lib/schemas.ts) | `newPasswordIssue(password, context)`: what is wrong with a new password, as a message key (`auth:passwordRules.<rule>` for a rule the field names, `auth:validation.passwordWeak` for an unmet condition), or `undefined`. Used by welcome, `useCodeReset` and the change-password dialog. There is no "confirm password" check (01 Q14) |
| [useCodeReset.ts](../../src/features/auth/hooks/useCodeReset.ts) | `useCodeReset({ email, onReset, initialFailure })`: the code, the new password, "send again" and every refusal of `POST /auth/reset-password` (`CodePhase`, `Limit`); `onReset` takes up the tokens. Shared by `/reset-password` and the change-password dialog's code mode ([pages-and-flows.md](./pages-and-flows.md#forgot-and-reset-the-password)) |
| [password-rules.ts](../../src/features/auth/lib/password-rules.ts) | `brokenPasswordRules(password, { email, username })`, `rejectedRules(data.rules)`, `GRID_RULES`, `FIELD_RULES`, `passwordFieldRule`, the lengths |
| [code-sent.ts](../../src/features/auth/lib/code-sent.ts) | `recordCodeSent(kind, email)`, `resendAllowedAt(kind, email)` (a moment, or null), `RESEND_AFTER_SECONDS` (60). `kind` is `'sign-in'` or `'password-reset'` |
| [useCountdown.ts](../../src/hooks/useCountdown.ts) | Whole seconds left until a moment (a `Date.now()` time), ticking each second: every "send again" and every limit on the auth pages |
| [useMinuteClock.ts](../../src/hooks/useMinuteClock.ts) | The time now, updated as each minute starts ("time there now" under the time zone on welcome) |
| [username-prefill.ts](../../src/features/auth/lib/username-prefill.ts) | `usernameFromEmail(email)` |

**Pages** (`pages/`)

| File | Path | Covered in |
|---|---|---|
| [SignIn.tsx](../../src/features/auth/pages/SignIn.tsx) | `/login` | [pages-and-flows.md](./pages-and-flows.md#sign-in) |
| [Register.tsx](../../src/features/auth/pages/Register.tsx) | `/register` | [pages-and-flows.md](./pages-and-flows.md#create-an-account) |
| [Verify.tsx](../../src/features/auth/pages/Verify.tsx) | `/verify` | [pages-and-flows.md](./pages-and-flows.md#enter-the-code) |
| [Welcome.tsx](../../src/features/auth/pages/Welcome.tsx) | `/welcome` | [pages-and-flows.md](./pages-and-flows.md#complete-your-account) |
| [ForgotPassword.tsx](../../src/features/auth/pages/ForgotPassword.tsx) | `/forgot-password` | [pages-and-flows.md](./pages-and-flows.md#forgot-and-reset-the-password) |
| [ResetPassword.tsx](../../src/features/auth/pages/ResetPassword.tsx) | `/reset-password` | same |
| [OAuthCallback.tsx](../../src/features/auth/pages/OAuthCallback.tsx) | `/auth/callback` | [pages-and-flows.md](./pages-and-flows.md#continue-with-google) |
| [Settings.tsx](../../src/features/auth/pages/Settings.tsx) | `/settings/account` (S-ME-03, "Account") | [account-settings.md](./account-settings.md) |

**Components** (`components/`)

| File | What it is |
|---|---|
| [AuthCard.tsx](../../src/features/auth/components/AuthCard.tsx) | `AuthCard`, the frame of every sign-in page, and `Notice`, a message in it (`info`, `success`, `error`), still used by `/auth/callback` |
| [PasswordInput.tsx](../../src/features/auth/components/PasswordInput.tsx) | A password field with a show/hide button |
| [PasswordRules.tsx](../../src/features/auth/components/PasswordRules.tsx) | The five conditions under a new-password field (C-22): unmet, met, error |
| [CodeInput.tsx](../../src/features/auth/components/CodeInput.tsx) | Six boxes for an emailed code (C-23), on verify, reset-password and the change-password dialog's code mode; `onComplete` at the sixth digit; states `default`, `verifying`, `error`, `disabled` |
| [OAuthButtons.tsx](../../src/features/auth/components/OAuthButtons.tsx) | The "or" divider, then `children` (the sign-in page's other way), then "Continue with Google" when the API offers it; takes the page's `next`, and `disabled` (a disabled button instead of the link while the form is sent). Nothing when there is neither |
| [SessionsSection.tsx](../../src/features/auth/components/SessionsSection.tsx) | The account page's **Sessions** group: every signed-in device, this one first; **Sign out** on a row, **Sign out the other devices** with a confirm dialog; the loading and failed states ([account-settings.md](./account-settings.md#sessions)) |
| [CodeReset.tsx](../../src/features/auth/components/CodeReset.tsx) | The pieces of `useCodeReset`, each laid out by its user: `ResetCodeField` (the code, with an optional visible label), `ResetPasswordField` (the new password and its conditions), `ResetNotice` (a code limit, a sending limit, or a refusal, first that applies), `ResendLine` ("Send again" and its countdown) |
| [ChangePasswordDialog.tsx](../../src/features/auth/components/ChangePasswordDialog.tsx) | The account page's **Change password** button (`ChangePasswordDialog`) and the dialog itself (`PasswordDialog`): with the current password (`useChangePassword`), or, after **Forgot password?**, with an emailed code (`useCodeReset`, then `startSession`, D-74). `PasswordDialog` is exported for the delete group, which opens it on the code (`startWith`) and takes it back with `onBack` and `onDone` ([account-settings.md](./account-settings.md#change-the-password)) |
| [DeleteAccountSection.tsx](../../src/features/auth/components/DeleteAccountSection.tsx) | The account page's **Delete account** group: the description, the button (which first asks `ServerOwnership` for the servers one owns: any with other members open `delete-blocked-owner` instead), and the dialog, mounted while open ([account-settings.md](./account-settings.md#an-owner-of-servers)) |
| [DeleteAccountDialog.tsx](../../src/features/auth/components/DeleteAccountDialog.tsx) | "Delete your account?": the day the account goes and the servers only they are in (`alone`), then `ConfirmPasswordDialog`; done, `logout('account-deleted', undefined, deletesAt)`; refused with `OWNERSHIP_TRANSFER_REQUIRED`, it closes for `showBlocked` |
| [ConfirmPasswordDialog.tsx](../../src/features/auth/components/ConfirmPasswordDialog.tsx) | The password step before something that cannot be taken back (C-14 `password`): the field, a wrong password (emptied), five in 15 minutes, other refusals (`describeError` for the caller's own), and **Forgot password?**, which puts `PasswordDialog` on the code in its place and comes back empty. Other features get it from the auth index as a `lazy()` component ([code-splitting.md](../code-splitting.md#what-lands-in-the-first-download)) |
| [PendingDeletionDialog.tsx](../../src/features/auth/components/PendingDeletionDialog.tsx) | The restore dialog over a sign-in page (S-AUTH-03 `pending-deletion`), a default export loaded lazily by `GuestOnlyRoute`: **Restore account** (`restoreAccount`) or **Not now** (`setRestoreAside`) ([session.md](./session.md#an-account-waiting-to-be-deleted)) |

`SetPasswordSettings`, `useSignInMethods`, `sign-up-password.ts` and the
deletion-code hook are gone: every account has a password (D-130), so there
is no first password to set and no code to delete an account with.

## Outside the feature folder

| File | Its part in signing in |
|---|---|
| [src/lib/api.ts](../../src/lib/api.ts) | The axios client: adds the token, refreshes and retries once, signs out when the session is over, calls `ApiSession.accountIncomplete()` on `403 ACCOUNT_INCOMPLETE`, and `ApiSession.pendingDeletion(deletesAt)` on `403 ACCOUNT_PENDING_DELETION` ([session.md](./session.md#how-the-api-client-handles-answers)) |
| [src/lib/api-error.ts](../../src/lib/api-error.ts) | Reads the API's error envelope; `getApiErrorMessage` translates a type |
| [src/lib/case-transform.ts](../../src/lib/case-transform.ts) | camelCase in the app, snake_case on the wire |
| [src/lib/safe-storage.ts](../../src/lib/safe-storage.ts) | `localStorage` and `sessionStorage` that never throw (some browsers block them) |
| [src/lib/navigation.ts](../../src/lib/navigation.ts) | `hardNavigate(url)`: the full page load a sign-out ends with |
| [src/lib/query-client.ts](../../src/lib/query-client.ts) | The React Query cache a sign-out clears |
| [src/lib/error-tracking.ts](../../src/lib/error-tracking.ts) | `setErrorTrackingUser(id)`; removes passwords, tokens and codes from error reports |
| [src/app/App.tsx](../../src/app/App.tsx) | Runs `initAuth()` once, with a spinner until it is done, then shows the sign-out toast (only the reasons `isSessionEnded` refuses: the rest are the sign-in page's banner) |
| [src/components/Banner.tsx](../../src/components/Banner.tsx) | `Banner` (C-16): why a session ended, above the sign-in card |
| [src/app/router.tsx](../../src/app/router.tsx) | Puts `authRoutes` in the AuthShell and the signed-in pages behind `ProtectedRoute`; sends `/` to `/study` or `/login`; `/terms` and `/privacy` for everyone |
| [src/app/layout/AuthShell.tsx](../../src/app/layout/AuthShell.tsx) | The frame of the pages outside the app; **Sign out** in its footer on `/welcome` only |
| [src/app/layout/app-shell/MeMenu.tsx](../../src/app/layout/app-shell/MeMenu.tsx) | Your menu, from your avatar at the foot of the rail (Profile, status, Settings, Sign out) |
| [src/features/users/](../../src/features/users/) | The profile page (`/settings/profile`), the Appearance, Notifications and Privacy pages, `useProfile`, `useUsernameAvailability`, `USERNAME_PATTERN` and `displayNameIssue` (used by `/welcome`), `settingsQuery` (the Sessions group reads the account's time zone from it) |
| [src/i18n/index.ts](../../src/i18n/index.ts) | `currentLanguage()`: the language on screen, as the API names it (`vi`, `en`) |
| [src/config/env.ts](../../src/config/env.ts) | `VITE_API_URL`, the only setting sign-in uses |
| `src/i18n/locales/<language>/auth.json`, `api.json` | The pages' texts, and a sentence per API error type |
| `scripts/csp.mjs` | The Content-Security-Policy: the API's address |

## How the routes fit together

[router.tsx](../../src/app/router.tsx) builds one router with
`createBrowserRouter`:

```
AppRoot           NavigationProgress, then the page
├── /             the home page for visitors; /study when signed in   (src/features/public/routes.tsx)
├── /terms, /privacy   the legal pages, for everyone   (src/features/public/pages/Legal.tsx)
├── AuthShell     logo, an error boundary, the page, the language toggle (and Sign out on /welcome)
│   ├── authRoutes     the sign-in pages and /welcome  (src/features/auth/routes.tsx)
│   └── serversInviteRoutes   /invite/:code         (src/features/servers/routes.tsx)
├── ProtectedRoute + AppShell   rail, list column, an error boundary, the page
│   ├── /study                                      (src/pages/Study.tsx)
│   ├── serversChannelRoutes  /channels/:serverId/:channelId?   (src/features/servers/routes.tsx)
│   ├── serversSettingsRoutes /servers/:serverId/settings/:section?, and /:roleId after it
│   ├── authAppRoutes  /settings/account (/settings redirects)   (src/features/auth/routes.tsx)
│   └── usersRoutes    /settings/profile, /settings/appearance, /settings/notifications,
│                      /settings/privacy            (src/features/users/routes.tsx)
└── *             NotFound
```

Each route in the AppShell has `handle: { column }`, which picks the list
column next to the rail.

[App.tsx](../../src/app/App.tsx) shows a spinner until `initAuth()` has
answered, then renders the router. So every guard below already knows whether
the person is signed in on the first render.

## Protecting a page, or part of one

**A page in the app.** Every route in the AppShell's `children` is already
behind its `ProtectedRoute`: export a plain `RouteObject[]` (as
`src/features/users/routes.tsx` does) and add it there in `router.tsx`.

**A group of signed-in pages outside the AppShell:**

```tsx
import { Outlet, type RouteObject } from 'react-router-dom'
import { ProtectedRoute } from '@/features/auth'

export const billingRoutes: RouteObject[] = [
    {
        element: (
            <ProtectedRoute>
                <Outlet />
            </ProtectedRoute>
        ),
        children: [
            { path: '/billing', element: <Billing /> },
            { path: '/billing/invoices', element: <Invoices /> }
        ]
    }
]
```

Then add `...billingRoutes` to `AppRoot`'s children in `router.tsx`. A route
listed *next to* the protected entry instead of in its `children` would be
public.

**One signed-in page:**

```tsx
{ path: '/billing', element: <ProtectedRoute><Billing /></ProtectedRoute> }
```

**A visitor-only page** (the sign-in pages use it):

```tsx
{ path: '/join', element: <GuestOnlyRoute><Join /></GuestOnlyRoute> }
```

**A page for an account that has not done "complete your account"** (only
`/welcome` uses it):

```tsx
{ path: '/welcome', element: <IncompleteOnlyRoute><Welcome /></IncompleteOnlyRoute> }
```

`ProtectedRoute` lets a signed-in person through only once the account is
complete (`isComplete` in the store); an incomplete one goes to
`/welcome?next=<the page>` ([pages-and-flows.md](./pages-and-flows.md#the-gate-an-incomplete-account-sees-only-welcome)).
An account waiting to be deleted (`deletesAt` set) goes to
`/login?next=<the page>`, where `GuestOnlyRoute` keeps the page and shows the
restore dialog over it ([session.md](./session.md#an-account-waiting-to-be-deleted)).

**Part of a page, by role:**

```tsx
import { RequireRole, useHasRole } from '@/features/auth'

<RequireRole role='admin'>
    <DeleteUserButton />
</RequireRole>

<RequireRole role='admin' fallback={<p>Admins only.</p>}>...</RequireRole>

const isAdmin = useHasRole('admin')
```

**Who is signed in:**

```tsx
import { useAuthStore } from '@/features/auth/auth.store'

const user = useAuthStore((state) => state.user) // { id, email?, username?, displayName?, roles } or null
const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
```

For the full profile (avatar, and everything `GET /users/me` returns), use
`useProfile()` from `src/features/users/api/useProfile.ts`; it reads the
cache the sign-in already filled.

**`RequireRole` only hides things.** Anything in the browser can be changed
by the person using it. The API must check the role itself (`@Roles()` on its
route). Roles come from the API's `/users/me`; the first administrator is
made on the API with `pnpm user:promote` (the API starter's
`docs/auth/accounts.md`).

## The store

`useAuthStore` in [auth.store.ts](../../src/features/auth/auth.store.ts).
Read state with a selector (`useAuthStore((s) => s.user)`); outside React,
`useAuthStore.getState()`.

| Member | What it is |
|---|---|
| `isAuthenticated` | A session is in hand |
| `isComplete` | The account has done "complete your account" (D-61). `true` when signed out |
| `isSigningOut` | A sign-out is reloading the app; guards should not send anyone anywhere |
| `isLoadingAccount` | Signed in, profile still on the way: `GuestOnlyRoute` keeps the sign-in page as it is (form as typed) until it knows whether the account waits to be deleted |
| `deletesAt` | When the account goes (ISO 8601), if its owner asked to delete it and has not restored it (D-141); `null` otherwise and when signed out |
| `user` | `{ id, email, username, displayName, roles }`, or `null` |
| `initAuth()` | On page load: restore the session from the cookie, if this browser may have one. Resolves `true` when signed in |
| `signIn(email, password)` | `POST /auth/login`, then start the session. Rejects with the API's error |
| `startSession(tokens, account?)` | Take up a session another route answered with (the emailed code, reset). `account.completed` sets `isComplete` until the profile arrives |
| `resumeFromCookie()` | Take up a session from the cookie alone (after Google). Resolves `false` if there is none |
| `logout(reason?, to?, deletesAt?)` | Sign out here, on the API and in other tabs, then reload at `to` (default: [by reason](./session.md#why-a-session-ended-every-reason)). With `account-deleted`, `deletesAt` (or the last refused refresh's) is kept for the sign-in page's banner |
| `getToken()` | A token for a request: the current one, or a fresh one when it has under a minute left |
| `refreshToken()` | A fresh token now, whatever the age of the current one. `undefined` when the session is over; rejects when the API could not be asked |
| `markIncomplete()` | The API answered `ACCOUNT_INCOMPLETE`: `isComplete` becomes `false` (only while signed in) |
| `markComplete()` | "Complete your account" is done, here or in another tab: `isComplete` becomes `true`, and the profile is fetched again |
| `markPendingDeletion(deletesAt)` | The API answered `ACCOUNT_PENDING_DELETION`: `deletesAt` is set (only while signed in) |
| `restoreAccount()` | **Restore account** in the restore dialog: `POST /auth/account/restore`, `deletesAt` back to `null`, the profile fetched again. Rejects with the API's error |
| `setRestoreAside()` | **Not now** in the restore dialog: forget the session here, tell the other tabs `signed-out`, and call `POST /auth/logout`; no reload, so the page stays as typed |
| `peekDeletesAt()` | The day kept by the last `account-deleted` sign-out, left in place (it goes with the reason) |
| `takeSignOutReason(which?)` | The reason the last sign-out left, removed as it is read. With `which`, only a reason it accepts is taken; another stays for its reader (`App.tsx`'s toasts, the sign-in page's banner) |
| `peekSignOutReason()` | The same reason, left in place: read while rendering, taken in an effect |

## `authApi`, call by call

| Method | Route | Returns |
|---|---|---|
| `login(email, password)` | `POST /auth/login` | tokens |
| `sendEmailCode(email)` | `POST /auth/email-code` (with `language`) | — |
| `verifyEmailCode(email, code)` | `POST /auth/email-code/verify` | tokens and `account: { created, completed }` |
| `completeAccount({ displayName, username, password, timezone, termsAccepted })` | `POST /auth/complete-account` (with `language`; signed in) | — |
| `forgotPassword(email)` | `POST /auth/forgot-password` (with `language`) | — |
| `resetPassword(email, code, password)` | `POST /auth/reset-password` (with `language`) | tokens |
| `options()` | `GET /auth/options` | `{ providers }` |
| `refresh()` | `POST /auth/refresh` | tokens |
| `logout()` | `POST /auth/logout` (5-second timeout) | — |
| `sessions()` | `GET /auth/sessions` | `{ sessions }`, this device first |
| `revokeSession(id)` | `DELETE /auth/sessions/{id}` | — |
| `revokeOtherSessions()` | `DELETE /auth/sessions` | how many sessions ended (the answer's `revoked`) |
| `changePassword(currentPassword, newPassword)` | `POST /auth/change-password` (with `language`) | — |
| `deleteAccount(password)` | `POST /auth/account/delete` (with `language`) | `deletesAt`, when the account goes |
| `restoreAccount()` | `POST /auth/account/restore` | — |

`register`, `verifyEmail`, `resendVerification`, `signInMethods`,
`sendPasswordSetCode`, `setPassword` and `sendAccountDeletionCode` are gone
with the flows that used them, and `logoutEverywhere` (`POST /auth/logout-all`)
with "Sign out everywhere", which the API no longer has: "Sign out the other
devices" replaces it (D-75).

"Tokens" is `{ accessToken, tokenType, expiresIn }`. Which of these send the
bearer token and the cookie: [session.md](./session.md#which-requests-carry-what).
What every route accepts and answers: the API starter's
`docs/auth/api-reference.md`.

## What the app keeps in the browser

| Where | Key | Holds | Set by |
|---|---|---|---|
| memory | (module variable) | the access token | `access-token.ts` |
| `localStorage` | `auth:session` | `"1"`: this browser may be signed in | the store |
| `localStorage` | `auth:sign-in-method` | `code` or `password`: the way of the last sign-in that worked, which `/login` opens on (D-68) | sign-in (password), verify (code) |
| `sessionStorage` | `auth:sign-out-reason` | the reason of the last sign-out, until shown (a toast, or the sign-in page's banner) | the store; a sign-out without a reason removes it |
| `sessionStorage` | `auth:deletes-at` | with the reason `account-deleted`: when the account goes, for the sign-in page's banner | the store (`logout`, or a page load whose refresh was refused); removed with the reason |
| `sessionStorage` | `auth:code-sent:sign-in:<address>`, `auth:code-sent:password-reset:<address>` | when the last code was sent | register, sign-in (by code), verify (send again), forgot-password, reset-password (send again), "Forgot password?" in the change-password and delete dialogs (`sendResetCode`), and the change-password dialog's send again |
| React Query | `['auth', 'options']` | the API's options, for the page load | `useAuthOptions` |
| React Query | `['auth', 'sessions']` | the signed-in devices, on the account page | `useSessions`; changed by the two sign-out hooks, invalidated by `useChangePassword` and by the change-password dialog after a reset by code |
| React Query | `['users', 'profile']` | the profile from `/users/me` | the store at sign-in, `useProfile` |

The refresh cookie is not in this list: the app cannot see it.

## Tests

**Unit tests** (Vitest; `pnpm test` runs them all, `pnpm exec vitest run src/features/auth` only these):

| File | Covers |
|---|---|
| `src/features/auth/__tests__/auth.store.test.ts` | The access token in memory only, never in `localStorage` or `sessionStorage`; a refused refresh ends the session with its reason; an ended session lands on sign-in, by password when the password was changed, and comes back afterwards; each reader (`App.tsx`'s toasts, the sign-in banner) takes only its kind of reason; signing out clears the token and the cached data, tells the other tabs and never lands off-site; a sign-out in another tab followed here; `isComplete` from the profile, or from the code's answer when the profile does not arrive; `markIncomplete` and `markComplete`, and `ACCOUNT_INCOMPLETE` ignored once signed out; an account waiting to be deleted (D-141): `deletesAt` from the profile and cleared once restored, kept when the restore fails, "Not now" signing out here and in other tabs without a reload, a deletion landing on sign-in with its day said once, the day a refused refresh gives kept, `ACCOUNT_PENDING_DELETION` ignored once signed out |
| `src/lib/__tests__/api.test.ts` | The client: the bearer token, refresh and retry once (never twice), sign-out only when the session really ended (not on a 503 or an ordinary 403), a revoked session that takes up a newer one of this browser (a reset in another tab, D-74), `403 ACCOUNT_INCOMPLETE` opens "complete your account" and keeps the session, `403 ACCOUNT_PENDING_DELETION` asks to restore and keeps the session (D-141), the auth routes left alone |
| `src/features/auth/__tests__/pages.test.tsx` | Sign in (S-AUTH-03): opens on the code and sends one, keeping `next` and `invite`; the code way's own words for an empty email; switching to the password and back keeps the email, the URL keeps the way; a password sign-in goes to `next` and is remembered (D-68), and the page opens on the way remembered; an incomplete account to `/welcome`; one message for a wrong password or an unknown address, the password asked again; the address's limits (another address may go on), the network's whatever the address, the code emails' pointing to the password; the banner for a session that ended, said once, on the password when it was changed elsewhere, and a session closed for safety; the email handed to "forgot password". Forgot and reset (S-AUTH-04): the code sent with the address out of the URL, Back to sign in by password, no address goes to step one, the hedged words and nothing sent at six digits, the new password kept when only the code was wrong, the password checked before sending, sending again in the same hedged words, the network's wrong-code limit with the password kept; `/register`: the code sent and `next` / `invite` kept with the address out of the URL, no second email within the minute, the address's and the network's limits, a message that follows the language switch; `/verify`: no address goes to `/register`, sent at the sixth digit, a pasted code, "you already have an account", a wrong code, a dead code and "Send a new code", too many wrong codes, the countdown from the real send time, a refused resend, Back, "Sign in with password", a code that signs in remembered as the way (D-68); Google: never off-site, an incomplete account to `/welcome` with `via: 'google'`; an account waiting to be deleted: the dated banner after a deletion, and a sign-in stopped at the restore dialog with the form as typed (D-141) |
| `src/features/auth/__tests__/welcome.test.tsx` | "Complete your account": the prefilled username, a taken prefill emptied without an error, a name typed that is taken, every wrong field marked and the first focused, the username refused as the password (D-66), the full request then `next`, picking a time zone by searching, `USERNAME_CONFLICT` on submit, another tab finishing first, Google's name filled in |
| `src/features/auth/__tests__/form-problem.test.ts` | `requestFailure`: limits as a moment and a reason, offline, a 5xx, the API's type, the refused password rules; a message words itself again after the language changes; `formatWait` in seconds, minutes and hours |
| `src/features/auth/__tests__/username-prefill.test.ts` | The username made from the email |
| `src/features/auth/__tests__/delete-account.test.tsx` | The Delete account group and dialog (S-ME-03, D-141): the day it goes, 14 days ahead, and nothing before the password; the request, then a sign-out with the API's day; a wrong password under the field; five wrong passwords waited out (D-121); "Forgot password?" sends a code and hands over to the password dialog, whose Back comes back here; the servers one owns (a port the test connects): one with others in shown before any password, the button waiting for the check with the focus kept, a broken check letting go of it, an answer dropped once the page is gone, the ones only they are in named (one in the singular), a 409 giving way to the blocking dialog, one naming no server kept in the dialog |
| `src/features/auth/__tests__/server-ownership.test.ts` | `blockingServers` reads `data.servers` of `OWNERSHIP_TRANSFER_REQUIRED` only; `serverOwnership()` throws when unconnected |
| `src/features/auth/__tests__/deletion-date.test.ts` | The day an account goes: 14 days after the request, written dd/mm/yyyy in the zone asked for; days left counted in calendar days, never 0 |
| `src/features/auth/__tests__/auth-api.test.ts` | A code asked for in the language on screen, without a bearer token; signing in with the code alone; completing the account with the bearer token and the language; deleting with the password |
| `src/features/auth/__tests__/paths.test.ts` | `safeNext` never leaves the site, nor returns to a sign-in page; `withFlow` carries `next` and `invite` only; `afterSignIn`, which keeps an account waiting to be deleted on sign-in, the way it came and the flow kept; `signInPath`, with `?method=password` when asked |
| `src/features/auth/__tests__/sign-out-reason.test.ts` | The API's `data.reason` names what another device did (D-65, D-75); a sign-out from the list of sessions (`revoked`) is worded like an expiry; `account_deleted` with a day (waiting, `account-deleted`) told from one without (gone, `account-disabled`) |
| `src/features/auth/__tests__/change-password-dialog.test.tsx` | The change-password dialog (S-ME-03): the current password and one new one, no second copy (01 Q14); the unmet conditions marked once sent and cleared as the password gets fixed; the username named when the new password is the username (D-66); closed after a change that worked, with the toast and the sessions read again; a wrong current password under its field, focused, the new one kept; five wrong ones waited out with the button off (D-73). Forgot the current password (D-74): a reset code emailed and the code form shown; no second code within the minute, back and forth (L11); the password set with the code and the new session taken up; a failed send explained in the dialog |
| `src/features/auth/__tests__/schemas.test.ts` | `newPasswordIssue`: a good password passes; an unmet condition points at the grid; the email or the username named in the field (D-66); the length cap named in the field |
| `src/features/auth/__tests__/sessions-section.test.tsx` | The Sessions group (S-ME-03, D-75): each device named, this one first and active, the others with their last use and network; one device signed out at once without asking and its row dropped; the row kept when that fails; the question before signing out the other devices, then only this one left; nobody signed out on Cancel; "Only this device is signed in." with no button; **Try again** when the list cannot be loaded |
| `src/features/auth/__tests__/session-label.test.ts` | Today and yesterday with the time in 24 hours; an older day with its weekday and date, over a year the date alone; a clock a little ahead read as now; the English words; the device name, or "Unknown browser" |
| `src/features/auth/__tests__/sign-out-notice.test.ts` | A session that ended by itself or elsewhere left to the sign-in page's banner; an expiry and a session ended from another device worded alike; an account waiting to be deleted left to the banner, which gives the day; a deleted account toasted as an error |
| `src/features/auth/__tests__/ProtectedRoute.test.tsx` | The guards: the whole address kept for after sign-in, no redirect to another site; an incomplete account sent to `/welcome` from the app and from sign-in, keeping `next` and `invite`; `/welcome` for a visitor and for a complete account; an account waiting to be deleted sent from the app to sign in, keeping the page, and kept on sign-in under the restore dialog |
| `src/features/auth/__tests__/RequireRole.test.tsx` | Children for the role, the fallback otherwise |

How they are built: `pages.test.tsx` replaces `authApi` and the store with
stand-ins (`vi.mock`) and renders `authRoutes` in a memory router.
`auth.store.test.ts`
replaces `authApi`, the query client, `hardNavigate`, error tracking and
tab-sync. `api.test.ts` replaces the store. None of them needs the API. If
your shell sets `NODE_ENV=production`, unset it before running them: React's
test helpers need the development build.

**End-to-end tests** (Playwright, `pnpm test:e2e`; [../e2e-testing.md](../e2e-testing.md)):

| Suite | Covers | Needs |
|---|---|---|
| `e2e/account.spec.ts` | Create an account with the emailed code, then complete it (the time zone searched as "tokyo"); a reload keeps the session; a deep link after sign-in (to `/settings/account`, the page headed "Account"), with "This device" first in its Sessions group; reset a forgotten password (the old one refused after); edit the profile (name and bio, a photo cropped and uploaded, then removed once Undo runs out); delete the account from Settings | the API (`E2E_API_URL`, default `http://localhost:8888/api/v1`) and its Mailpit (`E2E_MAILPIT_URL`, default `http://localhost:8025`) |
| `e2e/account-deletion.spec.ts` | Deleting waits 14 days (D-141), two serial tests on an account made through the API: asking to delete signs out this device and another one (a browser context each), both under the dated banner, and the email names the day; signing in again stops at the restore dialog, "Not now" leaves the page signed out with the email typed, then "Restore account" carries on to the page asked for | the API and its Mailpit, as for `account.spec.ts` |
| `e2e/oauth.spec.ts` | The Google button and the API's redirect to Google (PKCE, the state cookie) | the API with Google set up; skipped otherwise |
| `e2e/sessions.spec.ts` | One account on several devices (a browser context each): the list of sessions, signing out one device or the others, changing the password in its dialog, and resetting a forgotten current password by code in the dialog (a second tab of the same browser carries on, another device is sent to sign in) | the API and its Mailpit, as for `account.spec.ts` |

The app is at `E2E_BASE_URL` (default `http://localhost:3001`). Signing in
*at* Google is a manual test: a test has no Google
account. To do it by hand, start both apps with Google set up on the API,
click "Continue with Google" on `/login?next=/settings/profile`, and check you land
on `/welcome` (a new account; complete it) and then on `/settings/profile`, signed in.

## Adding an auth page

Say, a page where a signed-out person confirms a new email address.

1. **The path:** add it to `AUTH_PATHS` in `lib/paths.ts`. Every page there except
   `/settings/account` counts as a sign-in page: `safeNext` never returns to it,
   and a session that ends on it lands on `/login` without a `?next=`.
2. **The page:** a file in `pages/`, with a default export. Build it like
   `Register.tsx`: `AuthCard` for the frame, a react-hook-form form with a zod
   schema whose messages are keys (`'auth:validation.emailRequired'`),
   `FormField` for each field, `requestFailure()` on a refusal and
   `FormMessage` above the button, every message put into words with
   `useMessageText()` ([forms-and-errors.md](./forms-and-errors.md#messages-kept-as-keys)).
3. **The API call:** a method in `authApi` ([below](#calling-a-new-auth-route)).
4. **The route:** in `routes.tsx`, `lazy(() => import(...))`, wrapped in its
   guard: `guestOnly(...)` for visitors, `guestOnlyExplained(...)` if emails
   link to it, `<ProtectedRoute>` for signed-in people with a complete
   account, `<IncompleteOnlyRoute>` for an incomplete one, or nothing (like
   `/auth/callback`).
5. **Where to go next:** carry `?next=` and `?invite=` with `withFlow()`,
   finish with `navigate(afterSignIn(account, search), { replace: true })` if
   the page signs in (`safeNext(next)` otherwise), and hand the address to the
   next page with `authPageState()`, never in the URL. Pass
   `pendingDeletion: deletesAt !== null` from the store in `account`, and the
   email as state, so an account waiting to be deleted lands on `/login`
   under the restore dialog, as on the other sign-in pages.
6. **If it signs in:** call `startSession(tokens, account)` (tokens in the
   answer) or `resumeFromCookie()` (only a cookie).
7. **The texts:** a new block in `auth.json`, in English and Vietnamese (the
   catalogue test fails until both have the same keys).
8. **Tests:** add the page to the list `pages.test.tsx` loads at the top, and a
   `describe` block for what it sends, where it goes, and each refusal.

## Calling a new auth route

In `auth.api.ts`:

```ts
/** Public route: no bearer token; its 401s are answers. */
async confirmNewEmail(code: string): Promise<void> {
    await api.post('/auth/email/confirm', { code }, auth) // auth = { skipAuth: true, withCredentials: true }
},

/** Signed-in route: an ordinary request; the client adds the token. */
async listSessions(): Promise<Session[]> {
    const response = await api.get<ApiEnvelope<Session[]>>('/auth/sessions')
    return response.data.data
},
```

- Write keys in camelCase; the client sends snake_case.
- Use `auth` (skip the token, send the cookie) only for routes the API marks
  public. A signed-in route that sets or clears the cookie needs
  `{ withCredentials: true }` as well.
- Take the types from the API's OpenAPI document (`ApiModel<'...Dto'>`,
  [../api-types.md](../api-types.md)); run `pnpm api:types` after the API
  changes.
- Give every new error type a sentence in `api.json`
  ([forms-and-errors.md](./forms-and-errors.md#messages-and-languages)).
