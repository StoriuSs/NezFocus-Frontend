import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import userEvent from '@testing-library/user-event'
import i18n from '@/i18n'
import { expectNoA11yViolations } from '@/test/a11y'
import ShortcutsDialog from '../ShortcutsDialog'

beforeAll(async () => {
    await i18n.changeLanguage('vi')
})
afterAll(async () => {
    await i18n.changeLanguage('en')
})
afterEach(() => {
    vi.unstubAllGlobals()
})

describe('the list of keys (S-CHAT-07)', () => {
    it('shows the keys of DESIGN.md in three groups, Ctrl K first; a row reads "Gửi tin: Enter"', async () => {
        const { baseElement } = render(<ShortcutsDialog onClose={() => undefined} />)
        expect(screen.getByRole('dialog', { name: 'Phím tắt' })).toBeInTheDocument()
        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
            'CHUNG',
            'TIN NHẮN',
            'PHÒNG HỌC'
        ])
        const rows = screen.getAllByRole('listitem').map((row) => row.textContent)
        expect(rows[0]).toBe('Chuyển nhanh: Ctrl K')
        expect(rows[1]).toBe('Mở danh sách phím tắt: Ctrl /')
        expect(rows).toContain('Gửi tin: Enter')
        expect(rows).toContain('Xuống dòng: Shift Enter')
        expect(rows.at(-1)).toBe('Bật / tắt mic (khi đang ở phòng hoặc trong cuộc gọi): Ctrl Shift M')
        await expectNoA11yViolations(baseElement)
    })

    it('shows ⌘ in place of Ctrl on a Mac', () => {
        vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel', userAgentData: undefined })
        render(<ShortcutsDialog onClose={() => undefined} />)
        expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Chuyển nhanh: ⌘ K')
    })

    it('gives the focus back where it was as it closes: it has no button that opened it', async () => {
        const user = userEvent.setup()
        function Shell() {
            const [open, setOpen] = useState(false)
            return (
                <>
                    <textarea aria-label='Nhắn #hoi-dap' onKeyDown={(event) => event.key === '/' && setOpen(true)} />
                    {open ? <ShortcutsDialog onClose={() => setOpen(false)} /> : null}
                </>
            )
        }
        render(<Shell />)
        await user.click(screen.getByRole('textbox', { name: 'Nhắn #hoi-dap' }))
        await user.keyboard('/')
        expect(screen.getByRole('dialog')).toBeInTheDocument()
        await user.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        await waitFor(() => expect(screen.getByRole('textbox', { name: 'Nhắn #hoi-dap' })).toHaveFocus())
    })

    it('Esc closes it', async () => {
        const onClose = vi.fn()
        render(<ShortcutsDialog onClose={onClose} />)
        await userEvent.keyboard('{Escape}')
        expect(onClose).toHaveBeenCalled()
    })
})
