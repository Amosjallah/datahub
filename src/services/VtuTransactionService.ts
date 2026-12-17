import { createAdminClient, isSupabaseConfigured } from '../lib/supabase';
import { WalletService } from './WalletService';
import { ProviderAdapterInterface } from './providers/ProviderAdapterInterface';
import { XpressPortalProviderAdapter } from './providers/XpressPortalProviderAdapter';

interface CreateTransactionPayload {
  userId: string;
  walletId: string;
  serviceId: string;
  amount: number;
  recipient: string;
  network: 'MTN' | 'Telecel' | 'AirtelTigo' | 'ECG' | 'GWCL' | string;
  serviceType: 'data' | 'airtime' | 'bill';
  planId?: number | string;
  capacity?: string | number;
  reference?: string;
}

export class VtuTransactionService {
  private walletService: WalletService;
  private provider: ProviderAdapterInterface;

  constructor(provider?: ProviderAdapterInterface) {
    this.walletService = new WalletService();
    this.provider = provider || new XpressPortalProviderAdapter();
  }

  /**
   * Process a VTU recharge from start to finish.
   */
  async processTransaction(payload: CreateTransactionPayload) {
    if (!isSupabaseConfigured()) {
      throw new Error('Database is not configured. Cannot process wallet recharge.');
    }

    const db = createAdminClient();
    const { data: walletRow, error: walletErr } = await db
      .from('wallets')
      .select('id, user_id, cached_balance')
      .eq('id', payload.walletId)
      .eq('user_id', payload.userId)
      .maybeSingle();

    if (walletErr || !walletRow) {
      throw new Error('Valid user wallet not found. Order was cancelled before contacting upstream provider.');
    }

    if (Number(walletRow.cached_balance || 0) < Number(payload.amount)) {
      throw new Error(`Insufficient wallet balance. Available: GH₵${Number(walletRow.cached_balance || 0).toFixed(2)}.`);
    }

    const reference = payload.reference || `VTU_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    let recordId = reference;

    // 1. Create a pending transaction record in Supabase
    try {
      const { data: record, error: recordError } = await db
        .from('transaction_records')
        .insert({
          user_id: payload.userId,
          service_id: payload.serviceId,
          amount: payload.amount,
          recipient: payload.recipient,
          status: 'pending',
        })
        .select()
        .single();

      if (!recordError && record) {
        recordId = record.id;
      }
    } catch (err: any) {
      console.warn('[VtuTransactionService] Supabase record creation skipped/failed:', err.message);
    }

    try {
      // 2. Debit the user's wallet (locks row, throws error if insufficient balance)
      const debitTxId = await this.walletService.debit({
        walletId: payload.walletId,
        amount: payload.amount,
        type: 'debit',
        reference,
        description: `VTU Purchase: ${payload.network} ${payload.serviceType} for ${payload.recipient}`,
      });

      if (!debitTxId || String(debitTxId).startsWith('MOCK_')) {
        throw new Error('Wallet debit could not be verified on ledger.');
      }

      // Update record status to processing
      if (recordId !== reference) {
        try {
          await db
            .from('transaction_records')
            .update({ status: 'processing' })
            .eq('id', recordId);
        } catch (_) {}
      }

    } catch (debitError: any) {
      if (recordId !== reference) {
        try {
          await db
            .from('transaction_records')
            .update({ status: 'failed', provider_reference: debitError.message })
            .eq('id', recordId);
        } catch (_) {}
      }
      throw debitError;
    }

    // 3. Call the provider API
    try {
      const response = await this.provider.recharge({
        recipient: payload.recipient,
        amount: payload.amount,
        network: payload.network,
        serviceType: payload.serviceType,
        reference,
        planId: payload.planId,
        capacity: payload.capacity,
      });

      if (response.success && (response.status === 'success' || response.status === 'processing')) {
        // Success or in-flight processing: Update record without triggering premature refund
        if (recordId !== reference) {
          try {
            await db
              .from('transaction_records')
              .update({
                status: response.status,
                provider_reference: response.providerReference,
              })
              .eq('id', recordId);
          } catch (_) {}
        }
        
        return { success: true, transactionId: recordId, status: response.status };
      } else {
        // Provider returned failure: Trigger auto-refund
        await this.handleRefund(payload.walletId, payload.amount, reference, recordId, response.errorMessage || 'Provider failure');
        return { success: false, errorMessage: response.errorMessage };
      }
    } catch (providerError: any) {
      // System/Network failure: Trigger auto-refund
      await this.handleRefund(payload.walletId, payload.amount, reference, recordId, providerError.message || 'System error');
      return { success: false, errorMessage: 'System recharge connection timeout. Auto-refunded.' };
    }
  }

  /**
   * Safe ledger refund.
   */
  private async handleRefund(walletId: string, amount: number, reference: string, recordId: string, reason: string) {
    const refundRef = `REFUND_${reference}`;
    const db = createAdminClient();
    
    // Credit back to user wallet
    await this.walletService.credit({
      walletId,
      amount,
      type: 'refund',
      reference: refundRef,
      description: `Refund for failed purchase. Reason: ${reason}`,
    });

    // Mark transaction record as reversed if connected
    if (isSupabaseConfigured() && recordId !== reference) {
      try {
        await db
          .from('transaction_records')
          .update({
            status: 'reversed',
            provider_reference: `Refunded: ${reason}`,
          })
          .eq('id', recordId);
      } catch (_) {}
    }
  }
}
