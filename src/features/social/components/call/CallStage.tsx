import { Suspense, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { RoomContext, useIsSpeaking, useParticipants } from '@livekit/components-react'
import type { Participant } from 'livekit-client'
import { Mic, MicOff, Minimize2, Phone, PhoneOff, Video, VideoOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@/i18n/social'
import { Banner } from '@/components/Banner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import {
    DeviceHelp,
    RoomControl,
    useMicShortcut,
    whenDeviceAllowed,
    type Device,
    type MicControl
} from '@/features/voice'
import { useProfile } from '@/features/users'
import { LIST_SHOWS, useMediaQuery } from '@/hooks/useMediaQuery'
import { serverNow } from '@/lib/server-clock'
import { otherAway, useCallStore, type TabCall } from '../../call.store'
import { useCallPress } from '../../hooks/useCallPress'
import { SELF_TILE, SELF_TILE_NARROW, videoLayout, type Size } from '../../lib/call-layout'
import { callClock, type CallResult } from '../../lib/call-result'
import { callDeviceAllowedAgain, dismissResult, hangUp, switchCallCamera, switchCallMic } from '../../lib/call-session'
import { friendsPath } from '../../lib/paths'
import type { SocialPerson } from '../../types'
import { PersonAvatar } from '../PersonAvatar'
import { CallHalo } from './CallHalo'
import { AWAY, CallTile, cameraOf, LiveTile } from './CallTile'
import { DANGER, PRESSED } from './call-tones'
import { resultWords } from './result-words'

/** The call's mic for Ctrl+Shift+M (DESIGN.md › Bàn phím, D-255). */
const CALL_MIC: MicControl = { mic: () => useCallStore.getState().mic, switchMic: switchCallMic }

// One-offs of C-48, inline: the social stylesheet keeps no class for them.
/** Avatars 120 on the Stage. */
const AVATAR = { width: 120, height: 120 }
/** Its frame: the ringing halo 14 around it. */
const FRAME = { width: 148, height: 148 }
/** The two people, 64 apart. */
const PEOPLE = { gap: 64 }
/** Kết thúc / Hủy apart from the other controls: 24, 8 more than their 16 (C-48). */
const APART = { marginLeft: 8 }
/** `speaking-ring` (DESIGN.md): 2 `text-primary`, 2 apart from the avatar. */
const SPEAKING = { boxShadow: '0 0 0 2px rgb(var(--bg)), 0 0 0 4px rgb(var(--text-primary))' }

/**
 * The call's page (C-48 CallStage, 09 S-CALL-01, R14): the DM's content
 * area while this tab holds a call of that DM, or for a few seconds after it
 * ends. The Stage (`bg`, centred, Experience: no phase ground, no mascot):
 * the line on top ("Đang gọi…", "Đang kết nối…", "Cuộc gọi thoại · 03:12"
 * counting each second from the answer, "Đang kết nối lại…"), then the two
 * avatars 120, 64 apart, a name under each (`body` 600, `mic-off` when they
 * muted), the one speaking ringed (`speaking-ring`); ringing out, only the
 * other one, in the ringing halo. The Control bar at the bottom: Mic · Camera
 * · Thu nhỏ · (24) · Kết thúc / Hủy (`danger`). Over: their avatar and what
 * came of it, "Gọi lại" · "Đóng" where one may try again (C-48 › Kết quả).
 * Reconnecting (09 DM-EDGE, D-255 7f): this tab, "Đang kết nối lại…"; they,
 * "{Chi} đang kết nối lại…"; either way their avatar or tile dimmed. The
 * browser blocking the camera (or the mic): a Banner on top, the button
 * `blocked` opening "Bật lại camera" as the Banner's "Cách bật lại" does
 * (S-MOD-04), the call going on.
 *
 * Video, once a camera of either side sends a picture (C-48, 09 R15 / R16):
 * the other one's tile the largest 16:9 the Stage holds, one's own 192 × 108
 * (144 × 81 below 1024) under it flush right, or over its corner when the
 * Stage is too low; a camera off: the avatar on `surface-2`, in the same
 * place. Esc does not hang up.
 */
export default function CallStage({ person, name }: { person: SocialPerson; name: string }) {
    const { t } = useTranslation('social')
    const tab = useCallStore((state) => state.current)
    const result = useCallStore((state) => state.result)
    const shownResult = result && result.call.user.id === person.id ? result : null
    const shownTab = !shownResult && tab && tab.call.user.id === person.id ? tab : null
    // Said once it changes (C-48): one live region for the whole call, its words changing.
    const said = shownResult
        ? resultWords(t, shownResult, name)
        : shownTab?.phase === 'connected'
          ? t('call.connected', { name })
          : ''
    // The page took the place of what had the focus (the chat's "Gọi lại", a control gone with the call): to the page.
    const page = useRef<HTMLDivElement>(null)
    const step = shownResult ? 'result' : shownTab ? 'live' : 'none'
    useEffect(() => {
        const focused = document.activeElement
        if (!focused || focused === document.body) page.current?.focus()
    }, [step])
    return (
        <div ref={page} tabIndex={-1} className='flex min-h-0 flex-1 flex-col focus-visible:outline-none'>
            <p className='sr-only' aria-live='polite'>
                {said}
            </p>
            {shownResult ? (
                <ResultStage result={shownResult} person={person} name={name} />
            ) : shownTab ? (
                <LiveStage tab={shownTab} person={person} name={name} />
            ) : null}
        </div>
    )
}

function LiveStage({ tab, person, name }: { tab: TabCall; person: SocialPerson; name: string }) {
    const { t } = useTranslation('social')
    const room = useCallStore((state) => state.room)
    const mic = useCallStore((state) => state.mic)
    const camera = useCallStore((state) => state.camera)
    const navigate = useNavigate()
    const { key } = useLocation()
    useMicShortcut(true, CALL_MIC)
    const { phase } = tab
    const ringing = phase === 'calling'
    // Which help is open (S-MOD-04), shared by the Banner and the buttons; the browser allowing it again closes it.
    const [help, setHelp] = useState<Device | null>(null)
    const micBlocked = mic === 'blocked'
    const cameraBlocked = camera === 'blocked'
    useEffect(() => {
        if (!micBlocked) return
        return whenDeviceAllowed('mic', () => {
            callDeviceAllowedAgain('mic')
            setHelp((open) => (open === 'mic' ? null : open))
        })
    }, [micBlocked])
    useEffect(() => {
        if (!cameraBlocked) return
        return whenDeviceAllowed('camera', () => {
            callDeviceAllowedAgain('camera')
            setHelp((open) => (open === 'camera' ? null : open))
        })
    }, [cameraBlocked])
    const helpOf = (device: Device) => ({
        open: help === device,
        onOpenChange: (next: boolean) => setHelp(next ? device : null),
        lead: t(device === 'mic' ? 'call.blocked.micLead' : 'call.blocked.cameraLead')
    })
    // "Thu nhỏ": back to the page before, or the Friends page when the DM was the first one (09 S-CALL-01 › Đi tới).
    const minimize = () => void (key === 'default' ? navigate(friendsPath()) : navigate(-1))
    const micHint = mic === 'blocked' ? t('call.micBlocked') : t(mic === 'on' ? 'call.micOff' : 'call.micOn')
    const cameraHint =
        camera === 'blocked' ? t('call.cameraBlocked') : t(camera === 'on' ? 'call.cameraOff' : 'call.cameraOn')

    return (
        <section aria-label={t('call.region', { name })} className='flex min-h-0 flex-1 flex-col bg-bg'>
            {micBlocked || cameraBlocked ? (
                <Banner variant='strip' icon={micBlocked ? MicOff : VideoOff}>
                    {t(
                        micBlocked && cameraBlocked
                            ? 'call.blocked.both'
                            : micBlocked
                              ? 'call.blocked.mic'
                              : 'call.blocked.camera'
                    )}{' '}
                    <button
                        type='button'
                        onClick={() => setHelp(micBlocked ? 'mic' : 'camera')}
                        className='font-semibold text-text-primary underline-offset-4 hover:underline'
                    >
                        {t('call.blocked.howTo')}
                    </button>
                </Banner>
            ) : null}
            <div className='flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto p-6'>
                <TopLine tab={tab} name={name} />
                {ringing ? (
                    <Face person={person} name={name} halo />
                ) : room ? (
                    <RoomContext.Provider value={room}>
                        <LiveCall person={person} name={name} />
                    </RoomContext.Provider>
                ) : (
                    <People person={person} name={name} />
                )}
            </div>
            <div className='flex shrink-0 items-start justify-center gap-4 pb-6 pt-4'>
                <Suspense fallback={null}>
                    <WithHelp device='mic' {...helpOf('mic')}>
                        <RoomControl
                            icon={mic === 'on' ? <Mic /> : <MicOff />}
                            label={t('call.mic')}
                            hint={micHint}
                            on={mic === 'on'}
                            onClick={() =>
                                micBlocked ? setHelp(help === 'mic' ? null : 'mic') : void switchCallMic(mic !== 'on')
                            }
                        />
                    </WithHelp>
                    <WithHelp device='camera' {...helpOf('camera')}>
                        <RoomControl
                            icon={camera === 'on' ? <Video /> : <VideoOff />}
                            label={t('call.camera')}
                            hint={cameraHint}
                            on={camera === 'on'}
                            onClick={() =>
                                cameraBlocked
                                    ? setHelp(help === 'camera' ? null : 'camera')
                                    : void switchCallCamera(camera !== 'on')
                            }
                        />
                    </WithHelp>
                    <RoomControl
                        icon={<Minimize2 />}
                        label={t('call.minimize')}
                        hint={t('call.minimizeHint')}
                        onClick={minimize}
                    />
                    <div style={APART}>
                        <RoomControl
                            icon={<PhoneOff />}
                            label={t(ringing ? 'call.cancel' : 'call.end')}
                            hint={t(ringing ? 'call.cancelHint' : 'call.endHint')}
                            onClick={() => void hangUp()}
                            className={PRESSED}
                            style={DANGER}
                        />
                    </div>
                </Suspense>
            </div>
        </section>
    )
}

/**
 * A Stage button with its "Bật lại mic / camera" (S-MOD-04), a first line
 * saying what is blocked: open from the button or the Banner.
 */
function WithHelp({
    device,
    open,
    onOpenChange,
    lead,
    children
}: {
    device: Device
    open: boolean
    onOpenChange: (open: boolean) => void
    lead: string
    children: ReactNode
}) {
    const titleId = useId()
    return (
        <Popover open={open} onOpenChange={onOpenChange}>
            <PopoverAnchor asChild>
                <span>{children}</span>
            </PopoverAnchor>
            {/* Centred over its button (09 DM-EDGE camera-blocked). */}
            <PopoverContent side='top' align='center' className='w-80 p-4' aria-labelledby={titleId}>
                <Suspense fallback={null}>
                    <DeviceHelp device={device} lead={lead} titleId={titleId} />
                </Suspense>
            </PopoverContent>
        </Popover>
    )
}

/**
 * The line over the people (C-48): the step, or the kind and the clock
 * counting each second from the answer; they away: "{Chi} đang kết nối lại…".
 */
function TopLine({ tab, name }: { tab: TabCall; name: string }) {
    const { t } = useTranslation('social')
    const { phase, call } = tab
    const now = useSecond()
    const peerAway = useCallStore((state) => state.peerAway)
    if (phase === 'connected' && peerAway) {
        return <p className='text-label text-text-secondary'>{t('call.peerReconnecting', { name })}</p>
    }
    if (phase === 'connected' && call.acceptedAt) {
        return (
            <p className='flex items-center gap-1.5 text-label text-text-secondary'>
                <span>{t(call.video ? 'call.videoKind' : 'call.voiceKind')} ·</span>
                <span className='font-numeric text-numeric-inline tabular-nums'>
                    {callClock(now - Date.parse(call.acceptedAt))}
                </span>
            </p>
        )
    }
    const words =
        phase === 'calling'
            ? t(call.video ? 'call.callingVideo' : 'call.calling')
            : phase === 'reconnecting'
              ? t('call.reconnecting')
              : t('call.connecting')
    return <p className='text-label text-text-secondary'>{words}</p>
}

/** The server's time, a new render each second (the call's clock, 09 › Số). */
function useSecond(): number {
    const [now, setNow] = useState(serverNow)
    useEffect(() => {
        const timer = setInterval(() => setNow(serverNow()), 1000)
        return () => clearInterval(timer)
    }, [])
    return now
}

/** In the call's room: the video Stage once a camera of either side sends a picture, else the avatars. */
function LiveCall({ person, name }: { person: SocialPerson; name: string }) {
    const participants = useParticipants()
    const self = participants.find((one) => one.isLocal)
    const other = participants.find((one) => !one.isLocal)
    if (cameraOf(self) || cameraOf(other)) return <VideoStage self={self} other={other} person={person} name={name} />
    return <LivePeople self={self} other={other} person={person} name={name} />
}

type Present = { self?: Participant; other?: Participant; person: SocialPerson; name: string }

/** The element's inner size, measured again as it changes. */
function useInnerSize(ref: RefObject<HTMLElement | null>): Size | null {
    const [size, setSize] = useState<Size | null>(null)
    useEffect(() => {
        const element = ref.current
        if (!element) return
        const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
        measure()
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
        observer?.observe(element)
        return () => observer?.disconnect()
    }, [ref])
    return size
}

/**
 * The video Stage (C-48): the other one's tile, the largest 16:9 the room
 * holds; one's own under it flush right, 16 apart, or over its bottom right
 * corner, 16 in, when the room is too low for both (`videoLayout`); the
 * whole of it centred.
 */
function VideoStage({ self, other, person, name }: Present) {
    const { t } = useTranslation('social')
    const me = useMe()
    const away = useCallStore(otherAway)
    const room = useRef<HTMLDivElement>(null)
    const size = useInnerSize(room)
    // 144 × 81 at 768 (C-48), below the list column's 1024.
    const own = useMediaQuery(LIST_SHOWS) ? SELF_TILE : SELF_TILE_NARROW
    const { large, over } = videoLayout(size ?? { width: 0, height: 0 }, own)
    const selfTile: CSSProperties = over ? { ...own, position: 'absolute', right: 16, bottom: 16 } : own
    return (
        <div ref={room} className='flex min-h-0 w-full flex-1 flex-col items-center justify-center'>
            {size ? (
                <div className='relative flex flex-col gap-4' style={{ alignItems: 'flex-end' }}>
                    {other ? (
                        <LiveTile
                            participant={other}
                            person={person}
                            name={name}
                            avatar={120}
                            whole
                            style={large}
                            away={away}
                        />
                    ) : (
                        <CallTile person={person} name={name} avatar={120} style={large} away={away} />
                    )}
                    {self ? (
                        <LiveTile
                            participant={self}
                            person={me}
                            name={t('call.you')}
                            self
                            avatar={40}
                            style={selfTile}
                        />
                    ) : null}
                </div>
            ) : null}
        </div>
    )
}

/** Me and them, as LiveKit has us: who speaks, whether they muted. */
function LivePeople({ self, other, person, name }: Present) {
    const away = useCallStore(otherAway)
    return (
        <div className='flex items-start' style={PEOPLE}>
            {self ? <LiveFace participant={self} /> : <MyFace speaking={false} />}
            {other ? (
                <LiveFace participant={other} person={person} name={name} away={away} />
            ) : (
                <Face person={person} name={name} away={away} />
            )}
        </div>
    )
}

function LiveFace({
    participant,
    person,
    name,
    away = false
}: {
    participant: Participant
    person?: SocialPerson
    name?: string
    away?: boolean
}) {
    const speaking = useIsSpeaking(participant)
    if (!person || name === undefined) return <MyFace speaking={speaking} />
    return <Face person={person} name={name} speaking={speaking} muted={!participant.isMicrophoneEnabled} away={away} />
}

/** Before the link (joining, after losing it): the two avatars, nothing live. */
function People({ person, name }: { person: SocialPerson; name: string }) {
    const away = useCallStore(otherAway)
    return (
        <div className='flex items-start' style={PEOPLE}>
            <MyFace speaking={false} />
            <Face person={person} name={name} away={away} />
        </div>
    )
}

/** Me, as a person of the call. */
function useMe(): SocialPerson {
    const profile = useProfile().data
    return {
        id: profile?.id ?? '',
        username: profile?.username ?? null,
        displayName: profile?.displayName ?? null,
        avatarUrl: profile?.avatarUrl ?? null
    }
}

function MyFace({ speaking }: { speaking: boolean }) {
    const { t } = useTranslation('social')
    return <Face person={useMe()} name={t('call.you')} speaking={speaking} mine />
}

/**
 * A person on the Stage (C-48): avatar 120 in a 148 frame (the ringing halo
 * 14 around it, or the `speaking-ring` 2 apart), the name under it (`body`
 * 600, one line cut at 240, its Tooltip the full name), `mic-off` 14 after it
 * when they muted; away (reconnecting): the avatar dimmed 50 %, never ringed.
 */
function Face({
    person,
    name,
    speaking = false,
    muted = false,
    halo = false,
    away = false,
    mine = false
}: {
    person: SocialPerson
    name: string
    speaking?: boolean
    muted?: boolean
    halo?: boolean
    away?: boolean
    /** Oneself: the avatar on `primary` (C-03). */
    mine?: boolean
}) {
    const { t } = useTranslation('social')
    const ringed = speaking && !away
    return (
        <div className='flex flex-col items-center gap-3' data-away={away ? '' : undefined}>
            <span className='relative flex items-center justify-center' style={away ? { ...FRAME, ...AWAY } : FRAME}>
                {halo ? <CallHalo /> : null}
                <span className='rounded-full' style={ringed ? SPEAKING : undefined}>
                    <PersonAvatar
                        person={person}
                        mine={mine}
                        className='shrink-0'
                        style={AVATAR}
                        initialClassName='text-title-1'
                        iconClassName='size-12'
                    />
                </span>
            </span>
            <span className='flex max-w-60 items-center gap-1.5 text-body font-semibold text-text-primary'>
                <span className='truncate' title={name}>
                    {name}
                </span>
                {muted ? (
                    <MicOff
                        className='size-3.5 shrink-0 text-text-secondary'
                        aria-label={t('call.micMuted', { name })}
                        role='img'
                    />
                ) : null}
                {ringed ? <span className='sr-only'>{t('call.speaking', { name })}</span> : null}
            </span>
        </div>
    )
}

/**
 * What came of the call (C-48 › Kết quả): their avatar and the words (refused,
 * busy, no answer, lost · 08:41, never connected; over · 03:15), "Gọi lại"
 * (the same kind of call) · "Đóng" where one may try again; the DM again after
 * 5 seconds, 2 for one over (`call-session`).
 */
function ResultStage({ result, person, name }: { result: CallResult; person: SocialPerson; name: string }) {
    const { t } = useTranslation('social')
    const { call } = useCallPress()
    const said = resultWords(t, result, name)
    return (
        <section
            aria-label={t('call.region', { name })}
            className='flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-y-auto bg-bg p-6'
        >
            <span className='flex items-center justify-center' style={FRAME}>
                <PersonAvatar
                    person={person}
                    className='shrink-0'
                    style={AVATAR}
                    initialClassName='text-title-1'
                    iconClassName='size-12'
                />
            </span>
            <p className='text-center text-title-2 font-semibold text-text-primary'>{said}</p>
            {result.buttons ? (
                <div className='flex items-center gap-2'>
                    <Button
                        variant='secondary'
                        size='sm'
                        onClick={() => void call(result.call.dmId, result.call.video)}
                    >
                        <Phone aria-hidden='true' />
                        {t('call.callAgain')}
                    </Button>
                    <Button variant='text' size='sm' onClick={dismissResult}>
                        {t('call.close')}
                    </Button>
                </div>
            ) : null}
        </section>
    )
}
