/**
 * components/index.ts
 *
 * Main export file for all components organized by atomic design hierarchy.
 *
 * Ownership boundaries (see `frontend/COMPONENT_ARCHITECTURE.md` for the
 * current component architecture reference):
 * - Shared primitives (reusable across features, no feature-specific logic):
 *   - atoms: Basic building blocks (buttons, inputs, badges, etc.)
 *   - molecules: Simple combinations of atoms (cards, search fields, etc.)
 *   - organisms: Complex combinations (headers, panels, modals, etc.)
 *   - templates: Page-level layouts
 *   - utils: Providers and utility components
 * - Feature-specific components (owned by a single feature, imported via
 *   `@/components/features/<feature>` rather than re-exported as primitives):
 *   - features: Feature-specific component collections
 *
 * Prefer importing shared primitives from their atomic layer and
 * feature-specific components from their owning feature module.
 *
 * @example
 * ```tsx
 * // Import atoms
 * import { Button, Badge, Spinner } from '@/components/atoms';
 *
 * // Import molecules
 * import { Card, SearchField } from '@/components/molecules';
 *
 * // Import organisms
 * import { Header, Footer } from '@/components/organisms';
 *
 * // Import features
 * import { CertificateLookupForm } from '@/components/features/certificates';
 *
 * // Import utilities
 * import { ThemeProvider } from '@/components/utils';
 * ```
 */

// Atomic Design Hierarchy
export * from "./atoms";
export * as features from "./features";
export * from "./molecules";
export * from "./organisms";
export * from "./templates";
export * as utils from "./utils";

// Feature-specific: confidence scoring (owned by the confidence feature)
export { default as ConfidencePanel } from "./ConfidencePanel";
export { default as ConfidenceScore, ConfidenceScoreHelp } from "./ConfidenceScore";
export { default as ConfidenceExplanation } from "./ConfidenceExplanation";

// Feature-specific: dispute governance workflow (owned by the disputes feature)
export { default as DisputeSubmissionForm } from "./DisputeSubmissionForm";
export { default as DisputeAuditTrail } from "./DisputeAuditTrail";

// Feature-specific: multi-anchor provenance (owned by the provenance feature)
export { default as ProvenanceAnchors } from "./ProvenanceAnchors";

// Feature-specific: legacy landing page components (can be reorganized into atoms/molecules)
export { default as About } from "./About";
export { default as CallToAction } from "./CallToAction";
export { default as Ecosystem } from "./Ecosystem";
export { HeroSection } from "./HeroSection";
export { default as HowItWorks } from "./HowItWorks";

// Shared utilities (to be migrated into utils)
export { APIHealthIndicator } from "./APIHealthIndicator";
export { APIKeyManagement } from "./APIKeyManagement";
export { ContentHashCalculator } from "./ContentHashCalculator";
export { MediaSnapshotPreview } from "./MediaSnapshotPreview";
// Feature-specific: asset status filtering (owned by the assets feature)
export { AssetStatusFilterChips, matchesAssetStatusFilter, type AssetStatusFilter } from "./AssetStatusFilterChips";
// Feature-specific: verification sharing (owned by the verification feature)
export { ShareVerificationModal } from "./ShareVerificationModal";
