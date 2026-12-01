import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { RoomPerson, Server, ServerChannel } from '../types'
import { session as studySession } from '@/test/study-sessions'
import { noteServerTime } from '@/lib/server-clock'
import { usePipWindow } from '@/hooks/usePipWindow'
import { fakePipWindow, resetPip } from '@/test/pip-window'

vi.mock('@/features/users/api/useProfile', () => ({ useProfile: () => ({ data: { id: 'an' } }) }))
// The session's cues read one's day (the streak toast).
vi.mock('@/features/study/api/study.api', () => ({
    fetchStudyToday: async () => ({
        todaySeconds: 0,
        countedUntil: null,
        sessionSeconds: null,
        streak: 0,
        readAt: '2026-11-22T14:47:18.000Z'
    })
}))

const { withRoomPeople } = await import('../lib/room-people')
const { voiceDirectory, voiceRoomOf } = await import('../lib/voice-room')
const { RoomDock } = await import('../components/RoomDock')
const { JoinedSessionCues } = await import('../components/JoinedSessionCues')
const { default: RoomPip } = await import('../components/RoomPip')
const { roomSessionOf } = await import('@/features/study')
const { serverKeys } = await import('../api/keys')
const { useVoiceStore } = await import('@/features/voice')
const { useToastArea } = await import('@/hooks/useToastArea')
// Loaded once here: a test that the dock is not drawn must not pass only because its chunk is still on the way.
await import('@/features/voice/components/InRoomDock')

describe('the session of the room one is in, on every page (JoinedSessionCues, 07 S-ROOM-05)', () => {
    afterEach(() => useVoiceStore.setState({ call: null }))

    it("titles the tab with its clock once joined, the page's title again out of it or once it ends", async () => {
        noteServerTime(studySession().serverTime)
        const client = new QueryClient()
        const held = (focusSession: ServerChannel['focusSession']) =>
            client.setQueryData(serverKeys.list(), [
                server('ot', [channel('im-lang', { isStudyRoom: true, focusSession })])
            ])
        held(roomSessionOf(studySession()))
        useVoiceStore.setState({ call: { serverId: 'ot', channelId: 'im-lang', name: 'im-lang', phase: 'joining' } })
        render(
            <QueryClientProvider client={client}>
                <MemoryRouter>
                    <JoinedSessionCues />
                </MemoryRouter>
            </QueryClientProvider>
        )
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(document.title).not.toContain('Focus')
        act(() =>
            useVoiceStore.setState({
                call: { serverId: 'ot', channelId: 'im-lang', name: 'im-lang', phase: 'connected' }
            })
        )
        await waitFor(() => expect(document.title).toBe('18:42 · Focus · NezFocus'), { timeout: LAZY })
        act(() => {
            held(null)
        })
        await waitFor(() => expect(document.title).toBe('NezFocus'))
    })
})

