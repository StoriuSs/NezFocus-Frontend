import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import i18n from '@/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { usePipWindow } from '@/hooks/usePipWindow'
import { noteServerTime } from '@/lib/server-clock'
import { setTimeZoneSource } from '@/lib/time-zones'
import { fakePipWindow, installPip, resetPip, type FakePip } from '@/test/pip-window'
import { session, solo, waitingSolo } from '@/test/study-sessions'
import type { FocusSession } from '../types'

const studyApi = vi.hoisted(() => ({
    commandSession: vi.fn(async (_id: string, _command: string, _version: number) => ({}) as never)
}))
vi.mock('../api/study.api', () => studyApi)

const { default: PipFace } = await import('../components/pip/PipFace')
const { default: SoloPip } = await import('../components/pip/SoloPip')
const { PipButton } = await import('../components/pip/PipButton')
const { MiniRing } = await import('../components/MiniRing')
const { studyKeys } = await import('../api/keys')

const person = (id: string, displayName: string) => ({ id, displayName, username: id, avatarUrl: null })
const OTHERS = ['binh', 'chi', 'dung', 'giang', 'huy', 'khanh', 'lan', 'minh'].map((id) =>
    person(id, id[0]!.toUpperCase() + id.slice(1))
)
const ROOM = {
    channelId: 'im-lang',
    name: 'Phòng học im lặng',
    me: 'an',
    others: OTHERS,
    controls: <button>Mic</button>
}

let client: QueryClient
let pip: FakePip
const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
        <MemoryRouter>
            <TooltipProvider>{children}</TooltipProvider>
        </MemoryRouter>
    </QueryClientProvider>
)
const inPip = () => within(pip.document.body)

beforeAll(async () => {
    await i18n.changeLanguage('vi')
})
beforeEach(() => {
    client = new QueryClient()
    pip = fakePipWindow()
    usePipWindow.setState({ kind: 'room', window: pip.window })
    setTimeZoneSource(() => 'Asia/Ho_Chi_Minh')
    noteServerTime(session().serverTime)
    studyApi.commandSession.mockClear()
})
afterEach(() => {
    resetPip()
    setTimeZoneSource(() => undefined)
})

describe("the floating window's face (C-33, S-ROOM-09)", () => {
    it('shows the room in its window: the phase, what is left, the cycle, three of the others and how many', () => {
        // The window's own timers count the seconds: the tab's slow down while it is hidden.
        const ticks = vi.spyOn(pip.window, 'setTimeout')
        render(<PipFace session={session()} room={ROOM} />, { wrapper: Providers })
        const face = inPip()
        expect(face.getByText('Tập trung')).toBeInTheDocument()
        expect(face.getByRole('timer', { name: 'Còn 18:42' })).toHaveTextContent('18:42')
        expect(face.getByText('Vòng 2 · nghỉ ngắn lúc 22:06')).toBeInTheDocument()
        expect(face.getByText('8 người học cùng bạn')).toBeInTheDocument()
        // Three avatars, ringed in the window's ground.
        expect(pip.document.body.querySelectorAll('[style*="box-shadow"]')).toHaveLength(3)
        expect(face.getByRole('button', { name: 'Mic' })).toBeInTheDocument()
        expect(pip.document.title).toBe('NezFocus · Phòng học im lặng')
        expect(ticks).toHaveBeenCalled()
        // Nothing of it in the page itself.
        expect(screen.queryByText('8 người học cùng bạn')).not.toBeInTheDocument()
    })

    it('says the others resting in a break, waiting while paused, and nothing of them alone', () => {
        const view = render(<PipFace session={session({ phase: 'short_break', phaseIndex: 3 })} room={ROOM} />, {
            wrapper: Providers
        })
        expect(inPip().getByText('8 người đang nghỉ')).toBeInTheDocument()
        view.rerender(
            <PipFace
                session={session({ status: 'paused', phaseEndsAt: null, pausedRemainingMs: 1_122_000 })}
                room={ROOM}
            />
        )
        expect(inPip().getByText('8 người đang chờ cùng bạn')).toBeInTheDocument()
        view.rerender(<PipFace session={session()} room={{ ...ROOM, others: [] }} />)
        expect(inPip().queryByText(/người/)).not.toBeInTheDocument()
    })

    it("shows one's Solo with Tạm dừng; its wait with Học tiếp", async () => {
        const view = render(<PipFace session={solo()} />, { wrapper: Providers })
        expect(inPip().getByText('31:42')).toBeInTheDocument()
        expect(inPip().getByText('Vòng 1 · nghỉ ngắn lúc 22:19')).toBeInTheDocument()
        expect(inPip().getByText('Học một mình')).toBeInTheDocument()
        fireEvent.click(inPip().getByRole('button', { name: 'Tạm dừng' }))
        await waitFor(() => expect(studyApi.commandSession).toHaveBeenCalledWith('solo-1', 'pause', 0))
        expect(pip.document.title).toBe('NezFocus · Học một mình')

        noteServerTime(waitingSolo().serverTime)
        view.rerender(<PipFace session={waitingSolo()} />)
        expect(inPip().getByText('Hết giờ nghỉ')).toBeInTheDocument()
        expect(inPip().getByText('08:12')).toBeInTheDocument()
        expect(inPip().getByText('Học tiếp trước 22:39')).toBeInTheDocument()
        fireEvent.click(inPip().getByRole('button', { name: 'Học tiếp' }))
        await waitFor(() => expect(studyApi.commandSession).toHaveBeenCalledWith('solo-1', 'continue', 2))
    })

    it('draws nothing with no window open', () => {
        usePipWindow.setState({ kind: null, window: null })
        render(<PipFace session={session()} room={ROOM} />, { wrapper: Providers })
        expect(pip.document.body).toBeEmptyDOMElement()
    })
})

