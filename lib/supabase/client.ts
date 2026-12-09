// Tarayıcı tarafı Supabase istemcisi (anon anahtar). Yalnızca Realtime sinyali için kullanılır;
// anon anahtar veritabanında hiçbir veriyi okuyamaz/yazamaz (bkz. supabase/schema.sql).
import { createClient } from '@supabase/supabase-js';

function createBrowserClient(url: string, anonKey: string) {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

/** Ortam değişkenleri yoksa null döner; o durumda ekranlar yoklama (polling) ile çalışır. */
export function getBrowserSupabase(): ReturnType<typeof createBrowserClient> | null {
  if (typeof window === 'undefined') return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  if (!browserClient) browserClient = createBrowserClient(url, anonKey);
  return browserClient;
}