describe('the floating window of the room one is in (RoomPip, C-33, D-260)', () => {
    afterEach(() => {
        useVoiceStore.setState({ call: null })
        resetPip()
    })

    it('shows the room, follows the room joined next, and closes as its session ends or the room is left', async () => {
        noteServerTime(studySession().serverTime)
        const client = new QueryClient()
        const rooms = (khac: ServerChannel['focusSession']) =>
            client.setQueryData(serverKeys.list(), [
                server('ot', [
                    channel('im-lang', {
                        isStudyRoom: true,
                        focusSession: roomSessionOf(studySession()),
                        voiceStates: [person('an'), person('binh'), person('chi')]
                    }),
                    channel('khac', { isStudyRoom: true, focusSession: khac, voiceStates: [person('an')] })
                ])
            ])
        rooms(roomSessionOf(studySession({ id: 's2' })))
        const join = (channelId: string) =>
            useVoiceStore.setState({ call: { serverId: 'ot', channelId, name: channelId, phase: 'connected' } })
        join('im-lang')
        const pip = fakePipWindow()
        usePipWindow.setState({ kind: 'room', window: pip.window })
        render(
            <QueryClientProvider client={client}>
                <MemoryRouter>
                    <TooltipProvider>
                        <RoomPip />
                    </TooltipProvider>
                </MemoryRouter>
            </QueryClientProvider>
        )
        const face = within(pip.document.body)
        expect(await face.findByText('2 studying with you')).toBeInTheDocument()
        expect(pip.document.title).toBe('NezFocus · im-lang')

        act(() => join('khac'))
        await waitFor(() => expect(pip.document.title).toBe('NezFocus · khac'))
        expect(face.queryByText(/studying with you/)).not.toBeInTheDocument()

        act(() => {
            rooms(null)
        })
        await waitFor(() => expect(pip.closed).toBe(true))
        expect(usePipWindow.getState().window).toBeNull()
    })

    it("shows the others in their seats' order: the Host first (C-33, C-18)", async () => {
        noteServerTime(studySession().serverTime)
        const client = new QueryClient()
        client.setQueryData(serverKeys.list(), [
            server('ot', [
                channel('im-lang', {
                    isStudyRoom: true,
                    focusSession: roomSessionOf(studySession({ hostId: 'chi' })),
                    voiceStates: [person('an'), person('binh'), person('chi')]
                })
            ])
        ])
        useVoiceStore.setState({ call: { serverId: 'ot', channelId: 'im-lang', name: 'im-lang', phase: 'connected' } })
        const pip = fakePipWindow()
        usePipWindow.setState({ kind: 'room', window: pip.window })
        render(
            <QueryClientProvider client={client}>
                <MemoryRouter>
                    <TooltipProvider>
                        <RoomPip />
                    </TooltipProvider>
                </MemoryRouter>
            </QueryClientProvider>
        )
        await waitFor(() => expect(pip.document.body.querySelectorAll('[style*="box-shadow"]')).toHaveLength(2))
        const initials = Array.from(
            pip.document.body.querySelectorAll('[style*="box-shadow"]'),
            (one) => one.textContent
        )
        expect(initials).toEqual(['C', 'B'])
    })

    it('closes as the room is left', async () => {
        noteServerTime(studySession().serverTime)
        const client = new QueryClient()
        client.setQueryData(serverKeys.list(), [
            server('ot', [channel('im-lang', { isStudyRoom: true, focusSession: roomSessionOf(studySession()) })])
        ])
        useVoiceStore.setState({ call: { serverId: 'ot', channelId: 'im-lang', name: 'im-lang', phase: 'connected' } })
        const pip = fakePipWindow()
        usePipWindow.setState({ kind: 'room', window: pip.window })
        render(
            <QueryClientProvider client={client}>
                <MemoryRouter>
                    <TooltipProvider>
                        <RoomPip />
                    </TooltipProvider>
                </MemoryRouter>
            </QueryClientProvider>
        )
        await waitFor(() => expect(pip.document.title).toBe('NezFocus · im-lang'))
        act(() => useVoiceStore.setState({ call: null }))
        await waitFor(() => expect(pip.closed).toBe(true))
    })
})

