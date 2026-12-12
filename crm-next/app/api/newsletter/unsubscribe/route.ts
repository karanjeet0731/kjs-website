import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token')
  if (!token || !/^[0-9a-f-]{36}$/i.test(token)) return new NextResponse('Invalid unsubscribe link.', { status: 400 })
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return new NextResponse('Unsubscribe is temporarily unavailable. Please contact work@kjscreative.in.', { status: 503 })
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data, error } = await supabase.from('newsletter_subscribers').update({ unsubscribed_at: new Date().toISOString() }).eq('unsubscribe_token', token).is('unsubscribed_at', null).select('id').maybeSingle()
  if (error) return new NextResponse('Could not process your request. Please try again later.', { status: 500 })
  return new NextResponse(data ? 'You have been unsubscribed from KJS Creative newsletters.' : 'This link is invalid or you are already unsubscribed.', { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}

export async function POST(request: Request) {
  return GET(request)
}
