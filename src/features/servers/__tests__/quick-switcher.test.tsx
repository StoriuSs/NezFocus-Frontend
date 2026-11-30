import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router-dom'
import i18n from '@/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { Dm } from '@/features/social'
import type { ReadState } from '@/features/messaging/types'
import { roomSessionOf } from '@/features/study'
import { noteServerTime } from '@/lib/server-clock'
import { expectNoA11yViolations } from '@/test/a11y'
import { session } from '@/test/study-sessions'
import type { Server, ServerChannel } from '../types'

vi.mock('@/features/users/api/useProfile', () => ({ useProfile: () => ({ data: { id: 'an' } }) }))
vi.mock('../api/servers.api', () => ({ fetchServers: () => new Promise(() => undefined) }))
vi.mock('@/features/social/api/dms.api', async (original) => ({
    ...(await original<object>()),
    fetchDms: () => new Promise(() => undefined)
}))
vi.mock('@/features/messaging/api/readStates.api', async (original) => ({
    ...(await original<object>()),
    fetchReadStates: () => new Promise(() => undefined)
}))

const { serverKeys } = await import('../api/keys')
const { socialKeys } = await import('@/features/social/api/keys')
const { messageKeys } = await import('@/features/messaging/api/keys')
const { useQuickSwitcher } = await import('../quick-switcher.store')
const { useServerRemovals } = await import('../server-removals.store')
const { rememberPlace } = await import('../lib/recent-places')
const { default: QuickSwitcher } = await import('../components/quick-switcher/QuickSwitcher')
const { QuickSwitchButton } = await import('../components/quick-switcher/QuickSwitchButton')

const channel = (id: string, name: string, extra: Partial<ServerChannel> = {}): ServerChannel => ({
    id,
    categoryId: null,
    type: 'text',
    name,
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
    permissions: '0',
    viewRoleIds: null,
    voiceStates: [],
    focusSession: null,
    ...extra
})
const server = (id: string, name: string, channels: ServerChannel[]): Server => ({
    id,
    name,
    iconUrl: null,
    isOwner: false,
    memberCount: 12,
    permissions: '0',
    topRolePosition: 0,
    roleIds: [],
    roles: [],
    timeoutUntil: null,
    welcomeChannelId: null,
    categories: [],
    channels
})
const dm = (id: string, displayName: string | null, username: string | null): Dm => ({
    id,
    user: { id: `u-${id}`, username, displayName, avatarUrl: null },
    presence: username ? 'online' : null,
    activity: null,
    lastMessage: null,
    canMessage: true,
    createdAt: '2026-11-01T00:00:00.000Z'
})
const read = (channelId: string, unreadCount: number, mentionCount = 0): ReadState => ({
    serverId: null,
    channelId,
    lastReadId: '0',
    unreadCount,
    mentionCount
})

/** 02's world at 21:47 (S-CHAT-06 › Dữ liệu mẫu): An reads `#hoi-dap` of ÔT; 18 minutes of Focus left in the room. */
const SERVERS = [
    server('ot', 'Ôn thi Giải tích 2', [
        channel('ot-hoi', 'hoi-dap'),
        channel('ot-viec', 'viec-nhom'),
        channel('ot-tai', 'tai-lieu'),
        channel('ot-room', 'Phòng học im lặng', {
            type: 'voice',
            isStudyRoom: true,
            focusSession: roomSessionOf(session({ id: 's1', channelId: 'ot-room' }))
        })
    ]),
    server('nd', 'Nhóm đồ án Mobile', [channel('nd-hoi', 'hoi-dap')]),
    server('cg', 'CLB Guitar PTIT', [channel('cg-chung', 'chung')])
]
const DMS = [dm('d-binh', 'Bình', 'binh.tran'), dm('d-chi', 'Chi', 'chi.le'), dm('d-gone', null, null)]
const READS = [read('nd-hoi', 2, 2), read('cg-chung', 3)]
const RECENT = ['c:ot-hoi', 'c:ot-room', 'd:d-binh', 'c:ot-viec', 'c:nd-hoi', 'd:d-chi', 'c:ot-tai', 'c:cg-chung']

let client: QueryClient

/** As the AppShell draws it: only while open. */
function Shell() {
    const open = useQuickSwitcher((state) => state.open)
    return open ? <QuickSwitcher /> : null
}

function Where() {
    return <p data-testid='where'>{useLocation().pathname}</p>
}

