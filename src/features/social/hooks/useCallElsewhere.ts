import { useMyCall } from '../api/useMyCall'
import { useCallStore } from '../call.store'
import { callToRejoin } from '../lib/call-keep'
import type { Call } from '../types'

/**
 * The account's call going on or ringing out (`GET /me/call`), and whether
 * another tab (or device) holds it rather than this one (09 DM-EDGE
 * `other-tab`, D-255 4e): this tab then shows no call page nor dock, only a
 * Banner on that DM and its call buttons off. Not while this tab is placing
 * a call (its word may beat the answer), nor for the call a reload of this
 * tab is going back into.
 */
export function useCallElsewhere(): { current: Call | null; elsewhere: boolean } {
    const current = useMyCall((my) => my.current).data ?? null
    const held = useCallStore((state) => state.current?.call.id ?? null)
    const placing = useCallStore((state) => state.placing)
    const elsewhere = current !== null && current.id !== held && !placing && current.id !== callToRejoin()
    return { current, elsewhere }
}
