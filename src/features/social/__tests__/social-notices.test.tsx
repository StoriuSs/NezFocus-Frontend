import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router-dom'
import i18n from '@/i18n'
import { userKeys, type UserSettings } from '@/features/users'
import { installNotices, resetNotices, setTabVisible, type FakeNotification } from '@/test/browser-notices'
import type { Call, Dm, DmLastMessage, Relationship } from '../types'

// No read ever answers: each test puts what it needs in the cache.
vi.mock('@/lib/api', () => ({ default: { get: vi.fn(() => new Promise(() => undefined)) } }))

const { emitRealtimeEvent } = await import('@/features/realtime/lib/realtime-events')
const { connectChatLinks } = await import('../lib/chat-links')
const { socialKeys } = await import('../api/keys')
const { relationshipsQuery } = await import('../api/useRelationships')
const { DM_NEWS_MS, dmNews, dmNoticeText } = await import('../lib/dm-notice')
const { default: SocialNotices } = await import('../components/SocialNotices')

connectChatLinks(() => ({
    readLink: () => null,
    channel: () => ({ kind: 'hidden' }),
    server: (serverId: string, name: string) => ({ name, iconUrl: null, initials: 'S', path: `/channels/${serverId}` })
}))

const AN_ID = '0193a000-0000-7000-8000-0000000000a1'
const BINH = { id: 'binh', username: 'binh.tran', displayName: 'Bình', avatarUrl: null }
const CHI = { id: 'chi', username: 'chi.le', displayName: 'Chi', avatarUrl: null }
const DUNG = { id: 'dung', username: 'dung.pham', displayName: 'Dũng', avatarUrl: null }
let sent = 100
/** A DM's last message, by default Chi's, sent just now. */
const last = (more: Partial<DmLastMessage> = {}): DmLastMessage => ({
    id: `m${++sent}`,
    type: 'regular',
    systemEvent: null,
    systemData: null,
    authorId: 'chi',
    content: 'Mai đi thư viện không?',
    mentionUsers: [],
    files: { count: 0, images: 0 },
    createdAt: new Date().toISOString(),
    ...more
})
const dm = (id: string, user: Dm['user'], lastMessage: DmLastMessage | null = null): Dm => ({
    id,
    user,
    presence: 'online',
    activity: null,
    lastMessage,
    canMessage: true,
    createdAt: '2026-10-01T00:00:00.000Z'
})
/** A message `message.created` carries, by default Chi's in our DM. */
const message = (more: Record<string, unknown> = {}) => ({
    id: `m${++sent}`,
    channelId: 'dm-chi',
    type: 'regular',
    systemEvent: null,
    systemData: null,
    author: { id: 'chi', username: 'chi.le', displayName: 'Chi', avatarUrl: null },
    content: 'Mai đi thư viện không?',
    mentionUsers: [],
    attachments: [],
    createdAt: new Date().toISOString(),
    ...more
})
let rang = 0
/** A call ringing to me (an), from Bình. */
const ringing = (more: Partial<Call> = {}): Call => ({
    id: `call-${++rang}`,
    dmId: 'dm-binh',
    callerId: 'binh',
    calleeId: 'an',
    video: false,
    status: 'ringing',
    endReason: null,
    user: BINH,
    createdAt: new Date().toISOString(),
    acceptedAt: null,
    endedAt: null,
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
    client.setQueryData(userKeys.settings(), {
        browserNotifications: true,
        notifyDirectMessages: true,
        notifyIncomingCalls: true,
        ...more
    })
const show = () => render(<SocialNotices />, { wrapper: Providers })
/** Long enough for `showNotice` to ask the other tabs and hear none. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 250))
const said = (data: unknown) => act(() => emitRealtimeEvent('message.created', { message: data, nonce: null }))
const listed = (list: Dm[]) =>
    act(() => {
        client.setQueryData(socialKeys.dms(), list)
    })

beforeAll(() => i18n.changeLanguage('vi'))
beforeEach(() => {
    client = new QueryClient()
    client.setQueryData(userKeys.profile(), { id: 'an' })
    client.setQueryData(socialKeys.dms(), [dm('dm-binh', BINH), dm('dm-chi', CHI)])
    client.setQueryData(relationshipsQuery.queryKey, [])
    client.setQueryData(socialKeys.call(), { current: null, incoming: [] })
    settings()
    fake = installNotices('granted')
    setTabVisible(false)
})
afterEach(resetNotices)

describe('what a DM notice says, and of which messages (06 S-NOTI-02 › samples)', () => {
    const t = () => i18n.getFixedT('vi', 'social')
    const plain = (one: { content: string }) => one.content

    it("says the other one's name and the message on one line; files alone as the inbox says them", () => {
        const of = (more: Partial<DmLastMessage>) =>
            dmNoticeText({ dm: dm('dm-chi', CHI), last: last(more) }, t(), plain)
        expect(of({ content: 'Mai đi\n thư viện  không?' })).toEqual({ title: 'Chi', body: 'Mai đi thư viện không?' })
        const files = (count: number, images: number) => of({ content: '', files: { count, images } }).body
        expect(files(1, 1)).toBe('Đã gửi một ảnh')
        expect(files(1, 0)).toBe('Đã gửi một tệp')
        expect(files(2, 2)).toBe('Đã gửi 2 ảnh')
        expect(files(3, 1)).toBe('Đã gửi 3 tệp')
        const gone = { ...CHI, username: null, displayName: null }
        expect(dmNoticeText({ dm: dm('dm-x', gone), last: last() }, t(), plain).title).toBe('Tài khoản đã bị xóa')
    })

    it("takes the other one's regular messages just sent, each once: not mine, a system one, one told, an old one", () => {
        const now = Date.now()
        const old = new Date(now - DM_NEWS_MS - 1000).toISOString()
        const told = last()
        const fresh = last()
        const list = [
            dm('a', CHI, fresh),
            dm('b', CHI, last({ authorId: 'an' })),
            dm('c', CHI, last({ type: 'system', authorId: null })),
            dm('d', CHI, told),
            dm('e', CHI, last({ createdAt: old })),
            dm('f', CHI, null)
        ]
        expect(dmNews(list, new Set([told.id]), 'an', now).map((news) => news.last.id)).toEqual([fresh.id])
    })
})

describe("the browser's notifications of DMs (REQ-NOTIF-04 › Tin nhắn riêng)", () => {
    it('says each message someone sends me, the next of the same DM replacing it; a click opens the DM', async () => {
        show()
        said(message())
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        const first = fake.shown[0]!
        expect(first.title).toBe('Chi')
        expect(first.options).toMatchObject({ body: 'Mai đi thư viện không?', tag: 'dm-dm-chi', renotify: true })
        said(
            message({
                content: `<@${AN_ID}> 7 giờ nhé`,
                mentionUsers: [{ id: AN_ID, username: 'an', displayName: 'An' }]
            })
        )
        await waitFor(() => expect(fake.shown).toHaveLength(2))
        expect(fake.shown[1]!.options).toMatchObject({ body: '@An 7 giờ nhé', tag: 'dm-dm-chi' })

        act(() => first.click())
        expect(screen.getByLabelText('where')).toHaveTextContent('/dm/dm-chi')
    })

    it('says the first message of someone new as their DM comes into the list; none for those there at first', async () => {
        client.setQueryData(socialKeys.dms(), [dm('dm-binh', BINH, last({ authorId: 'binh' })), dm('dm-chi', CHI)])
        show()
        await settled()
        expect(fake.shown).toHaveLength(0)
        listed([
            dm('dm-binh', BINH),
            dm('dm-chi', CHI),
            dm('dm-dung', DUNG, last({ authorId: 'dung', content: 'Chào' }))
        ])
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        expect(fake.shown[0]!.title).toBe('Dũng')
        expect(fake.shown[0]!.options).toMatchObject({ body: 'Chào', tag: 'dm-dm-dung' })
    })

    it("says none for my own message, a server's channel, a system message, or someone I blocked", async () => {
        client.setQueryData(relationshipsQuery.queryKey, [{ type: 'blocked', user: BINH } as unknown as Relationship])
        show()
        said(message({ author: { id: 'an', username: 'an', displayName: 'An', avatarUrl: null } }))
        said(message({ channelId: 'hoi-dap', content: 'server' }))
        said(message({ type: 'system', author: null, systemEvent: 'message_pinned' }))
        said(message({ channelId: 'dm-binh', author: { id: 'binh', username: 'binh.tran', displayName: 'Bình' } }))
        await settled()
        expect(fake.shown.map((one) => [one.title, one.options.body])).toEqual([])
    })

    it('says none with "Tin nhắn riêng" or all off, or the tab in sight', async () => {
        for (const off of [{ notifyDirectMessages: false }, { browserNotifications: false }]) {
            settings(off)
            const view = show()
            said(message())
            await settled()
            view.unmount()
        }
        settings()
        setTabVisible(true)
        show()
        said(message())
        await settled()
        expect(fake.shown).toHaveLength(0)
    })
})

describe("the browser's notifications of calls (REQ-NOTIF-04 › Cuộc gọi đến)", () => {
    it('says a call ringing to me, kept until it stops ringing (answered, declined, missed)', async () => {
        show()
        const call = ringing({ video: true })
        act(() => emitRealtimeEvent('call.ringing', { call }))
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        const shown = fake.shown[0]!
        expect(shown.title).toBe('Bình đang gọi cho bạn')
        expect(shown.options).toMatchObject({
            body: 'Cuộc gọi video',
            tag: `call-${call.id}`,
            requireInteraction: true
        })
        expect(shown.closed).toBe(false)

        act(() => emitRealtimeEvent('call.ended', { call: { ...call, status: 'missed', endReason: 'no_answer' } }))
        await waitFor(() => expect(shown.closed).toBe(true))
    })

    it('closes it at once when the call stops while the browser is asked', async () => {
        show()
        const call = ringing()
        act(() => emitRealtimeEvent('call.ringing', { call }))
        // Seen ringing (the cache tells its readers a moment later), the browser still being asked.
        await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
        expect(fake.shown).toHaveLength(0)
        act(() => emitRealtimeEvent('call.updated', { call: { ...call, status: 'active' } }))
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        expect(fake.shown[0]!.options).toMatchObject({ body: 'Cuộc gọi thoại' })
        await waitFor(() => expect(fake.shown[0]!.closed).toBe(true))
    })

    it('closes it 45 seconds after the call began though no word came (the socket lost while ringing)', async () => {
        show()
        // Rang 49.6 seconds ago: its window (45 s and 5 for the word) ends in 0.4 s.
        const call = ringing({ createdAt: new Date(Date.now() - 49_600).toISOString() })
        act(() => emitRealtimeEvent('call.ringing', { call }))
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        await waitFor(() => expect(fake.shown[0]!.closed).toBe(true), { timeout: 2000 })
    })

    it('closes it as the browser notifications are turned off while it rings (the AppShell lets it go)', async () => {
        const view = show()
        act(() => emitRealtimeEvent('call.ringing', { call: ringing() }))
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        view.unmount()
        expect(fake.shown[0]!.closed).toBe(true)
    })

    it('says none for my own call going out', async () => {
        show()
        act(() => emitRealtimeEvent('call.ringing', { call: ringing({ callerId: 'an', calleeId: 'binh' }) }))
        await settled()
        expect(fake.shown).toHaveLength(0)
    })

    it('says none with "Cuộc gọi đến" or all off', async () => {
        settings({ browserNotifications: false })
        const view = show()
        act(() => emitRealtimeEvent('call.ringing', { call: ringing() }))
        await settled()
        view.unmount()
        settings({ notifyIncomingCalls: false })
        show()
        act(() => emitRealtimeEvent('call.ringing', { call: ringing() }))
        await settled()
        expect(fake.shown).toHaveLength(0)
    })
})
