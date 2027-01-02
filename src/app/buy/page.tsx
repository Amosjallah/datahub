'use client';

import React, { useState, useEffect } from 'react';
import PublicLayout from '@/components/PublicLayout';
import { Loader2, Database, CheckCircle2, Star, ShieldCheck, UserCheck, Users, CreditCard, X, Phone, AlertTriangle, FileText } from 'lucide-react';
import { broadcastTransaction } from '@/lib/liveTransactions';
import { dataServices } from '@/lib/servicesData';

interface Package {
  id: string;
  network: 'YELLO' | 'TELECEL' | 'AT';
  capacity: string;
  price: number;
  agentPrice: number;
  displayName: string;
  inStock: boolean;
}

const initialPackages: Package[] = dataServices.map((s) => ({
  id: s.id,
  network: s.network === 'MTN' ? 'YELLO' : s.network === 'Telecel' ? 'TELECEL' : 'AT',
  capacity: `${s.capacity || String(s.volume || '').replace(/\D/g, '')} GB`,
  price: s.retail_price,
  agentPrice: s.agent_price,
  displayName: `${s.network === 'AirtelTigo' ? 'AT' : s.network} ${s.volume} (Non-Expiry)`,
  inStock: s.status === 'available',
}));

export default function Buy() {
  const [activeService, setActiveService] = useState<'data' | 'airtime' | 'voucher' | 'bulk'>('data');
  const [activeNetwork, setActiveNetwork] = useState<'YELLO' | 'TELECEL' | 'AT'>('YELLO');
  const [packagesList, setPackagesList] = useState<Package[]>(initialPackages);
  const [selectedPackage, setSelectedPackage] = useState<Package | null>(null);
  const [agentRef, setAgentRef] = useState<string | null>(null);
  const [agentStoreName, setAgentStoreName] = useState<string | null>(null);
  const [agentCustomPrices, setAgentCustomPrices] = useState<Record<string, number>>({});

  // Airtime State
  const [airtimeNetwork, setAirtimeNetwork] = useState<'MTN' | 'Telecel' | 'AirtelTigo'>('MTN');
  const [airtimeAmount, setAirtimeAmount] = useState<string>('10');
  const [airtimeBuyFor, setAirtimeBuyFor] = useState<'self' | 'others'>('self');

  // Result Checker (Voucher) State
  const [vouchersList, setVouchersList] = useState<Array<{ id: string; name: string; slug: string; description: string; price: number; available: number }>>([
    { id: 'e5cd95ca-ed2d-47ca-b8d4-bbfaf8780f78', name: 'WASSCE RESULTS CHECKER', slug: 'wassce_results_checker', description: 'Check your WASSCE results online (1 candidate).', price: 17.50, available: 10 },
    { id: 'b3381827-4100-4e5f-b22e-c3faaac35aad', name: 'BECE RESULTS CHECKER', slug: 'bece_results_checker', description: 'Check your BECE results online (1 candidate).', price: 17.50, available: 10 },
  ]);
  const [selectedVoucherId, setSelectedVoucherId] = useState<string>('e5cd95ca-ed2d-47ca-b8d4-bbfaf8780f78');

  // Purchase targets: 'self' vs 'others'
  const [dataBuyFor, setDataBuyFor] = useState<'self' | 'others'>('self');

  // Form Fields: Payer MoMo number (where money is deducted from) & Recipient number (where service goes)
  const [payerPhone, setPayerPhone] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [customerName, setCustomerName] = useState('');

  // Bulk Purchase Fields for customer/corporate ordering
  const [bulkNumbersInput, setBulkNumbersInput] = useState('');
  const [bulkPackage, setBulkPackage] = useState<Package | null>(null);
  const [bulkNetwork, setBulkNetwork] = useState<'YELLO' | 'TELECEL' | 'AT'>('YELLO');

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [message, setMessage] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const resetStatus = () => {
    setSuccess(false);
    setMessage('');
    setPaymentError(null);
    setLoading(false);
  };

  // Check for Agent Referral, service/network query params & Paystack callback
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);

    const svcParam = (params.get('service') || params.get('tab') || '').toLowerCase();
    if (svcParam === 'airtime') setActiveService('airtime');
    else if (svcParam === 'voucher' || svcParam === 'checker' || svcParam === 'results') setActiveService('voucher');
    else if (svcParam === 'bulk') setActiveService('bulk');
    else if (svcParam === 'data') setActiveService('data');

    const netParam = (params.get('network') || '').toUpperCase();
    if (netParam === 'YELLO' || netParam === 'MTN') {
      setActiveNetwork('YELLO');
      setAirtimeNetwork('MTN');
    } else if (netParam === 'TELECEL') {
      setActiveNetwork('TELECEL');
      setAirtimeNetwork('Telecel');
    } else if (netParam === 'AT' || netParam === 'AIRTELTIGO') {
      setActiveNetwork('AT');
      setAirtimeNetwork('AirtelTigo');
    }
    
    // 1. Capture Agent Referral Code ONLY when present in URL (or during active Paystack callback return)
    const refParam = params.get('agent') || params.get('ref') || params.get('referral');
    const isPaymentRef = refParam && (refParam.startsWith('ORDER_') || refParam.startsWith('WAL_') || refParam.length > 20);
    const payRef = params.get('reference') || params.get('trxref') || (isPaymentRef ? refParam : null);

    if (refParam && !isPaymentRef) {
      setAgentRef(refParam);
      sessionStorage.setItem('referral_ref', refParam);
      fetch(`/api/agent/store-info?ref=${encodeURIComponent(refParam)}`)
        .then((r) => r.json())
        .then((d) => {
          if (d?.agent?.business_name) setAgentStoreName(d.agent.business_name);
          if (d?.custom_prices) setAgentCustomPrices(d.custom_prices);
        })
        .catch(() => {});
    } else if (payRef) {
      const stored = sessionStorage.getItem('referral_ref');
      if (stored) {
        setAgentRef(stored);
        fetch(`/api/agent/store-info?ref=${encodeURIComponent(stored)}`)
          .then((r) => r.json())
          .then((d) => {
            if (d?.agent?.business_name) setAgentStoreName(d.agent.business_name);
            if (d?.custom_prices) setAgentCustomPrices(d.custom_prices);
          })
          .catch(() => {});
      }
    } else {
      sessionStorage.removeItem('referral_ref');
      localStorage.removeItem('referral_ref');
      setAgentRef(null);
      setAgentStoreName(null);
      setAgentCustomPrices({});
    }

    fetch('/api/xpressportal')
      .then((r) => r.json())
      .then((d) => {
        const liveVouchers = d?.xpressPortal?.vouchers;
        if (Array.isArray(liveVouchers) && liveVouchers.length > 0) {
          const mappedVouchers = liveVouchers.map((v: any) => ({
            id: String(v.id),
            name: String(v.name || 'Result Checker'),
            slug: String(v.slug || ''),
            description: String(v.description || 'Official WAEC Result Checker PIN'),
            price: Number(v.priceMinor || 1750) / 100,
            available: Number(v.available ?? 0),
          }));
          setVouchersList(mappedVouchers);
          setSelectedVoucherId(mappedVouchers[0].id);
        }
      })
      .catch(() => {});

    fetch('/api/vtu/recharge')
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.plans) && d.plans.length > 0) {
          const mapped: Package[] = d.plans.map((p: any) => ({
            id: String(p.id),
            network: p.network === 'MTN' ? 'YELLO' : p.network === 'Telecel' ? 'TELECEL' : 'AT',
            capacity: `${p.capacity || String(p.volume || '').replace(/\D/g, '')} GB`,
            price: Number(p.retailPrice ?? p.price),
            agentPrice: Number(p.agentPrice ?? p.retailPrice ?? p.price),
            displayName: `${p.network === 'AirtelTigo' ? 'AT' : p.network} ${p.volume || `${p.capacity}GB`} (Non-Expiry)`,
            inStock: p.inStock !== false,
          }));
          setPackagesList(mapped);
        }
      })
      .catch(() => {});

    // 2. Check for Paystack callback return
    if (payRef && payRef !== 'PAYSTACK_REF') {
      setLoading(true);
      fetch(`/api/paystack/verify?reference=${encodeURIComponent(payRef)}`)
        .then((res) => res.json())
        .then((data) => {
          setLoading(false);
          if (data.success) {
            setSuccess(true);
            setMessage(data.message || `Payment of GH₵${Number(data.amount).toFixed(2)} confirmed! Your order has been placed and is being dispatched.`);
          } else {
            setPaymentError(data.message || 'Payment or delivery could not be completed.');
          }
        })
        .catch(() => {
          setLoading(false);
          setPaymentError(`Could not confirm order status for reference ${payRef}. Please check with support if debited.`);
        });
    }
  }, []);

  const processPayment = async ({
    payAmount,
    deductFromPhone,
    deliverToPhone,
    serviceType = 'data',
    networkLabel,
    planIdOverride,
    broadcastInfo,
    buyFor = 'self',
    accountNum = undefined,
    recipientCount = 1,
    recipients,
  }: {
    payAmount: number;
    deductFromPhone: string;
    deliverToPhone: string;
    serviceType?: 'data' | 'airtime' | 'voucher';
    networkLabel?: string;
    planIdOverride?: string;
    description: string;
    broadcastInfo?: { name: string; network: 'MTN' | 'Telecel' | 'AirtelTigo'; bundle: string; amountStr: string };
    buyFor?: 'self' | 'others';
    accountNum?: string;
    recipientCount?: number;
    recipients?: string[];
  }) => {
    resetStatus();
    setLoading(true);

    try {
      const cleanPayer = deductFromPhone.replace(/\D/g, '') || '0000000000';
      const cleanRecipient = deliverToPhone.replace(/\D/g, '') || cleanPayer;
      const targetNet = networkLabel || (activeNetwork === 'YELLO' ? 'MTN' : activeNetwork === 'TELECEL' ? 'Telecel' : 'AirtelTigo');

      // PAYSTACK CHECKOUT
      const customerEmail = `${cleanPayer}@fadigitalservice.solutions`;

      const response = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: customerEmail,
          amount: payAmount,
          phone: cleanPayer,
          payer_phone: cleanPayer,
          recipient_phone: cleanRecipient,
          account_number: accountNum,
          buy_for: buyFor,
          service: serviceType,
          network: targetNet,
          planId: planIdOverride || (serviceType === 'data' ? (selectedPackage?.id || bulkPackage?.id) : undefined),
          capacity: serviceType === 'data' ? (recipients && recipients.length > 0 ? bulkPackage?.capacity : (selectedPackage?.capacity || bulkPackage?.capacity)) : undefined,
          recipientCount,
          recipients: recipients && recipients.length > 0 ? recipients : undefined,
          referral_code: agentRef || undefined,
          callbackUrl: `${window.location.origin}/buy${serviceType === 'airtime' ? '?service=airtime' : ''}`,
        }),
      });

      const data = await response.json().catch(() => null);
      setLoading(false);

      if (data?.success && data?.authorization_url) {
        if (broadcastInfo) {
          broadcastTransaction({
            name: broadcastInfo.name.trim() || 'Customer',
            network: broadcastInfo.network,
            bundle: broadcastInfo.bundle,
            amount: broadcastInfo.amountStr,
          });
        }

        // Redirect directly to Paystack Checkout URL (MoMo / Card)
        window.location.assign(data.authorization_url);
      } else {
        setPaymentError(data?.message || 'Unable to start Paystack checkout. Please try again.');
      }
    } catch (err: any) {
      setLoading(false);
      setPaymentError('Failed to connect to payment gateway: ' + (err.message || 'Unknown error'));
    }
  };

  // AIRTIME SUBMISSION
  const handleAirtimeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(airtimeAmount);
    if (!numAmount || isNaN(numAmount) || numAmount < 1) {
      setPaymentError('Please enter an airtime amount of at least GH₵ 1.00.');
      return;
    }

    const payer = payerPhone.trim();
    const recipient = airtimeBuyFor === 'self' ? payer : recipientPhone.trim();

    if (!payer) {
      setPaymentError('Please enter your Mobile Money number to pay.');
      return;
    }
    if (airtimeBuyFor === 'others' && !recipient) {
      setPaymentError('Please enter the recipient phone number who will receive the airtime.');
      return;
    }

    await processPayment({
      payAmount: numAmount,
      deductFromPhone: payer,
      deliverToPhone: recipient,
      serviceType: 'airtime',
      networkLabel: airtimeNetwork,
      buyFor: airtimeBuyFor,
      description: `GH₵ ${numAmount.toFixed(2)} ${airtimeNetwork} airtime top-up for ${recipient}.`,
      broadcastInfo: {
        name: customerName || 'Customer',
        network: airtimeNetwork,
        bundle: `GH₵${numAmount.toFixed(0)} Airtime`,
        amountStr: `GH₵ ${numAmount.toFixed(2)}`,
      },
    });
  };

  // 1. DATA SUBMISSION
  const handleDataSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackage) return;

    const payer = payerPhone.trim();
    const recipient = dataBuyFor === 'self' ? payer : recipientPhone.trim();

    if (!payer) {
      alert('Please enter your Mobile Money payment number to deduct payment from.');
      return;
    }
    if (dataBuyFor === 'others' && !recipient) {
      alert('Please enter the recipient phone number who will receive the data bundle.');
      return;
    }

    const net = selectedPackage.network === 'YELLO' ? 'MTN' : selectedPackage.network === 'TELECEL' ? 'Telecel' : 'AirtelTigo';
    await processPayment({
      payAmount: selectedPackage.price,
      deductFromPhone: payer,
      deliverToPhone: recipient,
      buyFor: dataBuyFor,
      description: `Data order of ${selectedPackage.capacity} initialized. Payment to be deducted from ${payer}.`,
      broadcastInfo: {
        name: customerName || 'Customer',
        network: net,
        bundle: selectedPackage.capacity,
        amountStr: `GH₵ ${selectedPackage.price.toFixed(2)}`,
      },
    });
  };

  // 2. BULK PURCHASE SUBMISSION (For customers / business clients ordering for multiple numbers)
  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkPackage) {
      alert('Please select a data bundle package for your bulk order.');
      return;
    }

    const payer = payerPhone.trim();
    if (!payer) {
      alert('Please enter your Mobile Money payment phone number.');
      return;
    }

    // Parse recipient phone numbers from textarea
    const rawNumbers = bulkNumbersInput
      .split(/[\n,;]+/)
      .map(n => n.trim().replace(/\D/g, ''))
      .filter(n => n.length >= 9);

    if (rawNumbers.length === 0) {
      alert('Please enter at least one valid Ghanaian phone number (e.g. 0244123456).');
      return;
    }

    const totalCost = rawNumbers.length * bulkPackage.price;
    const net = bulkPackage.network === 'YELLO' ? 'MTN' : bulkPackage.network === 'TELECEL' ? 'Telecel' : 'AirtelTigo';

    await processPayment({
      payAmount: totalCost,
      deductFromPhone: payer,
      deliverToPhone: rawNumbers[0],
      buyFor: 'others',
      networkLabel: net,
      planIdOverride: bulkPackage.id,
      recipientCount: rawNumbers.length,
      recipients: rawNumbers,
      description: `Bulk purchase of ${bulkPackage.capacity} for ${rawNumbers.length} recipients. Total GH₵ ${totalCost.toFixed(2)}. Deducted from ${payer}.`,
      broadcastInfo: {
        name: customerName || 'Corporate Client',
        network: net,
        bundle: `Bulk ${rawNumbers.length}x ${bulkPackage.capacity}`,
        amountStr: `GH₵ ${totalCost.toFixed(2)}`,
      },
    });
  };

  const effectivePackages = packagesList.map((p) => ({
    ...p,
    // When visiting via an agent's link (?ref=...), show only the agent's custom selling price (or default agent price), never retail price.
    price: agentRef ? (agentCustomPrices[p.id] ?? p.agentPrice ?? p.price) : p.price,
  }));
  const filteredPackages = effectivePackages.filter(p => p.network === activeNetwork);
  const filteredBulkPackages = effectivePackages.filter(p => p.network === bulkNetwork);

  return (
    <PublicLayout>
      <section style={{ padding: '3.5rem 0 5rem', background: '#030712', minHeight: '85vh' }}>
        <div className="container" style={{ maxWidth: '1000px' }}>
          
          {/* Active Agent Store Banner if referred */}
          {agentRef && (
            <div 
              style={{ 
                marginBottom: '2rem', 
                padding: '0.85rem 1.25rem', 
                background: 'linear-gradient(90deg, rgba(250, 204, 21, 0.15), rgba(250, 204, 21, 0.05))', 
                border: '1px solid rgba(250, 204, 21, 0.3)', 
                borderRadius: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Star size={18} color="#FACC15" fill="#FACC15" />
                <span style={{ fontSize: '0.9rem', color: '#FFFFFF', fontWeight: 600 }}>
                  You are shopping via Agent Store: <strong style={{ color: '#FACC15' }}>{agentStoreName || agentRef}</strong>
                  {agentStoreName && <span style={{ fontSize: '0.78rem', color: '#9CA3AF', marginLeft: '0.45rem' }}>({agentRef})</span>}
                </span>
              </div>
              <span style={{ fontSize: '0.78rem', color: '#9CA3AF', background: 'rgba(0,0,0,0.3)', padding: '0.2rem 0.6rem', borderRadius: '8px' }}>
                Verified Certified Partner
              </span>
            </div>
          )}

          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <span style={{ color: '#FACC15', textTransform: 'uppercase', fontSize: '0.78rem', fontWeight: 800, letterSpacing: '0.12em', display: 'block', marginBottom: '0.5rem' }}>
              {agentStoreName ? `Welcome to ${agentStoreName}` : 'Direct MoMo Deduction & Instant Delivery'}
            </span>
            <h1 style={{ fontSize: 'clamp(2rem, 5vw, 2.8rem)', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.75rem', letterSpacing: '-0.02em' }}>
              {agentStoreName ? agentStoreName.toUpperCase() : 'FA DIGITAL'}
            </h1>
            <p style={{ color: '#9CA3AF', fontSize: '1.02rem', maxWidth: '640px', margin: '0 auto' }}>
              {agentStoreName
                ? `Official partner storefront for ${agentStoreName}. Buy MTN, Telecel, or AirtelTigo data bundles and airtime via Paystack MoMo or Card with instant delivery.`
                : 'Buy MTN, Telecel, or AirtelTigo data bundles & instant airtime via Paystack MoMo or Card.'}
            </p>
          </div>

          {/* Service Tabs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', maxWidth: '720px', margin: '0 auto 2.5rem', gap: '0.5rem', backgroundColor: '#0F172A', padding: '0.35rem', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)' }}>
            {[
              { id: 'data', label: 'Buy Data', icon: Database },
              { id: 'airtime', label: 'Buy Airtime', icon: Phone },
              { id: 'voucher', label: 'Result Checkers', icon: FileText },
              { id: 'bulk', label: 'Bulk Data', icon: Users },
            ].map((srv) => {
              const isActive = activeService === srv.id;
              const Icon = srv.icon;
              return (
                <button
                  key={srv.id}
                  onClick={() => { setActiveService(srv.id as any); resetStatus(); setSelectedPackage(null); }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.75rem 0.5rem',
                    border: 'none',
                    borderRadius: '12px',
                    backgroundColor: isActive ? '#FACC15' : 'transparent',
                    color: isActive ? '#030712' : '#9CA3AF',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    transition: 'all 0.2s'
                  }}
                >
                  <Icon size={18} />
                  <span>{srv.label}</span>
                </button>
              );
            })}
          </div>

          {/* Top-level error / refund alert (visible even when no modal is open) */}
          {paymentError && !selectedPackage && (
            <div style={{ maxWidth: '640px', margin: '0 auto 1.5rem', padding: '1rem 1.25rem', borderRadius: '14px', backgroundColor: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.45)', color: '#FCA5A5', fontSize: '0.88rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <AlertTriangle size={18} style={{ flexShrink: 0, color: '#EF4444' }} />
                <span>{paymentError}</span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentError(null)}
                style={{ background: 'none', border: 'none', color: '#FCA5A5', cursor: 'pointer', padding: '0.2rem' }}
                aria-label="Dismiss error"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Success screen shared by all forms */}
          {success ? (
            <div style={{ padding: '3rem 2rem', backgroundColor: 'rgba(16, 185, 129, 0.05)', border: '1.5px solid rgba(16, 185, 129, 0.15)', borderRadius: '24px', textAlign: 'center', maxWidth: '600px', margin: '0 auto', animation: 'fadeUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) both' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '64px', height: '64px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10B981', marginBottom: '1.5rem' }}>
                <CheckCircle2 size={36} />
              </div>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.75rem' }}>Payment & Order Complete!</h3>
              <p style={{ color: '#9CA3AF', fontSize: '0.95rem', lineHeight: '1.6', marginBottom: '2rem' }}>
                {message}
              </p>
              <button
                onClick={resetStatus}
                className="btn btn-primary"
                style={{ padding: '0.75rem 2.5rem', color: '#030712' }}
              >
                Perform another purchase
              </button>
            </div>
          ) : (
            <div>
              {/* TAB 1: DATA BUNDLES */}
              {activeService === 'data' && (
                <div>
                  {/* Full-Width Zoomed Package Selection */}
                  <div>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '1rem' }}>
                      1. Choose Telecom Network
                    </h3>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.85rem', marginBottom: '2rem', maxWidth: '640px' }}>
                      <button
                        onClick={() => { setActiveNetwork('YELLO'); setSelectedPackage(null); }}
                        style={{
                          padding: '0.9rem',
                          borderRadius: '14px',
                          border: activeNetwork === 'YELLO' ? '2px solid #FACC15' : '1px solid rgba(255,255,255,0.1)',
                          backgroundColor: activeNetwork === 'YELLO' ? 'rgba(250, 204, 21, 0.12)' : '#0F172A',
                          color: '#FFFFFF',
                          fontWeight: 800,
                          fontSize: '0.95rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.5rem'
                        }}
                      >
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#FACC15' }} />
                        MTN
                      </button>

                      <button
                        onClick={() => { setActiveNetwork('TELECEL'); setSelectedPackage(null); }}
                        style={{
                          padding: '0.9rem',
                          borderRadius: '14px',
                          border: activeNetwork === 'TELECEL' ? '2px solid #EF4444' : '1px solid rgba(255,255,255,0.1)',
                          backgroundColor: activeNetwork === 'TELECEL' ? 'rgba(239, 68, 68, 0.12)' : '#0F172A',
                          color: '#FFFFFF',
                          fontWeight: 800,
                          fontSize: '0.95rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.5rem'
                        }}
                      >
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#EF4444' }} />
                        Telecel
                      </button>

                      <button
                        onClick={() => { setActiveNetwork('AT'); setSelectedPackage(null); }}
                        style={{
                          padding: '0.9rem',
                          borderRadius: '14px',
                          border: activeNetwork === 'AT' ? '2px solid #3B82F6' : '1px solid rgba(255,255,255,0.1)',
                          backgroundColor: activeNetwork === 'AT' ? 'rgba(59, 130, 246, 0.12)' : '#0F172A',
                          color: '#FFFFFF',
                          fontWeight: 800,
                          fontSize: '0.95rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.5rem'
                        }}
                      >
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#3B82F6' }} />
                        AirtelTigo
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                        2. Select Bundle Package
                      </h3>
                      <span style={{ fontSize: '0.82rem', color: '#9CA3AF' }}>
                        Tap any bundle to enter your phone number &amp; pay
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))', gap: '1rem' }}>
                      {filteredPackages.map((pkg) => {
                        const isSelected = selectedPackage?.id === pkg.id;
                        return (
                          <div
                            key={pkg.id}
                            onClick={() => { setSelectedPackage(pkg); setPaymentError(null); }}
                            style={{
                              padding: '1.4rem 1rem',
                              borderRadius: '16px',
                              backgroundColor: isSelected ? 'rgba(250, 204, 21, 0.14)' : '#0F172A',
                              border: isSelected ? '2px solid #FACC15' : '1px solid rgba(255,255,255,0.08)',
                              cursor: 'pointer',
                              textAlign: 'center',
                              transition: 'all 0.2s',
                              boxShadow: '0 8px 20px rgba(0,0,0,0.2)',
                            }}
                            className="hover-scale"
                          >
                            <span style={{ fontSize: '1.4rem', fontWeight: 900, color: '#FFFFFF', display: 'block', marginBottom: '0.35rem' }}>
                              {pkg.capacity}
                            </span>
                            <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#FACC15', display: 'block', marginBottom: '0.35rem' }}>
                              GH₵ {pkg.price.toFixed(2)}
                            </span>
                            <span style={{ fontSize: '0.72rem', color: '#9CA3AF', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
                              Non-Expiry
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Popup Modal Checkout Form (only shown when a package is selected) */}
                  {selectedPackage && (
                    <div
                      onClick={() => !loading && setSelectedPackage(null)}
                      style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 60,
                        backgroundColor: 'rgba(3, 7, 18, 0.82)',
                        backdropFilter: 'blur(6px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1rem',
                        overflowY: 'auto',
                      }}
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          width: '100%',
                          maxWidth: '480px',
                          backgroundColor: '#0F172A',
                          border: '1.5px solid rgba(250, 204, 21, 0.35)',
                          borderRadius: '22px',
                          padding: '1.75rem',
                          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.65)',
                          position: 'relative',
                          animation: 'fadeUp 0.2s cubic-bezier(0.16, 1, 0.3, 1) both',
                          maxHeight: '92vh',
                          overflowY: 'auto',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPackage(null)}
                          disabled={loading}
                          aria-label="Close checkout"
                          style={{
                            position: 'absolute',
                            top: '1rem',
                            right: '1rem',
                            width: '34px',
                            height: '34px',
                            borderRadius: '50%',
                            backgroundColor: 'rgba(255,255,255,0.08)',
                            border: 'none',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <X size={18} />
                        </button>

                        {/* Selected Package Summary */}
                        <div style={{ padding: '0.9rem 1rem', backgroundColor: 'rgba(250, 204, 21, 0.08)', border: '1px solid rgba(250, 204, 21, 0.25)', borderRadius: '14px', marginBottom: '1.25rem', marginRight: '2.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                          <div>
                            <span style={{ fontSize: '0.72rem', color: '#9CA3AF', display: 'block', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Package Selected</span>
                            <strong style={{ color: '#FFFFFF', fontSize: '1rem' }}>{selectedPackage.displayName}</strong>
                          </div>
                          <span style={{ fontSize: '1.25rem', fontWeight: 900, color: '#FACC15', flexShrink: 0 }}>
                            GH₵ {selectedPackage.price.toFixed(2)}
                          </span>
                        </div>

                        {/* Who are you buying for toggle */}
                        <div style={{ marginBottom: '1.25rem' }}>
                          <span style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#9CA3AF', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Who are you buying for?
                          </span>
                          <div style={{ display: 'flex', gap: '0.5rem', backgroundColor: '#030712', padding: '0.3rem', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <button
                              type="button"
                              onClick={() => setDataBuyFor('self')}
                              style={{
                                flex: 1,
                                padding: '0.55rem',
                                borderRadius: '8px',
                                border: 'none',
                                backgroundColor: dataBuyFor === 'self' ? '#FACC15' : 'transparent',
                                color: dataBuyFor === 'self' ? '#030712' : '#9CA3AF',
                                fontWeight: 800,
                                fontSize: '0.82rem',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '0.4rem',
                                transition: 'all 0.2s'
                              }}
                            >
                              <UserCheck size={15} /> Buying for Myself
                            </button>
                            <button
                              type="button"
                              onClick={() => setDataBuyFor('others')}
                              style={{
                                flex: 1,
                                padding: '0.55rem',
                                borderRadius: '8px',
                                border: 'none',
                                backgroundColor: dataBuyFor === 'others' ? '#FACC15' : 'transparent',
                                color: dataBuyFor === 'others' ? '#030712' : '#9CA3AF',
                                fontWeight: 800,
                                fontSize: '0.82rem',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '0.4rem',
                                transition: 'all 0.2s'
                              }}
                            >
                              <Users size={15} /> Buying for Others
                            </button>
                          </div>
                        </div>

                        <form onSubmit={handleDataSubmit}>
                          {paymentError && (
                            <div style={{ marginBottom: '1rem', padding: '0.75rem 0.9rem', borderRadius: '10px', backgroundColor: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.4)', color: '#FCA5A5', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                              <span>{paymentError}</span>
                            </div>
                          )}
                          
                          {/* CASE 1: BUYING FOR MYSELF */}
                          {dataBuyFor === 'self' && (
                            <div style={{ marginBottom: '1.25rem' }}>
                              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.4rem' }}>
                                Your Phone Number (MoMo Payment & Data Delivery)
                              </label>
                              <p style={{ fontSize: '0.75rem', color: '#9CA3AF', marginBottom: '0.5rem', lineHeight: '1.4' }}>
                                Payment prompt will be sent to this number, and data will be loaded directly onto it.
                              </p>
                              <input
                                type="tel"
                                required
                                autoFocus
                                placeholder="e.g. 0244123456 or 0502515547"
                                value={payerPhone}
                                onChange={(e) => setPayerPhone(e.target.value)}
                                style={{ width: '100%', height: '46px', backgroundColor: '#030712', border: '1.5px solid rgba(250,204,21,0.3)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.95rem', outline: 'none' }}
                              />
                            </div>
                          )}

                          {/* CASE 2: BUYING FOR SOMEONE ELSE */}
                          {dataBuyFor === 'others' && (
                            <>
                              {/* Field 1: Recipient Phone Number */}
                              <div style={{ marginBottom: '1.1rem' }}>
                                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.35rem' }}>
                                  Recipient Phone Number (Who Receives Data)
                                </label>
                                <p style={{ fontSize: '0.74rem', color: '#9CA3AF', marginBottom: '0.4rem' }}>
                                  Enter the number that should receive the {activeNetwork === 'YELLO' ? 'MTN' : activeNetwork === 'TELECEL' ? 'Telecel' : 'AirtelTigo'} bundle.
                                </p>
                                <input
                                  type="tel"
                                  required
                                  autoFocus
                                  placeholder="e.g. 0244123456"
                                  value={recipientPhone}
                                  onChange={(e) => setRecipientPhone(e.target.value)}
                                  style={{ width: '100%', height: '46px', backgroundColor: '#030712', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.95rem', outline: 'none' }}
                                />
                              </div>

                              {/* Field 2: Payer MoMo Phone Number */}
                              <div style={{ marginBottom: '1.25rem' }}>
                                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#FACC15', marginBottom: '0.35rem' }}>
                                  Your Mobile Money Number (Payment Deduction)
                                </label>
                                <p style={{ fontSize: '0.74rem', color: '#9CA3AF', marginBottom: '0.4rem' }}>
                                  Enter your number where the money will be deducted from via MoMo prompt.
                                </p>
                                <input
                                  type="tel"
                                  required
                                  placeholder="e.g. 0502515547"
                                  value={payerPhone}
                                  onChange={(e) => setPayerPhone(e.target.value)}
                                  style={{ width: '100%', height: '46px', backgroundColor: '#030712', border: '1.5px solid rgba(250,204,21,0.4)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.95rem', outline: 'none' }}
                                />
                              </div>
                            </>
                          )}

                          {/* Payment Gateway Info */}
                          <div style={{ marginBottom: '1.25rem', padding: '0.65rem 0.85rem', borderRadius: '10px', border: '1px solid rgba(250,204,21,0.3)', backgroundColor: 'rgba(250,204,21,0.06)', color: '#FACC15', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                            <span>⚡ Paystack Instant Checkout (MTN MoMo · Telecel Cash · AT Money · Card)</span>
                          </div>

                          <div style={{ marginBottom: '1.5rem' }}>
                            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#9CA3AF', marginBottom: '0.35rem' }}>
                              Your Name (Optional)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Kwame Mensah"
                              value={customerName}
                              onChange={(e) => setCustomerName(e.target.value)}
                              style={{ width: '100%', height: '42px', backgroundColor: '#030712', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.85rem', outline: 'none' }}
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={loading}
                            className="btn btn-primary"
                            style={{ width: '100%', height: '50px', color: '#030712', fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', opacity: loading ? 0.6 : 1 }}
                          >
                            {loading ? <Loader2 size={18} className="animate-spin" /> : (
                              <>
                                <CreditCard size={18} />
                                Deduct GH₵ {selectedPackage.price.toFixed(2)} from MoMo
                              </>
                            )}
                          </button>
                        </form>

                        <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: '#9CA3AF', fontSize: '0.75rem' }}>
                          <ShieldCheck size={14} color="#10B981" />
                          <span>Prompt sent directly to your phone · BoG regulated rails</span>
                        </div>
                      </div>
                    </div>
                  )}

                </div>
              )}

              {/* TAB 2: BUY AIRTIME */}
              {activeService === 'airtime' && (
                <div style={{ maxWidth: '560px', margin: '0 auto', backgroundColor: '#0F172A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '20px', padding: '2rem' }}>
                  <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                    <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.35rem' }}>
                      Instant Airtime Top-Up
                    </h3>
                    <p style={{ fontSize: '0.82rem', color: '#9CA3AF' }}>
                      Top up MTN, Telecel, or AirtelTigo airtime instantly via Paystack MoMo or Card.
                    </p>
                  </div>

                  {paymentError && (
                    <div style={{ marginBottom: '1rem', padding: '0.75rem 0.9rem', borderRadius: '10px', backgroundColor: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.4)', color: '#FCA5A5', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                      <span>{paymentError}</span>
                    </div>
                  )}

                  <form onSubmit={handleAirtimeSubmit}>
                    {/* Network */}
                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#9CA3AF', marginBottom: '0.5rem' }}>
                        1. Choose Network
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                        {[
                          { id: 'MTN', label: 'MTN', color: '#FACC15' },
                          { id: 'Telecel', label: 'Telecel', color: '#EF4444' },
                          { id: 'AirtelTigo', label: 'AirtelTigo', color: '#3B82F6' },
                        ].map((net) => (
                          <button
                            key={net.id}
                            type="button"
                            onClick={() => setAirtimeNetwork(net.id as any)}
                            style={{
                              padding: '0.75rem',
                              borderRadius: '12px',
                              border: airtimeNetwork === net.id ? `2px solid ${net.color}` : '1px solid rgba(255,255,255,0.1)',
                              backgroundColor: airtimeNetwork === net.id ? 'rgba(255,255,255,0.08)' : '#030712',
                              color: '#FFF',
                              fontWeight: 800,
                              fontSize: '0.88rem',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.4rem',
                            }}
                          >
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: net.color }} />
                            {net.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Amount */}
                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#9CA3AF', marginBottom: '0.5rem' }}>
                        2. Airtime Amount (GH₵)
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.4rem', marginBottom: '0.65rem' }}>
                        {['5', '10', '20', '50', '100'].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setAirtimeAmount(amt)}
                            style={{
                              padding: '0.5rem 0.25rem',
                              borderRadius: '10px',
                              border: airtimeAmount === amt ? '1.5px solid #FACC15' : '1px solid rgba(255,255,255,0.1)',
                              backgroundColor: airtimeAmount === amt ? 'rgba(250,204,21,0.15)' : '#030712',
                              color: airtimeAmount === amt ? '#FACC15' : '#FFFFFF',
                              fontWeight: 800,
                              fontSize: '0.8rem',
                              cursor: 'pointer',
                            }}
                          >
                            ₵{amt}
                          </button>
                        ))}
                      </div>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        required
                        placeholder="Enter airtime amount (min GH₵1)"
                        value={airtimeAmount}
                        onChange={(e) => setAirtimeAmount(e.target.value)}
                        style={{ width: '100%', height: '46px', backgroundColor: '#030712', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.95rem', outline: 'none' }}
                      />
                    </div>

                    {/* Self vs Others */}
                    <div style={{ marginBottom: '1.25rem' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', backgroundColor: '#030712', padding: '0.3rem', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.08)' }}>
                        <button
                          type="button"
                          onClick={() => setAirtimeBuyFor('self')}
                          style={{
                            flex: 1, padding: '0.55rem', borderRadius: '8px', border: 'none',
                            backgroundColor: airtimeBuyFor === 'self' ? '#FACC15' : 'transparent',
                            color: airtimeBuyFor === 'self' ? '#030712' : '#9CA3AF',
                            fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                          }}
                        >
                          <UserCheck size={15} /> Buying for Myself
                        </button>
                        <button
                          type="button"
                          onClick={() => setAirtimeBuyFor('others')}
                          style={{
                            flex: 1, padding: '0.55rem', borderRadius: '8px', border: 'none',
                            backgroundColor: airtimeBuyFor === 'others' ? '#FACC15' : 'transparent',
                            color: airtimeBuyFor === 'others' ? '#030712' : '#9CA3AF',
                            fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                          }}
                        >
                          <Users size={15} /> Buying for Others
                        </button>
                      </div>
                    </div>

                    {airtimeBuyFor === 'others' && (
                      <div style={{ marginBottom: '1.1rem' }}>
                        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '0.35rem' }}>
                          Recipient Phone Number (Who Receives Airtime)
                        </label>
                        <input
                          type="tel"
                          required
                          placeholder="e.g. 0244123456"
                          value={recipientPhone}
                          onChange={(e) => setRecipientPhone(e.target.value)}
                          style={{ width: '100%', height: '46px', backgroundColor: '#030712', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.95rem', outline: 'none' }}
                        />
                      </div>
                    )}

                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#FACC15', marginBottom: '0.35rem' }}>
                        Your Mobile Money Number (Payment Deduction)
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="e.g. 0244123456 or 0502515547"
                        value={payerPhone}
                        onChange={(e) => setPayerPhone(e.target.value)}
                        style={{ width: '100%', height: '46px', backgroundColor: '#030712', border: '1.5px solid rgba(250,204,21,0.4)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.95rem', outline: 'none' }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="btn btn-primary"
                      style={{ width: '100%', height: '50px', color: '#030712', fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', opacity: loading ? 0.6 : 1 }}
                    >
                      {loading ? <Loader2 size={18} className="animate-spin" /> : (
                        <>
                          <CreditCard size={18} />
                          Deduct GH₵ {(parseFloat(airtimeAmount) || 0).toFixed(2)} for {airtimeNetwork} Airtime
                        </>
                      )}
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 3: RESULT CHECKERS (WASSCE / BECE) */}
              {activeService === 'voucher' && (
                <div style={{ maxWidth: '560px', margin: '0 auto', backgroundColor: '#0F172A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '20px', padding: '2rem' }}>
                  <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                    <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.35rem' }}>
                      WAEC Result Checkers
                    </h3>
                    <p style={{ fontSize: '0.82rem', color: '#9CA3AF' }}>
                      Buy WASSCE or BECE Result Checker PINs instantly via Paystack MoMo or Card.
                    </p>
                  </div>

                  {paymentError && (
                    <div style={{ marginBottom: '1rem', padding: '0.75rem 0.9rem', borderRadius: '10px', backgroundColor: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.4)', color: '#FCA5A5', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                      <span>{paymentError}</span>
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const chosen = vouchersList.find((v) => v.id === selectedVoucherId) || vouchersList[0];
                      if (!chosen) return;
                      const payer = payerPhone.trim();
                      if (!payer) {
                        setPaymentError('Please enter your Mobile Money number to pay.');
                        return;
                      }
                      await processPayment({
                        payAmount: chosen.price,
                        deductFromPhone: payer,
                        deliverToPhone: payer,
                        serviceType: 'voucher',
                        networkLabel: 'WAEC',
                        planIdOverride: chosen.id,
                        description: `${chosen.name} Result Checker`,
                        broadcastInfo: {
                          name: customerName || 'Customer',
                          network: 'MTN',
                          bundle: chosen.name,
                          amountStr: `GH₵ ${chosen.price.toFixed(2)}`,
                        },
                      });
                    }}
                  >
                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#9CA3AF', marginBottom: '0.5rem' }}>
                        1. Select Result Checker Type
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.65rem' }}>
                        {vouchersList.map((v) => {
                          const isSelected = selectedVoucherId === v.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => setSelectedVoucherId(v.id)}
                              style={{
                                padding: '1rem',
                                borderRadius: '14px',
                                border: isSelected ? '2px solid #FACC15' : '1px solid rgba(255,255,255,0.1)',
                                backgroundColor: isSelected ? 'rgba(250, 204, 21, 0.12)' : '#030712',
                                color: '#FFFFFF',
                                textAlign: 'left',
                                cursor: 'pointer',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '0.75rem',
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{v.name}</div>
                                <div style={{ fontSize: '0.76rem', color: '#9CA3AF', marginTop: '0.2rem' }}>
                                  {v.description} {v.available > 0 ? `(${v.available} in stock)` : ''}
                                </div>
                              </div>
                              <div style={{ fontWeight: 900, fontSize: '1.05rem', color: '#FACC15', fontFamily: 'monospace', flexShrink: 0 }}>
                                GH₵ {v.price.toFixed(2)}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#FACC15', marginBottom: '0.35rem' }}>
                        2. Your Mobile Money Number (To Deduct Payment &amp; Receive PIN)
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="e.g. 0244123456"
                        value={payerPhone}
                        onChange={(e) => setPayerPhone(e.target.value)}
                        style={{ width: '100%', height: '46px', backgroundColor: '#030712', border: '1.5px solid rgba(250,204,21,0.4)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.95rem', outline: 'none' }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="btn btn-primary"
                      style={{ width: '100%', height: '48px', color: '#030712', fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                    >
                      {loading ? <Loader2 size={18} className="animate-spin" /> : (
                        <>
                          <CreditCard size={18} />
                          Pay GH₵ {(vouchersList.find((v) => v.id === selectedVoucherId)?.price ?? 17.5).toFixed(2)} &amp; Get Checker PIN
                        </>
                      )}
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 4: BULK PURCHASE (FOR MULTIPLE RECIPIENTS / GROUPS) */}
              {activeService === 'bulk' && (
                <div style={{ maxWidth: '640px', margin: '0 auto', backgroundColor: '#0F172A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '20px', padding: '2rem' }}>
                  <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                    <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.35rem' }}>
                      Bulk Purchase &amp; Multi-Number Top-up
                    </h3>
                    <p style={{ fontSize: '0.82rem', color: '#9CA3AF' }}>
                      Distribute data bundles to multiple staff, family, or church members in one single payment transaction.
                    </p>
                  </div>

                  {paymentError && (
                    <div style={{ marginBottom: '1rem', padding: '0.75rem 0.9rem', borderRadius: '10px', backgroundColor: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.4)', color: '#FCA5A5', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                      <span>{paymentError}</span>
                    </div>
                  )}

                  <form onSubmit={handleBulkSubmit}>
                    {/* Choose Network */}
                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#9CA3AF', marginBottom: '0.4rem' }}>
                        1. Select Network
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                        {[
                          { id: 'YELLO', label: 'MTN', color: '#FACC15' },
                          { id: 'TELECEL', label: 'Telecel', color: '#EF4444' },
                          { id: 'AT', label: 'AirtelTigo', color: '#3B82F6' },
                        ].map((net) => (
                          <button
                            key={net.id}
                            type="button"
                            onClick={() => { setBulkNetwork(net.id as any); setBulkPackage(null); }}
                            style={{
                              padding: '0.65rem',
                              borderRadius: '10px',
                              border: bulkNetwork === net.id ? `2px solid ${net.color}` : '1px solid rgba(255,255,255,0.1)',
                              backgroundColor: bulkNetwork === net.id ? 'rgba(255,255,255,0.08)' : '#030712',
                              color: '#FFF',
                              fontWeight: 700,
                              fontSize: '0.85rem',
                              cursor: 'pointer',
                            }}
                          >
                            {net.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Choose Package */}
                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#9CA3AF', marginBottom: '0.4rem' }}>
                        2. Select Bundle Package per Number
                      </label>
                      <select
                        value={bulkPackage?.id || ''}
                        onChange={(e) => {
                          const pkg = effectivePackages.find(p => p.id === e.target.value);
                          setBulkPackage(pkg || null);
                        }}
                        required
                        style={{ width: '100%', height: '46px', backgroundColor: '#030712', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.9rem', outline: 'none' }}
                      >
                        <option value="">-- Choose Data Package --</option>
                        {filteredBulkPackages.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.displayName} — GH₵ {p.price.toFixed(2)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Numbers List */}
                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#9CA3AF', marginBottom: '0.4rem' }}>
                        3. Recipient Phone Numbers (One per line or comma-separated)
                      </label>
                      <textarea
                        rows={4}
                        required
                        placeholder="0244123456&#10;0558345678&#10;0502515547"
                        value={bulkNumbersInput}
                        onChange={(e) => setBulkNumbersInput(e.target.value)}
                        style={{ width: '100%', backgroundColor: '#030712', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '0.75rem 1rem', color: '#FFFFFF', fontSize: '0.9rem', outline: 'none', fontFamily: 'monospace' }}
                      />
                      <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: '0.25rem' }}>
                        Recipient count: <strong style={{ color: '#FACC15' }}>
                          {bulkNumbersInput.split(/[\n,;]+/).map(n => n.trim().replace(/\D/g, '')).filter(n => n.length >= 9).length}
                        </strong> numbers detected
                      </div>
                    </div>

                    {/* Payer Phone */}
                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#FACC15', marginBottom: '0.35rem' }}>
                        4. Your Mobile Money Number (To Deduct Payment)
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="e.g. 0244123456"
                        value={payerPhone}
                        onChange={(e) => setPayerPhone(e.target.value)}
                        style={{ width: '100%', height: '46px', backgroundColor: '#030712', border: '1.5px solid rgba(250,204,21,0.4)', borderRadius: '10px', padding: '0 1rem', color: '#FFFFFF', fontSize: '0.95rem', outline: 'none' }}
                      />
                    </div>

                    {/* Total cost summary */}
                    {bulkPackage && (
                      <div style={{ padding: '0.85rem 1rem', background: 'rgba(250,204,21,0.06)', border: '1px solid rgba(250,204,21,0.2)', borderRadius: '10px', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.85rem', color: '#9CA3AF' }}>Total Order Amount:</span>
                        <span style={{ fontSize: '1.2rem', fontWeight: 800, color: '#FACC15', fontFamily: 'monospace' }}>
                          GH₵ {(bulkNumbersInput.split(/[\n,;]+/).map(n => n.trim().replace(/\D/g, '')).filter(n => n.length >= 9).length * bulkPackage.price).toFixed(2)}
                        </span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="btn btn-primary"
                      style={{ width: '100%', height: '48px', color: '#030712', fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                    >
                      {loading ? <Loader2 size={18} className="animate-spin" /> : '📦 Pay via MoMo & Dispatch Bulk Order'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

        </div>
      </section>
    </PublicLayout>
  );
}
