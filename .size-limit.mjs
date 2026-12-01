// What the browser downloads before the first screen (CONSTRAINTS.md,
// performance): the entry script, the chunks index.html preloads, and the
// stylesheet. Read from the built index.html, so a library that slips into
// the entry or a new vendor chunk is counted without editing this file.
// Run after `pnpm build` (`pnpm size`).
//
// Limits: measured after M0's slice L4 (06/11/2026: JS 242.78 kB, CSS
// 7.28 kB), plus the 0.5% tolerance CONSTRAINTS.md allows. L4 added the
// design tokens and self-hosted fonts (CSS up) and dropped the `ui` vendor
// chunk (JS down). JS raised to 246.75 kB after L12 (07/11/2026, 246.41 kB:
// the profile page's words in both languages). CSS raised to 8.72 kB after
// M1 L5 (09/11/2026, 8.67 kB: the classes of the rail, channel list, drag
// and drop, channel dialogs, Select and server settings; Tailwind puts every
// page's classes in the one stylesheet loaded first). CSS raised to 8.77 kB
// after M1 L9b (11/11/2026, 8.75 kB: the 160 cap of the role column in the
// handover picker, S-SET-07, once the slice's other new classes were swapped
// for ones already there). CSS raised to 8.80 kB after M2 L3 (13/11/2026,
// 8.79 kB: the chat's text that keeps its line breaks and the composer's
// counter, once 15 other new classes were swapped for ones already there).
// From M2 L4a (13/11/2026) the chat's classes are a stylesheet of their own,
// loaded with its chunk (tailwind.messaging.config.js): "Chat CSS" below,
// 321 B when it began (only the chat's own classes, none the main file has),
// limit with the same 0.5% tolerance. Raised to 511 B after M2 L4b
// (13/11/2026, 508 B: message formatting, message link chips and the
// `highlight` keyframes). Raised to 614 B after M2 L5 (14/11/2026, 611 B:
// the pinned cards' 3 lines, the emoji picker's 8 columns and the reaction
// chip's padding, once the slice's other new classes were swapped for ones
// the main stylesheet has). Raised to 627 B after M2 L6a (14/11/2026, 624 B:
// a message about the reader one step up on keyboard focus, as on hover,
// once the slice's other new classes were swapped for ones the main
// stylesheet has or set inline). Raised to 647 B after M2 L7 (14/11/2026,
// 644 B: the presence dot's cutout in the colour of the suggestion row
// chosen, `surface-2`, as C-03 asks, rather than the popover's).
// From M3 L3 (17/11/2026, D-193) the tasks' classes are a stylesheet of their
// own too, loaded with the Task Board's chunk (tailwind.feature.js): "Tasks
// CSS" below, 622 B when it began (the board, its row, its form, the date
// and people pickers), limit with the same 0.5% tolerance.
// From M3 L6b (17/11/2026) the inbox's classes are one more (D-193), loaded
// with its Popover's chunk: "Notifications CSS" below, 483 B when it began
// (the panel's size, a row's layers and its ✓ on hover or focus, the "N new"
// button, the loading rows), limit with the same 0.5% tolerance; 493 B from
// M3 L7b (18/11/2026, the type's square of a reminder or a task no one is
// on, a shade darker under the hovered row), limit 496 B; 505 B from M3 L8b
// (18/11/2026, a kick or a ban row is its own keyboard stop: its ✓ and dot
// follow the row's own focus), limit 508 B.
// From M4 L3a (18/11/2026) voice rooms are a stylesheet of their own too
// (tailwind.voice.config.js), loaded with a room's page or the dock: "Voice
// CSS" below, 284 B when it began; and their scripts, never in the first
// download (CONSTRAINTS.md): the room's page, the dock and LiveKit's client,
// "Voice JS" below (the chunks a room's page and the dock bring, found by their
// imports, and LiveKit's client), 187.35 kB when it began; both limits with the same 0.5%
// tolerance. Voice JS raised to 190.61 kB after M4 L3b (18/11/2026, 189.66 kB: the
// camera on the preview page and in the room, its blocked Banner and help, zooming a
// tile, the keyboard between tiles; pictures attached to a <video> by hand rather
// than with VideoTrack and useTracks, which cost 3 kB more). Raised to 203.82 kB after
// M4 L4b (19/11/2026, 202.81 kB): a moderator's menu on the tiles brings Radix's
// dropdown chunk (10.77 kB, the one the channel list already loads for the server's
// menu), and about 2.4 kB of the slice's own code (the menu, muted by a moderator).
// Raised to 206.97 kB after M4 L5b (19/11/2026, 205.94 kB): sharing a screen, its
// stage (fit, connecting, full screen), the strip of tiles with its arrows and the
// Share control, about 3.1 kB of the slice's own code; their one-off sizes are
// inline styles so Voice CSS stays at 284 B.
// Initial CSS raised to 9.64 kB after M4 L4b (9586 B): the ⋯ of a person's row in
// the channel list shows on that row's hover or focus (a named group, as the room's
// row is a group itself).
// From M5 L5a (22/11/2026, D-193) study sessions are a stylesheet of their own
// (tailwind.study.config.js), loaded with a study room's stage: "Study CSS"
// below, 522 B when it began (the ring, its seats, the dialogs, the Host's
// controls), limit with the same 0.5% tolerance. With it: Initial CSS raised to
// 9.82 kB (9767 B: a study room's Header, its Host chip and Ring / Grid switch,
// and the phase's ground under the Header and page, which the preview page shows
// too, so they are the main stylesheet's); Voice JS raised to 208.83 kB
// (208.64 kB: the joined room handing a study room to the study stage, its seats
// around the ring, and the light parts of study it imports).
// Voice JS raised to 213.14 kB after M5 L5b (22/11/2026, 212.08 kB, D-232):
// the dock's study session (its phase, the clock by the second, the round:
// about 0.7 kB more to fetch on joining) and the small phase chunks shared
// with the channel list's phase line, which the shell has fetched already
// but this count, every chunk outside the first download, takes in.
// Voice JS raised to 215.88 kB after M5 L7a (22/11/2026, 214.80 kB, D-234):
// the light parts of one's Solo in the study index chunk the shell shares
// (its query, the store, its cues and dock slots, the question before a
// room's session ends it), the dock frame shared with the Solo's dock, and
// the round control as a chunk of its own; the shell fetched them already.
// Initial CSS raised to 9.98 kB and Study CSS to 586 B after M5 L7b (22/11/2026,
// 9930 B and 583 B): the Study page's two columns from a 1320 window and its
// rooms' rows (84 high), in the main stylesheet with the servers feature and
// the pages; the week chart's columns and today's progress bar in study.css.
// Study CSS raised to 713 B after M5 L8 (23/11/2026, 709 B): the Stats page,
// part of study (its words and classes load with the Study and Stats pages):
// the 4-week grid's squares of 28, today's edge, and its two columns from a
// 1320 window, ordered otherwise in one column.
// From M6 L6 (25/11/2026, D-193) the Friends page is a stylesheet of its own
// (tailwind.social.config.js), loaded with its chunk: "Social CSS" below, 271 B
// when it began (its rows of 60, the time column of a request, the line
// between rows hidden around the one hovered). Voice JS raised to 216.10 kB
// after M6 L6 (25/11/2026, 216.05 kB): ChevronRight, now used by the Privacy
// page's "Block list" row too, is a chunk of its own the room's page shares,
// and the shell's chunks carry the relationships read as the app opens.
// M6 L7a (25/11/2026, D-249): Initial JS raised to 246.95 kB (246.91 kB: the
// messages column's and the rail's new words, in both languages, are in the
// `common` catalogue of the first download, with the rest of the shell's
// words); Social CSS raised to 377 B (375 B: the DM rows of the messages
// column, 44 high with a gap of 10 and their × on hover or focus, and a DM's
// page; the stylesheet now loads with the AppShell too, for those rows).
// M6 L7b (25/11/2026, D-250): Initial JS raised to 247.13 kB (247.09 kB: the
// words of a call's outcome and length, in both languages, in the `common`
// catalogue the DM rows and the chat share, and the reading of a call's
// message the DM rows use). Voice JS raised to 216.25 kB (216.17 kB in CI,
// 216.08 to 216.16 kB here, as Rollup splits the chunks a little otherwise
// each build): the channel page hands the chat whom one blocked
// (`useBlockedIds` of social) and the chat folds their messages, code the
// room's page shares.
// M6 L7c (25/11/2026, D-251): Initial JS raised to 247.20 kB (247.14 kB: the
// shell's share of a DM's profile panel, the servers it draws through the
// ChatLinks port and the request from a profile, in modules the AppShell
// shares); Social CSS raised to 418 B (415 B: the profile panel C-50 and the
// `not-friend` strip). Voice JS raised to 216.35 kB (216.16 kB here, 95 B
// under the limit: CI measured about 100 B more than here after L7b).
// M6 L8a (25/11/2026, D-252): Initial JS raised to 247.35 kB (247.29 kB: the
// activity line's words in the `common` catalogue the DM column and the
// member panel read); Social CSS raised to 440 B (437 B: the line and the
// profile's activity block, which the member panel shows too); Voice JS
// raised to 216.95 kB (216.80 kB here: the line, its rules and Tooltip in a
// chunk the room's page shares; about 100 B kept for CI's own measure).
// M6 L8b1 (26/11/2026, D-253): Initial JS raised to 247.40 kB (247.36 kB:
// the profile popover's port in the users index the first download reads,
// and the host of the dialogs it hands off, which must outlive the avatar
// or name that opened it; the popover itself loads only when first opened).
// M6 L8b2 (26/11/2026, D-253): Voice JS raised to 217.90 kB (217.78 kB here:
// the seats open the profile popover, so the chunk of its button and port,
// 660 B, comes with the room's page, and the seats' arrow keys; about 100 B
// kept for CI's own measure).
// M6 L9b (29/11/2026, D-255 6): Initial JS raised to 247.60 kB (247.49 kB:
// the content area's edges the call's floating tile reads, in the toast area
// store and the page frame, and the tile's slot in the AppShell; the tile
// itself is lazy); Social CSS raised to 461 B (458 B: the `scrim` of the
// tiles' name strip and corner buttons); Voice JS raised to 218.00 kB
// (217.85 kB here: Rollup splits the mic shortcut into a chunk of its own,
// now that the call's tiles share LiveKit's React parts with the room's
// page; about 100 B kept for CI's own measure).
// M6 L9c1 (29/11/2026, D-255 7): Voice JS raised to 218.35 kB (218.16 kB
// here: the preview page and the Toast's "Vào lại" ask through the
// `ActiveCall` port before joining while in a call, with the question's
// store; one's minutes in a session and the next Host in the study index
// chunk the shell shares; about 100 B kept for CI).
// M6 L9c2 (29/11/2026, D-255 7f): Voice JS raised to 218.98 kB (218.79 kB
// here: the help to turn the mic or camera back on, shared by the room and a
// 1-1 call, now a chunk of its own; LiveKit's link telling when the others
// lose it; reading the browser's mic permission; about 100 B kept for CI).
// M6 A3-a (30/11/2026): Initial CSS raised to 9.99 kB (9988 B): `box-content`
// on the settings pages' wrappers, so `max-w-settings` (720) is the width of
// their content with the padding outside it, as in the frames.
// M7 L1 (30/11/2026, D-256 3): Initial JS raised to 249.82 kB (249.72 kB
// with the upgrade alone: i18next 26, the major the audit asks for, adds
// about 2.1 kB to the first download, and 27 is bigger still; about 100 B
// kept for CI. The rest of L1 brings it to 249.50 kB.)
// From M7 L2 (30/11/2026, D-262) the pages outside the app (the home page for
// visitors, the Terms and the Privacy Policy) are a feature with a stylesheet
// of its own (tailwind.public.config.js): "Public CSS" below, 949 B when it
// began (the home page's columns from 1280, the hero's type from 768, the
// frames' spacing at 390, 768 and 1440, a screenshot's crop below 768).
// Their words left the first download with them:
// Initial JS 249.21 kB, Initial CSS 9.78 kB.
// M7 L4a (01/12/2026, D-263): Initial JS raised to 249.94 kB (249.84 kB: the
// AppShell answering the other tabs whether it is in sight, for the browser's
// notifications (D-260), a Banner with buttons at its end, and the lazy
// export of the invitation to turn them on; the invitation itself, its words
// and the settings save stay out of the first download; about 100 B kept for
// CI).
// M7 L4b (01/12/2026, D-263): Voice JS raised to 219.17 kB (219.07 kB: the
// room's name and page, and the Solo's, handed to the session's cues for the
// browser's phase notices, in the chunks the shell shares with the room's
// page; the notices themselves are in the cues' own chunk; about 100 B kept
// for CI).
// M7 L5 (01/12/2026, D-260): Initial JS raised to 250.03 kB (249.93 kB: the
// words of [⧉], "Mở cửa sổ nổi", in the shell's catalogue) and Voice JS to 220.83 kB
// (220.73 kB: [⧉] on the room's dock, the floating window's small store that
// copies the page's look into it, Mic and Camera's hints shared with the
// window); the window's face and its words are chunks of their own, fetched
// as it opens; about 100 B kept for CI.
// M7 L6b (01/12/2026, D-265): Initial JS raised to 250.22 kB (250.11 kB: how
// many reports wait, read once for one's servers, in the server's chip, the
// "Cài đặt server" row and SettingsNav's "Báo cáo", with their words in the
// shell's catalogue; the report dialog and the Reports page are lazy) and
// Initial CSS to 10.19 kB (10.09 kB: the Reports page's cards, their copy and
// files, and the chip, in the main stylesheet with the servers feature);
// about 100 B kept for CI.
// Raise them
// only as CONSTRAINTS.md says: the owner decides, in a commit of its own.
import { existsSync, readdirSync, readFileSync } from 'node:fs'

