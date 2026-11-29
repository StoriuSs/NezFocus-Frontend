import { useEffect, useRef, type CSSProperties } from 'react'
import { useIsSpeaking } from '@livekit/components-react'
import { Track, type Participant } from 'livekit-client'
import { Mic, MicOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@/i18n/social'
import { cn } from '@/lib/utils'
import type { SocialPerson } from '../../types'
import { PersonAvatar } from '../PersonAvatar'

/** A camera sending a picture: published and not muted (LiveKit draws again as that changes). */
export function cameraOf(participant: Participant | undefined): Track | undefined {
    const camera = participant?.getTrackPublication(Track.Source.Camera)
    return camera?.track && !camera.isMuted ? camera.track : undefined
}

/**
 * A camera's picture filling its tile: whole on the Stage's large tile (as a
 * room's zoomed tile: a phone's upright picture is not cut), covering the
 * small ones; one's own mirrored (C-20 `self`). The track is attached to the
 * <video> itself, as a room's tiles do (`voice/InRoom.tsx`).
 */
function Picture({ track, self, whole }: { track: Track; self: boolean; whole: boolean }) {
    const video = useRef<HTMLVideoElement>(null)
    useEffect(() => {
        const element = video.current
        if (!element) return
        track.attach(element)
        return () => {
            track.detach(element)
        }
    }, [track])
    return (
        <video
            ref={video}
            autoPlay
            muted
            playsInline
            aria-hidden='true'
            className='absolute inset-0 size-full'
            style={{ objectFit: whole ? 'contain' : 'cover', ...(self ? { transform: 'scaleX(-1)' } : {}) }}
        />
    )
}

export interface CallTileProps {
    person: SocialPerson
    /** "Bạn" for oneself, else their name. */
    name: string
    self?: boolean
    /** The camera's picture, if it sends one; else the avatar on `surface-2`. */
    picture?: Track
    /** Whether their mic is on; unknown (not in the call's room yet): no mic shown. */
    micOn?: boolean
    speaking?: boolean
    /** The avatar's size with the camera off: 120 on the large tile, 40 on one's own, 56 floating (C-48). */
    avatar: number
    /** The large tile's picture whole. */
    whole?: boolean
    style?: CSSProperties
    className?: string
    /** Away (reconnecting, D-255 7f): dimmed 50 %, never ringed. */
    away?: boolean
}

/** A person away, dimmed (09 DM-EDGE): inline, the social stylesheet keeps no class for it. */
export const AWAY: CSSProperties = { opacity: 0.5 }

/**
 * A person's tile in a call (C-48 on ParticipantTile `video`, C-20):
 * `rounded.button`, the picture, or their avatar in the middle of
 * `surface-2`; the name strip (28, `scrim`): the name (`label` 600, cut with
 * …) and the mic; speaking: a 2 `text-primary` rule around it, no blinking.
 * The same place either way, so a camera turned on or off moves nothing.
 */
export function CallTile({
    person,
    name,
    self = false,
    picture,
    micOn,
    speaking = false,
    avatar,
    whole = false,
    style,
    className,
    away = false
}: CallTileProps) {
    const { t } = useTranslation('social')
    return (
        <div
            className={cn('relative flex shrink-0 flex-col overflow-hidden rounded-button bg-surface-2', className)}
            style={away ? { ...style, ...AWAY } : style}
            data-away={away ? '' : undefined}
        >
            {picture ? (
                <Picture track={picture} self={self} whole={whole} />
            ) : (
                <span className='flex min-h-0 flex-1 items-center justify-center'>
                    <PersonAvatar
                        person={person}
                        mine={self}
                        className='shrink-0'
                        style={{ width: avatar, height: avatar }}
                        initialClassName={
                            avatar >= 120 ? 'text-title-1' : avatar >= 56 ? 'text-headline' : 'text-label'
                        }
                        iconClassName={avatar >= 120 ? 'size-12' : 'size-5'}
                    />
                </span>
            )}
            <span className='relative mt-auto flex h-7 shrink-0 items-center gap-1.5 bg-scrim px-2 text-label font-semibold text-text-primary'>
                <span className='min-w-0 flex-1 truncate' title={name}>
                    {name}
                </span>
                {micOn === undefined ? null : micOn ? (
                    <Mic className='size-3.5 shrink-0' aria-hidden='true' />
                ) : (
                    <MicOff className='size-3.5 shrink-0' role='img' aria-label={t('call.micMuted', { name })} />
                )}
                {speaking ? <span className='sr-only'>{t('call.speaking', { name })}</span> : null}
            </span>
            {/* Its colour and opacity inline: the social stylesheet keeps no class for them (Social CSS). */}
            <span
                aria-hidden='true'
                className='pointer-events-none absolute inset-0 rounded-button border-2 transition-opacity duration-micro'
                style={{ borderColor: 'rgb(var(--text-primary))', opacity: speaking ? 1 : 0 }}
            />
        </div>
    )
}

/** A tile of someone in the call's room: whether they speak, their mic, their camera (LiveKit). */
export function LiveTile({
    participant,
    ...props
}: Omit<CallTileProps, 'speaking' | 'micOn' | 'picture'> & {
    participant: Participant
}) {
    const speaking = useIsSpeaking(participant)
    return (
        <CallTile
            {...props}
            speaking={speaking && !props.away}
            micOn={participant.isMicrophoneEnabled}
            picture={cameraOf(participant)}
        />
    )
}
