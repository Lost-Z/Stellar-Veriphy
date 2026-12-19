#!/usr/bin/env node
/**
 * Translation completeness report.
 *
 * Loads the message catalog from frontend/lib/i18n/messages.ts, scans the
 * frontend source tree for message key references, and emits a deterministic
 * report listing, per locale, missing and unused message keys.
 *
 * Usage:
 *   node scripts/i18n-report.mjs            # human readable report
 *   node scripts/i18n-report.mjs --json     # JSON report
 *
 * Exit codes:
 *   0 - no missing keys
 *   1 - missing keys found (or fatal error)
 */

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const FRONTEND_ROOT = resolve(__dirname, "..");
const CATALOG_PATH = join(FRONTEND_ROOT, "lib", "i18n", "messages.ts");

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const IGNORED_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "dist",
  "build",
  "out",
  "coverage",
  ".turbo",
  ".vercel",
]);
const IGNORED_FILES = new Set(["i18n-report.mjs"]);

const args = new Set(process.argv.slice(2));
const JSON_OUTPUT = args.has("--json");

/* -------------------------------------------------------------------------- */
/* Catalog parsing                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Extract the `messages` object literal from messages.ts and convert it into
 * a plain JS object. The catalog is expected to be a static object literal
 * (optionally wrapped in `as const` / `satisfies ...`).
 */
function loadCatalog() {
  if (!existsSync(CATALOG_PATH)) {
    throw new Error(`Message catalog not found at ${CATALOG_PATH}`);
  }

  const source = readFileSync(CATALOG_PATH, "utf8");
  const objectLiteral = extractMessagesObjectLiteral(source);
  if (!objectLiteral) {
    throw new Error(
      `Could not locate an exported \`messages\` object literal in ${relative(FRONTEND_ROOT, CATALOG_PATH)}`
    );
  }

  const jsSource = stripTypeScriptOnlySyntax(objectLiteral);
  // eslint-disable-next-line no-new-func
  const factory = new Function(`"use strict"; return (${jsSource});`);
  const catalog = factory();

  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
    throw new Error("Parsed `messages` catalog is not an object");
  }

  return catalog;
}

/**
 * Find the balanced `{ ... }` literal assigned to `export const messages`.
 */
function extractMessagesObjectLiteral(source) {
  const declRe = /(?:export\s+)?(?:const|let|var)\s+messages\b[^=]*=\s*/;
  const match = declRe.exec(source);
  if (!match) return null;

  const start = source.indexOf("{", match.index + match[0].length);
  if (start === -1) return null;

  let depth = 0;
  let inString = null;
  let escaped = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === inString) {
        inString = null;
      }
      continue;
    }

    if (ch === "/" && next === "/") {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inString = ch;
      continue;
    }

    if (ch === "{") depth++;
    if (ch === "}") {
      depth--;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }

  return null;
}

/**
 * Remove TypeScript-only constructs from an object literal so it can be
 * evaluated as plain JavaScript. Handles `as const`, `satisfies X`, type
 * annotations on properties, and trailing commas (already valid JS).
 */
function stripTypeScriptOnlySyntax(literal) {
  let out = literal;

  // Remove `as const` / `as SomeType` suffixes.
  out = out.replace(/\s+as\s+const\b/g, "");
  out = out.replace(/\s+as\s+[A-Za-z_$][\w$.<>[\]|&\s]*?(?=[,}\]])/g, "");
  // Remove `satisfies SomeType` suffixes.
  out = out.replace(/\s+satisfies\s+[A-Za-z_$][\w$.<>[\]|&\s]*?(?=[,}\]])/g, "");

  // Remove property type annotations: `key: string` -> `key`.
  out = out.replace(/(["']?[\w$]+["']?)\s*:\s*[A-Za-z_$][\w$.<>[\]|&\s]*?(?=[,}\]])/g, (m, key) => {
    // Only strip when the annotation looks like a type (no string literal value).
    if (/^\s*["']/.test(m.slice(key.length + 1))) return m;
    return key;
  });

  return out;
}

/* -------------------------------------------------------------------------- */
/* Source scanning                                                            */
/* -------------------------------------------------------------------------- */

function walkSourceFiles(dir, acc = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }

  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      walkSourceFiles(full, acc);
    } else if (entry.isFile()) {
      if (IGNORED_FILES.has(entry.name)) continue;
      const ext = entry.name.slice(entry.name.lastIndexOf("."));
      if (!SOURCE_EXTENSIONS.has(ext)) continue;
      acc.push(full);
    }
  }

  return acc;
}

