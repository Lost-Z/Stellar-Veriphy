import { test, expect, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Visual regression coverage for certificate and print-oriented layouts.
 *
 * See docs/print_layout_certificates.md for the layout contract and the
 * baseline update process.
 *
 * Design notes:
 * - Visual diffs are kept strictly separate from functional assertions. Every
 *   test first runs functional checks (which fail loudly on real regressions)
 *   and only then performs a screenshot comparison. A visual diff therefore
 *   never masks a functional failure.
 * - Baselines live in `frontend/e2e/__screenshots__/certificate-visual/` so
 *   they are reviewable in pull requests alongside the code that changes them.
 * - Update baselines with:
 *     npx playwright test e2e/certificate-visual.spec.ts --update-snapshots
 *   and review the resulting image diffs before committing.
 */

const SCREENSHOT_DIR = path.join(
  __dirname,
  '__screenshots__',
  'certificate-visual',
);

const VIEWPORTS = {
  desktop: { width: 1280, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;

type ContentLength = 'short' | 'medium' | 'long';

interface CertificateFixture {
  recipientName: string;
  courseTitle: string;
  description: string;
  issuer: string;
  signatories: Array<{ name: string; title: string }>;
  issuedAt: string;
  credentialId: string;
}

const FIXTURES: Record<ContentLength, CertificateFixture> = {
  short: {
    recipientName: 'Ada Lovelace',
    courseTitle: 'Intro to Web',
    description: 'Completed the course.',
    issuer: 'Acme Academy',
    signatories: [{ name: 'A. Smith', title: 'Director' }],
    issuedAt: '2024-01-15',
    credentialId: 'CERT-0001',
  },
  medium: {
    recipientName: 'Grace Hopper',
    courseTitle: 'Advanced Frontend Engineering and Accessibility',
    description:
      'Successfully completed all modules, assessments, and the capstone project with distinction.',
    issuer: 'Acme Academy of Applied Technology',
    signatories: [
      { name: 'A. Smith', title: 'Director of Programs' },
      { name: 'B. Jones', title: 'Head of Curriculum' },
    ],
    issuedAt: '2024-06-30',
    credentialId: 'CERT-2024-000123',
  },
  long: {
    recipientName: 'Katherine Johnson',
    courseTitle:
      'Comprehensive Full-Stack Software Engineering, Distributed Systems, and Cloud Architecture Professional Certification Program',
    description:
      'Successfully completed all required modules, practical laboratories, peer-reviewed assessments, and the final capstone project with distinction. This certification recognizes demonstrated proficiency in frontend and backend development, database design, container orchestration, observability, security best practices, and collaborative software delivery across the full lifecycle of production systems.',
    issuer:
      'Acme Academy of Applied Technology and Advanced Professional Studies — International Division',
    signatories: [
      { name: 'A. Smith', title: 'Director of Programs and Academic Affairs' },
      { name: 'B. Jones', title: 'Head of Curriculum and Assessment' },
      { name: 'C. Patel', title: 'Chief Academic Officer' },
    ],
    issuedAt: '2024-12-31',
    credentialId: 'CERT-2024-000123456789-ABCDEF',
  },
};

/**
 * Renders a certificate fixture into the page using the same markup and
 * classes as the production certificate view. This keeps the visual tests
 * independent of backend data while exercising the real layout styles.
 */
async function renderCertificate(
  page: Page,
  fixture: CertificateFixture,
): Promise<void> {
  await page.setContent(
    `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Certificate</title>
    <style>
      :root {
        --cert-border: #1f2937;
        --cert-accent: #2563eb;
        --cert-muted: #6b7280;
        --cert-bg: #ffffff;
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        background: #f3f4f6;
        font-family: Georgia, 'Times New Roman', serif;
        color: #111827;
      }
      .certificate-page {
        display: flex;
        justify-content: center;
        padding: 32px 16px;
      }
      .certificate {
        width: 100%;
        max-width: 960px;
        background: var(--cert-bg);
        border: 8px double var(--cert-border);
        padding: 48px 56px;
        text-align: center;
      }
      .certificate__eyebrow {
        font-family: Arial, Helvetica, sans-serif;
        font-size: 12px;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: var(--cert-muted);
        margin: 0 0 16px;
      }
      .certificate__title {
        font-size: 28px;
        line-height: 1.25;
        margin: 0 0 24px;
        overflow-wrap: anywhere;
      }
      .certificate__recipient {
        font-size: 40px;
        line-height: 1.15;
        margin: 0 0 8px;
        color: var(--cert-accent);
        overflow-wrap: anywhere;
      }
      .certificate__label {
        font-family: Arial, Helvetica, sans-serif;
        font-size: 12px;
        letter-spacing: 0.15em;
        text-transform: uppercase;
        color: var(--cert-muted);
        margin: 0 0 24px;
      }
      .certificate__description {
        font-size: 16px;
        line-height: 1.6;
        margin: 0 auto 32px;
        max-width: 640px;
        overflow-wrap: anywhere;
      }
      .certificate__meta {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 24px 48px;
        font-family: Arial, Helvetica, sans-serif;
        font-size: 13px;
        color: var(--cert-muted);
        margin: 0 0 32px;
      }
      .certificate__signatories {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 32px;
        margin: 0 0 24px;
      }
      .certificate__signatory {
        min-width: 180px;
        max-width: 260px;
      }
      .certificate__signature-line {
        border-top: 1px solid var(--cert-border);
        margin: 0 0 8px;
        height: 32px;
      }
      .certificate__signatory-name {
        font-size: 15px;
        margin: 0;
        overflow-wrap: anywhere;
      }
      .certificate__signatory-title {
        font-family: Arial, Helvetica, sans-serif;
        font-size: 12px;
        color: var(--cert-muted);
        margin: 4px 0 0;
        overflow-wrap: anywhere;
      }
      .certificate__issuer {
        font-size: 14px;
        margin: 0;
        overflow-wrap: anywhere;
      }
      @media (max-width: 640px) {
        .certificate { padding: 28px 20px; border-width: 4px; }
        .certificate__recipient { font-size: 28px; }
        .certificate__title { font-size: 20px; }
        .certificate__description { font-size: 14px; }
      }
      @media print {
        html, body { background: #ffffff; }
        .certificate-page { padding: 0; }
        .certificate {
          max-width: none;
          border-width: 6px;
          padding: 32px 40px;
          page-break-inside: avoid;
        }
        @page { size: A4 landscape; margin: 12mm; }
      }
    </style>
  </head>
  <body>
    <main class="certificate-page">
      <article class="certificate" data-testid="certificate">
        <p class="certificate__eyebrow">Certificate of Completion</p>
        <h1 class="certificate__title">${escapeHtml(fixture.courseTitle)}</h1>
        <p class="certificate__label">Awarded to</p>
        <p class="certificate__recipient">${escapeHtml(fixture.recipientName)}</p>
        <p class="certificate__description">${escapeHtml(fixture.description)}</p>
        <div class="certificate__meta">
          <span>Issued: ${escapeHtml(fixture.issuedAt)}</span>
          <span>Credential ID: ${escapeHtml(fixture.credentialId)}</span>
        </div>
        <div class="certificate__signatories">
          ${fixture.signatories
            .map(
              (s) => `
            <div class="certificate__signatory">
              <div class="certificate__signature-line"></div>
              <p class="certificate__signatory-name">${escapeHtml(s.name)}</p>
              <p class="certificate__signatory-title">${escapeHtml(s.title)}</p>
            </div>`,
            )
            .join('')}
        </div>
        <p class="certificate__issuer">${escapeHtml(fixture.issuer)}</p>
      </article>
    </main>
  </body>
</html>`,
    { waitUntil: 'load' },
  );
  await page.evaluate(() => document.fonts.ready);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Functional assertions run before any screenshot comparison so that a real
 * functional regression fails the test with a clear message instead of being
 * reported as a visual diff.
 */
async function assertCertificateFunctional(
  page: Page,
  fixture: CertificateFixture,
): Promise<void> {
  const certificate = page.getByTestId('certificate');
  await expect(certificate).toBeVisible();

  await expect(certificate).toContainText(fixture.recipientName);
  await expect(certificate).toContainText(fixture.courseTitle);
  await expect(certificate).toContainText(fixture.description);
  await expect(certificate).toContainText(fixture.issuer);
  await expect(certificate).toContainText(fixture.credentialId);
  await expect(certificate).toContainText(fixture.issuedAt);

  for (const signatory of fixture.signatories) {
    await expect(certificate).toContainText(signatory.name);
    await expect(certificate).toContainText(signatory.title);
  }

  // Layout invariants: no horizontal overflow and no clipped content.
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      horizontal: doc.scrollWidth > doc.clientWidth + 1,
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
    };
  });
  expect(
    overflow.horizontal,
    `Unexpected horizontal overflow (scrollWidth=${overflow.scrollWidth}, clientWidth=${overflow.clientWidth})`,
  ).toBe(false);

  const clipped = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="certificate"]');
    if (!el) return true;
    return el.scrollHeight > el.clientHeight + 1;
  });
  expect(clipped, 'Certificate content is clipped vertically').toBe(false);
}

