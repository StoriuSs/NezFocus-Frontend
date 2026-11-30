import { useEffect, useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import '@/i18n/public'
import { parseMarkdown, type Inline } from '@/lib/simple-markdown'
import { PublicLayout } from '../components/PublicLayout'
import termsVi from '../content/vi/terms.md?raw'
import termsEn from '../content/en/terms.md?raw'
import privacyVi from '../content/vi/privacy.md?raw'
import privacyEn from '../content/en/privacy.md?raw'

/** The two texts, in both languages (docs/legal is the source of the Vietnamese). */
const TEXTS = {
    terms: { vi: termsVi, en: termsEn },
    privacy: { vi: privacyVi, en: privacyEn }
} as const

export type LegalDocument = keyof typeof TEXTS

function InlineText({ content }: { content: Inline[] }) {
    return (
        <>
            {content.map((part, index) =>
                part.type === 'bold' ? (
                    <strong key={index} className='font-semibold text-text-primary'>
                        {part.text}
                    </strong>
                ) : part.type === 'link' ? (
                    <a key={index} href={part.href} className='text-primary underline'>
                        {part.text}
                    </a>
                ) : (
                    <span key={index}>{part.text}</span>
                )
            )}
        </>
    )
}

/**
 * The Terms of Service and the Privacy Policy (S-PUB-02, D-127): one column
 * of text, in the language on screen. "Complete your account" links here in
 * a new tab, so the page has no "Back".
 */
export default function Legal({ document }: { document: LegalDocument }) {
    const { t, i18n } = useTranslation('public')
    const language = i18n.resolvedLanguage === 'vi' ? 'vi' : 'en'
    const blocks = useMemo(() => parseMarkdown(TEXTS[document][language]), [document, language])
    const { hash } = useLocation()
    useDocumentTitle(t(`legal.${document}`))

    // A link to one section (`/terms#4`, 12 › E14): the page is lazy, so the
    // browser looked for the section before it was there. Go to it once it
    // is; `scroll-mt-20` keeps it clear of the sticky bar.
    useEffect(() => {
        if (hash) window.document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView()
    }, [hash])

    return (
        <PublicLayout className='mx-auto w-full max-w-[752px] px-4 pb-16 pt-10 md:px-8 md:pt-16'>
            <article className='space-y-4 text-body text-text-secondary'>
                {blocks.map((block, index) => {
                    switch (block.type) {
                        case 'title':
                            return (
                                <h1 key={index} className='text-title-2 text-text-primary md:text-title-1'>
                                    {block.text}
                                </h1>
                            )
                        case 'meta':
                            return (
                                <p key={index} className='!mt-1 text-label text-text-tertiary'>
                                    {block.text}
                                </p>
                            )
                        case 'heading':
                            return (
                                <h2
                                    key={index}
                                    id={block.id}
                                    className='!mt-10 scroll-mt-20 text-title-2 text-text-primary'
                                >
                                    {block.text}
                                </h2>
                            )
                        case 'list':
                            return (
                                <ul key={index} className='list-disc space-y-1 pl-6'>
                                    {block.items.map((item, itemIndex) => (
                                        <li key={itemIndex}>
                                            <InlineText content={item} />
                                        </li>
                                    ))}
                                </ul>
                            )
                        default:
                            return (
                                <p key={index}>
                                    <InlineText content={block.content} />
                                </p>
                            )
                    }
                })}
            </article>
        </PublicLayout>
    )
}
