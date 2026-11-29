import { create } from 'zustand'

/** "Gọi cho {Tuấn}?" asked while this tab is in a room: whom, and the call once confirmed. */
export interface LeaveForCallAsk {
    name: string
    confirm: () => void
}

interface LeaveForCallState {
    asking: LeaveForCallAsk | null
    ask: (asking: LeaveForCallAsk) => void
    close: () => void
}

/**
 * The question asked before a call takes this tab out of its room (09
 * S-CALL-01 `leave-room-confirm`, VC-02, Q11): asked by any Call press (the
 * DM's Header, ⋯ of a friend's row, "Gọi lại"), answered by the AppShell's
 * dialog (lazy), as voice's "Vào {room}?" is.
 */
export const useLeaveForCall = create<LeaveForCallState>((set) => ({
    asking: null,
    ask: (asking) => set({ asking }),
    close: () => set({ asking: null })
}))
