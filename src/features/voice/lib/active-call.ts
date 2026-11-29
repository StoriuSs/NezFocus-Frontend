import { useCallYield } from '../call-yield.store'

/**
 * The account's 1-1 call, as joining a room needs it (09 S-CALL-01 › Một
 * cuộc gọi một lúc, VC-02, D-255 7): one media link an account (D-210), so
 * joining a room ends the call, asked first. The calls are the social
 * feature's, which uses voice: voice says what it needs here, social
 * answers, and the AppShell connects the two, as `BlockList`.
 */
export interface ActiveCall {
    /** The call going on or ringing out, in this tab or another of the account: with whom; null: none. */
    current: () => { name: string } | null
    /** Ends it ("Kết thúc và vào phòng"), here or by the API for another tab's; the room is joined after. */
    end: () => Promise<void>
}

let activeCall: ActiveCall | undefined

export function connectActiveCall(next: ActiveCall): void {
    activeCall = next
}

/**
 * Joins `room` through `join`, unless the account is in a call: then "Vào
 * {room}?" asks first, and "Kết thúc và vào phòng" ends the call before
 * joining (09 › Tương tác). Unconnected (a feature's own tests): no call to
 * ask about.
 */
export function joinAfterCall(room: string, join: () => void): void {
    const call = activeCall?.current()
    if (!call || !activeCall) return join()
    const { end } = activeCall
    useCallYield.getState().ask({
        room,
        name: call.name,
        // Ending failed (no network): joined all the same, its own failure saying why.
        confirm: () =>
            void end()
                .catch(() => undefined)
                .then(join)
    })
}
