interface SendEmailInput {
  to: string[]
  subject: string
  html: string
}

export async function sendEmail(input: SendEmailInput): Promise<void> {
  const apiKey = process.env['RESEND_API_KEY']

  if (!apiKey) {
    console.log('[email.service] RESEND_API_KEY not set — logging email instead:')
    console.log(JSON.stringify({ to: input.to, subject: input.subject }, null, 2))
    return
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env['EMAIL_FROM'] ?? 'noreply@sop.app',
      to: input.to,
      subject: input.subject,
      html: input.html,
    }),
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Resend API ${res.status}: ${body}`)
  }
}
