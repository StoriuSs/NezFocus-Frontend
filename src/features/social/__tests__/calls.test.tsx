import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import type { ReactNode } from 'react'
import { toast, Toaster } from 'sonner'
import i18n from '@/i18n'
import { ShellContext } from '@/components/shell/shell-context'
import { ShellPage } from '@/components/shell/ShellPage'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { userKeys } from '@/features/users'
import { flushBeforeSignOut } from '@/lib/before-sign-out'
import { expectNoA11yViolations } from '@/test/a11y'
import { apiError } from '@/test/helpers'
import type { PinnedMessage } from '@/features/messaging/types'
import type { Call, CallJoin, Dm, MyCall, Relationship } from '../types'

const callsApi = {
    fetchMyCall: vi.fn<() => Promise<MyCall>>(),
    startCall: vi.fn<(dmId: string, video: boolean, key: string) => Promise<Call>>(),
    acceptCall: vi.fn<(callId: string) => Promise<Call>>(),
    declineCall: vi.fn<(callId: string) => Promise<Call>>(),
    endCall: vi.fn<(callId: string, onLeave?: boolean) => Promise<Call>>(),
    joinCall: vi.fn<(callId: string) => Promise<CallJoin>>()
}
vi.mock('../api/calls.api', () => callsApi)
vi.mock('../api/social.api', () => ({ fetchRelationships: vi.fn(async (): Promise<Relationship[]> => []) }))
const dmsApi = { fetchDms: vi.fn<() => Promise<Dm[]>>(), openDm: vi.fn(), closeDm: vi.fn() }
vi.mock('../api/dms.api', () => dmsApi)
const studyApi = {
    fetchStudyToday: vi.fn(),
    fetchNextHost: vi.fn<(sessionId: string) => Promise<{ id: string; displayName: string | null } | null>>()
}
vi.mock('@/features/study/api/study.api', async (original) => ({
    ...(await original<typeof import('@/features/study/api/study.api')>()),
    ...studyApi
}))
vi.mock('@/features/messaging/api/messages.api', () => ({
    fetchMessages: vi.fn(async () => ({ items: [], hasMoreBefore: false, hasMoreAfter: false })),
    sendMessage: vi.fn()
}))
const readStatesApi = {
    fetchReadStates: vi.fn(
        async (): Promise<
            { channelId: string; serverId: null; lastReadId: string; unreadCount: number; mentionCount: number }[]
        > => []
    ),
    ackChannel: vi.fn()
}
vi.mock('@/features/messaging/api/readStates.api', () => readStatesApi)
const pinsApi = {
    fetchPins: vi.fn(async (): Promise<PinnedMessage[]> => []),
    pinMessage: vi.fn(),
    unpinMessage: vi.fn()
}
vi.mock('@/features/messaging/api/pins.api', () => pinsApi)
const devices = {
    askMicrophone: vi.fn(async (): Promise<'on' | 'off' | 'blocked' | 'busy'> => 'on'),
    /** What the browser says of a device before any press (S-MOD-04): blocked or not. */
    deviceDenied: vi.fn(async (_device: 'mic' | 'camera') => false),
    /** Who waits for the browser to allow a device again: called by the test as if it did. */
    allowed: new Map<string, () => void>()
}
vi.mock('@/features/voice/lib/devices', async (original) => ({
    ...(await original<typeof import('@/features/voice/lib/devices')>()),
    askMicrophone: () => devices.askMicrophone(),
    deviceDenied: (device: 'mic' | 'camera') => devices.deviceDenied(device),
    whenDeviceAllowed: (device: 'mic' | 'camera', onAllowed: () => void) => {
        devices.allowed.set(device, onAllowed)
        return () => {
            if (devices.allowed.get(device) === onAllowed) devices.allowed.delete(device)
        }
    }
}))
/** The browser allowing a device again, as `navigator.permissions` would say. */
const allowAgain = (device: 'mic' | 'camera') => act(() => devices.allowed.get(device)?.())
const sounds = { startCallLoop: vi.fn((_loop: string) => sounds.stop), stop: vi.fn(), playCallEnd: vi.fn() }
vi.mock('@/lib/call-sounds', () => ({
    startCallLoop: (loop: string) => sounds.startCallLoop(loop),
    playCallEnd: () => sounds.playCallEnd()
}))
// LiveKit, as the call joins it: a link whose mic and camera do as asked.
const link = {
    room: {},
    setMic: vi.fn(async (on: boolean) => (on ? 'on' : 'off')),
    setCamera: vi.fn(async (on: boolean): Promise<'on' | 'off' | 'blocked'> => (on ? 'on' : 'off')),
    setScreen: vi.fn(),
    leave: vi.fn(async () => undefined)
}
/** What the call's link tells the session (`LinkEvents`). */
interface FakeLinkEvents {
    onEnd: (end: string) => void
    onReconnecting: () => void
    onReconnected: () => void
    onOthersAway?: (away: boolean) => void
}
const livekit = {
    joinRoom: vi.fn(
        async (_url: string, _token: string, devices: { mic: boolean; camera: boolean }, _events?: FakeLinkEvents) => ({
            link,
            micState: devices.mic ? 'on' : 'off',
            cameraState: devices.camera ? 'on' : 'off'
        })
    )
}
/** The events of the last link joined. */
const linkEvents = (): FakeLinkEvents => livekit.joinRoom.mock.calls.at(-1)?.[3] as FakeLinkEvents
vi.mock('@/lib/livekit', () => ({ joinRoom: livekit.joinRoom }))
const voiceSession = { leaveRoom: vi.fn(async () => undefined) }
vi.mock('@/features/voice/lib/session', async (original) => ({
    ...(await original<typeof import('@/features/voice/lib/session')>()),
    leaveRoom: () => voiceSession.leaveRoom()
}))
/** Who LiveKit has in the call's room, and who speaks. */
const lk = { people: [] as FakeParticipant[], speaking: [] as string[] }
interface FakeParticipant {
    identity: string
    isLocal: boolean
    isMicrophoneEnabled: boolean
    getTrackPublication: (
        source: string
    ) => { track: { attach: () => void; detach: () => void }; isMuted: boolean } | undefined
}
/** Someone in the room; `camera`: sending a picture. */
function inRoom(identity: string, camera: boolean, mic = true): FakeParticipant {
    const track = { attach: vi.fn(), detach: vi.fn() }
    return {
        identity,
        isLocal: identity === 'an',
        isMicrophoneEnabled: mic,
        getTrackPublication: (source) => (camera && source === 'camera' ? { track, isMuted: false } : undefined)
    }
}
vi.mock('@livekit/components-react', () => ({
    RoomContext: { Provider: ({ children }: { children: ReactNode }) => children },
    useParticipants: () => lk.people,
    useIsSpeaking: (participant: FakeParticipant) => lk.speaking.includes(participant.identity)
}))

const { default: DirectMessage } = await import('../pages/DirectMessage')
const { default: Friends } = await import('../pages/Friends')
const { useDms } = await import('../api/useDms')
const { CallWatch } = await import('../components/call/CallWatch')
const { CallDockSlot } = await import('../components/call/CallDockSlot')
const { CallTileSlot } = await import('../components/call/CallTileSlot')
const { resetCallSession } = await import('../lib/call-session')
const { emitRealtimeEvent } = await import('@/features/realtime/lib/realtime-events')
const { useVoiceStore } = await import('@/features/voice')
const { connectChatLinks } = await import('../lib/chat-links')
const { connectRoomLookup } = await import('../lib/room-lookup')
const { default: LeaveForCallDialog } = await import('../components/call/LeaveForCallDialog')
const { callForRooms } = await import('../lib/call-session')

connectChatLinks(() => ({
    readLink: () => null,
    channel: () => ({ kind: 'hidden' }),
    server: (serverId: string, name: string) => ({ name, iconUrl: null, initials: 'S', path: `/channels/${serverId}` })
}))
/** The room my servers say I am in (D-252): its session for "31 phút đã học được giữ" (D-255 7b). */
let myRoom: import('../lib/room-lookup').SeenRoom | null = null
connectRoomLookup(() => ({ roomOf: (userId: string) => (userId === 'an' ? myRoom : null) }))

const BINH = { id: 'binh', username: 'binh.tran', displayName: 'Bình', avatarUrl: null }
const CHI = { id: 'chi', username: 'chi.le', displayName: 'Chi', avatarUrl: null }
const dm = (id: string, user: typeof BINH): Dm => ({
    id,
    user,
    presence: 'online',
    activity: null,
    lastMessage: null,
    canMessage: true,
    createdAt: '2026-10-01T00:00:00.000Z'
})
const DMS = [dm('dm-binh', BINH), dm('dm-chi', CHI)]

/** A call between me (an) and someone; `out`: I called. */
function call(id: string, status: Call['status'], out = true, more: Partial<Call> = {}): Call {
    const user = more.user ?? BINH
    return {
        id,
        dmId: `dm-${user.id}`,
        callerId: out ? 'an' : user.id,
        calleeId: out ? user.id : 'an',
        video: false,
        status,
        endReason: null,
        user,
        // Just now: a card shows for 45 seconds from it.
        createdAt: new Date().toISOString(),
        acceptedAt: status === 'active' || status === 'ended' ? new Date(Date.now() - 3000).toISOString() : null,
        endedAt: null,
        ...more
    }
}
const heard = (event: string, which: Call) => act(() => emitRealtimeEvent(event, { call: which }))

