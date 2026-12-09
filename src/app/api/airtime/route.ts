import { NextResponse } from 'next/server';
import { XpressPortalProviderAdapter } from '@/services/providers/XpressPortalProviderAdapter';
import { createAdminClient, isSupabaseConfigured } from '@/lib/supabase';

const xpressPortal = new XpressPortalProviderAdapter();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, walletId, amount, recipient, network } = body;

    const numAmount = Number(amount);
    if (!numAmount || isNaN(numAmount) || numAmount < 1 || !recipient || !network) {
      return NextResponse.json(
        { success: false, message: 'Valid amount (minimum GH₵1), recipient phone, and network are required.' },
        { status: 400 }
      );
    }

    if (!userId || !walletId) {
      return NextResponse.json(
        { success: false, message: 'Authentication and active wallet are required for wallet airtime top-ups.' },
        { status: 401 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { success: false, message: 'Database is not configured for wallet airtime transactions.' },
        { status: 503 }
      );
    }

    // Pre-check XpressPortal airtime availability & upstream balance BEFORE debiting wallet
    const preCheck = await xpressPortal.preCheckOrder({
      serviceType: 'airtime',
      network,
      recipient,
      amount: numAmount,
    });
    if (!preCheck.ok) {
      return NextResponse.json(
        { success: false, message: preCheck.message || 'Airtime top-up is currently unavailable on XpressPortal.' },
        { status: 503 }
      );
    }

    const supabase = createAdminClient();
    const reference = `AIR_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // 1. Atomic wallet debit with overdraft check
    const { error: debitErr } = await supabase.rpc('debit_wallet', {
      p_wallet_id: walletId,
      p_amount: numAmount,
      p_type: 'debit',
      p_reference: reference,
      p_description: `Airtime Top-Up: ${network} GH₵${numAmount.toFixed(2)} for ${recipient}`,
    });

    if (debitErr) {
      return NextResponse.json(
        { success: false, message: debitErr.message || 'Insufficient wallet balance.' },
        { status: 400 }
      );
    }

    // 2. Dispatch airtime through XpressPortal v2
    const xpRes = await xpressPortal.topUpAirtime({
      network,
      phone: recipient,
      amount: numAmount,
    });

    if (!xpRes.success) {
      // Auto-refund user wallet immediately
      await supabase.rpc('credit_wallet', {
        p_wallet_id: walletId,
        p_amount: numAmount,
        p_type: 'refund',
        p_reference: `REFUND_${reference}`,
        p_description: `Auto-refund for failed airtime order (${reference})`,
      });

      await supabase.from('transaction_records').insert({
        user_id: userId,
        service_id: 'XPRESSPORTAL_AIRTIME',
        amount: numAmount,
        recipient,
        status: 'reversed',
        provider_reference: reference,
      });

      return NextResponse.json(
        {
          success: false,
          message: xpRes.errorMessage || 'Airtime top-up failed on XpressPortal. Wallet was refunded.',
        },
        { status: 400 }
      );
    }

    const finalRef = xpRes.providerReference || reference;
    await supabase.from('transaction_records').insert({
      user_id: userId,
      service_id: 'XPRESSPORTAL_AIRTIME',
      amount: numAmount,
      recipient,
      status: xpRes.status === 'success' ? 'success' : 'processing',
      provider_reference: finalRef,
    });

    return NextResponse.json({
      success: true,
      provider: 'XpressPortal',
      status: xpRes.status,
      transactionId: finalRef,
      message: `GH₵${numAmount.toFixed(2)} ${network} airtime sent to ${recipient} via XpressPortal!`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err.message || 'Failed to process airtime top-up.' },
      { status: 500 }
    );
  }
}
