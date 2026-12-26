'use client';

import React, { useState, useEffect } from 'react';
import AppLayout from '@/components/AppLayout';
import ProviderIcon from '@/components/ProviderIcon';
import { Search } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

export default function AgentSales() {
  const [search, setSearch] = useState('');
  const [businessName, setBusinessName] = useState('Agent');
  const [sales, setSales] = useState<Array<{ id: string; customer: string; service: string; retail: string; agent: string; margin: string; status: string; date: string }>>([]);

  useEffect(() => {
    async function loadSales() {
      if (!isSupabaseConfigured() || !supabase) return;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const res = await fetch(`/api/agent/withdrawals?userId=${encodeURIComponent(user.id)}`);
        const data = await res.json();
        if (data?.success) {
          if (data.businessName) setBusinessName(data.businessName);
          const rows = (data.transactions || [])
            .filter((t: any) => t.type === 'commission')
            .map((t: any) => ({
              id: String(t.reference || t.id).replace(/^COMM_/, ''),
              customer: 'Storefront Customer',
              service: t.description || 'Data / Airtime Order',
              retail: '—',
              agent: '—',
              margin: `+GH₵${Math.abs(Number(t.amount || 0)).toFixed(2)}`,
              status: 'success',
              date: new Date(t.created_at).toLocaleDateString('en-GH'),
            }));
          setSales(rows);
        }
      } catch {}
    }
    loadSales();
  }, []);

  const filtered = sales.filter(s => 
    s.id.toLowerCase().includes(search.toLowerCase()) || 
    s.customer.toLowerCase().includes(search.toLowerCase()) || 
    s.service.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppLayout userName={businessName} userRole="agent">
      <div className="animate-fade-up">
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>📊 Sales Performance</h1>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Track all orders processed, your custom pricing rates, and commission margins.</p>
        </div>

        {/* Filters */}
        <div className="card" style={{ padding: '1rem 1.25rem', marginBottom: '1.5rem', border: '1px solid var(--color-border)' }}>
          <input 
            type="text" 
            placeholder="Search by customer phone, transaction ID or service..." 
            className="form-input" 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ fontSize: '0.875rem' }} 
          />
        </div>

        {/* Sales Table */}
        <div className="card" style={{ border: '1px solid var(--color-border)', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)', backgroundColor: 'var(--color-bg-surface)' }}>
                <th style={{ padding: '1rem 1.25rem', fontWeight: 700 }}>Order ID</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Customer</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Service</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Retail Cost</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Agent Price</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Your Margin</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Status</th>
                <th style={{ padding: '1rem 1.25rem', fontWeight: 700, textAlign: 'right' }}>Date</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                    No sales records yet.
                  </td>
                </tr>
              ) : (
                filtered.map(s => (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                    <td style={{ padding: '1rem 1.25rem', fontWeight: 600, color: 'var(--color-text-secondary)', fontFamily: 'monospace' }}>{s.id}</td>
                    <td style={{ padding: '1rem 0.5rem', fontFamily: 'monospace', color: 'var(--color-text-secondary)' }}>{s.customer}</td>
                    <td style={{ padding: '1rem 0.5rem', fontWeight: 600 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <ProviderIcon provider={s.service} size={16} />
                        <span style={{ color: 'var(--color-text-primary)' }}>{s.service}</span>
                      </div>
                    </td>
                    <td style={{ padding: '1rem 0.5rem', fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>{s.retail}</td>
                    <td style={{ padding: '1rem 0.5rem', fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-text-primary)' }}>{s.agent}</td>
                    <td style={{ padding: '1rem 0.5rem', fontFamily: 'monospace', color: '#10B981', fontWeight: 700 }}>{s.margin}</td>
                    <td style={{ padding: '1rem 0.5rem' }}>
                      <span className={`badge ${s.status === 'success' ? 'badge-success' : 'badge-info'}`}>
                        {s.status}
                      </span>
                    </td>
                    <td style={{ padding: '1rem 1.25rem', textAlign: 'right', color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>{s.date}</td>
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
