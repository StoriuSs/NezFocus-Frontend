import { create } from 'zustand'

/** "Vào {room}?" asked while in a call: the room, with whom the call is, and what goes on once confirmed. */
export interface CallYieldAsk {
    room: string
    name: string
    confirm: () => void
}

interface CallYieldState {
    asking: CallYieldAsk | null
    ask: (asking: CallYieldAsk) => void
    close: () => void
}

/**
 * The question asked before joining a room ends the account's call (09
 * S-CALL-01 › Một cuộc gọi một lúc, D-255 7), asked from the preview page or
 * the Toast's "Vào lại", answered by the AppShell's dialog (lazy), as the
 * Host's "Rời phòng?" is.
 */
export const useCallYield = create<CallYieldState>((set) => ({
    asking: null,
    ask: (asking) => set({ asking }),
    close: () => set({ asking: null })
}))
