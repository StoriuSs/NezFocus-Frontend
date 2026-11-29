import { create } from 'zustand'
import type { Room } from 'livekit-client'
import type { DeviceState } from '@/lib/livekit'
import type { CallResult } from './lib/call-result'
import type { Call } from './types'

/**
 * Where this tab is with its call (09 S-CALL-01): ringing out (`calling`),
 * answered and getting the media link (`joining`, "Đang kết nối…"), in it,
 * or LiveKit trying again (`reconnecting`).
 */
export type CallPhase = 'calling' | 'joining' | 'connected' | 'reconnecting'

/** The call this tab made or answered (another tab's is not this one, D-255). */
export interface TabCall {
    call: Call
    phase: CallPhase
}

/** Something to say about a call this tab does not hold, once (`CallWatch` says it, then forgets it). */
export type CallNotice =
    /** A call ringing to me stopped unanswered (the caller cancelled, 45 seconds): "Cuộc gọi nhỡ từ {Tuấn}". */
    | { kind: 'missed'; call: Call }
    /** Answered in another tab of mine: "Đã nghe máy ở tab khác". */
    | { kind: 'answered-elsewhere'; call: Call }

/** The right panel of the call's page (C-48, R16): one at a time. */
export type CallPanel = 'chat' | 'pins' | 'profile'

interface CallState {
    current: TabCall | null
    /** This tab's mic in the call: on as one calls or answers (D-106). */
    mic: DeviceState
    /** This tab's camera in the call: on for a video call, as one presses it otherwise. */
    camera: DeviceState
    /** The LiveKit room while in the call, for the call's page. */
    room: Room | null
    /** What the call's page says once it is over, for a few seconds (C-48 › Kết quả). */
    result: CallResult | null
    notice: (CallNotice & { at: number }) | null
    /**
     * The right panel of the call's page as a column (≥ 1280): the chat at
     * each new call (D-255 6a), what one picks then for the rest of it; null:
     * closed, the Stage wider.
     */
    panel: CallPanel | null
    /** "Ẩn ô" on the floating tile: hidden until the call is over (C-48 › Ô nổi). */
    tileHidden: boolean
    /**
     * The other one, met in the call's media, lost it or left it while the
     * call goes on: "{Chi} đang kết nối lại…", their avatar dimmed (09
     * DM-EDGE, D-255 7f).
     */
    peerAway: boolean
    /**
     * Call pressed while the browser blocks the mic (D-255 7c): "Bật lại mic"
     * open at that DM's Header call button of the kind pressed, until closed.
     */
    micHelp: { dmId: string; video: boolean } | null
    /**
     * Call pressed, its answer not back yet: the call's own word may come
     * first and fill my calls, but it is this tab's, not another's (D-255 7f).
     */
    placing: boolean
}

/**
 * The other one shown away (09 DM-EDGE, D-255 7f): this tab reconnecting, or
 * they lost or left the call's media: their avatar or tile dimmed, not ringed.
 */
export const otherAway = (state: Pick<CallState, 'current' | 'peerAway'>): boolean =>
    state.current?.phase === 'reconnecting' || state.peerAway

export const useCallStore = create<CallState>(() => ({
    current: null,
    mic: 'off',
    camera: 'off',
    room: null,
    result: null,
    notice: null,
    panel: 'chat',
    tileHidden: false,
    peerAway: false,
    micHelp: null,
    placing: false
}))
