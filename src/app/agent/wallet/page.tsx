'use client';

import React, { useState, useEffect, useCallback } from 'react';
import AppLayout from '@/components/AppLayout';
import { Wallet, Loader2, CheckCircle2, AlertTriangle, RefreshCw, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

interface WithdrawalItem {
  id: string;
  amount: number;
  payout_method: string;
  account_number: string;
  account_name: string;
  bank_name?: string | null;
  status: 'pending' | 'processing' | 'paid' | 'rejected';
  reference: string;
  admin_note?: string | null;
  created_at: string;
}

interface LedgerTx {
  id: string;
  amount: number;
  type: string;
  reference: string;
  description?: string;
  created_at: string;
}

const METHOD_LABELS: Record<string, string> = {
  mtn_momo: 'MTN Mobile Money',
  telecel_cash: 'Telecel Cash',
  at_money: 'AT Money',
  bank_transfer: 'Bank Transfer',
};

export default function AgentWallet() {
  const [userId, setUserId] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState('Agent');
  const [walletId, setWalletId] = useState<string | null>(null);
  const [balance, setBalance] = useState(0);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [transactions, setTransactions] = useState<LedgerTx[]>([]);
  const [loading, setLoading] = useState(true);

  // Withdrawal form state
  const [payoutMethod, setPayoutMethod] = useState<'mtn_momo' | 'telecel_cash' | 'at_money' | 'bank_transfer'>('mtn_momo');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'withdrawals' | 'ledger'>('withdrawals');

  const loadWallet = useCallback(async (uid: string) => {
    try {
      const res = await fetch(`/api/agent/withdrawals?userId=${encodeURIComponent(uid)}`);
      const data = await res.json();
      if (data?.success) {
        setBalance(Number(data.balance || 0));
        setWalletId(data.walletId || null);
        if (data.businessName) setBusinessName(data.businessName);
        setWithdrawals(Array.isArray(data.withdrawals) ? data.withdrawals : []);
        setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      }
    } catch (err) {
      console.warn('[AgentWallet] Failed to load wallet:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      if (!isSupabaseConfigured() || !supabase) {
        setLoading(false);
        return;
      }
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          setUserId(user.id);
          const metaBiz = user.user_metadata?.business_name || user.user_metadata?.full_name || 'Agent';
          setBusinessName(metaBiz);
          if (user.user_metadata?.phone) setAccountNumber(user.user_metadata.phone);
          if (user.user_metadata?.full_name) setAccountName(user.user_metadata.full_name);
          await loadWallet(user.id);
        } else {
          setLoading(false);
        }
      } catch {
        setLoading(false);
      }
    }
    init();
  }, [loadWallet]);

  const handleWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!userId) {
      setFeedback({ type: 'error', text: 'Please sign in as an agent to submit a withdrawal request.' });
      return;
    }

    const parsed = parseFloat(payoutAmount);
    if (isNaN(parsed) || parsed < 1) {
      setFeedback({ type: 'error', text: 'Minimum withdrawal amount is GH₵1.00.' });
      return;
    }
    if (parsed > balance) {
      setFeedback({ type: 'error', text: `Insufficient wallet balance. Available: GH₵${balance.toFixed(2)}.` });
      return;
    }
    if (!accountNumber.trim() || !accountName.trim()) {
      setFeedback({ type: 'error', text: 'Please provide your payout account number and account name.' });
      return;
    }
    if (payoutMethod === 'bank_transfer' && !bankName.trim()) {
      setFeedback({ type: 'error', text: 'Please enter your bank name for bank transfers.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/agent/withdrawals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          amount: parsed,
          payoutMethod,
          accountNumber: accountNumber.trim(),
          accountName: accountName.trim(),
          bankName: payoutMethod === 'bank_transfer' ? bankName.trim() : undefined,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data?.success) {
        setFeedback({ type: 'error', text: data?.message || 'Could not process withdrawal request.' });
        return;
      }

      setFeedback({ type: 'success', text: data.message || 'Withdrawal request submitted!' });
      setPayoutAmount('');
      setActiveTab('withdrawals');
      await loadWallet(userId);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Network error while requesting withdrawal.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout userName={businessName} userRole="agent" balance={balance}>
      <div className="animate-fade-up">
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
          <div>
            <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>💳 Reseller Wallet &amp; Withdrawals</h1>
            <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
              Request Mobile Money or Bank payouts from your reseller earnings and audit your statement ledger.
            </p>
          </div>
          {userId && (
            <button
              type="button"
              onClick={() => loadWallet(userId)}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <RefreshCw size={14} /> Refresh Balance
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
          {/* Balance card & Payout form */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Balance Card */}
            <div className="card" style={{ background: 'linear-gradient(135deg, var(--color-brand-primary) 0%, #004DDF 100%)', color: '#FFF', padding: '1.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', opacity: 0.85, fontWeight: 600 }}>
                    {businessName ? `${businessName} · Available Balance` : 'VTU Reseller Balance'}
                  </div>
                  <div style={{ fontSize: '1.9rem', fontWeight: 800, margin: '0.25rem 0', fontFamily: 'monospace' }}>
                    {loading ? 'Loading...' : `GH₵${balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </div>
                </div>
                <Wallet size={28} style={{ opacity: 0.85 }} />
              </div>
              <div style={{ fontSize: '0.72rem', opacity: 0.85, fontFamily: 'monospace' }}>
                {walletId ? `Wallet ID: ${walletId}` : 'Agent Payout Wallet'}
              </div>
            </div>

            {/* Payout Request Form */}
            <div className="card" style={{ border: '1px solid var(--color-border)', padding: '1.5rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.35rem' }}>Withdraw to MoMo or Bank</h3>
              <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginBottom: '1.25rem' }}>
                Enter your payout details below. Funds are held safely until admin settles your transfer.
              </p>

              {feedback && (
                <div
                  className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-danger'}`}
                  style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem' }}
                >
                  {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                  <span>{feedback.text}</span>
                </div>
              )}

              <form onSubmit={handleWithdrawal}>
                <div className="form-group">
                  <label className="form-label">Payout Channel</label>
                  <select
                    className="form-input"
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as any)}
                    style={{ background: 'var(--color-bg-elevated)', border: '1px solid var(--color-border)' }}
                  >
                    <option value="mtn_momo">MTN Mobile Money</option>
                    <option value="telecel_cash">Telecel Cash</option>
                    <option value="at_money">AT Money (AirtelTigo)</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>

                {payoutMethod === 'bank_transfer' && (
                  <div className="form-group">
                    <label className="form-label">Bank Name</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. GCB Bank, Ecobank, Fidelity Bank"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">
                    {payoutMethod === 'bank_transfer' ? 'Bank Account Number' : 'Mobile Money Number'}
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={payoutMethod === 'bank_transfer' ? 'e.g. 123456789012' : 'e.g. 0244123456'}
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Account Holder Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Registered name on account"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <label className="form-label" style={{ marginBottom: 0 }}>Withdrawal Amount (GH₵)</label>
                    {balance > 0 && (
                      <button
                        type="button"
                        onClick={() => setPayoutAmount(balance.toFixed(2))}
                        style={{ background: 'none', border: 'none', color: 'var(--color-brand-primary)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                      >
                        Withdraw Max (GH₵{balance.toFixed(2)})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="0.00"
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    required
                    min="1"
                    max={balance > 0 ? balance : undefined}
                    step="0.01"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || loading}
                  className="btn btn-primary btn-full"
                  style={{ border: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}
                >
                  {submitting ? <Loader2 size={16} className="animate-spin" /> : <ArrowUpRight size={16} />}
                  {submitting ? 'Submitting Request...' : 'Submit Withdrawal Request'}
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Withdrawal Requests + Statement Ledger */}
          <div className="card" style={{ border: '1px solid var(--color-border)', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('withdrawals')}
                  className={`btn btn-sm ${activeTab === 'withdrawals' ? 'btn-primary' : 'btn-secondary'}`}
                >
                  Withdrawals ({withdrawals.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ledger')}
                  className={`btn btn-sm ${activeTab === 'ledger' ? 'btn-primary' : 'btn-secondary'}`}
                >
                  Wallet Ledger ({transactions.length})
                </button>
              </div>
            </div>

            {activeTab === 'withdrawals' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '470px', overflowY: 'auto' }}>
                {withdrawals.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                    No withdrawal requests yet.
                  </div>
                ) : (
                  withdrawals.map((wd) => (
                    <div key={wd.id} style={{ padding: '0.85rem', border: '1px solid var(--color-border-subtle)', borderRadius: '10px', background: 'var(--color-bg-surface)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                        <div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                            {METHOD_LABELS[wd.payout_method] || wd.payout_method}{wd.bank_name ? ` (${wd.bank_name})` : ''}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--color-text-secondary)', fontFamily: 'monospace', marginTop: '0.15rem' }}>
                            {wd.account_number} · {wd.account_name}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
                            {new Date(wd.created_at).toLocaleString('en-GH', { dateStyle: 'medium', timeStyle: 'short' })} · {wd.reference}
                          </div>
                          {wd.admin_note && (
                            <div style={{ fontSize: '0.72rem', color: '#F59E0B', marginTop: '0.3rem' }}>
                              Note: {wd.admin_note}
                            </div>
                          )}
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.92rem', color: 'var(--color-text-primary)' }}>
                            GH₵{Number(wd.amount).toFixed(2)}
                          </div>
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
                            style={{ fontSize: '0.65rem', textTransform: 'capitalize', marginTop: '0.25rem', display: 'inline-block' }}
                          >
                            {wd.status}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '470px', overflowY: 'auto' }}>
                {transactions.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                    No wallet transactions yet.
                  </div>
                ) : (
                  transactions.map((item) => {
                    const amt = Number(item.amount || 0);
                    const isCredit = amt >= 0;
                    return (
                      <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '0.75rem', border: '1px solid var(--color-border-subtle)', borderRadius: '8px', background: 'var(--color-bg-surface)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                          <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: isCredit ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)', color: isCredit ? '#10B981' : '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            {isCredit ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--color-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.description || item.type}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', marginTop: '0.15rem' }}>
                              {new Date(item.created_at).toLocaleString('en-GH', { dateStyle: 'medium', timeStyle: 'short' })} · {item.reference}
                            </div>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <span className={`badge ${isCredit ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '0.7rem', fontWeight: 700, fontFamily: 'monospace' }}>
                            {isCredit ? '+' : '-'}GH₵{Math.abs(amt).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
