import type { KeyboardEvent, ReactNode } from 'react'
import { NavLink, useMatches } from 'react-router-dom'
import {
    Ban,
    Flag,
    Bell,
    ChartColumn,
    IdCard,
    Info,
    LayoutGrid,
    Link,
    Palette,
    Shield,
    Timer,
    UserRoundCog,
    Users,
    type LucideIcon
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CountBadge } from '@/components/ui/count-badge'
import { WithTooltip } from '@/components/ui/tooltip'
import { AUTH_PATHS } from '@/features/auth'
import {
    MyTasksColumn,
    RoomDock,
    ServerChannelColumn,
    serverSettingsPath,
    settingsSections,
    useReportCount,
    useServers,
    type SettingsSection
} from '@/features/servers'
import { CallDockSlot, DmList, SOCIAL_PATHS, useIncomingRequestCount } from '@/features/social'
import { SOLO_PATH, SoloDockSlot, STATS_PATH } from '@/features/study'
import { USERS_PATHS } from '@/features/users'
import { moveFocusInList } from '@/lib/arrow-focus'
import { cn } from '@/lib/utils'

/** The column's 48-high title row, level with the page Header's bottom rule. */
function ColumnTitle({ children }: { children: ReactNode }) {
    const title = <h2 className='min-w-0 flex-1 truncate text-headline text-text-primary'>{children}</h2>
    return (
        <div className='flex h-12 shrink-0 items-center gap-1 border-b px-4'>
            {typeof children === 'string' ? (
                <WithTooltip label={children} side='bottom'>
                    {title}
                </WithTooltip>
            ) : (
                title
            )}
        </div>
    )
}

const ROW =
    'flex h-8 items-center gap-2 px-2 text-body-sm transition-colors duration-micro [&_svg]:size-4 [&_svg]:shrink-0'

/**
 * A row that opens a page: hover lifts it one step (`surface-2`), the open
 * one two (`surface-3`, `text-primary` 600, `aria-current="page"`).
 */
function RowLink({
    to,
    end,
    icon: Icon,
    children,
    bold,
    muted,
    trailing,
    rounded = 'rounded-input',
    label,
    onKeyDown
}: {
    to: string
    end?: boolean
    icon: LucideIcon
    children: ReactNode
    /** Unread (C-06): the name in `text-primary` 600. */
    bold?: boolean
    /** Not for them (a room they may not join): the name in `text-tertiary`. */
    muted?: boolean
    trailing?: ReactNode
    rounded?: string
    label?: string
    onKeyDown?: (event: KeyboardEvent<HTMLAnchorElement>) => void
}) {
    return (
        <NavLink
            to={to}
            end={end}
            aria-label={label}
            onKeyDown={onKeyDown}
            className={({ isActive }) =>
                cn(
                    ROW,
                    rounded,
                    isActive
                        ? 'bg-surface-3 font-semibold text-text-primary'
                        : cn(
                              'hover:bg-surface-2',
                              bold
                                  ? 'font-semibold text-text-primary'
                                  : muted
                                    ? 'font-medium text-text-tertiary'
                                    : 'font-medium text-text-secondary'
                          )
                )
            }
        >
            {({ isActive }) => (
                <>
                    <Icon className={isActive ? 'text-text-primary' : 'text-text-tertiary'} aria-hidden='true' />
                    <span className='min-w-0 flex-1 truncate'>{children}</span>
                    {trailing}
                </>
            )}
        </NavLink>
    )
}

/** The Study page's column (08 › Quy ước): Tổng quan, Học một mình, Thống kê. */
function StudyColumn() {
    const { t } = useTranslation()
    return (
        <>
            <ColumnTitle>{t('shell.study.title')}</ColumnTitle>
            <nav aria-label={t('shell.study.title')} className='flex flex-col gap-0.5 p-2'>
                <RowLink to='/study' end icon={LayoutGrid}>
                    {t('shell.study.overview')}
                </RowLink>
                <RowLink to={SOLO_PATH} icon={Timer}>
                    {t('shell.study.solo')}
                </RowLink>
                <RowLink to={STATS_PATH} icon={ChartColumn}>
                    {t('shell.study.stats')}
                </RowLink>
            </nav>
        </>
    )
}

/**
 * The messages column (09 S-DM-01): "Messages", the "Friends" row with the
 * requests waiting for me (Badge, 09 › luật 4), a line, then the DMs
 * (`DmList`); none yet: "No messages yet" with where to start one. The
 * arrow keys move between the rows, the "Friends" row with them.
 */
