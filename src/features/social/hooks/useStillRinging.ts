import { useEffect, useState } from 'react'
import { serverNow } from '@/lib/server-clock'
import type { Call } from '../types'

/**
 * How long after it began a call may ring here: the backend's 45 seconds
 * (REQ-SOCIAL-05) and a few for its word to come. Past it the card goes
 * even with no word (the socket lost while ringing: 09 › offline, no ring).
 */
export const RING_WINDOW_MS = 45_000 + 5_000

/** The calls ringing to me still within their window, the list drawn again as the next one runs out. */
export function useStillRinging(incoming: readonly Call[]): Call[] {
    const [now, setNow] = useState(serverNow)
    const ends = incoming.map((call) => Date.parse(call.createdAt) + RING_WINDOW_MS)
    const next = Math.min(...ends.filter((end) => end > now))
    useEffect(() => {
        if (!Number.isFinite(next)) return
        const timer = setTimeout(() => setNow(serverNow()), Math.max(next - serverNow(), 0) + 50)
        return () => clearTimeout(timer)
    }, [next])
    return incoming.filter((_, index) => ends[index]! > now)
}
