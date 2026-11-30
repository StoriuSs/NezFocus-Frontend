import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Loader2 } from 'lucide-react'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useAuthStore } from '@/features/auth/auth.store'
import { afterSignIn, AUTH_PATHS, flowOf, withFlow } from '@/features/auth/lib/paths'
import { oauthFailure, takeOAuthDeparture, type OAuthFailure } from '@/features/auth/lib/oauth'
import { authPageState } from '@/features/auth/lib/page-state'

/**
 * Where the API sends the browser back after signing in with Google
 * (S-AUTH-05 `redirecting`, G2): a spinner and one line, gone by `replace`.
 *
 * On success the API has set the refresh cookie and nothing else: this page
 * trades it for an access token, as a reload does, then goes on as every
 * sign-in does (01-auth.md › Điều hướng), with the flow the button's page
 * noted (`?next` / `?invite`), else the API's `?redirect=`.
 *
 * On failure (`?error=`, or a cookie that buys no token) it goes back to the
 * page the button was on, with its flow, saying why above the button; a
 * cancel at Google says nothing (G3).
 */
export default function OAuthCallback() {
    const { t } = useTranslation('auth')
    const [params] = useSearchParams()
    const navigate = useNavigate()
    const resumeFromCookie = useAuthStore((state) => state.resumeFromCookie)
    const started = useRef(false)
    useDocumentTitle(t('oauth.tab'))

    useEffect(() => {
        // Once, even when React runs effects twice in development.
        if (started.current) return
        started.current = true
        const departure = takeOAuthDeparture()
        const redirect = params.get('redirect')
        const flow = departure?.flow ?? (redirect ? flowOf(redirect) : '')

        const goBack = (failure: OAuthFailure) => {
            const page = departure?.page === 'register' ? AUTH_PATHS.register : AUTH_PATHS.signIn
            void navigate(withFlow(page, flow), {
                replace: true,
                state: failure === 'cancelled' ? null : authPageState(undefined, { oauthFailure: failure })
            })
        }

        const failure = oauthFailure(params.get('error'))
        if (failure) return goBack(failure)
        void resumeFromCookie().then((signedIn) => {
            if (!signedIn) return goBack('failed')
            const { isComplete, deletesAt, user } = useAuthStore.getState()
            const account = { completed: isComplete, pendingDeletion: deletesAt !== null }
            void navigate(afterSignIn(account, flow), {
                replace: true,
                state: authPageState(account.pendingDeletion ? user?.email : undefined, { via: 'google' })
            })
        })
    }, [navigate, params, resumeFromCookie])

    return (
        <div role='status' className='flex flex-col items-center gap-3 py-8 text-center'>
            <Loader2 className='size-6 animate-spin text-primary' aria-hidden='true' />
            <p className='text-body text-text-secondary'>{t('oauth.redirecting')}</p>
        </div>
    )
}
