import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import i18n from '@/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { expectNoA11yViolations } from '@/test/a11y'
import { installNotices, resetNotices } from '@/test/browser-notices'
import { userKeys } from '@/features/users/api/keys'
import type { UserSettings } from '@/features/users/types'

const api = { patch: vi.fn() }
vi.mock('@/lib/api', () => ({ default: api }))

const { default: NotifyAskBanner } = await import('@/features/users/components/NotifyAskBanner')

const settings = {
    browserNotifications: false,
    notificationPromptDismissed: false
} as UserSettings

/** The banner over the account's settings as the AppShell holds them (null: not loaded yet). */
function show(held: Partial<UserSettings> | null = {}) {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    if (held) client.setQueryData(userKeys.settings(), { ...settings, ...held })
    api.patch.mockImplementation((_url: string, changes: Partial<UserSettings>) =>
        Promise.resolve({ data: { data: { ...settings, ...held, ...changes } } })
    )
    render(
        <QueryClientProvider client={client}>
            <TooltipProvider>
                <NotifyAskBanner />
            </TooltipProvider>
        </QueryClientProvider>
    )
}

const words = 'Turn on notifications to know when focus time is up, even from another tab.'

beforeEach(async () => {
    await i18n.changeLanguage('en')
    api.patch.mockReset()
})

afterEach(resetNotices)

describe('the invitation to turn notifications on (06 S-NOTI-02 `ask`, D-100, D-122)', () => {
    it('shows while this browser was never asked; "Turn on" asks it and, allowed, saves the main switch on', async () => {
        const fake = installNotices('default', 'granted')
        const user = userEvent.setup()
        show()
        expect(screen.getByRole('status')).toHaveTextContent(words)

        await user.click(screen.getByRole('button', { name: 'Turn on' }))
        expect(fake.requestPermission).toHaveBeenCalledTimes(1)
        expect(screen.queryByText(words)).not.toBeInTheDocument()
        await waitFor(() =>
            expect(api.patch).toHaveBeenCalledWith('/users/me/settings', { browserNotifications: true })
        )
    })

    it('goes, saving nothing, when the browser then blocks them', async () => {
        const fake = installNotices('default', 'denied')
        const user = userEvent.setup()
        show()
        await user.click(screen.getByRole('button', { name: 'Turn on' }))
        expect(screen.queryByText(words)).not.toBeInTheDocument()
        // The answer and anything after it have run before looking.
        await waitFor(() => expect(fake.requestPermission).toHaveReturned())
        await new Promise((done) => setTimeout(done, 20))
        expect(api.patch).not.toHaveBeenCalled()
    })

    it('✕ dismisses it for the account', async () => {
        const fake = installNotices('default')
        const user = userEvent.setup()
        show()
        await user.click(screen.getByRole('button', { name: 'Dismiss the invitation to turn on notifications' }))
        await waitFor(() =>
            expect(api.patch).toHaveBeenCalledWith('/users/me/settings', { notificationPromptDismissed: true })
        )
        expect(screen.queryByText(words)).not.toBeInTheDocument()
        expect(fake.requestPermission).not.toHaveBeenCalled()
    })

    it('shows whatever the main switch says: it is the account, the permission this browser', () => {
        installNotices('default')
        show({ browserNotifications: true })
        expect(screen.getByText(words)).toBeInTheDocument()
    })

    it.each([
        ['dismissed before', 'default', { notificationPromptDismissed: true }],
        ['allowed in this browser', 'granted', {}],
        ['blocked in this browser', 'denied', {}]
    ] as const)('does not show when %s', (_case, permission, held) => {
        installNotices(permission)
        show(held)
        expect(screen.queryByText(words)).not.toBeInTheDocument()
    })

    it('does not show without the Notification API, nor before the settings are there', () => {
        show()
        expect(screen.queryByText(words)).not.toBeInTheDocument()
        installNotices('default')
        show(null)
        expect(screen.queryByText(words)).not.toBeInTheDocument()
    })

    it('has no accessibility problems', async () => {
        installNotices('default')
        show()
        await expectNoA11yViolations()
    })
})