function Shell() {
    useDms()
    return (
        <>
            <Outlet />
            <CallDockSlot shape='strip' />
            <CallTileSlot />
            <CallWatch />
            <LeaveForCallDialog />
        </>
    )
}

function renderAt(at: string, before: string[] = []) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    client.setQueryData(userKeys.profile(), { id: 'an', username: 'an.nguyen', displayName: 'An', avatarUrl: null })
    client.setQueryData(userKeys.settings(), { timezone: 'Asia/Ho_Chi_Minh' })
    const router = createMemoryRouter(
        [
            {
                element: <Shell />,
                children: [
                    { path: '/friends', element: <Friends /> },
                    { path: '/dm/:dmId', element: <DirectMessage /> },
                    { path: '/dm/:dmId/:messageId', element: <DirectMessage /> },
                    { path: '/study', element: <ShellPage title='Học'>{null}</ShellPage> },
                    {
                        path: '/cycle',
                        element: (
                            <ShellPage title='Học'>
                                <Dialog defaultOpen>
                                    <DialogContent>
                                        <DialogTitle>Đổi chu kỳ</DialogTitle>
                                        <DialogDescription>Pha hiện tại sẽ bắt đầu lại.</DialogDescription>
                                    </DialogContent>
                                </Dialog>
                            </ShellPage>
                        )
                    }
                ]
            }
        ],
        { initialEntries: [...before, at], initialIndex: before.length }
    )
    render(
        <QueryClientProvider client={client}>
            <ShellContext.Provider value={{ navOpen: false, toggleNav: () => undefined, connection: null }}>
                <TooltipProvider>
                    <RouterProvider router={router} />
                    <Toaster />
                </TooltipProvider>
            </ShellContext.Provider>
        </QueryClientProvider>
    )
    return { client, router }
}

const stage = () => screen.findByRole('region', { name: 'Cuộc gọi với Bình' })
/** My calls read and the page drawn: words of the socket come after. */
const settled = () => waitFor(() => expect(callsApi.fetchMyCall).toHaveBeenCalled())

beforeEach(async () => {
    await i18n.changeLanguage('vi')
    resetCallSession()
    sessionStorage.clear()
    for (const fn of Object.values(callsApi)) fn.mockReset()
    callsApi.fetchMyCall.mockResolvedValue({ current: null, incoming: [] })
    callsApi.joinCall.mockImplementation(async (id) => ({
        call: call(id, 'active'),
        media: { url: 'wss://lk.test', token: 'tok' }
    }))
    dmsApi.fetchDms.mockResolvedValue(DMS)
    devices.askMicrophone.mockResolvedValue('on')
    devices.deviceDenied.mockResolvedValue(false)
    devices.allowed.clear()
    link.setCamera.mockImplementation(async (on: boolean) => (on ? 'on' : 'off'))
    sounds.startCallLoop.mockClear()
    sounds.stop.mockClear()
    sounds.playCallEnd.mockClear()
    livekit.joinRoom.mockClear()
    link.leave.mockClear()
    lk.people = []
    lk.speaking = []
    readStatesApi.fetchReadStates.mockResolvedValue([])
    pinsApi.fetchPins.mockResolvedValue([])
    localStorage.clear()
    document.title = 'NezFocus'
    myRoom = null
    studyApi.fetchStudyToday.mockReset()
    studyApi.fetchNextHost.mockReset()
})
afterEach(() => {
    act(() => void toast.dismiss())
})

describe('Gọi đi từ DM (09 S-CALL-01)', () => {
    it('rings out from the DM page with the mic asked first: Đang gọi…, Hủy, the ringback; my own Cancel shows nothing', async () => {
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing'))
        callsApi.endCall.mockResolvedValue(call('c1', 'missed', true, { endReason: 'cancelled' }))
        renderAt('/dm/dm-binh')

        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))

        const page = await stage()
        expect(devices.askMicrophone).toHaveBeenCalled()
        expect(callsApi.startCall).toHaveBeenCalledWith('dm-binh', false, expect.any(String))
        expect(within(page).getByText('Đang gọi…')).toBeVisible()
        expect(sounds.startCallLoop).toHaveBeenCalledWith('ringback')
        // The call's own page: no dock (one clock a screen), the call buttons off.
        expect(screen.queryByRole('region', { name: 'Đang gọi' })).toBeNull()
        expect(screen.getByRole('button', { name: 'Gọi video: Bạn đang trong cuộc gọi này' })).toHaveAttribute(
            'aria-disabled',
            'true'
        )
        await expectNoA11yViolations()

        await userEvent.click(await within(page).findByRole('button', { name: 'Hủy cuộc gọi' }))
        await waitFor(() => expect(screen.queryByRole('region', { name: 'Cuộc gọi với Bình' })).toBeNull())
        expect(callsApi.endCall).toHaveBeenCalledWith('c1')
        expect(sounds.stop).toHaveBeenCalled()
        expect(sounds.playCallEnd).not.toHaveBeenCalled()
    })

    it('joins the media with the mic on once they answer, counts the clock, and says it is over with its length', async () => {
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing'))
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        await stage()

        heard('call.updated', call('c1', 'active'))

        const page = await stage()
        await within(page).findByText('Cuộc gọi thoại ·')
        expect(callsApi.joinCall).toHaveBeenCalledWith('c1')
        expect(livekit.joinRoom).toHaveBeenCalledWith(
            'wss://lk.test',
            'tok',
            { mic: true, camera: false },
            expect.anything()
        )
        expect(await within(page).findByRole('button', { name: 'Tắt mic (Ctrl Shift M)' })).toBeVisible()
        expect(within(page).getByText(/^00:0\d$/)).toBeVisible()

        heard(
            'call.ended',
            call('c1', 'ended', true, {
                acceptedAt: '2026-10-18T14:44:06.000Z',
                endedAt: '2026-10-18T14:47:21.000Z'
            })
        )
        expect(await within(await stage()).findByText('Cuộc gọi đã kết thúc · 03:15')).toBeVisible()
        expect(link.leave).toHaveBeenCalled()
        expect(sounds.playCallEnd).toHaveBeenCalledTimes(1)
        // Back to the DM after 2 seconds.
        await waitFor(() => expect(screen.queryByRole('region', { name: 'Cuộc gọi với Bình' })).toBeNull(), {
            timeout: 3000
        })
    })

    it('says refused with Gọi lại, which calls the same kind again, and Đóng', async () => {
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing', true, { video: true }))
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi video' }))
        await stage()

        heard('call.ended', call('c1', 'declined', true, { video: true }))

        const page = await stage()
        expect(await within(page).findByText('Cuộc gọi bị từ chối')).toBeVisible()
        // Button secondary S of 09 (outlined, frame declined), as the DM's other secondary buttons.
        expect(within(page).getByRole('button', { name: 'Gọi lại' })).toHaveClass('border', 'text-primary')
        callsApi.startCall.mockResolvedValue(call('c2', 'ringing', true, { video: true }))
        await userEvent.click(within(page).getByRole('button', { name: 'Gọi lại' }))
        expect(callsApi.startCall).toHaveBeenLastCalledWith('dm-binh', true, expect.any(String))
        expect(await within(await stage()).findByText('Đang gọi video…')).toBeVisible()
    })

    it('makes no call while the browser blocks the mic, and says the one line when I may not call', async () => {
        devices.askMicrophone.mockResolvedValue('blocked')
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        expect(await screen.findByText('Trình duyệt đang chặn mic nên chưa gọi được.')).toBeVisible()
        expect(callsApi.startCall).not.toHaveBeenCalled()

        devices.askMicrophone.mockResolvedValue('on')
        callsApi.startCall.mockRejectedValue(apiError(403, 'CANNOT_MESSAGE_USER'))
        await userEvent.click(screen.getByRole('button', { name: 'Gọi thoại' }))
        expect(await screen.findByText('Không thể gọi cho người dùng này')).toBeVisible()
        expect(screen.queryByRole('region', { name: 'Cuộc gọi với Bình' })).toBeNull()
    })

    it('keeps the call in the dock away from its page, which opens it again and ends it', async () => {
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing'))
        callsApi.endCall.mockResolvedValue(call('c1', 'ended', true))
        const { router } = renderAt('/dm/dm-binh', ['/study'])
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        await stage()
        heard('call.updated', call('c1', 'active'))
        await within(await stage()).findByText('Cuộc gọi thoại ·')

        await userEvent.click(await screen.findByRole('button', { name: 'Thu nhỏ cuộc gọi' }))

        const dock = await screen.findByRole('region', { name: 'Đang gọi' })
        expect(router.state.location.pathname).toBe('/study')
        expect(within(dock).getByRole('link', { name: 'Bình, Cuộc gọi thoại' })).toHaveAttribute('href', '/dm/dm-binh')
        await userEvent.click(within(dock).getByRole('button', { name: 'Kết thúc cuộc gọi' }))
        await waitFor(() => expect(callsApi.endCall).toHaveBeenCalledWith('c1'))
        // Over while on another page: a Toast says it (09 DM-EDGE).
        expect(await screen.findByText(/^Cuộc gọi đã kết thúc/)).toBeVisible()
        expect(screen.queryByRole('region', { name: 'Đang gọi' })).toBeNull()
    })

    it('ends the call before signing out, with the token in hand (L4-g)', async () => {
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing'))
        callsApi.endCall.mockResolvedValue(call('c1', 'missed', true, { endReason: 'cancelled' }))
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        await stage()

        act(() => flushBeforeSignOut())

        expect(callsApi.endCall).toHaveBeenCalledWith('c1', true)
        await waitFor(() => expect(screen.queryByRole('region', { name: 'Cuộc gọi với Bình' })).toBeNull())
    })
})

