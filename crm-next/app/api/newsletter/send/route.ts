import { NextResponse } from 'next/server'
import nodemailer from 'nodemailer'
import { requireAdmin } from '@/lib/admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char))
}

function renderEmail(input: { heading: string; intro: string; body: string; ctaLabel?: string; ctaUrl?: string; heroImageUrl?: string; accentColor: string; unsubscribeUrl: string }) {
  const paragraphs = input.body.split(/\n{2,}/).map(part => '<p style="font-size:16px;line-height:1.7;color:#454545;margin:0 0 16px;">' + escapeHtml(part).replace(/\n/g, '<br>') + '</p>').join('')
  const image = input.heroImageUrl ? '<img src="' + escapeHtml(input.heroImageUrl) + '" alt="" style="width:100%;height:auto;display:block;border-radius:12px;margin:22px 0;" />' : ''
  const cta = input.ctaLabel && input.ctaUrl ? '<p style="margin:26px 0;"><a href="' + escapeHtml(input.ctaUrl) + '" style="background:' + escapeHtml(input.accentColor) + ';color:#fff;text-decoration:none;padding:13px 22px;border-radius:7px;font-weight:700;display:inline-block;">' + escapeHtml(input.ctaLabel) + '</a></p>' : ''
  return '<!doctype html><html><body style="margin:0;background:#f5f4f1;font-family:Arial,sans-serif;"><div style="max-width:640px;margin:30px auto;background:#fff;padding:36px 30px;border-radius:14px;"><div style="font-size:13px;letter-spacing:2px;font-weight:700;color:' + escapeHtml(input.accentColor) + ';">KJS CREATIVE</div><h1 style="font-size:28px;line-height:1.2;color:#171717;margin:22px 0 12px;">' + escapeHtml(input.heading) + '</h1><p style="font-size:17px;line-height:1.6;color:#666;margin:0;">' + escapeHtml(input.intro).replace(/\n/g, '<br>') + '</p>' + image + '<div style="margin-top:24px;">' + paragraphs + '</div>' + cta + '<hr style="border:0;border-top:1px solid #eee;margin:32px 0 18px;"><p style="font-size:12px;line-height:1.6;color:#888;">You received this email because you subscribed to KJS Creative updates. <a href="' + escapeHtml(input.unsubscribeUrl) + '" style="color:#666;">Unsubscribe</a>.</p></div></body></html>'
}

export async function POST(request: Request) {
  try {
    const access = await requireAdmin()
    if (!access) return NextResponse.json({ error: 'Approved admin sign-in required.' }, { status: 401 })
    const input = await request.json().catch(() => ({}))
    const subject = typeof input.subject === 'string' ? input.subject.trim() : ''
    const heading = typeof input.heading === 'string' ? input.heading.trim() : ''
    const intro = typeof input.intro === 'string' ? input.intro.trim() : ''
    const body = typeof input.body === 'string' ? input.body.trim() : ''
    const ctaLabel = typeof input.ctaLabel === 'string' ? input.ctaLabel.trim() : ''
    const ctaUrl = typeof input.ctaUrl === 'string' ? input.ctaUrl.trim() : ''
    const heroImageUrl = typeof input.heroImageUrl === 'string' ? input.heroImageUrl.trim() : ''
    const accentColor = typeof input.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.accentColor) ? input.accentColor : '#f04b32'
    if (!subject || !heading || !body) return NextResponse.json({ error: 'Subject, heading and message are required.' }, { status: 400 })
    if (subject.length > 250 || heading.length > 160 || body.length > 12000 || intro.length > 1000) return NextResponse.json({ error: 'One or more fields are too long.' }, { status: 400 })
    if ((ctaLabel && !ctaUrl) || (ctaUrl && !/^https:\/\//i.test(ctaUrl))) return NextResponse.json({ error: 'CTA link must be a valid HTTPS URL.' }, { status: 400 })
    if (heroImageUrl && !/^https:\/\//i.test(heroImageUrl)) return NextResponse.json({ error: 'Image URL must be HTTPS.' }, { status: 400 })

    const { data: subscribers, error: subscriberError } = await access.supabase
      .from('newsletter_subscribers')
      .select('id,name,email,unsubscribe_token')
      .is('unsubscribed_at', null)
      .order('subscribed_at', { ascending: true })
    if (subscriberError) throw subscriberError
    if (!subscribers?.length) return NextResponse.json({ error: 'There are no active subscribers to send to.' }, { status: 400 })

    const smtpHost = process.env.SMTP_HOST
    const smtpUser = process.env.SMTP_USER
    const smtpPassword = process.env.SMTP_PASSWORD
    const smtpPort = Number(process.env.SMTP_PORT || 465)
    const smtpSecure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE.toLowerCase() === 'true' : smtpPort === 465
    if (!smtpHost || !smtpUser || !smtpPassword) return NextResponse.json({ error: 'SMTP settings are missing from the CRM production environment.' }, { status: 503 })

    const origin = process.env.NEXT_PUBLIC_APP_URL || 'https://crm.kjscreative.in'
    const transporter = nodemailer.createTransport({ host: smtpHost, port: smtpPort, secure: smtpSecure, auth: { user: smtpUser, pass: smtpPassword } })
    let sentCount = 0
    const failures: string[] = []
    for (const subscriber of subscribers) {
      const unsubscribeUrl = origin + '/api/newsletter/unsubscribe?token=' + encodeURIComponent(subscriber.unsubscribe_token)
      const html = renderEmail({ heading, intro, body, ctaLabel, ctaUrl, heroImageUrl, accentColor, unsubscribeUrl })
      try {
        await transporter.sendMail({
          from: { name: 'KJS Creative', address: smtpUser },
          to: subscriber.email,
          subject,
          text: heading + '\n\n' + intro + '\n\n' + body + (ctaUrl ? '\n\n' + ctaLabel + ': ' + ctaUrl : '') + '\n\nUnsubscribe: ' + unsubscribeUrl,
          html,
          replyTo: smtpUser,
          headers: { 'List-Unsubscribe': '<' + unsubscribeUrl + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        })
        sentCount++
      } catch (error) {
        failures.push(subscriber.email + ': ' + (error instanceof Error ? error.message : 'Send failed'))
      }
    }

    const { data: campaign, error: campaignError } = await access.supabase.from('newsletter_campaigns').insert({
      subject, heading, intro, body, cta_label: ctaLabel || null, cta_url: ctaUrl || null,
      hero_image_url: heroImageUrl || null, accent_color: accentColor,
      recipient_count: subscribers.length, sent_count: sentCount, failed_count: failures.length,
      status: failures.length ? (sentCount ? 'partially_sent' : 'failed') : 'sent',
      created_by: access.user.id,
    }).select('id,sent_at').single()
    if (campaignError) {
      return NextResponse.json({ ok: true, sent: sentCount, failed: failures.length, warning: 'Email delivery finished, but campaign history could not be saved. Do not resend.' })
    }
    return NextResponse.json({ ok: true, campaign, sent: sentCount, failed: failures.length, failures: failures.slice(0, 10) })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Newsletter send failed.' }, { status: 502 })
  }
}
