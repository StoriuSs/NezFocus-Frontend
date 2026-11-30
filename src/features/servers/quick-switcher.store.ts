import { create } from 'zustand'

interface QuickSwitcherState {
    open: boolean
    setOpen: (open: boolean) => void
}

/**
 * The quick switcher (S-CHAT-06): opened by Ctrl+K on any page or the
 * Header's "Chuyển nhanh", drawn by the AppShell, which loads it the first
 * time it opens.
 */
export const useQuickSwitcher = create<QuickSwitcherState>((set) => ({
    open: false,
    setOpen: (open) => set({ open })
}))