describe('Cuộc gọi đến (09 S-CALL-02)', () => {
    it('shows the card without taking the focus, first in the Tab order, the title and the ring; Esc does not decline', async () => {
        renderAt('/study')
        await screen.findByRole('heading', { name: 'Học' })
        const before = document.activeElement

        heard('call.ringing', call('c1', 'ringing', false))

        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })
        expect(within(card).getByText('Bình')).toBeVisible()
        expect(within(card).getByText('Cuộc gọi thoại đến')).toBeVisible()
        const said = screen.getByText('Bình đang gọi, cuộc gọi thoại')
        expect(said).toHaveAttribute('aria-live', 'assertive')
        expect(card.contains(said)).toBe(false)
        expect(document.activeElement).toBe(before)
        expect(document.body.firstElementChild?.contains(card)).toBe(true)
        expect(document.title).toBe('Bình đang gọi · NezFocus')
        expect(sounds.startCallLoop).toHaveBeenCalledWith('ring')
        await userEvent.keyboard('{Escape}')
        expect(card).toBeInTheDocument()
        expect(callsApi.declineCall).not.toHaveBeenCalled()
        await expectNoA11yViolations()
    })

    it('answers: to the caller DM, the media joined; the title back', async () => {
        callsApi.acceptCall.mockResolvedValue(call('c1', 'active', false))
        const { router } = renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false, { video: true }))
        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })

        await userEvent.click(within(card).getByRole('button', { name: 'Nghe có video' }))

        await waitFor(() => expect(router.state.location.pathname).toBe('/dm/dm-binh'))
        expect(callsApi.acceptCall).toHaveBeenCalledWith('c1')
        await waitFor(() =>
            expect(livekit.joinRoom).toHaveBeenCalledWith(
                'wss://lk.test',
                'tok',
                { mic: true, camera: true },
                expect.anything()
            )
        )
        expect(await stage()).toBeVisible()
        expect(screen.queryByRole('region', { name: 'Cuộc gọi đến' })).toBeNull()
        expect(document.title).toBe('NezFocus')
    })

    it('declines: the card closes, no Toast, no sound of the end', async () => {
        callsApi.declineCall.mockResolvedValue(call('c1', 'declined', false))
        renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))
        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })

        await userEvent.click(within(card).getByRole('button', { name: 'Từ chối' }))

        await waitFor(() => expect(screen.queryByRole('region', { name: 'Cuộc gọi đến' })).toBeNull())
        expect(sounds.playCallEnd).not.toHaveBeenCalled()
        expect(screen.queryByText(/Cuộc gọi nhỡ/)).toBeNull()
    })

    it('closes the card on a missed call with "Cuộc gọi nhỡ từ Bình" · Mở tin nhắn, and ignores a late ring of it (B6)', async () => {
        const { router } = renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))
        await screen.findByRole('region', { name: 'Cuộc gọi đến' })

        heard('call.ended', call('c1', 'missed', false, { endReason: 'cancelled' }))

        expect(await screen.findByText('Cuộc gọi nhỡ từ Bình')).toBeVisible()
        expect(screen.queryByRole('region', { name: 'Cuộc gọi đến' })).toBeNull()
        expect(sounds.playCallEnd).toHaveBeenCalledTimes(1)
        heard('call.ringing', call('c1', 'ringing', false))
        expect(screen.queryByRole('region', { name: 'Cuộc gọi đến' })).toBeNull()
        await userEvent.click(screen.getByRole('button', { name: 'Mở tin nhắn' }))
        expect(router.state.location.pathname).toBe('/dm/dm-binh')
    })

    it('stacks two cards, and closes one answered in another tab with a Toast', async () => {
        renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))
        heard('call.ringing', call('c2', 'ringing', false, { user: CHI }))
        await waitFor(() => expect(screen.getAllByRole('region', { name: 'Cuộc gọi đến' })).toHaveLength(2))

        heard('call.updated', call('c1', 'active', false))

        expect(await screen.findByText('Đã nghe máy ở tab khác')).toBeVisible()
        const left = screen.getAllByRole('region', { name: 'Cuộc gọi đến' })
        expect(left).toHaveLength(1)
        expect(within(left[0]!).getByText('Chi')).toBeVisible()
    })

    it('rings in one tab only: none while another tab holds the lock (D-255)', async () => {
        const request = vi.fn(() => new Promise(() => undefined))
        vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { locks: { request } }))
        try {
            renderAt('/study')
            await settled()
            heard('call.ringing', call('c1', 'ringing', false))
            await screen.findByRole('region', { name: 'Cuộc gọi đến' })
            expect(request).toHaveBeenCalledWith('call-ring', expect.anything(), expect.any(Function))
            expect(sounds.startCallLoop).not.toHaveBeenCalledWith('ring')
        } finally {
            vi.unstubAllGlobals()
        }
    })
})

describe('Tải lại giữa cuộc gọi (D-255)', () => {
    it('goes back into the call this tab held, the mic on, the camera off', async () => {
        vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' } as unknown as PerformanceEntry])
        const { resetCallRejoin } = await import('../lib/call-keep')
        resetCallRejoin()
        sessionStorage.setItem('social.call', 'c1')
        callsApi.fetchMyCall.mockResolvedValue({ current: call('c1', 'active', false, { video: true }), incoming: [] })
        try {
            renderAt('/dm/dm-binh')
            await waitFor(() =>
                expect(livekit.joinRoom).toHaveBeenCalledWith(
                    'wss://lk.test',
                    'tok',
                    { mic: true, camera: false },
                    expect.anything()
                )
            )
            expect(await stage()).toBeVisible()
        } finally {
            vi.restoreAllMocks()
            resetCallRejoin()
        }
    })
})

describe('Gọi từ trang Bạn bè (09 S-DM-02)', () => {
    it('calls a friend from ⋯ › Gọi video, to their DM', async () => {
        const { fetchRelationships } = await import('../api/social.api')
        vi.mocked(fetchRelationships).mockResolvedValue([
            {
                type: 'friend',
                since: '2026-10-01T00:00:00.000Z',
                presence: 'online',
                activity: null,
                note: null,
                user: BINH
            }
        ])
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing', true, { video: true }))
        const { router } = renderAt('/friends?tab=all')

        await userEvent.click(await screen.findByRole('button', { name: 'Thêm: Bình' }))
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Gọi video' }))

        await waitFor(() => expect(router.state.location.pathname).toBe('/dm/dm-binh'))
        expect(callsApi.startCall).toHaveBeenCalledWith('dm-binh', true, expect.any(String))
    })
})

describe('Thứ tự event và lệnh (rà L9a)', () => {
    // Finding 1 (L4a B6): a late ringing of a call already answered is old news too.
    it('keeps a call answered in another tab closed when its ringing comes late', async () => {
        renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))
        await screen.findByRole('region', { name: 'Cuộc gọi đến' })
        heard('call.updated', call('c1', 'active', false))
        await waitFor(() => expect(screen.queryByRole('region', { name: 'Cuộc gọi đến' })).toBeNull())

        heard('call.ringing', call('c1', 'ringing', false))

        await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
        expect(screen.queryByRole('region', { name: 'Cuộc gọi đến' })).toBeNull()
    })

    // Finding 2: the answer to Call may come after the call's own words.
    it('joins when they answered before the answer to Call came back', async () => {
        let answer: (value: Call) => void = () => undefined
        callsApi.startCall.mockReturnValue(new Promise((resolve) => (answer = resolve)))
        renderAt('/dm/dm-binh')
        await settled()
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        await waitFor(() => expect(callsApi.startCall).toHaveBeenCalled())

        heard('call.updated', call('c1', 'active'))
        await act(async () => answer(call('c1', 'ringing')))

        await waitFor(() => expect(callsApi.joinCall).toHaveBeenCalledWith('c1'))
        expect(sounds.startCallLoop).not.toHaveBeenCalledWith('ringback')
    })

    // Finding 3: a read of my calls begun before this tab held a call says nothing of it.
    it('keeps a call just made when a read begun before it comes back without it', async () => {
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing'))
        renderAt('/dm/dm-binh')
        await settled()
        let read: (value: MyCall) => void = () => undefined
        callsApi.fetchMyCall.mockReturnValue(new Promise((resolve) => (read = resolve)))
        act(() => emitRealtimeEvent('ready', {}))
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        await stage()

        await act(async () => read({ current: null, incoming: [] }))

        expect(await stage()).toBeVisible()
        expect(within(await stage()).getByText('Đang gọi…')).toBeVisible()
    })

    // Finding 4: offline, the call's end never comes: the card stops after the 45 seconds.
    it('shows no card for a call that rang longer than 45 seconds ago', async () => {
        renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false, { createdAt: new Date(Date.now() - 60_000).toISOString() }))
        await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
        expect(screen.queryByRole('region', { name: 'Cuộc gọi đến' })).toBeNull()
        expect(document.title).toBe('NezFocus')
    })

    // Finding 7: a call that never rang (busy) leaves the voice room as it was.
    it('stays in the voice room when the call comes back busy', async () => {
        useVoiceStore.setState({ call: { serverId: 's1', channelId: 'v1', name: 'Phòng học', phase: 'connected' } })
        callsApi.startCall.mockResolvedValue(call('c1', 'missed', true, { endReason: 'busy' }))
        try {
            renderAt('/dm/dm-binh')
            await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
            await userEvent.click(await screen.findByRole('button', { name: 'Rời phòng và gọi' }))
            expect(await within(await stage()).findByText('Bình đang bận')).toBeVisible()
            expect(voiceSession.leaveRoom).not.toHaveBeenCalled()
        } finally {
            useVoiceStore.setState({ call: null })
        }
    })

    // Finding 12: one of two cards missed: the other keeps ringing, in place, no end sound yet.
    it('keeps ringing for the other card when one of two is missed', async () => {
        renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))
        heard('call.ringing', call('c2', 'ringing', false, { user: CHI }))
        await waitFor(() => expect(screen.getAllByRole('region', { name: 'Cuộc gọi đến' })).toHaveLength(2))
        expect(sounds.startCallLoop).toHaveBeenCalledTimes(1)

        heard('call.ended', call('c1', 'missed', false, { endReason: 'cancelled' }))

        await waitFor(() => expect(screen.getAllByRole('region', { name: 'Cuộc gọi đến' })).toHaveLength(1))
        expect(sounds.startCallLoop).toHaveBeenCalledTimes(1)
        expect(sounds.stop).not.toHaveBeenCalled()
        expect(sounds.playCallEnd).not.toHaveBeenCalled()
    })
})

