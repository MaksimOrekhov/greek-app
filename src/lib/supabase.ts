import { createClient, type User } from '@supabase/supabase-js'
import { getBrowserStorage, readLocalValue } from './studyPlanStorage'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
// Keep the SDK's existing storage key so saved sessions also work offline.
const authStorageKey = supabaseUrl ? `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token` : undefined

export const supabase = supabaseUrl && supabasePublishableKey
  ? createClient(supabaseUrl, supabasePublishableKey, { auth: { storageKey: authStorageKey } })
  : null

export type CloudUser = Pick<User, 'id' | 'email'>

export function readOfflineCloudUser(): CloudUser | null {
  if (!authStorageKey) return null
  const session = readLocalValue(getBrowserStorage(), authStorageKey) as { access_token?: unknown; user?: Partial<CloudUser> } | null
  const id = session?.user?.id
  if (typeof id !== 'string' || typeof session?.access_token !== 'string') return null
  try {
    const payload = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    if (JSON.parse(atob(payload)).sub !== id) return null
  } catch { return null }
  // This identifies local storage to open. Cloud requests still use SDK authentication.
  return { id, email: typeof session.user?.email === 'string' ? session.user.email : undefined }
}
