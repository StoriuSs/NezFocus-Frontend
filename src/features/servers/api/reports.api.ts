import api from '@/lib/api'
import type { ApiEnvelope } from '@/lib/api-types'
import type { CreateReportRequest, ReportAbout, ReportAction, ReportCount, ReportTargetPage } from '../types'
import type { PageSize } from './roles.api'

/*
 * Reports (REQ-SAFE-01, D-112 → D-114, D-264): sending one (11 S-MOD-05),
 * and a server's Reports page (04 S-SET-08) for those who receive them.
 */

/** GET /reports/recipients: whether anyone would see the report at all (R20, D-113). */
export async function fetchReportRecipients(about: ReportAbout): Promise<boolean> {
    const response = await api.get<ApiEnvelope<{ hasRecipient: boolean }>>('/reports/recipients', { params: about })
    return response.data.data.hasRecipient
}

/** POST /reports: the same report again while the first waits is taken as sent, and not counted (R9). */
export async function createReport(report: CreateReportRequest, idempotencyKey: string): Promise<void> {
    await api.post('/reports', report, { headers: { 'Idempotency-Key': idempotencyKey } })
}

/** GET /servers/{id}/report-targets?status=open: 20 at a time, oldest first, after the last one shown (R22). */
export async function fetchOpenReportTargets(serverId: string, after: string | undefined): Promise<ReportTargetPage> {
    const response = await api.get<ApiEnvelope<ReportTargetPage>>(`/servers/${serverId}/report-targets`, {
        params: { status: 'open', after }
    })
    return response.data.data
}

/** GET /servers/{id}/report-targets?status=resolved: by page, the last handled first (C-40). */
export async function fetchResolvedReportTargets(
    serverId: string,
    page: number,
    limit: PageSize
): Promise<ReportTargetPage> {
    const response = await api.get<ApiEnvelope<ReportTargetPage>>(`/servers/${serverId}/report-targets`, {
        params: { status: 'resolved', page, limit }
    })
    return response.data.data
}

/**
 * POST /report-targets/{id}/resolve: ignore it, or delete the message and / or
 * do one thing to the person, with the reason they see (R14).
 */
export async function resolveReportTarget(
    targetId: string,
    actions: ReportAction[],
    reason: string | null,
    idempotencyKey: string
): Promise<void> {
    await api.post(
        `/report-targets/${targetId}/resolve`,
        { actions, ...(reason ? { reason } : {}) },
        { headers: { 'Idempotency-Key': idempotencyKey } }
    )
}

/** GET /me/report-counts: the servers where one sees targets waiting, and how many (R3). */
export async function fetchReportCounts(): Promise<ReportCount[]> {
    const response = await api.get<ApiEnvelope<{ items: ReportCount[] }>>('/me/report-counts')
    return response.data.data.items
}