function open(at = '/channels/ot/ot-hoi') {
    useQuickSwitcher.setState({ open: true })
    return render(
        <QueryClientProvider client={client}>
            <TooltipProvider>
                <MemoryRouter initialEntries={[at]}>
                    <QuickSwitcher />
                    <Where />
                </MemoryRouter>
            </TooltipProvider>
        </QueryClientProvider>
    )
}

const rows = () => screen.getAllByRole('option')
const rowNames = () => rows().map((row) => row.getAttribute('aria-label')!.split(', ')[0])
const selectedName = () => screen.getByRole('option', { selected: true }).getAttribute('aria-label')!.split(', ')[0]

beforeAll(async () => {
    await i18n.changeLanguage('vi')
    notifyManager.setScheduler((callback) => callback())
})
afterAll(async () => {
    await i18n.changeLanguage('en')
    notifyManager.setScheduler((callback) => setTimeout(callback, 0))
})
beforeEach(() => {
    localStorage.clear()
    noteServerTime('2026-11-22T14:47:18.000Z')
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(serverKeys.list(), SERVERS)
    client.setQueryData(socialKeys.dms(), DMS)
    client.setQueryData(messageKeys.readStates(), READS)
    for (const place of [...RECENT].reverse()) rememberPlace('an', place)
})

describe('the empty quick switcher shows the places opened last (S-CHAT-06 `default`, K3)', () => {
    it('newest first without the place on screen, the one just left selected, each with its context', async () => {
        open()
        expect(await screen.findByText('GẦN ĐÂY')).toBeInTheDocument()
        expect(rowNames()).toEqual(['Phòng học im lặng', 'Bình', 'viec-nhom', 'hoi-dap', 'Chi', 'tai-lieu', 'chung'])
        expect(selectedName()).toBe('Phòng học im lặng')
        expect(screen.getByRole('combobox')).toHaveFocus()
        const [room, binh, , ndHoi, , , chung] = rows()
        expect(room).toHaveTextContent('Tập trung · còn 18 phút · Ôn thi Giải tích 2')
        expect(binh).toHaveTextContent('binh.tran')
        expect(binh).toHaveTextContent('Tin nhắn riêng')
        // The mentions Badge, and the name in 600 while unread (CG: unread, no number).
        expect(within(ndHoi!).getByText('2')).toBeInTheDocument()
        expect(ndHoi).toHaveAccessibleName('hoi-dap, kênh, Nhóm đồ án Mobile, 2 tin nhắc tới bạn')
        expect(within(chung!).getByText('chung')).toHaveClass('font-semibold')
        expect(within(rows()[2]!).getByText('viec-nhom')).toHaveClass('font-medium')
        // A row is a link to the place: Ctrl + click opens it in a new tab (K6).
        expect(room).toHaveAttribute('href', '/channels/ot/ot-room')
        expect(room).toHaveAttribute('tabindex', '-1')
    })

    it('a browser that opened nothing yet: the hint, Esc alone in the footer (`no-recent`)', async () => {
        localStorage.clear()
        open()
        expect(await screen.findByText('Gõ tên để tìm. Nơi bạn mở sẽ hiện ở đây cho lần sau.')).toBeInTheDocument()
        expect(screen.queryByRole('option')).not.toBeInTheDocument()
        expect(screen.queryByText('chọn')).not.toBeInTheDocument()
        expect(screen.getByText('đóng')).toBeInTheDocument()
    })
})

describe('typing filters at each key (S-CHAT-06 `filtered`, `empty`, K4)', () => {
    it('"hoi": hoi-dap of both servers, the one on screen last with "Đang xem", "hoi" in 600', async () => {
        const user = userEvent.setup()
        open()
        await user.type(screen.getByRole('combobox'), 'hoi')
        expect(rowNames()).toEqual(['hoi-dap', 'hoi-dap'])
        expect(rows()[0]).toHaveTextContent('Nhóm đồ án Mobile')
        expect(rows()[1]).toHaveTextContent('Ôn thi Giải tích 2 · Đang xem')
        expect(within(rows()[0]!).getByText('hoi')).toHaveClass('font-semibold', 'text-text-primary')
        expect(screen.queryByText('GẦN ĐÂY')).not.toBeInTheDocument()
        // Read out once typing stops.
        expect(await screen.findByText('2 kết quả', {}, { timeout: 2000 })).toBeInTheDocument()
    })

    it('a server and a DM by username are found, a DM of a deleted account never', async () => {
        const user = userEvent.setup()
        open()
        await user.type(screen.getByRole('combobox'), 'o')
        expect(rowNames()).toContain('Ôn thi Giải tích 2')
        expect(screen.getAllByText('Server').length).toBeGreaterThan(0)
        await user.clear(screen.getByRole('combobox'))
        await user.type(screen.getByRole('combobox'), 'tran')
        expect(rowNames()).toEqual(['Bình'])
        expect(within(rows()[0]!).getByText('Bình')).not.toHaveClass('text-text-primary')
    })

    it('"vat ly": nothing found, said so, Esc alone in the footer', async () => {
        const user = userEvent.setup()
        open()
        await user.type(screen.getByRole('combobox'), 'vat ly')
        expect(screen.getByText('Không tìm thấy “vat ly”')).toBeInTheDocument()
        expect(screen.queryByRole('option')).not.toBeInTheDocument()
        expect(screen.queryByText('mở')).not.toBeInTheDocument()
        expect(await screen.findByText('Không có kết quả', {}, { timeout: 2000 })).toBeInTheDocument()
    })

    it('takes 100 characters at most', () => {
        open()
        expect(screen.getByRole('combobox')).toHaveAttribute('maxLength', '100')
    })
})

