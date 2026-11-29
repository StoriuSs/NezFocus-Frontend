import { useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { RoomContext, useParticipants } from '@livekit/components-react'
import { Move, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import '@/i18n/social'
import { IconButton } from '@/components/ui/icon-button'
import { WithTooltip } from '@/components/ui/tooltip'
import { LIST_SHOWS, useMediaQuery } from '@/hooks/useMediaQuery'
import { useToastArea, useToastFloat, type ToastEdges } from '@/hooks/useToastArea'
import { otherAway, useCallStore, type TabCall } from '../../call.store'
import {
    contentBox,
    keepCorner,
    MINI_TILE,
    nearestCorner,
    nextCorner,
    readCorner,
    tileSpot,
    type Corner
} from '../../lib/call-layout'
import { nameOf } from '../../lib/friends-list'
import { dmPath } from '../../lib/paths'
import { CallTile, LiveTile } from './CallTile'

/** Moved this far, a press is a drag, not a click. */
const DRAG_FROM = 4
/** The corner buttons (C-48): 28 `scrim`, as a room tile's zoom mark (C-20); the size inline (Social CSS). */
const CONTROL = 'bg-scrim text-text-primary [&_svg]:size-3.5'
const CONTROL_SIZE = { width: 28, height: 28 }
/** Gliding to its corner: `short`, eased out; none with less motion asked for (DESIGN.md › Motion). */
const GLIDE = 'left 200ms ease-out, top 200ms ease-out'

/**
 * The floating tile of a call minimised (C-48 › Ô nổi, 09 R17): the other
 * one, 240 × 135, `rounded.button`, the floating shadow; their camera's
 * picture, or their avatar 56 on `surface-2`; the name strip with their name
 * and mic, no clock (the dock counts the seconds); a 2 `text-primary` rule
 * while they speak.
 *
 * At the bottom right of the content area at first, 16 in, above the
 * Composer; dragged (`grab` / `grabbing`), it snaps to the nearest of the
 * area's four corners as it is let go, and the corner is remembered for the
 * calls after (D-255 4d). On hover or focus, at its top right: "Đổi góc"
 * (the next corner clockwise, a way without dragging: WCAG 2.5.7) · ✕ "Ẩn
 * ô" (hidden until the call is over; the dock stays). Pressed (a click,
 * Enter): the call's page. Toasts keep 16 above it while it sits in a bottom
 * corner on their side; it does not move for them.
 */
export default function CallMiniTile({ tab }: { tab: TabCall }) {
    const { t } = useTranslation('social')
    const navigate = useNavigate()
    const room = useCallStore((state) => state.room)
    const away = useCallStore(otherAway)
    const { call } = tab
    const name = nameOf(call.user) ?? ''
    const edges = useToastArea(useShallow((state) => state))
    // A page says where its content is; none (one still loading): the last one's, not the window's corner.
    // The bar at the bottom (the Composer, the dock strip) is read as it is now.
    const content = {
        contentLeft: edges.contentLeft,
        headerBottom: edges.headerBottom,
        contentRight: edges.contentRight,
        contentBottom: edges.contentBottom
    }
    const [kept, setKept] = useState(content)
    if (content.contentRight !== null && !sameContent(kept, content)) setKept(content)
    const area = contentBox(content.contentRight === null ? { ...edges, ...kept } : edges, {
        width: window.innerWidth,
        height: window.innerHeight
    })
    const wide = useMediaQuery(LIST_SHOWS)
    const still = useMediaQuery('(prefers-reduced-motion: reduce)')
    // A touch screen has no hover: the corner buttons always show, never tapped unseen.
    const touch = useMediaQuery('(hover: none)')
    const [corner, setCorner] = useState<Corner>(readCorner)
    const spot = tileSpot(corner, area)
    // Where it is while dragged; null: at its corner.
    const [dragged, setDragged] = useState<{ left: number; top: number } | null>(null)
    const press = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
    // The press that just ended was a drag: the click it ends with does not open the call.
    const dragEnded = useRef(false)

    // Toasts sit at the bottom right (in the middle below 1024): above the tile when it is there.
    const bottom = corner.startsWith('bottom')
    useToastFloat(bottom && (corner === 'bottom-right' || !wide) ? spot.top : null)

    const moveTo = (next: Corner) => {
        setCorner(next)
        keepCorner(next)
    }
    const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
        dragEnded.current = false
        if (event.button !== 0 || (event.target as Element).closest('[data-tile-control]')) return
        press.current = { x: event.clientX, y: event.clientY, left: spot.left, top: spot.top, moved: false }
        // Held by the tile's button from the press on: a quick move leaving the tile still drags it, letting go
        // anywhere still ends it, and a click stays the button's (pressed and let go on it).
        ;(event.target as Element).setPointerCapture?.(event.pointerId)
    }
    const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
        const start = press.current
        if (!start) return
        // Let go outside the tile before it moved far enough to be held: no longer pressed.
        if ((event.buttons & 1) === 0) {
            press.current = null
            return
        }
        const dx = event.clientX - start.x
        const dy = event.clientY - start.y
        if (!start.moved && Math.hypot(dx, dy) < DRAG_FROM) return
        start.moved = true
        setDragged({ left: start.left + dx, top: start.top + dy })
    }
    const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
        const start = press.current
        press.current = null
        if (!start?.moved) return
        dragEnded.current = true
        // Where it was let go, from this event: a quick flick may end before the last move was drawn.
        const left = start.left + event.clientX - start.x
        const top = start.top + event.clientY - start.y
        moveTo(nearestCorner({ x: left + MINI_TILE.width / 2, y: top + MINI_TILE.height / 2 }, area))
        setDragged(null)
    }
    const onPointerCancel = () => {
        press.current = null
        setDragged(null)
    }
    // A drag's own click (held, browsers send it to the tile, some to the button) does not open it;
    // the flag goes with the next press, and Enter (no pointer: `detail` 0) always opens it.
    const open = (event: MouseEvent) => {
        if (event.detail !== 0 && dragEnded.current) return
        void navigate(dmPath(call.dmId))
    }
    // Hidden with the focus on its ✕: the focus to the dock's words, which open the call too.
    const hide = () => {
        useCallStore.setState({ tileHidden: true })
        document.querySelector<HTMLElement>('[data-call-dock-open]')?.focus()
    }

    const place = dragged ?? spot
    return (
        <div
            role='region'
            aria-label={t('call.region', { name })}
            className='group fixed rounded-button shadow-float'
            style={{
                zIndex: 30,
                left: place.left,
                top: place.top,
                ...MINI_TILE,
                cursor: dragged ? 'grabbing' : 'grab',
                touchAction: 'none',
                transition: dragged || still ? 'none' : GLIDE
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
        >
            {room ? (
                <RoomContext.Provider value={room}>
                    <LiveOther tab={tab} name={name} away={away} />
                </RoomContext.Provider>
            ) : (
                <CallTile person={call.user} name={name} avatar={56} className='size-full' away={away} />
            )}
            <button
                type='button'
                aria-label={t('call.dock.open', { name })}
                onClick={open}
                className='absolute inset-0 rounded-button focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
                style={{ cursor: 'inherit' }}
            />
            <div
                data-tile-control
                className='absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity duration-micro group-focus-within:opacity-100 group-hover:opacity-100'
                style={touch ? { opacity: 1 } : undefined}
            >
                <WithTooltip label={t('call.tile.move')}>
                    <IconButton
                        label={t('call.tile.move')}
                        className={CONTROL}
                        style={CONTROL_SIZE}
                        onClick={() => moveTo(nextCorner(corner))}
                    >
                        <Move />
                    </IconButton>
                </WithTooltip>
                <WithTooltip label={t('call.tile.hide')}>
                    <IconButton label={t('call.tile.hide')} className={CONTROL} style={CONTROL_SIZE} onClick={hide}>
                        <X />
                    </IconButton>
                </WithTooltip>
            </div>
        </div>
    )
}

type Content = Pick<ToastEdges, 'contentLeft' | 'headerBottom' | 'contentRight' | 'contentBottom'>
const sameContent = (a: Content, b: Content) =>
    a.contentLeft === b.contentLeft &&
    a.headerBottom === b.headerBottom &&
    a.contentRight === b.contentRight &&
    a.contentBottom === b.contentBottom

/** The other one in the call's room: their picture or avatar, their mic, whether they speak. */
function LiveOther({ tab, name, away }: { tab: TabCall; name: string; away: boolean }) {
    const other = useParticipants().find((one) => !one.isLocal)
    if (!other) return <CallTile person={tab.call.user} name={name} avatar={56} className='size-full' away={away} />
    return (
        <LiveTile
            participant={other}
            person={tab.call.user}
            name={name}
            avatar={56}
            className='size-full'
            away={away}
        />
    )
}
