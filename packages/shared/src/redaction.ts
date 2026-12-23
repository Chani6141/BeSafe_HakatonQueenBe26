/**
 * Masks personal details (email addresses, @handles, phone numbers) in a text.
 * Shared by the backend (reports, excerpts) and the extension (T22: before /analyze).
 * No imports, so the extension can bundle it without Zod.
 */
export const MASK = '[REDACTED]';

// Match the whole address before a handle can consume its domain.
const email = /(?<![\p{L}\p{M}\p{N}.!#$%&'*+\/=?^_`{|}~-])[\p{L}\p{M}\p{N}.!#$%&'*+\/=?^_`{|}~-]+@[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)+/gu;
const handle = /@\.?[\p{L}\p{M}\p{N}_]+(?:\.[\p{L}\p{M}\p{N}_]+)*/gu;

// Scan a full run rather than masking only the first part of a long number.
// Include area-code parentheses, non-breaking spaces and bidi marks in RTL text.
const phoneCandidate = /(?:\+[\s\p{Cf}]*)?(?:\((?=\p{Nd}{1,5}\)))?\p{Nd}(?:[\s\p{Pd}\p{Cf}()./]*\p{Nd})+/gu;

// Pasted directional marks and invisible separators can split a single address.
// Preserve joiners in emoji sequences, removing them only next to word characters.
const invisible = /[\p{Bidi_Control}\u200b\u2060\ufeff\u00ad]|(?<=[\p{L}\p{N}@_])[\u200c\u200d]+|[\u200c\u200d]+(?=[\p{L}\p{N}@_])/gu;

/** Mask the complete message in memory before selecting an excerpt. */
export function redactPersonalInfo(text: string): string {
    return redactWithFocus(text, 0).text;
}

/** Track a UTF-16 position through each replacement, including a hit inside a mask. */
export function redactWithFocus(text: string, focus: number) {
    for (const pattern of [invisible, email, handle, phoneCandidate]) {
        const replacement = pattern === invisible ? '' : MASK;
        // replace() reports offsets relative to the input of each pass.
        const originalFocus = focus;
        text = text.replace(pattern, (candidate, offset: number) => {
            if (pattern === phoneCandidate && (candidate.match(/\p{Nd}/gu)?.length ?? 0) < 7) {
                return candidate;
            }
            if (offset < originalFocus) {
                const distance = originalFocus - offset;
                focus += distance < candidate.length
                    ? Math.floor(replacement.length / 2) - distance
                    : replacement.length - candidate.length;
            }
            return replacement;
        });
    }
    return { text, focus };
}
