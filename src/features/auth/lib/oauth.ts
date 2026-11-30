import { env } from '@/config/env'
import { safeSessionStorage } from '@/lib/safe-storage'
import { withFlow } from './paths'

/**
 * Signing in with another provider (Google) is a page navigation, not an API
 * call: the browser goes to the API, the API sends it on to Google, and Google
 * sends it back to the API, which signs in and redirects to /auth/callback
 * (the API starter's docs/auth/google-sign-in.md).
 */

/** Providers this app has a button for, in the order they are shown. */
export const OAUTH_PROVIDERS = ['google'] as const
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number]

/**
 * Where a "Continue with …" button goes: `next` is where to come back to
 * afterwards. The API calls it `redirect`, and hands it back as `?redirect=`
 * on /auth/callback.
 */
export function oauthStartUrl(provider: OAuthProvider, next?: string | null): string {
    const query = next ? `?${new URLSearchParams({ redirect: next })}` : ''
    return `${env.VITE_API_URL}/auth/${provider}${query}`
}

/** Why a sign-in with a provider did not work, as the API's redirect names it. */
export type OAuthFailure = 'cancelled' | 'failed' | 'email_unverified' | 'account_deleted'

export function oauthFailure(value: string | null): OAuthFailure | null {
    if (value === null) return null
    return value === 'cancelled' || value === 'email_unverified' || value === 'account_deleted' ? value : 'failed'
}

/** A failure the page the button was on says in words: a cancel says nothing (S-AUTH-05 › G3). */
export type ShownOAuthFailure = Exclude<OAuthFailure, 'cancelled'>

export function isShownOAuthFailure(value: unknown): value is ShownOAuthFailure {
    return value === 'failed' || value === 'email_unverified' || value === 'account_deleted'
}

/** The auth pages with a "Continue with Google" button: S-AUTH-03 and S-AUTH-01. */
export type OAuthPage = 'sign-in' | 'register'

/**
 * The page a "Continue with …" left from, and its flow (`?next` / `?invite`,
 * as `withFlow` keeps them): the way back finds both. In the tab's session
 * storage, as the spec says (S-AUTH-05 › G3): Google comes back in the same
 * tab, and another tab's sign-in is not this one's.
 */
export interface OAuthDeparture {
    page: OAuthPage
    /** `''` or `?next=…&invite=…`. */
    flow: string
}

const DEPARTURE_KEY = 'auth:oauth-from'

/** Before following the button: the page and its flow (`search`, the page's `location.search`). */
export function recordOAuthDeparture(page: OAuthPage, search: string): void {
    const departure: OAuthDeparture = { page, flow: withFlow('', search) }
    safeSessionStorage.set(DEPARTURE_KEY, JSON.stringify(departure))
}

/**
 * The departure recorded last, forgotten once read: a later visit to the
 * callback does not find it. Null when there is none, or what is stored is
 * not one (storage can hold anything).
 */
export function takeOAuthDeparture(): OAuthDeparture | null {
    const stored = safeSessionStorage.get(DEPARTURE_KEY)
    safeSessionStorage.remove(DEPARTURE_KEY)
    if (!stored) return null
    try {
        const value = JSON.parse(stored) as Partial<OAuthDeparture> | null
        const page = value?.page === 'register' ? 'register' : value?.page === 'sign-in' ? 'sign-in' : null
        if (!page) return null
        const flow = typeof value?.flow === 'string' ? withFlow('', value.flow) : ''
        return { page, flow }
    } catch {
        return null
    }
}
