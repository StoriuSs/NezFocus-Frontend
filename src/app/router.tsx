import { lazy, Suspense } from 'react'
import { createBrowserRouter, Outlet, type RouteObject } from 'react-router-dom'

import { NavigationProgress } from '@/components/NavigationProgress'
import { PageLoader } from '@/components/PageLoader'
import { RouteErrorPage } from '@/components/RouteErrorPage'
import type { ShellHandle } from '@/components/shell/shell-context'
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute'
import { authAppRoutes, authRoutes } from '@/features/auth/routes'
import { publicRoutes } from '@/features/public/routes'
import {
    serversChannelRoutes,
    serversInviteRoutes,
    serversSettingsRoutes,
    serversTasksRoutes
} from '@/features/servers/routes'
import { socialRoutes } from '@/features/social/routes'
import { usersRoutes } from '@/features/users/routes'

// The two layouts load lazily, each with its own pages: a visitor on the
// sign-in page does not download the AppShell, and the reverse.
const AuthShell = lazy(() => import('@/app/layout/AuthShell'))
const AppShell = lazy(() => import('@/app/layout/app-shell/AppShell'))
const Study = lazy(() => import('@/pages/Study'))
const StudySolo = lazy(() => import('@/pages/StudySolo'))
const StudyStatsPage = lazy(() => import('@/pages/StudyStatsPage'))
const NotFound = lazy(() => import('@/pages/NotFound'))

// Global root: app-wide widgets that sit outside any layout
function AppRoot() {
    return (
        <>
            <NavigationProgress />
            <Suspense fallback={<PageLoader />}>
                <Outlet />
            </Suspense>
        </>
    )
}

const column = (name: ShellHandle['column']) => (routes: RouteObject[]) =>
    routes.map((route) => ({ ...route, handle: { column: name } satisfies ShellHandle }))

/**
 * Error handling is two-tier:
 *  - each layout wraps its page outlet in an ErrorBoundary, so a crashing
 *    page shows an error in place while the rail or the logo keep working.
 *  - `errorElement` on the root catches whatever escapes that — a crash in a
 *    layout itself — with a standalone full-page screen.
 */
export const router = createBrowserRouter([
    {
        element: <AppRoot />,
        errorElement: <RouteErrorPage />,
        children: [
            // The pages outside the app (12): the home page for visitors, the Terms
            // and the Privacy Policy for everyone, signed in or not.
            ...publicRoutes,
            // An invite (S-SRV-03): a visitor's page in the AuthShell; signed in, it opens the app.
            { element: <AuthShell />, children: [...authRoutes, ...serversInviteRoutes] },
            {
                element: (
                    <ProtectedRoute>
                        <AppShell />
                    </ProtectedRoute>
                ),
                children: [
                    ...column('study')([
                        { path: '/study', element: <Study /> },
                        { path: '/study/solo', element: <StudySolo /> },
                        { path: '/study/stats', element: <StudyStatsPage /> }
                    ]),
                    ...column('server')(serversChannelRoutes),
                    ...column('serverSettings')(serversSettingsRoutes),
                    ...column('tasks')(serversTasksRoutes),
                    ...column('messages')(socialRoutes),
                    ...column('settings')([...authAppRoutes, ...usersRoutes])
                ]
            },
            { path: '*', element: <NotFound /> }
        ]
    }
])