if (!existsSync('dist/index.html')) throw new Error('size-limit: no dist/index.html, run pnpm build first')
const html = readFileSync('dist/index.html', 'utf8')
const tags = (name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? []
const attr = (tag, name) => new RegExp(`\\b${name}="([^"]+)"`).exec(tag)?.[1]
const local = (url) => `dist${url}`

const js = [
    ...tags('script')
        .filter((t) => attr(t, 'type') === 'module')
        .map((t) => attr(t, 'src')),
    ...tags('link')
        .filter((t) => attr(t, 'rel') === 'modulepreload')
        .map((t) => attr(t, 'href'))
]
    .filter(Boolean)
    .map(local)
const css = tags('link')
    .filter((t) => attr(t, 'rel') === 'stylesheet')
    .map((t) => attr(t, 'href'))
    .filter(Boolean)
    .map(local)

// A split feature's stylesheet: Vite names it after the lazy chunk (ChannelChat-<hash>.css);
// the tasks' has a chunk of its own name, shared by the board and the detail (vite.config.ts).
const chunkCss = (chunk) => {
    const found = readdirSync('dist/assets')
        .filter((file) => file.startsWith(`${chunk}-`) && file.endsWith('.css'))
        .map((file) => `dist/assets/${file}`)
    if (found.length !== 1) throw new Error(`size-limit: expected one ${chunk}-*.css, found ${found.length}`)
    return found
}
const chatCss = chunkCss('ChannelChat')
const tasksCss = chunkCss('TaskStyles')
const notificationsCss = chunkCss('NotificationStyles')
const voiceCss = chunkCss('VoiceStyles')
const studyCss = chunkCss('StudyStyles')
const socialCss = chunkCss('SocialStyles')
const publicCss = chunkCss('PublicStyles')

// A lazy chunk's script, by the name Vite gives it (VoiceRoomView-<hash>.js).
const chunkJs = (chunk) => {
    const found = readdirSync('dist/assets')
        .filter((file) => file.startsWith(`${chunk}-`) && file.endsWith('.js'))
        .map((file) => `dist/assets/${file}`)
    if (found.length !== 1) throw new Error(`size-limit: expected one ${chunk}-*.js, found ${found.length}`)
    return found
}
// The scripts a lazy chunk brings with it: the chunk and every chunk it
// imports, and those in turn (`from"./x.js"` in the built code), less the
// first download's. A room's page and the dock share chunks Rollup names after
// whatever module comes first in them, so they are found, not named.
const lazyWithImports = (starts) => {
    const first = new Set(js)
    const seen = new Set()
    const queue = [...starts]
    while (queue.length) {
        const path = queue.pop()
        if (seen.has(path) || first.has(path)) continue
        seen.add(path)
        const code = readFileSync(path, 'utf8')
        for (const [, file] of code.matchAll(/from\s*"\.\/([\w.-]+\.js)"/g)) queue.push(`dist/assets/${file}`)
    }
    return [...seen]
}
// LiveKit's client is read with import() when a room is joined, from the shell's chunk.
const voiceJs = lazyWithImports(['VoiceRoomView', 'InRoomDock', 'livekit-client.esm'].flatMap(chunkJs))

// A split stylesheet loads after the main one: a class written in both would
// let the later copy beat the main file's own rules everywhere in the app
// (tailwind.feature.js, blocklist). None may be shared.
// The class a rule is written for: the last one of each selector
// (`.group:hover .group-hover\:flex` is for `group-hover:flex`, not `group`).
// Class names keep backslash escapes (`.h-\[600px\]`, `.sm\:flex`).
const CLASS = /\.((?:\\.|[\w-])+)/g
const classesIn = (paths) =>
    new Set(
        paths.flatMap((path) =>
            [...readFileSync(path, 'utf8').matchAll(/([^{}@;]+)\{/g)].flatMap(([, prelude]) =>
                prelude.split(',').flatMap((selector) => {
                    const last = [...selector.replace(/\([^)]*\)/g, '').matchAll(CLASS)].at(-1)
                    return last ? [last[1]] : []
                })
            )
        )
    )
const mainClasses = classesIn(css)
for (const [name, paths] of [
    ['chat', chatCss],
    ['tasks', tasksCss],
    ['notifications', notificationsCss],
    ['voice', voiceCss],
    ['study', studyCss],
    ['social', socialCss],
    ['public', publicCss]
]) {
    const shared = [...classesIn(paths)].filter((one) => mainClasses.has(one))
    if (shared.length)
        throw new Error(
            `size-limit: the ${name} stylesheet repeats ${shared.length} class(es) of the main one: ${shared.slice(0, 10).join(' ')}`
        )
}

export default [
    { name: 'Initial JS (gzip)', path: js, gzip: true, limit: '250.22 kB' },
    { name: 'Initial CSS (gzip)', path: css, gzip: true, limit: '10.19 kB' },
    { name: 'Chat CSS (gzip)', path: chatCss, gzip: true, limit: '647 B' },
    { name: 'Tasks CSS (gzip)', path: tasksCss, gzip: true, limit: '880 B' },
    { name: 'Notifications CSS (gzip)', path: notificationsCss, gzip: true, limit: '508 B' },
    { name: 'Voice CSS (gzip)', path: voiceCss, gzip: true, limit: '286 B' },
    { name: 'Voice JS (gzip)', path: voiceJs, gzip: true, limit: '220.83 kB' },
    { name: 'Study CSS (gzip)', path: studyCss, gzip: true, limit: '713 B' },
    { name: 'Social CSS (gzip)', path: socialCss, gzip: true, limit: '461 B' },
    { name: 'Public CSS (gzip)', path: publicCss, gzip: true, limit: '952 B' }
]
