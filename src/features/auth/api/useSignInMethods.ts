import { useQuery } from '@tanstack/react-query'
import { authApi } from './auth.api'
import { authKeys } from './keys'

/**
 * How the signed-in account signs in (D-261), for Settings › Account: the
 * "Google · Linked" row (S-AUTH-05 › G6). A link is only made by signing in
 * with Google, which leaves the app and loads it afresh, so the answer does
 * not go stale while the page is open.
 */
export function useSignInMethods() {
    return useQuery({
        queryKey: authKeys.signInMethods(),
        queryFn: () => authApi.signInMethods()
    })
}
