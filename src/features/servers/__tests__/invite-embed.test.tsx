import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import i18n from '@/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { expectNoA11yViolations } from '@/test/a11y'
import { apiError } from '@/test/helpers'
import type { InvitePreview, Server } from '../types'

const serversApi = { fetchServers: vi.fn<() => Promise<Server[]>>() }
const invitesApi = {
    fetchInvitePreview: vi.fn<(code: string, channel: string | null) => Promise<InvitePreview>>(),
    acceptInvite: vi.fn<(code: string) => Promise<{ server: Server; joined: boolean }>>()
}
vi.mock('@/features/servers/api/servers.api', () => serversApi)
vi.mock('@/features/servers/api/invites.api', () => invitesApi)

const { default: InviteEmbed } = await import('../components/invites/InviteEmbed')

const server = (id: string, name: string, extra: Partial<Server> = {}): Server =>
    ({
        id,
        name,
        iconUrl: null,
        isOwner: false,
        memberCount: 13,
        permissions: '1',
        topRolePosition: 0,
        roleIds: [],
        roles: [],
        timeoutUntil: null,
        welcomeChannelId: null,
        categories: [],
        channels: [],
        ...extra
    }) as Server

const PREVIEW: InvitePreview = {
    code: 'abcd1234',
    server: { id: 'ot', name: 'Ôn thi Giải tích 2', iconUrl: null, memberCount: 13, onlineCount: 10 },
    inviterName: 'An',
    channel: null
}

function Where() {
    return <p data-testid='where'>{useLocation().pathname}</p>
}

function draw(channel: string | null = null) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createMemoryRouter(
        [
            {
                path: '*',
                element: (
                    <>
                        <InviteEmbed code='abcd1234' channel={channel} />
                        <Where />
                    </>
                )
            }
        ],
        { initialEntries: ['/channels/nd/chung'] }
    )
    return render(
        <QueryClientProvider client={client}>
            <TooltipProvider>
                <RouterProvider router={router} />
            </TooltipProvider>
        </QueryClientProvider>
    )
}

describe('An invite in a message (C-52 invite, D-117, L15, L16)', () => {
    beforeAll(async () => {
        await i18n.changeLanguage('vi')
    })
    afterEach(() => vi.clearAllMocks())

    it('joins at once and opens the server, with no dialog', async () => {
        const user = userEvent.setup()
        serversApi.fetchServers.mockResolvedValue([server('nd', 'Nhóm đồ án Mobile')])
        invitesApi.fetchInvitePreview.mockResolvedValue(PREVIEW)
        invitesApi.acceptInvite.mockResolvedValue({ server: server('ot', 'Ôn thi Giải tích 2'), joined: true })
        const { container } = draw()

        const join = await screen.findByRole('button', { name: 'Tham gia' })
        expect(screen.getByRole('region', { name: 'Lời mời tham gia Ôn thi Giải tích 2' })).toBeInTheDocument()
        await expectNoA11yViolations(container)
        await user.click(join)

        await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/channels/ot'))
        expect(invitesApi.acceptInvite).toHaveBeenCalledWith('abcd1234')
    })

    it('opens the server for one in it already, saying so (L16)', async () => {
        const user = userEvent.setup()
        serversApi.fetchServers.mockResolvedValue([server('ot', 'Ôn thi Giải tích 2')])
        invitesApi.fetchInvitePreview.mockResolvedValue(PREVIEW)
        draw()

        await user.click(await screen.findByRole('button', { name: 'Mở server' }))

        expect(screen.getByText('Bạn đã ở server này')).toBeInTheDocument()
        expect(screen.getByTestId('where')).toHaveTextContent('/channels/ot')
        expect(invitesApi.acceptInvite).not.toHaveBeenCalled()
    })

    it('says "Open room" for an invite to a room one can open already', async () => {
        serversApi.fetchServers.mockResolvedValue([server('ot', 'Ôn thi Giải tích 2')])
        invitesApi.fetchInvitePreview.mockResolvedValue({
            ...PREVIEW,
            channel: { id: 'phong', name: 'Phòng thảo luận nhóm', type: 'voice', isStudyRoom: true }
        })
        draw('phong')

        expect(await screen.findByRole('button', { name: 'Mở phòng' })).toBeInTheDocument()
    })

    it('turns Join off in 100 servers, saying why before', async () => {
        serversApi.fetchServers.mockResolvedValue(
            Array.from({ length: 100 }, (_, at) => server(`s${at}`, `Server ${at}`))
        )
        invitesApi.fetchInvitePreview.mockResolvedValue(PREVIEW)
        draw()

        expect(await screen.findByRole('button', { name: 'Tham gia' })).toBeDisabled()
        expect(screen.getByText('Bạn đã ở 100 server, mức tối đa.')).toBeInTheDocument()
    })

    it('says one is banned once Join is pressed, with no button left', async () => {
        const user = userEvent.setup()
        serversApi.fetchServers.mockResolvedValue([])
        invitesApi.fetchInvitePreview.mockResolvedValue(PREVIEW)
        invitesApi.acceptInvite.mockRejectedValue(apiError(403, 'BANNED_FROM_SERVER'))
        draw()

        await user.click(await screen.findByRole('button', { name: 'Tham gia' }))

        expect(await screen.findByText('Bạn không thể tham gia Ôn thi Giải tích 2.')).toBeInTheDocument()
        expect(screen.queryByRole('button')).toBeNull()
    })

    it('names no server for a link that no longer opens, before or on joining', async () => {
        const user = userEvent.setup()
        serversApi.fetchServers.mockResolvedValue([])
        invitesApi.fetchInvitePreview.mockRejectedValueOnce(apiError(410, 'INVITE_INVALID'))
        const { unmount } = draw()

        expect(await screen.findByText('Lời mời không còn hiệu lực')).toBeInTheDocument()
        expect(screen.queryByText('Ôn thi Giải tích 2')).toBeNull()
        unmount()

        invitesApi.fetchInvitePreview.mockResolvedValue(PREVIEW)
        invitesApi.acceptInvite.mockRejectedValue(apiError(410, 'INVITE_INVALID'))
        draw()
        await user.click(await screen.findByRole('button', { name: 'Tham gia' }))
        expect(await screen.findByText('Lời mời không còn hiệu lực')).toBeInTheDocument()
    })
})