/** A window at least 1280 wide: the right panel is a column beside the Stage. */
const wide = (matches: boolean) =>
    vi.mocked(window.matchMedia).mockImplementation(
        (query: string) =>
            ({
                matches: matches && !query.includes('reduce'),
                media: query,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn()
            }) as never
    )

/** Calls Bình from the DM page and they answer: in the call, LiveKit's room as `lk` has it. */
async function inCallWithBinh(video = false) {
    callsApi.startCall.mockResolvedValue(call('c1', 'ringing', true, { video }))
    await userEvent.click(await screen.findByRole('button', { name: video ? 'Gọi video' : 'Gọi thoại' }))
    await stage()
    heard('call.updated', call('c1', 'active', true, { video }))
    await within(await stage()).findByText(/^Cuộc gọi (thoại|video) ·$/)
}

describe('Gọi video (C-48, 09 R15 / R16)', () => {
    it('shows their picture large and mine under it, mirrored, once a camera is on', async () => {
        lk.people = [inRoom('an', true), inRoom('binh', true)]
        renderAt('/dm/dm-binh')
        await inCallWithBinh(true)

        const page = await stage()
        const pictures = page.querySelectorAll('video')
        expect(pictures).toHaveLength(2)
        // Theirs whole (a phone's upright picture is not cut), mine covering its tile and mirrored.
        expect(pictures[0]).toHaveStyle({ objectFit: 'contain' })
        expect(pictures[1]).toHaveStyle({ objectFit: 'cover', transform: 'scaleX(-1)' })
        expect(within(page).getByText('Bạn')).toBeVisible()
        expect(within(page).getByText('Bình')).toBeVisible()
    })

    it('keeps the video layout with only my camera on: their avatar in the large tile, muted said', async () => {
        lk.people = [inRoom('an', true), inRoom('binh', false, false)]
        renderAt('/dm/dm-binh')
        await inCallWithBinh()

        const page = await stage()
        expect(page.querySelectorAll('video')).toHaveLength(1)
        expect(within(page).getByRole('img', { name: 'Bình đang tắt mic' })).toBeVisible()
    })

    it('shows the two avatars while no camera is on', async () => {
        lk.people = [inRoom('an', false), inRoom('binh', false)]
        lk.speaking = ['binh']
        renderAt('/dm/dm-binh')
        await inCallWithBinh()

        const page = await stage()
        expect(page.querySelectorAll('video')).toHaveLength(0)
        expect(within(page).getByText('Bình đang nói')).toBeInTheDocument()
    })
})

describe('Panel phải lúc gọi (C-48 R16, D-255 6a)', () => {
    afterEach(() => wide(false))

    it('opens the chat beside the Stage at each new call, one panel at a time, the profile back once it is over', async () => {
        wide(true)
        renderAt('/dm/dm-binh')
        expect(await screen.findByRole('complementary', { name: 'Hồ sơ' })).toBeVisible()
        await inCallWithBinh()

        const chat = await screen.findByRole('complementary', { name: 'Chat' })
        expect(await within(chat).findByPlaceholderText('Nhắn Bình', {}, { timeout: 5000 })).toBeInTheDocument()
        const chatButton = screen.getByRole('button', { name: 'Chat' })
        expect(chatButton).toHaveAttribute('aria-pressed', 'true')

        await userEvent.click(screen.getByRole('button', { name: 'Tin đã ghim' }))
        expect(await screen.findByRole('complementary', { name: 'Tin đã ghim' })).toBeVisible()
        expect(screen.queryByRole('complementary', { name: 'Chat' })).toBeNull()
        expect(chatButton).toHaveAttribute('aria-pressed', 'false')

        await userEvent.click(screen.getByRole('button', { name: 'Hồ sơ' }))
        expect(await screen.findByRole('complementary', { name: 'Hồ sơ' })).toBeVisible()
        await userEvent.click(screen.getByRole('button', { name: 'Hồ sơ' }))
        // The one shown pressed again: closed, the Stage wider.
        expect(screen.queryByRole('complementary')).toBeNull()

        callsApi.endCall.mockResolvedValue(call('c1', 'ended', true))
        await userEvent.click(within(await stage()).getByRole('button', { name: 'Kết thúc cuộc gọi' }))
        await waitFor(() => expect(screen.queryByRole('region', { name: 'Cuộc gọi với Bình' })).toBeNull(), {
            timeout: 3000
        })
        // The chat in the content area again, the slot back to the profile, no [💬].
        expect(await screen.findByRole('complementary', { name: 'Hồ sơ' })).toBeVisible()
        expect(screen.queryByRole('button', { name: 'Chat' })).toBeNull()
        expect(await screen.findByPlaceholderText('Nhắn Bình', {}, { timeout: 5000 })).toBeInTheDocument()

        // Closed during the last call: open again at the next one.
        callsApi.startCall.mockResolvedValue(call('c2', 'ringing'))
        await userEvent.click(screen.getByRole('button', { name: 'Gọi thoại' }))
        expect(await screen.findByRole('complementary', { name: 'Chat' })).toBeVisible()
    })

    it('counts their new messages on [💬] while the chat is closed', async () => {
        readStatesApi.fetchReadStates.mockResolvedValue([
            { channelId: 'dm-binh', serverId: null, lastReadId: 'm0', unreadCount: 2, mentionCount: 0 }
        ])
        renderAt('/dm/dm-binh')
        await inCallWithBinh()

        // Below 1280 the panel is a sheet over the Stage: closed at first.
        expect(screen.queryByRole('complementary', { name: 'Chat' })).toBeNull()
        const chatButton = await screen.findByRole('button', { name: 'Chat, 2 tin mới' })
        expect(within(chatButton).getByText('2')).toBeVisible()
        await userEvent.click(chatButton)
        expect(await screen.findByRole('complementary', { name: 'Chat' })).toBeVisible()
    })

    it('opens a pinned card in the chat, during a call', async () => {
        const PINNED = '00000000-0000-4000-8000-000000000001'
        wide(true)
        pinsApi.fetchPins.mockResolvedValue([
            {
                attachments: [],
                embeds: [],
                id: PINNED,
                channelId: 'dm-binh',
                type: 'regular',
                author: BINH,
                content: 'Mình gửi đề năm ngoái',
                mentionUsers: [],
                mentionRoles: [],
                mentionEveryone: false,
                mentionHereUserIds: [],
                systemEvent: null,
                systemData: null,
                systemUser: null,
                systemUsers: [],
                pinned: true,
                pinnedAt: '2026-10-18T14:00:00.000Z',
                reactions: [],
                replyTo: null,
                editedAt: null,
                createdAt: '2026-10-18T13:30:00.000Z'
            } as PinnedMessage
        ])
        const { router } = renderAt('/dm/dm-binh')
        await inCallWithBinh()
        await userEvent.click(screen.getByRole('button', { name: 'Tin đã ghim' }))
        const pins = await screen.findByRole('complementary', { name: 'Tin đã ghim' })

        await userEvent.click(await within(pins).findByText('Mình gửi đề năm ngoái'))

        expect(await screen.findByRole('complementary', { name: 'Chat' })).toBeVisible()
        expect(router.state.location.pathname).toBe(`/dm/dm-binh/${PINNED}`)
    })
})

