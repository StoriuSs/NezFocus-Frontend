import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation'
import {
    createReport,
    fetchOpenReportTargets,
    fetchReportCounts,
    fetchReportRecipients,
    fetchResolvedReportTargets,
    resolveReportTarget
} from './reports.api'
import type { PageSize } from './roles.api'
import { serverKeys } from './keys'
import { recount, reload } from './useModeration'
import { can } from '../lib/permissions'
import type { CreateReportRequest, ReportAbout, ReportAction, Server } from '../types'

/**
 * Whether anyone in the server would see a report on this message or
 * profile (R20, D-113): the dialog shows its form meanwhile, and says so
 * (`no-recipient`) when no one would. Read each time the dialog opens: who
 * receives them changes with roles. Not retried: a failure leaves the form,
 * and sending tells again.
 */
export function useReportRecipients(about: ReportAbout) {
    return useQuery({
        queryKey: serverKeys.reportRecipients(about),
        queryFn: () => fetchReportRecipients(about),
        staleTime: 0,
        gcTime: 0,
        retry: false
    })
}

/**
 * Sends a report (11 S-MOD-05): one key per "Gửi báo cáo", so a retry after
 * a lost answer is the same report. The dialog says what went wrong itself.
 * Sent, the counts are read again (one may receive one's own server's
 * reports too).
 */
export function useCreateReport() {
    const queryClient = useQueryClient()
    return useIdempotentMutation({
        mutationFn: (report: CreateReportRequest, idempotencyKey) => createReport(report, idempotencyKey),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: serverKeys.reportCounts() }),
        meta: { errorToast: false }
    })
}

/**
 * How many targets one sees waiting in a server (R3: the chip at the head of
 * its channels, the Badges of "Cài đặt server", "Báo cáo" and "Đang chờ"):
 * one read for all of one's servers, only for one who receives a server's
 * reports (MANAGE_MESSAGES); read again on `report.changed` (liveServers).
 */
export function useReportCount(server: Pick<Server, 'id' | 'permissions'> | undefined): number {
    const receives = !!server && can(server.permissions, 'MANAGE_MESSAGES')
    const counts = useQuery({ queryKey: serverKeys.reportCounts(), queryFn: fetchReportCounts, enabled: receives })
    if (!receives) return 0
    return counts.data?.find((count) => count.serverId === server.id)?.open ?? 0
}

/** "Đang chờ" (S-SET-08, R22): 20 at a time, oldest first, the next 20 after the last one shown. */
export function useOpenReports(serverId: string) {
    return useInfiniteQuery({
        queryKey: serverKeys.openReports(serverId),
        queryFn: ({ pageParam }) => fetchOpenReportTargets(serverId, pageParam),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last) => (last.hasMore ? last.items[last.items.length - 1]?.id : undefined),
        staleTime: 0
    })
}

/** "Đã xử lý" (S-SET-08): by page (C-40), the last handled first; the page shown stays while the next loads. */
export function useResolvedReports(serverId: string, page: number, limit: PageSize, enabled = true) {
    return useQuery({
        queryKey: serverKeys.resolvedReports(serverId, page, limit),
        queryFn: () => fetchResolvedReportTargets(serverId, page, limit),
        placeholderData: keepPreviousData,
        staleTime: 0,
        enabled
    })
}

/**
 * Handles a target (S-SET-08): ignore it, or delete the message and / or do
 * one thing to the person (R14). One key per intent. Done, both tabs and
 * the counts are read again; done to the person, what a moderation reads
 * again too (members, roles, bans; a kick or a ban the servers list too, as
 * useModeration). The card says what went wrong itself.
 */
export function useResolveReport(serverId: string) {
    const queryClient = useQueryClient()
    return useIdempotentMutation({
        mutationFn: (
            { targetId, actions, reason }: { targetId: string; actions: ReportAction[]; reason: string | null },
            idempotencyKey
        ) => resolveReportTarget(targetId, actions, reason, idempotencyKey),
        onSettled: () => {
            void queryClient.invalidateQueries({ queryKey: serverKeys.reportCounts() })
            void queryClient.invalidateQueries({ queryKey: serverKeys.reports(serverId) })
        },
        onSuccess: (_done, { actions }) => {
            const person = actions.find((action) => action.type !== 'delete_message' && action.type !== 'ignore')
            if (!person) return
            if (person.type === 'kick' || person.type === 'ban') recount(queryClient)
            void reload(queryClient, serverId)
        },
        meta: { errorToast: false }
    })
}
