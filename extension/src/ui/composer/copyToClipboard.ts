/**
 * Writes `text` to the clipboard. Resolves true only when the browser accepted the write.
 *
 * It never throws and never reports success it cannot prove: `navigator.clipboard` is missing
 * outside secure contexts and the write is rejected without permission or a user gesture. The
 * caller shows "Copied" only for `true`. There is deliberately no `execCommand` fallback: it
 * would need a temporary element in the host page, and Warnly adds nothing to Instagram's DOM
 * apart from its own `<warnly-ui>` hosts.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
