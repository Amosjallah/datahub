import { NextResponse } from 'next/server';
import { XpressPortalProviderAdapter } from '@/services/providers/XpressPortalProviderAdapter';
import { createAdminClient, isSupabaseConfigured } from '@/lib/supabase';

const xpressPortal = new XpressPortalProviderAdapter();

// GET: list active voucher products (e.g. WASSCE / BECE Result Checkers) from XpressPortal
export async function GET() {
  try {
    const vouchers = await xpressPortal.getVouchers();
    return NextResponse.json({ success: true, vouchers });
  } catch (err: any) {
    return NextResponse.json({ success: false, vouchers: [], message: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, walletId, provider, account, amount, billType } = body;

    const isWaec = String(provider || '').toLowerCase().includes('waec') || billType === 'bece' || billType === 'wassce';
    if (!isWaec) {
      return NextResponse.json(
        {
          success: false,
          message: 'ECG, GWCL, and postpaid bill payments are currently unavailable. WAEC Checker vouchers and Airtime are active via XpressPortal.',
        },
        { status: 503 }
      );
    }

    if (!userId || !walletId) {
      return NextResponse.json(
        { success: false, message: 'Authentication and active wallet are required for wallet voucher purchases.' },
        { status: 401 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json({ success: false, message: 'Database not configured.' }, { status: 503 });
    }

    // Resolve matching voucher typeId from XpressPortal catalog
    const vouchers = await xpressPortal.getVouchers();
    const targetSlug = billType === 'bece' ? 'bece' : 'wassce';
    const matched = vouchers.find((v) => v.slug?.toLowerCase().includes(targetSlug) || v.name?.toLowerCase().includes(targetSlug)) || vouchers[0];

    if (!matched) {
      return NextResponse.json(
        { success: false, message: 'WAEC vouchers are temporarily out of stock on XpressPortal.' },
        { status: 503 }
      );
    }

    const catalogPrice = Number(matched.priceMinor || 0) / 100;
    const chargeAmount = catalogPrice > 0 ? catalogPrice : Number(amount || 17.5);
    const reference = `VCH_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // Pre-check XpressPortal vouchers availability & upstream balance BEFORE debiting wallet
    const preCheck = await xpressPortal.preCheckOrder({
      serviceType: 'voucher',
      network: 'WAEC',
      recipient: account || 'Customer',
      amount: chargeAmount,
    });
    if (!preCheck.ok) {
      return NextResponse.json(
        { success: false, message: preCheck.message || 'Voucher service is currently unavailable on XpressPortal.' },
        { status: 503 }
      );
    }

    const supabase = createAdminClient();

    const { error: debitErr } = await supabase.rpc('debit_wallet', {
      p_wallet_id: walletId,
      p_amount: chargeAmount,
      p_type: 'debit',
      p_reference: reference,
      p_description: `Voucher Purchase: ${matched.name} for ${account || 'Customer'}`,
    });

    if (debitErr) {
      return NextResponse.json({ success: false, message: debitErr.message || 'Insufficient wallet balance.' }, { status: 400 });
    }

    const vRes = await xpressPortal.purchaseVoucher({
      typeId: matched.id,
      qty: 1,
      phone: account,
    });

    if (!vRes.success) {
      await supabase.rpc('credit_wallet', {
        p_wallet_id: walletId,
        p_amount: chargeAmount,
        p_type: 'refund',
        p_reference: `REFUND_${reference}`,
        p_description: `Auto-refund for failed voucher order (${reference})`,
      });
      return NextResponse.json(
        { success: false, message: vRes.errorMessage || 'Voucher purchase failed. Wallet refunded.' },
        { status: 400 }
      );
    }

    const finalRef = vRes.publicId || reference;
    await supabase.from('transaction_records').insert({
      user_id: userId,
      service_id: 'XPRESSPORTAL_VOUCHER',
      amount: chargeAmount,
      recipient: account || 'Customer',
      status: 'success',
      provider_reference: finalRef,
    });

    return NextResponse.json({
      success: true,
      provider: 'XpressPortal',
      transactionId: finalRef,
      pins: vRes.pins || [],
      message: vRes.pins?.length
        ? `${matched.name} purchased! PIN: ${vRes.pins.join(', ')}`
        : `${matched.name} purchased successfully!`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message || 'Failed to process voucher purchase.' }, { status: 500 });
  }
}
