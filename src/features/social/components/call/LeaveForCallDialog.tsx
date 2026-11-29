import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import '@/i18n/social'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog'
import { useRoomLeaving } from '../../hooks/useRoomLeaving'
import { useLeaveForCall } from '../../leave-for-call.store'

/**
 * "Gọi cho {Tuấn}?" before a call takes this tab out of its room (09
 * S-CALL-01 `leave-room-confirm`, C-14 `simple`, VC-02, Q11): "Bạn sẽ rời
 * {Phòng học im lặng}." and, in a session, "{31 phút} đã học được giữ
 * nguyên." (D-255 7b), its Host told "{Bình} sẽ điều khiển phiên học." (D-44),
 * or that no one will (D-255 7e).
 * "Hủy" / "Rời phòng và gọi"; leaving says no Toast (the dialog said it).
 * Mounted by the AppShell while one is asked; out of the room meanwhile, the
 * question closes, nothing done.
 */
export default function LeaveForCallDialog() {
    const { t } = useTranslation('social')
    const asking = useLeaveForCall((state) => state.asking)
    const close = useLeaveForCall((state) => state.close)
    const leaving = useRoomLeaving()
    const stale = asking !== null && leaving === null
    useEffect(() => {
        if (stale) close()
    }, [stale, close])
    if (!asking || !leaving) return null
    const body = [
        t('call.leaveRoom.body', { room: leaving.room }),
        leaving.minutes !== null ? t('call.leaveRoom.kept', { count: leaving.minutes }) : null,
        leaving.nextHost !== null ? t('call.leaveRoom.nextHost', { name: leaving.nextHost }) : null,
        leaving.nobody ? t('call.leaveRoom.nobody') : null
    ]
        .filter(Boolean)
        .join(' ')
    return (
        <Dialog open onOpenChange={(open) => !open && close()}>
            <DialogContent className='sm:max-w-dialog'>
                <DialogHeader>
                    <DialogTitle>{t('call.leaveRoom.title', { name: asking.name })}</DialogTitle>
                    <DialogDescription aria-live='polite'>{body}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button type='button' variant='text' onClick={close}>
                        {t('call.leaveRoom.cancel')}
                    </Button>
                    <Button
                        type='button'
                        onClick={() => {
                            close()
                            asking.confirm()
                        }}
                    >
                        {t('call.leaveRoom.confirm')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
