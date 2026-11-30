import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router-dom'
import i18n from '@/i18n'
import { userKeys, type UserSettings } from '@/features/users'
import { noteServerTime } from '@/lib/server-clock'
import { setTimeZoneSource } from '@/lib/time-zones'
import { installNotices, resetNotices, setTabVisible, type FakeNotification } from '@/test/browser-notices'
import { AT, news, session, solo, waitingSolo } from '@/test/study-sessions'
import { endedNoticeWords, phaseNoticeWords, waitingNoticeWords, type SessionPlace } from '../lib/phase-notice'
import type { AnySession } from '../types'

// The profile's read never answers: the test puts the account in the cache itself.
vi.mock('@/lib/api', () => ({ default: { get: vi.fn(() => new Promise(() => undefined)) } }))

const { emitRealtimeEvent } = await import('@/features/realtime/lib/realtime-events')
const { usePhaseNotice } = await import('../hooks/usePhaseNotice')

const ROOM: SessionPlace = { name: 'Phòng học im lặng', path: '/channels/nd/im-lang' }
const SOLO: SessionPlace = { name: null, path: '/study/solo' }
const t = () => i18n.getFixedT('vi', 'study')

let client: QueryClient
let fake: typeof FakeNotification
function Where() {
    return <output aria-label='where'>{useLocation().pathname}</output>
}
const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/friends']}>
            {children}
            <Where />
        </MemoryRouter>
    </QueryClientProvider>
)
const settings = (more: Partial<UserSettings> = {}) =>
    client.setQueryData(userKeys.settings(), { browserNotifications: true, notifyPhaseChanges: true, ...more })

