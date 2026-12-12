'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Subscriber = { id: string; name: string; email: string; subscribed_at: string; source: string; unsubscribed_at?: string | null }
type Campaign = { id: string; subject: string; sent_at: string; recipient_count: number; sent_count: number; failed_count: number; status: string }

const dateLabel = (value?: string) => value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

export default function NewsletterSubscribersPage() {
  const supabase = createClient()
  const [rows, setRows] = useState<Subscriber[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [subject, setSubject] = useState('')
  const [heading, setHeading] = useState('')
  const [intro, setIntro] = useState('')
  const [body, setBody] = useState('')
  const [ctaLabel, setCtaLabel] = useState('')
  const [ctaUrl, setCtaUrl] = useState('')
  const [heroImageUrl, setHeroImageUrl] = useState('')
  const [accentColor, setAccentColor] = useState('#f04b32')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeError, setNoticeError] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    const [subs, history] = await Promise.all([
      supabase.from('newsletter_subscribers').select('id,name,email,subscribed_at,source,unsubscribed_at').order('subscribed_at', { ascending: false }),
      supabase.from('newsletter_campaigns').select('id,subject,sent_at,recipient_count,sent_count,failed_count,status').order('sent_at', { ascending: false }).limit(20),
    ])
    if (subs.error) setError(subs.error.message)
    else setRows((subs.data || []) as Subscriber[])
    if (history.error) setError(current => current || history.error!.message)
    else setCampaigns((history.data || []) as Campaign[])
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  const activeRows = useMemo(() => rows.filter(row => !row.unsubscribed_at), [rows])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter(row => !q || [row.name, row.email, row.source].join(' ').toLowerCase().includes(q))
  }, [rows, search])

  async function sendNewsletter() {
    if (!subject.trim() || !heading.trim() || !body.trim()) {
      setNoticeError(true); setNotice('Please add an email subject, heading and message.'); return
    }
    const confirmed = window.confirm('Send this newsletter to all ' + activeRows.length + ' active subscribers?\n\nSubject: ' + subject + '\n\nThis will send individual emails and cannot be undone.')
    if (!confirmed) return
    setSending(true); setNotice('Sending newsletter…'); setNoticeError(false)
    try {
      const response = await fetch('/api/newsletter/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, heading, intro, body, ctaLabel, ctaUrl, heroImageUrl, accentColor }),
      })
      const data = await response.json()
      if (!response.ok || !data.ok) throw new Error(data.error || 'Newsletter send failed.')
      setNotice(data.warning || ('Campaign finished: ' + data.sent + ' sent, ' + data.failed + ' failed.'))
      setNoticeError(Boolean(data.failed))
      setSubject(''); setHeading(''); setIntro(''); setBody(''); setCtaLabel(''); setCtaUrl(''); setHeroImageUrl('')
      await load()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Newsletter send failed.')
      setNoticeError(true)
    } finally { setSending(false) }
  }

  function exportCsv() {
    const data = [['Name', 'Email', 'Subscribed At', 'Source'], ...filtered.map(row => [row.name, row.email, dateLabel(row.subscribed_at), row.source])]
    const csv = data.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a'); a.href = url; a.download = 'kjs-newsletter-subscribers.csv'; a.click(); URL.revokeObjectURL(url)
  }

  return <div>
    <div className="topbar">
      <div><div className="eyebrow">Audience & campaigns</div><h1 className="page-title">Newsletter Studio</h1><p className="page-subtitle">Design, preview and send updates to your KJS Creative subscribers.</p></div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="secondary-button compact" onClick={load}>↻ Refresh</button><button className="secondary-button compact" onClick={exportCsv} disabled={!filtered.length}>↓ Export CSV</button></div>
    </div>
    {error && <div className="form-message" style={{ marginBottom: 14 }}>{error}</div>}
    <div className="pipeline-board" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
      <div className="pipeline-stage" style={{ padding: '14px 16px' }}><div style={{fontSize:13,fontWeight:650}}>All subscribers</div><strong>{rows.length}</strong></div>
      <div className="pipeline-stage" style={{ padding: '14px 16px' }}><div style={{fontSize:13,fontWeight:650}}>Active recipients</div><strong>{activeRows.length}</strong></div>
      <div className="pipeline-stage" style={{ padding: '14px 16px' }}><div style={{fontSize:13,fontWeight:650}}>Campaigns sent</div><strong>{campaigns.length}</strong></div>
    </div>

    <div className="section-gap" style={{display:'grid',gridTemplateColumns:'minmax(0,1.15fr) minmax(320px,.85fr)',gap:16,alignItems:'start'}}>
      <section className="panel">
        <div className="panel-head"><div><div className="panel-title">Create newsletter</div><div className="panel-meta">Compose your weekly update</div></div><span className="source-badge">{activeRows.length} recipients</span></div>
        <div style={{padding:18,display:'grid',gap:13}}>
          <label className="email-field"><span>Email subject *</span><input value={subject} onChange={e=>setSubject(e.target.value)} maxLength={250} placeholder="Your weekly creative update" /></label>
          <label className="email-field"><span>Main heading *</span><input value={heading} onChange={e=>setHeading(e.target.value)} maxLength={160} placeholder="A little inspiration for your week" /></label>
          <label className="email-field"><span>Intro / subtitle</span><textarea value={intro} onChange={e=>setIntro(e.target.value)} rows={2} maxLength={1000} placeholder="A short opening message…" /></label>
          <label className="email-field"><span>Newsletter content * (separate paragraphs with a blank line)</span><textarea value={body} onChange={e=>setBody(e.target.value)} rows={9} maxLength={12000} placeholder="Write your newsletter here…" /></label>
          <label className="email-field"><span>Hero image URL (optional, HTTPS)</span><input value={heroImageUrl} onChange={e=>setHeroImageUrl(e.target.value)} placeholder="https://…" /></label>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            <label className="email-field"><span>Button text (optional)</span><input value={ctaLabel} onChange={e=>setCtaLabel(e.target.value)} placeholder="Explore our work" /></label>
            <label className="email-field"><span>Button link (HTTPS)</span><input value={ctaUrl} onChange={e=>setCtaUrl(e.target.value)} placeholder="https://…" /></label>
          </div>
          <label className="email-field"><span>Accent colour</span><div style={{display:'flex',gap:10,alignItems:'center'}}><input type="color" value={accentColor} onChange={e=>setAccentColor(e.target.value)} style={{width:58,height:40,padding:3}}/><span className="contact-line">{accentColor}</span></div></label>
          {notice && <p role="status" className="email-feedback" style={{color:noticeError?'#b42318':'#16834a'}}>{notice}</p>}
          <button className="primary-button" onClick={sendNewsletter} disabled={sending || loading || activeRows.length===0}>{sending ? 'Sending to subscribers…' : 'Send newsletter to all ↗'}</button>
          <div className="panel-meta">A confirmation will show the recipient count before sending. Each active subscriber receives an individual email with an unsubscribe link.</div>
        </div>
      </section>

      <div style={{display:'grid',gap:16}}>
        <section className="panel">
          <div className="panel-head"><div><div className="panel-title">Live preview</div><div className="panel-meta">Email layout preview</div></div></div>
          <div style={{padding:20,background:'#f5f4f1'}}>
            <div style={{maxWidth:520,margin:'0 auto',background:'#fff',padding:24,borderRadius:12}}>
              <div style={{fontSize:12,letterSpacing:2,fontWeight:750,color:accentColor}}>KJS CREATIVE</div>
              <h2 style={{fontSize:26,lineHeight:1.2,color:'#171717',margin:'20px 0 10px'}}>{heading || 'Your newsletter heading'}</h2>
              <p style={{color:'#666',lineHeight:1.6,whiteSpace:'pre-wrap'}}>{intro || 'Your intro will appear here.'}</p>
              {heroImageUrl && <img src={heroImageUrl} alt="Newsletter hero" style={{width:'100%',height:'auto',borderRadius:10,margin:'16px 0'}} />}
              <div style={{whiteSpace:'pre-wrap',lineHeight:1.7,color:'#454545',fontSize:14}}>{body || 'Your newsletter content will appear here.'}</div>
              {ctaLabel && <div style={{marginTop:20}}><span style={{display:'inline-block',background:accentColor,color:'#fff',padding:'11px 18px',borderRadius:7,fontWeight:700}}>{ctaLabel}</span></div>}
              <hr style={{border:0,borderTop:'1px solid #eee',margin:'26px 0 14px'}}/><div style={{fontSize:11,color:'#888'}}>You received this email because you subscribed to KJS Creative updates. Unsubscribe link appears in the sent email.</div>
            </div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head"><div><div className="panel-title">Recent campaigns</div><div className="panel-meta">Your latest newsletter sends</div></div></div>
          <div style={{padding:16,display:'grid',gap:12}}>
            {campaigns.length===0 ? <div className="empty">No campaigns sent yet.</div> : campaigns.map(c=><div key={c.id} style={{borderBottom:'1px solid #eee',paddingBottom:10}}><div className="lead-name">{c.subject}</div><div className="contact-line">{dateLabel(c.sent_at)}</div><div className="lead-meta-row"><span className="source-badge">{c.sent_count}/{c.recipient_count} sent</span><span className="source-badge">{c.failed_count} failed</span><span className="source-badge">{c.status}</span></div></div>)}
          </div>
        </section>
      </div>
    </div>

    <section className="panel section-gap">
      <div className="panel-head" style={{alignItems:'center',flexWrap:'wrap'}}><div><div className="panel-title">Subscriber list</div><div className="panel-meta">{filtered.length} of {rows.length} subscribers · active: {activeRows.length}</div></div><input aria-label="Search newsletter subscribers" placeholder="Search name, email or source…" value={search} onChange={e=>setSearch(e.target.value)} style={{maxWidth:330,minWidth:220}} /></div>
      {loading ? <div className="empty">Loading subscribers…</div> : filtered.length===0 ? <div className="empty">No newsletter subscribers found.</div> : <div style={{padding:16,display:'grid',gap:10}}>
        {filtered.map(row=><article key={row.id} style={{border:'1px solid #eceae5',borderRadius:14,padding:14,display:'flex',justifyContent:'space-between',alignItems:'center',gap:14,flexWrap:'wrap'}}>
          <div style={{display:'flex',gap:12,alignItems:'center',minWidth:0}}><div className="lead-avatar">{(row.name||'N').slice(0,1).toUpperCase()}</div><div style={{minWidth:0}}><div className="lead-name">{row.name||'Unnamed subscriber'}</div><div className="contact-line">{row.email}</div><div className="lead-meta-row"><span className="source-badge">{row.source||'Website'}</span><span className="source-badge">{dateLabel(row.subscribed_at)}</span><span className="source-badge">{row.unsubscribed_at?'Unsubscribed':'Active'}</span></div></div></div>
          <a className="icon-button" href={'mailto:'+encodeURIComponent(row.email)} style={{textDecoration:'none'}}>Email ↗</a>
        </article>)}
      </div>}
    </section>
  </div>
}
