import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import i18n from '@/i18n'
import { TooltipProvider } from '@/components/ui/tooltip'
import { expectNoA11yViolations } from '@/test/a11y'
import type { AppLink, Embed, Message } from '../types'

const messagesApi = { removeEmbed: vi.fn<(messageId: string, index: number) => Promise<void>>() }
vi.mock('../api/messages.api', () => messagesApi)

const { MessageEmbeds } = await import('../components/MessageEmbeds')
const { connectInviteEmbed } = await import('../lib/invite-embed')

const SITE = 'https://nezfocus.app'
const SMALL: Embed = {
    index: 0,
    url: 'https://tailieu-giaitich.vn/de-cuong-gt2',
    kind: 'small',
    siteName: 'tailieu-giaitich.vn',
    title: 'Đề cương ôn tập Giải tích 2 — Học kỳ 1, 2026–2027',
    author: null,
    description: 'Tổng hợp nội dung chương 1–5, dạng bài thường gặp và đề tham khảo các năm.',
    image: { url: 'https://s3.test/link-images/a.webp', width: 80, height: 80 },
    video: false
}
const VIDEO: Embed = {
    index: 1,
    url: 'https://www.youtube.com/watch?v=abc',
    kind: 'large',
    siteName: 'YouTube',
    title: 'Tích phân kép trong tọa độ cực — Giải tích 2 (Bài 7)',
    author: 'Kênh Ôn Thi Đại Cương',
    description: 'Không hiện trên thẻ lớn',
    image: { url: 'https://s3.test/link-images/b.webp', width: 800, height: 450 },
    video: true
}
const TEXT: Embed = {
    index: 2,
    url: 'https://docs.google.com/document/d/x',
    kind: 'text',
    siteName: 'Google Docs',
    title: 'Bảng công thức tích phân — Giải tích 2',
    author: null,
    description: null,
    image: null,
    video: false
}

const message = (content: string, embeds: Embed[]): Message =>
    ({
        id: 'm1',
        channelId: 'tai-lieu',
        type: 'regular',
        author: { id: 'an', username: 'an', displayName: 'An', avatarUrl: null },
        content,
        embeds,
        attachments: [],
        reactions: []
    }) as unknown as Message

/** NezFocus's own links, as the servers feature reads them: an invite here. */
const readLink = (href: string): AppLink | null =>
    href.startsWith(`${SITE}/invite/`)
        ? { kind: 'invite', to: href.slice(SITE.length), code: href.split('/').at(-1)!, channel: null }
        : null

function draw(content: string, embeds: Embed[], canRemove = false) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
        <QueryClientProvider client={client}>
            <TooltipProvider>
                <MessageEmbeds message={message(content, embeds)} readLink={readLink} canRemove={canRemove} />
            </TooltipProvider>
        </QueryClientProvider>
    )
}

describe('Link previews under a message (C-52, REQ-MSG-11, D-116)', () => {
    beforeAll(async () => {
        await i18n.changeLanguage('vi')
    })
    afterEach(() => vi.clearAllMocks())

    it('draws the three kinds in the order of the links, each title opening a new tab', async () => {
        const { container } = draw(`${TEXT.url} ${SMALL.url} và ${VIDEO.url}`, [SMALL, VIDEO, TEXT])

        const cards = screen.getAllByRole('article')
        expect(cards.map((card) => card.getAttribute('aria-label'))).toEqual([
            `Xem trước link: ${TEXT.title}, Google Docs`,
            `Xem trước link: ${SMALL.title}, tailieu-giaitich.vn`,
            `Xem trước link: ${VIDEO.title}, YouTube`
        ])
        const title = within(cards[1]!).getByRole('link', { name: SMALL.title })
        expect(title).toHaveAttribute('target', '_blank')
        expect(title).toHaveAttribute('rel', 'noopener noreferrer')
        // Small: the description beside the picture; large: the author, no description, ▶ on the picture.
        expect(within(cards[1]!).getByText(SMALL.description!)).toBeInTheDocument()
        expect(within(cards[2]!).getByText('Kênh Ôn Thi Đại Cương')).toBeInTheDocument()
        expect(within(cards[2]!).queryByText('Không hiện trên thẻ lớn')).toBeNull()
        expect(cards[2]!.querySelector('img')).toHaveAttribute('src', 'https://s3.test/link-images/b.webp')
        expect(cards[2]!.querySelector('.lucide-play')).not.toBeNull()
        await expectNoA11yViolations(container)
    })

    it('keeps only the title a stop of Tab: the picture leads there too, out of the order', () => {
        draw(SMALL.url, [SMALL])

        const links = screen.getByRole('article').querySelectorAll('a')
        expect([...links].map((link) => link.getAttribute('tabindex'))).toEqual([null, '-1'])
    })

    it('leaves a picture that fails out, the card then as text', () => {
        draw(SMALL.url, [SMALL])

        fireEvent.error(screen.getByRole('article').querySelector('img')!)

        expect(screen.getByRole('article').querySelector('img')).toBeNull()
        expect(screen.getByText(SMALL.description!)).toBeInTheDocument()
    })

    it('shows no ✕ to whom may not take a card away', () => {
        draw(SMALL.url, [SMALL])

        expect(screen.queryByRole('button', { name: 'Gỡ xem trước' })).toBeNull()
    })

    it('takes a card away for everyone once asked again (L6), by its place among the cards', async () => {
        const user = userEvent.setup()
        messagesApi.removeEmbed.mockResolvedValue()
        draw(`${SMALL.url} ${VIDEO.url}`, [SMALL, VIDEO], true)

        await user.click(within(screen.getAllByRole('article')[1]!).getByRole('button', { name: 'Gỡ xem trước' }))
        const dialog = await screen.findByRole('dialog', { name: 'Gỡ xem trước link?' })
        expect(
            within(dialog).getByText('Mọi người sẽ không thấy thẻ này nữa. Link trong tin vẫn giữ.')
        ).toBeInTheDocument()
        await user.click(within(dialog).getByRole('button', { name: 'Gỡ' }))

        await waitFor(() => expect(messagesApi.removeEmbed).toHaveBeenCalledWith('m1', 1))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    it('puts an invite card where its link is, from the servers feature, and none for a link without a card', () => {
        connectInviteEmbed(({ code }: { code: string }) => <p>Thẻ mời {code}</p>)

        draw(`${SITE}/invite/abcd1234 rồi https://khong-co-the.vn và ${SMALL.url}`, [SMALL])

        expect(screen.getByText('Thẻ mời abcd1234')).toBeInTheDocument()
        expect(screen.getAllByRole('article')).toHaveLength(1)
    })

    it('draws nothing for a link in code', () => {
        draw(`\`${SMALL.url}\``, [SMALL])

        expect(screen.queryByRole('article')).toBeNull()
    })
})
