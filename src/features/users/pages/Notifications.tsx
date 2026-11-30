import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bell, BellOff, Play } from 'lucide-react'
import '@/i18n/settings'
import { ShellPage } from '@/components/shell/ShellPage'
import { SettingsGroup } from '@/components/settings/SettingsRow'
import { SwitchRow } from '@/components/settings/SwitchRow'
import { Button } from '@/components/ui/button'
import { useNoticePermission } from '@/hooks/useNoticePermission'
import { playPhaseSound } from '@/lib/phase-sound'
import { useUpdateSettings } from '@/features/users/api/useUpdateSettings'
import { NoticesHelp } from '@/features/users/components/NoticesHelp'
import { SettingsLoader } from '@/features/users/components/SettingsLoader'
import type { SettingsChanges, UserSettings } from '@/features/users/types'

/** The four kinds, each with its own switch (D-80), in the order of the spec. */
const KINDS = [
    ['notifyMentions', 'mentions'],
    ['notifyDirectMessages', 'directMessages'],
    ['notifyIncomingCalls', 'incomingCalls'],
    ['notifyPhaseChanges', 'phaseChanges']
] as const

/**
 * Notifications (S-ME-06): the phase change sound and "Play sample"; the
 * browser's notifications (NOTIF-04, D-80, D-122).
 */
export default function Notifications() {
    const { t } = useTranslation()
    return (
        <ShellPage title={t('shell.settings.notifications')}>
            <SettingsLoader>{(settings) => <NotificationsContent settings={settings} />}</SettingsLoader>
        </ShellPage>
    )
}

function NotificationsContent({ settings }: { settings: UserSettings }) {
    const { t } = useTranslation('settings')
    const update = useUpdateSettings()

    return (
        <div className='box-content max-w-settings space-y-8 p-6 lg:p-8'>
            <SettingsGroup id='study-sessions' title={t('notifications.studySessions')}>
                <SwitchRow
                    label={t('notifications.phaseSound')}
                    description={t('notifications.phaseSoundHint')}
                    checked={settings.phaseSound}
                    onCheckedChange={(phaseSound) => update.mutate({ phaseSound })}
                />
                {/* Plays even with the switch off: it is how you hear what you would turn on. */}
                <Button variant='text' size='sm' className='-ml-3' onClick={playPhaseSound}>
                    <Play aria-hidden='true' />
                    {t('notifications.playSample')}
                </Button>
            </SettingsGroup>
            <BrowserGroup settings={settings} save={(changes) => update.mutate(changes)} />
        </div>
    )
}

/**
 * "TRÌNH DUYỆT" (S-ME-06): the main switch, saved with the account, and
 * this browser's own word on it (D-122).
 * - Off (`default`): turning it on asks the browser (`browser-asking`, the
 *   switch on meanwhile); allowed, it is saved on; blocked or the box closed,
 *   it goes back off, nothing saved. Allowed before: on at once.
 * - On and allowed (`browser-on`): the four kinds, each its own switch, in
 *   rows 44 high set in by 24 (the frame's `SettingsRow · nested`).
 * - On, never asked in this browser (`browser-not-allowed`): "Cho phép trên
 *   trình duyệt này" asks it.
 * - Blocked (`browser-denied`): the switch off and disabled, why, and how to
 *   allow them again; never asked again from here (NOTIF-04).
 * - No Notification API: no group at all.
 * The browser's word is read again as the tab comes back (S-ME-06 › Tương tác).
 */
function BrowserGroup({ settings, save }: { settings: UserSettings; save: (changes: SettingsChanges) => void }) {
    const { t } = useTranslation('settings')
    const { permission, ask } = useNoticePermission()
    const [asking, setAsking] = useState(false)
    if (permission === 'unsupported') return null

    const blocked = permission === 'denied'
    const saved = settings.browserNotifications && !blocked
    const turn = async (on: boolean) => {
        if (!on) return save({ browserNotifications: false })
        if (permission === 'granted') return save({ browserNotifications: true })
        setAsking(true)
        const said = await ask()
        setAsking(false)
        if (said === 'granted') save({ browserNotifications: true })
    }

    return (
        <SettingsGroup id='browser-notifications' title={t('notifications.browser')}>
            <SwitchRow
                label={t('notifications.browserNotifications')}
                description={t(saved ? 'notifications.browserHintOn' : 'notifications.browserHint')}
                checked={saved || asking}
                // Still while the browser's box is open: a second click would save off behind it.
                disabled={blocked || asking}
                onCheckedChange={(on) => void turn(on)}
            />
            {blocked ? (
                <div className='flex flex-wrap items-center gap-x-2 text-label text-text-secondary'>
                    <BellOff className='size-4 shrink-0' aria-hidden='true' />
                    <span>{t('notifications.blocked')}</span>
                    <NoticesHelp />
                </div>
            ) : saved && permission === 'default' ? (
                <div className='flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-body-sm text-text-secondary'>
                    <Bell className='size-4 shrink-0' aria-hidden='true' />
                    <span>{t('notifications.notAllowed')}</span>
                    <Button variant='secondary' size='sm' onClick={() => void ask()}>
                        {t('notifications.allowHere')}
                    </Button>
                </div>
            ) : saved ? (
                <div className='pl-6'>
                    {KINDS.map(([field, kind]) => (
                        <SwitchRow
                            key={field}
                            label={t(`notifications.kinds.${kind}`)}
                            checked={settings[field]}
                            onCheckedChange={(on) => save({ [field]: on })}
                            className='py-3'
                        />
                    ))}
                </div>
            ) : null}
        </SettingsGroup>
    )
}
