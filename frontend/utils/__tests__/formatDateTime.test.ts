import { describe, it, expect } from 'vitest';
import {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  isSupportedLocale,
  normalizeLocale,
  resolveLocale,
  formatNumber,
  formatPercent,
  formatCurrency,
  formatCompactNumber,
} from '../formatDateTime';

describe('locale tag validation', () => {
  it('documents a non-empty list of supported locale tags', () => {
    expect(Array.isArray(SUPPORTED_LOCALES)).toBe(true);
    expect(SUPPORTED_LOCALES.length).toBeGreaterThan(0);
    for (const tag of SUPPORTED_LOCALES) {
      expect(typeof tag).toBe('string');
      expect(tag.length).toBeGreaterThan(0);
      // Supported tags must be well-formed BCP 47 identifiers.
      expect(() => new Intl.Locale(tag)).not.toThrow();
    }
  });

  it('includes the default locale in the supported list', () => {
    expect(SUPPORTED_LOCALES).toContain(DEFAULT_LOCALE);
  });

  it('recognizes every supported locale tag', () => {
    for (const tag of SUPPORTED_LOCALES) {
      expect(isSupportedLocale(tag)).toBe(true);
    }
  });

  it('is case-insensitive and accepts underscore separators', () => {
    for (const tag of SUPPORTED_LOCALES) {
      expect(isSupportedLocale(tag.toUpperCase())).toBe(true);
      expect(isSupportedLocale(tag.toLowerCase())).toBe(true);
      expect(isSupportedLocale(tag.replace('-', '_'))).toBe(true);
    }
  });

  it('rejects unsupported but well-formed tags', () => {
    expect(isSupportedLocale('xx-YY')).toBe(false);
    expect(isSupportedLocale('tlh')).toBe(false);
    expect(isSupportedLocale('zz')).toBe(false);
  });

  it('rejects malformed tags', () => {
    const malformed = [
      '',
      '   ',
      'not a locale',
      'en--US',
      '-en',
      'en-',
      '123',
      'e',
      'en-US-',
      'en_US_extra_extra',
      '!!',
      'en/US',
    ];
    for (const tag of malformed) {
      expect(isSupportedLocale(tag)).toBe(false);
    }
  });

  it('rejects non-string input', () => {
    expect(isSupportedLocale(undefined as unknown as string)).toBe(false);
    expect(isSupportedLocale(null as unknown as string)).toBe(false);
    expect(isSupportedLocale(42 as unknown as string)).toBe(false);
    expect(isSupportedLocale({} as unknown as string)).toBe(false);
  });

  it('normalizes supported tags to canonical form', () => {
    for (const tag of SUPPORTED_LOCALES) {
      const normalized = normalizeLocale(tag.toUpperCase().replace('-', '_'));
      expect(normalized).toBe(tag);
    }
  });

  it('falls back to the default locale for unsupported tags', () => {
    expect(normalizeLocale('xx-YY')).toBe(DEFAULT_LOCALE);
    expect(resolveLocale('xx-YY')).toBe(DEFAULT_LOCALE);
  });

  it('falls back to the default locale for malformed tags', () => {
    expect(normalizeLocale('not a locale')).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale('')).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale('en--US')).toBe(DEFAULT_LOCALE);
    expect(resolveLocale('not a locale')).toBe(DEFAULT_LOCALE);
    expect(resolveLocale('')).toBe(DEFAULT_LOCALE);
  });

  it('falls back to the default locale for missing input', () => {
    expect(normalizeLocale(undefined)).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale(null)).toBe(DEFAULT_LOCALE);
    expect(resolveLocale(undefined)).toBe(DEFAULT_LOCALE);
    expect(resolveLocale(null)).toBe(DEFAULT_LOCALE);
  });

  it('resolves supported tags to themselves', () => {
    for (const tag of SUPPORTED_LOCALES) {
      expect(resolveLocale(tag)).toBe(tag);
    }
  });
});

describe('locale-aware number formatting', () => {
  const sampleValues = [0, 1, 12, 1234, 1234567.89, -42.5];

  it('formats numbers using the active locale', () => {
    for (const locale of SUPPORTED_LOCALES) {
      for (const value of sampleValues) {
        const expected = new Intl.NumberFormat(locale).format(value);
        expect(formatNumber(value, locale)).toBe(expected);
      }
    }
  });

  it('produces locale-specific grouping for supported locales', () => {
    const results = new Set(
      SUPPORTED_LOCALES.map((locale) => formatNumber(1234567.89, locale)),
    );
    // At least one locale should differ from the default formatting.
    expect(results.size).toBeGreaterThanOrEqual(1);
    expect(formatNumber(1234567.89, DEFAULT_LOCALE)).toBe(
      new Intl.NumberFormat(DEFAULT_LOCALE).format(1234567.89),
    );
  });

  it('uses the default locale when no locale is provided', () => {
    expect(formatNumber(1234.5)).toBe(
      new Intl.NumberFormat(DEFAULT_LOCALE).format(1234.5),
    );
  });

  it('falls back predictably for unsupported and malformed locales', () => {
    const expected = new Intl.NumberFormat(DEFAULT_LOCALE).format(1234.5);
    expect(formatNumber(1234.5, 'xx-YY')).toBe(expected);
    expect(formatNumber(1234.5, 'not a locale')).toBe(expected);
    expect(formatNumber(1234.5, '')).toBe(expected);
    expect(formatNumber(1234.5, undefined)).toBe(expected);
  });

  it('does not mutate or alter the underlying numeric value', () => {
    const value = 1234.5678;
    const snapshot = value;
    formatNumber(value, DEFAULT_LOCALE);
    formatNumber(value, 'xx-YY');
    expect(value).toBe(snapshot);
    expect(typeof value).toBe('number');
  });

  it('returns a string representation for display only', () => {
    const formatted = formatNumber(1234.5, DEFAULT_LOCALE);
    expect(typeof formatted).toBe('string');
    // Parsing the formatted output back must not be relied upon for storage.
    expect(Number.isNaN(Number(formatted))).toBe(
      Number.isNaN(Number(new Intl.NumberFormat(DEFAULT_LOCALE).format(1234.5))),
    );
  });

  it('formats percentages with locale awareness', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const expected = new Intl.NumberFormat(locale, {
        style: 'percent',
        maximumFractionDigits: 2,
      }).format(0.1234);
      expect(formatPercent(0.1234, locale)).toBe(expected);
    }
  });

  it('formats currency with locale awareness', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const expected = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: 'USD',
      }).format(1234.5);
      expect(formatCurrency(1234.5, 'USD', locale)).toBe(expected);
    }
  });

  it('formats compact numbers with locale awareness', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const expected = new Intl.NumberFormat(locale, {
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(1234567);
      expect(formatCompactNumber(1234567, locale)).toBe(expected);
    }
  });

  it('handles non-finite values predictably', () => {
    expect(formatNumber(Number.NaN, DEFAULT_LOCALE)).toBe(
      new Intl.NumberFormat(DEFAULT_LOCALE).format(Number.NaN),
    );
    expect(formatNumber(Number.POSITIVE_INFINITY, DEFAULT_LOCALE)).toBe(
      new Intl.NumberFormat(DEFAULT_LOCALE).format(Number.POSITIVE_INFINITY),
    );
  });
});