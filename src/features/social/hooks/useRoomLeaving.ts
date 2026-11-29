import { asksBeforeLeaving, useNextHost, useSessionMinutes } from '@/features/study'
import { useProfile } from '@/features/users'
import { useVoiceStore } from '@/features/voice'
import { useConnectedRoomLookup } from '../lib/room-lookup'

/** What a call takes this tab out of (VC-02): the room, one's minutes in its session, who controls it next. */
export interface RoomLeaving {
    room: string
    /** One's whole minutes in the room's session, from 1 (none said under a minute, as the Toast of leaving). */
    minutes: number | null
    /** Who would control the session if one is its Host (D-44); null otherwise, or not known (yet). */
    nextHost: string | null
    /** One is the Host and no one would control the session after (D-255 7e); false while not read. */
    nobody: boolean
}

/**
 * The room this tab is in, as a call would leave it (09 S-CALL-01
 * `leave-room-confirm`, S-CALL-02 `incoming-in-room`, D-255 7b); null in
 * none. Its session as my servers hold it (`RoomLookup`); one's minutes in
 * it, counted and running (`useSessionMinutes`); the next Host read only
 * when one is the Host of a session not yet ended.
 */
export function useRoomLeaving(): RoomLeaving | null {
    const room = useVoiceStore((state) => state.call)
    const me = useProfile().data?.id
    const seen = useConnectedRoomLookup().roomOf(me ?? '')
    const session = room && seen?.session ? seen.session : null
    const minutes = useSessionMinutes(session)
    const host = session !== null && asksBeforeLeaving(session, me)
    const next = useNextHost(host ? session.id : null).data
    if (!room) return null
    return {
        room: room.name,
        minutes: minutes !== null && minutes >= 1 ? minutes : null,
        nextHost: host ? (next?.displayName ?? null) : null,
        // Read and none (null); not read yet or failed (undefined): nothing said.
        nobody: host && next === null
    }
}
