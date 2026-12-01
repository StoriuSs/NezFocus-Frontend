import { create } from 'zustand'

/** The person a report is about, as the place it was opened from shows them. */
export interface ReportedPerson {
    userId: string
    name: string
    avatarUrl: string | null
}

/** What the dialog reports (11 S-MOD-05), and what its quote shows. */
export type ReportSubject =
    /** A message of a server's channel or room chat (`choose-reason`): its author, time, words and files. */
    | {
          kind: 'message'
          serverId: string
          serverName: string
          messageId: string
          person: ReportedPerson
          createdAt: string
          /** The words, plain, mentions by name. */
          text: string
          files: number
      }
    /** A member's profile in a server (`target-member`): the name, username and bio. */
    | {
          kind: 'profile'
          serverId: string
          serverName: string
          person: ReportedPerson
          username: string | null
          bio: string | null
      }

interface ReportDialogState {
    open: ReportSubject | null
    show: (subject: ReportSubject) => void
    hide: () => void
}

/**
 * The report dialog (11 S-MOD-05): opened from a message's menu ("Báo cáo
 * tin nhắn") or a profile popover's ⋯ ("Báo cáo hồ sơ"), and drawn by the
 * AppShell, which loads it the first time one opens; it outlives its opener
 * (a popover closes, a message may go).
 */
export const useReportDialog = create<ReportDialogState>((set) => ({
    open: null,
    show: (subject) => set({ open: subject }),
    hide: () => set({ open: null })
}))
