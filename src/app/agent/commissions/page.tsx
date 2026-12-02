'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import AppLayout from '@/components/AppLayout';
import ProviderIcon from '@/components/ProviderIcon';
import { ArrowUpRight } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

interface CommissionEntry {
  date: string;
  orderId: string;
  customer: string;
  service: string;
  type: string;
  commission: string;
}

export default function AgentCommissions() {
  const [businessName, setBusinessName] = useState('Agent');
  const [balance, setBalance] = useState(0);
  const [commissionsTotal, setCommissionsTotal] = useState(0);
  const [commissions, setCommissions] = useState<CommissionEntry[]>([]);

  useEffect(() => {
    async function loadData() {
      if (!isSupabaseConfigured() || !supabase) return;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const res = await fetch(`/api/agent/withdrawals?userId=${encodeURIComponent(user.id)}`);
        const data = await res.json();
        if (data?.success) {
          setBalance(Number(data.balance || 0));
          setCommissionsTotal(Number(data.commissionsTotal || 0));
          if (data.businessName) setBusinessName(data.businessName);
          const commRows = (data.transactions || [])
            .filter((t: any) => t.type === 'commission')
            .map((t: any) => ({
              date: new Date(t.created_at).toLocaleDateString('en-GH'),
              orderId: t.reference || t.id,
              customer: t.description || 'Customer Order',
              service: 'Data Bundle',
              type: 'Storefront Margin',
              commission: `GH₵${Math.abs(Number(t.amount || 0)).toFixed(2)}`,
            }));
          setCommissions(commRows);
        }
      } catch (err) {
        console.warn('[AgentCommissions] Load notice:', err);
      }
    }
    loadData();
  }, []);

  const stats = [
    { label: 'Withdrawable Balance', val: `GH₵${balance.toFixed(2)}` },
    { label: 'Accumulated Commissions', val: `GH₵${commissionsTotal.toFixed(2)}` },
    { label: 'Sub-agent Referral Royalties', val: 'GH₵0.00' },
  ];

  return (
    <AppLayout userName={businessName} userRole="agent" balance={balance}>
      <div className="animate-fade-up">
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
          <div>
            <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>🏅 Reseller Commissions</h1>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
              View your storefront margins, referral bonuses, and withdraw your earnings to Mobile Money or Bank.
            </p>
          </div>
          <Link
            href="/agent/wallet"
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
          >
            Withdraw Earnings <ArrowUpRight size={16} />
          </Link>
        </div>

        {/* Stats Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
          {stats.map((s, idx) => (
            <div key={idx} className="card" style={{ padding: '1.25rem', border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {s.label}
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: idx === 0 ? 'var(--color-brand-primary)' : 'var(--color-text-primary)', margin: '0.5rem 0', fontFamily: 'monospace' }}>
                {s.val}
              </div>
            </div>
          ))}
        </div>

        {/* Commissions Table */}
        <div className="card" style={{ border: '1px solid var(--color-border)', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)', backgroundColor: 'var(--color-bg-surface)' }}>
                <th style={{ padding: '1rem 1.25rem', fontWeight: 700 }}>Date</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Order ID</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Source Customer</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Service</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Earnings Type</th>
                <th style={{ padding: '1rem 1.25rem', fontWeight: 700, textAlign: 'right' }}>Commission</th>
              </tr>
            </thead>
            <tbody>
              {commissions.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                    No commission earnings recorded yet.
                  </td>
                </tr>
              ) : (
                commissions.map((c, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                    <td style={{ padding: '1rem 1.25rem', color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>{c.date}</td>
                    <td style={{ padding: '1rem 0.5rem', fontFamily: 'monospace', color: 'var(--color-text-secondary)' }}>{c.orderId}</td>
                    <td style={{ padding: '1rem 0.5rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>{c.customer}</td>
                    <td style={{ padding: '1rem 0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <ProviderIcon provider={c.service} size={16} />
                        <span style={{ color: 'var(--color-text-secondary)', fontWeight: 600 }}>{c.service}</span>
                      </div>
                    </td>
                    <td style={{ padding: '1rem 0.5rem' }}>
                      <span className="badge" style={{ backgroundColor: c.type.includes('Referral') ? 'rgba(139,92,246,0.1)' : 'rgba(16,185,129,0.1)', color: c.type.includes('Referral') ? '#8B5CF6' : '#10B981', fontWeight: 600 }}>
                        {c.type}
                      </span>
                    </td>
                    <td style={{ padding: '1rem 1.25rem', textAlign: 'right', fontWeight: 700, color: '#10B981', fontFamily: 'monospace' }}>{c.commission}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}
