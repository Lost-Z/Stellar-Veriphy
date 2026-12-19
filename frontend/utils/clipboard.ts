/**
 * clipboard.ts
 *
 * Cross-browser clipboard utility. Prefers the async Clipboard API and
 * falls back to the legacy `execCommand("copy")` approach for browsers
 * (and mobile webviews) where the Clipboard API is unavailable or blocked
 * (e.g. insecure contexts).
 */

function copyWithExecCommand(text: string): boolean {
    if (typeof document === "undefined") return false;

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "0";
    textarea.style.left = "0";
    textarea.style.opacity = "0";

    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    let succeeded = false;
    try {
        succeeded = document.execCommand("copy");
    } catch {
        succeeded = false;
    } finally {
        document.body.removeChild(textarea);
    }

    return succeeded;
}

export interface ClipboardCopyResult {
    ok: boolean;
    error?: string;
}

/**
 * Copies text to the clipboard, returning a structured result instead of
 * throwing, so callers can drive UI feedback directly. Never reports success
 * when both the Clipboard API and the legacy fallback fail.
 */
export async function copyTextToClipboard(text: string): Promise<ClipboardCopyResult> {
    let clipboardApiError: string | undefined;

    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return { ok: true };
        } catch (err) {
            clipboardApiError =
                err instanceof Error && err.message
                    ? err.message
                    : "Clipboard API unavailable or permission denied";
            // Fall through to the legacy fallback below.
        }
    }

    if (copyWithExecCommand(text)) {
        return { ok: true };
    }

    return {
        ok: false,
        error: clipboardApiError
            ? `Copy failed (${clipboardApiError}). Please select and copy the value manually.`
            : "Copy failed. Please select and copy the value manually.",
    };
}

/**
 * Boolean-compatible wrapper for callers that only need success/failure.
 */
export async function copyTextToClipboardBoolean(text: string): Promise<boolean> {
    const result = await copyTextToClipboard(text);
    return result.ok;
}
