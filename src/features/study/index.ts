import { lazy } from 'react'
import type { CycleFields as CycleFieldsComponent } from './components/CycleFields'

/**
 * What the app uses of study (M5): the sessions of study rooms (07), Solo
 * (08 S-STUDY-02) and the stats (08 S-STUDY-03).
 *
 * A room's session is the servers feature's data, on its room in GET
 * /servers: the servers feature keeps it there from what this feature hears
 * and the answers to its commands (`listenForSessions`, a port, D-231 L5-b),
 * and voice hands it in with the room. Imports go one way: `users, realtime
 * ← study ← voice ← servers`, and `study ← social` (someone's activity line
 * counts a phase's minutes with `useListClock`, D-252).
 *
 * The parts of a room's page (the ring, the controls, the dialogs, their
 * words) are one lazy chunk, `StudyStage`, which only a joined study room
 * fetches; the rest here is light: the cycle rules the room settings use,
 * the phase rules, the port, the store, the clocks of a phase. The phase as
 * the channel list and the dock show it is the shell's (`PhaseTag`, in the
 * main stylesheet's files: this feature's classes load with the room's page).
 */
export const StudyStage = lazy(() => import('./components/StudyStage'))
export type { ControlProps } from './components/StudyStage'
/** A study room's ring on its preview page (07 S-ROOM-01 `session-running`, `idle`), lazy as the stage. */
export const PreviewRing = lazy(() => import('./components/PreviewRing'))
/** The tab's title, the phase sound and the streak toast of the session one is in (07 S-ROOM-05), mounted by the shell. */
export const SessionCues = lazy(() => import('./components/SessionCues'))
/**
 * The floating window (C-33, STUDY-11): [⧉] on the docks and Headers; its face, lazy, drawn by the
 * servers feature for a room (`PipRoom`) and by `SoloPip` for one's Solo, which the AppShell mounts.
 */
export { PipButton } from './components/pip/PipButton'
export const PipFace = lazy(() => import('./components/pip/PipFace'))
export type { PipPerson, PipRoom } from './components/pip/PipFace'
/** A room opened from a Study page row as its session ended: "Phiên học vừa kết thúc lúc …" (08 `room-ended-on-join`). */
export const EndedOnArrival = lazy(() => import('./components/EndedOnArrival'))
/** The Solo page's stage (08 S-STUDY-02), lazy as a room's; its round controls handed in. */
export const SoloStage = lazy(() => import('./components/SoloStage'))
/**
 * The Study page's Solo block and its streak and week (08 S-STUDY-01, C-45),
 * lazy with their words and classes; the page shows them inside a Suspense.
 */
export const SoloCard = lazy(() => import('./components/SoloCard'))
export const StudyStats = lazy(() => import('./components/StudyStats'))
/**
 * The Stats page (08 S-STUDY-03): its body and its period picker, lazy with
 * their words and classes; the period is the URL's (`useStatsPeriod`, light).
 */
export const StatsBody = lazy(() => import('./components/stats/StatsBody'))
export const PeriodPicker = lazy(() => import('./components/stats/PeriodPicker'))
export { useStatsPeriod } from './hooks/useStatsPeriod'
export { STATS_PATH } from './lib/periods'
/**
 * One's Solo on every page (D-234): its cues and end toasts (`SoloWatch`,
 * mounted once by the AppShell), its dock under a room's (`SoloDockSlot`),
 * both light, their parts lazy; the question before a room's session ends it
 * (`useSoloYield`, the AppShell's dialog).
 */
export { SoloWatch } from './components/SoloWatch'
export { SoloDockSlot } from './components/SoloDockSlot'
export { SOLO_PATH, useSoloSession } from './api/useSoloSession'
export { useSoloYield } from './solo-yield.store'
export { useListClock } from './hooks/useListClock'
export { useSessionClock } from './hooks/useSessionClock'
export { phaseName, sessionLineText } from './lib/phase-words'
export * from './lib/study-cycle'
export { clockText, isLater, minutesLeft, remainingMs, roomSessionOf, roundOf, type PhaseState } from './lib/phases'
export { listenForSessions, type SessionSink } from './api/liveSessions'
export { useEndedHere } from './hooks/useEndedHere'
/** Leaving as the Host asks first ("Rời phòng?", D-44, D-50, D-77); the dialog is the AppShell's, lazy. */
export { asksBeforeLeaving } from './lib/host-leave'
export { useHostLeave, type HostLeaveKind } from './host-leave.store'
/** One's seconds in a room's session as one's place closed (`focus_session.left`, D-233). */
export { hearSessionLeft } from './study.store'
/**
 * Before a call takes one out of a room (social, D-255 7b): one's minutes in
 * its session so far, and who would control it next if one is its Host.
 */
export { useSessionMinutes } from './hooks/useSessionMinutes'
export { useNextHost } from './api/useNextHost'
export type {
    AnySession,
    FocusSession,
    RoomSession,
    SessionNews,
    SessionPhase,
    SessionSummary,
    StudyRoomView,
    StudyToday
} from './types'
/**
 * A room's settings' cycle (S-SET-06), the same fields as the start and cycle
 * dialogs': lazy with its words, so they stay out of the shell's chunks;
 * shown inside a Suspense. Typed as the component (lazy() drops its generics).
 */
export const CycleFields = lazy(() =>
    import('./components/CycleFields').then((module) => ({ default: module.CycleFields }))
) as unknown as typeof CycleFieldsComponent
