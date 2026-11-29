import { Suspense, useEffect, useId, useRef } from 'react'
import { Phone, Video } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@/i18n/social'
import { IconButton } from '@/components/ui/icon-button'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { WithTooltip } from '@/components/ui/tooltip'
import { DeviceHelp, whenDeviceAllowed } from '@/features/voice'
import { cn } from '@/lib/utils'
import { useCallStore } from '../../call.store'
import { useCallElsewhere } from '../../hooks/useCallElsewhere'
import { useCallPress } from '../../hooks/useCallPress'
import { nameOf } from '../../lib/friends-list'

const closeHelp = () => useCallStore.setState({ micHelp: null })

/**
 * Gọi thoại · Gọi video of a DM's Header (C-07 `dm`, 09 S-DM-03): shown
 * only where I may message them (the page leaves them out otherwise, Q10).
 * Off, still focusable for their Tooltip, while offline (09 › Ma trận) or
 * while a call of mine is going on anywhere (09 › Một cuộc gọi một lúc):
 * "Bạn đang trong cuộc gọi với {Chi}", on the call's own page "Bạn đang trong
 * cuộc gọi này" (C-07 `dm`), on its DM in another tab "Đang gọi ở tab khác"
 * (09 DM-EDGE `other-tab`). Call pressed while the browser blocks the mic:
 * "Bật lại mic" opens at the button of that kind (09 `mic-blocked-call`,
 * D-255 7c), its first line saying no call was made; closed once the
 * browser allows it again, or the page is left.
 */
export function CallButtons({ dmId, offline }: { dmId: string; offline: boolean }) {
    const { t } = useTranslation('social')
    const { t: tc } = useTranslation()
    const { current, elsewhere } = useCallElsewhere()
    const help = useCallStore((state) => (state.micHelp?.dmId === dmId ? state.micHelp : null))
    const { call } = useCallPress()
    const helping = help !== null
    const titleId = useId()
    useEffect(() => {
        if (!helping) return
        return whenDeviceAllowed('mic', closeHelp)
    }, [helping])
    // The page left: its help with it. Checked a moment later: StrictMode mounts again at once, and that is no leaving.
    const shownFor = useRef<string | null>(null)
    useEffect(() => {
        shownFor.current = dmId
        return () => {
            shownFor.current = null
            queueMicrotask(() => {
                if (shownFor.current !== dmId && useCallStore.getState().micHelp?.dmId === dmId) closeHelp()
            })
        }
    }, [dmId])
    const why = offline
        ? tc('shell.messages.offline')
        : current
          ? current.dmId === dmId
              ? t(elsewhere ? 'call.otherTabHint' : 'call.inThisCall')
              : t('call.inCallWith', { name: nameOf(current.user) ?? '' })
          : null
    const button = (video: boolean) => {
        const label = t(video ? 'call.videoCall' : 'call.voiceCall')
        return (
            <Popover open={help?.video === video} onOpenChange={(open) => (open ? undefined : closeHelp())}>
                <PopoverAnchor asChild>
                    <span className='flex'>
                        <WithTooltip label={why ?? label} side='bottom'>
                            <IconButton
                                label={why ? `${label}: ${why}` : label}
                                aria-disabled={why ? true : undefined}
                                className={cn(why && 'text-text-tertiary')}
                                onClick={why ? undefined : () => void call(dmId, video)}
                            >
                                {video ? <Video /> : <Phone />}
                            </IconButton>
                        </WithTooltip>
                    </span>
                </PopoverAnchor>
                {/* The DM's composer takes the focus as the page opens: that alone does not close it. */}
                <PopoverContent
                    side='bottom'
                    align='end'
                    className='w-80 p-4'
                    aria-labelledby={`${titleId}-${video ? 'video' : 'voice'}`}
                    onFocusOutside={(event) => event.preventDefault()}
                >
                    <Suspense fallback={null}>
                        <DeviceHelp
                            device='mic'
                            lead={t('call.blocked.call')}
                            titleId={`${titleId}-${video ? 'video' : 'voice'}`}
                        />
                    </Suspense>
                </PopoverContent>
            </Popover>
        )
    }
    return (
        <>
            {button(false)}
            {button(true)}
        </>
    )
}
