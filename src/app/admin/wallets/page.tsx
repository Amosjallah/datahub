'use client';

import React, { useState, useEffect, useCallback } from 'react';
import AppLayout from '@/components/AppLayout';
import { PlusCircle, MinusCircle, CheckCircle, XCircle, RefreshCw, Loader2 } from 'lucide-react';

interface WithdrawalRequest {
  id: string;
  user_id: string;
  amount: number;
  payout_method: string;
  account_number: string;
  account_name: string;
  bank_name?: string | null;
  status: 'pending' | 'processing' | 'paid' | 'rejected';
  reference: string;
  admin_note?: string | null;
  created_at: string;
  agent_name?: string;
  agent_email?: string;
}

const METHOD_LABELS: Record<string, string> = {
  mtn_momo: 'MTN MoMo',
  telecel_cash: 'Telecel Cash',
  at_money: 'AT Money',
  bank_transfer: 'Bank Transfer',
};

export default function AdminWallets() {
  const [users, setUsers] = useState<Array<{ id: string; name: string; email: string; phone: string; balance: number }>>([]);
  const [selectedUser, setSelectedUser] = useState('');
  const [amount, setAmount] = useState('');
  const [action, setAction] = useState<'credit' | 'debit'>('credit');
  const [logs, setLogs] = useState<Array<{ id: string; user: string; amount: string; type: string; note: string; date: string }>>([]);

  // Agent & Reseller Withdrawal Requests state
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [wdFilter, setWdFilter] = useState<string>('all');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [wdFeedback, setWdFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadWithdrawals = useCallback(async () => {
    try {
      const qs = wdFilter !== 'all' ? `?status=${encodeURIComponent(wdFilter)}` : '';
      const res = await fetch(`/api/admin/withdrawals${qs}`);
      const data = await res.json();
      if (Array.isArray(data?.withdrawals)) {
        setWithdrawals(data.withdrawals);
      }
    } catch (err) {
      console.warn('[AdminWallets] Could not load withdrawals:', err);
    }
  }, [wdFilter]);

  useEffect(() => {
    loadWithdrawals();
  }, [loadWithdrawals]);

  const handleWithdrawalAction = async (withdrawalId: string, wdAction: 'approve' | 'mark_paid' | 'reject') => {
    setWdFeedback(null);
    let adminNote = '';
    if (wdAction === 'reject') {
      adminNote = window.prompt('Reason for rejecting (amount will be automatically refunded to agent wallet):') || 'Rejected by admin';
    }
    setProcessingId(withdrawalId);
    try {
      const res = await fetch('/api/admin/withdrawals', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ withdrawalId, action: wdAction, adminNote }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setWdFeedback({ type: 'error', text: data?.message || 'Failed to update withdrawal status.' });
      } else {
        setWdFeedback({ type: 'success', text: data.message });
        await loadWithdrawals();
      }
    } catch (err: any) {
      setWdFeedback({ type: 'error', text: err.message || 'Network error updating withdrawal.' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleWalletUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) return;

    setUsers(users.map(u => {
      if (u.id === selectedUser) {
        const nextBalance = action === 'credit' ? u.balance + parsedAmount : u.balance - parsedAmount;

        const newLog = {
          id: `FL-00${logs.length + 1}`,
          user: u.name,
          amount: `GH₵${parsedAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
          type: action === 'credit' ? 'Credit' : 'Debit',
          note: `Manual wallet adjust by admin`,
          date: new Date().toLocaleString()
        };
        setLogs([newLog, ...logs]);

        return { ...u, balance: nextBalance };
      }
      return u;
    }));

    setAmount('');
  };

  return (
    <AppLayout userName="Admin User" userRole="admin">
      <div className="animate-fade-up">
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>💳 Agent Withdrawals &amp; Wallets</h1>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
            Review and settle agent &amp; reseller payout requests or adjust user wallets.
          </p>
        </div>

        {/* Section 1: Agent & Reseller Withdrawal Queue */}
        <div className="card" style={{ border: '1px solid var(--color-border)', padding: '1.5rem', marginBottom: '2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>Agent &amp; Reseller Withdrawal Requests</h3>
              <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                Approve, mark as paid after sending MoMo/Bank payout, or reject to auto-refund the agent&apos;s wallet.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              {['all', 'pending', 'processing', 'paid', 'rejected'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setWdFilter(st)}
                  className={`btn btn-sm ${wdFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ textTransform: 'capitalize' }}
                >
                  {st}
                </button>
              ))}
              <button type="button" onClick={loadWithdrawals} className="btn btn-secondary btn-sm" title="Refresh">
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          {wdFeedback && (
            <div className={`alert ${wdFeedback.type === 'success' ? 'alert-success' : 'alert-danger'}`} style={{ marginBottom: '1rem', fontSize: '0.84rem' }}>
              {wdFeedback.text}
            </div>
          )}

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)', backgroundColor: 'var(--color-bg-surface)' }}>
                  <th style={{ padding: '0.85rem 0.75rem' }}>Agent / Store</th>
                  <th style={{ padding: '0.85rem 0.5rem' }}>Payout Account</th>
                  <th style={{ padding: '0.85rem 0.5rem' }}>Amount</th>
                  <th style={{ padding: '0.85rem 0.5rem' }}>Status</th>
                  <th style={{ padding: '0.85rem 0.5rem' }}>Requested</th>
                  <th style={{ padding: '0.85rem 0.75rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                      No withdrawal requests found.
                    </td>
                  </tr>
                ) : (
                  withdrawals.map((wd) => (
                    <tr key={wd.id} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                      <td style={{ padding: '0.85rem 0.75rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>{wd.agent_name || wd.account_name}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>{wd.agent_email || wd.reference}</div>
                      </td>
                      <td style={{ padding: '0.85rem 0.5rem' }}>
                        <div style={{ fontWeight: 600 }}>{METHOD_LABELS[wd.payout_method] || wd.payout_method}{wd.bank_name ? ` (${wd.bank_name})` : ''}</div>
                        <div style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>
                          {wd.account_number} · {wd.account_name}
                        </div>
                      </td>
                      <td style={{ padding: '0.85rem 0.5rem', fontFamily: 'monospace', fontWeight: 800 }}>
                        GH₵{Number(wd.amount).toFixed(2)}
                      </td>
                      <td style={{ padding: '0.85rem 0.5rem' }}>
                        <span
                          className={`badge ${
                            wd.status === 'paid'
                              ? 'badge-success'
                              : wd.status === 'rejected'
                                ? 'badge-danger'
                                : wd.status === 'processing'
                                  ? 'badge-info'
                                  : 'badge-warning'
                          }`}
                          style={{ textTransform: 'capitalize' }}
                        >
                          {wd.status}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem 0.5rem', fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>
                        {new Date(wd.created_at).toLocaleString('en-GH', { dateStyle: 'medium', timeStyle: 'short' })}
                      </td>
                      <td style={{ padding: '0.85rem 0.75rem', textAlign: 'right' }}>
                        {wd.status === 'pending' || wd.status === 'processing' ? (
                          <div style={{ display: 'inline-flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            {wd.status === 'pending' && (
                              <button
                                type="button"
                                disabled={processingId === wd.id}
                                onClick={() => handleWithdrawalAction(wd.id, 'approve')}
                                className="btn btn-secondary btn-sm"
                              >
                                Approve
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={processingId === wd.id}
                              onClick={() => handleWithdrawalAction(wd.id, 'mark_paid')}
                              className="btn btn-primary btn-sm"
                              style={{ backgroundColor: '#10B981', border: 'none', color: '#FFF', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                            >
                              {processingId === wd.id ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle size={12} />} Mark Paid
                            </button>
                            <button
                              type="button"
                              disabled={processingId === wd.id}
                              onClick={() => handleWithdrawalAction(wd.id, 'reject')}
                              className="btn btn-secondary btn-sm"
                              style={{ borderColor: '#EF4444', color: '#EF4444', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                            >
                              <XCircle size={12} /> Reject &amp; Refund
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', textTransform: 'capitalize' }}>
                            {wd.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 2: Manual Adjustments */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
          {/* Credit/Debit Form */}
          <div className="card" style={{ border: '1px solid var(--color-border)', padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1.25rem' }}>Trigger Balance Adjustment</h3>
            <form onSubmit={handleWalletUpdate}>
              <div className="form-group">
                <label className="form-label">Select Target User</label>
                <select
                  className="form-input"
                  value={selectedUser}
                  onChange={(e) => setSelectedUser(e.target.value)}
                  style={{ background: 'var(--color-bg-elevated)', border: '1px solid var(--color-border)' }}
                >
                  <option value="">No users loaded</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.name} (GH₵{u.balance.toLocaleString(undefined, { minimumFractionDigits: 2 })})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Action Type</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setAction('credit')}
                    className={`btn btn-sm ${action === 'credit' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: 1, border: action === 'credit' ? 'none' : '1px solid var(--color-border)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}
                  >
                    <PlusCircle size={14} /> Credit
                  </button>
                  <button
                    type="button"
                    onClick={() => setAction('debit')}
                    className={`btn btn-sm ${action === 'debit' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ flex: 1, border: action === 'debit' ? 'none' : '1px solid var(--color-border)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}
                  >
                    <MinusCircle size={14} /> Debit
                  </button>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Amount (GH₵)</label>
                <input
                  type="number"
                  className="form-input"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  step="0.01"
                  min="0.01"
                />
              </div>

              <button type="submit" disabled={!selectedUser} className="btn btn-primary btn-full" style={{ backgroundColor: action === 'credit' ? '#10B981' : '#EF4444', border: 'none' }}>
                Execute {action === 'credit' ? 'Credit' : 'Debit'}
              </button>
            </form>
          </div>

          {/* Funding Logs */}
          <div className="card" style={{ border: '1px solid var(--color-border)', padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1.25rem' }}>Recent Wallet Actions</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '310px', overflowY: 'auto' }}>
              {logs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                  No manual wallet adjustments yet.
                </div>
              ) : (
                logs.map(log => (
                  <div key={log.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem', border: '1px solid var(--color-border-subtle)', borderRadius: '8px', background: 'var(--color-bg-surface)' }}>
                    <div>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>{log.user}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', marginTop: '0.15rem' }}>{log.note}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>{log.date}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className={`badge ${log.type === 'Credit' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '0.65rem' }}>
                        {log.type === 'Credit' ? '+' : '-'} {log.amount}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