describe('Ô nổi khi thu nhỏ (C-48 › Ô nổi, R17)', () => {
    const tile = () => screen.findByRole('region', { name: 'Cuộc gọi với Bình' })
    // The window 1024 × 768 (jsdom lays nothing out): a page's Header 48 high, the call's dock strip from 708.
    beforeEach(() => {
        const rect = (top: number, bottom: number) =>
            ({ top, bottom, left: 0, right: 1024, width: 1024, height: bottom - top, x: 0, y: top }) as DOMRect
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
            if (this.closest('[aria-label="Đang gọi"]')) return rect(708, 768)
            if (this.tagName === 'HEADER') return rect(0, 48)
            if (this.tagName === 'SECTION') return rect(0, 708)
            return rect(708, 708)
        })
    })
    afterEach(() => vi.restoreAllMocks())

    async function minimized() {
        const view = renderAt('/dm/dm-binh', ['/study'])
        await inCallWithBinh()
        await userEvent.click(await screen.findByRole('button', { name: 'Thu nhỏ cuộc gọi' }))
        await screen.findByRole('heading', { name: 'Học' })
        return view
    }

    it('floats at the bottom right away from the call, their avatar when no camera, and opens the call again', async () => {
        const { router } = await minimized()

        const floating = await tile()
        // 16 in from the content area's right, 16 above the dock strip.
        expect(floating).toHaveStyle({ left: '768px', top: '557px', width: '240px', height: '135px' })
        expect(within(floating).getByText('Bình')).toBeVisible()
        expect(floating.querySelector('video')).toBeNull()

        await userEvent.click(within(floating).getByRole('button', { name: 'Mở cuộc gọi với Bình' }))
        expect(router.state.location.pathname).toBe('/dm/dm-binh')
        await stage()
        expect(screen.queryAllByRole('region', { name: 'Cuộc gọi với Bình' })).toHaveLength(1)
    })

    it('shows their picture when their camera is on, a rule while they speak', async () => {
        lk.people = [inRoom('an', false), inRoom('binh', true)]
        lk.speaking = ['binh']
        await minimized()
        const floating = await tile()
        expect(floating.querySelector('video')).not.toBeNull()
        expect(within(floating).getByText('Bình đang nói')).toBeInTheDocument()
    })

    it('goes to the next corner clockwise with Đổi góc, remembered for the next call', async () => {
        await minimized()
        await userEvent.click(within(await tile()).getByRole('button', { name: 'Đổi góc' }))
        expect(await tile()).toHaveStyle({ left: '16px', top: '557px' })
        await userEvent.click(within(await tile()).getByRole('button', { name: 'Đổi góc' }))
        // 16 under the Header.
        expect(await tile()).toHaveStyle({ left: '16px', top: '64px' })
        expect(localStorage.getItem('call:tile-corner')).toBe('top-left')
    })

    it('snaps to the nearest corner when dragged and let go, and does not open the call', async () => {
        const { router } = await minimized()
        const floating = await tile()
        const face = within(floating).getByRole('button', { name: 'Mở cuộc gọi với Bình' })

        fireEvent.pointerDown(face, { button: 0, buttons: 1, clientX: 800, clientY: 650, pointerId: 1 })
        fireEvent.pointerMove(face, { buttons: 1, clientX: 850, clientY: 600, pointerId: 1 })
        expect(floating).toHaveStyle({ left: '818px', top: '507px' })
        // Let go far from the last move (a quick flick): where it was let go counts, not the last move drawn.
        fireEvent.pointerUp(floating, { clientX: 100, clientY: 100, pointerId: 1 })
        fireEvent.click(face, { detail: 1 })

        expect(floating).toHaveStyle({ left: '16px', top: '64px' })
        expect(localStorage.getItem('call:tile-corner')).toBe('top-left')
        expect(router.state.location.pathname).toBe('/study')

        // Moved without the button held (let go outside the tile): nothing follows.
        fireEvent.pointerDown(face, { button: 0, buttons: 1, clientX: 100, clientY: 100, pointerId: 2 })
        fireEvent.pointerMove(face, { buttons: 0, clientX: 600, clientY: 600, pointerId: 2 })
        expect(floating).toHaveStyle({ left: '16px', top: '64px' })
        // The next real click opens the call: the drag's flag went with this press.
        fireEvent.click(face, { detail: 1 })
        expect(router.state.location.pathname).toBe('/dm/dm-binh')
    })

    it('hides with Ẩn ô until the call is over, the dock staying', async () => {
        await minimized()
        await userEvent.click(within(await tile()).getByRole('button', { name: 'Ẩn ô' }))

        expect(screen.queryByRole('region', { name: 'Cuộc gọi với Bình' })).toBeNull()
        const dock = await screen.findByRole('region', { name: 'Đang gọi' })
        // The focus to the dock's words, which open the call too.
        expect(within(dock).getByRole('link')).toHaveFocus()
    })
})

describe('Nghe ở trang khác (rà L9b)', () => {
    it('opens the caller DM as the call is held, before the answer comes: no dock nor tile on the page left', async () => {
        callsApi.acceptCall.mockReturnValue(new Promise<Call>(() => undefined))
        const { router } = renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))
        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })

        await userEvent.click(await within(card).findByRole('button', { name: 'Nghe' }))

        await waitFor(() => expect(callsApi.acceptCall).toHaveBeenCalledWith('c1'))
        expect(router.state.location.pathname).toBe('/dm/dm-binh')
        expect(screen.queryByRole('region', { name: 'Đang gọi' })).toBeNull()
        expect(await stage()).toBeVisible()
        expect(screen.getAllByRole('region', { name: 'Cuộc gọi với Bình' })).toHaveLength(1)
    })
})

describe('Rà L9b: panel, Nghe thất bại, a11y', () => {
    afterEach(() => wide(false))

    it('keeps the chat closed for the rest of the call after going away and back (D-255 6a)', async () => {
        wide(true)
        renderAt('/dm/dm-binh', ['/study'])
        await inCallWithBinh()
        await userEvent.click(await screen.findByRole('button', { name: 'Chat' }))
        expect(screen.queryByRole('complementary', { name: 'Chat' })).toBeNull()

        await userEvent.click(await screen.findByRole('button', { name: 'Thu nhỏ cuộc gọi' }))
        await screen.findByRole('heading', { name: 'Học' })
        await userEvent.click(await screen.findByRole('button', { name: 'Mở cuộc gọi với Bình' }))

        await stage()
        expect(screen.queryByRole('complementary', { name: 'Chat' })).toBeNull()
        expect(screen.getByRole('button', { name: 'Chat' })).toHaveAttribute('aria-pressed', 'false')
    })

    it('goes back to the page it was answered on when the answer fails', async () => {
        callsApi.acceptCall.mockRejectedValue(apiError(403, 'CANNOT_MESSAGE_USER'))
        const { router } = renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))
        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })

        await userEvent.click(await within(card).findByRole('button', { name: 'Nghe' }))

        expect(await screen.findByText('Không thể gọi cho người dùng này')).toBeVisible()
        await waitFor(() => expect(router.state.location.pathname).toBe('/study'))
    })

    it('has no a11y violations on the video Stage with its chat, nor on the floating tile', async () => {
        wide(true)
        lk.people = [inRoom('an', true), inRoom('binh', true)]
        renderAt('/dm/dm-binh', ['/study'])
        await inCallWithBinh(true)
        await screen.findByRole('complementary', { name: 'Chat' })
        await expectNoA11yViolations()

        await userEvent.click(await screen.findByRole('button', { name: 'Thu nhỏ cuộc gọi' }))
        await screen.findByRole('button', { name: 'Mở cuộc gọi với Bình' })
        await expectNoA11yViolations()
    })
})

