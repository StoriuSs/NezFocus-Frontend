import type { ReactNode } from 'react'

interface AuthCardProps {
    title: string
    subtitle?: ReactNode
    children: ReactNode
    /** Links under the form: "No account yet? Create one". */
    footer?: ReactNode
}

/**
 * The form block every sign-in page shares, inside AuthShell's 400-wide
 * column (C-34): a `title-1` heading, the form, links under it. No card
 * around it: the column is the frame (DESIGN.md: blocks are not wrapped in
 * shadowed cards).
 */
export function AuthCard({ title, subtitle, children, footer }: AuthCardProps) {
    return (
        <div className='space-y-6'>
            <div className='space-y-2'>
                <h1 className='text-title-1 text-text-primary'>{title}</h1>
                {subtitle ? <p className='text-body text-text-secondary'>{subtitle}</p> : null}
            </div>
            {children}
            {footer ? <div className='space-y-2 text-body-sm text-text-secondary'>{footer}</div> : null}
        </div>
    )
}
