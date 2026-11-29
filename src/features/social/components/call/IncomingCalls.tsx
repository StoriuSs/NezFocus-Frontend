import { Suspense, useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { Info, MicOff, Phone, PhoneOff, Video } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@/i18n/social'
import '../../social.css'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { DeviceHelp, RoomControl } from '@/features/voice'
import { notifyMutationError } from '@/lib/query-client'
import { useCallPress } from '../../hooks/useCallPress'
import { useMicDenied } from '../../hooks/useMicDenied'
import { useRoomLeaving } from '../../hooks/useRoomLeaving'
import { declineIncoming } from '../../lib/call-session'
import { nameOf } from '../../lib/friends-list'
import type { Call } from '../../types'
import { PersonAvatar } from '../PersonAvatar'
import { CallHalo } from './CallHalo'
import { DANGER, PRESSED, SUCCESS } from './call-tones'

// One-offs of C-49, inline: the social stylesheet keeps no class for them.
/** Over every layer, a dialog's scrim too (Radix's layers are `z-50`). */
const LAYER = { zIndex: 60 }
const CARD = { width: 360, gap: 10, pointerEvents: 'auto' as const }
/** The avatar 64 in its halo 12. */
const HALO = { width: 88, height: 88 }
const AVATAR = { width: 64, height: 64 }
/** The buttons 40 apart, 6 under the words. */
const BUTTONS = { gap: 40, paddingTop: 6 }
/** A line of the card (leaving the room, the mic blocked): in a `surface-2` box 8 / 10 in, the icon 8 before the words. */
const NOTE = 'flex w-full items-start gap-2 rounded-input bg-surface-2 text-label text-text-secondary'
const NOTE_IN = { padding: '8px 10px' }
/** "Cách bật lại" on a line of its own: a target 24 high at least (WCAG 2.5.8). */
const HOW_TO = { minHeight: 24 }

/**
 * The incoming calls (C-49 IncomingCall, 09 S-CALL-02): a card per call
 * ringing to me, two at most, the second 8 under the first; top centre of
 * the window, 16 from the top, over every layer, a dialog's scrim too
 * (clickable through it), no scrim of its own, never taking the focus (Enter
 * while typing must not answer); first in the page's Tab order while it
 * rings (its own node at the top of the body). Esc does not decline.
 */
export default function IncomingCalls({ calls }: { calls: readonly Call[] }) {
    const host = useTopNode()
    if (!host) return null
    return createPortal(
        <div className='pointer-events-none fixed inset-x-0 top-4 flex flex-col items-center gap-2' style={LAYER}>
            {calls.map((call) => (
                <IncomingCard key={call.id} call={call} />
            ))}
        </div>,
        host
    )
}

/** A node first in the body, for the cards to come first in the Tab order (C-49). */
function useTopNode(): HTMLElement | null {
    const [node, setNode] = useState<HTMLElement | null>(null)
    useEffect(() => {
        const made = document.createElement('div')
        document.body.prepend(made)
        setNode(made)
        return () => made.remove()
    }, [])
    return node
}

/**
 * One card (C-49): avatar 64 in the ringing halo, the name (`headline` 600,
 * two lines at most), "Cuộc gọi thoại đến" / "Cuộc gọi video đến", then Từ
 * chối (`danger`) · Nghe (`success`), and for a video call Nghe có video.
 * In a room (VC-02, `incoming-in-room`): "Nghe máy sẽ rời {Phòng học im
 * lặng} · {31 phút} đã học được giữ" (its Host: "· {Bình} sẽ điều khiển
 * phiên học"), Nghe named "Rời phòng và nghe" (D-255 7). The browser
 * blocking the mic (`mic-blocked`, D-255 7f), known as it shows or from a
 * refused Nghe: Nghe off (grey, not `success`), "Trình duyệt đang chặn mic nên chưa nghe máy được
 * · Cách bật lại" (its "Bật lại mic"), Từ chối still there. Clicked over an
 * open dialog, it does not close it (`data-over-dialogs`, D-255 7d). A
 * `region` "Cuộc gọi đến"; `CallWatch` reads it out at once ("Tuấn đang gọi,
 * cuộc gọi thoại").
 */
function IncomingCard({ call }: { call: Call }) {
    const { t } = useTranslation('social')
    const { answer } = useCallPress()
    const [busy, setBusy] = useState(false)
    const name = nameOf(call.user) ?? ''
    const leaving = useRoomLeaving()
    const mic = useMicDenied()
    const [help, setHelp] = useState(false)
    const titleId = useId()
    const take = (video: boolean) => async () => {
        if ((await answer(call, video)) === 'mic-blocked') mic.refused()
    }
    const press = (run: () => Promise<void>) => () => {
        if (busy) return
        setBusy(true)
        void run().finally(() => setBusy(false))
    }
    return (
        // "Bật lại mic" under the whole card, not over its buttons (Từ chối stays at hand).
        <Popover open={help} onOpenChange={setHelp}>
            <PopoverAnchor asChild>
                <section
                    aria-label={t('call.incoming.region')}
                    data-over-dialogs=''
                    style={CARD}
                    className='flex flex-col items-center rounded-button border bg-surface-1 p-6 shadow-float'
                >
                    <span className='relative flex items-center justify-center' style={HALO}>
                        <CallHalo width={12} />
                        <PersonAvatar
                            person={call.user}
                            className='shrink-0'
                            style={AVATAR}
                            initialClassName='text-title-2'
                        />
                    </span>
                    <p className='line-clamp-2 w-full break-words text-center text-headline font-semibold text-text-primary'>
                        {name}
                    </p>
                    <p className='text-body-sm text-text-secondary'>
                        {t(call.video ? 'call.incoming.video' : 'call.incoming.voice')}
                    </p>
                    {leaving ? (
                        <p className={NOTE} style={NOTE_IN}>
                            <Info aria-hidden='true' className='mt-0.5 size-3.5 shrink-0' />
                            <span>
                                {[
                                    t('call.incoming.leaves', { room: leaving.room }),
                                    leaving.minutes !== null
                                        ? t('call.incoming.kept', { count: leaving.minutes })
                                        : null,
                                    leaving.nextHost !== null
                                        ? t('call.incoming.nextHost', { name: leaving.nextHost })
                                        : null,
                                    leaving.nobody ? t('call.incoming.nobody') : null
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </span>
                        </p>
                    ) : null}
                    {mic.said ? (
                        <p role='status' className={NOTE} style={NOTE_IN}>
                            <MicOff aria-hidden='true' className='mt-0.5 size-3.5 shrink-0' />
                            <span>
                                <span>{t('call.blocked.answer')}</span>
                                {/* The link on its own line in `primary` (09 S-CALL-02); a space for the live region. */}{' '}
                                <button
                                    type='button'
                                    onClick={() => setHelp(!help)}
                                    style={HOW_TO}
                                    className='block font-semibold text-primary underline-offset-4 hover:underline'
                                >
                                    {t('call.blocked.howTo')}
                                </button>
                            </span>
                        </p>
                    ) : null}
                    <div className='flex items-start justify-center' style={BUTTONS}>
                        <Suspense fallback={null}>
                            <RoomControl
                                icon={<PhoneOff />}
                                label={t('call.incoming.decline')}
                                hint={t('call.incoming.decline')}
                                className={PRESSED}
                                style={DANGER}
                                onClick={press(() => declineIncoming(call).catch(notifyMutationError))}
                            />
                            <RoomControl
                                icon={<Phone />}
                                label={
                                    leaving ? (
                                        // Two lines (C-49): beside Nghe có video, one would run into its name.
                                        <>
                                            {t('call.incoming.acceptLeavingTop')}
                                            <br />
                                            {t('call.incoming.acceptLeavingBottom')}
                                        </>
                                    ) : (
                                        t('call.incoming.accept')
                                    )
                                }
                                hint={t(leaving ? 'call.incoming.acceptLeaving' : 'call.incoming.accept')}
                                className={mic.denied ? undefined : PRESSED}
                                style={mic.denied ? undefined : SUCCESS}
                                disabled={mic.denied}
                                onClick={press(take(false))}
                            />
                            {call.video ? (
                                <RoomControl
                                    icon={<Video />}
                                    label={t('call.incoming.acceptVideo')}
                                    hint={t('call.incoming.acceptVideo')}
                                    className={mic.denied ? undefined : PRESSED}
                                    style={mic.denied ? undefined : SUCCESS}
                                    disabled={mic.denied}
                                    onClick={press(take(true))}
                                />
                            ) : null}
                        </Suspense>
                    </div>
                </section>
            </PopoverAnchor>
            <PopoverContent
                side='bottom'
                className='w-80 p-4'
                style={LAYER}
                data-over-dialogs=''
                aria-labelledby={titleId}
            >
                <Suspense fallback={null}>
                    <DeviceHelp device='mic' titleId={titleId} />
                </Suspense>
            </PopoverContent>
        </Popover>
    )
}
