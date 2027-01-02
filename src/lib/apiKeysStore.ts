import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createAdminClient, isSupabaseConfigured } from './supabase';

export type ApiKeyStatus = 'pending_verification' | 'active' | 'revoked';

export interface ApiKeyRecord {
  id: string;
  userId?: string | null;
  businessName: string;
  email: string;
  phone: string;
  key: string | null;
  status: ApiKeyStatus;
  verificationToken: string | null;
  emailVerified: boolean;
  createdAt: string;
  verifiedAt: string | null;
  lastUsedAt?: string | null;
}

const LOCAL_STORE_PATH = path.join(process.cwd(), '.api_keys_store.json');

declare global {
  // eslint-disable-next-line no-var
  var __apiKeysMemoryStore: ApiKeyRecord[] | undefined;
}

function readLocalStore(): ApiKeyRecord[] {
  if (global.__apiKeysMemoryStore) {
    return global.__apiKeysMemoryStore;
  }
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const raw = fs.readFileSync(LOCAL_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        global.__apiKeysMemoryStore = parsed;
        return parsed;
      }
    }
  } catch {
    // Fallback to in-memory store if filesystem is read-only
  }
  global.__apiKeysMemoryStore = [];
  return global.__apiKeysMemoryStore;
}

function writeLocalStore(records: ApiKeyRecord[]) {
  global.__apiKeysMemoryStore = records;
  try {
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(records, null, 2), 'utf8');
  } catch {
    // Ignore write failures on serverless/read-only filesystems
  }
}

export function generateApiKeyValue(): string {
  return `fa_sec_live_${crypto.randomBytes(16).toString('hex')}`;
}

export function generateVerificationToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function maskApiKey(key: string | null): string | null {
  if (!key) return null;
  if (key.length <= 16) return `${key.slice(0, 6)}...`;
  return `${key.slice(0, 14)}••••${key.slice(-4)}`;
}

function mapRowToRecord(row: any): ApiKeyRecord {
  return {
    id: row.id,
    userId: row.user_id || null,
    businessName: row.business_name || 'API Partner',
    email: row.email || '',
    phone: row.phone || '',
    key: row.key || null,
    status: (row.status as ApiKeyStatus) || 'pending_verification',
    verificationToken: row.verification_token || null,
    emailVerified: Boolean(row.email_verified),
    createdAt: row.created_at || new Date().toISOString(),
    verifiedAt: row.verified_at || null,
    lastUsedAt: row.last_used_at || null,
  };
}

export async function createApiKeyRequest(input: {
  businessName: string;
  email: string;
  phone: string;
  userId?: string | null;
}): Promise<ApiKeyRecord> {
  const now = new Date().toISOString();
  const normalizedEmail = input.email.trim().toLowerCase();
  const verificationToken = generateVerificationToken();

  const record: ApiKeyRecord = {
    id: `apk_${crypto.randomBytes(8).toString('hex')}`,
    userId: input.userId || null,
    businessName: input.businessName.trim(),
    email: normalizedEmail,
    phone: input.phone.trim(),
    key: null,
    status: 'pending_verification',
    verificationToken,
    emailVerified: false,
    createdAt: now,
    verifiedAt: null,
    lastUsedAt: null,
  };

  if (isSupabaseConfigured()) {
    try {
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from('api_keys')
        .insert({
          id: record.id,
          user_id: record.userId,
          business_name: record.businessName,
          email: record.email,
          phone: record.phone,
          key: null,
          status: record.status,
          verification_token: record.verificationToken,
          email_verified: false,
          created_at: record.createdAt,
        })
        .select('*')
        .single();

      if (!error && data) {
        return mapRowToRecord(data);
      }
      console.warn('[API Keys Store] Falling back to local store after DB insert error:', error?.message);
    } catch (err: any) {
      console.warn('[API Keys Store] Falling back to local store:', err?.message);
    }
  }

  const records = readLocalStore();
  records.unshift(record);
  writeLocalStore(records);
  return record;
}

export async function verifyApiKeyByToken(token: string): Promise<{
  success: boolean;
  alreadyVerified?: boolean;
  record?: ApiKeyRecord;
  message?: string;
}> {
  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    return { success: false, message: 'Verification token is missing.' };
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = createAdminClient();
      const { data: existing, error } = await supabase
        .from('api_keys')
        .select('*')
        .eq('verification_token', cleanToken)
        .maybeSingle();

      if (!error && existing) {
        if (existing.email_verified && existing.key) {
          return {
            success: true,
            alreadyVerified: true,
            record: mapRowToRecord(existing),
          };
        }

        const newKey = existing.key || generateApiKeyValue();
        const verifiedAt = new Date().toISOString();
        const { data: updated, error: updateErr } = await supabase
          .from('api_keys')
          .update({
            key: newKey,
            status: 'active',
            email_verified: true,
            verified_at: verifiedAt,
          })
          .eq('id', existing.id)
          .select('*')
          .single();

        if (!updateErr && updated) {
          return { success: true, record: mapRowToRecord(updated) };
        }
      }
    } catch (err: any) {
      console.warn('[API Keys Store] Supabase verify fallback:', err?.message);
    }
  }

  const records = readLocalStore();
  const idx = records.findIndex((r) => r.verificationToken === cleanToken);
  if (idx === -1) {
    return { success: false, message: 'Invalid or expired verification link.' };
  }

  const target = records[idx];
  if (target.emailVerified && target.key) {
    return { success: true, alreadyVerified: true, record: target };
  }

  target.key = target.key || generateApiKeyValue();
  target.status = 'active';
  target.emailVerified = true;
  target.verifiedAt = new Date().toISOString();
  records[idx] = target;
  writeLocalStore(records);

  return { success: true, record: target };
}

export async function listApiKeyRecords(): Promise<ApiKeyRecord[]> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from('api_keys')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        return data.map(mapRowToRecord);
      }
    } catch (err: any) {
      console.warn('[API Keys Store] Supabase list fallback:', err?.message);
    }
  }

  return readLocalStore().slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function updateApiKeyStatus(id: string, status: ApiKeyStatus): Promise<ApiKeyRecord | null> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from('api_keys')
        .update({ status })
        .eq('id', id)
        .select('*')
        .single();

      if (!error && data) {
        return mapRowToRecord(data);
      }
    } catch (err: any) {
      console.warn('[API Keys Store] Supabase status update fallback:', err?.message);
    }
  }

  const records = readLocalStore();
  const idx = records.findIndex((r) => r.id === id);
  if (idx === -1) return null;

  records[idx].status = status;
  writeLocalStore(records);
  return records[idx];
}
