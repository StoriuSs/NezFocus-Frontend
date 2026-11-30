# Data fetching: TanStack Query

Everything the app reads from the API goes through **TanStack Query** (also
called React Query): it caches the answer, shares it between components,
retries what is worth retrying, and refetches when told the data changed.
This page is how the starter uses it.

- [Why not `useEffect` and axios](#why-not-useeffect-and-axios)
- [The words](#the-words)
- [A query](#a-query)
- [Query keys](#query-keys)
- [Mutations and idempotency](#mutations-and-idempotency)
  - [Optimistic saves](#optimistic-saves)
- [Showing API errors](#showing-api-errors)
- [Retries](#retries)
- [What the API client does](#what-the-api-client-does)

## Why not `useEffect` and axios

Fetching in `useEffect` (or Vue's `onMounted`) means writing the loading and
error state by hand in every component, fetching the same thing twice when two
components need it, and handling the race when an older answer arrives after
a newer one. TanStack Query does all of that once.

## The words

| Word | Meaning |
| --- | --- |
| **Query** | Reading data: `useQuery` |
| **Mutation** | Changing data: `useMutation`, or `useIdempotentMutation` here |
| **Query key** | The cache entry's name, an array: `['users', 'profile']` |
| **Query function** | The function that fetches: an axios call |
| **Stale time** | How long an answer counts as fresh before it is fetched again in the background. The default here is 5 minutes |
| **Invalidate** | Mark a cached answer stale, so it is fetched again: what a mutation does after it succeeds |

## A query

Hooks live with the feature that uses them: `src/features/<feature>/api/`
([project-structure.md](./project-structure.md)). The profile, as the starter
fetches it (`src/features/users/api/useProfile.ts`):

```ts
// api/users.api.ts: the request itself
export async function fetchProfile(): Promise<UserProfile> {
    const response = await api.get<ApiEnvelope<UserProfile>>('/users/me')
    return response.data.data // the envelope is { meta, data }
}

// api/useProfile.ts: the query around it
export function useProfile(enabled = true) {
    return useQuery({
        queryKey: userKeys.profile(),
        queryFn: fetchProfile,
        enabled,
        staleTime: 60000 // 1 minute
    })
}
```

NezFocus's `useProfile` adds one thing: while a removed avatar waits out its
"Undo", a `select` hides it (`avatarUrl: null`) for every reader
([state-management.md](./state-management.md#the-stores)).

The request is a function of its own so that code outside React can make the
same one: the auth store calls `fetchProfile()` at sign-in and puts the answer
in this query's cache, so the two can never disagree about what a profile is.

Two things to copy from it:

- **Return `response.data.data`**, not the envelope. Every API answer is
  `{ meta, data }` ([api-types.md](./api-types.md)); components want the
  `data`.
- **`enabled`** turns the query off until it can work: `useProfile(enabled)`
  takes it as a parameter, so a caller that may render for a visitor can hold
  the request back until someone is signed in.

In a component:

```tsx
function ProfileCard() {
    const { data: profile, isPending, isError } = useProfile()

    if (isPending) return <ProfileSkeleton />
    if (isError) return <p>{t('profile.failedToLoad')}</p>

    return <p>Hello {profile.displayName}</p>
}
```

## Query keys

Keys for a feature live in one factory, next to its hooks:
`src/features/users/api/keys.ts`.

```ts
export const userKeys = {
    all: ['users'] as const,
    profile: () => [...userKeys.all, 'profile'] as const,
    settings: () => [...userKeys.all, 'settings'] as const,
    usernameAvailability: (username: string) => [...userKeys.all, 'username-availability', username] as const
}
```

Two `useQuery` calls with the same key share one cache entry — whichever
`queryFn` ran last decides what both see. Defining keys in one place (and
fetching a resource through one hook, like `useProfile`) keeps that from
happening by accident, and makes invalidation hit the right entries.

**Every place that changes a cached list goes through the same hook.** The
cache update (`setQueryData` or `invalidateQueries`) lives in the mutation
hook, never in a component, so an action reachable from two screens keeps
both right: a link revoked from the invite panel leaves the Invites page too,
because both call `useRevokeInvite` (M1 › R1 found the panel calling
`revokeInvite` directly). When adding a mutation, list the query keys whose
answer it changes and update each one in the hook, including the error that
means "already done" (`INVITE_INVALID` on a revoke, `NOT_FOUND_ERROR` on a
change to a channel deleted meanwhile, which reads the list again). The test
of an action reachable from two screens renders both over one query client
and checks the second; the test of one reachable from one screen reads the
cached list after the save, as the channel dialogs' tests do.

A lint rule keeps it so: a feature's `components/` and `pages/` may not
import a value from a `*.api.ts` file or the API client (`@/lib/api`), only
types (`@typescript-eslint/no-restricted-imports` in `eslint.config.js`, M1 ›
R3). It does not see a request function re-exported through a feature's
`index.ts`, so keep those out of it. A look-up that runs on a click rather
than on render is a hook too: `useLookUpInvite`
(`src/features/servers/api/useInvites.ts`) returns a function around
`queryClient.fetchQuery`, under the invite page's key. The sign-in pages are
outside the rule, named one by one: they call `authApi` or the store
themselves, since what follows is the session
([auth/forms-and-errors.md](./auth/forms-and-errors.md#how-an-auth-form-is-built));
the account settings page is held by it.

One piece of work outlives any screen, and so is not a hook: removing an
avatar waits out the toast's **Undo**, then still runs if the page closed,
the tab was closed or the user signed out. `removeAvatarWithUndo`
(`src/features/users/lib/avatar-removal.ts`) calls the API and updates the
profile's cache itself, from the feature's `lib/`, which the rule does not
hold. A voice room is the same (M4, owner's call L3a-a): the tab's link to
LiveKit follows the person to every page, so joining, leaving, the mic,
the camera (with its picture before joining, a `MediaStream`) and sharing a
screen (M4 L5b) live in `src/features/voice/lib/session.ts`, which calls `voice.api.ts` and
writes the voice store; components call it directly, with no hook in
`api/` around it. It changes no query cache: who is in each room comes from
the servers' list (D-205). A moderator's mute, unmute and disconnect (M4
L4b, D-207) are plain mutations, so they follow the rule: `useModerateParticipant`
in `api/`, no cache to change either (the room's list comes back by
`voice_state.updated`), a refusal the query client's Toast.

The auth store writes the profile into this same entry at sign-in
(`queryClient.setQueryData(userKeys.profile(), profile)`), so your menu, the
profile page and "complete your account" need no second request. Signing out
clears the whole cache, so one user's data never shows for the next.

**Sharing a query with another feature.** The account's settings
(`settingsQuery` in `src/features/users/api/settings.api.ts`: key,
`queryFn`, a one-minute `staleTime`) are loaded by the AppShell as the app
opens; inside the users feature they are `useSettings()`. Another feature
only reads that cache, `useQuery({ queryKey: userKeys.settings(), enabled:
false })`, as the Sessions group does for the account's time zone. Exporting
a hook or the options from the users index would put their modules in the
first download ([code-splitting.md](./code-splitting.md#what-lands-in-the-first-download)).
The AppShell reads the query as the app opens (`useAccountSettings`), so the
pages find it in the cache.

## Mutations and idempotency

Backend routes marked `@Idempotent` **require** an `Idempotency-Key` header.
Use `useIdempotentMutation` (`src/hooks/useIdempotentMutation.ts`) instead of
`useMutation` for them — its `mutationFn` receives the key to send. From
`src/features/users/api/useUpdateProfile.ts`:

```ts
export function useUpdateProfile() {
    const queryClient = useQueryClient()
    const { t } = useTranslation('users')

    return useIdempotentMutation({
        mutationFn: async (values: UpdateProfileRequest, idempotencyKey) => {
            await api.patch('/users/me', values, { headers: { 'Idempotency-Key': idempotencyKey } })
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: userKeys.profile() })
            toast.success(t('toasts.profileUpdated'))
        }
        // Failures: one toast from the query client (below), not here.
    })
}
```

What the hook does on success is what every caller wants: the cache and the
toast. What only one screen wants, closing its dialog say, goes to
`mutate()`, as TanStack Query intends:

```ts
// AvatarCropDialog: the crop dialog closes once the picture is saved
upload.mutate(blob, { onSuccess: onClose })
```

`mutate()`'s callbacks are skipped if the component has unmounted by then,
which is what a screen's own reaction should do.

The key represents one **user intent**, not one HTTP attempt:

| Situation | Key |
|---|---|
| Retrying the same payload after a timeout or network error | **Same** — if the first attempt actually succeeded, the server replays its answer instead of doing the work twice |
| Double click while the first request is in flight | **Same request** — the second call joins the first; nothing extra is sent |
| Payload changed (the user edited the form) | **New** — the server keys on the header alone, so reusing it would replay the old answer and drop the edit |
| After a success | **New** — doing the same thing again on purpose runs again |

Don't generate keys in an axios interceptor: it runs once per attempt, so
every retry would carry a fresh key and the server could never recognise a
repeat. `src/lib/api.ts` deliberately leaves the header alone.

Keys come from `generateIdempotencyKey()` (`src/lib/idempotency.ts`), which
falls back to `crypto.getRandomValues` because `crypto.randomUUID` does not
exist on plain-HTTP origins (a deployment opened by LAN IP, say).

Never call `generateIdempotencyKey()` inside a submit handler next to a
`*.api.ts` call: each click then sends a new key, and "Create" again after a
lost answer makes the thing twice (M1 › R1 found three such dialogs). Put
the call in a hook in the feature's `api/` folder built on
`useIdempotentMutation`, as `useCreateChannel` does
(`src/features/servers/api/useChannelLayout.ts`); the test of a dialog that
creates something sends twice after a network error and expects the same key.

One exception: an attempt that runs after its component has closed, like the
"Try again" in the toast left by a server picture that failed to save
(`useCreateServer.ts` › `saveNewServerIcon`). There the key is made once and
handed to each retry in the closure, since the hook went with the dialog
(`CONSTRAINTS.md` › Ngoại lệ E1). The chat's messages on their way are
the other (`outgoingMessages.ts`, E3): they are sent once their channel's
page has closed.

### Optimistic saves

`PATCH /users/me/settings` is not `@Idempotent` (sending the same values
again changes nothing), so the settings pages use a plain `useMutation`:
`useUpdateSettings()` (`src/features/users/api/useUpdateSettings.ts`). Each
switch or choice saves on its own and shows at once:

- `onMutate` cancels the settings query and writes the change into its
  cache, keeping the old value;
- `onSuccess` writes what the API saved and tells the other tabs
  (`tellOtherTabs`, a `BroadcastChannel` in
  `src/features/users/lib/settings-sync.ts`);
- `onError` puts the old value back, reads the settings again (another save
  may have landed), and shows a toast with **Try again**, which sends the
  same change. That toast replaces the app's generic one, so the mutation
  sets `meta: { errorToast: false }` (without it a failed save showed two).

A drag in the channel list saves the same way: `useMoveInLayout`
(`src/features/servers/api/useChannelLayout.ts`) shows the move, puts the
list back and offers **Try again** if it is refused, and reads the list
again when it was refused for being made on an old one (`stale_move`). So
does the welcome channel (`useChooseWelcomeChannel` in
`useServerSettings.ts`). Both take the server in the mutation's variables,
not as the hook's argument: **Try again** resends the variables of the
failed attempt, while the hook's options follow the screen, which may show
another server by then.

**Try again belongs to the hook**, in its `onError`, never in the callbacks
of `mutate()`: those are skipped once the component has unmounted, so a
Try again clicked after leaving the tab would send the change and then say
nothing, whether it worked or failed. Every save-at-once of the server
settings does this (M1 › R3d1): the role switches (`useSaveRoleSwitch`),
taking a role from someone and its Undo (`useTakeRole`), a tick in "+"
(`useSetMemberRole`), the role order (`useReorderRoles`), "Remove timeout"
(`useEndTimeout`) and "Remove picture" (`useRemoveServerIcon`). Their hooks
take the server and role as arguments: the page showing them is keyed by
its path and role, so it never shows another one with the same hook. A
success toast that has to follow the change, "Removed … from …" with Undo
say, is the hook's too, with the names it shows passed in the variables.
A role switch sends a whole permission set, so `useSaveRoleSwitch` takes
one flip (`{ permission, on }`) and sets it on the role as saved when its
turn comes (the role's changes run one after another, `scope`): Try again
then never undoes a switch saved since.

The time zone is not optimistic: it asks first and can be refused for 24
hours, so `TimeZoneSetting` (`src/features/users/components/`) saves it
with its own mutation, `useUpdateTimeZone`
(`src/features/users/api/useUpdateTimeZone.ts`). A `429` with `data.reason: "timezone"` (changed from
another tab or device meanwhile) reads the settings again, so the page shows
the lock, with no toast (it also sets `meta: { errorToast: false }`).

**Reading the settings again** goes through `readSettingsAgain(client)`
(`settings.api.ts`): `fetchQuery({ ...settingsQuery, staleTime: 0 })`, never
`invalidateQueries`. Other features read the settings through
`settingsCache`, whose `queryFn` is `skipToken` (the rail's MeMenu is one,
on every page). The query keeps the options of the reader that drew last,
so when that one is a cache reader an invalidation finds no fetch to run and
nothing is read: another device's time zone stayed on the page after the
`429` (seen in the settings e2e during M7 L4a). `useUpdateSettings`,
`useUpdateTimeZone` and `useChoosePresence` use it.

**A form that shows its own errors** (field by field) calls the hook's
`mutateAsync` in a `try`, and the hook sets `meta: { errorToast: false }` so
the failure is not toasted as well. The auth settings do this
(`src/features/auth/api/useChangePassword.ts`, `useDeleteAccount.ts`), so
the component only decides where each error shows.

## Showing API errors

**A failed mutation already shows a toast.** The query client's
`MutationCache` (`src/lib/query-client.ts`) shows one translated error toast
for every mutation that fails. So:

- **Don't add `toast.error` in a mutation's `onError`** — the user would see
  the message twice. Keep `onError` for side effects (resetting a field,
  branching on a type).
- **When the screen shows the error itself** (a message under a field), opt
  out: `meta: { errorToast: false }` on the mutation.
- **For a different fallback message**: `meta: { errorFallbackKey: 'api:SOME_KEY' }`.
- **About something just let go of, no toast**: a server one was removed
  from or that was deleted, a channel gone or gone private, a message read
  in one. `forgetServerData` and `forgetChannels` note their ids in
  `src/lib/gone-places.ts` for two minutes; a mutation failing on a request
  whose path holds one of them says nothing, as the dialog or Toast that said
  it went has said enough (11 S-MOD-02 E9). Nothing to add in a hook.

Failed **queries** show no toast: the component has `isError` and decides.
A page that throws to its error boundary does so only when it has **no data**
(`if (query.data === undefined) throw query.error`), not on `isError`: a
failed re-read (back to the tab, after a kick, after a role save) leaves
`isError` true with the last data kept, and the page should stay on it
(`ChannelPage`, `ServerSettingsPage`, `RoleEditor`).

Error answers use the same envelope as successes, and their identity is in
`meta`:

```json
{ "meta": { "code": "409200", "type": "USERNAME_CONFLICT", "message": "…", "request_id": "…" }, "data": { … } }
```

`getApiErrorMessage(error)` (`src/lib/api-error.ts`) looks up
`api:<meta.type>` in `src/i18n/locales/*/api.json`, so messages are in the
user's language; unknown types fall back to `GENERIC_ERROR` (or a key you
pass). A request that got no answer maps to `NETWORK_ERROR`. The server's
`meta.message` is English text for developers and is never shown.

When the backend adds an error type, add the same key to **both**
`en/api.json` and `vi/api.json` — a test fails if the two catalogues differ.

To branch on a specific error, use `getApiErrorType(error)`:

```ts
useIdempotentMutation({
    mutationFn: …,
    meta: { errorToast: false }, // this screen shows the error under the field
    onError: (error) => {
        if (getApiErrorType(error) === 'USERNAME_CONFLICT') setError('username', { message: t('…') })
        else toast.error(getApiErrorMessage(error))
    }
})
```

The auth pages go one step further, with field errors and `Retry-After`
waits: [auth/forms-and-errors.md](./auth/forms-and-errors.md).

## Retries

Queries retry once, and only for failures a retry can fix: no answer at all,
`408`, `429` and `5xx` (`shouldRetryQuery` in `src/lib/query-client.ts`). A
`401`, `403`, `404` or `422` fails the same way every time, so retrying only
delays the error. Mutations don't retry by themselves. Queries are not
refetched when the window regains focus (`refetchOnWindowFocus: false`); the
server list neither, since M2 keeps it live by the socket (see below, D-178).

## Kept live by the socket

A channel's history (`useChannelMessages`, `src/features/messaging/api/`)
is read once and never again on its own (`staleTime: Infinity`): socket
events change the cache instead (ARCHITECTURE 10.2). `liveMessages.ts`
listens through realtime's `onRealtimeEvent`, once per query client:
`message.created` goes into its channel's history if that history is
loaded, `message.updated` swaps a message in (and the reply lines quoting
it), `message.deleted` takes it out (its reply lines then say it was
deleted), `message.bulk_deleted` does the same for each id of a ban's batch
(D-181; the pins panel and the read states too), and each `ready` (the socket live again) reads what every loaded
history missed with `after=<newest id>`; more than 100 missed and the
history starts over from the newest page. The changes themselves are pure
functions (`lib/message-cache.ts`), tested without React.

Reactions and pins (SRS 1.71) are kept live the same way. A history page
holds each message's reactions as this person sees them (`me`); events and
the send / edit answers do not carry them, so an edit keeps the reactions
and the pin the list holds. `reaction.added` / `reaction.removed` count an
emoji on its message (the reader's own marked as theirs), `pins.updated`
marks the message and, for a new pin, reads the channel's pins again
(`messageKeys.pins`, its card needs the message as the reader sees it); an
unpin, an edit or a deletion changes the pins in place (`lib/pin-cache.ts`).
Each `ready` reads the pins again: pins and unpins may have been missed.

Giving an emoji (`useReactions`) shows at once. The requests of a channel go
one after another (a mutation `scope`), and once all the clicks on one
emoji have answered, its chip is set to what the server has, as far as the
answers tell: a refusal puts that back, not the click before. The event of
one's own click comes back and changes nothing more. Pinning
(`usePinMessage`) waits for the answer; who reacted (`useReactors`) is read
each time a chip's Tooltip opens.

How far the reader has read (REQ-MSG-09, D-173) is one query for every
text channel they may view (`useReadStates`, `GET /me/read-states`), read
once and kept live the same way (`liveReadStates.ts`, pure changes in
`lib/read-state-cache.ts`). A message from someone else after the mark adds
one unread, and one mention when it is about the reader; one's own, and a
system message about oneself, add nothing (the backend marks one's own as
read, D-173). What the client cannot count (a role mention: whose roles are
the server's to say; a deletion after the mark; a channel with no state
yet) reads the list again a second later, once for a burst, and so does
each `ready`. A state, from `read_state.updated` (the reader's other tabs),
an ack's answer or the list read again, is kept only when its mark is not
behind the one held: two marks close together may come back out of order.
The rail, the channel list and the tab title select their share of it.

Marking read (`useAckChannel`, D-46) moves the mark in the cache at once
(and clears the counts when it reached the newest message), sends one mark
at a time with only the newest waiting, and takes the backend's counts when
it answers. A failure puts the mark back and reads the list again, without
a toast: the next message seen tries again.

Sending (`useSendMessage`, over `api/outgoingMessages.ts`) puts the message
in the cache at once with a nonce and swaps it for the saved copy (the
answer or the event, whichever comes first, taken in once). One at a time
per channel, in the order typed; a 429 waits out `Retry-After` and goes
again by itself, no network waits for the browser to be back online (or the
socket to be live again), anything else is `failed` with "Try again" (the
same nonce, so never twice) and "Discard". The row says what happened, so
there is no error toast. The queue runs outside React, so a message keeps
going once its channel is left (S-CHAT-04): its files uploading, a limit
waited out, the network waited for. With no hook left to hold it, each
message keeps its own Idempotency-Key until saved, a new one when its body
changes (CONSTRAINTS.md › E3).

Editing and deleting (`useEditMessage`, `useDeleteMessage`) change the
cache with the answer, then the event brings the same change, which changes
nothing. A `NOT_FOUND` means the message went meanwhile: it leaves the list
(the open editor closes with "This message was deleted", once, and not for
one's own delete); any other failure is a Toast. A send answered
`NOT_FOUND` for a nonce whose message was deleted meanwhile drops the copy
on its way, without a word (REQ-MSG-10).

A message link (D-48) opens its channel at that message. A history not read
yet starts with the page around it (`around=<id>`, the first page param);
one already held that lacks it becomes that page (`useMessageJump`, which
also takes the history back to its newest page). Such a history stops short
of the newest messages (`hasMoreAfter`): newer pages are read on scrolling
down (`after=<newest id>`, `getNextPageParam`), the socket's new messages
are not added at its end (they would hide the ones in between), and a
catch-up after a reconnect leaves it alone; once it holds the newest page
again, it catches up once, so a message saved while that page was read is
not lost. Going to a message or back to the newest first cancels a page
still being read (it would put the old pages back). Sending from it, or ↓,
goes back to the newest page first (the composer keeps the text if that
fails), and a channel left that way opens at its newest messages next time.
The backend answers `around` for a deleted message too, with the messages
near where it was: the chat sees the id missing and opens at the newest
messages with "This message was deleted". A message being edited or replied
to counts as deleted only when missing from the part of the channel the
history holds (`isGoneFrom`), not when the list went elsewhere.

The member panel (`useMemberPanel`, `src/features/servers/api/`, D-175)
reads two lists: everyone online, page after page in one query, and the
offline ones as an infinite query of 100. `presence.updated` patches a dot
in place while the member stays online, `activity.updated` the activity
line in whichever group holds them (D-252); one moving between the groups (or
not listed yet) has both read again, once, a second after the first change
of a burst, and so does each `ready` and each opening of the panel
(`staleTime: 0`: it heard nothing while closed). One's own presence
(`useOwnPresence`, `src/features/realtime/`) is cached data never fetched
(`skipToken`): `ready` writes it, `presence.updated` about oneself changes
it. Who is typing is not cached data:
`useTyping` keeps it in component state for 10 seconds per person.

## A Task Board, kept live

A channel's Task Board (S-TASK-01, `src/features/tasks/api/`) is read once
(`useOpenTasks`: the tasks not done and how many are done; `useDoneTasks`:
the done ones, 50 a page, read once the group opens) and never again on its
own: `liveTasks.ts` takes `task.created` and `task.updated`, which carry the
whole task, into place, and `task.deleted` out (D-163: every socket that
views the channel hears them, board open or not; a board not read is not
touched). Each write answers with the task (D-191), which goes in the same
way (`rememberTask`), so the event of one's own write, coming after,
changes nothing: a copy no newer (`updatedAt`) than the one held is left
out. A search's boards read again instead, the matching being the
server's (D-97). Each `ready` reads every board again.

A task's detail (S-TASK-02) reads `taskKeys.one(id)` (`useTask`): at once
from a board in the cache that holds it (`heldTask`), and again each time it
opens, for whether its people still view the channel (D-194); its history
(`taskKeys.history(id)`) is read again after each change `rememberTask`
takes in. Who views a server's channels changes with no task event (a role,
a channel made private, a member leaving): the signals of D-178 for that
server (`STANDING` in `liveTasks.ts`) read its tasks held in the cache again,
gathered and spread like the servers' reads, so "Mất quyền xem kênh" follows
and a detail one may no longer view closes. A deleted task tells an open
detail through `onTaskDeleted`, so it closes with its own words.

The To-do page (S-TASK-04) reads `taskKeys.mineOpen(server, search)`
(`useMyTasks`: one's tasks not done, each in the group the server put it in
by the account's time zone, with `doneCount` and `dueCount`) and
`taskKeys.mineDone(server, search)` (`useMyDoneTasks`, 50 a page). The
server groups them (D-186), so they are never patched: `rememberTask` and
`forgetTask` read them again when the task is one's own (given to one, or
made by one for no one) or one of them holds it, and every `STANDING`
signal reads them all again (a channel coming into sight may bring tasks no
list holds). The rail's badge (`useDueTaskCount`) reads the list of every
server, the page's "Tất cả việc", and `useMidnightReload` reads them all
again when the day or the zone changes (D-196).

A status set from the box or the row's menu shows at once; the row and its
group's count stand still while the Toast with "Hoàn tác" shows (8 s, one
per task), held in `held-tasks.store.ts`, the Toast keyed by the task's id
(`useStatusChange`). Its refusal puts the box back, with the Toast the spec
words for a full channel, else the API's. The form's refusals are its own
(`lib/task-errors.ts`, FormMessage): those writes say `errorToast: false`.
Deleting a task already gone counts as done.

## The inbox, kept live

One's inbox (S-NOTI-01, `src/features/notifications/api/`) is one infinite
query, `notificationKeys.inbox()` (`useInbox`: 30 items a page by cursor,
newest first, the first page with the unread count of the channels one
views). The rail reads its first page at once for the badge
(`useUnreadNotificationCount`), and it is never read again on its own:
`liveNotifications.ts` puts `notification.created` in its place (once: the
inbox read again may hold it), marks items read on `notification.read` (one's
other tabs, or the channel read, D-199) and takes items out on
`notification.deleted` (by id, or, for a task deleted, every item of that
`taskId`, D-200), each taking the count the event carries; the changes
are pure functions (`lib/inbox-cache.ts`). Each `ready` reads it again, and
so do the signals after which the channels one views may change (`STANDING`,
gathered and spread like the tasks'): the API leaves out the items of a
channel one no longer views (REQ-NOTIF-03).

Marking read (`useMarkNotificationsRead`: one item, or "Đọc hết" up to the
newest item held) stops any read of the inbox on its way, then takes the
dots and the count down at once. The count after comes with the
`notification.read` the API sends for every mark, in order with the other
events; the answer's own count is left, as an item created meanwhile would
be counted out of it. A failure reads the inbox again, with no toast
(`errorToast: false`), as marking a channel read does. A page whose items
events took out keeps its cursor (`nextCursor`), so the list does not end
early. Clicking an item of a channel no longer in the servers
list takes that channel's items out at once (`hideChannelItems`). The open
inbox marks the kicks and bans it holds read (they have nowhere to open, 06 ›
Luật hộp thư), unless offline.

## Friends, kept live

Friends, requests both ways and the people one blocked (S-DM-02, D-242) are
one query, `socialKeys.relationships()` (`useRelationships`,
`src/features/social/api/`), read once as the AppShell opens (`GET
/me/relationships`, no pages) and never again on its own (`staleTime:
Infinity`): the Friends page lists, sorts and searches it in place, and the
messages column counts the requests waiting from it. `liveRelationships.ts`
puts `relationship.added` / `relationship.updated` in place, takes the person
of `relationship.removed` out and moves a friend's dot on `presence.updated`
(presence is held for friends only), and a friend's study activity on
`activity.updated`, in the profile held of them too (D-252); each `ready`
reads it again. The
changes are pure functions (`lib/relationship-cache.ts`).

Every change goes through the hooks of `useRelationshipActions.ts`, from the
Friends page and the inbox alike: each puts the answer in the list (`none`
takes the person out), the event of the same change coming after changes
nothing more. Sending (by username) and accepting are `@Idempotent`
(`useIdempotentMutation`); an accept answered `NOT_FOUND_ERROR` (the request
gone meanwhile) takes the request out too. The words each screen says once
done (a Toast) are the screen's: the hooks are in the AppShell's download.
The Privacy page counts the people blocked from the same query, lent through
the `BlockList` port the AppShell connects (users cannot import social); the
read states (messaging, outside React) ask it too (`isBlockedIn`): a message
heard from someone I blocked is never unread, as `GET /me/read-states` counts
it (D-250). A server's chat folds their messages: the channel page hands the
chat whom I blocked (`useBlockedIds`, a set kept the same while they are).

## DMs, kept live

My DMs (S-DM-01, D-244) are one query too, `socialKeys.dms()` (`useDms`,
read as the AppShell opens: `GET /me/dms`, `staleTime: Infinity`), the
messages column's rows and each DM's page reading their share
(`useDmList(select)`). `liveDms.ts` puts `dm.created` / `dm.updated` from
my other tabs in place (`shown: false` takes the DM out, its read state
too), makes a message in a DM held its last one (an edit of the last one
changes its words, a deletion of it reads the list again), moves the dot on
`presence.updated`, changes the activity line on `activity.updated`, and reads the list again on `relationship.*` (whether I
may message someone may change) and each `ready`. Unread counts are not in
it: they are the read states' (`GET /me/read-states`, a DM's with no
server), which the rail's 💬 Badge and the tab title read
(`useDmUnread`). A DM coming back to the list (a message after I closed
it, or someone new writing first) is first heard by the read states (a
channel they do not hold reads them again); `useDms` reads the DM list
again when they hold a DM it has not, once per DM while they hold it.
Closing a DM (`useCloseDm`) takes its row and its read state out at once,
so its next message brings it back. Opening one (`POST /me/dms`,
`@Idempotent`) puts the answer in the list; "Message" goes straight to a
DM held (`useMessagePerson`). The last message keeps a system message's
`systemData`, so a call's row says how it went (messaging's `callEndedOf`,
D-250). A message refused in a DM (CANNOT_MESSAGE_USER) is `refused`, not
`failed`: the chat tells the page (`dm.onRefused`), which reads the list
again. The changes are pure functions (`lib/dm-list.ts`).

## Calls, kept live

My calls (09 S-CALL-01 / 02, D-245, D-255) are one query, `socialKeys.call()`
(`useMyCall`, read as the AppShell opens through `CallWatch`: `GET /me/call`,
`{ current, incoming }`, `staleTime: Infinity`; not part of `ready`, D-242).
`liveCalls.ts` hands every `call.ringing` / `call.updated` / `call.ended`,
and each command's answer, to `callHeard` (`lib/call-session.ts`), which
places the call (`withCall` of `lib/call-cache.ts`: ringing to me among
the incoming ones, made or answered as the current one, over in neither)
and drops a word of a call already known to be over (`stillNews`, L4a B6:
two events of one call may come out of order). Each `ready` reads the query
again and lets go of a call this tab held that is no longer there.

What this tab does with its call is not server state: `call.store.ts`
(Zustand) holds the call it made or answered, its phase (`calling`,
`joining`, `connected`, `reconnecting`), its mic and camera, the LiveKit
room, the result the page shows for a few seconds and a one-off notice
(missed, answered in another tab) for `CallWatch` to say; the link itself
lives in `call-session.ts`, outside React, as a voice room's does.
Reconnecting for 30 seconds ends the call on this tab ("Mất kết nối")
without waiting for its word, which never comes with no network: as a word
of the call itself, so my calls no longer hold it; its real word, or a read
of my calls still holding it before the backend's own 30 seconds, changes
nothing here (D-255 7f). Whether another tab holds the
account's call is read from the query against the store
(`useCallElsewhere`). The id
of the call this tab holds is in its session storage (`call-keep.ts`): a
reload goes back into it, another tab never does. `POST /dms/{id}/calls`
is `@Idempotent` (`useCallPress` sends it through `useIdempotentMutation`).

A DM's profile panel (C-50, D-251) draws the person, their dot and whether
I may message them from the DM, where we stand from the relationships (so
its Tag, its button and the `not-friend` strip follow every change), and
only the bio and the servers we share from `GET /users/{id}/profile`
(`usePersonProfile`, `socialKeys.profile(id)`, `staleTime: 0` and
`refetchOnWindowFocus`: nothing keeps them live, so they are read again
each time the panel shows and when the window comes back, the one held
showing meanwhile; a change of relationship puts its type in it). While
the relationships are not read, the panel and the strip offer nothing. "Add friend" there is `PUT
/me/relationships/{id}` (`useRequestFriend`, no note, the same answer when
sent twice), its answer in the relationships as the other hooks'.

## The servers, kept live

Socket events about a server (`server.*`, `channel.*`, `category.*`,
`role.*`, `member.*`, `invite.*`, `ban.deleted`) name only the server
(D-178): each person sees a server their own way (private channels, the
permission bits the API works out), so `listenForServers`
(`src/features/servers/api/liveServers.ts`) reads that one server again
(`GET /servers/{id}`) into its place in the list, once for events close
together and at a random moment within half a second, so a server's
members do not all ask at once. The lists of that server the event touches
(invites, roles, members, bans) are marked old, so the open ones are read
again. Channels no longer listed take their histories with them
(`forgetChannels` of messaging: their trays and messages on their way stop
too). `ready` reads everything again.

A server deleted, or one they were kicked or banned from (`member.left` on
their own tabs, with `removed_by`), leaves at once; the page on it goes to
the next server on the rail (`useGoneServerPath`), then they are told: a
Toast for a deletion, the dialog of 11 S-MOD-02 for a removal (queued in
`server-removals.store.ts`, one at a time). The channel open on a page,
deleted or no longer seen, goes to the first text channel with a Toast (02
`channel-removed`); what is typed in a channel let go goes with its history.

Screens open on something that changes keep up from the cache, with no
listener of their own (04 SET-EDGE, 03 SRV-EDGE): a settings page whose
permission went moves away (`ServerSettingsPage`), a role, channel or
category deleted closes its page or dialog with a Toast naming it, a channel
lifted for a move is let go, a moderation dialog reads the person as last
listed (`blockedOn`), and the channel settings form takes new values into
the fields not touched (`values` with `keepDirtyValues`).

A voice room's study session is on its room in that list (`focusSession`,
D-220) and changes at once, with no read: the study feature hears
`focus_session.*` and takes each command's answer (`listenForSessions`, a
port), and hands each state later than the last (D-225: the same session's
higher `version`, or a session started later) to `liveServers.ts`, which
writes it on the room (`withRoomSession`), none once ended, and keeps it over
a read begun before it, as it does a room's people.

## A server one is no longer in

Besides the events, the app learns that someone was kicked, banned, or saw
their server deleted from requests (D-143), and from the list read again
once the socket is back.
`src/features/servers/hooks/useServerGoneWatch.ts`, run once by the AppShell,
starts `listenForServers` with the Toasts it shows, and listens to the query
cache and the mutation cache (`getQueryCache().subscribe`,
`getMutationCache().subscribe`):

- a request under `/servers/{id}` refused with `NOT_FOUND_ERROR` reads the
  server list again (`notFoundServerId` in `lib/membership.ts`). The error
  alone cannot say the server is gone: the API answers the same for a gone
  channel, role or member (NFR-SEC-05). The list decides;
- a list read from the API that no longer has a server the last one had
  lets go of what was read about it; the page on it goes to the next server
  on the rail. It says nothing: until M3 it said "You are no longer in
  {server}" (D-179), now the inbox says it.

Kicked or banned while away (no tab connected, D-187), the inbox has an
unread `moderation` item for it. `useRemovedWhileAway` (same folder, run by
the AppShell) reads those items (`useUnreadRemovals` of notifications) with
the server list, and says each server not in the list any more in a Toast
"You are no longer in {server}" with **View**, which opens the inbox
(`openInbox`), where the item is read (11 S-MOD-02 › H1): once per item in a
tab, taken away once the item is read elsewhere; none while the inbox is
open, for a server whose dialog the tab shows or showed, nor for a server in
the list again (joined from a new invite), judged by a list read after the
item was made, so a list held from before the socket came back is waited out.

Leaving or deleting one oneself takes it out with `setQueryData`, which React
Query marks `manual`: the watch moves on, the leaving having let go of its
data already. The order there
matters: the hook awaits the page's move first
(`useMoveAwayFrom`, `navigate(..., { flushSync: true })`), then changes the
cache. The move must be on screen before the cache change is drawn, or the
page of the server just gone sends everyone to /study; `flushSync` says so
whatever the router does with its moves (it no longer makes them transitions,
`src/app/AppRouter.tsx`). Handing a server over
does the same before the new list goes in, so a settings page no longer
theirs moves without "You no longer have access".

## What the API client does

`src/lib/api.ts`, the axios instance every hook uses:

1. **Attaches the access token** when someone is signed in, refreshing it
   first when it is about to expire.
2. **Converts the casing**: JSON bodies and query parameters go out in
   `snake_case`, answers come back in `camelCase`. `FormData`, `Blob` and
   other non-JSON bodies pass through untouched (`src/lib/case-transform.ts`).
3. **Handles the API ending a session**: a `401` with `AUTH_TOKEN_EXPIRED`,
   `AUTH_TOKEN_INVALID` or `AUTH_TOKEN_REVOKED` (another tab may have left a
   newer session in the shared cookie, D-74) is refreshed and retried once; a
   `401` a refresh
   cannot fix, or a `403` with `AUTH_ACCOUNT_DISABLED`, signs out. Any other
   `403` is the page's to handle ([auth/session.md](./auth/session.md)).
4. **Leaves the auth routes alone**: calls to `/auth/*` that sign in or
   refresh are made with `skipAuth` (no token, and their `401` is an answer,
   such as a wrong password) and `withCredentials` (so the refresh cookie
   crosses from the API's origin).
