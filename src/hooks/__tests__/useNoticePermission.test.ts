import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { useNoticePermission } from '@/hooks/useNoticePermission'
import { installNotices, resetNotices, setTabVisible } from '@/test/browser-notices'

afterEach(resetNotices)

describe('useNoticePermission (S-ME-06 › Tương tác, D-122)', () => {
    it('reads the browser again as the tab comes back into focus or sight', () => {
        const fake = installNotices('denied')
        const { result } = renderHook(() => useNoticePermission())
        expect(result.current.permission).toBe('denied')

        fake.permission = 'granted'
        act(() => {
            window.dispatchEvent(new Event('focus'))
        })
        expect(result.current.permission).toBe('granted')

        fake.permission = 'default'
        act(() => setTabVisible(true))
        expect(result.current.permission).toBe('default')
    })

    it('follows the browser saying it changed, the tab never left (its box beside the address)', async () => {
        const fake = installNotices('denied')
        const status = new EventTarget()
        vi.stubGlobal('navigator', { ...navigator, permissions: { query: vi.fn(async () => status) } })
        const { result, unmount } = renderHook(() => useNoticePermission())
        await waitFor(() => expect(navigator.permissions.query).toHaveBeenCalledWith({ name: 'notifications' }))

        fake.permission = 'granted'
        await act(async () => {
            await Promise.resolve()
            status.dispatchEvent(new Event('change'))
        })
        expect(result.current.permission).toBe('granted')
        unmount()
    })

    it('keeps what the browser answers when asked', async () => {
        installNotices('default', 'denied')
        const { result } = renderHook(() => useNoticePermission())
        await act(async () => {
            expect(await result.current.ask()).toBe('denied')
        })
        expect(result.current.permission).toBe('denied')
    })
})
