import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import '@/i18n/settings'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

const STEPS = ['step1', 'step2', 'step3'] as const

/**
 * "Cách bật lại" (S-ME-06 `browser-denied`): a Button `text · S` opening the
 * Popover "Bật lại thông báo" with its three steps, as the mic's help does
 * (11 S-MOD-04, the voice feature's `DeviceHelp`).
 */
export function NoticesHelp() {
    const { t } = useTranslation('settings')
    const [open, setOpen] = useState(false)
    const titleId = useId()
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button variant='text' size='sm'>
                    {t('notifications.howTo')}
                </Button>
            </PopoverTrigger>
            <PopoverContent side='bottom' className='w-80 p-4' aria-labelledby={titleId}>
                <div className='flex flex-col gap-2'>
                    <h2 id={titleId} className='text-body-sm font-semibold text-text-primary'>
                        {t('notifications.blockedHelp.title')}
                    </h2>
                    <ol className='flex flex-col gap-1 text-label text-text-secondary'>
                        {STEPS.map((step) => (
                            <li key={step}>{t(`notifications.blockedHelp.${step}`)}</li>
                        ))}
                    </ol>
                </div>
            </PopoverContent>
        </Popover>
    )
}
