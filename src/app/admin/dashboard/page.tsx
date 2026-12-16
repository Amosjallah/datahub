'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import AppLayout from '@/components/AppLayout';
import ProviderIcon from '@/components/ProviderIcon';
import { 
  Users, UserCheck, Wallet, AlertTriangle, TrendingUp, TrendingDown, 
  ChevronDown, Key, Bell 
} from 'lucide-react';

export default function AdminDashboard() {
  const [pendingApiCount, setPendingApiCount] = useState(0);
  const [pendingWithdrawalsCount, setPendingWithdrawalsCount] = useState(0);
  const [xpBalance, setXpBalance] = useState<number | null>(null);
  const [dmBalance, setDmBalance] = useState<number | null>(null);
  const [dmError, setDmError] = useState<string | null>(null);
  const [xpAirtimeAvailable, setXpAirtimeAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    fetch('/api/admin/api-requests?status=pending')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.requests)) {
          setPendingApiCount(data.requests.length);
        }
      })
      .catch(() => {});

    fetch('/api/admin/withdrawals?status=pending')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.withdrawals)) {
          setPendingWithdrawalsCount(data.withdrawals.length);
        }
      })
      .catch(() => {});

    fetch('/api/xpressportal')
      .then((res) => res.json())
      .then((data) => {
        if (data?.xpressPortal?.wallet) {
          setXpBalance(Number(data.xpressPortal.wallet.balance ?? 0));
        }
        const airtimeSvc = data?.xpressPortal?.services?.services?.find((s: any) => s.id === 'airtime');
        if (airtimeSvc) setXpAirtimeAvailable(Boolean(airtimeSvc.keyGranted || airtimeSvc.available));
        if (data?.datamartGH?.wallet) {
          setDmBalance(Number(data.datamartGH.wallet.balance ?? 0));
          if (data.datamartGH.wallet.healthy === false) {
            setDmError(data.datamartGH.wallet.error || 'Inactive API key');
          }
        }
      })
      .catch(() => {});
  }, []);
  const recentTransactions: Array<{ id: string; user: string; type: string; provider: string; amount: string; status: string; date: string; action: string }> = [];

  const providerHealth = [
    {
      name: 'Data / Vouchers / AFA / Instant (XpressPortal v2)',
      status: xpBalance !== null ? `Balance: GH₵${xpBalance.toFixed(2)}` : 'Operational',
      color: '#10B981',
      success: '100%',
      latency: '—',
    },
    {
      name: 'Airtime (XpressPortal v2)',
      status: xpAirtimeAvailable === false ? 'Permission disabled on key' : 'Operational',
      color: xpAirtimeAvailable === false ? '#F59E0B' : '#10B981',
      success: xpAirtimeAvailable === false ? '0%' : '100%',
      latency: '—',
    },
    {
      name: 'DatamartGH',
      status: dmError || 'Blocked / Disabled',
      color: '#64748B',
      success: 'Disabled',
      latency: '—',
    },
    { name: 'Paystack Checkout', status: 'Operational', color: '#10B981', success: '100%', latency: '—' },
  ];

  const supportTickets: Array<{ id: string; subject: string; priority: string; priorityColor: string; status: string; statusColor: string }> = [];

  const joinedUsers: Array<{ name: string; phone: string; role: string; roleColor: string; joined: string; status: string }> = [];

  const auditLogs: Array<{ action: string; desc: string; performer: string; date: string }> = [];

  const chartData = [
    { label: 'Mon', value: '4px', amount: 'GH₵0' },
    { label: 'Tue', value: '4px', amount: 'GH₵0' },
    { label: 'Wed', value: '4px', amount: 'GH₵0' },
    { label: 'Thu', value: '4px', amount: 'GH₵0' },
    { label: 'Fri', value: '4px', amount: 'GH₵0' },
    { label: 'Sat', value: '4px', amount: 'GH₵0' },
    { label: 'Sun', value: '4px', amount: 'GH₵0' },
  ];

  return (
    <AppLayout userName="Admin User" userRole="admin">
      <div className="animate-fade-up">
        {/* Pending API Key Approval Notification Banner */}
        {pendingApiCount > 0 && (
          <div style={{ marginBottom: '1.5rem', padding: '1rem 1.25rem', borderRadius: '14px', backgroundColor: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Bell size={20} style={{ color: '#F59E0B', flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--color-text-primary)' }}>
                  {pendingApiCount} Pending API Key KYC {pendingApiCount === 1 ? 'Application' : 'Applications'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                  Review submitted Ghana Card &amp; business documents so approved developers can generate API keys.
                </div>
              </div>
            </div>
            <Link href="/admin/api-users" className="btn btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.82rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Key size={14} /> Review API Requests
            </Link>
          </div>
        )}

        {/* Pending Agent Withdrawal Notification Banner */}
        {pendingWithdrawalsCount > 0 && (
          <div style={{ marginBottom: '1.5rem', padding: '1rem 1.25rem', borderRadius: '14px', backgroundColor: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <Wallet size={20} style={{ color: '#10B981', flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--color-text-primary)' }}>
                  {pendingWithdrawalsCount} Pending Agent Withdrawal {pendingWithdrawalsCount === 1 ? 'Request' : 'Requests'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                  Review requested MoMo / Bank payouts and mark settled or reject to refund.
                </div>
              </div>
            </div>
            <Link href="/admin/wallets" className="btn btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.82rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Wallet size={14} /> Review Withdrawals
            </Link>
          </div>
        )}

        {/* Quick Separation Links & Live Provider Balances */}
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '1.5rem' }}>
          <Link href="/admin/agents" className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 700 }}>
            <UserCheck size={15} /> Reseller Agents Directory
          </Link>
          <Link href="/admin/api-users" className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 700 }}>
            <Key size={15} /> API Key Users &amp; Approvals {pendingApiCount > 0 ? `(${pendingApiCount})` : ''}
          </Link>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <span className={`badge ${dmError ? 'badge-danger' : 'badge-info'}`} style={{ fontFamily: 'monospace', padding: '0.35rem 0.7rem' }}>
              DatamartGH: {dmError ? dmError : dmBalance !== null ? `GH₵${dmBalance.toFixed(2)}` : 'Checking...'}
            </span>
            <span className="badge badge-success" style={{ fontFamily: 'monospace', padding: '0.35rem 0.7rem' }}>
              XpressPortal: {xpBalance !== null ? `GH₵${xpBalance.toFixed(2)}` : 'Checking...'}
            </span>
          </div>
        </div>

        {/* Top 4 Stats Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
          
          {/* Card 1: Total users */}
          <div className="card" style={{ display: 'flex', alignItems: 'center', padding: '1.25rem', gap: '1rem', background: 'var(--color-bg-card)' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'rgba(0,102,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-brand-primary)', flexShrink: 0 }}>
              <Users size={20} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Total users
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-text-primary)', margin: '0.15rem 0', fontFamily: 'monospace' }}>
                0
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 500 }}>
                <TrendingUp size={12} /> 0% vs yesterday
              </div>
            </div>
          </div>

          {/* Card 2: Active agents */}
          <div className="card" style={{ display: 'flex', alignItems: 'center', padding: '1.25rem', gap: '1rem', background: 'var(--color-bg-card)' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'rgba(139,92,246,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8B5CF6', flexShrink: 0 }}>
              <UserCheck size={20} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Active agents
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-text-primary)', margin: '0.15rem 0', fontFamily: 'monospace' }}>
                0
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 500 }}>
                <TrendingUp size={12} /> 0% vs yesterday
              </div>
            </div>
          </div>

          {/* Card 3: Revenue today */}
          <div className="card" style={{ display: 'flex', alignItems: 'center', padding: '1.25rem', gap: '1rem', background: 'var(--color-bg-card)' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'rgba(16,185,129,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10B981', flexShrink: 0 }}>
              <Wallet size={20} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Revenue today
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-text-primary)', margin: '0.15rem 0', fontFamily: 'monospace' }}>
                GH₵0.00
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 500 }}>
                <TrendingUp size={12} /> 0% vs yesterday
              </div>
            </div>
          </div>

          {/* Card 4: Failed transactions */}
          <div className="card" style={{ display: 'flex', alignItems: 'center', padding: '1.25rem', gap: '1rem', background: 'var(--color-bg-card)' }}>
            <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'rgba(239,68,68,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#EF4444', flexShrink: 0 }}>
              <AlertTriangle size={20} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Failed transactions
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-text-primary)', margin: '0.15rem 0', fontFamily: 'monospace' }}>
                0
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 500 }}>
                <TrendingDown size={12} /> 0% vs yesterday
              </div>
            </div>
          </div>

        </div>

        {/* Main Grid Section */}
        <div className="dashboard-grid">
          
          {/* Left Column (Revenue Overview, Recent Transactions, Recently Joined Users) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Revenue Overview (7 days) */}
            <div className="card" style={{ background: 'var(--color-bg-card)' }}>
              <div className="card-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700 }}>Revenue overview (7 days)</h3>
                  <div style={{ position: 'relative' }}>
                    <select className="form-input" style={{ appearance: 'none', padding: '0.45rem 2rem 0.45rem 0.875rem', borderRadius: '6px', fontSize: '0.75rem', width: 'auto', border: '1px solid var(--color-border)', background: 'var(--color-bg-elevated)' }}>
                      <option>Last 7 days</option>
                      <option>Last 30 days</option>
                    </select>
                    <ChevronDown size={12} style={{ position: 'absolute', right: '0.65rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--color-text-muted)' }} />
                  </div>
                </div>

                {/* Bar Chart container */}
                <div style={{ display: 'flex', gap: '1.5rem', height: '280px', alignItems: 'flex-end', paddingBottom: '0.5rem', borderBottom: '1px solid var(--color-border-subtle)', position: 'relative' }}>
                  {/* Grid Y-Axis references */}
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '240px', position: 'absolute', left: 0, right: 0, pointerEvents: 'none', zIndex: 1 }}>
                    <div style={{ borderBottom: '1.5px dashed rgba(255,255,255,0.03)', height: 0, position: 'relative' }}><span style={{ position: 'absolute', top: '-8px', left: 0, fontSize: '0.65rem', color: 'var(--color-text-muted)', background: 'var(--color-bg-card)', paddingRight: '4px' }}>GH₵2.0M</span></div>
                    <div style={{ borderBottom: '1.5px dashed rgba(255,255,255,0.03)', height: 0, position: 'relative' }}><span style={{ position: 'absolute', top: '-8px', left: 0, fontSize: '0.65rem', color: 'var(--color-text-muted)', background: 'var(--color-bg-card)', paddingRight: '4px' }}>GH₵1.5M</span></div>
                    <div style={{ borderBottom: '1.5px dashed rgba(255,255,255,0.03)', height: 0, position: 'relative' }}><span style={{ position: 'absolute', top: '-8px', left: 0, fontSize: '0.65rem', color: 'var(--color-text-muted)', background: 'var(--color-bg-card)', paddingRight: '4px' }}>GH₵1.0M</span></div>
                    <div style={{ borderBottom: '1.5px dashed rgba(255,255,255,0.03)', height: 0, position: 'relative' }}><span style={{ position: 'absolute', top: '-8px', left: 0, fontSize: '0.65rem', color: 'var(--color-text-muted)', background: 'var(--color-bg-card)', paddingRight: '4px' }}>GH₵500K</span></div>
                    <div style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', height: 0, position: 'relative' }}><span style={{ position: 'absolute', top: '-8px', left: 0, fontSize: '0.65rem', color: 'var(--color-text-muted)', background: 'var(--color-bg-card)', paddingRight: '4px' }}>N0</span></div>
                  </div>

                  {/* Chart columns loop */}
                  <div style={{ display: 'flex', justifyContent: 'space-around', width: '100%', height: '240px', alignItems: 'flex-end', zIndex: 2, paddingLeft: '4.5rem' }}>
                    {chartData.map((d, idx) => (
                      <div key={idx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', width: '40px' }}>
                        <div style={{ width: '28px', height: d.value, background: 'linear-gradient(to top, var(--color-brand-primary), #3B82F6)', borderRadius: '4px 4px 0 0', position: 'relative' }} className="chart-bar" title={d.amount}></div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{d.label.split(' ')[1]}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>

            {/* Recent Transactions */}
            <div className="card" style={{ background: 'var(--color-bg-card)' }}>
              <div className="card-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700 }}>Recent transactions</h3>
                  <Link href="/admin/transactions" style={{ fontSize: '0.78rem', color: 'var(--color-brand-primary)', textDecoration: 'none', fontWeight: 600 }}>
                    View all
                  </Link>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)' }}>
                        <th style={{ padding: '0.75rem 0', fontWeight: 600 }}>Transaction ID</th>
                        <th style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>User</th>
                        <th style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>Type</th>
                        <th style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>Amount</th>
                        <th style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>Status</th>
                        <th style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>Date</th>
                        <th style={{ padding: '0.75rem 0', fontWeight: 600, textAlign: 'right' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentTransactions.map((tx) => (
                        <tr key={tx.id} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                          <td style={{ padding: '0.875rem 0', fontWeight: 600, color: 'var(--color-text-secondary)', fontFamily: 'monospace' }}>{tx.id}</td>
                          <td style={{ padding: '0.875rem 0.5rem', fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>{tx.user}</td>
                          <td style={{ padding: '0.875rem 0.5rem', fontWeight: 600 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <ProviderIcon provider={tx.provider} size={16} />
                              <span>{tx.type}</span>
                            </div>
                          </td>
                          <td style={{ padding: '0.875rem 0.5rem', fontWeight: 700, fontFamily: 'monospace', color: 'var(--color-text-primary)' }}>{tx.amount}</td>
                          <td style={{ padding: '0.875rem 0.5rem' }}>
                            <span className={`badge ${
                              tx.status === 'success' ? 'badge-success' : 
                              tx.status === 'processing' ? 'badge-info' : 'badge-danger'
                            }`} style={{ textTransform: 'capitalize', fontSize: '0.68rem', padding: '0.15rem 0.5rem' }}>
                              {tx.status}
                            </span>
                          </td>
                          <td style={{ padding: '0.875rem 0.5rem', color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>{tx.date}</td>
                          <td style={{ padding: '0.875rem 0', textAlign: 'right' }}>
                            {tx.action === 'reverse' ? (
                              <button className="btn btn-secondary btn-sm" style={{ padding: '0.25rem 0.625rem', borderRadius: '6px', fontSize: '0.68rem', border: '1px solid #EF4444', color: '#EF4444', background: 'transparent' }} onClick={() => alert(`Reversed TRX: ${tx.id}`)}>
                                Reverse
                              </button>
                            ) : (
                              <span style={{ color: 'var(--color-text-muted)' }}>—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              </div>
            </div>

            {/* Recently Joined Users */}
            <div className="card" style={{ background: 'var(--color-bg-card)' }}>
              <div className="card-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700 }}>Recently joined users</h3>
                  <Link href="/admin/users" style={{ fontSize: '0.78rem', color: 'var(--color-brand-primary)', textDecoration: 'none', fontWeight: 600 }}>
                    View all
                  </Link>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)' }}>
                        <th style={{ padding: '0.75rem 0', fontWeight: 600 }}>User</th>
                        <th style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>Phone number</th>
                        <th style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>Role</th>
                        <th style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>Joined on</th>
                        <th style={{ padding: '0.75rem 0', fontWeight: 600, textAlign: 'right' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {joinedUsers.map((user, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                          <td style={{ padding: '0.875rem 0', fontWeight: 600, color: 'var(--color-text-secondary)' }}>{user.name}</td>
                          <td style={{ padding: '0.875rem 0.5rem', fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>{user.phone}</td>
                          <td style={{ padding: '0.875rem 0.5rem' }}>
                            <span className="badge" style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: user.roleColor, border: `1.5px solid ${user.roleColor}` }}>
                              {user.role}
                            </span>
                          </td>
                          <td style={{ padding: '0.875rem 0.5rem', color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>{user.joined}</td>
                          <td style={{ padding: '0.875rem 0', textAlign: 'right' }}>
                            <span className="badge badge-success" style={{ fontSize: '0.68rem', padding: '0.15rem 0.5rem' }}>
                              {user.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              </div>
            </div>

          </div>

          {/* Right Column (Provider health, Support tickets, Audit log) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Provider health */}
            <div className="card" style={{ background: 'var(--color-bg-card)' }}>
              <div className="card-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h3 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.02em' }}>Provider health</h3>
                  <Link href="/admin/pricing" style={{ fontSize: '0.78rem', color: 'var(--color-brand-primary)', textDecoration: 'none', fontWeight: 600 }}>
                    View all
                  </Link>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)' }}>
                        <th style={{ padding: '0.5rem 0', fontWeight: 600 }}>Provider</th>
                        <th style={{ padding: '0.5rem 0.35rem', fontWeight: 600 }}>Status</th>
                        <th style={{ padding: '0.5rem 0.35rem', fontWeight: 600 }}>Success rate</th>
                        <th style={{ padding: '0.5rem 0', fontWeight: 600, textAlign: 'right' }}>Avg. latency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {providerHealth.map((p, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                          <td style={{ padding: '0.625rem 0', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <ProviderIcon provider={p.name} size={16} />
                              <span>{p.name}</span>
                            </div>
                          </td>
                          <td style={{ padding: '0.625rem 0.35rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: p.color, display: 'inline-block' }}></span>
                              <span style={{ fontSize: '0.72rem', color: 'var(--color-text-secondary)' }}>{p.status}</span>
                            </div>
                          </td>
                          <td style={{ padding: '0.625rem 0.35rem', fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-text-primary)' }}>{p.success}</td>
                          <td style={{ padding: '0.625rem 0', fontWeight: 600, color: 'var(--color-text-muted)', textAlign: 'right', fontFamily: 'monospace' }}>{p.latency}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              </div>
            </div>

            {/* Support tickets */}
            <div className="card" style={{ background: 'var(--color-bg-card)' }}>
              <div className="card-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h3 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.02em' }}>Support tickets</h3>
                  <Link href="/admin/tickets" style={{ fontSize: '0.78rem', color: 'var(--color-brand-primary)', textDecoration: 'none', fontWeight: 600 }}>
                    View all
                  </Link>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)' }}>
                        <th style={{ padding: '0.5rem 0', fontWeight: 600 }}>Ticket ID</th>
                        <th style={{ padding: '0.5rem 0.35rem', fontWeight: 600 }}>Subject</th>
                        <th style={{ padding: '0.5rem 0.35rem', fontWeight: 600 }}>Priority</th>
                        <th style={{ padding: '0.5rem 0', fontWeight: 600, textAlign: 'right' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {supportTickets.map((t, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                          <td style={{ padding: '0.625rem 0', fontWeight: 600, color: 'var(--color-text-secondary)', fontFamily: 'monospace' }}>{t.id}</td>
                          <td style={{ padding: '0.625rem 0.35rem', color: 'var(--color-text-secondary)', fontWeight: 500 }}>{t.subject}</td>
                          <td style={{ padding: '0.625rem 0.35rem' }}>
                            <span style={{ color: t.priorityColor, fontWeight: 700, fontSize: '0.72rem' }}>{t.priority}</span>
                          </td>
                          <td style={{ padding: '0.625rem 0', textAlign: 'right' }}>
                            <span className={`badge ${t.statusColor}`} style={{ fontSize: '0.65rem', padding: '0.1rem 0.45rem' }}>
                              {t.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              </div>
            </div>

            {/* Audit log */}
            <div className="card" style={{ background: 'var(--color-bg-card)' }}>
              <div className="card-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h3 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.02em' }}>Audit log</h3>
                  <Link href="/admin/logs" style={{ fontSize: '0.78rem', color: 'var(--color-brand-primary)', textDecoration: 'none', fontWeight: 600 }}>
                    View all
                  </Link>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)' }}>
                        <th style={{ padding: '0.5rem 0', fontWeight: 600 }}>Action</th>
                        <th style={{ padding: '0.5rem 0.35rem', fontWeight: 600 }}>Description</th>
                        <th style={{ padding: '0.5rem 0.35rem', fontWeight: 600 }}>Performer</th>
                        <th style={{ padding: '0.5rem 0', fontWeight: 600, textAlign: 'right' }}>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                          <td style={{ padding: '0.625rem 0', fontWeight: 700, color: 'var(--color-brand-primary)', fontSize: '0.72rem' }}>{log.action}</td>
                          <td style={{ padding: '0.625rem 0.35rem', color: 'var(--color-text-secondary)' }}>{log.desc}</td>
                          <td style={{ padding: '0.625rem 0.35rem', color: 'var(--color-text-muted)', fontSize: '0.72rem', fontFamily: 'monospace' }}>{log.performer.split('@')[0]}</td>
                          <td style={{ padding: '0.625rem 0', color: 'var(--color-text-muted)', fontSize: '0.72rem', textAlign: 'right' }}>{log.date.split(' ')[1]} {log.date.split(' ')[2]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              </div>
            </div>

          </div>

        </div>

      </div>
    </AppLayout>
  );
}
