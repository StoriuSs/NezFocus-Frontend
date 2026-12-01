import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import i18n from '@/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useAuthStore } from '@/features/auth'
import { expectNoA11yViolations } from '@/test/a11y'
import { apiError, queryWrapper } from '@/test/helpers'
import type { ReportAction, ReportCount, ReportTarget, ReportTargetPage, Server, ServerMember } from '../types'

const serversApi = { fetchServers: vi.fn() }
vi.mock('@/features/servers/api/servers.api', () => serversApi)
const rolesApi = { fetchMember: vi.fn<(serverId: string, userId: string) => Promise<ServerMember>>() }
vi.mock('@/features/servers/api/roles.api', () => rolesApi)
const reportsApi = {
    fetchOpenReportTargets: vi.fn<(serverId: string, after?: string) => Promise<ReportTargetPage>>(),
    fetchResolvedReportTargets: vi.fn<(serverId: string, page: number, limit: number) => Promise<ReportTargetPage>>(),
    resolveReportTarget:
        vi.fn<(targetId: string, actions: ReportAction[], reason: string | null, key: string) => Promise<void>>(),
    fetchReportCounts: vi.fn<() => Promise<ReportCount[]>>()
}
vi.mock('@/features/servers/api/reports.api', () => reportsApi)

const { default: ServerSettingsPage } = await import('../pages/ServerSettingsPage')

const bits = (...positions: number[]) => String(positions.reduce((all, bit) => all | (1n << BigInt(bit)), 0n))
const KICK = 4
const MODERATE = 6
const VIEW = 8
const MANAGE_MESSAGES = 14

/** Bình, Trưởng nhóm (04 S-SET-08, world B): manages messages, kicks and times out; no bans. */
const binh: Server = {
    id: 'ot',
    name: 'Ôn thi Giải tích 2',
    iconUrl: null,
    isOwner: false,
    memberCount: 13,
    permissions: bits(KICK, MODERATE, VIEW, MANAGE_MESSAGES),
    topRolePosition: 2,
    roleIds: ['lead'],
    roles: [{ id: 'lead', name: 'Trưởng nhóm', position: 2, administrator: false }],
    timeoutUntil: null,
    welcomeChannelId: null,
    categories: [],
    channels: [
        {
            id: 'hoi-dap',
            name: 'hoi-dap',
            type: 'text',
            categoryId: null,
            position: 0,
            isPrivate: false
        } as Server['channels'][number]
    ]
}

const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString()

/** Khánh's message of 20:05, reported twice (pending). */
const KHANH: ReportTarget = {
    id: 'target-khanh',
    kind: 'message',
    status: 'open',
    channelId: 'hoi-dap',
    messageId: 'm-2005',
    person: { id: 'khanh', username: 'khanh', displayName: 'Khánh', avatarUrl: null },
    bio: null,
    message: {
        content: 'Bán đề thi giữa kỳ có đáp án 50k, ai cần inbox mình',
        mentionUsers: [],
        files: [],
        editedAt: null,
        createdAt: at(90)
    },
    reports: [
        { id: 'r1', reason: 'cheating', description: null, createdAt: at(88) },
        { id: 'r2', reason: 'scam', description: 'Đòi chuyển khoản trước, đề không phải đề thật.', createdAt: at(20) }
    ],
    resolution: null,
    now: { message: 'present', member: 'present', timeoutUntil: null, profileChanged: false, displayName: 'Khánh' },
    act: { timeout: true, kick: true, ban: false },
    createdAt: at(88)
}
/** Lan's profile, reported once. */
const LAN: ReportTarget = {
    ...KHANH,
    id: 'target-lan',
    kind: 'profile',
    channelId: null,
    messageId: null,
    message: null,
    person: { id: 'lan', username: 'lan.vu', displayName: 'Lan', avatarUrl: null },
    bio: 'Nhận làm hộ bài tập lớn, đồ án giá sinh viên. Ib zalo.',
    reports: [{ id: 'r3', reason: 'spam', description: null, createdAt: at(40) }],
    now: { message: null, member: 'present', timeoutUntil: null, profileChanged: false, displayName: 'Lan' },
    createdAt: at(40)
}
/** Phong's message, handled by Bình yesterday (handled). */
const PHONG: ReportTarget = {
    ...KHANH,
    id: 'target-phong',
    status: 'actioned',
    person: { id: 'phong', username: 'phong', displayName: 'Phong', avatarUrl: null },
    message: { ...KHANH.message!, content: 'Link tải trọn bộ đề có đáp án' },
    reports: [{ id: 'r4', reason: 'spam', description: null, createdAt: at(60 * 30) }],
    resolution: {
        by: { id: 'binh', username: 'binh', displayName: 'Bình', avatarUrl: null },
        via: 'report',
        at: '2026-10-18T09:30:00Z',
        actions: [{ type: 'delete_message' }, { type: 'timeout', seconds: 3600 }]
    },
    now: { ...KHANH.now, message: 'deleted' }
}

