import { useCallback, useEffect, useState } from 'react'
import { askNoticePermission, noticePermission, type NoticePermission } from '@/lib/browser-notices'

/**
 * This browser's word on NezFocus's notifications (NOTIF-04, D-122), read
 * again whenever the tab comes back into focus or sight: one who allowed
 * them in the browser's own settings meanwhile sees it at once (S-ME-06 ›
 * Tương tác), or as the browser says it changed. `ask` asks the browser (from a click) and keeps what it says.
 */
export function useNoticePermission(): { permission: NoticePermission; ask: () => Promise<NoticePermission> } {
    const [permission, setPermission] = useState(noticePermission)

    useEffect(() => {
        const read = () => setPermission(noticePermission())
        window.addEventListener('focus', read)
        document.addEventListener('visibilitychange', read)
        // Changed from the browser's own box beside the address, the tab never left: its word as it changes.
        let status: PermissionStatus | null = null
        let stopped = false
        void navigator.permissions
            ?.query({ name: 'notifications' })
            .then((found) => {
                if (stopped) return
                status = found
                found.addEventListener('change', read)
            })
            .catch(() => undefined)
        return () => {
            stopped = true
            status?.removeEventListener('change', read)
            window.removeEventListener('focus', read)
            document.removeEventListener('visibilitychange', read)
        }
    }, [])

    const ask = useCallback(async () => {
        const said = await askNoticePermission()
        setPermission(said)
        return said
    }, [])

    return { permission, ask }
}