describe('Gọi khi đang ở phòng, vào phòng khi đang gọi (VC-02, D-255 7)', () => {
    const inRoom = () =>
        useVoiceStore.setState({
            call: { serverId: 's1', channelId: 'v1', name: 'Phòng học im lặng', phase: 'connected' }
        })
    /** A paused session of my room, me its Host: 1860 seconds counted (31 minutes), nothing running. */
    const hostedSession = () => {
        myRoom = {
            name: 'Phòng học im lặng',
            isStudyRoom: true,
            session: {
                id: 'ss1',
                hostId: 'an',
                status: 'paused',
                phase: 'focus',
                stretchStartedAt: null,
                phaseEndsAt: null
            } as unknown as import('@/features/study').RoomSession
        }
        studyApi.fetchStudyToday.mockResolvedValue({
            todaySeconds: 2700,
            countedUntil: '2026-11-29T14:00:00.000Z',
            sessionSeconds: 1860,
            streak: 6,
            readAt: '2026-11-29T14:00:00.000Z'
        })
        studyApi.fetchNextHost.mockResolvedValue({ id: 'chi', displayName: 'Chi' })
    }
    afterEach(() => useVoiceStore.setState({ call: null }))

    it('asks before calling from a room: Hủy calls no one and stays; the room is left with no Toast once confirmed', async () => {
        inRoom()
        devices.askMicrophone.mockClear()
        voiceSession.leaveRoom.mockClear()
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing'))
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))

        const dialog = await screen.findByRole('dialog', { name: 'Gọi cho Bình?' })
        // A voice room with no session: only the room (09 › Rời phòng để gọi).
        expect(within(dialog).getByText('Bạn sẽ rời Phòng học im lặng.')).toBeVisible()
        expect(devices.askMicrophone).not.toHaveBeenCalled()
        await userEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(callsApi.startCall).not.toHaveBeenCalled()
        expect(voiceSession.leaveRoom).not.toHaveBeenCalled()

        await userEvent.click(screen.getByRole('button', { name: 'Gọi thoại' }))
        await userEvent.click(await screen.findByRole('button', { name: 'Rời phòng và gọi' }))
        expect(await within(await stage()).findByText('Đang gọi…')).toBeVisible()
        expect(voiceSession.leaveRoom).toHaveBeenCalled()
        expect(screen.queryByText(/Đã rời/)).not.toBeInTheDocument()
    })

    it('names whom it calls from the Friends page though my DMs are not read yet (rà L9c1)', async () => {
        inRoom()
        const { fetchRelationships } = await import('../api/social.api')
        vi.mocked(fetchRelationships).mockResolvedValue([
            {
                type: 'friend',
                since: '2026-10-01T00:00:00.000Z',
                presence: 'online',
                activity: null,
                note: null,
                user: CHI
            }
        ])
        dmsApi.fetchDms.mockReturnValue(new Promise(() => undefined))
        dmsApi.openDm.mockResolvedValue(dm('dm-chi', CHI))
        renderAt('/friends?tab=all')

        await userEvent.click(await screen.findByRole('button', { name: 'Thêm: Chi' }))
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Gọi thoại' }))

        expect(await screen.findByRole('dialog', { name: 'Gọi cho Chi?' })).toBeVisible()
    })

    it('says the minutes studied in the session, and the next Host to its Host', async () => {
        inRoom()
        hostedSession()
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi video' }))

        const dialog = await screen.findByRole('dialog', { name: 'Gọi cho Bình?' })
        expect(
            await within(dialog).findByText(
                'Bạn sẽ rời Phòng học im lặng. 31 phút đã học được giữ nguyên. Chi sẽ điều khiển phiên học.'
            )
        ).toBeVisible()
        expect(studyApi.fetchNextHost).toHaveBeenCalledWith('ss1')
        await expectNoA11yViolations(dialog)
    })

    it('tells the Host leaving that no one will control the session, on the question and the card (D-255 7e)', async () => {
        inRoom()
        hostedSession()
        studyApi.fetchNextHost.mockResolvedValue(null)
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        const dialog = await screen.findByRole('dialog', { name: 'Gọi cho Bình?' })
        expect(
            await within(dialog).findByText(
                'Bạn sẽ rời Phòng học im lặng. 31 phút đã học được giữ nguyên. Phiên học vẫn chạy nhưng chưa có người điều khiển.'
            )
        ).toBeVisible()
        await userEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))

        heard('call.ringing', call('c1', 'ringing', false))
        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })
        expect(
            await within(card).findByText(
                'Nghe máy sẽ rời Phòng học im lặng · 31 phút đã học được giữ · phiên học chưa có người điều khiển'
            )
        ).toBeVisible()
    })

    it('says nothing of the next Host while it cannot be read', async () => {
        inRoom()
        hostedSession()
        studyApi.fetchNextHost.mockRejectedValue(new Error('offline'))
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        const dialog = await screen.findByRole('dialog', { name: 'Gọi cho Bình?' })
        expect(
            await within(dialog).findByText('Bạn sẽ rời Phòng học im lặng. 31 phút đã học được giữ nguyên.')
        ).toBeVisible()
        await waitFor(() => expect(studyApi.fetchNextHost).toHaveBeenCalled())
        expect(within(dialog).queryByText(/điều khiển/)).not.toBeInTheDocument()
    })

    it('closes the question, calling no one, once out of the room meanwhile', async () => {
        inRoom()
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        await screen.findByRole('dialog', { name: 'Gọi cho Bình?' })

        act(() => useVoiceStore.setState({ call: null }))

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(callsApi.startCall).not.toHaveBeenCalled()
    })

    it('takes a press over an open dialog, the dialog left open (D-255 7d)', async () => {
        callsApi.declineCall.mockResolvedValue(call('c1', 'declined', false))
        renderAt('/cycle')
        await screen.findByRole('dialog', { name: 'Đổi chu kỳ' })
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))

        await userEvent.click(await screen.findByRole('button', { name: 'Từ chối' }))

        expect(callsApi.declineCall).toHaveBeenCalledWith('c1')
        expect(screen.getByRole('dialog', { name: 'Đổi chu kỳ' })).toBeInTheDocument()
    })

    it('asks nothing out of a room, and reads neither the day nor the next Host', async () => {
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing'))
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        expect(await within(await stage()).findByText('Đang gọi…')).toBeVisible()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(studyApi.fetchStudyToday).not.toHaveBeenCalled()
        expect(studyApi.fetchNextHost).not.toHaveBeenCalled()
    })

    it('tells on the incoming card that answering leaves the room, Nghe named Rời phòng và nghe', async () => {
        inRoom()
        hostedSession()
        renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))

        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })
        expect(
            await within(card).findByText(
                'Nghe máy sẽ rời Phòng học im lặng · 31 phút đã học được giữ · Chi sẽ điều khiển phiên học'
            )
        ).toBeVisible()
        expect(within(card).getByRole('button', { name: 'Rời phòng và nghe' })).toBeVisible()
        // Its name under it on two lines (C-49).
        expect(within(card).getByText(/Rời phòng/, { selector: 'span' }).innerHTML).toBe('Rời phòng<br>và nghe')
        expect(within(card).queryByRole('button', { name: 'Nghe' })).not.toBeInTheDocument()
    })

    it('shows no room line on a card out of a room', async () => {
        renderAt('/study')
        await settled()
        heard('call.ringing', call('c1', 'ringing', false))
        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })
        expect(within(card).getByRole('button', { name: 'Nghe' })).toBeVisible()
        expect(within(card).queryByText(/Nghe máy sẽ rời/)).not.toBeInTheDocument()
    })

    it('answers voice about the account call: this tab ringing out, or another tab in one; none ringing to me', async () => {
        const { client } = renderAt('/study')
        await settled()
        expect(callForRooms.current()).toBeNull()

        // Another tab's call, as GET /me/call holds it: ended by the API, its tab hearing call.ended.
        act(() => void client.setQueryData<MyCall>(['social', 'call'], { current: call('c9', 'active'), incoming: [] }))
        expect(callForRooms.current()).toEqual({ name: 'Bình' })
        callsApi.endCall.mockResolvedValue(call('c9', 'ended'))
        await act(() => callForRooms.end())
        expect(callsApi.endCall).toHaveBeenCalledWith('c9')
        expect(callForRooms.current()).toBeNull()

        // Ringing to me is no call of mine yet.
        heard('call.ringing', call('c2', 'ringing', false, { user: CHI }))
        expect(callForRooms.current()).toBeNull()
    })

    it('hangs up this tab’s own call when voice ends it', async () => {
        callsApi.startCall.mockResolvedValue(call('c1', 'ringing'))
        callsApi.endCall.mockResolvedValue(call('c1', 'missed', true, { endReason: 'cancelled' }))
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        await within(await stage()).findByText('Đang gọi…')
        expect(callForRooms.current()).toEqual({ name: 'Bình' })

        await act(() => callForRooms.end())

        expect(callsApi.endCall).toHaveBeenCalledWith('c1')
        await waitFor(() => expect(screen.queryByRole('region', { name: 'Cuộc gọi với Bình' })).not.toBeInTheDocument())
    })
})

