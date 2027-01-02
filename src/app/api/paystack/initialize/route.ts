import { NextResponse } from 'next/server';
import { paystackService } from '@/lib/paystack';
import { XpressPortalProviderAdapter } from '@/services/providers/XpressPortalProviderAdapter';

const xpressPortal = new XpressPortalProviderAdapter();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      email,
      amount,
      walletId,
      userId,
      callbackUrl,
      phone,
      payer_phone,
      payerPhone,
      recipient_phone,
      recipientPhone,
      buy_for,
      account_number,
      accountNumber,
      service,
      planId,
      capacity,
      network,
      referral_code,
      referralCode,
      recipientCount,
      recipients,
    } = body;

    const numAmount = Number(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { success: false, message: 'Valid payment amount (minimum GH₵ 1.00) is required.' },
        { status: 400 }
      );
    }

    const effectivePayerPhone = (payer_phone || payerPhone || phone || '').trim();
    const rawRecipients = Array.isArray(recipients)
      ? recipients.map((r: any) => String(r || '').replace(/\D/g, '').trim()).filter((r: string) => r.length >= 9)
      : [];
    const effectiveRecipientPhone = (
      rawRecipients[0] ||
      recipient_phone ||
      recipientPhone ||
      account_number ||
      accountNumber ||
      phone ||
      ''
    ).trim();
    const effectiveRecipientCount = rawRecipients.length > 0 ? rawRecipients.length : (Number(recipientCount) || 1);

    if (!effectivePayerPhone && !email) {
      return NextResponse.json(
        { success: false, message: 'Your Mobile Money payment phone number is required to deduct payment.' },
        { status: 400 }
      );
    }

    const customerEmail = email || `${effectivePayerPhone.replace(/\D/g, '') || 'customer'}@fadigitalservice.solutions`;
    const assignedRefCode = referral_code || referralCode || null;
    const normService = String(service || 'data').toLowerCase();

    // Strict upstream pre-flight check for direct orders (never charge Paystack if upstream will reject/fail)
    if (!walletId) {
      const preCheck = await xpressPortal.preCheckOrder({
        serviceType: normService,
        network: network || 'MTN',
        recipient: effectiveRecipientPhone,
        amount: numAmount,
        capacity,
        planId,
        recipientCount: effectiveRecipientCount,
      });

      if (!preCheck.ok) {
        return NextResponse.json(
          {
            success: false,
            message: preCheck.message || 'Upstream XpressPortal service is temporarily unavailable. Your account was not charged.',
          },
          { status: 503 }
        );
      }
    }
    
    const reference = walletId 
      ? `WAL_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`
      : `ORDER_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    const result = await paystackService.initializeTransaction({
      email: customerEmail,
      amount: numAmount,
      reference,
      callbackUrl: callbackUrl || `${request.headers.get('origin') || 'https://fadigitalservice.solutions'}/buy?reference=${reference}`,
      metadata: {
        userId: userId || null,
        walletId: walletId || null,
        type: walletId ? 'wallet_topup' : 'guest_order',
        service: service || 'data',
        planId: planId || null,
        capacity: capacity || null,
        network: network || null,
        phone: effectivePayerPhone,
        payer_phone: effectivePayerPhone,
        recipient_phone: effectiveRecipientPhone,
        recipients: rawRecipients.length > 1 ? rawRecipients : undefined,
        recipient_count: effectiveRecipientCount,
        buy_for: buy_for || 'self',
        account_number: account_number || accountNumber || null,
        referral_code: assignedRefCode,
      },
    });

    if (result.status && result.data) {
      return NextResponse.json({
        success: true,
        authorization_url: result.data.authorization_url,
        access_code: result.data.access_code,
        reference: result.data.reference,
        payerPhone: effectivePayerPhone,
        recipientPhone: effectiveRecipientPhone,
      });
    }

    return NextResponse.json(
      { success: false, message: result.message || 'Failed to initialize Paystack checkout' },
      { status: 500 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
