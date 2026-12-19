/**
 * Certificates feature barrel export.
 *
 * Ownership: these components are feature-specific to certificate verification
 * and issuance (lookup, result display, QR sharing, history, regeneration,
 * verification, and watermarking). They are NOT shared primitives — do not
 * import them from unrelated features. Shared primitives live in
 * `frontend/components/ui` (or the shared primitives directory).
 *
 * See the component architecture reference for ownership boundaries and
 * guidance on distinguishing shared primitives from feature-specific
 * components: `frontend/COMPONENT_ARCHITECTURE.md`.
 */

export { CertificateGallery } from "./CertificateGallery";
export type { HistoryEvent } from "./CertificateHistoryTimeline";
export { CertificateHistoryTimeline, generateMockHistory } from "./CertificateHistoryTimeline";
export { CertificateLookupForm } from "./CertificateLookupForm";
export { CertificateQRCode, CertificateShareQR } from "./CertificateQRCode";
export { CertificateRegenerationPanel } from "./CertificateRegenerationPanel";
export { CertificateResultCard } from "./CertificateResultCard";
export type { CertificateStatus } from "./CertificateStatusBadge";
export { CertificateStatusBadge } from "./CertificateStatusBadge";
export { CertificateVerificationPanel } from "./CertificateVerificationPanel";
export type { WatermarkPosition } from "./CertificateWatermark";
export { CertificateWatermark } from "./CertificateWatermark";
export type { BadgeSize, BadgeStyle, VerificationLevel } from "./VerificationBadge";
export { VerificationBadge } from "./VerificationBadge";