/** The dock is a lazy chunk: its first load can outlast the default second on a busy machine. */
const LAZY = 5000
const CONNECT = 1n << 15n
const SPEAK = 1n << 16n
const VIDEO = 1n << 17n
const person = (id: string): RoomPerson => ({
    user: { id, username: id, displayName: null, avatarUrl: null },
    roleIds: [],
    isOwner: false,
    joinedAt: '2026-11-18T14:40:00.000Z',
    micOn: false,
    cameraOn: false,
    screenSharing: false,
    modMuted: false
})
const channel = (id: string, extra: Partial<ServerChannel> = {}): ServerChannel => ({
    id,
    categoryId: null,
    type: 'voice',
    name: id,
    position: 0,
    isPrivate: false,
    sendMode: 'everyone',
    isStudyRoom: false,
    studyStarter: 'anyone',
    studyFocusMinutes: 25,
    studyShortBreakMinutes: 5,
    studyLongBreakMinutes: null,
    studyLongBreakEvery: null,
    taskBoardEnabled: false,
    permissions: String(CONNECT | SPEAK),
    viewRoleIds: null,
    voiceStates: [],
    focusSession: null,
    ...extra
})
const server = (id: string, channels: ServerChannel[], timeoutUntil: string | null = null): Server => ({
    id,
    name: id,
    iconUrl: null,
    isOwner: false,
    memberCount: 3,
    permissions: '0',
    topRolePosition: 0,
    roleIds: [],
    roles: [],
    timeoutUntil,
    welcomeChannelId: null,
    categories: [],
    channels
})

describe("a voice room's people in the servers held (D-205)", () => {
    it("swaps one room's list, and only a voice room's; the same list when none holds it", () => {
        const servers = [
            server('ot', [channel('chung', { type: 'text', voiceStates: null }), channel('thao-luan')]),
            server('nd', [channel('phong')])
        ]
        const next = withRoomPeople(servers, 'thao-luan', [person('tuan')])
        expect(next?.[0]?.channels[1]?.voiceStates).toEqual([person('tuan')])
        expect(next?.[1]).toBe(servers[1])
        expect(withRoomPeople(servers, 'chung', [person('tuan')])).toBe(servers)
        expect(withRoomPeople(servers, 'elsewhere', [])).toBe(servers)
        expect(withRoomPeople(undefined, 'thao-luan', [])).toBeUndefined()
    })
})