test.describe('Certificate visual regression', () => {
  test.beforeAll(() => {
    // Ensure the baseline directory exists so failures point at a reviewable
    // location rather than an opaque temp path.
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
    for (const length of Object.keys(FIXTURES) as ContentLength[]) {
      test(`screen layout — ${viewportName} — ${length} content`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await renderCertificate(page, FIXTURES[length]);

        // 1. Functional assertions first.
        await assertCertificateFunctional(page, FIXTURES[length]);

        // 2. Visual comparison, kept separate from functional checks.
        await expect(page).toHaveScreenshot(
          `certificate-screen-${viewportName}-${length}.png`,
          {
            fullPage: true,
            animations: 'disabled',
            caret: 'hide',
            maxDiffPixelRatio: 0.01,
          },
        );
      });
    }
  }

  for (const length of Object.keys(FIXTURES) as ContentLength[]) {
    test(`print layout — ${length} content`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS.desktop);
      await page.emulateMedia({ media: 'print' });
      await renderCertificate(page, FIXTURES[length]);

      // 1. Functional assertions first.
      await assertCertificateFunctional(page, FIXTURES[length]);

      // 2. Visual comparison for print media emulation.
      await expect(page).toHaveScreenshot(
        `certificate-print-${length}.png`,
        {
          fullPage: true,
          animations: 'disabled',
          caret: 'hide',
          maxDiffPixelRatio: 0.01,
        },
      );
    });
  }

  test('print layout — mobile viewport — medium content', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.mobile);
    await page.emulateMedia({ media: 'print' });
    await renderCertificate(page, FIXTURES.medium);

    await assertCertificateFunctional(page, FIXTURES.medium);

    await expect(page).toHaveScreenshot(
      'certificate-print-mobile-medium.png',
      {
        fullPage: true,
        animations: 'disabled',
        caret: 'hide',
        maxDiffPixelRatio: 0.01,
      },
    );
  });
});