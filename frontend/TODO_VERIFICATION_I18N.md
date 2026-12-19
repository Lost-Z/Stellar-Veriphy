# Implementation Progress: Certificate Verification & Multi-language Support

## Part 1: Certificate Verification

- [ ] 1.1 Create `frontend/services/certificateVerificationService.ts` - Service layer
- [ ] 1.2 Create `frontend/components/certificates/CertificateVerificationPanel.tsx`
- [ ] 1.3 Create `frontend/components/certificates/CertificateLookupForm.tsx`
- [ ] 1.4 Create `frontend/components/certificates/CertificateResultCard.tsx`
- [ ] 1.5 Create `frontend/components/certificates/CertificateStatusBadge.tsx`
- [ ] 1.6 Create `frontend/components/certificates/CertificateHistoryTimeline.tsx`
- [ ] 1.7 Create `frontend/components/certificates/index.ts` - Barrel exports
- [ ] 1.8 Create `frontend/app/certificates/page.tsx` - Main certificate page
- [ ] 1.9 Edit `frontend/components/Navigation.tsx` - Add nav link

## Part 2: Multi-language Support

- [ ] 2.1 Install i18n dependencies (i18next, react-i18next)
- [ ] 2.2 Create `frontend/i18n/config.ts` - i18n configuration
- [ ] 2.3 Create `frontend/i18n/locales/en/common.json` - English translations
- [ ] 2.4 Create `frontend/i18n/locales/es/common.json` - Spanish translations
- [ ] 2.5 Create `frontend/i18n/I18nProvider.tsx` - i18n provider
- [ ] 2.6 Create `frontend/components/LanguageSwitcher.tsx` - Language toggle
- [ ] 2.7 Edit `frontend/app/layout.tsx` - Wire up i18n provider
- [ ] 2.8 Update components/pages to use translation hooks

## Supported Locale Tags

The following locale tags are centrally supported by the frontend. This list is the single source of truth for locale validation and must be kept in sync with the translation files under `frontend/i18n/locales/`.

| Locale tag | Language | Translation file |
| --- | --- | --- |
| `en` | English | `frontend/i18n/locales/en/common.json` |
| `es` | Spanish | `frontend/i18n/locales/es/common.json` |

### Locale Tag Validation

- All locale identifiers are validated **before** they reach user-facing rendering (e.g. before being passed to `i18next`, translation hooks, or `Intl` formatters).
- A locale tag is considered valid only if it is a well-formed BCP 47 language tag **and** its base language is present in the supported locale list above.
- Malformed tags (e.g. empty strings, whitespace, unsupported characters, or structurally invalid BCP 47 tags) and unsupported tags (e.g. `fr`, `de-DE`) are rejected by the validator.
- Validation is centralized so that components, providers, and services all apply the same rules.

### Predictable Fallback

- When a locale tag is invalid, malformed, or unsupported, the application falls back deterministically to the default locale: **`en`**.
- The fallback is applied consistently across:
  - i18n initialization and language switching,
  - translation lookups,
  - locale-aware number formatting in verification summaries.
- The fallback behavior is covered by automated tests so that invalid tags always resolve to `en` without throwing or rendering untranslated keys.

### Number Formatting in Summaries

- Numeric values displayed in verification summaries are formatted using locale-aware formatting (e.g. `Intl.NumberFormat` with the active, validated locale).
- Formatting is **display-only**: it does not alter parsing logic, validation, or the underlying stored values. Raw numeric values remain unchanged in state, services, and persisted data; only the rendered representation is localized.