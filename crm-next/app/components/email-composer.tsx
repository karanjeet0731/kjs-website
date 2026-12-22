'use client'

import { useState } from 'react'
import { emailTemplate } from '@/lib/lead-flow'

type EmailResult = {
  log: Record<string, any>
  status: string | null
}

export default function EmailComposer({
  lead,
  onClose,
  onSent,
}: {
  lead: any
  onClose: () => void
  onSent: (result: EmailResult) => void
}) {
  const leadId = lead.id as string
  const to = String(lead.email || '')
  const [subject, setSubject] = useState(() => emailTemplate(lead).subject)
  const [body, setBody] = useState(() => emailTemplate(lead).body)
  const [drafting, setDrafting] = useState(false)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const [sent, setSent] = useState(false)

  async function generateDraft() {
    setDrafting(true)
    setError(false)
    setMessage('')
    try {
      const response = await fetch('/api/leads/draft-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId }),
      })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.error || 'Could not create an email draft.')
      setSubject(data.subject || '')
      setBody(data.body || '')
      setMessage('AI draft ready. Review it before sending.')
    } catch (e) {
      setError(true)
      setMessage(`AI is not available, but you can still send the message above. (${e instanceof Error ? e.message : 'No draft returned.'})`)
    } finally {
      setDrafting(false)
    }
  }

  async function sendEmail() {
    if (!subject.trim() || !body.trim()) {
      setError(true)
      setMessage('Please add both a subject and an email message.')
      return
    }
    setSending(true)
    setError(false)
    setMessage('')
    try {
      const response = await fetch('/api/leads/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId, subject, body }),
      })
      const data = await response.json()
      if (!response.ok || !data.sent) throw new Error(data.error || 'Email was not confirmed sent.')
      setSent(true)
      if (data.crmUpdated && data.log) {
        onSent({ log: data.log, status: data.status ?? null })
        if (data.sentFolderSaved === false) {
          setError(true)
          setMessage('Email was sent and CRM updated, but a copy could not be saved to Hostinger Sent. Do not resend this email.')
        } else {
          setMessage(data.activityLogged === false ? 'Email sent and lead status updated. The activity timeline could not save this event.' : 'Email sent successfully. CRM and Hostinger Sent have been updated.')
          window.setTimeout(onClose, 1500)
        }
      } else {
        setError(true)
        setMessage(data.warning || 'Email was sent, but the CRM update needs attention. Do not send it again.')
      }
    } catch (e) {
      setError(true)
      setMessage(e instanceof Error ? e.message : 'Could not send the email.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="email-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !sending) onClose() }}>
      <section className="email-modal" role="dialog" aria-modal="true" aria-labelledby="email-modal-title">
        <div className="email-modal-head">
          <div>
            <div className="eyebrow" style={{ display: 'block' }}>Send from CRM</div>
            <h2 id="email-modal-title" className="email-modal-title">Email {lead.name}</h2>
            <p className="email-modal-sub">Check the message and press Send. It goes out from your KJS Creative mailbox.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} disabled={sending}>Close</button>
        </div>
        <div className="email-modal-body">
          <label className="email-field">
            <span>To</span>
            <input type="email" value={to} readOnly aria-readonly="true" />
          </label>
          <label className="email-field">
            <span>Subject</span>
            <input value={subject} onChange={e => setSubject(e.target.value)} maxLength={250} placeholder="Email subject" />
          </label>
          <label className="email-field">
            <span>Email body</span>
            <textarea value={body} onChange={e => setBody(e.target.value)} rows={11} maxLength={20000} placeholder="Your email message…" />
          </label>
          {message && <p role="status" className={`email-feedback ${error ? 'is-error' : ''}`}>{message}</p>}
        </div>
        <div className="email-modal-actions">
          <button type="button" className="icon-button" onClick={generateDraft} disabled={drafting || sending || sent}>{drafting ? 'Writing…' : 'Rewrite with AI'}</button>
          <button type="button" className="primary-button compact" onClick={sendEmail} disabled={!to || !subject.trim() || !body.trim() || drafting || sending || sent}>{sending ? 'Sending…' : sent ? 'Sent ✓' : 'Send email'}</button>
        </div>
      </section>
    </div>
  )
}