const openPage = (items: ReportTarget[]): ReportTargetPage => ({ items, hasMore: false, total: null })

function renderPage(path = '/servers/ot/settings/reports?tab=open') {
    useAuthStore.setState({ user: { id: 'binh' } as never })
    serversApi.fetchServers.mockResolvedValue([binh])
    const router = createMemoryRouter(
        [{ path: '/servers/:serverId/settings/:section?', element: <ServerSettingsPage /> }],
        { initialEntries: [path] }
    )
    const view = render(
        <TooltipProvider>
            <RouterProvider router={router} />
            <Toaster />
        </TooltipProvider>,
        { wrapper: queryWrapper() }
    )
    return { router, ...view }
}

const card = async (name: RegExp) => screen.findByRole('article', { name })

beforeEach(async () => {
    await i18n.changeLanguage('vi')
    vi.clearAllMocks()
    reportsApi.fetchOpenReportTargets.mockResolvedValue(openPage([KHANH, LAN]))
    reportsApi.fetchResolvedReportTargets.mockResolvedValue({ items: [PHONG], hasMore: false, total: 1 })
    reportsApi.fetchReportCounts.mockResolvedValue([{ serverId: 'ot', open: 2 }])
    reportsApi.resolveReportTarget.mockResolvedValue()
    rolesApi.fetchMember.mockImplementation(async (_serverId, userId) => ({
        userId,
        username: userId,
        displayName: userId === 'tuan' ? 'Tuấn' : 'Khánh',
        avatarUrl: null,
        isOwner: false,
        roleIds: [],
        joinedAt: '2026-10-03T03:00:00Z',
        timeoutUntil: null,
        timeoutReason: null,
        status: 'offline',
        activity: null
    }))
})

