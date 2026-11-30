import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { useFocusBack } from '@/hooks/useFocusBack'

/**
 * The keys of DESIGN.md › Platform & Input, the one list of them: this
 * dialog only shows it again (S-CHAT-07). Keys that mean something in one
 * layer only (← → of the image viewer) are not in it.
 */
const GROUPS = [
    {
        name: 'general',
        rows: [
            ['quickSwitch', 'Ctrl K'],
            ['shortcuts', 'Ctrl /'],
            ['escape', 'Esc']
        ]
    },
    {
        name: 'messages',
        rows: [
            ['send', 'Enter'],
            ['newLine', 'Shift Enter'],
            ['editLast', '↑'],
            ['moveBetween', '↑ ↓'],
            ['messageMenu', 'Shift F10']
        ]
    },
    { name: 'rooms', rows: [['mic', 'Ctrl Shift M']] }
] as const

/**
 * "Phím tắt" (S-CHAT-07): Ctrl+/ on every page after sign-in, again to
 * close, as Esc and ✕ do; focus goes back where it was. Only to read: the
 * close button is the one thing in it to press. A row reads "Gửi tin:
 * Enter".
 */
export default function ShortcutsDialog({ onClose }: { onClose: () => void }) {
    const { t } = useTranslation()
    const focusBack = useFocusBack()
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className='flex max-h-[min(820px,calc(100dvh-48px))] flex-col sm:max-w-[520px]'
                aria-describedby={undefined}
                onCloseAutoFocus={focusBack}
            >
                <DialogHeader>
                    <DialogTitle>{t('shell.shortcuts.title')}</DialogTitle>
                </DialogHeader>
                <div className='-mx-6 min-h-0 overflow-y-auto px-6'>
                    {GROUPS.map((group, index) => (
                        <Fragment key={group.name}>
                            {index > 0 ? <hr className='my-2' /> : null}
                            <h3 className='pb-1 text-label font-semibold text-text-tertiary'>
                                {t(`shell.shortcuts.groups.${group.name}`)}
                            </h3>
                            <ul>
                                {group.rows.map(([row, keys]) => (
                                    <li key={row} className='flex min-h-9 items-center gap-3 py-1'>
                                        <span className='flex-1 text-body-sm text-text-primary'>
                                            {t(`shell.shortcuts.rows.${row}`)}
                                            <span className='sr-only'>: </span>
                                        </span>
                                        <Kbd keys={keys} />
                                    </li>
                                ))}
                            </ul>
                        </Fragment>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    )
}
