import { ProviderAdapterInterface, RechargeRequest, RechargeResponse } from './ProviderAdapterInterface';

export interface XpressPortalWallet {
  balance: number;
  available: number;
  held: number;
  balanceMinor: string;
  availableMinor: string;
  heldMinor: string;
  currency: string;
}

export interface XpressPortalServiceInfo {
  id: string;
  label: string;
  keyGranted: boolean;
  available: boolean;
  productCount: number;
  place: string | null;
  catalog: string | null;
}

export interface XpressPortalVoucher {
  id: string;
  name: string;
  slug: string;
  description: string;
  priceMinor: string;
  available: number;
}

export interface XpressPortalInstantBundle {
  id: number;
  name: string;
  network: string;
  isFlexi: boolean;
  mode: string;
  priceMinor: string | null;
  payableRatio: number | null;
  minAmountMajor: number | null;
  maxAmountMajor: number | null;
  dataAmount: string | null;
  validity: string | null;
}

/**
 * XpressPortal v2 API Adapter (https://api.xpresportal.app/v2)
 * Handles non-regular-data services: Airtime, Vouchers (WAEC), AFA Registration,
 * Instant Bundles, Service Discovery, and Upstream Balance checks.
 * Regular data bundles remain exclusively on DatamartGH.
 */
export class XpressPortalProviderAdapter implements ProviderAdapterInterface {
  private apiKey: string;
  private baseUrl: string;

  constructor(apiKey?: string, baseUrl?: string) {
    this.apiKey = apiKey || process.env.XPRESSPORTAL_API_KEY || '';
    this.baseUrl = (baseUrl || process.env.XPRESSPORTAL_BASE_URL || 'https://api.xpresportal.app/v2').replace(/\/+$/, '');
  }

