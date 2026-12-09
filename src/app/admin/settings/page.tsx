'use client';

import React, { useState, useEffect } from 'react';
import AppLayout from '@/components/AppLayout';
import { ToggleLeft, ToggleRight, Save, RefreshCw } from 'lucide-react';

export default function AdminSettings() {
  const [maintenance, setMaintenance] = useState(false);
  const [autoRefund, setAutoRefund] = useState(true);
  const [defaultMargin, setDefaultMargin] = useState(10);
  const [gateway, setGateway] = useState('datamartgh_xpressportal');
  const [providerInfo, setProviderInfo] = useState<{
    datamartBalance: number | null;
    datamartError: string | null;
    xpressBalance: number | null;
    xpressServices: Array<{ id: string; label: string; keyGranted: boolean; available: boolean }>;
  }>({ datamartBalance: null, datamartError: null, xpressBalance: null, xpressServices: [] });

  const loadProviders = () => {
    fetch('/api/xpressportal')
      .then((r) => r.json())
      .then((d) => {
        setProviderInfo({
          datamartBalance: d?.datamartGH?.wallet?.balance ?? null,
          datamartError: d?.datamartGH?.wallet?.healthy === false ? (d?.datamartGH?.wallet?.error || 'Inactive API key') : null,
          xpressBalance: d?.xpressPortal?.wallet?.balance ?? null,
          xpressServices: d?.xpressPortal?.services?.services || [],
        });
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadProviders();
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    alert('System settings updated successfully!');
  };

  return (
    <AppLayout userName="Admin User" userRole="admin">
      <div className="animate-fade-up">
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>⚙️ System Settings</h1>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Configure global API keys, payout systems, and site maintenance flags.</p>
        </div>

        <div style={{ maxWidth: '650px' }}>
          <form onSubmit={handleSave} className="card" style={{ border: '1px solid var(--color-border)', padding: '2rem' }}>
            
            {/* Toggle 1: Maintenance Mode */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '1.25rem', borderBottom: '1px solid var(--color-border-subtle)', marginBottom: '1.25rem' }}>
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>System Maintenance Mode</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>Block customer checkouts temporarily to execute core schema upgrades.</div>
              </div>
              <button 
                type="button" 
                onClick={() => setMaintenance(!maintenance)} 
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: maintenance ? 'var(--color-brand-primary)' : 'var(--color-text-muted)', padding: 0 }}
              >
                {maintenance ? <ToggleRight size={36} /> : <ToggleLeft size={36} />}
              </button>
            </div>

            {/* Toggle 2: Auto refund */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '1.25rem', borderBottom: '1px solid var(--color-border-subtle)', marginBottom: '1.25rem' }}>
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>Instant Failure Refunds</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>Automatically credit user balances immediately when gateway api transactions fail.</div>
              </div>
              <button 
                type="button" 
                onClick={() => setAutoRefund(!autoRefund)} 
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: autoRefund ? '#10B981' : 'var(--color-text-muted)', padding: 0 }}
              >
                {autoRefund ? <ToggleRight size={36} /> : <ToggleLeft size={36} />}
              </button>
            </div>

            {/* Default reseller discount margin */}
            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="form-label" style={{ fontWeight: 700 }}>Default Reseller Discount Margin (%)</label>
              <input 
                type="number" 
                className="form-input" 
                value={defaultMargin}
                onChange={(e) => setDefaultMargin(parseFloat(e.target.value))}
                step="0.1" 
                required 
              />
            </div>

            {/* API gateway selection */}
            <div className="form-group" style={{ marginBottom: '1.5rem' }}>
              <label className="form-label" style={{ fontWeight: 700 }}>Primary Telecom API Gateway Routing</label>
              <select
                className="form-input"
                value={gateway}
                onChange={(e) => setGateway(e.target.value)}
                style={{ background: 'var(--color-bg-elevated)', border: '1px solid var(--color-border)' }}
              >
                <option value="datamartgh_xpressportal">DatamartGH (Data Bundles) + XpressPortal v2 (Airtime, Vouchers, AFA, Instant Bundles &amp; Balance)</option>
                <option value="datamartgh">DatamartGH VTU Only</option>
                <option value="paystack">Paystack Payment Rails (Cards &amp; MoMo Collections)</option>
              </select>
            </div>

            {/* Live Upstream Provider Balances */}
            <div style={{ padding: '1rem', borderRadius: '10px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-surface)', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Live Upstream Provider Balances</span>
                <button type="button" onClick={loadProviders} className="btn btn-secondary btn-sm" style={{ padding: '0.25rem 0.6rem', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <RefreshCw size={12} /> Refresh
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.82rem' }}>
                <div style={{ padding: '0.65rem', borderRadius: '8px', background: 'var(--color-bg-base)' }}>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: '0.7rem' }}>DatamartGH (Data)</div>
                  <div style={{ fontWeight: 800, fontFamily: 'monospace', marginTop: '0.2rem', color: providerInfo.datamartError ? '#EF4444' : 'var(--color-text-primary)' }}>
                    {providerInfo.datamartError
                      ? `Error: ${providerInfo.datamartError}`
                      : providerInfo.datamartBalance !== null
                        ? `GH₵${Number(providerInfo.datamartBalance).toFixed(2)}`
                        : '—'}
                  </div>
                </div>
                <div style={{ padding: '0.65rem', borderRadius: '8px', background: 'var(--color-bg-base)' }}>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: '0.7rem' }}>XpressPortal v2 (Non-Data)</div>
                  <div style={{ fontWeight: 800, fontFamily: 'monospace', marginTop: '0.2rem', color: '#10B981' }}>
                    {providerInfo.xpressBalance !== null ? `GH₵${Number(providerInfo.xpressBalance).toFixed(2)}` : '—'}
                  </div>
                </div>
              </div>
              {providerInfo.xpressServices.length > 0 && (
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                  {providerInfo.xpressServices.filter(s => s.keyGranted && s.id !== 'orders').map((s) => (
                    <span key={s.id} className={`badge ${s.available ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.68rem' }}>
                      {s.label}: {s.available ? 'Active' : 'Unavailable'}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <button type="submit" className="btn btn-primary btn-full" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
              <Save size={16} /> Save Configuration
            </button>

          </form>
        </div>
      </div>
    </AppLayout>
  );
}
