import { useTranslation } from 'react-i18next'
import '@/i18n/voice'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog'
import { useCallYield } from '../call-yield.store'

/**
 * "Vào {Phòng thảo luận nhóm}?" before joining a room ends the account's
 * call (09 S-CALL-01 › Một cuộc gọi một lúc, C-14 `simple`, VC-02, D-255 7):
 * "Vào phòng sẽ kết thúc cuộc gọi với {Chi}." · "Ở lại cuộc gọi" / "Kết thúc
 * và vào phòng". Mounted by the AppShell while one is asked.
 */
export default function CallYieldDialog() {
    const { t } = useTranslation('voice')
    const asking = useCallYield((state) => state.asking)
    const close = useCallYield((state) => state.close)
    if (!asking) return null
    return (
        <Dialog open onOpenChange={(open) => !open && close()}>
            <DialogContent className='sm:max-w-dialog'>
                <DialogHeader>
                    <DialogTitle>{t('callYield.title', { room: asking.room })}</DialogTitle>
                    <DialogDescription>{t('callYield.body', { name: asking.name })}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button type='button' variant='text' onClick={close}>
                        {t('callYield.stay')}
                    </Button>
                    <Button
                        type='button'
                        onClick={() => {
                            close()
                            asking.confirm()
                        }}
                    >
                        {t('callYield.end')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
