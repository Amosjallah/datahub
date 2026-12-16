import { ProviderAdapterInterface, RechargeRequest, RechargeResponse } from './ProviderAdapterInterface';
import { calculateTierPrices, dataServices } from '@/lib/servicesData';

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

export interface XpressPortalCatalogPackage {
  id: string;
  sizeLabel: string;
  volumeMb: number;
  priceMinor: string;
}

export interface XpressPortalCatalogOffer {
  id: string;
  slug: string;
  offerSlug: string;
  name: string;
  network: string;
  kind: string;
  description?: string;
  packages: XpressPortalCatalogPackage[];
}

export interface XpressPortalPlan {
  id: string | number;
  name: string;
  network: string;
  volume: string;
  capacity: string;
  price: number;
  supplierPrice: number;
  retailPrice: number;
  agentPrice: number;
  apiPrice: number;
  offerSlug?: string;
  type: 'data';
  inStock: boolean;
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

const PREFERRED_OFFERS: Record<'MTN' | 'Telecel' | 'AirtelTigo', string[]> = {
  MTN: ['mtn_express_data', 'mtn_new_numbers', 'mtn_master_beneficiary_portal', 'mtn_fastest'],
  Telecel: ['telecel_group_share_portal'],
  AirtelTigo: ['airteltigo_ishare_portal', 'airteltigo_bigtime_portal'],
};

/**
 * XpressPortal v2 API Adapter (https://api.xpresportal.app/v2)
 * Handles ALL active upstream services:
 * - Data bundles (`GET /catalog`, `POST /beneficiary-check`, `POST /orders`)
 * - Airtime (`POST /airtime`)
 * - Vouchers / WAEC (`GET /vouchers`, `POST /vouchers/purchase`)
 * - AFA Registration (`POST /afa`)
 * - Instant Bundles (`GET/POST /instant-bundles`)
 * - Service Discovery & Upstream Balance Checks (`GET /services`, `GET /wallet`)
 */
export class XpressPortalProviderAdapter implements ProviderAdapterInterface {
  private apiKey: string;
  private baseUrl: string;
  private cachedOffers: XpressPortalCatalogOffer[] | null = null;
  private lastOffersFetch = 0;
  private cachedServices: {
    accountId: string | null;
    keyPermissions: Record<string, boolean>;
    services: XpressPortalServiceInfo[];
  } | null = null;
  private lastServicesFetch = 0;
  private lastRequestError: string | null = null;

  constructor(apiKey?: string, baseUrl?: string) {
    this.apiKey = (apiKey || process.env.XPRESSPORTAL_API_KEY || '').trim();
    this.baseUrl = (baseUrl || process.env.XPRESSPORTAL_BASE_URL || 'https://api.xpresportal.app/v2').trim().replace(/\/+$/, '');
  }

  private get headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'FA-Digital-VTU/2.0',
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

  /** Map internal network label to XpressPortal slug ('mtn' | 'at' | 'telecel') */
  private mapNetworkSlug(network: string): 'mtn' | 'at' | 'telecel' {
    const norm = (network || '').toLowerCase().trim();
    if (norm.includes('telecel') || norm.includes('voda')) return 'telecel';
    if (norm.includes('airtel') || norm.includes('tigo') || norm === 'at') return 'at';
    return 'mtn';
  }

  /** Map internal network label to display name ('MTN' | 'Telecel' | 'AirtelTigo') */
  private normalizeNetworkName(network: string): 'MTN' | 'Telecel' | 'AirtelTigo' {
    const slug = this.mapNetworkSlug(network);
    if (slug === 'telecel') return 'Telecel';
    if (slug === 'at') return 'AirtelTigo';
    return 'MTN';
  }

