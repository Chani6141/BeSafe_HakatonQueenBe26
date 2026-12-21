# mock-instagram (T18)

Run from this folder: `npx serve .` then open http://localhost:3000/feed.html and /dm.html

Dev only: add `http://localhost:3000/*` to the extension's allowed pages (dev build only).

Surfaces: feed captions + comments (`article ul li`), comments added later via "View more comments",
DM history (`[role=row] div[dir=auto]`), DM input (`[role=textbox][contenteditable]`).
All names and texts are made up. D1 = feed comment, D2 = type an angry message in the DM box, D3 = incoming address request in dm.html.

IMPORTANT: the DOM is modeled on Instagram, not copied from T10. Compare with extension/src selectors
(and Eden's fixtures) and align the tags/attributes if the extension misses a surface.