function follow(first: AnySession, place: SessionPlace = ROOM) {
    return renderHook(({ now }: { now: AnySession }) => usePhaseNotice(now, place), {
        wrapper: Providers,
        initialProps: { now: first }
    })
}
/** Long enough for `showNotice` to ask the other tabs and hear none. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 250))

beforeAll(() => i18n.changeLanguage('vi'))
beforeEach(() => {
    client = new QueryClient()
    client.setQueryData(userKeys.profile(), { id: 'binh' })
    settings()
    noteServerTime(session().serverTime)
    fake = installNotices('granted')
    setTabVisible(false)
})
afterEach(() => {
    resetNotices()
    setTimeZoneSource(() => undefined)
})

describe('the words of a phase notice (06 S-NOTI-02 › Mẫu câu thông báo của trình duyệt)', () => {
    it("says each change of a room's phase, the round just done before a break, the one beginning before focus", () => {
        expect(phaseNoticeWords(t(), session({ phase: 'short_break', phaseIndex: 3 }), ROOM)).toEqual({
            title: 'Hết giờ tập trung — nghỉ ngắn 5 phút',
            body: 'Phòng học im lặng · Vòng 2'
        })
        const long = session({ phase: 'long_break', phaseIndex: 7, longBreakMinutes: 15, longBreakEvery: 4 })
        expect(phaseNoticeWords(t(), long, ROOM)).toEqual({
            title: 'Hết giờ tập trung — nghỉ dài 15 phút',
            body: 'Phòng học im lặng · Vòng 4'
        })
        expect(phaseNoticeWords(t(), session({ phase: 'focus', phaseIndex: 4 }), ROOM)).toEqual({
            title: 'Hết giờ nghỉ — tập trung 25 phút',
            body: 'Phòng học im lặng · Vòng 3'
        })
    })

    it("says a Solo's break, its wait until when in the account's zone, and a room's end with one's minutes", () => {
        expect(phaseNoticeWords(t(), solo({ phase: 'short_break', phaseIndex: 1 }), SOLO)).toEqual({
            title: 'Hết giờ tập trung — nghỉ ngắn 10 phút',
            body: 'Học một mình · Vòng 1'
        })
        setTimeZoneSource(() => 'Asia/Ho_Chi_Minh')
        expect(waitingNoticeWords(t(), '2026-11-22T15:39:00.000Z')).toEqual({
            title: 'Hết giờ nghỉ — bấm để học tiếp',
            body: 'Học một mình · học tiếp trước 22:39'
        })
        expect(endedNoticeWords(t(), 31 * 60 + 20, ROOM)).toEqual({
            title: 'Phiên học đã kết thúc — bạn đã tập trung 31 phút',
            body: 'Phòng học im lặng'
        })
    })
})

describe("the browser's notification of the session one is in (REQ-NOTIF-04, usePhaseNotice)", () => {
    const next = (more: Partial<AnySession> = {}) =>
        session({ phase: 'short_break', phaseIndex: 3, phaseStartedAt: new Date(AT - 2000).toISOString(), ...more })

    it('says a new phase once, replacing the one before (the same tag); a click opens the room', async () => {
        const view = follow(session())
        await settled()
        // The phase found on mounting (a reload, joining): none.
        expect(fake.shown).toHaveLength(0)
        view.rerender({ now: next() })
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        const shown = fake.shown[0]!
        expect(shown.title).toBe('Hết giờ tập trung — nghỉ ngắn 5 phút')
        expect(shown.options).toMatchObject({ body: 'Phòng học im lặng · Vòng 2', tag: 'session-s1', renotify: true })
        // Another change of the same phase (a pause, a new version): nothing more.
        view.rerender({ now: next({ status: 'paused', version: 5 }) })
        await settled()
        expect(fake.shown).toHaveLength(1)

        act(() => shown.click())
        expect(screen.getByLabelText('where')).toHaveTextContent('/channels/nd/im-lang')
        expect(shown.closed).toBe(true)
    })

    it('says none with "Chuyển pha" or the browser notifications off, a tab in sight, or a phase begun long ago', async () => {
        settings({ notifyPhaseChanges: false })
        const view = follow(session())
        view.rerender({ now: next() })
        await settled()
        settings({ browserNotifications: false })
        view.rerender({ now: next({ phase: 'focus', phaseIndex: 4 }) })
        await settled()
        settings()
        setTabVisible(true)
        view.rerender({ now: next({ phaseIndex: 5 }) })
        await settled()
        setTabVisible(false)
        view.rerender({
            now: next({ phase: 'focus', phaseIndex: 6, phaseStartedAt: new Date(AT - 60_000).toISOString() })
        })
        await settled()
        expect(fake.shown).toHaveLength(0)
    })

    it("says a Solo's break over into its wait, and nothing as Học tiếp begins focus (one's own click)", async () => {
        setTimeZoneSource(() => 'Asia/Ho_Chi_Minh')
        noteServerTime('2026-11-22T15:29:02.000Z')
        const onBreak = waitingSolo({ status: 'running', phaseEndsAt: '2026-11-22T15:29:00.000Z', waitingUntil: null })
        const view = follow(onBreak, SOLO)
        view.rerender({ now: waitingSolo() })
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        expect(fake.shown[0]!.title).toBe('Hết giờ nghỉ — bấm để học tiếp')
        expect(fake.shown[0]!.options).toMatchObject({
            body: 'Học một mình · học tiếp trước 22:39',
            tag: 'session-solo-1'
        })

        const now = new Date().toISOString()
        view.rerender({
            now: solo({ phase: 'focus', phaseIndex: 2, phaseStartedAt: now, serverTime: now, waitingUntil: null })
        })
        await settled()
        expect(fake.shown).toHaveLength(1)
        act(() => fake.shown[0]!.click())
        expect(screen.getByLabelText('where')).toHaveTextContent('/study/solo')
    })

    it("says none for a Solo's wait found long after its break ended (a tab back from sleep)", async () => {
        noteServerTime('2026-11-22T15:30:48.000Z')
        const onBreak = waitingSolo({ status: 'running', phaseEndsAt: '2026-11-22T15:29:00.000Z', waitingUntil: null })
        const view = follow(onBreak, SOLO)
        view.rerender({ now: waitingSolo() })
        await settled()
        expect(fake.shown).toHaveLength(0)
    })

    it("says a room's session ended with one's own minutes, not another room's", async () => {
        follow(session())
        const ended = (more: Partial<Parameters<typeof news>[0]> = {}) =>
            news({
                status: 'ended',
                action: 'stop',
                endedAt: new Date(AT - 1000).toISOString(),
                summaries: [
                    { userId: 'an', seconds: 2400 },
                    { userId: 'binh', seconds: 31 * 60 + 20 }
                ],
                ...more
            })
        act(() => emitRealtimeEvent('focus_session.ended', ended({ id: 's2', channelId: 'khac' })))
        await settled()
        expect(fake.shown).toHaveLength(0)
        act(() => emitRealtimeEvent('focus_session.ended', ended()))
        await waitFor(() => expect(fake.shown).toHaveLength(1))
        expect(fake.shown[0]!.title).toBe('Phiên học đã kết thúc — bạn đã tập trung 31 phút')
        expect(fake.shown[0]!.options).toMatchObject({ body: 'Phòng học im lặng', tag: 'session-s1' })
    })
})