describe('Mic, camera bị chặn và tab khác (D-255 7c, 7f; 09 DM-EDGE)', () => {
    it('opens Bật lại mic at the header call button of that kind when the mic is blocked, from a friend row too', async () => {
        const { fetchRelationships } = await import('../api/social.api')
        vi.mocked(fetchRelationships).mockResolvedValue([
            {
                type: 'friend',
                since: '2026-10-01T00:00:00.000Z',
                presence: 'online',
                activity: null,
                note: null,
                user: BINH
            }
        ])
        devices.askMicrophone.mockResolvedValue('blocked')
        const { router } = renderAt('/friends?tab=all')

        await userEvent.click(await screen.findByRole('button', { name: 'Thêm: Bình' }))
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Gọi video' }))

        await waitFor(() => expect(router.state.location.pathname).toBe('/dm/dm-binh'))
        const help = await screen.findByRole('dialog')
        expect(await within(help).findByText('Trình duyệt đang chặn mic nên chưa gọi được.')).toBeVisible()
        expect(within(help).getByText('Bật lại mic')).toBeVisible()
        expect(within(help).getByText('2. Ở mục Micrô, chọn Cho phép.')).toBeVisible()
        expect(callsApi.startCall).not.toHaveBeenCalled()
        // No Toast besides it: the Popover says it.
        expect(screen.getAllByText('Trình duyệt đang chặn mic nên chưa gọi được.')).toHaveLength(1)
        await expectNoA11yViolations()
        // The focus moving out (the DM's composer taking it as the page opens) does not close it.
        const other = screen.getByRole('button', { name: 'Hồ sơ' })
        act(() => other.focus())
        expect(document.activeElement).toBe(other)
        expect(screen.getByRole('dialog')).toBeVisible()

        allowAgain('mic')
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    it('closes Bật lại mic once the DM is left, not to open again on coming back', async () => {
        devices.askMicrophone.mockResolvedValue('blocked')
        const { router } = renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        expect(await screen.findByRole('dialog')).toBeVisible()

        await act(() => router.navigate('/study'))
        await screen.findByRole('heading', { name: 'Học' })
        await act(() => router.navigate('/dm/dm-binh'))
        expect(await screen.findByRole('button', { name: 'Gọi thoại' })).toBeVisible()
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('greys Nghe on the card when the browser already blocks the mic; Từ chối still works; Cách bật lại helps', async () => {
        devices.deviceDenied.mockResolvedValue(true)
        callsApi.declineCall.mockResolvedValue(call('c1', 'declined', false))
        renderAt('/study')
        await screen.findByRole('heading', { name: 'Học' })

        heard('call.ringing', call('c1', 'ringing', false))

        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })
        expect(await within(card).findByText('Trình duyệt đang chặn mic nên chưa nghe máy được')).toBeVisible()
        expect(await within(card).findByRole('button', { name: 'Nghe' }, { timeout: 3000 })).toHaveAttribute(
            'aria-disabled',
            'true'
        )
        await userEvent.click(within(card).getByRole('button', { name: 'Cách bật lại' }))
        expect(await screen.findByText('Bật lại mic')).toBeVisible()
        await expectNoA11yViolations()

        allowAgain('mic')
        await waitFor(() =>
            expect(within(card).getByRole('button', { name: 'Nghe' })).not.toHaveAttribute('aria-disabled')
        )
        expect(within(card).queryByText('Trình duyệt đang chặn mic nên chưa nghe máy được')).toBeNull()

        await userEvent.click(within(card).getByRole('button', { name: 'Từ chối' }))
        expect(callsApi.declineCall).toHaveBeenCalledWith('c1')
    })

    it('says the mic is blocked on the card once Nghe is refused, with no Toast, and stays on the page', async () => {
        devices.askMicrophone.mockResolvedValue('blocked')
        // Not blocked as the card shows; blocked once the press asked (the browser's own answer).
        devices.deviceDenied.mockResolvedValueOnce(false).mockResolvedValue(true)
        const { router } = renderAt('/study')
        await screen.findByRole('heading', { name: 'Học' })
        heard('call.ringing', call('c1', 'ringing', false, { video: true }))
        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })

        await userEvent.click(await within(card).findByRole('button', { name: 'Nghe có video' }, { timeout: 3000 }))

        expect(await within(card).findByText('Trình duyệt đang chặn mic nên chưa nghe máy được')).toBeVisible()
        expect(within(card).getByRole('button', { name: 'Nghe' })).toHaveAttribute('aria-disabled', 'true')
        expect(within(card).getByRole('button', { name: 'Nghe có video' })).toHaveAttribute('aria-disabled', 'true')
        expect(screen.queryByText('Trình duyệt đang chặn mic nên chưa nghe máy được.')).toBeNull()
        expect(callsApi.acceptCall).not.toHaveBeenCalled()
        expect(router.state.location.pathname).toBe('/study')
    })

    it('keeps Nghe pressable when the press was refused but the browser does not block the mic (its prompt closed)', async () => {
        devices.askMicrophone.mockResolvedValueOnce('blocked')
        callsApi.acceptCall.mockResolvedValue(call('c1', 'active', false))
        renderAt('/study')
        await screen.findByRole('heading', { name: 'Học' })
        heard('call.ringing', call('c1', 'ringing', false))
        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })

        await userEvent.click(await within(card).findByRole('button', { name: 'Nghe' }, { timeout: 3000 }))

        expect(await within(card).findByText('Trình duyệt đang chặn mic nên chưa nghe máy được')).toBeVisible()
        const accept = within(card).getByRole('button', { name: 'Nghe' })
        expect(accept).not.toHaveAttribute('aria-disabled')
        await userEvent.click(accept)
        await waitFor(() => expect(callsApi.acceptCall).toHaveBeenCalledWith('c1'))
    })

    it('tells the camera is blocked mid-call: the Banner, Camera opening Bật lại camera, the call going on', async () => {
        renderAt('/dm/dm-binh')
        await inCallWithBinh()
        const page = await stage()
        link.setCamera.mockResolvedValue('blocked')

        await userEvent.click(within(page).getByRole('button', { name: 'Bật camera' }))

        expect(await screen.findByText('Trình duyệt đang chặn camera · cuộc gọi vẫn tiếp tục bằng thoại')).toBeVisible()
        const camera = within(page).getByRole('button', { name: 'Trình duyệt đang chặn camera' })
        await userEvent.click(camera)
        const help = await screen.findByRole('dialog')
        expect(within(help).getByText('Trình duyệt đang chặn camera.')).toBeVisible()
        expect(within(help).getByText('Bật lại camera')).toBeVisible()
        expect(within(page).getByText(/^00:0\d$/)).toBeVisible()
        await expectNoA11yViolations()

        await userEvent.keyboard('{Escape}')
        await userEvent.click(screen.getByRole('button', { name: 'Cách bật lại' }))
        expect(await screen.findByRole('dialog')).toBeVisible()

        allowAgain('camera')
        await waitFor(() =>
            expect(screen.queryByText('Trình duyệt đang chặn camera · cuộc gọi vẫn tiếp tục bằng thoại')).toBeNull()
        )
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(within(page).getByRole('button', { name: 'Bật camera' })).not.toHaveAttribute('aria-disabled')
    })

    it('never says another tab for the call this tab is placing, its word beating the answer', async () => {
        let answer: (value: Call) => void = () => undefined
        callsApi.startCall.mockImplementation(() => new Promise<Call>((done) => (answer = done)))
        renderAt('/dm/dm-binh')
        await userEvent.click(await screen.findByRole('button', { name: 'Gọi thoại' }))
        await waitFor(() => expect(callsApi.startCall).toHaveBeenCalled())

        heard('call.ringing', call('c1', 'ringing'))
        // My calls' readers drawn again after the word.
        await act(() => new Promise((done) => setTimeout(done, 100)))
        expect(screen.queryByText(/ở một tab khác/)).toBeNull()

        await act(async () => answer(call('c1', 'ringing')))
        expect(await stage()).toBeVisible()
        expect(screen.queryByText(/ở một tab khác/)).toBeNull()
    })

    it('never says another tab while a reload goes back into the call this tab held', async () => {
        vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' } as unknown as PerformanceEntry])
        const { resetCallRejoin } = await import('../lib/call-keep')
        resetCallRejoin()
        sessionStorage.setItem('social.call', 'c1')
        callsApi.fetchMyCall.mockResolvedValue({ current: call('c1', 'active'), incoming: [] })
        const said: string[] = []
        // Every node put in, even one taken out again before anyone looks.
        const watch = new MutationObserver((records) => {
            for (const record of records)
                for (const node of record.addedNodes)
                    if (node.textContent?.includes('ở một tab khác')) said.push('other tab')
        })
        watch.observe(document.body, { childList: true, subtree: true, characterData: true })
        try {
            renderAt('/dm/dm-binh')
            expect(await stage()).toBeVisible()
            expect(said).toEqual([])
        } finally {
            watch.disconnect()
            vi.restoreAllMocks()
            resetCallRejoin()
        }
    })

    it('tells a call held in another tab on its DM, the call buttons off; another DM keeps its words', async () => {
        callsApi.fetchMyCall.mockResolvedValue({ current: call('c9', 'active'), incoming: [] })
        const { router } = renderAt('/dm/dm-binh')

        expect(await screen.findByText('Bạn đang gọi với Bình ở một tab khác.')).toBeVisible()
        expect(screen.getByRole('button', { name: 'Gọi thoại: Đang gọi ở tab khác' })).toHaveAttribute(
            'aria-disabled',
            'true'
        )
        expect(screen.queryByRole('region', { name: 'Cuộc gọi với Bình' })).toBeNull()
        expect(screen.queryByRole('region', { name: 'Đang gọi' })).toBeNull()

        await act(() => router.navigate('/dm/dm-chi'))
        expect(await screen.findByRole('button', { name: 'Gọi thoại: Bạn đang trong cuộc gọi với Bình' })).toBeVisible()
        expect(screen.queryByText('Bạn đang gọi với Bình ở một tab khác.')).toBeNull()
        expect(screen.queryByText(/ở một tab khác/)).toBeNull()

        heard('call.ended', call('c9', 'ended', true, { endedAt: new Date().toISOString() }))
        await act(() => router.navigate('/dm/dm-binh'))
        expect(await screen.findByRole('button', { name: 'Gọi thoại' })).toBeVisible()
        expect(screen.queryByText('Bạn đang gọi với Bình ở một tab khác.')).toBeNull()
    })
})

