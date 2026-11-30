import { Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@/i18n/servers'
import { IconButton } from '@/components/ui/icon-button'
import { Kbd } from '@/components/ui/kbd'
import { WithTooltip } from '@/components/ui/tooltip'
import { keysText } from '@/lib/shortcuts'
import { useQuickSwitcher } from '../../quick-switcher.store'

/**
 * "Chuyển nhanh" on a text channel's Header (C-07 `channel`, C-32, K9): from
 * 1024 a box like an input, 220 × 32 on `surface-2`, the words and Kbd
 * `Ctrl K`; below it IconButton `search`, its Tooltip "Chuyển nhanh  Ctrl
 * K". Both open the quick switcher (S-CHAT-06).
 */
export function QuickSwitchButton() {
    const { t } = useTranslation('servers')
    const setOpen = useQuickSwitcher((state) => state.setOpen)
    const name = t('quickSwitch.title')
    return (
        <>
            <button
                type='button'
                aria-keyshortcuts='Control+K Meta+K'
                onClick={() => setOpen(true)}
                className='hidden h-8 w-[220px] shrink-0 items-center justify-between gap-2 rounded-input bg-surface-2 px-3 text-label text-text-tertiary transition-colors duration-micro hover:bg-surface-3 lg:flex'
            >
                {name}
                <Kbd keys='Ctrl K' />
            </button>
            <WithTooltip label={`${name}  ${keysText('Ctrl K')}`} side='bottom'>
                <IconButton
                    label={name}
                    aria-keyshortcuts='Control+K Meta+K'
                    onClick={() => setOpen(true)}
                    className='lg:hidden'
                >
                    <Search />
                </IconButton>
            </WithTooltip>
        </>
    )
}
