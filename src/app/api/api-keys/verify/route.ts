import { NextResponse } from 'next/server';
import { verifyApiKeyByToken } from '@/lib/apiKeysStore';

async function handleVerify(token: string) {
  const result = await verifyApiKeyByToken(token);
  if (!result.success || !result.record) {
    return NextResponse.json(
      { success: false, message: result.message || 'Invalid or expired verification token.' },
      { status: 400 }
    );
  }

  return NextResponse.json({
    success: true,
    alreadyVerified: Boolean(result.alreadyVerified),
    message: result.alreadyVerified
      ? 'Your email is already verified. Here is your API key.'
      : 'Email verified! Your API key has been generated and is now active.',
    data: {
      id: result.record.id,
      businessName: result.record.businessName,
      email: result.record.email,
      phone: result.record.phone,
      status: result.record.status,
      emailVerified: result.record.emailVerified,
      apiKey: result.record.key,
      createdAt: result.record.createdAt,
      verifiedAt: result.record.verifiedAt,
    },
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token') || '';
  return handleVerify(token);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    return handleVerify(String(body?.token || ''));
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid request body.' }, { status: 400 });
  }
}
