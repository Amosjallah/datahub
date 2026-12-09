import { XpressPortalProviderAdapter } from '@/services/providers/XpressPortalProviderAdapter';

const xpressPortal = new XpressPortalProviderAdapter();

export interface DispatchParams {
  recipient: string;
  amount: number;
  serviceType: 'data' | 'airtime' | 'bill' | 'bills' | 'tv' | 'voucher' | 'instant_bundle';
  network: string;
  reference: string;
  planId?: string | number;
  capacity?: string | number;
}

export interface DispatchResult {
  success: boolean;
  provider: 'XpressPortal' | 'None';
  providerReference: string;
  status: 'success' | 'processing' | 'failed';
  message: string;
  pins?: string[];
}

/**
 * Universal Service Dispatcher:
 * DatamartGH has been blocked/disabled; ALL active services route exclusively through XpressPortal v2.
 */
export async function dispatchTelecomService(params: DispatchParams): Promise<DispatchResult> {
  const normType = params.serviceType.toLowerCase();
  const network = params.network || 'MTN';

  // 1. DATA BUNDLES (XpressPortal v2)
  if (normType === 'data') {
    const xpRes = await xpressPortal.placeDataOrder({
      network,
      phone: params.recipient,
      amount: params.amount,
      capacity: params.capacity,
      planId: params.planId,
    });

    if (xpRes.success || xpRes.status === 'processing') {
      return {
        success: true,
        provider: 'XpressPortal',
        providerReference: xpRes.providerReference || params.reference,
        status: xpRes.status,
        message: xpRes.status === 'success'
          ? `Data bundle successfully delivered to ${params.recipient} via XpressPortal`
          : `Data bundle submitted to XpressPortal for ${params.recipient}`,
      };
    }

    return {
      success: false,
      provider: 'XpressPortal',
      providerReference: xpRes.providerReference || params.reference,
      status: 'failed',
      message: xpRes.errorMessage || 'XpressPortal rejected the data bundle order',
    };
  }

  // 2. AIRTIME TOP-UPS (XpressPortal v2)
  if (normType === 'airtime') {
    const xpRes = await xpressPortal.topUpAirtime({
      network,
      phone: params.recipient,
      amount: params.amount,
    });

    if (xpRes.success || xpRes.status === 'processing') {
      return {
        success: true,
        provider: 'XpressPortal',
        providerReference: xpRes.providerReference || params.reference,
        status: xpRes.status,
        message: xpRes.status === 'success'
          ? `GH₵${Number(params.amount).toFixed(2)} ${network} airtime delivered to ${params.recipient}`
          : `GH₵${Number(params.amount).toFixed(2)} ${network} airtime submitted via XpressPortal for ${params.recipient}`,
      };
    }

    return {
      success: false,
      provider: 'XpressPortal',
      providerReference: params.reference,
      status: 'failed',
      message: xpRes.errorMessage || 'XpressPortal could not complete airtime top-up.',
    };
  }

  // 3. VOUCHERS (WAEC WASSCE/BECE via XpressPortal v2)
  if (normType === 'voucher' || (normType.startsWith('bill') && params.planId)) {
    const vRes = await xpressPortal.purchaseVoucher({
      typeId: String(params.planId),
      qty: 1,
      phone: params.recipient,
    });

    if (vRes.success) {
      return {
        success: true,
        provider: 'XpressPortal',
        providerReference: vRes.publicId || params.reference,
        status: 'success',
        pins: vRes.pins || [],
        message: vRes.pins?.length
          ? `Voucher purchased successfully! PIN(s): ${vRes.pins.join(', ')}`
          : 'Voucher purchased successfully via XpressPortal.',
      };
    }

    return {
      success: false,
      provider: 'XpressPortal',
      providerReference: params.reference,
      status: 'failed',
      message: vRes.errorMessage || 'Voucher purchase failed.',
    };
  }

  // 4. INSTANT BUNDLES (XpressPortal v2)
  if (normType === 'instant_bundle' && params.planId) {
    const ibRes = await xpressPortal.purchaseInstantBundle({
      packageId: Number(params.planId),
      phone: params.recipient,
    });

    if (ibRes.success || ibRes.status === 'processing') {
      return {
        success: true,
        provider: 'XpressPortal',
        providerReference: ibRes.providerReference || params.reference,
        status: ibRes.status,
        message: `Instant bundle submitted via XpressPortal for ${params.recipient}`,
      };
    }

    return {
      success: false,
      provider: 'XpressPortal',
      providerReference: params.reference,
      status: 'failed',
      message: ibRes.errorMessage || 'Instant bundle order failed.',
    };
  }

  // 5. UNSUPPORTED SERVICE TYPES
  return {
    success: false,
    provider: 'None',
    providerReference: params.reference,
    status: 'failed',
    message: `${normType.toUpperCase()} service is not available on XpressPortal.`,
  };
}
