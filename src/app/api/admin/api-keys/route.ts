import { NextResponse } from 'next/server';
import { listApiKeyRecords, maskApiKey, updateApiKeyStatus, ApiKeyStatus } from '@/lib/apiKeysStore';

export async function GET() {
  try {
    const records = await listApiKeyRecords();
    const formatted = records.map((r) => ({
      id: r.id,
      businessName: r.businessName,
      email: r.email,
      phone: r.phone,
      status: r.status,
      emailVerified: r.emailVerified,
      maskedKey: maskApiKey(r.key),
      createdAt: r.createdAt,
      verifiedAt: r.verifiedAt,
      lastUsedAt: r.lastUsedAt || null,
    }));

    return NextResponse.json({
      success: true,
      summary: {
        total: formatted.length,
        active: formatted.filter((r) => r.status === 'active').length,
        pending: formatted.filter((r) => r.status === 'pending_verification').length,
        revoked: formatted.filter((r) => r.status === 'revoked').length,
      },
      data: formatted,
    });
  } catch (err: any) {
    console.error('[Admin API Keys GET Error]:', err);
    return NextResponse.json(
      { success: false, message: err?.message || 'Failed to load API key requests.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const id = String(body?.id || '').trim();
    const status = String(body?.status || '').trim() as ApiKeyStatus;

    if (!id || !['active', 'revoked'].includes(status)) {
      return NextResponse.json(
        { success: false, message: 'Valid record id and status (active or revoked) are required.' },
        { status: 400 }
      );
    }

    const updated = await updateApiKeyStatus(id, status);
    if (!updated) {
      return NextResponse.json(
        { success: false, message: 'API key record not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        id: updated.id,
        status: updated.status,
      },
    });
  } catch (err: any) {
    console.error('[Admin API Keys PATCH Error]:', err);
    return NextResponse.json(
      { success: false, message: err?.message || 'Failed to update API key status.' },
      { status: 500 }
    );
  }
}
