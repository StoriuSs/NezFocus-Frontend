import { serverNow } from '@/lib/server-clock'
import { useStudyToday } from '../api/useStudyToday'
import { sessionSecondsAt } from '../lib/today'
import type { AnySession } from '../types'

/**
 * One's whole minutes in the room's session one is in (`session`), for "31
 * phút đã học được giữ" before a call takes one out of the room (09
 * `leave-room-confirm`, `incoming-in-room`; D-255 7b): what the counts wrote
 * of it, every stay added, and the focus running since. Null while the day
 * is not read yet, or in no session.
 */
export function useSessionMinutes(session: AnySession | null): number | null {
    // Read only in a session: an incoming card out of any room asks the backend nothing.
    const today = useStudyToday(session !== null).data
    if (!today || !session) return null
    const seconds = sessionSecondsAt(today, session, serverNow())
    return seconds === null ? null : Math.floor(seconds / 60)
}
