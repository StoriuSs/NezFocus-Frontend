import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import i18n from '@/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { relationshipsQuery, type Relationship } from '@/features/social'
import { settingsCache } from '@/features/users'
import { expectNoA11yViolations } from '@/test/a11y'
import { apiError } from '@/test/helpers'
import type { ReportSubject } from '../report-dialog.store'

const reportsApi = {
    fetchReportRecipients: vi.fn<(about: object) => Promise<boolean>>(),
    createReport: vi.fn<(report: object, key: string) => Promise<void>>()
}
vi.mock('@/features/servers/api/reports.api', () => reportsApi)

const { default: ReportDialog } = await import('../components/reports/ReportDialog')
const { useReportDialog } = await import('../report-dialog.store')

/** Phong reports Khánh's message of 20:05 in #hoi-dap (11 S-MOD-05, world Ph). */
const KHANH_MESSAGE: ReportSubject = {
    kind: 'message',
    serverId: 'ot',
    serverName: 'Ôn thi Giải tích 2',
    messageId: 'm-2005',
    person: { userId: 'khanh', name: 'Khánh', avatarUrl: null },
    createdAt: new Date().toISOString(),
    text: 'Bán đề thi giữa kỳ có đáp án 50k, ai cần inbox mình',
    files: 2
}
/** Phong reports Lan's profile (`target-member`, world Ph-12). */
const LAN_PROFILE: ReportSubject = {
    kind: 'profile',
    serverId: 'ot',
    serverName: 'Ôn thi Giải tích 2',
    person: { userId: 'lan', name: 'Lan', avatarUrl: null },
    username: 'lan.vu',
    bio: 'Nhận làm hộ bài tập lớn, đồ án giá sinh viên. Ib zalo.'
}

function open(subject: ReportSubject, relationships: Relationship[] = []) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    client.setQueryData(relationshipsQuery.queryKey, relationships)
    client.setQueryData(settingsCache.queryKey, { timezone: 'Asia/Ho_Chi_Minh' } as never)
    useReportDialog.setState({ open: subject })
    return render(
        <QueryClientProvider client={client}>
            <TooltipProvider>
                <ReportDialog />
            </TooltipProvider>
        </QueryClientProvider>
    )
}

beforeEach(async () => {
    await i18n.changeLanguage('vi')
    vi.clearAllMocks()
    reportsApi.fetchReportRecipients.mockResolvedValue(true)
    reportsApi.createReport.mockResolvedValue()
})

