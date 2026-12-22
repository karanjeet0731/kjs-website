'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import EmailComposer from '@/app/components/email-composer'
import { leadLog, nextStep, pickupOptions, shortDate, stageAfterMessage, stages, whatsappHref, type LeadLog, type NextKey } from '@/lib/lead-flow'

const emptyForm = { name: '', email: '', phone: '', service: '', status: 'New', pickup_owner: '' }
const todo: { key: NextKey; label: string }[] = [
  { key: 'replied', label: 'Client replied' },
  { key: 'message', label: 'Send first message' },
  { key: 'manual', label: 'Follow up yourself' },
  { key: 'auto', label: 'Waiting (automatic)' },
  { key: 'info', label: 'Contact details missing' },
]

type Channel = 'mail' | 'whatsapp'
type Notice = { text: string; error?: boolean; undo?: () => void }

export default function Leads() {
  const s = createClient()
  const router = useRouter()
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(emptyForm)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [stage, setStage] = useState('All')
  const [step, setStep] = useState<NextKey | null>(null)
  const [emailLead, setEmailLead] = useState<any>(null)

  async function load() {
    const { data, error } = await s.from('leads').select('*').order('created_at', { ascending: false })
    setRows(data ?? [])
    if (error) setNotice({ text: error.message, error: true })
    setLoading(false)
  }
  useEffect(() => { void load() }, [])

  /** Reads the latest row before saving, so an open tab cannot overwrite newer email or timer data. */
  async function change(id: string, build: (lead: any, log: LeadLog) => { status?: string; log?: LeadLog }) {
    const { data: fresh, error: readError } = await s.from('leads').select('*').eq('id', id).single()
    if (readError || !fresh) {
      setNotice({ text: readError?.message || 'Lead not found.', error: true })
      return null
    }
    const { data: saved, error } = await s.from('leads').update(build(fresh, leadLog(fresh.log))).eq('id', id).select('*').single()
    if (error || !saved) {
      setNotice({ text: `Not saved: ${error?.message || 'please try again.'}`, error: true })
      return null
    }
    setRows(prev => prev.map(row => row.id === id ? saved : row))
    return { before: fresh, saved }
  }

  async function setStatus(id: string, status: string) {
    await change(id, (_lead, log) => status !== 'Contacted' && log.auto_follow_up_active
      ? { status, log: { ...log, auto_follow_up_active: false, follow_up_status: 'Paused' } }
      : { status })
  }

  async function markSent(id: string, channel: Channel) {
    setNotice(null)
    const label = channel === 'mail' ? 'Mail' : 'WhatsApp'
    const statusKey = `${channel}_status`
    const timeKey = channel === 'mail' ? 'mail_marked_at' : 'whatsapp_sent_at'
    const result = await change(id, (lead, log) => ({
      status: stageAfterMessage(lead.status),
      log: { ...log, [statusKey]: 'Sent', [timeKey]: new Date().toISOString() },
    }))
    if (!result) return
    const { before, saved } = result
    const beforeLog = leadLog(before.log)
    const moved = (before.status || 'New') !== saved.status

    const { data: { user } } = await s.auth.getUser()
    const { data: activity } = await s.from('activities')
      .insert({ type: `${channel}_marked_sent`, summary: `${label} marked sent: ${saved.name}`, lead_id: id, actor_id: user?.id })
      .select('id').maybeSingle()

    setNotice({
      text: `${label} marked sent for ${saved.name}.${moved ? ' Moved to Contacted.' : ''}`,
      undo: async () => {
        const undone = await change(id, (lead, log) => ({
          status: moved && lead.status === 'Contacted' ? before.status || 'New' : lead.status,
          log: { ...log, [statusKey]: beforeLog[statusKey] || 'Not sent', [timeKey]: beforeLog[timeKey] || null },
        }))
        if (!undone) return
        if (activity) await s.from('activities').update({ summary: `Undone: ${label} marked sent: ${saved.name}` }).eq('id', activity.id)
        setNotice({ text: `Undone. ${saved.name} is back to how it was.` })
      },
    })
  }

  async function markNotSent(id: string, channel: Channel) {
    await change(id, (_lead, log) => ({ log: { ...log, [`${channel}_status`]: 'Not sent' } }))
  }

  async function add(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    const { data: { user } } = await s.auth.getUser()
    const { error } = await s.from('leads').insert({
      name: form.name, email: form.email || null, phone: form.phone || null, service: form.service || null,
      status: form.status || 'New', source: 'CRM', created_by: user?.id,
      log: { mail_status: 'Not sent', whatsapp_status: 'Not sent', pickup_owner: form.pickup_owner },
    })
    if (error) setNotice({ text: error.message, error: true })
    else {
      setForm(emptyForm)
      setOpen(false)
      setNotice({ text: 'Lead added.' })
      await load()
    }
    setSaving(false)
  }

  async function remove(id: string, name: string) {
    if (!window.confirm(`Delete lead “${name}”? This cannot be undone.`)) return
    const { error } = await s.from('leads').delete().eq('id', id)
    if (error) setNotice({ text: error.message, error: true })
    else {
      setRows(prev => prev.filter(row => row.id !== id))
      setNotice({ text: 'Lead deleted.' })
    }
  }

  const stageCount = (name: string) => name === 'All' ? rows.length : rows.filter(r => (r.status || 'New') === name).length
  const visible = rows.filter(r => (stage === 'All' || (r.status || 'New') === stage) && (!step || nextStep(r).key === step))

  return <>
    <div className="topbar">
      <div>
        <div className="eyebrow">Sales pipeline</div>
        <h1 className="page-title">Leads</h1>
        <p className="page-subtitle">Send a mail or WhatsApp and the lead moves to Contacted by itself.</p>
      </div>
      <div className="top-actions">
        <button className="secondary-button compact" onClick={() => router.push('/integrations/google-sheets')}>Google Sheets ↗</button>
        <button className="primary-button compact" onClick={() => setOpen(true)}>+ New lead</button>
      </div>
    </div>

    <div className="lp-stages" role="group" aria-label="Filter by stage">
      {['All', ...stages].map(name => <button key={name} data-stage={name} aria-pressed={stage === name} onClick={() => { setStage(name); setStep(null) }}>
        <span>{name}</span><strong>{stageCount(name)}</strong>
      </button>)}
    </div>

    <div className="lp-todo" role="group" aria-label="Filter by next step">
      <span className="lp-todo-label">To do</span>
      {todo.map(item => {
        const count = rows.filter(r => nextStep(r).key === item.key).length
        return <button key={item.key} aria-pressed={step === item.key} disabled={!count && step !== item.key}
          onClick={() => { setStage('All'); setStep(step === item.key ? null : item.key) }}>{item.label} <strong>{count}</strong></button>
      })}
    </div>

    {open && <section className="panel" style={{ marginBottom: '1.1rem' }}>
      <div className="panel-head"><div className="panel-title">New lead</div><button className="icon-button" onClick={() => setOpen(false)}>Close</button></div>
      <form className="lead-form" onSubmit={add}>
        <div className="form-grid">
          <input required aria-label="Full name" placeholder="Full name *" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          <input type="email" aria-label="Email address" placeholder="Email address" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
          <input aria-label="Phone number" placeholder="Phone number" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
          <input aria-label="Service" placeholder="Service / requirement" value={form.service} onChange={e => setForm({ ...form, service: e.target.value })} />
          <select aria-label="Owner" value={form.pickup_owner} onChange={e => setForm({ ...form, pickup_owner: e.target.value })}><option value="">Owner: not assigned</option>{pickupOptions.map(x => <option key={x}>{x}</option>)}</select>
          <select aria-label="Stage" value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{stages.map(x => <option key={x}>{x}</option>)}</select>
        </div>
        <button className="primary-button compact" disabled={saving}>{saving ? 'Saving…' : 'Add lead'}</button>
      </form>
    </section>}

    <section className="panel lp-panel">
      <div className="panel-head">
        <div>
          <div className="panel-title">{step ? todo.find(x => x.key === step)?.label : stage === 'All' ? 'All leads' : stage}</div>
          <div className="panel-meta">{visible.length} {visible.length === 1 ? 'lead' : 'leads'}</div>
        </div>
        {(stage !== 'All' || step) && <button className="icon-button compact" onClick={() => { setStage('All'); setStep(null) }}>Show all</button>}
      </div>
      <div className="lp-row lp-head" aria-hidden="true"><span>Lead</span><span>Stage</span><span>Sent</span><span>Next step</span><span>Owner</span><span>Actions</span></div>

      {visible.map(r => {
        const log = leadLog(r.log)
        const next = nextStep(r)
        const wa = whatsappHref(r)
        const status = r.status || 'New'
        return <div className="lp-row" key={r.id}>
          <button className="lp-lead" onClick={() => router.push(`/leads/${r.id}`)}>
            <b>{r.name}</b>
            <span>{r.service || 'General enquiry'}</span>
            <small>{[r.email, r.phone].filter(Boolean).join(' · ') || 'No contact details'}</small>
            <small>{r.source || 'Website'} · added {shortDate(r.created_at)}</small>
          </button>
          <div className="lp-stage">
            <select data-stage={status} aria-label={`Stage for ${r.name}`} value={status} onChange={e => setStatus(r.id, e.target.value)}>{stages.map(x => <option key={x}>{x}</option>)}</select>
          </div>
          <div className="lp-sent">
            <SentChip label="Mail" name={r.name} sent={log.mail_status === 'Sent'} date={shortDate(log.last_email_sent_at || log.mail_marked_at)} onMark={() => markSent(r.id, 'mail')} onClear={() => markNotSent(r.id, 'mail')} />
            <SentChip label="WhatsApp" name={r.name} sent={log.whatsapp_status === 'Sent'} date={shortDate(log.whatsapp_sent_at)} onMark={() => markSent(r.id, 'whatsapp')} onClear={() => markNotSent(r.id, 'whatsapp')} />
          </div>
          <div className="lp-next" data-next={next.key}><b>{next.text}</b>{next.detail && <small>{next.detail}</small>}</div>
          <div className="lp-owner">
            <select aria-label={`Owner for ${r.name}`} value={log.pickup_owner || ''} onChange={e => { const owner = e.target.value; void change(r.id, (_lead, current) => ({ log: { ...current, pickup_owner: owner } })) }}><option value="">Not assigned</option>{pickupOptions.map(x => <option key={x}>{x}</option>)}</select>
          </div>
          <div className="lp-actions">
            {r.email && <button className="email-lead-button" onClick={() => setEmailLead(r)}>Email</button>}
            {wa && <a className="whatsapp-lead-button" href={wa} target="_blank" rel="noopener noreferrer" title="Opens the chat and marks WhatsApp as sent" onClick={() => void markSent(r.id, 'whatsapp')}>WhatsApp</a>}
            {!r.email && !wa && <button className="icon-button" onClick={() => router.push(`/leads/${r.id}`)}>Add contact</button>}
            <button className="lp-delete" aria-label={`Delete ${r.name}`} title="Delete lead" onClick={() => remove(r.id, r.name)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg>
            </button>
          </div>
        </div>
      })}
      {!visible.length && <div className="empty">{loading ? 'Loading leads…' : 'No leads here.'}</div>}
    </section>

    <p className="lp-note">After you email a lead from this CRM, it checks your inbox once a day. No reply in 48 hours: it sends one follow-up email. No reply 48 hours after that: the lead moves to Lost. WhatsApp and mails you mark by hand do not start this timer.</p>

    {notice && <div className={`lp-toast ${notice.error ? 'is-error' : ''}`} role="status">
      <span>{notice.text}</span>
      {notice.undo && <button onClick={() => { const undo = notice.undo; setNotice(null); undo?.() }}>Undo</button>}
      <button aria-label="Dismiss" onClick={() => setNotice(null)}>✕</button>
    </div>}

    {emailLead && <EmailComposer leadId={emailLead.id} leadName={emailLead.name} email={emailLead.email || null} onClose={() => setEmailLead(null)}
      onSent={result => setRows(prev => prev.map(x => x.id === emailLead.id ? { ...x, log: result.log, status: result.status } : x))} />}
  </>
}

function SentChip({ label, name, sent, date, onMark, onClear }: { label: string; name: string; sent: boolean; date: string; onMark: () => void; onClear: () => void }) {
  return <button className="lp-chip" aria-pressed={sent} aria-label={`${label} for ${name}: ${sent ? 'sent' : 'not sent'}`} title={sent ? 'Click to mark not sent' : 'Click if you already sent it outside the CRM'} onClick={sent ? onClear : onMark}>
    <span>{sent ? '✓ ' : ''}{label}</span><small>{sent ? date || 'Sent' : 'Not sent'}</small>
  </button>
}
