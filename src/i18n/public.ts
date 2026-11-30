import i18n from '@/i18n'
import en from './locales/en/public.json'
import vi from './locales/vi/public.json'

/**
 * The words of the pages outside the app (12): the home page for visitors,
 * the Terms and the Privacy Policy, their top bar and footer, in their own
 * namespace, `public`, added when one of them first opens (D-262), as
 * `social` is (src/i18n/social.ts). Someone signed in loads them only on
 * the Terms or the Privacy Policy.
 */
export const publicResources = { en, vi } as const

i18n.addResourceBundle('en', 'public', en, true, true)
i18n.addResourceBundle('vi', 'public', vi, true, true)
