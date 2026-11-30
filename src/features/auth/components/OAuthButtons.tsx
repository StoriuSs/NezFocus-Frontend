import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button, buttonVariants } from '@/components/ui/button'
import { FormMessage } from '@/components/form/FormMessage'
import { cn } from '@/lib/utils'
import { flowTarget } from '../lib/paths'
import { oauthStartUrl, recordOAuthDeparture, type OAuthPage, type ShownOAuthFailure } from '../lib/oauth'
import { useOAuthProviders } from '../hooks/useOAuthProviders'

/** Google's "G", in its own colours (Google's sign-in branding guidelines). */
function GoogleMark() {
    return (
        <svg viewBox='0 0 48 48' className='h-4 w-4' aria-hidden>
            <path
                fill='#FFC107'
                d='M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z'
            />
            <path
                fill='#FF3D00'
                d='M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z'
            />
            <path
                fill='#4CAF50'
                d='M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z'
            />
            <path
                fill='#1976D2'
                d='M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z'
            />
        </svg>
    )
}

/**
 * Under the main button of sign-in and sign-up (S-AUTH-05 › G1): the "or"
 * divider, then `children` (S-AUTH-03's other way to sign in), then
 * "Continue with Google" when the API has Google configured. Nothing at all
 * when there is neither.
 *
 * Google is a link, not a button: it leaves the app. While the form is being
 * sent it cannot be followed; a limit on the form does not disable it, since
 * Google does not use those limits.
 *
 * Following it notes `page` and the flow (`?next` / `?invite`) in the tab, so
 * coming back without signing in returns here, and signing in goes on with the
 * flow (G3, G7). The API is also told where to land, for a tab that lost the
 * note. Coming back with a failure, the page passes it as `failure`, said
 * just above the button.
 */
export function OAuthButtons({
    page,
    failure,
    disabled = false,
    children
}: {
    page: OAuthPage
    failure?: ShownOAuthFailure
    disabled?: boolean
    children?: ReactNode
}) {
    const { t } = useTranslation('auth')
    const { search } = useLocation()
    const providers = useOAuthProviders()
    const google = providers.includes('google')
    if (!google && !children) return null

    return (
        <div className='space-y-4'>
            <div className='flex items-center gap-3 text-label text-text-tertiary'>
                <span className='h-px flex-1 bg-border' />
                {t('oauth.or')}
                <span className='h-px flex-1 bg-border' />
            </div>
            {children}
            {google && failure ? <FormMessage tone='danger'>{t(`oauth.errors.${failure}`)}</FormMessage> : null}
            {google && disabled ? (
                // While the form is being sent: not a link to follow (an <a> without href is not one).
                <Button type='button' variant='outline' className='w-full gap-2' disabled>
                    <GoogleMark />
                    {t('oauth.google')}
                </Button>
            ) : google ? (
                <a
                    href={oauthStartUrl('google', flowTarget(new URLSearchParams(search)))}
                    onClick={() => recordOAuthDeparture(page, search)}
                    // Black text, not the blue of `outline`: blue is for the page's main action and links (S-AUTH-05 › Canvas).
                    className={cn(buttonVariants({ variant: 'outline' }), 'w-full gap-2 text-text-primary')}
                >
                    <GoogleMark />
                    {t('oauth.google')}
                </a>
            ) : null}
        </div>
    )
}
