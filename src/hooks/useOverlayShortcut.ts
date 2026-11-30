import { useEffect, useRef } from 'react'
import { isShortcut, overlayOpen } from '@/lib/shortcuts'

/**
 * Ctrl+`key` (⌘ on a Mac) opens a box on every page after sign-in, even
 * while one types (S-CHAT-06 K7, S-CHAT-07): the browser's own use of it is
 * stopped. The same keys again close it. Another dialog or menu open: it
 * stays shut, nothing over that one.
 */
export function useOverlayShortcut(key: 'k' | '/', open: boolean, setOpen: (open: boolean) => void): void {
    // Read when the key comes, so the listener is added once.
    const state = useRef({ open, setOpen })
    useEffect(() => {
        state.current = { open, setOpen }
    }, [open, setOpen])
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (!isShortcut(event, key)) return
            event.preventDefault()
            // Held down: once, not open and shut at the key's repeat.
            if (event.repeat) return
            const { open: isOpen, setOpen: set } = state.current
            if (isOpen) set(false)
            else if (!overlayOpen()) set(true)
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [key])
}
