/**
 * transaction.types.ts
 *
 * Type definitions for transaction history and details.
 */

// Transaction types for filtering
export type TransactionType =
  | "certificate_mint"
  | "certificate_transfer"
  | "certificate_revoke"
  | "certificate_renew"
  | "verification_submit"
  | "verification_complete"
  | "metadata_update"
  | "all";

// Transaction status
/**
 * Lifecycle states for a contract transaction:
 * - "pending": Submitted to the network but not yet confirmed. This is NOT final;
 *   the transaction may still be confirmed, fail, or be replaced. Do not treat
 *   pending transactions as settled.
 * - "success": Confirmed on-chain and applied successfully. Final state.
 * - "failed": Confirmed on-chain but rejected/reverted. Final state.
 * - "replaced": Superseded by another transaction (e.g. a fee bump or a
 *   conflicting transaction with the same sequence number). Final state; the
 *   original transaction will not be applied.
 */
export type TransactionStatus = "pending" | "success" | "failed" | "replaced";

// Transaction record
export interface Transaction {
  /** Unique transaction hash from Stellar */
  id: string;
  /** Transaction type for filtering */
  type: TransactionType;
  /** Current status */
  status: TransactionStatus;
  /** Unix timestamp */
  timestamp: number;
  /** User's public key involved in transaction */
  userAddress: string;
  /** Related certificate ID (if applicable) */
  certificateId?: string | undefined;
  /** Transaction amount in XLM (if applicable) */
  amount?: string | undefined;
  /** Brief description */
  description: string;
  /** Additional metadata */
  metadata?: Record<string, unknown> | undefined;
  /** Stellar Horizon transaction hash */
  stellarTxHash: string;
  /** Source account */
  sourceAccount: string;
  /** Fee paid in stroops */
  fee: number;
  /** Ledger number */
  ledger: number;
}

// Filters for transaction queries
export interface TransactionFilters {
  type?: TransactionType | undefined;
  status?: TransactionStatus | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  certificateId?: string | undefined;
  searchQuery?: string | undefined;
}

// Pagination
export interface TransactionPaginationOptions {
  page: number;
  limit: number;
}

// Transaction list response
export interface TransactionListResponse {
  transactions: Transaction[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

// Export data format
export type ExportFormat = "csv" | "json";

export interface ExportOptions {
  format: ExportFormat;
  filters?: TransactionFilters | undefined;
  includeMetadata?: boolean | undefined;
}
