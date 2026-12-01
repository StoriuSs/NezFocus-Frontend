import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { WithTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useReportCount } from '../../api/useReports'
import { useServers } from '../../api/useServers'
import type { Server } from '../../types'
import { ServerMenuItems } from '../ServerMenuItems'
import { ChannelList } from './ChannelList'

/**
 * The server's name over its channels, 48 high, level with the page Header's
 * rule. It opens the server menu (S-SRV-04, C-15; rows in ServerMenuItems),
 * which everyone has: "Leave server" is always in it. One who receives its
 * reports sees how many wait in a chip before the chevron (`surface-3`, not
 * red: R3, C-06), said in the button's name too.
 */
function ServerMenu({ server }: { server: Server }) {
    const { t } = useTranslation()
    const [open, setOpen] = useState(false)
    const waiting = useReportCount(server)
    const words = t('shell.reportsWaiting', { count: waiting })

    return (
        <h2 className='flex h-12 shrink-0 border-b'>
            <DropdownMenu open={open} onOpenChange={setOpen}>
                <DropdownMenuTrigger
                    aria-label={waiting > 0 ? `${server.name}, ${words}` : undefined}
                    className={cn(
                        'flex min-w-0 flex-1 items-center gap-2 px-4 text-left text-headline text-text-primary transition-colors duration-micro hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                        open && 'bg-surface-2'
                    )}
                >
                    <span className='min-w-0 flex-1 truncate'>{server.name}</span>
                    {waiting > 0 ? (
                        <WithTooltip label={words}>
                            <span className='inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-badge bg-surface-3 px-1 text-micro font-semibold text-text-primary'>
                                {waiting > 99 ? '99+' : waiting}
                            </span>
                        </WithTooltip>
                    ) : null}
                    <ChevronDown
                        className={cn('size-4 shrink-0 transition-transform duration-micro', open && 'rotate-180')}
                        aria-hidden='true'
                    />
                </DropdownMenuTrigger>
                <DropdownMenuContent align='start' alignOffset={8} className='w-56'>
                    <ServerMenuItems server={server} />
                </DropdownMenuContent>
            </DropdownMenu>
        </h2>
    )
}

/** The list column on a server's pages (02 S-SHELL-01): its menu, then its channels. */
export function ServerChannelColumn({ serverId }: { serverId: string | undefined }) {
    const { t } = useTranslation()
    const server = useServers().data?.find((candidate) => candidate.id === serverId)
    if (!server) return null
    return (
        <>
            <ServerMenu server={server} />
            {/* relative: the list's drag announcer (sr-only, so absolute) stays inside the scroll, not past the page's end. */}
            <nav
                aria-label={t('shell.channels.label', { name: server.name })}
                className='relative min-h-0 flex-1 overflow-y-auto p-2'
            >
                <ChannelList server={server} />
            </nav>
        </>
    )
}
