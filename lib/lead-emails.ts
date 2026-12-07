// The ready-written emails on a lead. Pure, tested. The email adds "Hi <first name>," at the top and the company's name and phone at the bottom by itself (lib/sent-items-email.ts),
// so none is written here. Nothing is sent until the person has seen the words and pressed Send.

export interface LeadEmail {
  id: string
  icon: string
  label: string
  subject: string
  body: string
  /** sending it counts as having been in touch: a New lead moves to Contacted and the next chase is set */
  inTouch: boolean
}

/** "your rear extension", or "your project" when the kind of job says nothing */
export function jobWords(jobType: string | null | undefined): string {
  const t = (jobType || '').trim().toLowerCase()
  return !t || /^(other|not sure|something else)/.test(t) ? 'your project' : `your ${t}`
}

export function leadEmails(jobType: string | null | undefined): LeadEmail[] {
  const job = jobWords(jobType)
  return [
    {
      id: 'thanks', icon: '👋', label: 'Thanks for your enquiry', subject: 'Thank you for your enquiry', inTouch: true,
      body: `Thank you very much for your enquiry about ${job}. We have received it and we will be with you soon.`,
    },
    {
      id: 'missed', icon: '📞', label: 'We tried to reach you', subject: 'We tried to get hold of you', inTouch: true,
      body: `We tried to reach you about ${job} but did not manage to catch you.\n\nWhen would be a good time to call? Just reply to this email with a day and a time that suit you.`,
    },
    {
      id: 'visit', icon: '🏠', label: 'Arrange a visit', subject: 'Arranging a visit', inTouch: true,
      body: `We would like to come and have a look at ${job} so that we can price it properly.\n\nCould you let us know a few days and times that suit you?`,
    },
    {
      id: 'details', icon: '📷', label: 'Ask for photos and details', subject: 'A few more details, please', inTouch: true,
      body: `To help us with ${job}, could you send us some photographs, and any drawings or measurements you have?\n\nJust reply to this email and attach them.`,
    },
    {
      id: 'quoting', icon: '📝', label: 'We are working on your quote', subject: 'We are working on your quote', inTouch: true,
      body: `Just to let you know that we are working on the quote for ${job}. We will send it over as soon as it is ready.`,
    },
    {
      id: 'checkin', icon: '↻', label: 'Just checking in', subject: 'Just checking in', inTouch: true,
      body: `We wanted to see how you are getting on with ${job}, and whether you have any questions for us.\n\nIf you would like us to take it further, just let us know.`,
    },
    {
      id: 'decline', icon: '🙏', label: 'We cannot take this on', subject: 'About your enquiry', inTouch: false,
      body: `Thank you for thinking of us for ${job}. We are sorry, but we are not able to take it on at the moment.\n\nWe wish you the very best with it.`,
    },
  ]
}

/** When each of these was last emailed to them, by its subject (a subject changed before sending is not recognised) */
export function lastSentOf(emails: LeadEmail[], sent: { subject: string; sentAt: string; channel: string }[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const e of emails) {
    for (const s of sent) {
      if (s.channel === 'email' && s.subject.trim().toLowerCase() === e.subject.toLowerCase() && (!out[e.id] || s.sentAt > out[e.id])) out[e.id] = s.sentAt
    }
  }
  return out
}
