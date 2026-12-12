'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

const dateLabel = (value?: string) => value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

export default function NewsletterSubscribersPage() {
  const supabase = createClient()
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    const { data, error } = await supabase
      .from('newsletter_subscribers')
      .select('id, name, email, subscribed_at, source')
      .order('subscribed_at', { ascending: false })
    if (error) setError(error.message)
    setRows(data || [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter(row => !q || [row.name, row.email, row.source].join(' ').toLowerCase().includes(q))
  }, [rows, search])

  function exportCsv() {
    const data = [['Name', 'Email', 'Subscribed At', 'Source'], ...filtered.map(row => [row.name, row.email, dateLabel(row.subscribed_at), row.source])]
    const csv = data.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'kjs-newsletter-subscribers.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return <div>
    <div className="topbar">
      <div>
        <div className="eyebrow">Audience</div>
        <h1 className="page-title">Newsletter Subscribers</h1>
        <p className="page-subtitle">People who subscribed to updates from the KJS Creative website.</p>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="secondary-button compact" onClick={load}>↻ Refresh</button>
        <button className="secondary-button compact" onClick={exportCsv} disabled={!filtered.length}>↓ Export CSV</button>
      </div>
    </div>

    {error && <div className="form-message" style={{ marginBottom: 14 }}>{error}</div>}

    <div className="pipeline-board" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>
      <div className="pipeline-stage" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px' }}>
        <span style={{ fontSize: 13, fontWeight: 650 }}>Total subscribers</span>
        <strong>{rows.length}</strong>
      </div>
      <div className="pipeline-stage" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px' }}>
        <span style={{ fontSize: 13, fontWeight: 650 }}>Matching search</span>
        <strong>{filtered.length}</strong>
      </div>
    </div>

    <section className="panel section-gap">
      <div className="panel-head" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <div className="panel-title">Subscriber list</div>
          <div className="panel-meta">{filtered.length} of {rows.length} subscribers</div>
        </div>
        <input aria-label="Search newsletter subscribers" placeholder="Search name, email or source…" value={search} onChange={e => setSearch(e.target.value)} style={{ maxWidth: 330, minWidth: 220 }} />
      </div>
      {loading ? <div className="empty">Loading subscribers…</div> : filtered.length === 0 ? <div className="empty">No newsletter subscribers found.</div> : (
        <div style={{ display: 'grid', gap: 10 }}>
          {filtered.map(row => <article key={row.id} style={{ border: '1px solid #eceae5', borderRadius: 14, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
              <div className="lead-avatar">{(row.name || 'N').slice(0, 1).toUpperCase()}</div>
              <div style={{ minWidth: 0 }}>
                <div className="lead-name">{row.name || 'Unnamed subscriber'}</div>
                <div className="contact-line">{row.email}</div>
                <div className="lead-meta-row">
                  <span className="source-badge">{row.source || 'Website'}</span>
                  <span className="source-badge">{dateLabel(row.subscribed_at)}</span>
                </div>
              </div>
            </div>
            <a className="icon-button" href={'mailto:' + encodeURIComponent(row.email)} style={{ textDecoration: 'none' }}>Email ↗</a>
          </article>)}
        </div>
      )}
    </section>
  </div>
}
