import { DatamartGHProviderAdapter } from '@/services/providers/DatamartGHProviderAdapter';
import { XpressPortalProviderAdapter } from '@/services/providers/XpressPortalProviderAdapter';

const datamart = new DatamartGHProviderAdapter();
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
  provider: 'DatamartGH' | 'XpressPortal' | 'None';
  providerReference: string;
  status: 'success' | 'processing' | 'failed';
  message: string;
  pins?: string[];
}

/**
 * Universal Service Dispatcher:
 * - Data bundles (`data`) -> DatamartGH exclusively
 * - Airtime, Vouchers (WAEC), Instant Bundles -> XpressPortal v2
 */
export async function dispatchTelecomService(params: DispatchParams): Promise<DispatchResult> {
  const normType = params.serviceType.toLowerCase();
  const network = params.network || 'MTN';

  // 1. REGULAR DATA BUNDLES (DatamartGH only)
  if (normType === 'data') {
    try {
      const dmRes = await datamart.recharge({
        recipient: params.recipient,
        amount: params.amount,
        network,
        serviceType: 'data',
        reference: params.reference,
        planId: params.planId,
        capacity: params.capacity,
      });

      if (dmRes.success || dmRes.status === 'processing') {
        return {
          success: true,
          provider: 'DatamartGH',
          providerReference: dmRes.providerReference || params.reference,
          status: dmRes.status,
          message: dmRes.status === 'success'
            ? `Data bundle successfully delivered to ${params.recipient}`
            : `Data bundle submitted to DatamartGH for ${params.recipient}`,
        };
      }

      return {
        success: false,
        provider: 'DatamartGH',
        providerReference: dmRes.providerReference || params.reference,
        status: 'failed',
        message: dmRes.errorMessage || 'DatamartGH rejected the data bundle order',
      };
    } catch (err: any) {
      console.warn(`[Dispatcher] DatamartGH network exception for ${params.reference}: ${err.message}. Checking status...`);
      try {
        const queryRes = await datamart.queryStatus(params.reference);
        if (queryRes.success || queryRes.status === 'processing') {
          return {
            success: true,
            provider: 'DatamartGH',
            providerReference: queryRes.providerReference || params.reference,
            status: queryRes.status,
            message: `Data bundle order in progress on network for ${params.recipient}`,
          };
        }
        return {
          success: false,
          provider: 'DatamartGH',
          providerReference: queryRes.providerReference || params.reference,
          status: 'failed',
          message: queryRes.errorMessage || 'DatamartGH order failed',
        };
      } catch (queryErr: any) {
        console.error(`[Dispatcher] DatamartGH status query failed (${queryErr.message}). Holding in processing to prevent duplicate charges.`);
        return {
          success: true,
          provider: 'DatamartGH',
          providerReference: params.reference,
          status: 'processing',
          message: 'Data bundle submitted to DatamartGH; confirmation is currently pending verification.',
        };
      }
    }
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

  // 5. UNSUPPORTED BILL / TV TYPES
  return {
    success: false,
    provider: 'None',
    providerReference: params.reference,
    status: 'failed',
    message: `${normType.toUpperCase()} service is not available on active upstream providers.`,
  };
}
