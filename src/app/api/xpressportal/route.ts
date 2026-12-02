import { NextResponse } from 'next/server';
import { XpressPortalProviderAdapter } from '@/services/providers/XpressPortalProviderAdapter';
import { DatamartGHProviderAdapter } from '@/services/providers/DatamartGHProviderAdapter';

const xpressPortal = new XpressPortalProviderAdapter();
const datamart = new DatamartGHProviderAdapter();

// GET: fetch live XpressPortal balance, enabled services, vouchers, instant bundles & DatamartGH balance
export async function GET() {
  try {
    const [xpWalletRes, xpServicesRes, xpVouchersRes, xpInstantRes, dmWalletRes] = await Promise.allSettled([
      xpressPortal.getWalletBalance(),
      xpressPortal.getServices(),
      xpressPortal.getVouchers(),
      xpressPortal.getInstantBundles(),
      datamart.getWalletBalance(),
    ]);

    return NextResponse.json({
      success: true,
      xpressPortal: {
        configured: xpressPortal.isConfigured(),
        wallet: xpWalletRes.status === 'fulfilled' ? xpWalletRes.value : null,
        services: xpServicesRes.status === 'fulfilled' ? xpServicesRes.value : null,
        vouchers: xpVouchersRes.status === 'fulfilled' ? xpVouchersRes.value : [],
        instantBundles: xpInstantRes.status === 'fulfilled'
          ? { available: xpInstantRes.value.available, count: xpInstantRes.value.packages.length }
          : { available: false, count: 0 },
      },
      datamartGH: {
        wallet: dmWalletRes.status === 'fulfilled' ? dmWalletRes.value : null,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

// POST: invoke XpressPortal non-data services (AFA registration, Vouchers, Instant Bundles)
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'afa') {
      const { name, phone, idNumber, occupation, location, region, dateOfBirth } = body;
      if (!name || !phone || !idNumber || !location || !region || !dateOfBirth) {
        return NextResponse.json(
          { success: false, message: 'name, phone, idNumber, location, region, and dateOfBirth are required.' },
          { status: 400 }
        );
      }
      const res = await xpressPortal.submitAfaRegistration({
        name,
        phone,
        idNumber,
        occupation,
        location,
        region,
        dateOfBirth,
      });
      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    if (action === 'voucher') {
      const { typeId, qty, phone, email } = body;
      if (!typeId) {
        return NextResponse.json({ success: false, message: 'typeId is required.' }, { status: 400 });
      }
      const res = await xpressPortal.purchaseVoucher({ typeId, qty: Number(qty) || 1, phone, email });
      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    if (action === 'instant_bundle') {
      const { packageId, phone, amountMajor } = body;
      if (!packageId || !phone) {
        return NextResponse.json({ success: false, message: 'packageId and phone are required.' }, { status: 400 });
      }
      const res = await xpressPortal.purchaseInstantBundle({
        packageId: Number(packageId),
        phone,
        amountMajor: amountMajor ? String(amountMajor) : undefined,
      });
      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    return NextResponse.json({ success: false, message: 'Unsupported XpressPortal action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message || 'Server error' }, { status: 500 });
  }
}
