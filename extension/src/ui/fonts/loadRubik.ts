import latinUrl from "./rubik-latin.woff2?inline";
import hebrewUrl from "./rubik-hebrew.woff2?inline";

/**
 * Registers the bundled Rubik font on the host document.
 *
 * Why not @font-face inside the shadow root: browsers ignore @font-face in shadow trees,
 * but a FontFace added to document.fonts is usable from every shadow tree on the page.
 * Why bytes and not a URL: the font is embedded in the bundle, so there is no network
 * request that Instagram's Content-Security-Policy could block.
 */

export const RUBIK_FAMILY = "Rubik";

// Unicode ranges copied from the Google Fonts CSS of the approved designs.
const HEBREW_RANGE =
  "U+0307-0308, U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F";
const LATIN_RANGE =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";

/** Decodes a "data:...;base64,..." URL without using fetch (fetch is subject to the page CSP). */
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma === -1) {
    throw new Error("Expected a data: URL for the bundled font");
  }
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

let loading: Promise<void> | null = null;

/** Idempotent: the font is registered once per page, however many components mount. */
export function loadRubik(): Promise<void> {
  if (loading) return loading;
  // jsdom (unit tests) and very old browsers have no FontFace: fall back to the system font.
  if (typeof FontFace === "undefined" || typeof document === "undefined" || !document.fonts) {
    return Promise.resolve();
  }

  const faces = [
    { url: latinUrl, range: LATIN_RANGE },
    { url: hebrewUrl, range: HEBREW_RANGE },
  ].map(({ url, range }) => {
    // Building the face can throw synchronously (a URL that is not a data: URL, an invalid
    // descriptor). That must not escape into mountInShadow: fall back to the system font.
    try {
      const face = new FontFace(RUBIK_FAMILY, dataUrlToBytes(url).buffer as ArrayBuffer, {
        style: "normal",
        weight: "400 700",
        unicodeRange: range,
        display: "swap",
      });
      document.fonts.add(face);
      return face.load();
    } catch {
      return Promise.resolve();
    }
  });

  loading = Promise.all(faces).then(
    () => undefined,
    () => {
      // A broken font must never break the UI: the CSS font stack falls back to system-ui.
      // No retry: the faces are already registered, retrying would add duplicates.
    },
  );
  return loading;
}