/**
 * Collect message key references from a source file.
 * Recognises `t("key")`, `t('key')`, `t(`key`)`, `$t("key")`, and
 * `i18n.t("key")` style calls.
 */
function extractKeyReferences(source) {
  const keys = new Set();
  const callRe = /(?:\$?t|i18n\.t|translate)\s*\(\s*(["'`])((?:\\.|(?!\1)[^\\])*?)\1/g;
  let match;
  while ((match = callRe.exec(source)) !== null) {
    const key = match[2];
    if (key && !key.includes("${")) {
      keys.add(key);
    }
  }
  return keys;
}

/* -------------------------------------------------------------------------- */
/* Report                                                                     */
/* -------------------------------------------------------------------------- */

function flattenKeys(obj, prefix = "", acc = new Set()) {
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      flattenKeys(value, fullKey, acc);
    } else {
      acc.add(fullKey);
    }
  }
  return acc;
}

function buildReport() {
  const catalog = loadCatalog();
  const locales = Object.keys(catalog).sort();

  // Determine the reference key set from the union of all locales, and the
  // per-locale key sets.
  const localeKeys = new Map();
  const allKeys = new Set();
  for (const locale of locales) {
    const keys = flattenKeys(catalog[locale] ?? {});
    localeKeys.set(locale, keys);
    for (const k of keys) allKeys.add(k);
  }

  // Scan source files for referenced keys.
  const files = walkSourceFiles(FRONTEND_ROOT).sort();
  const referenced = new Set();
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const key of extractKeyReferences(source)) {
      referenced.add(key);
    }
  }

  const missingByLocale = {};
  const unusedByLocale = {};

  for (const locale of locales) {
    const keys = localeKeys.get(locale);
    const missing = [];
    for (const key of allKeys) {
      if (!keys.has(key)) missing.push(key);
    }
    missing.sort();
    missingByLocale[locale] = missing;

    const unused = [];
    for (const key of keys) {
      if (!referenced.has(key)) unused.push(key);
    }
    unused.sort();
    unusedByLocale[locale] = unused;
  }

  return {
    locales,
    totalKeys: allKeys.size,
    referencedKeys: referenced.size,
    missingByLocale,
    unusedByLocale,
    hasMissing: locales.some((l) => missingByLocale[l].length > 0),
  };
}

function printHumanReport(report) {
  const lines = [];
  lines.push("Translation completeness report");
  lines.push("================================");
  lines.push(`Locales: ${report.locales.join(", ") || "(none)"}`);
  lines.push(`Total message keys: ${report.totalKeys}`);
  lines.push(`Referenced keys: ${report.referencedKeys}`);
  lines.push("");

  for (const locale of report.locales) {
    const missing = report.missingByLocale[locale];
    const unused = report.unusedByLocale[locale];

    lines.push(`Locale: ${locale}`);
    lines.push(`  Missing keys (${missing.length}):`);
    if (missing.length === 0) {
      lines.push("    (none)");
    } else {
      for (const key of missing) lines.push(`    - ${key}`);
    }
    lines.push(`  Unused keys (${unused.length}):`);
    if (unused.length === 0) {
      lines.push("    (none)");
    } else {
      for (const key of unused) lines.push(`    - ${key}`);
    }
    lines.push("");
  }

  if (report.hasMissing) {
    lines.push("Result: FAILED - missing translations detected.");
  } else {
    lines.push("Result: OK - no missing translations.");
  }

  process.stdout.write(lines.join("\n") + "\n");
}

function main() {
  let report;
  try {
    report = buildReport();
  } catch (err) {
    process.stderr.write(`i18n-report: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }

  if (JSON_OUTPUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    printHumanReport(report);
  }

  if (report.hasMissing) {
    process.exit(1);
  }
}

main();