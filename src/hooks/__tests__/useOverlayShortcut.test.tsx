import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { useOverlayShortcut } from '../useOverlayShortcut'

function useBox(key: 'k' | '/') {
    const [open, setOpen] = useState(false)
    useOverlayShortcut(key, open, setOpen)
    return open
}

/** A key pressed on the page: whether the browser's own use of it was stopped. */
const press = (init: KeyboardEventInit) => !fireEvent.keyDown(document.activeElement ?? document.body, init)

afterEach(() => {
    document.body.innerHTML = ''
})

describe('Ctrl+K and Ctrl+/ open their box on every page (S-CHAT-06 K7, S-CHAT-07)', () => {
    it('Ctrl+K opens it, the browser kept out, and closes it again', () => {
        const { result } = renderHook(() => useBox('k'))
        expect(press({ key: 'k', code: 'KeyK', ctrlKey: true })).toBe(true)
        expect(result.current).toBe(true)
        press({ key: 'k', code: 'KeyK', ctrlKey: true })
        expect(result.current).toBe(false)
    })

    it("⌘ on a Mac; another layout by the key's place; Ctrl+/ for the list of keys", () => {
        const k = renderHook(() => useBox('k'))
        press({ key: 'л', code: 'KeyK', metaKey: true })
        expect(k.result.current).toBe(true)
        const slash = renderHook(() => useBox('/'))
        press({ key: '/', code: 'Slash', ctrlKey: true })
        expect(slash.result.current).toBe(true)
    })

    it('even while one types in a box', () => {
        const { result } = renderHook(() => useBox('k'))
        const { getByRole } = render(<textarea aria-label='Nhắn #hoi-dap' />)
        getByRole('textbox').focus()
        press({ key: 'k', code: 'KeyK', ctrlKey: true })
        expect(result.current).toBe(true)
    })

    it('not over another dialog or menu, the incoming call card aside', () => {
        const { result } = renderHook(() => useBox('k'))
        const dialog = document.createElement('div')
        dialog.setAttribute('role', 'dialog')
        document.body.append(dialog)
        press({ key: 'k', code: 'KeyK', ctrlKey: true })
        expect(result.current).toBe(false)
        dialog.setAttribute('role', 'menu')
        press({ key: 'k', code: 'KeyK', ctrlKey: true })
        expect(result.current).toBe(false)
        dialog.setAttribute('role', 'alertdialog')
        dialog.setAttribute('data-over-dialogs', '')
        press({ key: 'k', code: 'KeyK', ctrlKey: true })
        expect(result.current).toBe(true)
    })

    it("another layout: the key's place only when the key types no Latin letter (Dvorak's Ctrl+Z stays undo)", () => {
        const slash = renderHook(() => useBox('/'))
        // Dvorak: the key at `Slash` types z; German: -.
        expect(press({ key: 'z', code: 'Slash', ctrlKey: true })).toBe(false)
        expect(press({ key: '-', code: 'Slash', ctrlKey: true })).toBe(false)
        expect(slash.result.current).toBe(false)
        const k = renderHook(() => useBox('k'))
        // Colemak: the key at `KeyK` types e.
        press({ key: 'e', code: 'KeyK', ctrlKey: true })
        expect(k.result.current).toBe(false)
    })

    it('a key held down does not open and close it again and again', () => {
        const { result } = renderHook(() => useBox('k'))
        press({ key: 'k', code: 'KeyK', ctrlKey: true })
        expect(press({ key: 'k', code: 'KeyK', ctrlKey: true, repeat: true })).toBe(true)
        expect(result.current).toBe(true)
    })

    it('a dialog still fading out as it closes does not count', () => {
        const { result } = renderHook(() => useBox('k'))
        const dialog = document.createElement('div')
        dialog.setAttribute('role', 'dialog')
        dialog.setAttribute('data-state', 'closed')
        document.body.append(dialog)
        press({ key: 'k', code: 'KeyK', ctrlKey: true })
        expect(result.current).toBe(true)
    })

    it('not with Shift or Alt, nor K alone', () => {
        const set = vi.fn()
        renderHook(() => useOverlayShortcut('k', false, set))
        expect(press({ key: 'K', code: 'KeyK', ctrlKey: true, shiftKey: true })).toBe(false)
        press({ key: 'k', code: 'KeyK', ctrlKey: true, altKey: true })
        press({ key: 'k', code: 'KeyK' })
        expect(set).not.toHaveBeenCalled()
    })
})
