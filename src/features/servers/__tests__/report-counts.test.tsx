import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import i18n from '@/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { queryWrapper } from '@/test/helpers'
import type { ReportCount, Server } from '../types'

const serversApi = { fetchServers: vi.fn() }
vi.mock('@/features/servers/api/servers.api', () => serversApi)
const reportsApi = { fetchReportCounts: vi.fn<() => Promise<ReportCount[]>>() }
vi.mock('@/features/servers/api/reports.api', () => reportsApi)
vi.mock('@/features/users/api/useProfile', () => ({ useProfile: () => ({ data: { id: 'an' } }) }))

const { ServerChannelColumn } = await import('../components/channel-list/ServerChannelColumn')

const bits = (...positions: number[]) => String(positions.reduce((all, bit) => all | (1n << BigInt(bit)), 0n))
const VIEW = 8
const MANAGE_MESSAGES = 14

const server = (permissions: string): Server => ({
    id: 'ot',
    name: 'Ôn thi Giải tích 2',
    iconUrl: null,
    isOwner: false,
    memberCount: 13,
    permissions,
    topRolePosition: 1,
    roleIds: [],
    roles: [],
    timeoutUntil: null,
    welcomeChannelId: null,
    categories: [],
    channels: []
})

function renderColumn(one: Server) {
    serversApi.fetchServers.mockResolvedValue([one])
    const router = createMemoryRouter([{ path: '/', element: <ServerChannelColumn serverId='ot' /> }])
    return render(
        <TooltipProvider>
            <RouterProvider router={router} />
        </TooltipProvider>,
        { wrapper: queryWrapper() }
    )
}

beforeEach(async () => {
    await i18n.changeLanguage('vi')
    vi.clearAllMocks()
    reportsApi.fetchReportCounts.mockResolvedValue([{ serverId: 'ot', open: 2 }])
})

describe('How many reports wait (04 S-SET-08 R3, C-06)', () => {
    it('puts a chip before the chevron and a Badge on "Cài đặt server" for one who receives them', async () => {
        const user = userEvent.setup()
        renderColumn(server(bits(VIEW, MANAGE_MESSAGES)))
        const menu = await screen.findByRole('button', { name: 'Ôn thi Giải tích 2, 2 báo cáo đang chờ' })
        expect(within(menu).getByText('2')).toHaveClass('bg-surface-3')
        await user.click(menu)
        const settings = await screen.findByRole('menuitem', { name: /Cài đặt server/ })
        expect(settings).toHaveTextContent('2')
        expect(settings).toHaveAccessibleName('Cài đặt server, 2 báo cáo đang chờ')
    })

    it('shows nothing, and asks nothing, to one who does not receive them', async () => {
        renderColumn(server(bits(VIEW)))
        expect(await screen.findByRole('button', { name: 'Ôn thi Giải tích 2' })).toBeInTheDocument()
        expect(reportsApi.fetchReportCounts).not.toHaveBeenCalled()
    })
})