describe('the keyboard and the pointer (K6, K8)', () => {
    it("↑ ↓ move round the ends; Enter opens the room's page, the box closed", async () => {
        const user = userEvent.setup()
        open()
        await screen.findByText('GẦN ĐÂY')
        await user.keyboard('{ArrowUp}')
        expect(selectedName()).toBe('chung')
        await user.keyboard('{ArrowDown}{ArrowDown}')
        expect(selectedName()).toBe('Bình')
        expect(screen.getByRole('combobox')).toHaveAttribute(
            'aria-activedescendant',
            screen.getByRole('option', { selected: true }).id
        )
        await user.keyboard('{ArrowUp}{Enter}')
        expect(screen.getByTestId('where')).toHaveTextContent('/channels/ot/ot-room')
        expect(useQuickSwitcher.getState().open).toBe(false)
    })

    it('the place on screen only closes the box', async () => {
        const user = userEvent.setup()
        open('/channels/nd/nd-hoi')
        await user.type(screen.getByRole('combobox'), 'hoi')
        await user.keyboard('{ArrowDown}')
        expect(rows()[1]).toHaveTextContent('Đang xem')
        await user.keyboard('{Enter}')
        expect(useQuickSwitcher.getState().open).toBe(false)
        expect(screen.getByTestId('where')).toHaveTextContent('/channels/nd/nd-hoi')
    })

    it('a server opens as its rail item does', async () => {
        const user = userEvent.setup()
        open()
        await user.type(screen.getByRole('combobox'), 'clb')
        await user.keyboard('{Enter}')
        expect(screen.getByTestId('where')).toHaveTextContent(/^\/channels\/cg$/)
    })

    it('moving the pointer onto a row selects it; a click opens it; Ctrl + click leaves the box to the browser', async () => {
        const user = userEvent.setup()
        open()
        await screen.findByText('GẦN ĐÂY')
        await user.pointer({ target: rows()[3]! })
        expect(selectedName()).toBe('hoi-dap')
        await user.keyboard('{Control>}')
        await user.click(rows()[2]!)
        await user.keyboard('{/Control}')
        expect(useQuickSwitcher.getState().open).toBe(true)
        await user.click(rows()[4]!)
        expect(screen.getByTestId('where')).toHaveTextContent('/dm/d-chi')
        expect(useQuickSwitcher.getState().open).toBe(false)
    })

    it('Enter while an input method is composing only ends the word', async () => {
        open()
        await screen.findByText('GẦN ĐÂY')
        fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter', isComposing: true })
        fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown', isComposing: true })
        expect(useQuickSwitcher.getState().open).toBe(true)
        expect(selectedName()).toBe('Phòng học im lặng')
    })

    it('a place opened keeps the focus off what had it before (the new page takes it)', async () => {
        const user = userEvent.setup()
        useQuickSwitcher.setState({ open: false })
        render(
            <QueryClientProvider client={client}>
                <TooltipProvider>
                    <MemoryRouter initialEntries={['/channels/ot/ot-hoi']}>
                        <button type='button'>kept</button>
                        <Shell />
                    </MemoryRouter>
                </TooltipProvider>
            </QueryClientProvider>
        )
        screen.getByRole('button', { name: 'kept' }).focus()
        act(() => useQuickSwitcher.setState({ open: true }))
        await screen.findByText('GẦN ĐÂY')
        await user.keyboard('{Enter}')
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(screen.getByRole('button', { name: 'kept' })).not.toHaveFocus()
    })

    it('Esc gives the focus back where it was', async () => {
        const user = userEvent.setup()
        useQuickSwitcher.setState({ open: false })
        render(
            <QueryClientProvider client={client}>
                <TooltipProvider>
                    <MemoryRouter initialEntries={['/channels/ot/ot-hoi']}>
                        <button type='button'>kept</button>
                        <Shell />
                    </MemoryRouter>
                </TooltipProvider>
            </QueryClientProvider>
        )
        screen.getByRole('button', { name: 'kept' }).focus()
        act(() => useQuickSwitcher.setState({ open: true }))
        await screen.findByText('GẦN ĐÂY')
        await user.keyboard('{Escape}')
        await waitFor(() => expect(screen.getByRole('button', { name: 'kept' })).toHaveFocus())
    })

    it('Tab stays in the box, on its input', async () => {
        const user = userEvent.setup()
        open()
        await screen.findByText('GẦN ĐÂY')
        await user.tab()
        expect(screen.getByRole('combobox')).toHaveFocus()
    })
})

