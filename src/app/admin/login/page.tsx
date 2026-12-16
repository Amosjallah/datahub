'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import Logo from '@/components/Logo';
import { Lock, Mail, ArrowRight, ShieldCheck, AlertCircle, Eye, EyeOff } from 'lucide-react';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const trimmedEmail = email.trim();
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          portal: 'admin',
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.success) {
        setErrorMsg(result?.message || 'Invalid administrator credentials or unauthorized account.');
        setLoading(false);
        return;
      }

      if (result.session && supabase) {
        await supabase.auth.setSession(result.session).catch(() => null);
      }

      router.push('/admin/dashboard');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to connect to authentication service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1.25rem',
        backgroundColor: '#030712',
        backgroundImage: 'radial-gradient(circle at 50% 0%, rgba(250, 204, 21, 0.10), transparent 55%)',
      }}
    >
      <div style={{ width: '100%', maxWidth: '420px' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.75rem' }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', textDecoration: 'none' }}>
            <Logo size={36} colorMode="dark" />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontWeight: 800, fontSize: '1.15rem', color: '#FFFFFF', lineHeight: 1.1 }}>FA Digital</span>
              <span style={{ fontSize: '0.72rem', color: '#FACC15', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                Admin Console
              </span>
            </div>
          </Link>
        </div>

        <div
          style={{
            background: '#0F172A',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '20px',
            padding: '2rem',
            boxShadow: '0 24px 48px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.3rem 0.7rem',
              borderRadius: '999px',
              background: 'rgba(250, 204, 21, 0.12)',
              border: '1px solid rgba(250, 204, 21, 0.25)',
              color: '#FACC15',
              fontSize: '0.72rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: '1rem',
            }}
          >
            <ShieldCheck size={14} /> Administrator Sign In
          </div>

          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.35rem' }}>
            Admin Login
          </h1>
          <p style={{ color: '#9CA3AF', fontSize: '0.88rem', marginBottom: '1.5rem' }}>
            Restricted access for platform administrators.
          </p>

          {errorMsg && (
            <div
              style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                borderRadius: '12px',
                padding: '0.85rem 1rem',
                color: '#F87171',
                fontSize: '0.84rem',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.55rem',
                marginBottom: '1.25rem',
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleAdminLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            <div>
              <label className="form-label" style={{ color: '#E5E7EB', fontSize: '0.85rem', fontWeight: 600 }}>
                Admin Email
              </label>
              <div style={{ position: 'relative' }}>
                <Mail
                  size={17}
                  style={{ position: 'absolute', left: '0.95rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }}
                />
                <input
                  type="email"
                  required
                  placeholder="admin@fadigital.com"
                  className="form-input"
                  style={{
                    paddingLeft: '2.6rem',
                    backgroundColor: '#030712',
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    color: '#FFFFFF',
                  }}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="form-label" style={{ color: '#E5E7EB', fontSize: '0.85rem', fontWeight: 600 }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <Lock
                  size={17}
                  style={{ position: 'absolute', left: '0.95rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="Enter admin password"
                  className="form-input"
                  style={{
                    paddingLeft: '2.6rem',
                    paddingRight: '2.75rem',
                    backgroundColor: '#030712',
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    color: '#FFFFFF',
                  }}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: '0.8rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#9CA3AF',
                    cursor: 'pointer',
                    padding: '0.2rem',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary btn-full"
              style={{
                marginTop: '0.35rem',
                padding: '0.85rem 1.25rem',
                borderRadius: '12px',
                background: '#FACC15',
                color: '#030712',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                border: 'none',
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
            >
              {loading ? 'Signing in...' : 'Sign In to Admin Dashboard'}
              {!loading && <ArrowRight size={17} />}
            </button>
          </form>

          <div
            style={{
              marginTop: '1.5rem',
              paddingTop: '1.15rem',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.82rem',
            }}
          >
            <Link href="/login" style={{ color: '#9CA3AF', textDecoration: 'none' }}>
              Agent Portal &rarr;
            </Link>
            <Link href="/" style={{ color: '#FACC15', fontWeight: 600, textDecoration: 'none' }}>
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
