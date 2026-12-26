// One place for the rules that decide where a lead stands and what to do next.
export const stages = ['New', 'Contacted', 'Proposal', 'Won', 'Lost'] as const
export const pickupOptions = ['Karan', 'Jass']
const WAIT_MS = 48 * 60 * 60 * 1000

export type LeadLog = Record<string, any>
export type NextKey = 'info' | 'message' | 'replied' | 'auto' | 'manual' | 'proposal' | 'closed'

export function leadLog(value: unknown): LeadLog {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as LeadLog : {}
}

/** Where a website enquiry came from, saved by lead-source.js on the website. */
export function leadSource(log: unknown) {
  const saved = leadLog(leadLog(log).lead_source)
  const text = (key: string) => typeof saved[key] === 'string' ? saved[key].trim() : ''
  if (!Object.keys(saved).length) return ''
  const from = text('utm_source')
    || (text('click') === 'google_ads' ? 'Google Ads' : text('click') === 'meta' ? 'Facebook / Instagram' : '')
    || text('referrer') || 'Direct visit'
  return [from, text('utm_medium'), text('utm_campaign')].filter(Boolean).join(' · ')
}

export function whatsappPhone(phone: unknown) {
  let digits = String(phone ?? '').replace(/[^0-9]/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 10) digits = '91' + digits
  else if (digits.length === 11 && digits.startsWith('0')) digits = '91' + digits.slice(1)
  return digits.length >= 8 && digits.length <= 15 ? digits : ''
}

export function whatsappHref(lead: any) {
  const phone = whatsappPhone(lead.phone)
  if (!phone) return ''
  const name = String(lead.name || 'there').trim()
  const service = String(lead.service || 'creative services').trim()
  const text = `Hi ${name}, Karanjeet here from KJS Creative. I am reaching out about your requirement for ${service}. I would love to understand what you need and discuss how we can help. When would be a convenient time to connect?`
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
}

/** A sent message moves a New lead to Contacted. Later stages are never moved back. */
export function stageAfterMessage(status: unknown) {
  const current = String(status || 'New')
  return ['new', 'unassigned'].includes(current.toLowerCase()) ? 'Contacted' : current
}

export function shortDate(value: unknown) {
  const time = Date.parse(String(value || ''))
  if (!Number.isFinite(time)) return ''
  return new Date(time).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' })
}

export function nextStep(lead: any): { key: NextKey; text: string; detail: string } {
  const log = leadLog(lead.log)
  const status = lead.status || 'New'
  const mailed = log.mail_status === 'Sent'
  const whatsapped = log.whatsapp_status === 'Sent'

  if (status === 'Won') return { key: 'closed', text: 'Deal won', detail: '' }
  if (status === 'Lost') return { key: 'closed', text: 'Closed', detail: log.auto_lost_at ? `No reply, closed automatically ${shortDate(log.auto_lost_at)}` : '' }
  if (status === 'Proposal') return { key: 'proposal', text: 'Get a decision', detail: 'Then mark Won or Lost' }

  if (status === 'Contacted') {
    if (log.follow_up_status === 'Reply received') return { key: 'replied', text: 'Client replied', detail: 'Answer and send a proposal' }
    const sent = Date.parse(String(log.last_email_sent_at || ''))
    if (log.auto_follow_up_active === true && Number.isFinite(sent)) {
      const due = shortDate(new Date(sent + WAIT_MS).toISOString())
      return log.auto_follow_up_stage === 'followup_sent'
        ? { key: 'auto', text: 'Waiting for reply', detail: `Moves to Lost after ${due} if no reply` }
        : { key: 'auto', text: 'Waiting for reply', detail: `Auto follow-up email after ${due}` }
    }
    return { key: 'manual', text: 'Follow up yourself', detail: 'No automatic timer on this lead' }
  }

  if (mailed || whatsapped) return { key: 'manual', text: 'Move to Contacted', detail: 'A message was already sent' }
  if (!lead.email && !whatsappPhone(lead.phone)) return { key: 'info', text: 'Add email or phone', detail: 'Cannot be contacted yet' }
  return { key: 'message', text: 'Send first message', detail: lead.email ? 'Email is ready to draft' : 'WhatsApp is ready' }
}

/** Ready-to-send email, so sending never depends on the AI service. */
export function emailTemplate(lead: any) {
  const name = String(lead.name || '').trim()
  const service = String(lead.service || '').trim()
  const signature = 'Regards,\nKaranjeet Singh\nKJS Creative\nwork@kjscreative.in\n+91 80762 51047'
  const greeting = name ? `Hi ${name},` : 'Hi,'
  if (leadLog(lead.log).mail_status === 'Sent') {
    return {
      subject: `Following up: ${service || 'your requirement'}`.slice(0, 250),
      body: `${greeting}\n\nI wanted to follow up on my earlier email${service ? ` about your requirement for ${service}` : ''}. Are you still looking for help with this?\n\nIf yes, reply with a time that suits you and we can discuss the details.\n\n${signature}`,
    }
  }
  return {
    subject: `${service || 'Your requirement'} | KJS Creative`.slice(0, 250),
    body: `${greeting}\n\nKaranjeet here from KJS Creative. I am reaching out about your requirement${service ? ` for ${service}` : ''}.\n\nWe are a creative studio and would love to help. Could you share a little more about what you need, along with any references and your preferred timeline?\n\nIf a call is easier, reply with a time that suits you.\n\n${signature}`,
  }
}
