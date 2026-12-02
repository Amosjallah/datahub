'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Loader2, AlertTriangle } from 'lucide-react';

export default function WalletFundPage() {
  const router = useRouter();
  const [hasMockParam, setHasMockParam] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mock_paystack_ref')) {
        setHasMockParam(true);
        return;
      }
    }
    const timer = setTimeout(() => {
      router.replace('/buy');
    }, 1200);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', backgroundColor: '#030712', color: '#F9FAFB', padding: '2rem' }}>
      <div style={{ textAlign: 'center', maxWidth: '460px', background: '#0F172A', padding: '2.5rem', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.08)' }}>
        {hasMockParam ? (
          <>
            <AlertTriangle size={36} style={{ color: '#EF4444', margin: '0 auto 1.25rem' }} />
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, marginBottom: '0.75rem' }}>Payment Gateway Configuration Required</h2>
            <p style={{ color: '#9CA3AF', fontSize: '0.9rem', marginBottom: '1.5rem', lineHeight: 1.6 }}>
              Live Paystack checkout could not launch because <code style={{ color: '#FACC15' }}>PAYSTACK_SECRET_KEY</code> is missing in the server environment settings. Please add your Paystack keys and redeploy.
            </p>
          </>
        ) : (
          <>
            <Loader2 className="animate-spin" size={32} style={{ color: '#FACC15', margin: '0 auto 1.5rem' }} />
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '0.75rem' }}>Direct Instant Checkout Active</h2>
            <p style={{ color: '#9CA3AF', fontSize: '0.9rem', marginBottom: '1.5rem', lineHeight: 1.6 }}>
              Wallet pre-funding has been removed. You can now purchase data bundles and airtime instantly with direct Mobile Money or card payments.
            </p>
          </>
        )}
        <Link href="/buy" className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.7rem 1.4rem', borderRadius: '10px', color: '#030712', background: '#FACC15', fontWeight: 700, textDecoration: 'none' }}>
          Return to Buy Data &amp; Airtime <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}
