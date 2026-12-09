export interface ServiceItem {
  id: string;
  name: string;
  type: 'data' | 'airtime' | 'bill' | 'tv';
  network: string;
  volume?: string;
  capacity?: string;
  supplier_price?: number;
  retail_price: number;
  agent_price: number;
  api_price: number;
  validity?: string;
  status: string;
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export const PRICING_MARKUPS = {
  api: 0.05,      // +5%
  agent: 0.10,    // +10%
  customer: 0.20, // +20%
} as const;

export function calculateTierPrices(supplierPrice: number) {
  return {
    supplier_price: round2(supplierPrice),
    api_price: round2(supplierPrice * (1 + PRICING_MARKUPS.api)),
    agent_price: round2(supplierPrice * (1 + PRICING_MARKUPS.agent)),
    retail_price: round2(supplierPrice * (1 + PRICING_MARKUPS.customer)),
  };
}

function buildDataBundle(
  id: string,
  network: 'MTN' | 'Telecel' | 'AirtelTigo',
  gb: number,
  supplierPrice: number
): ServiceItem {
  const volume = `${gb}GB`;
  return {
    id,
    name: `${network} Data ${volume}`,
    type: 'data',
    network,
    volume,
    capacity: String(gb),
    ...calculateTierPrices(supplierPrice),
    validity: 'Non-Expiry',
    status: 'available',
  };
}

// Authoritative catalog aligned with XpressPortal v2 (/v2/catalog)
// MTN (mtn_express_data / mtn_new_numbers / mtn_fastest)
const MTN_BUNDLES: Array<[number, number]> = [
  [1, 3.95],
  [2, 7.90],
  [3, 11.85],
  [4, 15.80],
  [5, 19.75],
  [6, 23.70],
  [8, 31.60],
  [10, 39.50],
  [15, 59.25],
  [20, 79.00],
  [25, 98.75],
  [30, 118.50],
  [40, 158.00],
  [50, 197.50],
];

// Telecel (telecel_group_share_portal)
const TELECEL_BUNDLES: Array<[number, number]> = [
  [5, 18.50],
  [10, 37.00],
  [15, 54.00],
  [20, 73.00],
  [25, 90.00],
  [30, 107.00],
  [40, 144.00],
  [50, 179.00],
  [100, 353.00],
];

// AirtelTigo (airteltigo_ishare_portal)
const AIRTELTIGO_BUNDLES: Array<[number, number]> = [
  [1, 3.70],
  [2, 7.40],
  [3, 11.10],
  [4, 14.80],
  [5, 18.50],
  [6, 22.20],
  [7, 25.90],
  [8, 29.60],
  [9, 33.30],
  [10, 37.00],
  [12, 44.40],
  [15, 55.50],
  [20, 74.00],
  [25, 92.50],
  [30, 111.00],
  [40, 148.00],
  [50, 185.00],
  [100, 370.00],
];

export const dataServices: ServiceItem[] = [
  ...MTN_BUNDLES.map(([gb, price]) => buildDataBundle(`MTN_${gb}GB`, 'MTN', gb, price)),
  ...TELECEL_BUNDLES.map(([gb, price]) => buildDataBundle(`TEL_${gb}GB`, 'Telecel', gb, price)),
  ...AIRTELTIGO_BUNDLES.map(([gb, price]) => buildDataBundle(`AT_${gb}GB`, 'AirtelTigo', gb, price)),
];

export const allServices: ServiceItem[] = [...dataServices];