  private async request<T = any>(path: string, body?: unknown): Promise<{ ok: boolean; status: number; json: any; errorMessage?: string }> {
    if (!this.isConfigured()) {
      return { ok: false, status: 503, json: null, errorMessage: 'XpressPortal API key is not configured.' };
    }

    const isReadOnly = body === undefined;
    const maxAttempts = isReadOnly ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;

      try {
        const res = await fetch(`${this.baseUrl}${path}`, {
          method: isReadOnly ? 'GET' : 'POST',
          headers: this.headers,
          body: !isReadOnly ? JSON.stringify(body) : undefined,
          cache: 'no-store',
          signal: controller?.signal,
        });
        if (timer) clearTimeout(timer);

        const json = await res.json().catch(() => null);
        if (!res.ok || json?.success === false) {
          const msg = json?.error?.message || json?.message || `XpressPortal API error (HTTP ${res.status})`;
          this.lastRequestError = msg;

          // Retry once on transient GET errors (429 / 5xx)
          if (isReadOnly && attempt < maxAttempts && (res.status === 429 || res.status >= 500)) {
            await new Promise((r) => setTimeout(r, 350));
            continue;
          }
          return { ok: false, status: res.status, json, errorMessage: msg };
        }

        this.lastRequestError = null;
        return { ok: true, status: res.status, json: json as T };
      } catch (err: any) {
        if (timer) clearTimeout(timer);
        const errMsg = err?.name === 'AbortError' ? 'XpressPortal request timed out' : (err?.message || 'Network fetch failed');
        this.lastRequestError = errMsg;
        if (isReadOnly && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 350));
          continue;
        }
        return { ok: false, status: 503, json: null, errorMessage: errMsg };
      }
    }

    return { ok: false, status: 503, json: null, errorMessage: this.lastRequestError || 'Unable to reach XpressPortal' };
  }

  /** GET /wallet — Check upstream balance in GHS & pesewas */
  async getWalletBalance(): Promise<XpressPortalWallet & { reachable?: boolean; errorMessage?: string }> {
    if (!this.isConfigured()) {
      return { balance: 0, available: 0, held: 0, balanceMinor: '0', availableMinor: '0', heldMinor: '0', currency: 'GHS', reachable: false, errorMessage: 'Missing XpressPortal API key' };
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
          reachable: true,
        };
      }
      return { balance: 0, available: 0, held: 0, balanceMinor: '0', availableMinor: '0', heldMinor: '0', currency: 'GHS', reachable: false, errorMessage: res.errorMessage };
    } catch (err: any) {
      console.warn('[XpressPortal] getWalletBalance warning:', err.message);
      return { balance: 0, available: 0, held: 0, balanceMinor: '0', availableMinor: '0', heldMinor: '0', currency: 'GHS', reachable: false, errorMessage: err.message };
    }
  }

  /** GET /services — Discover live permissions & service availability (cached 60s with fallback) */
  async getServices(forceRefresh = false): Promise<{
    accountId: string | null;
    keyPermissions: Record<string, boolean>;
    services: XpressPortalServiceInfo[];
    errorMessage?: string;
  }> {
    if (!this.isConfigured()) {
      return { accountId: null, keyPermissions: {}, services: [], errorMessage: 'XpressPortal API key is not configured.' };
    }

    const now = Date.now();
    if (!forceRefresh && this.cachedServices && this.cachedServices.services.length > 0 && now - this.lastServicesFetch < 60000) {
      return this.cachedServices;
    }

    try {
      const res = await this.request('/services');
      if (res.ok && res.json?.data) {
        const parsed = {
          accountId: res.json.data.accountId || null,
          keyPermissions: res.json.data.keyPermissions || {},
          services: Array.isArray(res.json.data.services) ? res.json.data.services : [],
        };
        if (parsed.services.length > 0) {
          this.cachedServices = parsed;
          this.lastServicesFetch = now;
        }
        return parsed;
      }
      if (this.cachedServices && this.cachedServices.services.length > 0) {
        return this.cachedServices;
      }
      return { accountId: null, keyPermissions: {}, services: [], errorMessage: res.errorMessage };
    } catch (err: any) {
      console.warn('[XpressPortal] getServices warning:', err.message);
      if (this.cachedServices && this.cachedServices.services.length > 0) {
        return this.cachedServices;
      }
      return { accountId: null, keyPermissions: {}, services: [], errorMessage: err.message };
    }
  }

  /** GET /catalog — Fetch data offers & packages (cached 60s) */
  async getCatalogOffers(forceRefresh = false): Promise<XpressPortalCatalogOffer[]> {
    if (!this.isConfigured()) return [];

    const now = Date.now();
    if (!forceRefresh && this.cachedOffers && this.cachedOffers.length > 0 && now - this.lastOffersFetch < 60000) {
      return this.cachedOffers;
    }

    try {
      const res = await this.request('/catalog');
      const offers = res.ok && Array.isArray(res.json?.data?.offers) ? res.json.data.offers : [];
      if (offers.length > 0) {
        this.cachedOffers = offers;
        this.lastOffersFetch = now;
      }
      return offers;
    } catch (err: any) {
      console.warn('[XpressPortal] getCatalogOffers warning:', err.message);
      return this.cachedOffers || [];
    }
  }

  /** Build unified data plans list with tier pricing from live XpressPortal catalog */
  async getPlans(): Promise<XpressPortalPlan[]> {
    const offers = await this.getCatalogOffers();
    if (offers.length === 0) {
      return dataServices.map((s) => ({
        id: s.id,
        name: `${s.volume} ${s.network}`,
        network: s.network,
        volume: s.volume || `${s.capacity}GB`,
        capacity: s.capacity || String(s.volume || '').replace(/\D/g, ''),
        price: s.supplier_price ?? s.retail_price,
        supplierPrice: s.supplier_price ?? s.retail_price,
        retailPrice: s.retail_price,
        agentPrice: s.agent_price,
        apiPrice: s.api_price,
        type: 'data',
        inStock: true,
      }));
    }

    const seen = new Map<string, XpressPortalPlan>();

    for (const net of ['MTN', 'Telecel', 'AirtelTigo'] as const) {
      const preferred = PREFERRED_OFFERS[net];
      const netOffers = offers
        .filter((o) => o.kind === 'data' && this.normalizeNetworkName(o.network) === net)
        .sort((a, b) => {
          const ia = preferred.indexOf(a.offerSlug || a.slug);
          const ib = preferred.indexOf(b.offerSlug || b.slug);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });

      for (const offer of netOffers) {
        for (const pkg of offer.packages || []) {
          const gbMatch = pkg.sizeLabel.match(/(\d+(?:\.\d+)?)\s*GB/i);
          if (!gbMatch) continue;
          const cap = gbMatch[1];
          const dedupeKey = `${net}_${cap}GB`;
          if (seen.has(dedupeKey)) continue;

          const supplier = Number(pkg.priceMinor || 0) / 100;
          if (!supplier || supplier <= 0) continue;

          const prefix = net === 'MTN' ? 'MTN' : net === 'Telecel' ? 'TEL' : 'AT';
          const staticMatch = dataServices.find((s) => s.id === `${prefix}_${cap}GB`);
          const tiers = staticMatch
            ? {
                supplier_price: supplier,
                retail_price: staticMatch.retail_price,
                agent_price: staticMatch.agent_price,
                api_price: staticMatch.api_price,
              }
            : calculateTierPrices(supplier);

          seen.set(dedupeKey, {
            id: staticMatch?.id || `${prefix}_${cap}GB`,
            name: `${cap}GB ${net}`,
            network: net,
            volume: `${cap}GB`,
            capacity: cap,
            price: tiers.supplier_price,
            supplierPrice: tiers.supplier_price,
            retailPrice: tiers.retail_price,
            agentPrice: tiers.agent_price,
            apiPrice: tiers.api_price,
            offerSlug: offer.offerSlug || offer.slug,
            type: 'data',
            inStock: true,
          });
        }
      }
    }

    return Array.from(seen.values()).sort((a, b) => {
      if (a.network !== b.network) return a.network.localeCompare(b.network);
      return Number(a.capacity) - Number(b.capacity);
    });
  }

  /** Extract normalized GB label like "1GB" or "10GB" */
  private extractSizeLabel(capacity?: string | number, planId?: string | number, amount?: number, network?: string): string | null {
    if (capacity !== undefined && capacity !== null && String(capacity).trim()) {
      const m = String(capacity).match(/(\d+(?:\.\d+)?)/);
      if (m) return `${m[1]}GB`;
    }
    if (planId !== undefined && planId !== null && String(planId).trim()) {
      const m = String(planId).match(/(\d+(?:\.\d+)?)\s*(?:GB)?/i);
      if (m) return `${m[1]}GB`;
    }
    if (amount && network) {
      const normNet = this.normalizeNetworkName(network);
      const candidates = dataServices.filter((s) => s.network === normNet);
      let best = candidates[0];
      let bestDiff = Infinity;
      for (const s of candidates) {
        const diff = Math.min(
          Math.abs(s.retail_price - amount),
          Math.abs(s.agent_price - amount),
          Math.abs(s.api_price - amount),
          Math.abs((s.supplier_price ?? s.retail_price) - amount)
        );
        if (diff < bestDiff) {
          bestDiff = diff;
          best = s;
        }
      }
      if (best?.capacity) return `${best.capacity}GB`;
    }
    return null;
  }

  /** POST /beneficiary-check — Verify recipient number eligibility for an offer */
  async checkBeneficiary(phone: string, offerSlug: string): Promise<{ eligible: boolean; code?: string | null; reason?: string | null }> {
    try {
      const res = await this.request('/beneficiary-check', {
        phones: [this.formatPhoneNumber(phone)],
        offerSlug,
      });
      if (res.ok && Array.isArray(res.json?.data?.results) && res.json.data.results.length > 0) {
        const r = res.json.data.results[0];
        return {
          eligible: Boolean(r.eligible),
          code: r.code || null,
          reason: r.reason || null,
        };
      }
    } catch {}
    return { eligible: true };
  }

  /**
   * Resolve the best eligible catalog offer + exact package for a data purchase.
   * Checks live /catalog, verifies exact sizeLabel exists, and runs /beneficiary-check.
   */
  async resolveDataOrderTarget(params: {
    network: string;
    recipient: string;
    capacity?: string | number;
    planId?: string | number;
    amount?: number;
  }): Promise<{
    ok: boolean;
    offerSlug?: string;
    offerName?: string;
    sizeLabel?: string;
    wholesaleGHS?: number;
    errorMessage?: string;
  }> {
    const normNet = this.normalizeNetworkName(params.network);
    const sizeLabel = this.extractSizeLabel(params.capacity, params.planId, params.amount, normNet);
    if (!sizeLabel) {
      return { ok: false, errorMessage: `Unable to determine data bundle size for ${normNet}.` };
    }

    const offers = await this.getCatalogOffers();
    const preferredOrder = PREFERRED_OFFERS[normNet];

    const matchingOffers = offers
      .filter((o) => o.kind === 'data' && this.normalizeNetworkName(o.network) === normNet)
      .map((offer) => ({
        offer,
        pkg: (offer.packages || []).find((p) => p.sizeLabel.toUpperCase() === sizeLabel.toUpperCase()),
      }))
      .filter((entry) => Boolean(entry.pkg))
      .sort((a, b) => {
        const ia = preferredOrder.indexOf(a.offer.offerSlug || a.offer.slug);
        const ib = preferredOrder.indexOf(b.offer.offerSlug || b.offer.slug);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });

    if (matchingOffers.length === 0) {
      return {
        ok: false,
        errorMessage: `${normNet} ${sizeLabel} is not available in XpressPortal catalog.`,
      };
    }

    let lastReason = '';
    for (const candidate of matchingOffers) {
      const slug = candidate.offer.offerSlug || candidate.offer.slug;
      const check = await this.checkBeneficiary(params.recipient, slug);
      if (check.eligible) {
        return {
          ok: true,
          offerSlug: slug,
          offerName: candidate.offer.name,
          sizeLabel: candidate.pkg!.sizeLabel,
          wholesaleGHS: Number(candidate.pkg!.priceMinor || 0) / 100,
        };
      }
      lastReason = check.reason || `${params.recipient} is not eligible on ${candidate.offer.name}`;
    }

    return {
      ok: false,
      errorMessage: lastReason || `Recipient ${params.recipient} is not eligible for ${normNet} ${sizeLabel} right now.`,
    };
  }

  /**
   * Pre-flight validation BEFORE taking customer money on Paystack:
   * checks key config, service availability, catalog/eligibility, and XpressPortal wallet balance.
   */
  async preCheckOrder(params: {
    serviceType: string;
    network: string;
    recipient: string;
    amount: number;
    capacity?: string | number;
    planId?: string | number;
    recipientCount?: number;
  }): Promise<{ ok: boolean; message?: string }> {
    if (!this.isConfigured()) {
      return { ok: false, message: 'XpressPortal API key is not configured on the server.' };
    }

    const [svcData, wallet] = await Promise.all([this.getServices(), this.getWalletBalance()]);
    const hasServiceList = Array.isArray(svcData.services) && svcData.services.length > 0;
    const walletReachable = Boolean(wallet.reachable);

    // Only abort on upstream unreachability if BOTH /services and /wallet could not reach XpressPortal
    if (!hasServiceList && !walletReachable) {
      const detail = svcData.errorMessage || wallet.errorMessage || this.lastRequestError;
      return {
        ok: false,
        message: detail
          ? `Unable to reach XpressPortal (${detail}). Please try again shortly.`
          : 'Unable to reach XpressPortal service status. Please try again shortly.',
      };
    }

    const norm = params.serviceType.toLowerCase();

    if (norm === 'data') {
      if (hasServiceList) {
        const ordersSvc = svcData.services.find((s) => s.id === 'orders');
        if (!ordersSvc?.keyGranted || !ordersSvc?.available) {
          return { ok: false, message: 'Data bundles are currently unavailable on XpressPortal. Your account was not charged.' };
        }
      }

      const target = await this.resolveDataOrderTarget({
        network: params.network,
        recipient: params.recipient,
        capacity: params.capacity,
        planId: params.planId,
        amount: params.amount,
      });

      if (!target.ok) {
        return { ok: false, message: `${target.errorMessage} Your account was not charged.` };
      }

      const count = Math.max(1, params.recipientCount || 1);
      const requiredWholesale = (target.wholesaleGHS || 0) * count;
      if (walletReachable && wallet.available < requiredWholesale) {
        return {
          ok: false,
          message: `Insufficient upstream XpressPortal balance (available: GH₵${wallet.available.toFixed(2)}, required: GH₵${requiredWholesale.toFixed(2)}). Your account was not charged.`,
        };
      }

      return { ok: true };
    }

    if (norm === 'airtime') {
      if (hasServiceList) {
        const airtimeSvc = svcData.services.find((s) => s.id === 'airtime');
        // Note: XpressPortal GET /v2/services reports productCount=0 & available=false for free-form airtime
        // even when keyGranted & keyPermissions.airtime are true and POST /v2/airtime is active.
        const hasPermission = Boolean(airtimeSvc?.keyGranted || svcData.keyPermissions?.airtime);
        if (!hasPermission) {
          return { ok: false, message: 'Airtime top-up permission is not enabled for this XpressPortal API key. Your account was not charged.' };
        }
      }

      const formattedPhone = this.formatPhoneNumber(params.recipient || '');
      if (!/^0\d{9}$/.test(formattedPhone)) {
        return { ok: false, message: 'Enter a valid 10-digit Ghana phone number for airtime (e.g. 0241234567). Your account was not charged.' };
      }

      if (!params.amount || isNaN(params.amount) || params.amount < 1 || params.amount > 5000) {
        return { ok: false, message: 'Airtime amount must be between GH₵1.00 and GH₵5,000.00. Your account was not charged.' };
      }

      if (walletReachable && wallet.available < params.amount) {
        return {
          ok: false,
          message: `Insufficient upstream XpressPortal balance (GH₵${wallet.available.toFixed(2)}) for this GH₵${params.amount.toFixed(2)} airtime order. Your account was not charged.`,
        };
      }
      return { ok: true };
    }

    if (norm === 'voucher' || norm.startsWith('bill')) {
      if (hasServiceList) {
        const voucherSvc = svcData.services.find((s) => s.id === 'vouchers');
        if (!voucherSvc?.keyGranted || !voucherSvc?.available) {
          return { ok: false, message: 'Voucher service is currently unavailable on XpressPortal.' };
        }
      }
      if (walletReachable && wallet.available < params.amount) {
        return {
          ok: false,
          message: `Insufficient upstream XpressPortal balance (GH₵${wallet.available.toFixed(2)}). Your account was not charged.`,
        };
      }
      return { ok: true };
    }

    if (norm === 'instant_bundle') {
      if (hasServiceList) {
        const ibSvc = svcData.services.find((s) => s.id === 'instant_bundles');
        if (!ibSvc?.keyGranted || !ibSvc?.available) {
          return { ok: false, message: 'Instant Bundles are currently unavailable on XpressPortal.' };
        }
      }
      return { ok: true };
    }

    return { ok: false, message: `Unsupported service type: ${params.serviceType}` };
  }

  /** POST /orders — Place a data bundle order on XpressPortal v2 */
  async placeDataOrder(params: {
    network: string;
    phone: string;
    amount: number;
    capacity?: string | number;
    planId?: string | number;
  }): Promise<RechargeResponse> {
    const formattedPhone = this.formatPhoneNumber(params.phone);
    const resolved = await this.resolveDataOrderTarget({
      network: params.network,
      recipient: formattedPhone,
      capacity: params.capacity,
      planId: params.planId,
      amount: params.amount,
    });

    if (!resolved.ok || !resolved.offerSlug || !resolved.sizeLabel) {
      return {
        success: false,
        errorMessage: resolved.errorMessage || 'Could not resolve matching data bundle on XpressPortal.',
        status: 'failed',
      };
    }

    try {
      const res = await this.request('/orders', {
        msisdn: formattedPhone,
        data: resolved.sizeLabel,
        offerSlug: resolved.offerSlug,
      });

      if (!res.ok) {
        return {
          success: false,
          errorMessage: res.errorMessage || 'XpressPortal rejected the data order.',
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
        errorMessage: err.message || 'Network error calling XpressPortal data orders API.',
        status: 'failed',
      };
    }
  }

  /** POST /airtime — Top up MTN, AirtelTigo, or Telecel airtime */
  async topUpAirtime(params: { network: string; phone: string; amount: number }): Promise<RechargeResponse> {
    const formattedPhone = this.formatPhoneNumber(params.phone);
    const mappedNet = this.mapNetworkSlug(params.network);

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

  /** ProviderAdapterInterface.recharge — Unified XpressPortal handler */
  async recharge(request: RechargeRequest): Promise<RechargeResponse> {
    if (request.serviceType === 'data') {
      return this.placeDataOrder({
        network: request.network,
        phone: request.recipient,
        amount: request.amount,
        capacity: request.capacity,
        planId: request.planId,
      });
    }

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
      errorMessage: `Unsupported service type on XpressPortal: ${request.serviceType}`,
      status: 'failed',
    };
  }

  /** Query order status by publicId (ORD_ -> /orders/:id, AIR_ -> /airtime/:id, IB_ -> /instant-bundles/:id, AFA_ -> /afa/:id) */
  async queryStatus(providerReference: string): Promise<RechargeResponse> {
    if (!this.isConfigured() || !providerReference) {
      return { success: false, providerReference, status: 'processing', errorMessage: 'Missing reference or API key' };
    }

    const ref = providerReference.trim();
    const path = ref.startsWith('ORD_')
      ? `/orders/${encodeURIComponent(ref)}`
      : ref.startsWith('IB_')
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
