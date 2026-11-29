import { useCallback, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import '@/i18n/social'
import { useVoiceStore } from '@/features/voice'
import { getApiErrorType } from '@/lib/api-error'
import { notifyMutationError } from '@/lib/query-client'
import { useOpenDm } from '../api/useDmActions'
import { socialKeys } from '../api/keys'
import { useStartCall } from '../api/useStartCall'
import { useCallStore } from '../call.store'
import { useLeaveForCall } from '../leave-for-call.store'
import { answerCall, placeCall, type CallPress } from '../lib/call-session'
import { dmWith } from '../lib/dm-list'
import { nameOf } from '../lib/friends-list'
import { dmPath, isDmPage } from '../lib/paths'
import type { Call, Dm } from '../types'

/**
 * Pressing Call or Answer, wherever it is (the DM's Header, ⋯ of a friend's
 * row, "Gọi lại", the incoming card): the call's page is the DM's
 * (09 S-CALL-01: no URL of its own), so it opens. Calling from a room asks
 * first, "Gọi cho {Tuấn}?" (`leave-room-confirm`, VC-02; answering asks
 * nothing: the card says the room is left). The mic blocked (D-36): calling,
 * to that DM with "Bật lại mic" open at its Header call button (D-255 7c);
 * answering, the card says it (`answer` returns the press, D-255 7f).
 * Otherwise refused, a Toast says why: the one line of CANNOT_MESSAGE_USER
 * (D-23), in a call already, or the usual failure.
 */
export function useCallPress() {
    const { t } = useTranslation('social')
    const navigate = useNavigate()
    const { pathname } = useLocation()
    // Where the press was made, read once it is answered: on the DM already, no second entry in the history.
    const here = useRef(pathname)
    useEffect(() => {
        here.current = pathname
    }, [pathname])
    const client = useQueryClient()
    /** To a DM's page, unless on it already ("Thu nhỏ" goes back to the page before it, 09 S-CALL-01). */
    const toDm = useCallback(
        (dmId: string) => {
            // flushSync: in the same commit as the call this tab now holds, so the page left never shows its dock or tile.
            if (!isDmPage(here.current, dmId)) void navigate(dmPath(dmId), { flushSync: true })
        },
        [navigate]
    )
    const { mutateAsync: openDm } = useOpenDm()
    const { mutateAsync: start } = useStartCall()

    const said = useCallback(
        (press: CallPress, error: unknown) => {
            if (press === 'cannot') toast.error(t('call.toasts.cannotCall'))
            else if (press === 'in-progress') toast(t('call.inCall'))
            else if (press === 'error') notifyMutationError(error)
        },
        [t]
    )

    const askLeave = useLeaveForCall((state) => state.ask)
    /** Calls the other one of a DM, its page opening; from a room, once "Rời phòng và gọi" is pressed. */
    const call = useCallback(
        /** `name`: whom, when the caller knows it better than my list of DMs (not read yet, a DM just opened). */
        async (dmId: string, video: boolean, name?: string) => {
            const place = async () => {
                // To its page as this tab holds it: the dock and the floating tile never show here meanwhile.
                const { press, error } = await placeCall(
                    video,
                    () => start({ dmId, video }),
                    () => toDm(dmId)
                )
                if (press === 'mic-blocked') {
                    toDm(dmId)
                    useCallStore.setState({ micHelp: { dmId, video } })
                } else if (press !== 'ok') said(press, error)
            }
            // In a room, and no call already (that one says so): asked first, the room left as the call starts.
            if (useVoiceStore.getState().call && !useCallStore.getState().current) {
                const dm = client.getQueryData<readonly Dm[]>(socialKeys.dms())?.find((one) => one.id === dmId)
                return askLeave({ name: name ?? (dm ? (nameOf(dm.user) ?? '') : ''), confirm: () => void place() })
            }
            await place()
        },
        [toDm, said, start, client, askLeave]
    )

    /** Calls a person (⋯ of a friend's row): their DM, opened first when my list does not hold it. */
    const callPerson = useCallback(
        async (userId: string, video: boolean) => {
            const held = dmWith(client.getQueryData<readonly Dm[]>(socialKeys.dms()), userId)
            if (held) return call(held.id, video, nameOf(held.user) ?? '')
            try {
                const dm = await openDm(userId)
                await call(dm.id, video, nameOf(dm.user) ?? '')
            } catch (error) {
                if (getApiErrorType(error) === 'CANNOT_MESSAGE_USER') toast.error(t('call.toasts.cannotCall'))
                else notifyMutationError(error)
            }
        },
        [client, call, openDm, t]
    )

    /** Answers a call ringing to me, the caller's DM opening (09 S-CALL-02 › Đi tới); `mic-blocked` is the card's to say. */
    const answer = useCallback(
        async (ringing: Call, video: boolean): Promise<CallPress> => {
            // To the caller's DM as this tab holds it, before the answer comes (no dock, no tile on this page meanwhile).
            let moved = false
            const { press, error } = await answerCall(ringing, video, () => {
                moved = !isDmPage(here.current, ringing.dmId)
                toDm(ringing.dmId)
            })
            // Not answered after all (refused, cancelled just now, no network): back to where it was pressed.
            if (moved && useCallStore.getState().current?.call.id !== ringing.id) void navigate(-1)
            if (press !== 'ok' && press !== 'mic-blocked') said(press, error)
            return press
        },
        [toDm, said, navigate]
    )

    return { call, callPerson, answer }
}
