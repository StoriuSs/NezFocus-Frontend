import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { Volume2 } from 'lucide-react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router-dom'
import i18n from '@/i18n'
import { userKeys, type UserSettings } from '@/features/users'
import { installNotices, resetNotices, setTabVisible, type FakeNotification } from '@/test/browser-notices'
import type { InboxPlaces, Notification } from '../types'

const notificationsApi = vi.hoisted(() => ({
    fetchNotifications: vi.fn(() => new Promise(() => undefined)),
    markNotificationsRead: vi.fn(async () => ({ unreadCount: 0 }))
}))
vi.mock('../api/notifications.api', () => notificationsApi)

const { emitRealtimeEvent } = await import('@/features/realtime/lib/realtime-events')
const { default: MentionNotices } = await import('../components/MentionNotices')

const AN_ID = '0193a000-0000-7000-8000-0000000000a1'
const PLACES: InboxPlaces = {
    placeOf: (serverId, channelId) =>
        serverId !== 'nd'
            ? undefined
            : channelId === 'hoi-dap'
              ? { serverName: 'Nhóm đồ án Mobile', channelName: 'hoi-dap' }
              : channelId === 'phong-hoc'
                ? { serverName: 'Nhóm đồ án Mobile', channelName: 'Phòng học', icon: Volume2 }
                : null,
    mentionChannel: () => ({ kind: 'hidden' }),
    messagePath: (serverId, channelId, messageId) => `/channels/${serverId}/${channelId}/${messageId}`,
    inServer: () => true,
    serverPath: (serverId) => `/channels/${serverId}`,
    settingsPath: (serverId) => `/servers/${serverId}/settings`,
    reportsPath: (serverId) => `/servers/${serverId}/settings/reports?tab=open`,
    channelPath: (serverId, channelId) => `/channels/${serverId}/${channelId}`
}
const LAN = { id: 'lan', username: 'lan.pham', displayName: 'Lan', avatarUrl: null }
let made = 0
const item = (more: Partial<Notification> = {}): Notification => ({
    id: `n${++made}`,
    type: 'mention',
    serverId: 'nd',
    channelId: 'hoi-dap',
    messageId: 'm1',
    roleId: null,
    taskId: null,
    note: null,
    call: null,
    report: null,
    task: null,
    server: null,
    reason: 'user',
    actor: LAN,
    message: {
        id: 'm1',
        content: `<@${AN_ID}> mai bạn mang **laptop** giúp nhóm nhé`,
        mentionUsers: [{ id: AN_ID, username: 'an.nguyen', displayName: 'An' }],
        mentionRoles: [],
        files: { count: 0, images: 0 }
    },
    readAt: null,
    createdAt: new Date().toISOString(),
    ...more
})

let client: QueryClient
let fake: typeof FakeNotification
function Where() {
    return <output aria-label='where'>{useLocation().pathname}</output>
}
const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/study']}>
            {children}
            <Where />
        </MemoryRouter>
    </QueryClientProvider>
)
const settings = (more: Partial<UserSettings> = {}) =>
    client.setQueryData(userKeys.settings(), { browserNotifications: true, notifyMentions: true, ...more })
const show = () => render(<MentionNotices places={PLACES} />, { wrapper: Providers })
const arrives = (one: Notification) => act(() => emitRealtimeEvent('notification.created', { notification: one }))
/** Long enough for `showNotice` to ask the other tabs and hear none. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 250))

beforeAll(() => i18n.changeLanguage('vi'))
beforeEach(() => {
    client = new QueryClient()
    settings()
    notificationsApi.markNotificationsRead.mockClear()
    fake = installNotices('granted')
    setTabVisible(false)
})
afterEach(resetNotices)

describe("the browser's notification of a mention (REQ-NOTIF-04 › Được nhắc tới, 06 S-NOTI-02)", () => {
    it('says who, where and the words; a click opens the message, lit up, and marks the item read', async () => {
        show()
        const one = item()
        arrives(one)
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        const shown = fake.shown[0]!
        expect(shown.title).toBe('Lan nhắc tới bạn trong #hoi-dap')
        expect(shown.options).toMatchObject({
            body: '@An mai bạn mang laptop giúp nhóm nhé',
            tag: `notification-${one.id}`
        })

        act(() => shown.click())
        expect(screen.getByLabelText('where')).toHaveTextContent('/channels/nd/hoi-dap/m1')
        await waitFor(() => expect(notificationsApi.markNotificationsRead).toHaveBeenCalledWith({ ids: [one.id] }))
        expect(shown.closed).toBe(true)
    })

    it("names a room's chat without #, says what a wide mention reached, and leaves out where while the servers load", async () => {
        show()
        arrives(item({ channelId: 'phong-hoc', reason: 'everyone' }))
        arrives(item({ serverId: 'khac' }))
        await waitFor(() => expect(fake.shown).toHaveLength(2))
        expect(fake.shown.map((one) => one.title)).toEqual([
            'Lan nhắc tới @everyone trong Phòng học',
            'Lan nhắc tới bạn'
        ])
    })

    it('says none for a reply or another item, a channel no longer viewed, "Được nhắc tới" or all off, or a tab in sight', async () => {
        for (const off of [{ notifyMentions: false }, { browserNotifications: false }]) {
            settings(off)
            const view = show()
            arrives(item())
            await settled()
            view.unmount()
        }
        settings()
        show()
        arrives(item({ type: 'reply', reason: null }))
        arrives(item({ type: 'task_assigned', reason: null }))
        arrives(item({ channelId: 'bi-mat' }))
        setTabVisible(true)
        arrives(item())
        await settled()
        expect(fake.shown).toHaveLength(0)
    })
})
