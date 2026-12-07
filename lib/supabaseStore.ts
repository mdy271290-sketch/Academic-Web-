function getSupabaseUrl(): string {
  return (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
}

function getSupabaseKey(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
}

export function isSupabaseConfigured(): boolean {
  const url = getSupabaseUrl();
  const key = getSupabaseKey();
  return Boolean(url && (url.startsWith('https://') || url.startsWith('http://')) && key);
}

function supabaseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = getSupabaseKey();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export async function loadStateFromSupabase(): Promise<Record<string, any> | null> {
  if (!isSupabaseConfigured()) return null;
  const url = `${getSupabaseUrl()}/rest/v1/academy_state?id=eq.main&select=state,updated_at`;
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: supabaseHeaders(),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      return null;
    }
    const rows = (await resp.json()) as Array<{ state?: Record<string, any> }>;
    if (Array.isArray(rows) && rows.length > 0 && rows[0]?.state && typeof rows[0].state === 'object') {
      return rows[0].state;
    }
    return null;
  } catch (err) {
    console.error('Supabase loadState error:', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

async function upsertRowsSoft(table: string, rows: any[], onConflict = 'id'): Promise<void> {
  if (!isSupabaseConfigured() || !Array.isArray(rows) || rows.length === 0) return;
  const endpoint = `${getSupabaseUrl()}/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`;
  try {
    await fetch(endpoint, {
      method: 'POST',
      headers: supabaseHeaders({
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify(rows),
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    // Non-fatal: primary JSONB academy_state already holds full authoritative snapshot
  }
}

export async function saveStateToSupabase(state: Record<string, any>): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const baseUrl = getSupabaseUrl();
  try {
    const resp = await fetch(`${baseUrl}/rest/v1/academy_state?on_conflict=id`, {
      method: 'POST',
      headers: supabaseHeaders({
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify({
        id: 'main',
        state,
        updated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      console.error(`Supabase academy_state save failed (${resp.status}):`, text.slice(0, 200));
      return false;
    }

    // Mirror key collections softly into structured SQL tables for Supabase Table Editor visibility
    await Promise.allSettled([
      state.academySettings
        ? upsertRowsSoft('academy_settings', [
            {
              id: 'main',
              name: String(state.academySettings.name || 'Excellence Teaching Home'),
              tagline: String(state.academySettings.tagline || ''),
              logo: String(state.academySettings.logo || ''),
              hero_cover: String(state.academySettings.heroCover || ''),
              hotline: String(state.academySettings.hotline || ''),
              support_email: String(state.academySettings.supportEmail || ''),
              main_address: String(state.academySettings.mainAddress || ''),
              data: state.academySettings,
              updated_at: new Date().toISOString(),
            },
          ])
        : Promise.resolve(),
      Array.isArray(state.users)
        ? upsertRowsSoft(
            'users',
            state.users.map((u: any) => ({
              id: String(u.id),
              owner_uid: u.ownerUid || null,
              name: String(u.name || ''),
              email: String(u.email || ''),
              mobile: String(u.mobile || ''),
              role: String(u.role || 'Student'),
              data: u,
              created_at: u.createdAt || new Date().toISOString(),
            }))
          )
        : Promise.resolve(),
      Array.isArray(state.courses)
        ? upsertRowsSoft(
            'courses',
            state.courses.map((c: any) => ({
              id: String(c.id),
              title: String(c.title || ''),
              class_level: String(c.classLevel || ''),
              price: Number(c.price) || 0,
              status: String(c.status || 'Published'),
              data: c,
            }))
          )
        : Promise.resolve(),
      Array.isArray(state.videoClasses)
        ? upsertRowsSoft(
            'video_classes',
            state.videoClasses.map((v: any) => ({
              id: String(v.id),
              title: String(v.title || ''),
              youtube_url: String(v.youtubeUrl || ''),
              subject: String(v.subject || ''),
              data: v,
              created_at: v.createdAt || new Date().toISOString(),
            }))
          )
        : Promise.resolve(),
      Array.isArray(state.customerInquiries)
        ? upsertRowsSoft(
            'customer_inquiries',
            state.customerInquiries.map((q: any) => ({
              id: String(q.id),
              name: String(q.name || ''),
              phone: String(q.phone || ''),
              email: String(q.email || ''),
              inquiry_type: String(q.inquiryType || 'সাধারণ তথ্য'),
              status: String(q.status || 'নতুন'),
              data: q,
              created_at: q.createdAt || new Date().toISOString(),
            }))
          )
        : Promise.resolve(),
      Array.isArray(state.payments)
        ? upsertRowsSoft(
            'payments',
            state.payments.map((p: any) => ({
              id: String(p.id),
              user_id: String(p.userId || ''),
              amount: Number(p.amount) || 0,
              status: String(p.status || 'Pending'),
              trx_id: String(p.trxId || ''),
              data: p,
              created_at: p.createdAt || new Date().toISOString(),
            }))
          )
        : Promise.resolve(),
    ]);

    return true;
  } catch (err) {
    console.error('Supabase saveState error:', err instanceof Error ? err.message : 'unknown');
    return false;
  }
}
