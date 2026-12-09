import { NextResponse } from 'next/server';
import { VtuTransactionService } from '@/services/VtuTransactionService';
import { XpressPortalProviderAdapter } from '@/services/providers/XpressPortalProviderAdapter';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

const xpressPortalProvider = new XpressPortalProviderAdapter();
const vtuService = new VtuTransactionService(xpressPortalProvider);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    let { userId, walletId, serviceId, amount, recipient, network, serviceType, planId, capacity, reference } = body;

    if (!amount || !recipient || !network || !serviceType) {
      return NextResponse.json(
        { success: false, message: 'Missing required recharge parameters: amount, recipient, network, serviceType.' },
        { status: 400 }
      );
    }

    const normServiceType = String(serviceType).toLowerCase();

    // Resolve user & wallet if missing or demo
    if ((!userId || !walletId || userId.includes('DEMO')) && isSupabaseConfigured()) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          userId = user.id;
          const { data: wallet } = await supabase
            .from('wallets')
            .select('id')
            .eq('user_id', user.id)
            .maybeSingle();

          if (wallet) {
            walletId = wallet.id;
          }
        }
      } catch (authErr) {
        console.warn('[VTU Recharge] Auth resolution notice:', authErr);
      }
    }

    if (!userId || !walletId) {
      return NextResponse.json(
        { success: false, message: 'User authentication and an active wallet are required to perform a recharge.' },
        { status: 401 }
      );
    }

    // Pre-check XpressPortal availability & beneficiary eligibility before debiting wallet
    const preCheck = await xpressPortalProvider.preCheckOrder({
      serviceType: normServiceType,
      network,
      recipient,
      amount: Number(amount),
      capacity,
      planId,
    });

    if (!preCheck.ok) {
      return NextResponse.json(
        { success: false, message: preCheck.message || 'Upstream provider unavailable.' },
        { status: 400 }
      );
    }

    const result = await vtuService.processTransaction({
      userId,
      walletId,
      serviceId: serviceId || 'XPRESSPORTAL_VTU',
      amount: Number(amount),
      recipient,
      network,
      serviceType: normServiceType as any,
      planId,
      capacity,
      reference,
    });

    if (result.success) {
      const isProcessing = result.status === 'processing';
      return NextResponse.json({
        success: true,
        status: result.status || 'processing',
        provider: 'XpressPortal',
        message: isProcessing
          ? `${network} ${normServiceType.toUpperCase()} order for ${recipient} placed via XpressPortal and is being dispatched!`
          : `${network} ${normServiceType.toUpperCase()} recharge completed successfully via XpressPortal!`,
        transactionId: result.transactionId,
      });
    }

    return NextResponse.json(
      {
        success: false,
        message: result.errorMessage || 'Recharge could not be completed. Any deducted funds have been auto-refunded to your wallet.',
      },
      { status: 400 }
    );
  } catch (error: any) {
    console.error('[VTU Recharge Error]:', error.message);
    return NextResponse.json(
      { success: false, message: error.message || 'Internal server error processing VTU recharge' },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const [xpPlans, xpBalance, xpServices] = await Promise.allSettled([
      xpressPortalProvider.getPlans(),
      xpressPortalProvider.getWalletBalance(),
      xpressPortalProvider.getServices(),
    ]);

    const plansList = xpPlans.status === 'fulfilled' ? xpPlans.value : [];
    const activePlans = plansList.map((p) => ({
      ...p,
      price: p.retailPrice, // Customer retail price (+20%)
    }));

    return NextResponse.json({
      success: true,
      plans: activePlans,
      providers: {
        xpressPortal: {
          plans: activePlans,
          balance: xpBalance.status === 'fulfilled' ? xpBalance.value : null,
          services: xpServices.status === 'fulfilled' ? xpServices.value : null,
        },
        datamartGH: {
          disabled: true,
          balance: { balance: 0, currency: 'GHS', healthy: false, error: 'DatamartGH is disabled/blocked.' },
        },
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || 'Failed to fetch VTU plans' },
      { status: 500 }
    );
  }
}
