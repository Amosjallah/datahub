import { NextResponse } from 'next/server';
import { createAdminClient, isSupabaseConfigured } from '@/lib/supabase';

// GET: list agent & reseller withdrawal requests for admin review
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ withdrawals: [] });
  }

  try {
    const supabase = createAdminClient();
    let query = supabase.from('withdrawal_requests').select('*').order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);

    const { data: rows, error } = await query;
    if (error) {
      return NextResponse.json({ withdrawals: [], message: error.message }, { status: 500 });
    }

    const userIds = Array.from(new Set((rows || []).map((r: any) => r.user_id).filter(Boolean)));
    const userMap: Record<string, { full_name?: string; business_name?: string; email?: string; phone?: string }> = {};

    if (userIds.length > 0) {
      const { data: usersData } = await supabase
        .from('users')
        .select('id, full_name, business_name, email, phone')
        .in('id', userIds);

      (usersData || []).forEach((u: any) => {
        userMap[u.id] = u;
      });
    }

    const enriched = (rows || []).map((r: any) => ({
      ...r,
      agent_name: userMap[r.user_id]?.business_name || userMap[r.user_id]?.full_name || r.account_name,
      agent_email: userMap[r.user_id]?.email || '',
      agent_phone: userMap[r.user_id]?.phone || '',
    }));

    return NextResponse.json({ withdrawals: enriched });
  } catch (err: any) {
    return NextResponse.json({ withdrawals: [], message: err.message }, { status: 500 });
  }
}

// PATCH: approve, mark_paid, or reject (with automatic wallet refund)
export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { withdrawalId, action, adminNote } = body; // action: 'approve' | 'mark_paid' | 'reject'

    if (!withdrawalId || !['approve', 'mark_paid', 'reject'].includes(action)) {
      return NextResponse.json(
        { success: false, message: 'withdrawalId and valid action (approve | mark_paid | reject) are required.' },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json({ success: false, message: 'Database not configured.' }, { status: 503 });
    }

    const supabase = createAdminClient();
    const { data: wd, error: fetchErr } = await supabase
      .from('withdrawal_requests')
      .select('*')
      .eq('id', withdrawalId)
      .single();

    if (fetchErr || !wd) {
      return NextResponse.json({ success: false, message: 'Withdrawal request not found.' }, { status: 404 });
    }

    if (wd.status === 'paid' || wd.status === 'rejected') {
      return NextResponse.json(
        { success: false, message: `Withdrawal request is already ${wd.status}.` },
        { status: 400 }
      );
    }

    const nextStatus = action === 'approve' ? 'processing' : action === 'mark_paid' ? 'paid' : 'rejected';

    // If rejecting, refund deducted funds back to agent's wallet first
    if (nextStatus === 'rejected' && wd.wallet_id) {
      const { error: refundErr } = await supabase.rpc('credit_wallet', {
        p_wallet_id: wd.wallet_id,
        p_amount: Number(wd.amount),
        p_type: 'refund',
        p_reference: `REFUND_${wd.reference}`,
        p_description: `Refund for rejected withdrawal ${wd.reference}${adminNote ? `: ${adminNote}` : ''}`,
      });

      if (refundErr) {
        return NextResponse.json(
          { success: false, message: `Failed to refund wallet before rejecting: ${refundErr.message}` },
          { status: 500 }
        );
      }
    }

    const { data: updated, error: updateErr } = await supabase
      .from('withdrawal_requests')
      .update({
        status: nextStatus,
        admin_note: adminNote || wd.admin_note || null,
        processed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', withdrawalId)
      .select('*')
      .single();

    if (updateErr) {
      return NextResponse.json({ success: false, message: updateErr.message }, { status: 500 });
    }

    try {
      await supabase
        .from('admin_notifications')
        .update({ is_read: true })
        .eq('reference_id', withdrawalId);
    } catch (_) {}

    return NextResponse.json({
      success: true,
      withdrawal: updated,
      message:
        nextStatus === 'rejected'
          ? `Withdrawal rejected and GH₵${Number(wd.amount).toFixed(2)} refunded to reseller wallet.`
          : `Withdrawal marked as ${nextStatus}.`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
