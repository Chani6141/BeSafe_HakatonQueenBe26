# Rubik (bundled font)

- **Files:** `rubik-latin.woff2` and `rubik-hebrew.woff2`, unmodified copies of the Google Fonts
  subsets used by the approved Warnly designs (family "Rubik", variable weight axis 400-700).
  Same files as `extension/src/ui/fonts`.
- **License:** SIL Open Font License 1.1, see `OFL.txt`.
- Unlike the extension (which injects into Instagram and must avoid CSP-blocked requests), the
  admin dashboard is a normal page, so the fonts are served as same-origin assets through a plain
  `@font-face` in `src/styles/fonts.css`.
