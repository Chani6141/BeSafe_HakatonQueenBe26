# mock-instagram (T18)

An offline page that looks like Instagram, for testing the extension without depending on Instagram.
All names and texts are made up (Hebrew and English).

## Run locally

From the repository root:

```sh
npx serve mock-instagram
```

Then open the address it prints (usually http://localhost:3000).

## Pages

| Page | What it checks |
| --- | --- |
| `feed.html` | Feed captions (`findFeedCaptions`) and post codes from the post links. |
| `post.html` | Post popup: caption, comments with ids, badge spots. The "View more comments" button adds a comment after load, to test late content. |
| `dm.html` | DM history with incoming and sent messages, the DM draft box, the chat username. Includes a message that asks for an address and phone, in Hebrew and English. |

The HTML follows the selectors in `extension/src/content/selectors.ts` (T10), so the extension needs no code change.

## Check the selectors

From the repository root (run `npm ci` in `extension/` once, jsdom comes from there):

```sh
node --test mock-instagram/check-selectors.test.mjs
```

It runs the real selector functions on the three pages. If Instagram's layout changes and `selectors.ts` is updated, update the pages and run this again.

## Testing with the extension

For local development only, allow `http://localhost:3000/*` for the content script in your own build. Do not commit that change.