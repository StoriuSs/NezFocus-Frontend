/** The auth pages' paths, in one place (01-auth.md › Quy ước: URL). */
export const AUTH_PATHS = {
    signIn: '/login',
    register: '/register',
    /** Enter the emailed code: signs up or signs in (S-AUTH-02, D-60). */
    verify: '/verify',
    /** "Complete your account", before anything else in the app (S-ONB-01, D-61). */
    welcome: '/welcome',
    forgotPassword: '/forgot-password',
    resetPassword: '/reset-password',
    /** Where the API sends the browser back after signing in with Google. */
    oauthCallback: '/auth/callback',
    /** S-ME-03, the first settings page; `/settings` opens it (10-settings › URL). */
    settings: '/settings/account'
} as const

/** The pages outside the app, as opposed to the signed-in settings page. */
export function isSignInFlowPage(pathname: string): boolean {
    return Object.values(AUTH_PATHS).some((path) => path !== AUTH_PATHS.settings && pathname === path)
}

/**
 * Where the auth pages send someone who is signed in, unless told otherwise:
 * the Study page, the app's home (D-124).
 */
const DEFAULT_AFTER_SIGN_IN = '/study'

/**
 * A `?next=` value, made safe to navigate to: a path on this site, never an
 * address elsewhere. Without this check, a link to
 * `/login?next=https://evil.example` would send someone to another site
 * straight after they signed in — a phishing page that looks like the next
 * step.
 */
export function safeNext(value: string | null | undefined): string {
    const path = sameSitePath(value)
    // Never back to an auth page: after signing in, /login is a dead end.
    if (!path || isSignInFlowPage(new URL(path, window.location.origin).pathname)) return DEFAULT_AFTER_SIGN_IN
    return path
}

/**
 * `value` as a path on this site (path, query and hash), or undefined when it
 * names another site or is not an address. Read as the browser would:
 * `//evil.example` and `/\evil.example` are addresses elsewhere.
 */
export function sameSitePath(value: string | null | undefined): string | undefined {
    if (!value) return undefined
    try {
        const url = new URL(value, window.location.origin)
        if (url.origin !== window.location.origin) return undefined
        return `${url.pathname}${url.search}${url.hash}`
    } catch {
        return undefined
    }
}

/** An invite code as the API takes it (8–10 letters and digits, REQ-SRV-03). */
const INVITE_CODE = /^[A-Za-z0-9]{8,10}$/

/**
 * Where a finished sign-in flow goes: `?next=`, else the invite waiting in
 * `?invite=` (01 › Lời mời đang chờ, UF-03), else home. The invite page puts
 * a link's `?channel=` in `next`, since `invite` holds the code alone.
 */
export function flowNext(params: URLSearchParams): string {
    return safeNext(flowTarget(params))
}

/**
 * The flow's own destination, unchecked: `?next=`, else the invite page of
 * `?invite=`; undefined when it has neither (home is the reader's default).
 */
export function flowTarget(params: URLSearchParams): string | undefined {
    const invite = params.get('invite')
    // The servers feature's invitePath (SERVERS_PATHS.invite), written out:
    // auth does not import servers, and this file is in the first download.
    const pending = invite && INVITE_CODE.test(invite) ? `/invite/${invite}` : undefined
    return params.get('next') ?? pending
}

/**
 * The flow for a destination `flowTarget` gave: an invite page becomes
 * `?invite=` again (the invite banner reads it), anything else `?next=`.
 * For a sign-in that came back without the note of its flow.
 */
export function flowOf(target: string): string {
    const invite = /^\/invite\/([A-Za-z0-9]{8,10})$/.exec(target)?.[1]
    return `?${new URLSearchParams(invite ? { invite } : { next: target })}`
}

/**
 * The query the auth pages pass from step to step (01-auth.md): `next`, where
 * the visitor was heading, and `invite`, an invite link waiting for them. Any
 * other parameter stays on the page that had it.
 */
const FLOW_PARAMS = ['next', 'invite'] as const

/** `path` with the flow's `?next` / `?invite` taken from `search` (a page's `location.search`). */
export function withFlow(path: string, search: string | URLSearchParams): string {
    const from = typeof search === 'string' ? new URLSearchParams(search) : search
    const kept = new URLSearchParams()
    for (const name of FLOW_PARAMS) {
        const value = from.get(name)
        if (value) kept.set(name, value)
    }
    const query = kept.toString()
    return query ? `${path}?${query}` : path
}

/**
 * The sign-in page, coming back to `next` afterwards; `password` opens it on
 * the password (`?method=password`, S-AUTH-03).
 */
export function signInPath(next?: string, method?: 'password'): string {
    const query = new URLSearchParams()
    if (next) query.set('next', next)
    if (method) query.set('method', method)
    const text = query.toString()
    return text ? `${AUTH_PATHS.signIn}?${text}` : AUTH_PATHS.signIn
}

/** What the route after a sign-in depends on: the auth store's `isComplete` and `deletesAt`. */
export interface SignedInAccount {
    completed: boolean
    /** Asked to be deleted, not restored yet (D-141). */
    pendingDeletion?: boolean
}

/**
 * Where someone goes once signed in (01-auth.md › Điều hướng sau khi vào được
 * tài khoản): an account waiting to be deleted to the sign-in page, where the
 * restore dialog asks first, opened the way they came (`method`, keeping the
 * flow); an incomplete account to "complete your account", keeping the flow;
 * otherwise to `next`, or home. `search` holds `next` / `invite`.
 */
export function afterSignIn(account: SignedInAccount, search: string | URLSearchParams, method?: 'password'): string {
    const params = typeof search === 'string' ? new URLSearchParams(search) : search
    if (account.pendingDeletion) {
        const query = new URLSearchParams(withFlow('', params).slice(1))
        if (method) query.set('method', method)
        return query.size ? `${AUTH_PATHS.signIn}?${query}` : AUTH_PATHS.signIn
    }
    if (!account.completed) return withFlow(AUTH_PATHS.welcome, params)
    return flowNext(params)
}
