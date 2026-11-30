import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bell, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@/i18n/settings'
import { Banner } from '@/components/Banner'
import { IconButton } from '@/components/ui/icon-button'
import { WithTooltip } from '@/components/ui/tooltip'
import { useNoticePermission } from '@/hooks/useNoticePermission'
import { useUpdateSettings } from '../api/useUpdateSettings'
import { settingsCache } from '../api/settingsCache'

/**
 * The invitation to turn the browser's notifications on (06 S-NOTI-02 `ask`,
 * D-100, D-122), the strip under the Header of a study room's page or the
 * Solo page while one is in a session: shown each time, from the first
 * session on, while this browser has never been asked and the account has
 * not dismissed it; the main switch is not looked at (it is the account's,
 * the permission this browser's). None without the Notification API.
 *
 * "Bật": the strip goes, the browser asks; allowed, the main switch is
 * saved on; blocked, nothing more (the settings page says so, no Toast).
 * ✕: dismissed for the account, on every device.
 */
export default function NotifyAskBanner() {
    const { t } = useTranslation('settings')
    const dismissed = useQuery(settingsCache).data?.notificationPromptDismissed
    const { permission, ask } = useNoticePermission()
    const update = useUpdateSettings()
    const [gone, setGone] = useState(false)
    if (gone || dismissed !== false || permission !== 'default') return null

    const turnOn = async () => {
        setGone(true)
        if ((await ask()) === 'granted') update.mutate({ browserNotifications: true })
    }

    return (
        <Banner
            variant='strip'
            icon={Bell}
            actions={
                <>
                    <button
                        type='button'
                        onClick={() => void turnOn()}
                        className='text-label font-semibold text-primary underline-offset-4 hover:underline'
                    >
                        {t('notifications.ask.turnOn')}
                    </button>
                    <WithTooltip label={t('notifications.ask.dismiss')} side='bottom'>
                        <IconButton
                            label={t('notifications.ask.dismiss')}
                            className='size-7 [&_svg]:size-4'
                            onClick={() => update.mutate({ notificationPromptDismissed: true })}
                        >
                            <X />
                        </IconButton>
                    </WithTooltip>
                </>
            }
        >
            {t('notifications.ask.text')}
        </Banner>
    )
}