describe('The report dialog (11 S-MOD-05)', () => {
    it('quotes the message, asks a reason first, then sends it and offers to block (choose-reason → sent)', async () => {
        const user = userEvent.setup()
        const { baseElement } = open(KHANH_MESSAGE)
        expect(await screen.findByRole('dialog', { name: 'Báo cáo tin nhắn' })).toBeInTheDocument()
        expect(screen.getByText('Bán đề thi giữa kỳ có đáp án 50k, ai cần inbox mình')).toBeInTheDocument()
        expect(screen.getByText('2 tệp')).toBeInTheDocument()
        expect(screen.getByText('NezFocus không cho Khánh biết ai đã báo cáo.')).toBeInTheDocument()
        expect(reportsApi.fetchReportRecipients).toHaveBeenCalledWith({ messageId: 'm-2005' })
        // The six reasons of a message, "Gian lận học tập" second (R16); focus on the first.
        const reasons = screen.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)
        expect(reasons).toEqual([
            'Spam hoặc quảng cáo',
            'Gian lận học tập',
            'Quấy rối hoặc bắt nạt',
            'Nội dung nhạy cảm',
            'Lừa đảo',
            'Khác'
        ])
        expect(screen.getAllByRole('radio')[0]).toHaveFocus()
        await expectNoA11yViolations(baseElement)

        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        expect(await screen.findByText('Chọn một lý do để gửi báo cáo.')).toBeInTheDocument()
        expect(reportsApi.createReport).not.toHaveBeenCalled()

        await user.click(screen.getByRole('radio', { name: 'Lừa đảo' }))
        await user.type(screen.getByRole('textbox'), 'Đòi chuyển khoản trước, đề không phải đề thật.')
        expect(screen.getByText('46/500')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        await waitFor(() =>
            expect(reportsApi.createReport).toHaveBeenCalledWith(
                { messageId: 'm-2005', reason: 'scam', description: 'Đòi chuyển khoản trước, đề không phải đề thật.' },
                expect.any(String)
            )
        )
        expect(await screen.findByText('Đã gửi báo cáo')).toBeInTheDocument()
        expect(
            screen.getByText(
                'Người quản lý của Ôn thi Giải tích 2 sẽ xem xét. Bạn sẽ nhận thông báo khi báo cáo được xem xét.'
            )
        ).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Chặn Khánh' })).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Xong' }))
        expect(useReportDialog.getState().open).toBeNull()
    })

    it('makes the description required with "Khác" (missing-description), and optional again without it', async () => {
        const user = userEvent.setup()
        open(KHANH_MESSAGE)
        await user.click(await screen.findByRole('radio', { name: 'Khác' }))
        expect(screen.getByText('Mô tả (bắt buộc)')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        expect(await screen.findByText('Mô tả điều đang xảy ra.')).toBeInTheDocument()
        expect(screen.getByRole('textbox')).toHaveFocus()
        expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true')
        expect(reportsApi.createReport).not.toHaveBeenCalled()

        await user.click(screen.getByRole('radio', { name: 'Spam hoặc quảng cáo' }))
        expect(screen.getByText('Mô tả thêm (không bắt buộc)')).toBeInTheDocument()
        expect(screen.queryByText('Mô tả điều đang xảy ra.')).not.toBeInTheDocument()
    })

    it('says no one would receive it, before anything is typed (no-recipient, R20)', async () => {
        reportsApi.fetchReportRecipients.mockResolvedValue(false)
        open(KHANH_MESSAGE)
        expect(await screen.findByRole('dialog', { name: 'Chưa có ai nhận báo cáo này' })).toBeInTheDocument()
        expect(
            screen.getByText(
                'Không có ai trong Ôn thi Giải tích 2 xem được báo cáo về Khánh. Bạn có thể chặn Khánh hoặc rời server.'
            )
        ).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Chặn Khánh' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Đóng' })).toHaveFocus()
    })

    it('turns to no-recipient when sending is refused so (REPORT_NO_RECIPIENT)', async () => {
        const user = userEvent.setup()
        reportsApi.createReport.mockRejectedValue(apiError(409, 'REPORT_NO_RECIPIENT'))
        open(KHANH_MESSAGE)
        await user.click(await screen.findByRole('radio', { name: 'Spam hoặc quảng cáo' }))
        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        expect(await screen.findByRole('dialog', { name: 'Chưa có ai nhận báo cáo này' })).toBeInTheDocument()
    })

    it("keeps what was typed and stops at the day's 20 (rate-limited, R7)", async () => {
        const user = userEvent.setup()
        reportsApi.createReport.mockRejectedValue(apiError(429, 'RATE_LIMIT_EXCEEDED', { data: { reason: 'reports' } }))
        open(KHANH_MESSAGE)
        await user.click(await screen.findByRole('radio', { name: 'Lừa đảo' }))
        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        expect(
            await screen.findByText('Bạn đã gửi 20 báo cáo hôm nay. Gửi tiếp được từ 00:00 ngày mai.')
        ).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Gửi báo cáo' })).toBeDisabled()
        expect(screen.getByRole('radio', { name: 'Lừa đảo' })).toBeChecked()
    })

    it('says the message is gone and only closes (deleted-before-send)', async () => {
        const user = userEvent.setup()
        reportsApi.createReport.mockRejectedValue(apiError(404, 'NOT_FOUND_ERROR'))
        open(KHANH_MESSAGE)
        await user.click(await screen.findByRole('radio', { name: 'Lừa đảo' }))
        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        expect(await screen.findByText('Tin nhắn này đã bị xóa.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Hủy' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Gửi báo cáo' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Đóng' })).toBeInTheDocument()
    })

    it('lets a failed send go again with the same words (send-offline)', async () => {
        const user = userEvent.setup()
        reportsApi.createReport.mockRejectedValueOnce(apiError(500, 'INTERNAL_SERVER_ERROR'))
        open(KHANH_MESSAGE)
        await user.click(await screen.findByRole('radio', { name: 'Lừa đảo' }))
        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        expect(await screen.findByText('Chưa gửi được báo cáo. Kiểm tra kết nối rồi thử lại.')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        expect(await screen.findByText('Đã gửi báo cáo')).toBeInTheDocument()
        // One intent, one key (useIdempotentMutation): the retry is the same report.
        const [first, second] = reportsApi.createReport.mock.calls
        expect(second![1]).toBe(first![1])
    })

    it('reports a profile with its own four reasons and the hint (target-member, R15)', async () => {
        const user = userEvent.setup()
        open(LAN_PROFILE)
        expect(await screen.findByRole('dialog', { name: 'Báo cáo hồ sơ của Lan' })).toBeInTheDocument()
        expect(screen.getByText('lan.vu')).toBeInTheDocument()
        expect(screen.getByText('Nhận làm hộ bài tập lớn, đồ án giá sinh viên. Ib zalo.')).toBeInTheDocument()
        expect(
            screen.getByText(
                'Báo cáo hồ sơ dành cho tên, ảnh và giới thiệu. Bị làm phiền qua tin nhắn? Báo cáo từng tin trong kênh, hoặc chặn Lan.'
            )
        ).toBeInTheDocument()
        expect(screen.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual([
            'Tên, ảnh hoặc giới thiệu phản cảm',
            'Mạo danh người khác',
            'Spam hoặc quảng cáo',
            'Khác'
        ])
        expect(reportsApi.fetchReportRecipients).toHaveBeenCalledWith({ serverId: 'ot', userId: 'lan' })
        await user.click(screen.getByRole('radio', { name: 'Spam hoặc quảng cáo' }))
        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        await waitFor(() =>
            expect(reportsApi.createReport).toHaveBeenCalledWith(
                { serverId: 'ot', userId: 'lan', reason: 'spam' },
                expect.any(String)
            )
        )
    })

    it('offers no "Chặn" after sending about someone blocked already (R11)', async () => {
        const user = userEvent.setup()
        open(KHANH_MESSAGE, [
            {
                user: { id: 'khanh', username: 'khanh', displayName: 'Khánh', avatarUrl: null },
                type: 'blocked'
            } as Relationship
        ])
        await user.click(await screen.findByRole('radio', { name: 'Lừa đảo' }))
        await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
        expect(await screen.findByText('Đã gửi báo cáo')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Chặn Khánh' })).not.toBeInTheDocument()
        act(() => useReportDialog.getState().hide())
    })
})
