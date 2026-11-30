import { matchPath } from 'react-router-dom'
import { SOCIAL_PATHS } from '@/features/social'
import { folded } from '@/lib/utils'
import { SERVERS_PATHS } from './paths'

/**
 * The quick switcher's search (SRV-06, D-115, S-CHAT-06 K2–K4): over the
 * places the client already has, never the API.
 */

/** What a place is: a text channel, a voice room, a DM, a server. */
export type QuickKind = 'channel' | 'room' | 'dm' | 'server'

/** A place one can go to, with what the search reads of it. */
export interface QuickPlace {
    /** `c:{channel}`, `d:{dm}`, `s:{server}`: as `placeKeyOf` reads a page's path. */
    key: string
    kind: QuickKind
    name: string
    /** A DM's: matched as the name is, never lit up. */
    username?: string | null
    /** A channel's or a room's server, the order's last word before the id. */
    serverName?: string
    id: string
}

/** A place found, how well (1 its name starts with the words, 2 a word of it does, 3 it has them) and where in its name. */
export interface QuickMatch<P extends QuickPlace = QuickPlace> {
    place: P
    tier: 1 | 2 | 3
    /** The characters of the name to light up, `[from, to)`; none when only the username matched. */
    lit: [number, number] | null
}

/** How many recent places the empty box shows (K3). */
export const RECENT_SHOWN = 8

/** The longest search: a name's own longest (S-CHAT-06 › Edge). */
export const QUERY_MAX = 100

/** The place a page shows: a channel or a room, or a DM. Other pages are none. */
export function placeKeyOf(pathname: string): string | null {
    const channel = matchPath(SERVERS_PATHS.message, pathname) ?? matchPath(SERVERS_PATHS.channel, pathname)
    if (channel?.params.channelId) return `c:${channel.params.channelId}`
    const dm = matchPath(SOCIAL_PATHS.dmMessage, pathname) ?? matchPath(SOCIAL_PATHS.dm, pathname)
    return dm?.params.dmId ? `d:${dm.params.dmId}` : null
}

/** The words as searched: no case, no marks (`đ` = `d`), without a `#` or `@` before them (K4). */
export function queryOf(text: string): string {
    return folded(text.trim())
        .replace(/^[#@]+/, '')
        .trim()
}

/** Where a word starts: after a space, `-`, `_` or `.`. */
const WORD_EDGE = /[\s\-_.]/

/**
 * How `text` holds the searched words: its tier and the characters they
 * cover in it, counted on the text as written (a mark-free match lights up
 * the marked letters).
 */
function find(text: string, query: string): { tier: 1 | 2 | 3; lit: [number, number] } | null {
    // One folded piece per character, so a place in the folded text maps back to the written one.
    const characters = Array.from(text)
    const pieces = characters.map((character) => folded(character))
    const whole = pieces.join('')
    let at = -1
    let tier: 1 | 2 | 3 = 3
    if (whole.startsWith(query)) {
        at = 0
        tier = 1
    } else {
        for (let index = whole.indexOf(query, 1); index !== -1; index = whole.indexOf(query, index + 1)) {
            if (WORD_EDGE.test(whole[index - 1]!)) {
                at = index
                tier = 2
                break
            }
        }
        if (at === -1) at = whole.indexOf(query)
    }
    if (at === -1) return null
    // Back to characters: the first whose piece starts at or after `at`, to the one where the match ends.
    let offset = 0
    let from = -1
    let to = characters.length
    for (let index = 0; index < pieces.length; index++) {
        if (from === -1 && offset >= at) from = index
        offset += pieces[index]!.length
        if (offset >= at + query.length) {
            to = index + 1
            break
        }
    }
    return { tier, lit: [from === -1 ? 0 : from, to] }
}

/** How a place holds the words: by its name, a DM by its username too (the better of the two). */
export function matchPlace<P extends QuickPlace>(place: P, query: string): QuickMatch<P> | null {
    const byName = find(place.name, query)
    const byUsername = place.username ? find(place.username, query) : null
    if (!byName && !byUsername) return null
    const tier = Math.min(byName?.tier ?? 3, byUsername?.tier ?? 3) as 1 | 2 | 3
    return { place, tier, lit: byName?.lit ?? null }
}

const collator = new Intl.Collator('vi')

/**
 * The places that hold the words, best first (K4): the tier; within it the
 * one opened more recently (`recent`, newest first), then the name, the
 * server's name, the id; the place on screen (`here`) last of all. One flat
 * list, kinds mixed.
 */
export function searchPlaces<P extends QuickPlace>(
    places: readonly P[],
    text: string,
    recent: readonly string[],
    here: string | null
): QuickMatch<P>[] {
    const query = queryOf(text)
    if (!query) return []
    const order = new Map(recent.map((key, index) => [key, index]))
    const rank = (key: string) => order.get(key) ?? Number.MAX_SAFE_INTEGER
    return places
        .flatMap((place) => {
            const match = matchPlace(place, query)
            return match ? [match] : []
        })
        .sort(
            (a, b) =>
                Number(a.place.key === here) - Number(b.place.key === here) ||
                a.tier - b.tier ||
                rank(a.place.key) - rank(b.place.key) ||
                collator.compare(a.place.name, b.place.name) ||
                collator.compare(a.place.serverName ?? '', b.place.serverName ?? '') ||
                (a.place.id < b.place.id ? -1 : a.place.id > b.place.id ? 1 : 0)
        )
}

/**
 * The empty box's "Gần đây" (K3): the places opened last that are still
 * there (a channel deleted, a server left, drop out and the next ones move
 * up), not the one on screen, servers never, 8 at most.
 */
export function recentPlaces<P extends QuickPlace>(
    places: readonly P[],
    recent: readonly string[],
    here: string | null
): P[] {
    const byKey = new Map(places.map((place) => [place.key, place]))
    return recent
        .filter((key) => key !== here)
        .flatMap((key) => {
            const place = byKey.get(key)
            return place && place.kind !== 'server' ? [place] : []
        })
        .slice(0, RECENT_SHOWN)
}
