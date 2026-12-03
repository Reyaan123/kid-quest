/**
 * The one privacy text (critique round 1, parent M8): shown on the landing page and in parent
 * Settings -> Privacy, so the two can never contradict each other. Plain data, no DOM.
 */

/** Where people can reach whoever runs this copy of Minute Jar. */
export const CONTACT = {
  label: 'github.com/reyaan123/kid-quest',
  href: 'https://github.com/reyaan123/kid-quest/issues',
} as const

export interface PrivacyGroup {
  readonly title: string
  readonly items: readonly string[]
}

export const PRIVACY: readonly PrivacyGroup[] = [
  {
    title: 'What we keep',
    items: [
      'About your child: a nickname, a color and a grade level. No last names, birthdays, photos, email, voice or location.',
      'About you: your email address, the name your kids see and your time zone.',
      'For each practice set: the subject, the score, the minutes and each question with the answer given. Question details are deleted after 120 days.',
    ],
  },
  {
    title: 'What we never do',
    items: [
      'No ads, no analytics and no tracking. Nothing is sold or shared.',
      'Children never create accounts and can’t type anything that is sent to the server except the code that links their device. Requests use a fixed list of reasons.',
      'Only a parent sets up a child, so a parent gives consent for that child’s data.',
    ],
  },
  {
    title: 'Other services',
    items: [
      'Your family’s data is stored in a Supabase database (hosted Postgres) that runs Minute Jar.',
      'Videos play in YouTube’s privacy-enhanced player. When your child starts a video, YouTube (Google) receives that request and the device’s internet address. Nothing about your child is sent.',
      'Video thumbnails load from YouTube’s image server, and pasting a link asks YouTube for the video’s title.',
    ],
  },
  {
    title: 'Your control',
    items: [
      'Removing a child deletes all of their history and unlinks their devices.',
      'Deleting your account deletes everything you own, at once. You can download a copy of your family’s data first in Settings.',
    ],
  },
]
