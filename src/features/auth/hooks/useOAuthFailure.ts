import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { authPageState, useAuthPageState } from '../lib/page-state'
import type { ShownOAuthFailure } from '../lib/oauth'

/**
 * Why Google's return did not sign in, as /auth/callback handed it to this
 * page (S-AUTH-05 › G3), with the way to forget it (the form is sent, or the
 * way in changes). Taken off the history entry once read, as the sign-out
 * banner is taken once shown: a reload or the browser's Back does not say it
 * again. The address handed over stays.
 */
export function useOAuthFailure(): [ShownOAuthFailure | undefined, () => void] {
    const handedOver = useAuthPageState()
    const navigate = useNavigate()
    const { pathname, search } = useLocation()
    const [failure, setFailure] = useState(handedOver.oauthFailure)

    useEffect(() => {
        if (!handedOver.oauthFailure) return
        void navigate(`${pathname}${search}`, { replace: true, state: authPageState(handedOver.email) })
    }, [handedOver.oauthFailure, handedOver.email, navigate, pathname, search])

    return [failure, () => setFailure(undefined)]
}