describe('The Reports page (04 S-SET-08)', () => {
    it('shows each target as an open card, its reports without who sent them (pending)', async () => {
        const { container } = renderPage()
        const khanh = await card(/Báo cáo về tin nhắn của Khánh, 2 báo cáo/)
        expect(within(khanh).getByText('Tin nhắn của Khánh · #hoi-dap')).toBeInTheDocument()
        expect(within(khanh).getByText(/^2 báo cáo · từ /)).toBeInTheDocument()
        expect(within(khanh).getByText('Bán đề thi giữa kỳ có đáp án 50k, ai cần inbox mình')).toBeInTheDocument()
        expect(within(khanh).getByText('Gian lận học tập')).toBeInTheDocument()
        expect(within(khanh).getByText('Không có mô tả')).toBeInTheDocument()
        expect(within(khanh).getByText('“Đòi chuyển khoản trước, đề không phải đề thật.”')).toBeInTheDocument()
        expect(within(khanh).getByRole('link', { name: 'Mở trong kênh' })).toHaveAttribute(
            'href',
            '/channels/ot/hoi-dap/m-2005'
        )
        for (const name of ['Bỏ qua', 'Xóa tin nhắn', 'Xử lý Khánh'])
            expect(within(khanh).getByRole('button', { name })).toBeInTheDocument()

        const lan = await card(/Báo cáo về hồ sơ của Lan, 1 báo cáo/)
        expect(within(lan).getByText('Hồ sơ của Lan')).toBeInTheDocument()
        expect(within(lan).getByText('Nhận làm hộ bài tập lớn, đồ án giá sinh viên. Ib zalo.')).toBeInTheDocument()
        // A profile: no "Mở trong kênh", no "Xóa tin nhắn".
        expect(within(lan).queryByRole('link', { name: 'Mở trong kênh' })).not.toBeInTheDocument()
        expect(within(lan).queryByRole('button', { name: 'Xóa tin nhắn' })).not.toBeInTheDocument()
        // The tab says how many wait.
        expect(await screen.findByRole('tab', { name: /Đang chờ/ })).toHaveTextContent('2')
        await expectNoA11yViolations(container)
    })

    it('ignores a target at once: it leaves with a Toast that opens Đã xử lý', async () => {
        const user = userEvent.setup()
        renderPage()
        const lan = await card(/hồ sơ của Lan/)
        reportsApi.fetchOpenReportTargets.mockResolvedValue(openPage([KHANH]))
        await user.click(within(lan).getByRole('button', { name: 'Bỏ qua' }))
        await waitFor(() =>
            expect(reportsApi.resolveReportTarget).toHaveBeenCalledWith(
                'target-lan',
                [{ type: 'ignore' }],
                null,
                expect.any(String)
            )
        )
        await waitFor(() => expect(screen.queryByRole('article', { name: /hồ sơ của Lan/ })).not.toBeInTheDocument())
        expect(await screen.findByText('Đã bỏ qua báo cáo')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Xem' }))
        expect(await screen.findByText('Tin nhắn của Phong · #hoi-dap')).toBeInTheDocument()
    })

    it('leaves a card handled by someone else in place, faded, saying who did what (handled-by-other, R13)', async () => {
        const user = userEvent.setup()
        reportsApi.resolveReportTarget.mockRejectedValue(
            apiError(409, 'REPORT_ALREADY_RESOLVED', {
                data: {
                    resolvedById: 'tuan',
                    resolvedAt: new Date().toISOString(),
                    via: 'report',
                    actions: [{ type: 'delete_message' }]
                }
            })
        )
        renderPage()
        const khanh = await card(/tin nhắn của Khánh/)
        await user.click(within(khanh).getByRole('button', { name: 'Bỏ qua' }))
        expect(await within(khanh).findByText(/^Tuấn đã xóa tin · /)).toBeInTheDocument()
        expect(khanh).toHaveClass('opacity-50')
        expect(within(khanh).queryByRole('button', { name: 'Bỏ qua' })).not.toBeInTheDocument()
    })

    it('keeps a card gone on a read again in place, saying who handled it, until the tab changes (R13)', async () => {
        const user = userEvent.setup()
        // Đã xử lý seen first: its first page, without Lan, is in the cache (rà L6b 1).
        renderPage('/servers/ot/settings/reports?tab=resolved')
        await screen.findByRole('button', { name: /Tin nhắn của Phong/ })
        await user.click(screen.getByRole('tab', { name: /Đang chờ/ }))
        const khanh = await card(/tin nhắn của Khánh/)
        // Tuấn ignored Lan's meanwhile: the list read again after one's own handling no longer has it.
        reportsApi.fetchOpenReportTargets.mockResolvedValue(openPage([]))
        reportsApi.fetchResolvedReportTargets.mockResolvedValue({
            items: [
                {
                    ...LAN,
                    status: 'dismissed',
                    resolution: {
                        by: { id: 'tuan', username: 'tuan', displayName: 'Tuấn', avatarUrl: null },
                        via: 'report',
                        at: new Date().toISOString(),
                        actions: [{ type: 'ignore' }]
                    }
                }
            ],
            hasMore: false,
            total: 1
        })
        await user.click(within(khanh).getByRole('button', { name: 'Bỏ qua' }))
        const lan = await card(/hồ sơ của Lan/)
        expect(await within(lan).findByText(/^Tuấn đã bỏ qua · /)).toBeInTheDocument()
        expect(lan).toHaveClass('opacity-50')
        expect(screen.queryByRole('article', { name: /tin nhắn của Khánh/ })).not.toBeInTheDocument()
        await user.click(screen.getByRole('tab', { name: /Đã xử lý/ }))
        await user.click(screen.getByRole('tab', { name: /Đang chờ/ }))
        expect(await screen.findByText('Không có báo cáo nào đang chờ')).toBeInTheDocument()
    })

    it('times Khánh out from the card with the message deleted too (act-on-user, act-dialog, R14)', async () => {
        const user = userEvent.setup()
        renderPage()
        const khanh = await card(/tin nhắn của Khánh/)
        await user.click(within(khanh).getByRole('button', { name: 'Xử lý Khánh' }))
        // Only what Bình may do: no ban.
        const items = (await screen.findAllByRole('menuitem')).map((item) => item.textContent)
        expect(items).toEqual(['Tạm khóa', 'Mời ra khỏi server'])
        await user.click(screen.getByRole('menuitem', { name: 'Tạm khóa' }))
        const dialog = await screen.findByRole('dialog')
        const box = within(dialog).getByRole('checkbox', { name: 'Xóa cả tin bị báo cáo' })
        expect(box).toBeChecked()
        await user.click(within(dialog).getByRole('button', { name: 'Tạm khóa' }))
        await waitFor(() =>
            expect(reportsApi.resolveReportTarget).toHaveBeenCalledWith(
                'target-khanh',
                [{ type: 'delete_message' }, { type: 'timeout', seconds: 3600 }],
                null,
                expect.any(String)
            )
        )
        expect(await screen.findByText('Đã xóa tin và tạm khóa Khánh 1 giờ')).toBeInTheDocument()
    })

    it('asks before deleting the message, naming how many reports it closes', async () => {
        const user = userEvent.setup()
        reportsApi.fetchOpenReportTargets.mockResolvedValue(
            openPage([
                {
                    ...KHANH,
                    message: {
                        ...KHANH.message!,
                        content: 'Ai cần thì hỏi <@0193a000-0000-7000-8000-0000000000a1> nhé',
                        mentionUsers: [
                            { id: '0193a000-0000-7000-8000-0000000000a1', username: 'an', displayName: 'An' }
                        ]
                    }
                }
            ])
        )
        renderPage()
        const khanh = await card(/tin nhắn của Khánh/)
        await user.click(within(khanh).getByRole('button', { name: 'Xóa tin nhắn' }))
        const dialog = await screen.findByRole('dialog', { name: 'Xóa tin nhắn?' })
        // The copy as the card shows it: mentions by name (rà L6b 2).
        expect(within(dialog).getByText('Ai cần thì hỏi @An nhé')).toBeInTheDocument()
        expect(
            within(dialog).getByText(
                'Tin của Khánh sẽ bị xóa với mọi người trong kênh. 2 báo cáo chuyển sang Đã xử lý.'
            )
        ).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Xóa' }))
        await waitFor(() =>
            expect(reportsApi.resolveReportTarget).toHaveBeenCalledWith(
                'target-khanh',
                [{ type: 'delete_message' }],
                null,
                expect.any(String)
            )
        )
    })

    it('keeps the copy of a message its author deleted, without its message buttons (message-gone)', async () => {
        reportsApi.fetchOpenReportTargets.mockResolvedValue(
            openPage([{ ...KHANH, now: { ...KHANH.now, message: 'deleted' } }])
        )
        renderPage()
        const khanh = await card(/tin nhắn của Khánh/)
        expect(within(khanh).getByText('Tin gốc đã bị xóa.')).toBeInTheDocument()
        expect(within(khanh).getByText('Bán đề thi giữa kỳ có đáp án 50k, ai cần inbox mình')).toBeInTheDocument()
        expect(within(khanh).queryByRole('link', { name: 'Mở trong kênh' })).not.toBeInTheDocument()
        expect(within(khanh).queryByRole('button', { name: 'Xóa tin nhắn' })).not.toBeInTheDocument()
        expect(within(khanh).getByRole('button', { name: 'Xử lý Khánh' })).toBeInTheDocument()
    })

    it('says why there is no "Xử lý" on someone ranked level or above, and none on someone gone (R12)', async () => {
        reportsApi.fetchOpenReportTargets.mockResolvedValue(
            openPage([
                { ...KHANH, act: { timeout: false, kick: false, ban: false } },
                { ...LAN, now: { ...LAN.now, member: 'left' } }
            ])
        )
        renderPage()
        const khanh = await card(/tin nhắn của Khánh/)
        expect(
            within(khanh).getByText('Bạn không xử lý được Khánh vì vai trò của Khánh ngang hoặc cao hơn bạn.')
        ).toBeInTheDocument()
        expect(within(khanh).queryByRole('button', { name: 'Xử lý Khánh' })).not.toBeInTheDocument()
        const lan = await card(/hồ sơ của Lan/)
        expect(within(lan).getByText('Lan không còn ở server.')).toBeInTheDocument()
        expect(within(lan).queryByRole('button', { name: 'Xử lý Lan' })).not.toBeInTheDocument()
    })

    it('shows the handled ones as rows that open in place (handled, handled-expanded)', async () => {
        const user = userEvent.setup()
        renderPage('/servers/ot/settings/reports?tab=resolved')
        const row = await screen.findByRole('button', { name: /Tin nhắn của Phong · #hoi-dap/ })
        expect(row).toHaveTextContent('Spam hoặc quảng cáo')
        expect(row).toHaveTextContent(/Bình đã xóa tin và tạm khóa 1 giờ · /)
        expect(row).toHaveAttribute('aria-expanded', 'false')
        await user.click(row)
        expect(row).toHaveAttribute('aria-expanded', 'true')
        expect(await screen.findByText('Link tải trọn bộ đề có đáp án')).toBeInTheDocument()
        // Read only: no buttons in the card opened.
        expect(screen.queryByRole('button', { name: 'Bỏ qua' })).not.toBeInTheDocument()
    })

    it('says the move did not go when the person is gone meanwhile (rà L6b 3)', async () => {
        const user = userEvent.setup()
        rolesApi.fetchMember.mockRejectedValue(apiError(404, 'NOT_FOUND_ERROR'))
        renderPage()
        const khanh = await card(/tin nhắn của Khánh/)
        await user.click(within(khanh).getByRole('button', { name: 'Xử lý Khánh' }))
        await user.click(await screen.findByRole('menuitem', { name: 'Tạm khóa' }))
        expect(await within(khanh).findByText('Chưa thực hiện được. Kiểm tra kết nối rồi thử lại.')).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it("says a file's size in the reader's language (C-10, rà L6b 4)", async () => {
        reportsApi.fetchOpenReportTargets.mockResolvedValue(
            openPage([
                {
                    ...KHANH,
                    message: {
                        ...KHANH.message!,
                        files: [
                            {
                                id: 'f1',
                                filename: 'dap-an.pdf',
                                size: 1_887_437,
                                contentType: 'application/pdf',
                                width: null,
                                height: null,
                                url: 'https://storage.test/f1',
                                downloadUrl: 'https://storage.test/f1?download',
                                thumbnailUrl: null
                            }
                        ]
                    }
                }
            ])
        )
        renderPage()
        const khanh = await card(/tin nhắn của Khánh/)
        expect(within(khanh).getByRole('link', { name: /dap-an\.pdf/ })).toHaveTextContent('1,8 MB')
    })

    it('says when nothing waits (empty)', async () => {
        reportsApi.fetchOpenReportTargets.mockResolvedValue(openPage([]))
        reportsApi.fetchReportCounts.mockResolvedValue([])
        renderPage()
        expect(await screen.findByText('Không có báo cáo nào đang chờ')).toBeInTheDocument()
        expect(
            screen.getByText('Báo cáo của thành viên về tin nhắn hoặc hồ sơ trong server sẽ hiện ở đây.')
        ).toBeInTheDocument()
    })
})
