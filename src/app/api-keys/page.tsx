'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import PublicLayout from '@/components/PublicLayout';
import { KeyRound, Mail, Building2, Lock, Phone, CheckCircle2, AlertCircle, Loader2, ArrowLeft, ExternalLink } from 'lucide-react';

export default function ApiKeysPage() {
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    message: string;
    email: string;
    businessName: string;
    demo?: boolean;
    verificationUrl?: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/api-keys/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: businessName.trim(),
          email: email.trim(),
          password,
          phone: phone.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data?.message || 'Unable to process your API key request.');
        setLoading(false);
        return;
      }

      setResult({
        message: data.message,
        email: data.request?.email || email.trim(),
        businessName: data.request?.businessName || businessName.trim(),
        demo: Boolean(data.demo),
        verificationUrl: data.verificationUrl,
      });
    } catch (err: any) {
      setError(err?.message || 'Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicLayout>
      <section style={{ padding: '7rem 0 5rem', background: '#030712', minHeight: '90vh' }}>
        <div className="container" style={{ maxWidth: '580px' }}>
          <Link
            href="/api-docs"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              color: '#94A3B8',
              textDecoration: 'none',
              fontSize: '0.88rem',
              fontWeight: 600,
              marginBottom: '1.5rem',
            }}
          >
            <ArrowLeft size={16} /> Back to API Documentation
          </Link>

          <div
            className="card"
            style={{
              background: '#0F172A',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '20px',
              padding: '2.25rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1rem' }}>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '12px',
                  background: 'rgba(250, 204, 21, 0.12)',
                  color: '#FACC15',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <KeyRound size={24} />
              </div>
              <div>
                <h1 style={{ fontSize: '1.55rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                  Generate API Key
                </h1>
                <p style={{ color: '#94A3B8', fontSize: '0.88rem', margin: '0.2rem 0 0' }}>
                  No business certificate upload required — verify by email to activate.
                </p>
              </div>
            </div>

            {!result ? (
              <form onSubmit={handleSubmit} style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                {error && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.6rem',
                      padding: '0.85rem 1rem',
                      background: 'rgba(239, 68, 68, 0.12)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      borderRadius: '10px',
                      color: '#FCA5A5',
                      fontSize: '0.86rem',
                    }}
                  >
                    <AlertCircle size={18} style={{ flexShrink: 0 }} />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#CBD5E1', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                    Business Name
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Building2 size={17} style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
                    <input
                      type="text"
                      required
                      placeholder="e.g. Nuba Tech Solutions"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      style={{
                        width: '100%',
                        height: '46px',
                        padding: '0 1rem 0 2.6rem',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: '#030712',
                        color: '#FFFFFF',
                        fontSize: '0.92rem',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#CBD5E1', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                    Email Address
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Mail size={17} style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
                    <input
                      type="email"
                      required
                      placeholder="e.g. developer@yourbusiness.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      style={{
                        width: '100%',
                        height: '46px',
                        padding: '0 1rem 0 2.6rem',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: '#030712',
                        color: '#FFFFFF',
                        fontSize: '0.92rem',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#CBD5E1', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                    Password
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Lock size={17} style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Minimum 6 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      style={{
                        width: '100%',
                        height: '46px',
                        padding: '0 1rem 0 2.6rem',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: '#030712',
                        color: '#FFFFFF',
                        fontSize: '0.92rem',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#CBD5E1', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                    Phone Number
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Phone size={17} style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
                    <input
                      type="tel"
                      required
                      placeholder="e.g. 0244123456"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      style={{
                        width: '100%',
                        height: '46px',
                        padding: '0 1rem 0 2.6rem',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.12)',
                        background: '#030712',
                        color: '#FFFFFF',
                        fontSize: '0.92rem',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    marginTop: '0.5rem',
                    width: '100%',
                    height: '48px',
                    borderRadius: '12px',
                    border: 'none',
                    background: '#FACC15',
                    color: '#030712',
                    fontSize: '0.95rem',
                    fontWeight: 800,
                    cursor: loading ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                  }}
                >
                  {loading ? <Loader2 size={18} className="animate-spin" /> : <KeyRound size={18} />}
                  {loading ? 'Sending Verification Email...' : 'Generate API Key'}
                </button>
              </form>
            ) : (
              <div style={{ marginTop: '1.5rem' }}>
                <div
                  style={{
                    padding: '1.25rem',
                    borderRadius: '14px',
                    background: 'rgba(16, 185, 129, 0.1)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    color: '#D1FAE5',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, color: '#34D399', marginBottom: '0.5rem' }}>
                    <CheckCircle2 size={20} />
                    <span>Verification Email Sent</span>
                  </div>
                  <p style={{ fontSize: '0.9rem', lineHeight: '1.6', margin: 0 }}>
                    {result.message}
                  </p>
                  <p style={{ fontSize: '0.82rem', color: '#94A3B8', marginTop: '0.75rem', marginBottom: 0 }}>
                    Business: <strong style={{ color: '#FFFFFF' }}>{result.businessName}</strong> · Email:{' '}
                    <strong style={{ color: '#FFFFFF' }}>{result.email}</strong>
                  </p>
                </div>

                {result.demo && result.verificationUrl && (
                  <div
                    style={{
                      marginTop: '1rem',
                      padding: '1rem',
                      borderRadius: '12px',
                      background: 'rgba(250, 204, 21, 0.08)',
                      border: '1px solid rgba(250, 204, 21, 0.3)',
                    }}
                  >
                    <p style={{ fontSize: '0.82rem', color: '#FDE68A', margin: '0 0 0.75rem' }}>
                      Preview mode (email provider not configured): click below to simulate clicking <strong>Verify</strong> in your email.
                    </p>
                    <Link
                      href={result.verificationUrl}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        background: '#10B981',
                        color: '#FFFFFF',
                        padding: '0.65rem 1.15rem',
                        borderRadius: '8px',
                        textDecoration: 'none',
                        fontWeight: 700,
                        fontSize: '0.88rem',
                      }}
                    >
                      Verify Email &amp; Generate API Key <ExternalLink size={15} />
                    </Link>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setBusinessName('');
                    setEmail('');
                    setPassword('');
                    setPhone('');
                  }}
                  style={{
                    marginTop: '1.25rem',
                    width: '100%',
                    height: '44px',
                    borderRadius: '10px',
                    border: '1px solid rgba(255,255,255,0.14)',
                    background: 'transparent',
                    color: '#CBD5E1',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Submit Another Request
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