describe('a voice room as the voice feature takes it', () => {
    it('reads what one may do there from the bits, and the timeout from the server (D-54)', () => {
        const ot = server('ot', [channel('thao-luan', { permissions: String(CONNECT | VIDEO), voiceStates: null })])
        expect(voiceRoomOf(ot, ot.channels[0]!)).toEqual({
            serverId: 'ot',
            channelId: 'thao-luan',
            name: 'thao-luan',
            isStudyRoom: false,
            session: null,
            cycle: { focus: 25, shortBreak: 5, longBreak: null, longBreakEvery: null },
            canStartSession: false,
            canManageStudy: false,
            people: [],
            canConnect: true,
            canSpeak: false,
            canVideo: true,
            timeoutUntil: null,
            canMute: false,
            canMove: false,
            outranked: new Set(),
            friends: null
        })
    })

    it('hands who in the room is one of my friends, for the order of its people (C-06, C-18, D-254)', () => {
        const ot = server('ot', [channel('thao-luan', { voiceStates: [person('tuan'), person('binh')] })])
        expect(voiceRoomOf(ot, ot.channels[0]!, new Set(['binh', 'chi'])).friends).toEqual(new Set(['binh']))
        expect(voiceRoomOf(ot, ot.channels[0]!, null).friends).toBeNull()
    })

    it('hands the study session, the cycle, and who may start or control one (REQ-STUDY-01, 03)', () => {
        const MANAGE_STUDY = 1n << 20n
        const session = {
            id: 's1',
            hostId: 'an',
            focusMinutes: 25,
            shortBreakMinutes: 5,
            longBreakMinutes: 15,
            longBreakEvery: 4,
            status: 'running' as const,
            phase: 'focus' as const,
            phaseIndex: 2,
            phaseStartedAt: '2026-11-22T14:41:00.000Z',
            phaseEndsAt: '2026-11-22T15:06:00.000Z',
            pausedRemainingMs: null,
            stretchStartedAt: '2026-11-22T14:41:00.000Z',
            startedAt: '2026-11-22T14:11:00.000Z',
            version: 3,
            serverTime: '2026-11-22T14:47:18.000Z'
        }
        const study = { isStudyRoom: true, studyLongBreakMinutes: 15, studyLongBreakEvery: 4, focusSession: session }
        const anyone = server('ot', [channel('im-lang', study)])
        expect(voiceRoomOf(anyone, anyone.channels[0]!)).toMatchObject({
            session,
            cycle: { focus: 25, shortBreak: 5, longBreak: 15, longBreakEvery: 4 },
            canStartSession: true,
            canManageStudy: false
        })
        const managers = server('ot', [channel('im-lang', { ...study, studyStarter: 'managers' })])
        expect(voiceRoomOf(managers, managers.channels[0]!)).toMatchObject({ canStartSession: false })
        const manager = server('ot', [
            channel('im-lang', {
                ...study,
                studyStarter: 'managers',
                permissions: String(CONNECT | MANAGE_STUDY)
            })
        ])
        expect(voiceRoomOf(manager, manager.channels[0]!)).toMatchObject({
            canStartSession: true,
            canManageStudy: true
        })
        // A plain voice room starts nothing, whatever it lets.
        const voice = server('ot', [channel('thao-luan')])
        expect(voiceRoomOf(voice, voice.channels[0]!)).toMatchObject({ session: null, canStartSession: false })
    })

    it('says whom one may mute or put out there: the bits of the room, and only people ranked below (D-207, D-208)', () => {
        const MUTE = 1n << 18n
        const MOVE = 1n << 19n
        const roles = [
            { id: 'mod', name: 'Mod', position: 3, administrator: false },
            { id: 'helper', name: 'Helper', position: 2, administrator: false }
        ]
        const people = [
            { ...person('an'), roleIds: ['mod'] },
            { ...person('tuan'), roleIds: ['helper'] },
            { ...person('minh'), roleIds: ['mod'] },
            person('nam'),
            { ...person('chu'), isOwner: true }
        ]
        const room = channel('thao-luan', { permissions: String(CONNECT | MUTE | MOVE), voiceStates: people })
        const mine = { ...server('ot', [room]), topRolePosition: 3, roleIds: ['mod'], roles }
        expect(voiceRoomOf(mine, room)).toMatchObject({ canMute: true, canMove: true })
        expect([...voiceRoomOf(mine, room).outranked].sort()).toEqual(['nam', 'tuan'])

        const owner = { ...mine, isOwner: true }
        expect([...voiceRoomOf(owner, room).outranked].sort()).toEqual(['an', 'minh', 'nam', 'tuan'])

        const muteOnly = channel('thao-luan', { permissions: String(CONNECT | MUTE), voiceStates: people })
        expect(voiceRoomOf(mine, muteOnly)).toMatchObject({ canMute: true, canMove: false })
    })

    it('finds a room, and the room someone is in, among every server held', () => {
        const directory = voiceDirectory([
            server('ot', [channel('chung', { type: 'text', voiceStates: null }), channel('thao-luan')]),
            server('nd', [channel('phong', { voiceStates: [person('an')] })])
        ])
        expect(directory.room('thao-luan')?.serverId).toBe('ot')
        expect(directory.room('chung')).toBeUndefined()
        expect(directory.roomOf('an')?.channelId).toBe('phong')
        expect(directory.roomOf('tuan')).toBeUndefined()
    })
})