describe('while it is open (K11, S-CHAT-06 › Edge)', () => {
    it('closes when one is kicked or banned from a server, for its dialog (11 S-MOD-02)', async () => {
        open()
        await screen.findByText('GẦN ĐÂY')
        act(() => {
            useServerRemovals.getState().push({ serverId: 'nd', name: 'Nhóm đồ án Mobile', by: 'kick', reason: null })
        })
        await waitFor(() => expect(useQuickSwitcher.getState().open).toBe(false))
        act(() => {
            useServerRemovals.setState({ queue: [] })
        })
    })

    it('reads the number of results out again when the words change and the number does not', async () => {
        const user = userEvent.setup()
        open()
        await user.type(screen.getByRole('combobox'), 'hoi')
        expect(await screen.findByText('2 kết quả', {}, { timeout: 2000 })).toBeInTheDocument()
        await user.type(screen.getByRole('combobox'), '-')
        // Emptied as the words change, said again once typing stops.
        expect(screen.queryByText('2 kết quả')).not.toBeInTheDocument()
        expect(await screen.findByText('2 kết quả', {}, { timeout: 2000 })).toBeInTheDocument()
    })

    it('a Badge changes in place, the order kept; a place gone leaves it, the next row selected', async () => {
        open()
        await screen.findByText('GẦN ĐÂY')
        act(() => {
            client.setQueryData(messageKeys.readStates(), [...READS, read('ot-tai', 5, 5)])
        })
        expect(rowNames()[5]).toBe('tai-lieu')
        expect(within(rows()[5]!).getByText('5')).toBeInTheDocument()
        act(() => {
            client.setQueryData(
                serverKeys.list(),
                SERVERS.map((one) =>
                    one.id === 'ot' ? { ...one, channels: one.channels.filter((c) => c.id !== 'ot-room') } : one
                )
            )
        })
        await waitFor(() => expect(rowNames()[0]).toBe('Bình'))
        expect(selectedName()).toBe('Bình')
    })
})

describe('accessibility', () => {
    it("has none of axe's violations, empty and filtered", async () => {
        const user = userEvent.setup()
        const { baseElement } = open()
        await screen.findByText('GẦN ĐÂY')
        await expectNoA11yViolations(baseElement)
        await user.type(screen.getByRole('combobox'), 'hoi')
        await expectNoA11yViolations(baseElement)
    })
})

describe("the Header's box (C-07 `channel`, K9)", () => {
    it('from 1024 a box with Ctrl K, below it an icon; both open the quick switcher', async () => {
        const user = userEvent.setup()
        useQuickSwitcher.setState({ open: false })
        render(
            <TooltipProvider>
                <QuickSwitchButton />
            </TooltipProvider>
        )
        const [box, icon] = screen.getAllByRole('button', { name: /Chuyển nhanh/ })
        expect(box).toHaveClass('hidden', 'lg:flex')
        expect(box).toHaveTextContent('Chuyển nhanhCtrl K')
        expect(icon).toHaveClass('lg:hidden')
        expect(icon).toHaveAttribute('aria-keyshortcuts', 'Control+K Meta+K')
        await user.click(box!)
        expect(useQuickSwitcher.getState().open).toBe(true)
        useQuickSwitcher.setState({ open: false })
        await user.click(icon!)
        expect(useQuickSwitcher.getState().open).toBe(true)
    })
})
