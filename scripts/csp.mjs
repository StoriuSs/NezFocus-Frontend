// Builds the Content-Security-Policy for the production nginx image.
//
//   node scripts/csp.mjs dist > csp.conf.template
//
// Run in the Docker build, after `vite build`. What the build knows goes in
// now: the inline scripts of every built HTML page, by hash (index.html's
// theme script). What only the server knows — the API, error-tracking and
// image origins — is left as a placeholder, and the
// container fills it in when it starts, from the same settings it writes into
// config.js (nginx/40-runtime-config.sh). Nothing is hand-maintained, so the
// policy can't drift from the build or from the settings.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Inline `<script>` bodies (no src attribute), exactly as the browser hashes
 * them. HTML parsing turns CRLF and lone CR into LF before a script's text is
 * hashed, so the file bytes must be normalised the same way: a checkout with
 * Windows line endings otherwise produced hashes no browser matched, and the
 * page's own scripts were blocked.
 */
export function inlineScripts(html) {
    const normalised = html.replace(/\r\n?/g, '\n')
    return [...normalised.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => match[1])
}

/**
 * The placeholders the container replaces at start, each on its own line in
 * nginx/40-runtime-config.sh. They are not valid CSP sources, so a policy that
 * still holds one is a bug that shows in the browser rather than a silently
 * permissive header.
 */
export const PLACEHOLDERS = {
    api: '__API_ORIGIN__',
    // The same host as ws:// or wss://, for the socket (SRS 5.2).
    apiSocket: '__API_SOCKET_ORIGIN__',
    errorTracking: '__SENTRY_ORIGIN__',
    images: '__EXTRA_IMAGE_ORIGINS__',
    // Where the browser uploads message files itself (D-165): the bucket.
    storage: '__STORAGE_ORIGINS__',
    // LiveKit (ARCHITECTURE §4): its wss:// signalling and the https:// of the same host.
    livekit: '__LIVEKIT_ORIGINS__'
}

/**
 * The policy with a placeholder for every origin only the server knows.
 *
 * @param {string[]} pages the HTML of every page the server can return
 * @returns {string} the policy, directives separated by "; "
 */
export function cspTemplate(pages) {
    return policy({
        api: PLACEHOLDERS.api,
        apiSocket: PLACEHOLDERS.apiSocket,
        errorTracking: [PLACEHOLDERS.errorTracking],
        extraImages: [PLACEHOLDERS.images],
        storage: [PLACEHOLDERS.storage],
        livekit: [PLACEHOLDERS.livekit],
        pages
    })
}

/** The policy from origins that are already resolved (or placeholders). */
function policy({ api, apiSocket, errorTracking, extraImages, storage, livekit, pages }) {
    const hashes = pages
        .flatMap(inlineScripts)
        .map((body) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`)
    const unique = (...sources) => [...new Set(sources)].join(' ')

    return [
        "default-src 'self'",
        // 'wasm-unsafe-eval': Rive draws the mascot with WebAssembly, which the
        // browser compiles only with this. It allows WebAssembly from the
        // allowed scripts, not eval() of JavaScript ('unsafe-eval').
        `script-src ${unique("'self'", "'wasm-unsafe-eval'", ...hashes)}`,
        // Radix and sonner position elements with inline style attributes.
        "style-src 'self' 'unsafe-inline'",
        // Pictures come only from NezFocus: the API (local storage) and the
        // bucket (avatars, icons, files, link previews). Never another site:
        // a link preview's picture is fetched by the backend (NFR-SEC-04,
        // D-116, D-260), so no page learns who reads the channel.
        `img-src ${unique("'self'", 'data:', 'blob:', api, ...storage, ...extraImages)}`,
        "font-src 'self' data:",
        // The socket's origin on its own: an https: source does not cover
        // wss:, and only 'self' stretches to ws/wss (CSP3). The storage: message
        // files are posted to the bucket by the browser itself (D-165). A voice
        // room's media goes straight to LiveKit, never through the API
        // (ARCHITECTURE §4): its wss:// signalling and its https:// checks.
        `connect-src ${unique("'self'", api, apiSocket, ...errorTracking, ...storage, ...livekit)}`,
        // A message's video and sound play from the bucket (C-10).
        `media-src ${unique("'self'", ...storage)}`,
        // The only frames: a message's PDF from the bucket, in the browser's
        // own viewer (C-42, D-94). Something else that needs one adds its
        // origin here, not a wildcard.
        `frame-src ${unique(...storage)}`,
        "frame-ancestors 'self'",
        "form-action 'self'",
        "base-uri 'self'",
        "object-src 'none'"
    ].join('; ')
}

/** Every .html file under a directory. */
export function readPages(dir) {
    return readdirSync(dir, { recursive: true })
        .filter((file) => String(file).endsWith('.html'))
        .map((file) => readFileSync(join(dir, String(file)), 'utf8'))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const [distDir] = process.argv.slice(2)
    if (!distDir) {
        console.error('Usage: node scripts/csp.mjs dist > csp.conf.template')
        process.exit(1)
    }
    console.log('# Generated by scripts/csp.mjs during the image build. Do not edit.')
    console.log('# The __…__ placeholders are filled in at container start by')
    console.log('# /docker-entrypoint.d/40-runtime-config.sh.')
    console.log(`add_header Content-Security-Policy "${cspTemplate(readPages(distDir))}" always;`)
}