describe('Kết nối lại (09 DM-EDGE reconnecting / dropped, D-255 7f)', () => {
    afterEach(() => {
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    it('dims them while this tab reconnects, and ends here after 30 seconds: Mất kết nối, no end sent', async () => {
        callsApi.endCall.mockResolvedValue(call('c1', 'ended'))
        lk.people = [inRoom('an', false), inRoom('binh', false)]
        lk.speaking = ['binh']
        renderAt('/dm/dm-binh')
        await inCallWithBinh()
        expect(screen.getByText('Bình đang nói')).toBeInTheDocument()
        vi.useFakeTimers({ shouldAdvanceTime: true })

        act(() => linkEvents().onReconnecting())

        const page = await stage()
        expect(within(page).getByText('Đang kết nối lại…')).toBeVisible()
        expect(within(page).getByText('Bình').closest('[data-away]')).not.toBeNull()
        // Away: no speaking-ring.
        expect(screen.queryByText('Bình đang nói')).toBeNull()
        await act(() => vi.advanceTimersByTimeAsync(29_000))
        expect(within(page).getByText('Đang kết nối lại…')).toBeVisible()

        await act(() => vi.advanceTimersByTimeAsync(1_000))

        expect(await within(await stage()).findByText(/^Mất kết nối · 00:3\d$/)).toBeVisible()
        expect(link.leave).toHaveBeenCalled()
        expect(callsApi.endCall).not.toHaveBeenCalled()
        // Its word, once it comes, changes nothing here.
        heard('call.ended', call('c1', 'ended', true, { endedAt: new Date().toISOString() }))
        expect(sounds.playCallEnd).toHaveBeenCalledTimes(1)
    })

    it('leaves its DM as before a call once dropped here, the backend still holding it for its 30 seconds', async () => {
        renderAt('/dm/dm-binh')
        await inCallWithBinh()
        vi.useFakeTimers({ shouldAdvanceTime: true })
        act(() => linkEvents().onReconnecting())
        await act(() => vi.advanceTimersByTimeAsync(30_000))
        await within(await stage()).findByText(/^Mất kết nối · /)
        // The result gone: its DM as before a call.
        await act(() => vi.advanceTimersByTimeAsync(5_000))
        expect(await screen.findByRole('button', { name: 'Gọi thoại' })).toBeVisible()
        expect(screen.queryByText(/ở một tab khác/)).toBeNull()

        // The socket back: my calls read again, the backend not done with it yet.
        callsApi.fetchMyCall.mockResolvedValue({ current: call('c1', 'active'), incoming: [] })
        const reads = callsApi.fetchMyCall.mock.calls.length
        act(() => emitRealtimeEvent('ready', {}))
        await waitFor(() => expect(callsApi.fetchMyCall.mock.calls.length).toBeGreaterThan(reads))
        await act(() => vi.advanceTimersByTimeAsync(5_000))

        expect(await screen.findByRole('button', { name: 'Gọi thoại' })).toBeVisible()
        expect(screen.queryByText(/ở một tab khác/)).toBeNull()
    })

    it('keeps the first 30 seconds when LiveKit gives up on the link while reconnecting', async () => {
        renderAt('/dm/dm-binh')
        await inCallWithBinh()
        vi.useFakeTimers({ shouldAdvanceTime: true })
        act(() => linkEvents().onReconnecting())
        await act(() => vi.advanceTimersByTimeAsync(20_000))
        act(() => linkEvents().onEnd('lost'))
        await act(() => vi.advanceTimersByTimeAsync(10_000))
        expect(await within(await stage()).findByText(/^Mất kết nối · /)).toBeVisible()
    })

    it('shows no Mất kết nối once ended here while reconnecting', async () => {
        callsApi.endCall.mockResolvedValue(call('c1', 'ended', true, { endedAt: new Date().toISOString() }))
        renderAt('/dm/dm-binh')
        await inCallWithBinh()
        vi.useFakeTimers({ shouldAdvanceTime: true })
        act(() => linkEvents().onReconnecting())
        await userEvent.click(within(await stage()).getByRole('button', { name: 'Kết thúc cuộc gọi' }))
        await act(() => vi.advanceTimersByTimeAsync(31_000))
        expect(screen.queryByText(/^Mất kết nối/)).toBeNull()
    })

    it('keeps the call when the link comes back within 30 seconds', async () => {
        renderAt('/dm/dm-binh')
        await inCallWithBinh()
        vi.useFakeTimers({ shouldAdvanceTime: true })

        act(() => linkEvents().onReconnecting())
        await act(() => vi.advanceTimersByTimeAsync(20_000))
        act(() => linkEvents().onReconnected())
        await act(() => vi.advanceTimersByTimeAsync(15_000))

        const page = await stage()
        expect(within(page).getByText('Cuộc gọi thoại ·')).toBeVisible()
        expect(within(page).queryByText(/^Mất kết nối/)).toBeNull()
        expect(within(page).getByText('Bình').closest('[data-away]')).toBeNull()

        // Lost again: its own 30 seconds, not what was left of the first.
        act(() => linkEvents().onReconnecting())
        await act(() => vi.advanceTimersByTimeAsync(5_000))
        act(() => linkEvents().onReconnected())
        await act(() => vi.advanceTimersByTimeAsync(5_000))
        act(() => linkEvents().onReconnecting())
        await act(() => vi.advanceTimersByTimeAsync(25_000))
        expect(within(page).getByText('Đang kết nối lại…')).toBeVisible()
        await act(() => vi.advanceTimersByTimeAsync(5_000))
        expect(await within(await stage()).findByText(/^Mất kết nối · /)).toBeVisible()
    })

    it('says they are reconnecting on the Stage and in the dock, their tile dimmed, until they are back', async () => {
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
            top: 0,
            bottom: 708,
            left: 0,
            right: 1024,
            width: 1024,
            height: 708,
            x: 0,
            y: 0
        } as DOMRect)
        renderAt('/dm/dm-binh', ['/study'])
        await inCallWithBinh()

        act(() => linkEvents().onOthersAway?.(true))

        const page = await stage()
        expect(within(page).getByText('Bình đang kết nối lại…')).toBeVisible()
        expect(within(page).queryByText('Cuộc gọi thoại ·')).toBeNull()
        expect(within(page).getByText('Bình').closest('[data-away]')).not.toBeNull()

        await userEvent.click(within(page).getByRole('button', { name: 'Thu nhỏ cuộc gọi' }))
        await screen.findByRole('heading', { name: 'Học' })
        const dock = await screen.findByRole('region', { name: 'Đang gọi' })
        expect(within(dock).getByText('Bình đang kết nối lại…')).toBeVisible()
        expect(within(dock).queryByText(/^\d\d:\d\d$/)).toBeNull()
        const tile = await screen.findByRole('region', { name: 'Cuộc gọi với Bình' })
        expect(tile.querySelector('[data-away]')).not.toBeNull()

        act(() => linkEvents().onOthersAway?.(false))
        expect(await within(dock).findByText(/^\d\d:\d\d$/)).toBeVisible()
        expect(within(dock).queryByText('Bình đang kết nối lại…')).toBeNull()
        expect(tile.querySelector('[data-away]')).toBeNull()
    })
})

describe('Đối chiếu frame L9 (C-03, C-48, C-49)', () => {
    it('paints my own avatar primary on the Stage, theirs on surface-3 (C-03)', async () => {
        lk.people = [inRoom('an', false), inRoom('binh', false)]
        renderAt('/dm/dm-binh')
        await inCallWithBinh()
        const page = await stage()
        expect(within(page).getByText('A')).toHaveClass('bg-primary', 'text-on-primary')
        expect(within(page).getByText('B')).toHaveClass('bg-surface-3')
    })

    it('paints my own avatar primary on my tile with my camera off (C-03)', async () => {
        lk.people = [inRoom('an', false), inRoom('binh', true)]
        renderAt('/dm/dm-binh')
        await inCallWithBinh(true)
        const video = await stage()
        expect(within(video).getByText('A')).toHaveClass('bg-primary', 'text-on-primary')
    })

    it('centres Bật lại camera over the Camera button (09 DM-EDGE camera-blocked)', async () => {
        lk.people = [inRoom('an', false), inRoom('binh', false)]
        renderAt('/dm/dm-binh')
        await inCallWithBinh()
        const page = await stage()
        link.setCamera.mockResolvedValue('blocked')
        await userEvent.click(within(page).getByRole('button', { name: 'Bật camera' }))
        await userEvent.click(await within(page).findByRole('button', { name: 'Trình duyệt đang chặn camera' }))
        expect(await screen.findByRole('dialog')).toHaveAttribute('data-align', 'center')
    })

    it('boxes the mic line of the card, Cách bật lại a text button on its own line (09 S-CALL-02 mic-blocked)', async () => {
        devices.deviceDenied.mockResolvedValue(true)
        renderAt('/study')
        await screen.findByRole('heading', { name: 'Học' })
        heard('call.ringing', call('c1', 'ringing', false))
        const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })
        const line = (await within(card).findByText('Trình duyệt đang chặn mic nên chưa nghe máy được')).closest(
            '[role=status]'
        )
        expect(line).toHaveClass('bg-surface-2', 'rounded-input')
        // Read out as two words apart, the button only drawn on its own line.
        expect(line?.textContent).toBe('Trình duyệt đang chặn mic nên chưa nghe máy được Cách bật lại')
        const how = within(card).getByRole('button', { name: 'Cách bật lại' })
        expect(how).toHaveClass('block', 'text-primary', 'font-semibold')
        // A target 24 high at least (WCAG 2.5.8), now on a line of its own.
        expect(how).toHaveStyle({ minHeight: '24px' })
    })

    it('boxes the room line of the card too (09 S-CALL-02 incoming-in-room)', async () => {
        useVoiceStore.setState({
            call: { serverId: 's1', channelId: 'v1', name: 'Phòng học im lặng', phase: 'connected' }
        })
        try {
            renderAt('/study')
            await settled()
            heard('call.ringing', call('c1', 'ringing', false))
            const card = await screen.findByRole('region', { name: 'Cuộc gọi đến' })
            const line = await within(card).findByText(/^Nghe máy sẽ rời Phòng học im lặng/)
            expect(line.closest('p')).toHaveClass('bg-surface-2', 'rounded-input')
        } finally {
            useVoiceStore.setState({ call: null })
        }
    })
})
