import { NextResponse } from 'next/server';
import { createAdminClient, isSupabaseConfigured } from '@/lib/supabase';

// GET: fetch agent info & custom prices by referral code (for store & buy page branding)
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ref = searchParams.get('ref');

  if (!ref) {
    return NextResponse.json({ agent: null, custom_prices: {}, message: 'ref required.' }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      agent: { business_name: 'FA Digital Partner Store', full_name: 'Demo Agent', referral_code: ref },
      custom_prices: {},
    });
  }

  try {
    const supabase = createAdminClient();
    const cleanRef = ref.trim();

    // Try public.users table first (case-insensitive referral code match)
    let agentRow: { id: string; full_name?: string | null; business_name?: string | null; referral_code?: string | null } | null = null;
    const { data, error } = await supabase
      .from('users')
      .select('id, full_name, business_name, referral_code')
      .ilike('referral_code', cleanRef)
      .maybeSingle();

    if (!error && data) {
      agentRow = data;
    }

    // Fallback to auth.users metadata if users row missing or missing business_name
    if (!agentRow || !agentRow.business_name) {
      try {
        const { data: authList } = await supabase.auth.admin.listUsers({ perPage: 500 });
        const matchedAuth = authList?.users?.find(
          (u: any) => String(u.user_metadata?.referral_code || '').toLowerCase() === cleanRef.toLowerCase()
        );
        if (matchedAuth) {
          agentRow = {
            id: agentRow?.id || matchedAuth.id,
            full_name: agentRow?.full_name || matchedAuth.user_metadata?.full_name || '',
            business_name: agentRow?.business_name || matchedAuth.user_metadata?.business_name || matchedAuth.user_metadata?.full_name || '',
            referral_code: agentRow?.referral_code || matchedAuth.user_metadata?.referral_code || cleanRef,
          };
        }
      } catch (_) {}
    }

    if (!agentRow) {
      return NextResponse.json({ agent: null, custom_prices: {} });
    }

    const { data: pricingRows } = await supabase
      .from('agent_pricing')
      .select('service_id, custom_price')
      .eq('agent_id', agentRow.id);

    const custom_prices: Record<string, number> = {};
    (pricingRows || []).forEach((row: { service_id: string; custom_price: number }) => {
      custom_prices[row.service_id] = Number(row.custom_price);
    });

    return NextResponse.json({
      agent: {
        business_name: agentRow.business_name || agentRow.full_name || 'FA Digital Partner Store',
        full_name: agentRow.full_name || '',
        referral_code: agentRow.referral_code || cleanRef,
      },
      custom_prices,
    });
  } catch (err: any) {
    return NextResponse.json({ agent: null, custom_prices: {}, message: err.message }, { status: 500 });
  }
}
