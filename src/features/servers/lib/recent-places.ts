import { safeLocalStorage } from '@/lib/safe-storage'

/**
 * How many places opened this browser keeps: more than the 8 shown, so the
 * list fills again from the others when one goes (S-CHAT-06 › Edge).
 */
export const KEPT_PLACES = 30

const key = (userId: string) => `nezfocus:recent-places:${userId}`

/**
 * The places this account opened last in this browser, newest first
 * (SRV-06, D-115): their keys (`placeKeyOf`). A list that cannot be read
 * counts as none.
 */
export function readRecentPlaces(userId: string | undefined): string[] {
    if (!userId) return []
    try {
        const stored: unknown = JSON.parse(safeLocalStorage.get(key(userId)) ?? '[]')
        return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string') : []
    } catch {
        return []
    }
}

/** A place opened: first in the list, once, the oldest dropped past KEPT_PLACES. */
export function rememberPlace(userId: string, place: string): void {
    const before = readRecentPlaces(userId)
    if (before[0] === place) return
    const next = [place, ...before.filter((item) => item !== place)].slice(0, KEPT_PLACES)
    safeLocalStorage.set(key(userId), JSON.stringify(next))
}
