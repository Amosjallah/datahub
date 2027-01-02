import { NextResponse } from 'next/server';
import { createAdminClient, isSupabaseConfigured } from '@/lib/supabase';
import { createApiKeyRequest } from '@/lib/apiKeysStore';
import { sendEmail } from '@/lib/email';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const businessName = String(body?.businessName || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    const phone = String(body?.phone || '').trim();

    if (!businessName) {
      return NextResponse.json(
        { success: false, message: 'Business name is required.' },
        { status: 400 }
      );
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, message: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    if (!password || password.length < 6) {
      return NextResponse.json(
        { success: false, message: 'Password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    if (!phone || phone.replace(/\D/g, '').length < 9) {
      return NextResponse.json(
        { success: false, message: 'Please enter a valid phone number.' },
        { status: 400 }
      );
    }

    // Optionally link/create Supabase Auth user so password is securely managed by Supabase
    let linkedUserId: string | null = null;
    if (isSupabaseConfigured()) {
      try {
        const supabase = createAdminClient();
        const { data: authData, error: authErr } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: businessName,
              business_name: businessName,
              phone,
              role: 'api_partner',
            },
          },
        });

        if (!authErr && authData?.user) {
          linkedUserId = authData.user.id;
          // Ensure wallet & user profile rows exist
          await supabase.from('users').upsert(
            {
              id: authData.user.id,
              email,
              full_name: businessName,
              phone,
              role: 'api_partner',
            },
            { onConflict: 'id' }
          );
          await supabase.from('wallets').upsert(
            {
              user_id: authData.user.id,
              currency: 'GHS',
              cached_balance: 0.0,
            },
            { onConflict: 'user_id' }
          );
        }
      } catch (err) {
        console.warn('[API Key Request] Supabase user link notice:', err);
      }
    }

    const record = await createApiKeyRequest({
      businessName,
      email,
      phone,
      userId: linkedUserId,
    });

    const origin =
      request.headers.get('origin') ||
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      'http://localhost:3000';
    const verificationUrl = `${origin}/api-keys/verify?token=${encodeURIComponent(
      record.verificationToken || ''
    )}`;

    const emailResult = await sendEmail({
      to: email,
      subject: `Verify your email to generate your API Key — ${businessName}`,
      text: `Hello ${businessName},\n\nClick the link below to verify your email and automatically generate your API Key:\n\n${verificationUrl}\n\nIf you did not request this, you can safely ignore this email.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #0F172A; color: #F8FAFC; border-radius: 12px;">
          <h2 style="color: #FACC15; margin-top: 0;">Verify Your Email</h2>
          <p style="color: #CBD5E1; line-height: 1.6;">
            Hello <strong>${businessName}</strong>,
          </p>
          <p style="color: #CBD5E1; line-height: 1.6;">
            Click the button below to verify your email address (<strong>${email}</strong>) and automatically generate your live API key.
          </p>
          <div style="margin: 28px 0;">
            <a href="${verificationUrl}" style="display: inline-block; background: #10B981; color: #FFFFFF; text-decoration: none; font-weight: 700; padding: 12px 24px; border-radius: 8px;">
              Verify Email &amp; Generate API Key
            </a>
          </div>
          <p style="color: #94A3B8; font-size: 13px; line-height: 1.5;">
            Or copy and paste this link into your browser:<br />
            <a href="${verificationUrl}" style="color: #FACC15;">${verificationUrl}</a>
          </p>
        </div>
      `,
    });

    if (!emailResult.success) {
      return NextResponse.json(
        {
          success: false,
          message: emailResult.message || 'Could not send verification email. Please try again.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      demo: Boolean(emailResult.demo),
      message: emailResult.demo
        ? 'Request saved! Email sending is in demo mode, so you can click the verification link below to complete testing.'
        : `Verification link sent to ${email}. Please check your inbox and click Verify to generate your API key.`,
      request: {
        id: record.id,
        businessName: record.businessName,
        email: record.email,
        phone: record.phone,
        status: record.status,
        createdAt: record.createdAt,
      },
      // Only expose direct verificationUrl in demo mode when no email provider is configured
      verificationUrl: emailResult.demo ? verificationUrl : undefined,
    });
  } catch (err: any) {
    console.error('[API Key Request Error]:', err);
    return NextResponse.json(
      { success: false, message: err?.message || 'Unexpected error creating API key request.' },
      { status: 500 }
    );
  }
}
