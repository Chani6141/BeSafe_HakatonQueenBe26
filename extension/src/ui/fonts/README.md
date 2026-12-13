# Rubik (bundled font)

- **Files:** `rubik-latin.woff2` (Latin, 35 KB) and `rubik-hebrew.woff2` (Hebrew, 9 KB).
- **Source:** the Google Fonts `woff2` subsets used by the approved Warnly design exports
  (family "Rubik" v31, variable weight axis, so one file covers weights 400-700).
  The files are unmodified.
- **License:** SIL Open Font License 1.1, see `OFL.txt` (copyright: The Rubik Project Authors,
  https://github.com/googlefonts/rubik). The OFL allows bundling and redistribution with software
  as long as the license text travels with the font and the font is not sold by itself.
- **Not loaded from any URL.** `loadRubik.ts` embeds the bytes in the bundle (`?inline`) and
  registers them with the `FontFace` API. No request is made, so Instagram's CSP cannot block it.

## Why `FontFace` and not `@font-face` in the shadow CSS

`@font-face` rules inside a shadow root are ignored by browsers. A font registered on
`document.fonts` is visible to shadow trees, so `mountInShadow` calls `loadRubik()` once and the
`font-family: "Rubik"` in `tokens.css` resolves inside every shadow root.
