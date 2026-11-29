import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from '@/i18n'
import { expectNoA11yViolations } from '@/test/a11y'
import { connectActiveCall, joinAfterCall } from '../lib/active-call'
import { useCallYield } from '../call-yield.store'
import CallYieldDialog from '../components/CallYieldDialog'

beforeAll(() => i18n.changeLanguage('vi'))
afterEach(() => {
    connectActiveCall({ current: () => null, end: async () => undefined })
    act(() => useCallYield.setState({ asking: null }))
})

describe('joining a room while in a call (09 S-CALL-01 › Một cuộc gọi một lúc, D-255 7)', () => {
    it('joins at once with no call, unconnected or connected', () => {
        const join = vi.fn()
        joinAfterCall('Phòng thảo luận nhóm', join)
        expect(join).toHaveBeenCalledTimes(1)
        expect(useCallYield.getState().asking).toBeNull()
    })

    it('asks "Vào {room}?" naming the call; Ở lại cuộc gọi does nothing', async () => {
        const end = vi.fn(async () => undefined)
        const join = vi.fn()
        connectActiveCall({ current: () => ({ name: 'Chi' }), end })
        render(<CallYieldDialog />)

        act(() => joinAfterCall('Phòng thảo luận nhóm', join))

        const dialog = await screen.findByRole('dialog', { name: 'Vào Phòng thảo luận nhóm?' })
        expect(within(dialog).getByText('Vào phòng sẽ kết thúc cuộc gọi với Chi.')).toBeVisible()
        await expectNoA11yViolations(dialog)
        await userEvent.click(within(dialog).getByRole('button', { name: 'Ở lại cuộc gọi' }))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(end).not.toHaveBeenCalled()
        expect(join).not.toHaveBeenCalled()
    })

    it('ends the call first, then joins, on "Kết thúc và vào phòng"; joins even when ending failed', async () => {
        const order: string[] = []
        let fail = false
        connectActiveCall({
            current: () => ({ name: 'Chi' }),
            end: async () => {
                order.push('end')
                if (fail) throw new Error('offline')
            }
        })
        render(<CallYieldDialog />)

        act(() => joinAfterCall('Phòng thảo luận nhóm', () => order.push('join')))
        await userEvent.click(await screen.findByRole('button', { name: 'Kết thúc và vào phòng' }))
        await vi.waitFor(() => expect(order).toEqual(['end', 'join']))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

        fail = true
        act(() => joinAfterCall('Phòng thảo luận nhóm', () => order.push('join')))
        await userEvent.click(await screen.findByRole('button', { name: 'Kết thúc và vào phòng' }))
        await vi.waitFor(() => expect(order).toEqual(['end', 'join', 'end', 'join']))
    })
})
