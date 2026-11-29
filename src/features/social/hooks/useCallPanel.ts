import { useCallback, useMemo, useState } from 'react'
import type { PanelState } from '@/components/shell/RightPanel'
import { PANEL_DOCKS, useMediaQuery } from '@/hooks/useMediaQuery'
import { useCallStore, type CallPanel } from '../call.store'

/**
 * The right panel of the call's page (C-48, 09 R16): one slot, Chat · Tin đã
 * ghim · Hồ sơ one at a time; pressing another changes it, pressing the one
 * shown closes it and the Stage widens. As a column (≥ 1280) the chat is open
 * at each new call and the choice lasts the call, kept by the tab's call
 * (D-255 6a: going to another page and back keeps it); as a sheet over the
 * Stage (1024, 768) it starts closed (D-109), a column open as the window
 * narrows staying open as a sheet, as `usePanel`'s. The DM's own panels
 * (`usePanel`) are left as they were: the call over, they come back.
 */
export function useCallPanel(): {
    shown: CallPanel | null
    docked: boolean
    pick: (panel: CallPanel) => void
    /** Shows `panel`, whatever is shown (a pinned card opens its message in the chat). */
    show: (panel: CallPanel) => void
    /** A panel's state for its RightPanel. */
    stateOf: (panel: CallPanel) => PanelState
} {
    const docked = useMediaQuery(PANEL_DOCKS)
    const column = useCallStore((state) => state.panel)
    const [sheet, setSheet] = useState<CallPanel | null>(null)
    const [wasDocked, setWasDocked] = useState(docked)
    if (docked !== wasDocked) {
        setWasDocked(docked)
        if (!docked) setSheet(column)
    }
    const shown = docked ? column : sheet
    const choose = useCallback(
        (panel: CallPanel | null) => (docked ? useCallStore.setState({ panel }) : setSheet(panel)),
        [docked]
    )
    const pick = useCallback((panel: CallPanel) => choose(shown === panel ? null : panel), [choose, shown])
    // The same states from one render of the page to the next: a sheet's listeners stay as they are.
    const states = useMemo(() => {
        const stateFor = (panel: CallPanel): PanelState => ({
            open: shown === panel,
            docked,
            toggle: () => pick(panel),
            close: () => {
                if (shown === panel) choose(null)
            }
        })
        return { chat: stateFor('chat'), pins: stateFor('pins'), profile: stateFor('profile') }
    }, [shown, docked, pick, choose])
    const stateOf = useCallback((panel: CallPanel) => states[panel], [states])
    return { shown, docked, pick, show: choose, stateOf }
}
