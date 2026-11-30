import { lazy } from 'react'
import { Navigate, type RouteObject } from 'react-router-dom'
import { useAuthStore } from '@/features/auth'

const Landing = lazy(() => import('@/features/public/pages/Landing'))
const Legal = lazy(() => import('@/features/public/pages/Legal'))

/**
 * `/` (12 › K1, D-124): a visitor sees the home page; someone signed in goes
 * into the app at the Study page (an account still to complete is sent on
 * to "complete your account" from there), replacing `/` in the history
 * (12 › E16). The app renders routes only once the session is known (App),
 * so the home page never flashes before the move (E1); signing in in another
 * tab moves this one too (E4), as the store changes.
 */
function Home() {
    const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
    return isAuthenticated ? <Navigate to='/study' replace /> : <Landing />
}

/** The pages outside the app (12), for everyone; the text pages never redirect (E3). */
export const publicRoutes: RouteObject[] = [
    { path: '/', element: <Home /> },
    { path: '/terms', element: <Legal document='terms' /> },
    { path: '/privacy', element: <Legal document='privacy' /> }
]
