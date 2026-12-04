/**
 * The one privacy text (critique round 1 M8, round 2 H6): shown on the landing page and in parent
 * Settings -> Privacy, so the two can never contradict each other. Plain words, plain data, no DOM.
 *
 * OWNER: fill in OPERATOR before going live. Until then the page shows the bracketed placeholders,
 * which is honest but not finished.
 */

/** Who runs this copy of Minute Jar and how to reach them privately. */
export const OPERATOR = {
  /** A person's or company's legal name. */
  name: '[Operator name]',
  /** A private inbox that is read, e.g. privacy@your-domain. Never a public issue tracker. */
  email: '[privacy email address]',
  /** Country whose law the operator follows. */
  country: '[Country]',
} as const

/** Where the database lives (Supabase project region). */
export const DATA_REGION = 'the United States (Amazon Web Services, us-east-1, Northern Virginia)'

/** True once the owner replaced the placeholder with a real address. */
export const hasContactEmail = (): boolean => /^[^\s@[\]]+@[^\s@[\]]+\.[a-z]{2,}$/i.test(OPERATOR.email)

/** Where people can write about their family's data. */
export const CONTACT = {
  label: OPERATOR.email,
  href: hasContactEmail() ? `mailto:${OPERATOR.email}?subject=${encodeURIComponent('Minute Jar privacy')}` : '#',
} as const

export interface PrivacyGroup {
  readonly title: string
  readonly items: readonly string[]
}

export const PRIVACY: readonly PrivacyGroup[] = [
  {
    title: 'Who runs Minute Jar',
    items: [
      `Minute Jar is run by ${OPERATOR.name} (${OPERATOR.country}). They are responsible for your family’s data.`,
      `Write to ${OPERATOR.email} with any question about your family’s data, or to ask for a copy or for it to be deleted. You get an answer within 30 days. Please don’t post questions about your child anywhere public.`,
    ],
  },
  {
    title: 'What we keep',
    items: [
      'About your child: a nickname, a color and a grade level. No last names, birthdays, photos, email, voice or location.',
      'About you: your email address, the name your kids see, your time zone, and the password you chose (stored scrambled, never readable).',
      'What happens in the app: practice sets with their scores, minutes earned and played, requests and answers, pauses, and changes to the rules.',
      'For each practice set, the questions and the answers given. These details are deleted after 120 days.',
      'For each linked device: the name you gave it and when it was last online.',
      'If you turn on notifications: an address from your phone’s notification service, so requests can reach you.',
    ],
  },
  {
    title: 'Where it is stored',
    items: [
      `On servers run by Supabase, a cloud database company, in ${DATA_REGION}.`,
      'Everything travels encrypted. Only Minute Jar’s own software reads it.',
    ],
  },
  {
    title: 'Who can see it',
    items: [
      'You, and any grown-up you invite in Family. A grown-up with “Requests only” sees Today, Activity and requests, but not the questions and answers from practice.',
      `${OPERATOR.name}, only when needed to keep the service working or to answer you.`,
      'Nobody else. No ads, no analytics and no tracking. Nothing is sold or shared.',
    ],
  },
  {
    title: 'Other services',
    items: [
      'Videos play in YouTube’s privacy-enhanced player. When your child starts a video, YouTube (Google) receives that request and the device’s internet address. Nothing about your child is sent.',
      'Video thumbnails load from YouTube’s image server, and pasting a link asks YouTube for the video’s title.',
      'Notifications, if you turn them on, go through your phone’s own service (Apple, Google, Mozilla or Microsoft). The message says which child asked and for how many minutes.',
    ],
  },
  {
    title: 'Children',
    items: [
      'Children never create accounts. They can’t type anything that is sent to us except the code that links their device. Requests use a fixed list of reasons.',
      'Only a parent or guardian sets up a child. By adding a child you confirm you are their parent or guardian and agree to this notice for them.',
    ],
  },
  {
    title: 'How long we keep it',
    items: [
      'Practice question details: 120 days. Everything else: until you remove the child or delete your account.',
      'A device that was set up but never linked to a child is deleted after 7 days.',
    ],
  },
  {
    title: 'Your control',
    items: [
      'Download everything about your family as one file: Settings › Download my data.',
      'Removing a child deletes all of their history and unlinks their devices.',
      'Deleting your account (Settings › Delete my account) deletes everything you own at once. You can also ask by email.',
    ],
  },
]
