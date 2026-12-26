import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })
  const { data: { user } } = await supabase.auth.getUser()
  const path = request.nextUrl.pathname
  // This endpoint performs its own authentication using the shared sync secret
  // for Apps Script requests, or the signed-in admin session for CRM UI requests.
  const isGoogleSheetsSyncApi = path === '/api/integrations/google-sheets'
  // Vercel Cron sends CRON_SECRET and newsletter readers send their unsubscribe token.
  // Neither has a CRM session, and both routes check that secret or token themselves.
  const isTokenProtectedApi = path === '/api/cron/auto-lost-leads' || path === '/api/newsletter/unsubscribe'
  const publicPath = path === '/login' || path.startsWith('/auth') || isGoogleSheetsSyncApi || isTokenProtectedApi
  if (!user && !publicPath) {
    const url = request.nextUrl.clone(); url.pathname = '/login'
    return NextResponse.redirect(url)
  }
  return response
}