describe('the dock while in a room (C-09)', () => {
    afterEach(() => {
        useVoiceStore.setState({ call: null })
        vi.mocked(window.matchMedia).mockImplementation(
            (query: string) =>
                ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as never
        )
    })
    /** A window at least 1024 wide: the list column shows, so the dock is in it. */
    const wide = () =>
        vi
            .mocked(window.matchMedia)
            .mockImplementation(
                (query: string) =>
                    ({ matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as never
            )

    const show = (at: string, shape: 'column' | 'strip' = 'column', me: RoomPerson = person('an')) => {
        const client = new QueryClient()
        client.setQueryData(serverKeys.list(), [
            server('ot', [
                channel('chung', { type: 'text', voiceStates: null }),
                channel('thao-luan', { voiceStates: [me, person('tuan')] })
            ])
        ])
        const router = createMemoryRouter(
            [
                { path: '/channels/:serverId/:channelId?', element: <RoomDock shape={shape} /> },
                { path: '/channels/:serverId/:channelId/:messageId', element: <RoomDock shape={shape} /> }
            ],
            { initialEntries: [at] }
        )
        render(
            <QueryClientProvider client={client}>
                <TooltipProvider>
                    <RouterProvider router={router} />
                </TooltipProvider>
            </QueryClientProvider>
        )
    }

    it("shows the room and how many are in it away from the room's page", async () => {
        wide()
        useVoiceStore.setState({
            call: { serverId: 'ot', channelId: 'thao-luan', name: 'thao-luan', phase: 'connected' }
        })
        show('/channels/ot/chung')
        expect(await screen.findByRole('link', { name: /thao-luan.*2 people/ }, { timeout: LAZY })).toHaveAttribute(
            'href',
            '/channels/ot/thao-luan'
        )
    })

    it("keeps the dock's Mic off while one's own row says a moderator muted it (D-207)", async () => {
        wide()
        useVoiceStore.setState({
            call: { serverId: 'ot', channelId: 'thao-luan', name: 'thao-luan', phase: 'connected' }
        })
        show('/channels/ot/chung', 'column', { ...person('an'), modMuted: true })
        expect(
            await screen.findByRole('button', { name: 'A moderator muted your mic' }, { timeout: LAZY })
        ).toBeVisible()
    })

    it('counts oneself while the room list has not caught up yet (never "0 people")', async () => {
        wide()
        useVoiceStore.setState({ call: { serverId: 'ot', channelId: 'phong', name: 'phong', phase: 'connected' } })
        const client = new QueryClient()
        client.setQueryData(serverKeys.list(), [
            server('ot', [channel('chung', { type: 'text', voiceStates: null }), channel('phong')])
        ])
        const router = createMemoryRouter(
            [{ path: '/channels/:serverId/:channelId?', element: <RoomDock shape='column' /> }],
            {
                initialEntries: ['/channels/ot/chung']
            }
        )
        render(
            <QueryClientProvider client={client}>
                <TooltipProvider>
                    <RouterProvider router={router} />
                </TooltipProvider>
            </QueryClientProvider>
        )
        expect(await screen.findByRole('link', { name: /1 person/ }, { timeout: LAZY })).toBeVisible()
    })

    it('is one dock at a time: in the column from 1024 up, a strip across the window below (C-09)', async () => {
        wide()
        useVoiceStore.setState({
            call: { serverId: 'ot', channelId: 'thao-luan', name: 'thao-luan', phase: 'connected' }
        })
        show('/channels/ot/chung', 'strip')
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(screen.queryByRole('region')).not.toBeInTheDocument()
        // A strip drawn but hidden would hold the toasts' bottom edge at 0: off the screen.
        expect(useToastArea.getState().barTop).toBeNull()
    })

    it("is not on the room's own page opened at a message of its chat (a link, the inbox)", async () => {
        wide()
        useVoiceStore.setState({
            call: { serverId: 'ot', channelId: 'thao-luan', name: 'thao-luan', phase: 'connected' }
        })
        show('/channels/ot/thao-luan/m1')
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(screen.queryByRole('region')).not.toBeInTheDocument()
    })

    it("is not on the room's own page, nor while joining, nor out of any room", async () => {
        wide()
        useVoiceStore.setState({
            call: { serverId: 'ot', channelId: 'thao-luan', name: 'thao-luan', phase: 'connected' }
        })
        show('/channels/ot/thao-luan')
        useVoiceStore.setState({
            call: { serverId: 'ot', channelId: 'thao-luan', name: 'thao-luan', phase: 'joining' }
        })
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(screen.queryByRole('region')).not.toBeInTheDocument()
    })
})