  private get headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'x-api-key': this.apiKey,
    };
  }

  public isConfigured(): boolean {
    return Boolean(this.apiKey && !this.apiKey.includes('placeholder') && !this.apiKey.includes('your_xpressportal'));
  }

  /** Format Ghanaian phone numbers to standard 10-digit format (0241234567) */
  private formatPhoneNumber(phone: string): string {
    let cleaned = (phone || '').replace(/\D/g, '');
    if (cleaned.startsWith('233') && cleaned.length === 12) {
      cleaned = '0' + cleaned.substring(3);
    }
    if (cleaned.length === 9 && !cleaned.startsWith('0')) {
      cleaned = '0' + cleaned;
    }
    return cleaned;
  }

  /** Map internal network label to XpressPortal network slug ('mtn' | 'at' | 'telecel') */
  private mapNetwork(network: string): 'mtn' | 'at' | 'telecel' {
    const norm = (network || '').toLowerCase().trim();
    if (norm.includes('telecel') || norm.includes('voda')) return 'telecel';
    if (norm.includes('airtel') || norm.includes('tigo') || norm === 'at') return 'at';
    return 'mtn';
  }

  private async request<T = any>(path: string, body?: unknown): Promise<{ ok: boolean; status: number; json: any; errorMessage?: string }> {
    if (!this.isConfigured()) {
      return { ok: false, status: 503, json: null, errorMessage: 'XpressPortal API key is not configured.' };
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      method: body !== undefined ? 'POST' : 'GET',
      headers: this.headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || json?.success === false) {
      const msg = json?.error?.message || json?.message || `XpressPortal API error (HTTP ${res.status})`;
      return { ok: false, status: res.status, json, errorMessage: msg };
    }

    return { ok: true, status: res.status, json: json as T };
  }

  /** GET /wallet — Check upstream balance in GHS & pesewas */
  async getWalletBalance(): Promise<XpressPortalWallet> {
    if (!this.isConfigured()) {
      return { balance: 0, available: 0, held: 0, balanceMinor: '0', availableMinor: '0', heldMinor: '0', currency: 'GHS' };
    }

    try {
      const res = await this.request('/wallet');
      if (res.ok && res.json?.data) {
        const d = res.json.data;
        return {
          balance: Number(d.balance || 0),
          available: Number(d.available ?? d.balance ?? 0),
          held: Number(d.held || 0),
          balanceMinor: String(d.balanceMinor || '0'),
          availableMinor: String(d.availableMinor || '0'),
          heldMinor: String(d.heldMinor || '0'),
          currency: d.currency || 'GHS',
        };
      }
    } catch (err: any) {
      console.warn('[XpressPortal] getWalletBalance warning:', err.message);
    }
    return { balance: 0, available: 0, held: 0, balanceMinor: '0', availableMinor: '0', heldMinor: '0', currency: 'GHS' };
  }

  /** GET /services — Discover live permissions & active non-data services */
  async getServices(): Promise<{
    accountId: string | null;
    keyPermissions: Record<string, boolean>;
    services: XpressPortalServiceInfo[];
  }> {
    if (!this.isConfigured()) {
      return { accountId: null, keyPermissions: {}, services: [] };
    }

    try {
      const res = await this.request('/services');
      if (res.ok && res.json?.data) {
        return {
          accountId: res.json.data.accountId || null,
          keyPermissions: res.json.data.keyPermissions || {},
          services: Array.isArray(res.json.data.services) ? res.json.data.services : [],
        };
      }
    } catch (err: any) {
      console.warn('[XpressPortal] getServices warning:', err.message);
    }
    return { accountId: null, keyPermissions: {}, services: [] };
  }

  /** POST /airtime — Top up MTN, AirtelTigo, or Telecel airtime */
  async topUpAirtime(params: { network: string; phone: string; amount: number }): Promise<RechargeResponse> {
    const formattedPhone = this.formatPhoneNumber(params.phone);
    const mappedNet = this.mapNetwork(params.network);

    try {
      const res = await this.request('/airtime', {
        network: mappedNet,
        phone: formattedPhone,
        amountMajor: String(params.amount),
      });

      if (!res.ok) {
        return {
          success: false,
          errorMessage: res.errorMessage || 'XpressPortal airtime top-up failed.',
          status: 'failed',
        };
      }

      const d = res.json?.data || {};
      const st = String(d.status || 'pending').toLowerCase();
      return {
        success: true,
        providerReference: d.publicId || '',
        status: st === 'processed' || st === 'completed' || st === 'success' ? 'success' : 'processing',
      };
    } catch (err: any) {
      return {
        success: false,
        errorMessage: err.message || 'Network error calling XpressPortal airtime API.',
        status: 'failed',
      };
    }
  }

  /** GET /vouchers — List WAEC / exam checker voucher types */
  async getVouchers(): Promise<XpressPortalVoucher[]> {
    if (!this.isConfigured()) return [];
    try {
      const res = await this.request('/vouchers');
      return res.ok && Array.isArray(res.json?.data) ? res.json.data : [];
    } catch {
      return [];
    }
  }

  /** POST /vouchers/purchase — Purchase WAEC checker vouchers and retrieve PINs */
  async purchaseVoucher(params: {
    typeId: string;
    qty?: number;
    phone?: string;
    email?: string;
  }): Promise<{
    success: boolean;
    publicId?: string;
    qty?: number;
    priceMinor?: string;
    pins?: string[];
    status?: string;
    errorMessage?: string;
  }> {
    try {
      const payload: Record<string, any> = {
        typeId: params.typeId,
        qty: params.qty || 1,
      };
      if (params.phone) payload.phone = this.formatPhoneNumber(params.phone);
      if (params.email) payload.email = params.email;

      const res = await this.request('/vouchers/purchase', payload);
      if (!res.ok) {
        return { success: false, errorMessage: res.errorMessage || 'Voucher purchase failed.' };
      }

      const d = res.json?.data || {};
      return {
        success: true,
        publicId: d.publicId,
        qty: d.qty,
        priceMinor: d.priceMinor,
        pins: Array.isArray(d.pins) ? d.pins : [],
        status: d.status || 'completed',
      };
    } catch (err: any) {
      return { success: false, errorMessage: err.message || 'Failed to connect to voucher endpoint.' };
    }
  }

  /** POST /afa — Submit AFA registration */
  async submitAfaRegistration(params: {
    name: string;
    phone: string;
    idNumber: string;
    occupation?: string;
    location: string;
    region: string;
    dateOfBirth: string;
  }): Promise<{ success: boolean; publicId?: string; status?: string; priceMinor?: string; errorMessage?: string }> {
    try {
      const res = await this.request('/afa', {
        name: params.name,
        phone: this.formatPhoneNumber(params.phone),
        idNumber: params.idNumber,
        occupation: params.occupation || undefined,
        location: params.location,
        region: params.region,
        dateOfBirth: params.dateOfBirth,
      });

      if (!res.ok) {
        return { success: false, errorMessage: res.errorMessage || 'AFA registration failed.' };
      }

      const d = res.json?.data || {};
      return {
        success: true,
        publicId: d.publicId,
        status: d.status,
        priceMinor: d.priceMinor,
      };
    } catch (err: any) {
      return { success: false, errorMessage: err.message || 'Failed to submit AFA registration.' };
    }
  }

  /** GET /instant-bundles — Fetch Instant Bundles catalog */
  async getInstantBundles(): Promise<{ available: boolean; packages: XpressPortalInstantBundle[] }> {
    if (!this.isConfigured()) return { available: false, packages: [] };
    try {
      const res = await this.request('/instant-bundles');
      if (res.ok && res.json?.data) {
        return {
          available: Boolean(res.json.data.available),
          packages: Array.isArray(res.json.data.packages) ? res.json.data.packages : [],
        };
      }
    } catch {}
    return { available: false, packages: [] };
  }

  /** POST /instant-bundles — Purchase an Instant Bundle */
  async purchaseInstantBundle(params: { packageId: number; phone: string; amountMajor?: string }): Promise<RechargeResponse> {
    try {
      const payload: Record<string, any> = {
        packageId: params.packageId,
        phone: this.formatPhoneNumber(params.phone),
      };
      if (params.amountMajor) payload.amountMajor = params.amountMajor;

      const res = await this.request('/instant-bundles', payload);
      if (!res.ok) {
        return {
          success: false,
          errorMessage: res.errorMessage || 'Instant bundle purchase failed.',
          status: 'failed',
        };
      }
      const d = res.json?.data || {};
      const st = String(d.status || 'pending').toLowerCase();
      return {
        success: true,
        providerReference: d.publicId || '',
        status: st === 'processed' || st === 'completed' ? 'success' : 'processing',
      };
    } catch (err: any) {
      return { success: false, errorMessage: err.message || 'Instant bundle API error.', status: 'failed' };
    }
  }

  /** ProviderAdapterInterface.recharge — Supports airtime & instant bundles/vouchers (never regular data) */
  async recharge(request: RechargeRequest): Promise<RechargeResponse> {
    if (request.serviceType === 'airtime') {
      return this.topUpAirtime({
        network: request.network,
        phone: request.recipient,
        amount: request.amount,
      });
    }

    if (request.serviceType === 'bill' && request.planId) {
      const vRes = await this.purchaseVoucher({
        typeId: String(request.planId),
        qty: 1,
        phone: request.recipient,
      });
      if (vRes.success) {
        return {
          success: true,
          providerReference: vRes.publicId || request.reference,
          status: 'success',
        };
      }
      return {
        success: false,
        errorMessage: vRes.errorMessage || 'Voucher purchase failed.',
        status: 'failed',
      };
    }

    return {
      success: false,
      errorMessage: 'XpressPortal handles airtime, vouchers, AFA, and instant bundles only (regular data bundles use DatamartGH).',
      status: 'failed',
    };
  }

  /** Query order status by publicId (AIR_* -> /airtime/:id, IB_* -> /instant-bundles/:id, AFA_* -> /afa/:id) */
  async queryStatus(providerReference: string): Promise<RechargeResponse> {
    if (!this.isConfigured() || !providerReference) {
      return { success: false, providerReference, status: 'processing', errorMessage: 'Missing reference or API key' };
    }

    const ref = providerReference.trim();
    const path = ref.startsWith('IB_')
      ? `/instant-bundles/${encodeURIComponent(ref)}`
      : ref.startsWith('AFA_')
        ? `/afa/${encodeURIComponent(ref)}`
        : `/airtime/${encodeURIComponent(ref)}`;

    try {
      const res = await this.request(path);
      if (!res.ok || !res.json?.data) {
        return {
          success: false,
          providerReference: ref,
          errorMessage: res.errorMessage || 'Unable to query XpressPortal order status.',
          status: 'processing',
        };
      }

      const st = String(res.json.data.status || '').toLowerCase();
      const isSuccess = st === 'processed' || st === 'completed' || st === 'registered' || st === 'success';
      const isFailed = st === 'failed' || st === 'cancelled' || st === 'rejected';
      return {
        success: isSuccess,
        providerReference: ref,
        errorMessage: isFailed ? 'Order failed on XpressPortal' : undefined,
        status: isSuccess ? 'success' : isFailed ? 'failed' : 'processing',
      };
    } catch (err: any) {
      return { success: false, providerReference: ref, errorMessage: err.message, status: 'processing' };
    }
  }
}
