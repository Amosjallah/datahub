'use client';

import React, { useEffect, useState } from 'react';
import AppLayout from '@/components/AppLayout';
import { KeyRound, RefreshCw, CheckCircle2, Clock, Ban, ShieldCheck } from 'lucide-react';

interface ApiKeyRow {
  id: string;
  businessName: string;
  email: string;
  phone: string;
  status: 'pending_verification' | 'active' | 'revoked';
  emailVerified: boolean;
  maskedKey: string | null;
  createdAt: string;
  verifiedAt: string | null;
}

interface Summary {
  total: number;
  active: number;
  pending: number;
  revoked: number;
}

export default function AdminApiKeysPage() {
  const [rows, setRows] = useState<ApiKeyRow[]>([]);
  const [summary, setSummary] = useState<Summary>({ total: 0, active: 0, pending: 0, revoked: 0 });
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/api-keys', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data?.message || 'Unable to load API key requests.');
      } else {
        setRows(data.data || []);
        setSummary(data.summary || { total: 0, active: 0, pending: 0, revoked: 0 });
      }
    } catch (err: any) {
      setError(err?.message || 'Network error while loading API keys.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleStatus = async (row: ApiKeyRow) => {
    const nextStatus = row.status === 'active' ? 'revoked' : 'active';
    setUpdatingId(row.id);
    try {
      const res = await fetch('/api/admin/api-keys', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await loadData();
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const renderBadge = (status: ApiKeyRow['status']) => {
    if (status === 'active') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.25rem 0.65rem', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.14)', color: '#10B981', fontSize: '0.75rem', fontWeight: 700 }}>
          <CheckCircle2 size={13} /> Verified &amp; Active
        </span>
      );
    }
    if (status === 'revoked') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.25rem 0.65rem', borderRadius: '999px', background: 'rgba(239, 68, 68, 0.14)', color: '#EF4444', fontSize: '0.75rem', fontWeight: 700 }}>
          <Ban size={13} /> Revoked
        </span>
      );
    }
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.25rem 0.65rem', borderRadius: '999px', background: 'rgba(245, 158, 11, 0.14)', color: '#F59E0B', fontSize: '0.75rem', fontWeight: 700 }}>
        <Clock size={13} /> Pending Verification
      </span>
    );
  };

  return (
    <AppLayout userName="Admin User" userRole="admin">
      <div className="animate-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <KeyRound size={22} /> API Keys &amp; Partners
            </h1>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
              Businesses and developers who have requested or verified API keys.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid var(--color-border)' }}
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        {/* Summary Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
          {[
            { label: 'Total Requests', value: summary.total, color: '#3B82F6', icon: KeyRound },
            { label: 'Verified & Active', value: summary.active, color: '#10B981', icon: ShieldCheck },
            { label: 'Pending Email Verify', value: summary.pending, color: '#F59E0B', icon: Clock },
            { label: 'Revoked', value: summary.revoked, color: '#EF4444', icon: Ban },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="card"
                style={{ padding: '1.25rem', borderRadius: '14px', border: '1px solid var(--color-border)', background: 'var(--color-bg-card)' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 600 }}>{card.label}</span>
                  <Icon size={17} style={{ color: card.color }} />
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: card.color }}>{card.value}</div>
              </div>
            );
          })}
        </div>

        {error && (
          <div style={{ padding: '0.9rem 1rem', borderRadius: '10px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#EF4444', fontSize: '0.88rem' }}>
            {error}
          </div>
        )}

        {/* Table */}
        <div
          className="card"
          style={{ borderRadius: '16px', border: '1px solid var(--color-border)', background: 'var(--color-bg-card)', overflow: 'hidden' }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'var(--color-bg-elevated)', borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '0.9rem 1rem', color: 'var(--color-text-muted)' }}>Business Name</th>
                  <th style={{ padding: '0.9rem 1rem', color: 'var(--color-text-muted)' }}>Email</th>
                  <th style={{ padding: '0.9rem 1rem', color: 'var(--color-text-muted)' }}>Phone</th>
                  <th style={{ padding: '0.9rem 1rem', color: 'var(--color-text-muted)' }}>Status</th>
                  <th style={{ padding: '0.9rem 1rem', color: 'var(--color-text-muted)' }}>API Key</th>
                  <th style={{ padding: '0.9rem 1rem', color: 'var(--color-text-muted)' }}>Requested</th>
                  <th style={{ padding: '0.9rem 1rem', color: 'var(--color-text-muted)' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                      Loading API key partners...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                      No API key requests yet. When someone submits the form at <code>/api-keys</code>, they will appear here.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '0.9rem 1rem', fontWeight: 700 }}>{row.businessName}</td>
                      <td style={{ padding: '0.9rem 1rem' }}>{row.email}</td>
                      <td style={{ padding: '0.9rem 1rem', fontFamily: 'monospace' }}>{row.phone}</td>
                      <td style={{ padding: '0.9rem 1rem' }}>{renderBadge(row.status)}</td>
                      <td style={{ padding: '0.9rem 1rem', fontFamily: 'monospace', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                        {row.maskedKey || '—'}
                      </td>
                      <td style={{ padding: '0.9rem 1rem', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                        {new Date(row.createdAt).toLocaleString()}
                      </td>
                      <td style={{ padding: '0.9rem 1rem' }}>
                        {row.emailVerified ? (
                          <button
                            type="button"
                            disabled={updatingId === row.id}
                            onClick={() => handleToggleStatus(row)}
                            style={{
                              padding: '0.4rem 0.8rem',
                              borderRadius: '8px',
                              border: '1px solid var(--color-border)',
                              background: row.status === 'active' ? 'rgba(239,68,68,0.12)' : 'rgba(16,185,129,0.12)',
                              color: row.status === 'active' ? '#EF4444' : '#10B981',
                              cursor: updatingId === row.id ? 'not-allowed' : 'pointer',
                              fontWeight: 700,
                              fontSize: '0.78rem',
                            }}
                          >
                            {row.status === 'active' ? 'Revoke' : 'Reactivate'}
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>Awaiting email</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
