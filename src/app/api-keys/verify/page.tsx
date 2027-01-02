'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import PublicLayout from '@/components/PublicLayout';
import { CheckCircle2, AlertCircle, Loader2, Copy, Check, ArrowRight, ShieldCheck } from 'lucide-react';

interface VerifiedData {
  businessName: string;
  email: string;
  phone: string;
  status: string;
  apiKey: string;
  verifiedAt?: string;
}

function VerifyApiKeyInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string>('');
  const [verifiedData, setVerifiedData] = useState<VerifiedData | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    async function verify() {
      if (!token) {
        setError('Missing verification token. Please use the link sent to your email.');
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(`/api/api-keys/verify?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!active) return;

        if (!res.ok || !data.success) {
          setError(data?.message || 'Verification link is invalid or expired.');
        } else {
          setMessage(data.message);
          setVerifiedData(data.data);
        }
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || 'Unable to verify your email right now.');
      } finally {
        if (active) setLoading(false);
      }
    }

    verify();
    return () => {
      active = false;
    };
  }, [token]);

  const handleCopy = () => {
    if (!verifiedData?.apiKey) return;
    navigator.clipboard.writeText(verifiedData.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <PublicLayout>
      <section style={{ padding: '7.5rem 0 5rem', background: '#030712', minHeight: '90vh' }}>
        <div className="container" style={{ maxWidth: '600px' }}>
          <div
            className="card"
            style={{
              background: '#0F172A',
              border: verifiedData
                ? '1.5px solid rgba(16, 185, 129, 0.55)'
                : error
                ? '1px solid rgba(239, 68, 68, 0.45)'
                : '1px solid rgba(255,255,255,0.08)',
              borderRadius: '20px',
              padding: '2.5rem 2rem',
              textAlign: 'center',
            }}
          >
            {loading && (
              <div style={{ padding: '2rem 0' }}>
                <Loader2 size={42} className="animate-spin" style={{ color: '#FACC15', margin: '0 auto 1rem' }} />
                <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.5rem' }}>
                  Verifying your email...
                </h1>
                <p style={{ color: '#94A3B8', fontSize: '0.92rem' }}>
                  Please wait while we confirm your verification link and generate your API key.
                </p>
              </div>
            )}

            {!loading && error && (
              <div>
                <AlertCircle size={48} style={{ color: '#EF4444', margin: '0 auto 1rem' }} />
                <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.5rem' }}>
                  Verification Failed
                </h1>
                <p style={{ color: '#FCA5A5', fontSize: '0.92rem', marginBottom: '1.5rem' }}>{error}</p>
                <Link
                  href="/api-keys"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    background: '#FACC15',
                    color: '#030712',
                    padding: '0.75rem 1.5rem',
                    borderRadius: '10px',
                    fontWeight: 800,
                    textDecoration: 'none',
                  }}
                >
                  Request a New API Key
                </Link>
              </div>
            )}

            {!loading && verifiedData && (
              <div>
                <div
                  style={{
                    width: '68px',
                    height: '68px',
                    borderRadius: '50%',
                    background: 'rgba(16, 185, 129, 0.16)',
                    color: '#10B981',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 1.25rem',
                  }}
                >
                  <CheckCircle2 size={38} />
                </div>

                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.3rem 0.85rem',
                    borderRadius: '999px',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#34D399',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    marginBottom: '0.85rem',
                  }}
                >
                  <ShieldCheck size={14} /> Verified &amp; Active
                </span>

                <h1 style={{ fontSize: '1.65rem', fontWeight: 900, color: '#FFFFFF', marginBottom: '0.5rem' }}>
                  Email Verified!
                </h1>
                <p style={{ color: '#94A3B8', fontSize: '0.92rem', marginBottom: '1.5rem' }}>
                  {message}
                </p>

                <div
                  style={{
                    textAlign: 'left',
                    background: '#030712',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    borderRadius: '12px',
                    padding: '1rem',
                    marginBottom: '1.25rem',
                  }}
                >
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#34D399', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                    Your Live API Key
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'space-between' }}>
                    <code
                      style={{
                        color: '#FACC15',
                        fontSize: '0.88rem',
                        fontFamily: 'monospace',
                        wordBreak: 'break-all',
                      }}
                    >
                      {verifiedData.apiKey}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopy}
                      style={{
                        flexShrink: 0,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        background: copied ? '#10B981' : '#1E293B',
                        color: '#FFFFFF',
                        border: 'none',
                        padding: '0.55rem 0.9rem',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                      }}
                    >
                      {copied ? <Check size={15} /> : <Copy size={15} />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    textAlign: 'left',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '12px',
                    padding: '0.9rem 1rem',
                    fontSize: '0.84rem',
                    color: '#CBD5E1',
                    marginBottom: '1.5rem',
                    display: 'grid',
                    gap: '0.35rem',
                  }}
                >
                  <div><strong style={{ color: '#94A3B8' }}>Business:</strong> {verifiedData.businessName}</div>
                  <div><strong style={{ color: '#94A3B8' }}>Email:</strong> {verifiedData.email}</div>
                  <div><strong style={{ color: '#94A3B8' }}>Phone:</strong> {verifiedData.phone}</div>
                </div>

                <Link
                  href="/api-docs"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    background: '#FACC15',
                    color: '#030712',
                    padding: '0.8rem 1.6rem',
                    borderRadius: '10px',
                    fontWeight: 800,
                    textDecoration: 'none',
                    fontSize: '0.92rem',
                  }}
                >
                  View API Documentation <ArrowRight size={16} />
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export default function VerifyApiKeyPage() {
  return (
    <Suspense
      fallback={
        <PublicLayout>
          <div style={{ padding: '8rem 0', textAlign: 'center', color: '#94A3B8', background: '#030712', minHeight: '90vh' }}>
            Loading verification...
          </div>
        </PublicLayout>
      }
    >
      <VerifyApiKeyInner />
    </Suspense>
  );
}
