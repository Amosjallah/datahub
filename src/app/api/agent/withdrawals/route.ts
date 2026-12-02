import { NextResponse } from 'next/server';
import { createAdminClient, isSupabaseConfigured } from '@/lib/supabase';

const VALID_METHODS = ['mtn_momo', 'telecel_cash', 'at_money', 'bank_transfer'] as const;

const METHOD_LABELS: Record<string, string> = {
  mtn_momo: 'MTN Mobile Money',
  telecel_cash: 'Telecel Cash',
  at_money: 'AT Money',
  bank_transfer: 'Bank Transfer',
};

async function resolveUserId(request: Request, explicitUserId?: string | null): Promise<string | null> {
  if (explicitUserId) return explicitUserId;
  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ') && isSupabaseConfigured()) {
    const token = authHeader.slice(7).trim();
    const supabase = createAdminClient();
    const { data } = await supabase.auth.getUser(token);
    if (data?.user?.id) return data.user.id;
  }
  return null;
}

// GET: fetch agent wallet balance, ledger transactions, and withdrawal requests
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const userId = await resolveUserId(request, searchParams.get('userId'));

  if (!userId) {
    return NextResponse.json({ success: false, message: 'userId is required.' }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      success: true,
      balance: 0,
      walletId: null,
      businessName: '',
      withdrawals: [],
      transactions: [],
      commissionsTotal: 0,
    });
  }

  try {
    const supabase = createAdminClient();

    // Load or initialize wallet
    let { data: wallet } = await supabase
      .from('wallets')
      .select('id, cached_balance')
      .eq('user_id', userId)
      .maybeSingle();

    if (!wallet) {
      const { data: created } = await supabase
        .from('wallets')
        .insert({ user_id: userId, currency: 'GHS', cached_balance: 0 })
        .select('id, cached_balance')
        .maybeSingle();
      wallet = created || null;
    }

    const [{ data: profile }, { data: withdrawals }, { data: transactions }] = await Promise.all([
      supabase.from('users').select('full_name, business_name, referral_code').eq('id', userId).maybeSingle(),
      supabase.from('withdrawal_requests').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      wallet
        ? supabase.from('wallet_transactions').select('*').eq('wallet_id', wallet.id).order('created_at', { ascending: false }).limit(30)
        : Promise.resolve({ data: [] as any[] }),
    ]);

    const txList = transactions || [];
    const commissionsTotal = txList
      .filter((t: any) => t.type === 'commission')
      .reduce((acc: number, t: any) => acc + Math.abs(Number(t.amount) || 0), 0);

    return NextResponse.json({
      success: true,
      balance: Number(wallet?.cached_balance || 0),
      walletId: wallet?.id || null,
      businessName: profile?.business_name || profile?.full_name || '',
      referralCode: profile?.referral_code || '',
      withdrawals: withdrawals || [],
      transactions: txList,
      commissionsTotal,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

// POST: submit a new agent/reseller withdrawal request
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const userId = await resolveUserId(request, body.userId);
    const amount = Number(body.amount);
    const payoutMethod = String(body.payoutMethod || '').trim();
    const accountNumber = String(body.accountNumber || '').trim();
    const accountName = String(body.accountName || '').trim();
    const bankName = String(body.bankName || '').trim();

    if (!userId) {
      return NextResponse.json({ success: false, message: 'Authentication required.' }, { status: 401 });
    }
    if (!Number.isFinite(amount) || amount < 1) {
      return NextResponse.json({ success: false, message: 'Minimum withdrawal amount is GH₵1.00.' }, { status: 400 });
    }
    if (!VALID_METHODS.includes(payoutMethod as any)) {
      return NextResponse.json({ success: false, message: 'Please select a valid payout method.' }, { status: 400 });
    }
    if (!accountNumber || accountNumber.length < 6) {
      return NextResponse.json({ success: false, message: 'Please enter a valid MoMo number or bank account number.' }, { status: 400 });
    }
    if (!accountName) {
      return NextResponse.json({ success: false, message: 'Please enter the account holder name.' }, { status: 400 });
    }
    if (payoutMethod === 'bank_transfer' && !bankName) {
      return NextResponse.json({ success: false, message: 'Please specify your bank name for bank transfers.' }, { status: 400 });
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json({ success: false, message: 'Database not configured for live withdrawals.' }, { status: 503 });
    }

    const supabase = createAdminClient();
    const roundedAmount = parseFloat(amount.toFixed(2));

    const { data: wallet, error: walletErr } = await supabase
      .from('wallets')
      .select('id, cached_balance')
      .eq('user_id', userId)
      .maybeSingle();

    if (walletErr || !wallet) {
      return NextResponse.json({ success: false, message: 'Reseller wallet not found.' }, { status: 404 });
    }

    const currentBalance = Number(wallet.cached_balance || 0);
    if (currentBalance < roundedAmount) {
      return NextResponse.json(
        { success: false, message: `Insufficient balance. Available: GH₵${currentBalance.toFixed(2)}.` },
        { status: 400 }
      );
    }

    const reference = `WD_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const methodLabel = METHOD_LABELS[payoutMethod] || payoutMethod;
    const description = `Withdrawal (${methodLabel}${bankName ? ` - ${bankName}` : ''}) to ${accountNumber} (${accountName})`;

    // Atomically debit wallet via stored procedure (locks row & enforces balance check)
    const { error: debitErr } = await supabase.rpc('debit_wallet', {
      p_wallet_id: wallet.id,
      p_amount: roundedAmount,
      p_type: 'debit',
      p_reference: reference,
      p_description: description,
    });

    if (debitErr) {
      return NextResponse.json(
        { success: false, message: debitErr.message || 'Could not debit wallet for withdrawal.' },
        { status: 400 }
      );
    }

    // Create withdrawal request record
    const { data: withdrawal, error: insertErr } = await supabase
      .from('withdrawal_requests')
      .insert({
        user_id: userId,
        wallet_id: wallet.id,
        amount: roundedAmount,
        payout_method: payoutMethod,
        account_number: accountNumber,
        account_name: accountName,
        bank_name: payoutMethod === 'bank_transfer' ? bankName : null,
        status: 'pending',
        reference,
      })
      .select('*')
      .single();

    if (insertErr) {
      // Rollback wallet debit cleanly if insertion failed
      await supabase.rpc('credit_wallet', {
        p_wallet_id: wallet.id,
        p_amount: roundedAmount,
        p_type: 'refund',
        p_reference: `ROLLBACK_${reference}`,
        p_description: `Auto-refund for failed withdrawal request ${reference}`,
      });
      return NextResponse.json(
        { success: false, message: `Failed to record withdrawal request: ${insertErr.message}` },
        { status: 500 }
      );
    }

    // Notify admin dashboard
    try {
      await supabase.from('admin_notifications').insert({
        type: 'withdrawal_request',
        title: `New Agent Withdrawal Request: GH₵${roundedAmount.toFixed(2)}`,
        message: `${accountName} requested GH₵${roundedAmount.toFixed(2)} via ${methodLabel} (${accountNumber}).`,
        reference_id: withdrawal.id,
        is_read: false,
      });
    } catch (_) {}

    const { data: updatedWallet } = await supabase
      .from('wallets')
      .select('cached_balance')
      .eq('id', wallet.id)
      .maybeSingle();

    return NextResponse.json({
      success: true,
      withdrawal,
      balance: Number(updatedWallet?.cached_balance ?? currentBalance - roundedAmount),
      message: `Withdrawal request of GH₵${roundedAmount.toFixed(2)} submitted (${reference}).`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message || 'Server error submitting withdrawal.' }, { status: 500 });
  }
}
