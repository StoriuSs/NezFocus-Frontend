import { lazy, Suspense } from 'react'
import { useLocation } from 'react-router-dom'
import { useCallStore } from '../../call.store'
import { isDmPage } from '../../lib/paths'

const CallMiniTile = lazy(() => import('./CallMiniTile'))

/**
 * The floating tile of this tab's call (C-48 › Ô nổi, R17): on every page
 * but the call's own (its DM), every call minimised has one, until "Ẩn ô"
 * hides it for the rest of the call. Fetched with its first showing.
 */
export function CallTileSlot() {
    const tab = useCallStore((state) => state.current)
    const hidden = useCallStore((state) => state.tileHidden)
    const { pathname } = useLocation()
    if (!tab || hidden || isDmPage(pathname, tab.call.dmId)) return null
    return (
        <Suspense fallback={null}>
            <CallMiniTile tab={tab} />
        </Suspense>
    )
}
