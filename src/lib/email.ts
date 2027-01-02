export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SendEmailResult {
  success: boolean;
  demo?: boolean;
  id?: string;
  message?: string;
}

/**
 * Send transactional emails using Resend when EMAIL_SERVICE_API_KEY is configured.
 * Falls back cleanly to logging in development / unconfigured environments.
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const apiKey = process.env.EMAIL_SERVICE_API_KEY || process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_SERVICE_FROM || 'noreply@fadigital.com';

  if (!apiKey || apiKey.includes('your_email_api_key')) {
    console.log('[Email Service - Demo Mode] To:', options.to);
    console.log('[Email Service - Demo Mode] Subject:', options.subject);
    if (options.text) {
      console.log('[Email Service - Demo Mode] Body:\n', options.text);
    }
    return {
      success: true,
      demo: true,
      message: 'Email logged in demo mode (EMAIL_SERVICE_API_KEY not configured).',
    };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        success: false,
        message: data?.message || 'Failed to send verification email.',
      };
    }

    return {
      success: true,
      id: data?.id,
    };
  } catch (err: any) {
    console.error('[Email Service Error]:', err);
    return {
      success: false,
      message: err?.message || 'Unexpected email delivery error.',
    };
  }
}
