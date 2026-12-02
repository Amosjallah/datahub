'use client';

import React, { useState } from 'react';
import AppLayout from '@/components/AppLayout';
import { Shield, ShieldAlert, Key, RefreshCw } from 'lucide-react';

export default function AdminLogs() {
  const [logs, setLogs] = useState<Array<{ id: string; action: string; desc: string; performer: string; ip: string; date: string }>>([]);

  const [search, setSearch] = useState('');

  const filtered = logs.filter(l => 
    l.action.toLowerCase().includes(search.toLowerCase()) || 
    l.desc.toLowerCase().includes(search.toLowerCase()) || 
    l.performer.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppLayout userName="Admin User" userRole="admin">
      <div className="animate-fade-up">
        {/* Header */}
        <div style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>🛡️ System Audit Logs</h1>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Track administrator logins, configuration changes, API rotations, and system actions.</p>
        </div>

        {/* Filter controls */}
        <div className="card" style={{ padding: '1rem 1.25rem', marginBottom: '1.5rem', border: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <input 
              type="text" 
              placeholder="Search audit actions, descriptions, or performers..." 
              className="form-input" 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ fontSize: '0.875rem' }} 
            />
          </div>
        </div>

        {/* Audit Logs Table */}
        <div className="card" style={{ border: '1px solid var(--color-border)', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-muted)', backgroundColor: 'var(--color-bg-surface)' }}>
                <th style={{ padding: '1rem 1.25rem', fontWeight: 700 }}>Action Event</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Log Description</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>Performer</th>
                <th style={{ padding: '1rem 0.5rem', fontWeight: 700 }}>IP Address</th>
                <th style={{ padding: '1rem 1.25rem', fontWeight: 700, textAlign: 'right' }}>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(l => (
                <tr key={l.id} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                  <td style={{ padding: '1rem 1.25rem', fontWeight: 700, fontSize: '0.75rem', color: l.action.includes('SUSPEND') || l.action.includes('REVERSE') ? '#EF4444' : 'var(--color-brand-primary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      {l.action.includes('API_KEY') ? <Key size={13} /> : <Shield size={13} />}
                      <span>{l.action}</span>
                    </div>
                  </td>
                  <td style={{ padding: '1rem 0.5rem', color: 'var(--color-text-secondary)', maxWidth: '300px', whiteSpace: 'normal', lineHeight: '1.4' }}>{l.desc}</td>
                  <td style={{ padding: '1rem 0.5rem', color: 'var(--color-text-primary)', fontWeight: 600 }}>{l.performer}</td>
                  <td style={{ padding: '1rem 0.5rem', fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>{l.ip}</td>
                  <td style={{ padding: '1rem 1.25rem', textAlign: 'right', color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>{l.date}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '3rem' }}>
                    <p style={{ color: 'var(--color-text-muted)' }}>No logs matched your criteria.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  );
}