describe("one's Solo in the floating window (SoloPip, 08 Q12)", () => {
    const held = (current: FocusSession | null) =>
        client.setQueryData(studyKeys.solo(), {
            session: current,
            startCycle: { focus: 50, shortBreak: 10, longBreak: null, longBreakEvery: null }
        })

    it('keeps the window while the Solo is still being read', async () => {
        usePipWindow.setState({ kind: 'solo', window: pip.window })
        render(<SoloPip />, { wrapper: Providers })
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(pip.closed).toBe(false)
    })

    it('shows it while it runs and closes the window once it is over', async () => {
        usePipWindow.setState({ kind: 'solo', window: pip.window })
        held(solo())
        render(<SoloPip />, { wrapper: Providers })
        expect(await inPip().findByText('Học một mình')).toBeInTheDocument()
        act(() => {
            held(null)
        })
        await waitFor(() => expect(pip.closed).toBe(true))
        expect(usePipWindow.getState().window).toBeNull()
    })
})

describe('[⧉] the floating window button (C-09, STUDY-11)', () => {
    it('is not there where the browser has no floating windows', () => {
        resetPip()
        render(<PipButton kind='room' />, { wrapper: Providers })
        expect(screen.queryByRole('button')).not.toBeInTheDocument()
    })

    it('opens the window on its session, and closes it pressed again', async () => {
        resetPip()
        const { opened } = installPip()
        render(<PipButton kind='solo' />, { wrapper: Providers })
        fireEvent.click(screen.getByRole('button', { name: 'Mở cửa sổ nổi' }))
        const close = await screen.findByRole('button', { name: 'Đóng cửa sổ nổi' })
        expect(close).toHaveAttribute('aria-pressed', 'true')
        expect(usePipWindow.getState().kind).toBe('solo')
        fireEvent.click(close)
        expect(opened[0]!.closed).toBe(true)
        expect(screen.getByRole('button', { name: 'Mở cửa sổ nổi' })).toHaveAttribute('aria-pressed', 'false')
    })
})

describe('the mini ring (C-18 `mini`)', () => {
    const arcs = (node: HTMLElement) => node.querySelectorAll('path, circle').length

    it('draws the track and the phase as the big ring does: dashes for a short break, two rings for a long one', () => {
        const { container, rerender } = render(<MiniRing gone={0} />)
        expect(arcs(container)).toBe(1)
        rerender(<MiniRing phase='focus' gone={0.25} />)
        expect(arcs(container)).toBe(2)
        rerender(<MiniRing phase='short_break' gone={0.5} />)
        // The track and 7 of the 15 dashes.
        expect(arcs(container)).toBe(8)
        rerender(<MiniRing phase='long_break' gone={0.5} />)
        expect(arcs(container)).toBe(4)
    })
})
