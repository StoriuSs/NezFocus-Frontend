import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../dialog'
import { Select } from '../select'

/**
 * Layers stacked on one another (a Select in a Dialog) take Esc and the
 * page's pointer one at a time: every Radix layer must share one stack, or
 * Esc closes both and the page stays unclickable after the dialog closes.
 */
function CategoryInDialog() {
    const [category, setCategory] = useState('none')
    return (
        <Dialog defaultOpen>
            <DialogContent>
                <DialogTitle>Tạo kênh</DialogTitle>
                <DialogDescription>Kênh mới</DialogDescription>
                <Select
                    aria-label='Danh mục'
                    value={category}
                    onValueChange={setCategory}
                    options={[
                        { value: 'none', label: 'Không có danh mục' },
                        { value: 'info', label: 'THÔNG TIN' }
                    ]}
                />
            </DialogContent>
        </Dialog>
    )
}

describe('A Select in a Dialog', () => {
    it('closes alone on Esc, and the page takes clicks again once the dialog closes', async () => {
        const user = userEvent.setup()
        render(<CategoryInDialog />)
        await user.click(screen.getByRole('combobox', { name: 'Danh mục' }))
        expect(await screen.findByRole('listbox')).toBeInTheDocument()

        await user.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
        expect(screen.getByRole('dialog', { name: 'Tạo kênh' })).toBeInTheDocument()

        await user.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
        expect(document.body.style.pointerEvents).not.toBe('none')
    })
})

describe('A layer over dialogs (the incoming call card, D-255 7d)', () => {
    function OverDialog() {
        const [open, setOpen] = useState(true)
        const [pressed, setPressed] = useState(0)
        return (
            <>
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent>
                        <DialogTitle>Đổi chu kỳ</DialogTitle>
                        <DialogDescription>Pha hiện tại sẽ bắt đầu lại.</DialogDescription>
                    </DialogContent>
                </Dialog>
                <section aria-label='Cuộc gọi đến' data-over-dialogs='' style={{ pointerEvents: 'auto' }}>
                    <button type='button' onClick={() => setPressed((n) => n + 1)}>
                        Từ chối · {pressed}
                    </button>
                </section>
                <p style={{ pointerEvents: 'auto' }}>Ngoài</p>
            </>
        )
    }

    it('is pressed with the dialog left open; a press elsewhere still closes it', async () => {
        const user = userEvent.setup()
        render(<OverDialog />)
        // By text: the modal hides what is outside it from the accessibility tree (Tab stays in the dialog, D-255 7d).
        await user.click(screen.getByText('Từ chối · 0'))
        expect(screen.getByText('Từ chối · 1')).toBeInTheDocument()
        expect(screen.getByRole('dialog', { name: 'Đổi chu kỳ' })).toBeInTheDocument()

        await user.click(screen.getByText('Ngoài'))
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    })
})
