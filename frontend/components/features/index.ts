/**
 * features/index.ts
 *
 * Exports all feature-specific component collections.
 *
 * Features are organized by domain (certificates, batch, wallet, etc.)
 * and contain all components related to that feature.
 *
 * Ownership boundaries:
 * - These collections are feature-owned. Components here may depend on shared
 *   primitives (see `@/components/ui`), but shared primitives must never import
 *   from this barrel or from any feature collection.
 * - Cross-feature imports should be avoided; promote genuinely reusable pieces
 *   to shared primitives instead.
 *
 * See `frontend/COMPONENT_ARCHITECTURE.md` for the current component
 * architecture reference, including the distinction between shared primitives
 * and feature-specific components.
 *
 * @example
 * ```tsx
 * import * as CertificateFeature from '@/components/features/certificates';
 * import * as BatchFeature from '@/components/features/batch';
 * import * as WalletFeature from '@/components/features/wallet';
 * ```
 */

// Re-export feature collections
export * as batch from "./batch";
export * as certificates from "./certificates";
export * as manifest from "./manifest";
export * as transactions from "./transactions";
export * as wallet from "./wallet";