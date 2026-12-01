import { cn } from '@/lib/utils'
import type { SessionPhase } from '../types'

/** The mini ring (C-18 `mini`, D-58): 72, no seats, no number. */
const SIZE = 72
const CENTER = SIZE / 2
/** 7% of the diameter, as the big ring's stroke is of its radius: 5. */
const STROKE = 5
const RADIUS = (SIZE - STROKE) / 2
/** A short break's dashes on the mini ring: 15, each 16° with an 8° gap (C-18 `mini`, master `RRM dashes`). */
const DASHES = 15
const DASH_DEGREES = 16
/** A long break's two thin rings (master `RRM double`): 72 at about 2, 62 at about 2.5. */
const DOUBLE = [
    { radius: 36 - 1, width: 2 },
    { radius: 31 - 1.25, width: 2.5 }
]

const STROKE_COLOR: Record<SessionPhase, string> = {
    focus: 'stroke-phase-focus',
    short_break: 'stroke-phase-short',
    long_break: 'stroke-phase-long'
}

function point(degrees: number, radius: number): string {
    const angle = (degrees * Math.PI) / 180
    return `${(CENTER + radius * Math.sin(angle)).toFixed(2)} ${(CENTER - radius * Math.cos(angle)).toFixed(2)}`
}

function Arc({
    from,
    to,
    radius,
    width,
    className
}: {
    from: number
    to: number
    radius: number
    width: number
    className: string
}) {
    if (to - from <= 0) return null
    if (to - from >= 359.99)
        return <circle cx={CENTER} cy={CENTER} r={radius} fill='none' strokeWidth={width} className={className} />
    const large = to - from > 180 ? 1 : 0
    return (
        <path
            d={`M ${point(from, radius)} A ${radius} ${radius} 0 ${large} 1 ${point(to, radius)}`}
            fill='none'
            strokeWidth={width}
            className={className}
        />
    )
}

/**
 * The floating window's ring (C-18 `mini`, C-33): the track and the phase's
 * arc only, by the big ring's rules (focus the time left running down
 * clockwise from 12 o'clock; a short break filling up in dashes, a long one
 * as two thin rings). No phase (a Solo waiting): the track alone. A picture:
 * the phase and its time are said in words beside it.
 */
export function MiniRing({ phase, gone, className }: { phase?: SessionPhase; gone: number; className?: string }) {
    const sweep = Math.min(1, Math.max(0, gone)) * 360
    const color = phase ? STROKE_COLOR[phase] : ''
    return (
        <svg
            aria-hidden='true'
            width={SIZE}
            height={SIZE}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className={cn('shrink-0', className)}
        >
            {phase === 'long_break' ? (
                DOUBLE.map((ring) => (
                    <g key={ring.radius}>
                        <Arc from={0} to={360} radius={ring.radius} width={ring.width} className='stroke-border' />
                        <Arc from={0} to={sweep} radius={ring.radius} width={ring.width} className={color} />
                    </g>
                ))
            ) : (
                <>
                    <Arc from={0} to={360} radius={RADIUS} width={STROKE} className='stroke-border' />
                    {phase === 'focus' ? (
                        <Arc from={sweep} to={360} radius={RADIUS} width={STROKE} className={color} />
                    ) : null}
                    {phase === 'short_break'
                        ? Array.from({ length: Math.floor((sweep / 360) * DASHES) }, (_, index) => (
                              <Arc
                                  key={index}
                                  from={(index * 360) / DASHES}
                                  to={(index * 360) / DASHES + DASH_DEGREES}
                                  radius={RADIUS}
                                  width={STROKE}
                                  className={color}
                              />
                          ))
                        : null}
                </>
            )}
        </svg>
    )
}