function MessagesColumn() {
    const { t } = useTranslation()
    const incoming = useIncomingRequestCount()
    const friends = t('shell.messages.friends')
    return (
        <>
            <ColumnTitle>{t('shell.messages.title')}</ColumnTitle>
            <nav aria-label={t('shell.messages.title')} className='flex min-h-0 flex-col gap-0.5 overflow-y-auto p-2'>
                <RowLink
                    to={SOCIAL_PATHS.friends}
                    icon={Users}
                    label={
                        incoming > 0
                            ? t('shell.messages.friendsWaiting', { name: friends, count: incoming })
                            : undefined
                    }
                    trailing={<CountBadge count={incoming} />}
                    onKeyDown={(event) => moveFocusInList(event, event.currentTarget.closest('nav'), 'a[href]')}
                >
                    {friends}
                </RowLink>
                <div aria-hidden='true' className='my-1 border-t' />
                <DmList />
            </nav>
        </>
    )
}

/** SettingsNav (C-27): the five settings pages. */
function SettingsColumn() {
    const { t } = useTranslation()
    return (
        <>
            <ColumnTitle>{t('shell.settings.title')}</ColumnTitle>
            <nav aria-label={t('shell.settings.title')} className='flex flex-col gap-0.5 p-2'>
                <RowLink to={AUTH_PATHS.settings} icon={UserRoundCog} rounded='rounded-button'>
                    {t('shell.settings.account')}
                </RowLink>
                <RowLink to={USERS_PATHS.profile} icon={IdCard} rounded='rounded-button'>
                    {t('shell.settings.profile')}
                </RowLink>
                <RowLink to={USERS_PATHS.appearance} icon={Palette} rounded='rounded-button'>
                    {t('shell.settings.appearance')}
                </RowLink>
                <RowLink to={USERS_PATHS.notifications} icon={Bell} rounded='rounded-button'>
                    {t('shell.settings.notifications')}
                </RowLink>
                <RowLink to={USERS_PATHS.privacy} icon={Shield} rounded='rounded-button'>
                    {t('shell.settings.privacy')}
                </RowLink>
            </nav>
        </>
    )
}

const SECTION_ICONS: Record<SettingsSection, LucideIcon> = {
    overview: Info,
    roles: Shield,
    members: Users,
    invites: Link,
    bans: Ban,
    reports: Flag
}

/**
 * SettingsNav of a server (C-27, 04 › Khung): its name (Tooltip with the
 * whole name), "SERVER SETTINGS", then the pages they may open (Q2).
 */
function ServerSettingsColumn({ serverId }: { serverId: string | undefined }) {
    const { t } = useTranslation()
    const server = useServers().data?.find((candidate) => candidate.id === serverId)
    // "Báo cáo" with the targets waiting (S-SET-08, R3).
    const waiting = useReportCount(server)
    if (!server) return null
    return (
        <>
            <ColumnTitle>{server.name}</ColumnTitle>
            <nav aria-label={t('shell.serverSettings.label')} className='flex flex-col gap-0.5 p-2'>
                <h3 className='px-2 pb-1 pt-3 text-label font-semibold uppercase text-text-tertiary'>
                    {t('shell.serverSettings.group')}
                </h3>
                {settingsSections(server).map((section) => (
                    <RowLink
                        key={section}
                        to={serverSettingsPath(server.id, section)}
                        icon={SECTION_ICONS[section]}
                        rounded='rounded-button'
                        trailing={section === 'reports' ? <CountBadge count={waiting} /> : undefined}
                        label={
                            section === 'reports' && waiting > 0
                                ? `${t('shell.serverSettings.reports')}, ${t('shell.reportsWaiting', { count: waiting })}`
                                : undefined
                        }
                    >
                        {t(`shell.serverSettings.${section}`)}
                    </RowLink>
                ))}
            </nav>
        </>
    )
}

/**
 * The 240-wide list column (`surface-1`) next to the rail. Which list it
 * shows is the route's choice, in its `handle` (ShellHandle). At its bottom,
 * the InRoomDock while in a voice room or a call, and one's Solo's under it
 * (C-09, `column`, D-103; `call` + `solo`, 09).
 */
export function ListColumn({ className, id }: { className?: string; id?: string }) {
    const matches = useMatches()
    const deepest = matches[matches.length - 1]
    const column = matches
        .map((match) => (match.handle as { column?: string } | undefined)?.column)
        .filter(Boolean)
        .pop()

    return (
        <div id={id} className={cn('w-60 shrink-0 flex-col border-r bg-surface-1', className)}>
            {column === 'study' && <StudyColumn />}
            {column === 'settings' && <SettingsColumn />}
            {column === 'server' && <ServerChannelColumn serverId={deepest?.params.serverId} />}
            {column === 'serverSettings' && <ServerSettingsColumn serverId={deepest?.params.serverId} />}
            {column === 'tasks' && <MyTasksColumn />}
            {column === 'messages' && <MessagesColumn />}
            <div className='mt-auto flex flex-col'>
                <RoomDock shape='column' />
                <CallDockSlot shape='column' />
                <SoloDockSlot shape='column' />
            </div>
        </div>
    )
}
