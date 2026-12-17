'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Phone, Lock, Loader2, ArrowLeft, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import Logo from '@/components/Logo';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

export default function ResetPassword() {
  const [channel, setChannel] = useState<'phone' | 'email'>('email');
  const [inputValue, setInputValue] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifyingLink, setVerifyingLink] = useState(false);
  const [step, setStep] = useState<'request' | 'sent' | 'update_password' | 'updated'>('request');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (typeof window === 'undefined' || !isSupabaseConfigured() || !supabase) return;

    let cancelled = false;
    const handleRecoveryParams = async () => {
      const searchParams = new URLSearchParams(window.location.search);
      const hashStr = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
      const hashParams = new URLSearchParams(hashStr);

      const urlError =
        hashParams.get('error_description') ||
        searchParams.get('error_description') ||
        hashParams.get('error') ||
        searchParams.get('error');

      if (urlError) {
        if (!cancelled) {
          setErrorMsg(decodeURIComponent(urlError.replace(/\+/g, ' ')) + ' Please request a new reset link below.');
        }
        return;
      }

      const code = searchParams.get('code');
      const tokenHash = searchParams.get('token_hash');
      const queryType = searchParams.get('type');
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');
      const hashType = hashParams.get('type');

      if (code || (tokenHash && queryType === 'recovery') || (accessToken && refreshToken && (!hashType || hashType === 'recovery'))) {
        if (!cancelled) setVerifyingLink(true);
        try {
          if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) throw error;
          } else if (tokenHash && queryType === 'recovery') {
            const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
            if (error) throw error;
          } else if (accessToken && refreshToken) {
            const { error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (error) throw error;
          }

          if (!cancelled) {
            setErrorMsg(null);
            setStep('update_password');
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        } catch (err: any) {
          if (!cancelled) {
            setErrorMsg(err?.message || 'This password reset link is invalid or has expired. Please request a new one.');
            setStep('request');
          }
        } finally {
          if (!cancelled) setVerifyingLink(false);
        }
      }
    };

    handleRecoveryParams();

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && !cancelled) {
        setErrorMsg(null);
        setStep('update_password');
      }
    });

    return () => {
      cancelled = true;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    if (channel === 'phone') {
      setErrorMsg('SMS recovery is not enabled yet. Use email recovery or contact support.');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/auth/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inputValue.trim() }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.success) {
        setErrorMsg(result?.message || 'Unable to send the recovery email. Please try again.');
        return;
      }

      setStep('sent');
    } catch {
      setErrorMsg('Unable to connect to the password recovery service. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please enter the same password twice.');
      return;
    }
    if (!supabase) {
      setErrorMsg('Authentication service is unavailable.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setErrorMsg(error.message || 'Could not update password. Your reset link may have expired.');
        return;
      }
      setStep('updated');
      setTimeout(() => router.push('/login'), 2500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#030712', color: '#F9FAFB' }}>
      
      {/* Left Column - Branding (Hidden on mobile) */}
      <aside 
        style={{ 
          flex: 1, 
          display: 'flex', 
          flexDirection: 'column', 
          justifyContent: 'space-between', 
          padding: '3rem', 
          background: 'linear-gradient(135deg, #0F172A 0%, #030712 100%)', 
          borderRight: '1px solid rgba(255, 255, 255, 0.05)',
          position: 'relative'
        }}
        className="hide-mobile"
      >
        <div style={{ zIndex: 2 }}>
          <Link href="/buy" style={{ textDecoration: 'none' }}>
            <Logo size={40} />
          </Link>
        </div>

        <div style={{ zIndex: 2, maxWidth: '460px', margin: 'auto 0' }}>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 900, lineHeight: '1.2', marginBottom: '1rem', color: '#FFFFFF', letterSpacing: '-0.02em' }}>
            Recover Your Password
          </h1>
          <p style={{ color: '#9CA3AF', fontSize: '1.05rem', lineHeight: '1.6', marginBottom: '2.5rem' }}>
            Enter your registered email address or phone number and we will send you instructions to reset your password.
          </p>
        </div>

        <div style={{ zIndex: 2, display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#9CA3AF', fontSize: '0.875rem' }}>
          <span>🔧</span>
          <span>Automatic self-service recovery gateway</span>
        </div>
      </aside>

      {/* Right Column - Recovery Form */}
      <section style={{ flex: 1.2, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
        <div style={{ width: '100%', maxWidth: '440px' }} className="animate-fade-up">
          
          <div style={{ marginBottom: '2rem' }}>
            <Link href="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', color: '#9CA3AF', fontSize: '0.85rem', textDecoration: 'none', marginBottom: '1rem' }} className="hover-scale">
              <ArrowLeft size={16} /> Back to Sign In
            </Link>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.5rem' }}>
              {step === 'update_password' ? 'Choose New Password' : step === 'updated' ? 'Password Updated' : 'Reset Password'}
            </h2>
            <p style={{ color: '#9CA3AF', fontSize: '0.9rem' }}>
              {step === 'update_password'
                ? 'Enter a new password for your FA Digital account.'
                : step === 'updated'
                  ? 'Your password has been updated. Redirecting to Agent Portal...'
                  : 'Enter your email to receive a password reset link.'}
            </p>
          </div>

          {errorMsg && (
            <div style={{ padding: '0.85rem 1rem', marginBottom: '1.25rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', color: '#F87171', fontSize: '0.875rem' }}>
              {errorMsg}
            </div>
          )}

          {verifyingLink ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#9CA3AF' }}>
              <Loader2 className="animate-spin" size={28} style={{ color: '#FACC15', margin: '0 auto 0.75rem' }} />
              <p>Verifying your password reset link...</p>
            </div>
          ) : step === 'update_password' ? (
            <form onSubmit={handleUpdatePassword} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ color: '#E5E7EB' }}>New Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder="At least 6 characters"
                    className="form-input"
                    style={{ paddingLeft: '2.75rem', paddingRight: '2.75rem', backgroundColor: '#0F172A', borderColor: 'rgba(255,255,255,0.08)' }}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    style={{ position: 'absolute', right: '0.85rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  >
                    {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ color: '#E5E7EB' }}>Confirm New Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder="Re-enter new password"
                    className="form-input"
                    style={{ paddingLeft: '2.75rem', paddingRight: '2.75rem', backgroundColor: '#0F172A', borderColor: 'rgba(255,255,255,0.08)' }}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    style={{ position: 'absolute', right: '0.85rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#9CA3AF', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  >
                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={loading}
                style={{ height: '3rem', fontSize: '0.95rem', fontWeight: 800, color: '#030712' }}
              >
                {loading ? <Loader2 className="animate-spin" size={20} /> : 'Update Password'}
              </button>
            </form>
          ) : step === 'updated' ? (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.12)', color: '#10B981', margin: '0 auto' }}>
                <CheckCircle2 size={34} />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#FFFFFF' }}>Password Reset Successful</h3>
              <p style={{ color: '#9CA3AF', fontSize: '0.9rem', lineHeight: '1.5' }}>
                You can now sign in to your Agent Portal with your new password.
              </p>
              <Link href="/login" className="btn btn-primary btn-full" style={{ height: '3rem', fontSize: '0.95rem', fontWeight: 800, color: '#030712', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                Go to Agent Portal Sign In
              </Link>
            </div>
          ) : step === 'request' ? (
            <form onSubmit={handleResetRequest} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Channel Selector Toggle */}
              <div style={{ display: 'flex', padding: '0.25rem', backgroundColor: '#0F172A', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <button
                  type="button"
                  onClick={() => { setChannel('email'); setInputValue(''); }}
                  style={{
                    flex: 1,
                    padding: '0.6rem',
                    border: 'none',
                    borderRadius: '8px',
                    backgroundColor: channel === 'email' ? '#FACC15' : 'transparent',
                    color: channel === 'email' ? '#030712' : '#9CA3AF',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    transition: 'all 0.2s'
                  }}
                >
                  ✉️ Email Recovery
                </button>
                <button
                  type="button"
                  onClick={() => { setChannel('phone'); setInputValue(''); }}
                  style={{
                    flex: 1,
                    padding: '0.6rem',
                    border: 'none',
                    borderRadius: '8px',
                    backgroundColor: channel === 'phone' ? '#FACC15' : 'transparent',
                    color: channel === 'phone' ? '#030712' : '#9CA3AF',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    transition: 'all 0.2s'
                  }}
                >
                  📞 Phone Recovery (Unavailable)
                </button>
              </div>

              {channel === 'email' ? (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#E5E7EB' }}>Email Address</label>
                  <div style={{ position: 'relative' }}>
                    <Mail size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                    <input
                      type="email"
                      required
                      placeholder="e.g. name@domain.com"
                      className="form-input"
                      style={{ paddingLeft: '2.75rem', backgroundColor: '#0F172A', borderColor: 'rgba(255,255,255,0.08)' }}
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ color: '#E5E7EB' }}>Phone Number</label>
                  <div style={{ position: 'relative' }}>
                    <Phone size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                    <input
                      type="tel"
                      required
                      placeholder="e.g. 0541234567"
                      className="form-input"
                      style={{ paddingLeft: '2.75rem', backgroundColor: '#0F172A', borderColor: 'rgba(255,255,255,0.08)' }}
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={loading}
                style={{ height: '3rem', fontSize: '0.95rem' }}
              >
                {loading ? (
                  <Loader2 className="animate-spin" size={20} />
                ) : (
                  'Send Reset Code'
                )}
              </button>

            </form>
          ) : (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ fontSize: '3rem' }}>✉️</div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#FFFFFF' }}>Reset Code Dispatched</h3>
              <p style={{ color: '#9CA3AF', fontSize: '0.9rem', lineHeight: '1.5' }}>
                We have sent a password reset link to {inputValue}. Check your inbox and spam folder, then follow the link.
              </p>
              
              <button
                onClick={() => setStep('request')}
                className="btn btn-primary btn-full"
                style={{ height: '3rem', fontSize: '0.95rem', marginTop: '1rem' }}
              >
                Resend Code
              </button>

              <p style={{ color: '#6B7280', fontSize: '0.8rem', marginTop: '1rem' }}>
                Having issues? Email us directly at <a href="mailto:support@fadigitalservices.com" style={{ color: '#FACC15' }}>support@fadigitalservices.com</a> for manuals.
              </p>
            </div>
          )}

        </div>
      </section>

    </div>
  );
}
