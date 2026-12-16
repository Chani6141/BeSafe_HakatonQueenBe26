# Tests for `selectors.ts`

These tests check that [`selectors.ts`](../src/content/selectors.ts) reads the right texts from an Instagram page.

They do not open Instagram. They run on small example pages that are saved in this folder.

## What is in this folder

| File | What it is |
|---|---|
| `selectors.test.ts` | The tests |
| `show-output.ts` | A script that prints the texts we read from each example page |
| `fixtures/` | The example pages |

## How to run

You need Node 22.18 or newer. Run these commands from the `extension` folder:

```powershell
npm install
npm test
npm run show
```

- **`npm install`**: run it once. It installs `jsdom`, which lets us read an HTML page without a browser.
- **`npm test`**: runs the tests. ✔ means passed and ✖ means failed.
- **`npm run show`**: prints the texts themselves. Use it to see what the code reads.

Some terminals show Hebrew letters in reverse order. The text itself is correct.

## The example pages (fixtures)

A fixture is a small HTML page that we saved for the tests. We have 5 pages, one for each Instagram screen:

| Page | Instagram screen | What is on the page | Where it comes from |
|---|---|---|---|
| `post-popup.html` | A post in a popup | 1 caption and 3 comments. One comment is only a GIF | Real HTML, cleaned. The GIF comment was added by hand |
| `post-full-page.html` | A post in a full page | 1 caption and 2 comments | Real HTML, cleaned |
| `feed.html` | The main feed | 3 captions: a long one, a short one and an ad | Written by hand |
| `reels.html` | The Reels tab | 1 caption and 2 comments. One has a translation button | Written by hand |
| `dm-thread.html` | A chat | 5 messages, received and sent, and a draft | Written by hand |

"Written by hand" means that we looked at the structure on real Instagram and wrote a small copy of it.

All the names and texts are invented. The pages have no design, so they do not look like Instagram in a browser.

## What we test on each page

There are 30 tests.

### Post in a popup and post in a full page (8 tests on each page)

| We check that | How |
|---|---|
| We read the caption | The text is exactly what is on the page, with its line break |
| We read only the comments | We get 2 comments with the right text and id. Buttons, likes and the GIF comment are not included |
| The caption badge is in the right place | Between the username and the caption |
| Each comment badge is in the right place | Between that comment's username and its text |
| We find a new comment after scrolling | The test adds a comment to the page. We find it, and the old ones are still there |
| The id stays the same | The test deletes each comment and builds it again. The element is new and the id is the same |
| We read emoji | The test adds one emoji as text and one as an image. We read both |
| Nothing breaks when there is no text | The test removes the caption and the comments. We get "nothing" and no error |

### Main feed (3 tests)

| We check that | How |
|---|---|
| We read every caption | We get 3 captions. Each post has its post code, and the ad has none |
| The badge is in the right place | Between the username and the caption |
| We read a caption after "... more" | The test makes the caption longer. We read the full text from the same element |

### Reels (4 tests)

| We check that | How |
|---|---|
| We read the caption | The text on top of the video |
| The caption badge is in the right place | Between the username and the caption |
| We read the comments | 2 comments from the side panel |
| Each comment badge is in the right place | Under the username, also when there is a translation button |

### Chat (6 tests)

| We check that | How |
|---|---|
| We read the messages | 5 messages with emoji. The quoted message inside a reply is not read again |
| We know who sent each message | Received messages are `true` and sent messages are `false` |
| We do not guess | When we cannot find the user's own username, we get `null` |
| We read the draft | The text in the box before it is sent, with its line break |
| We find the other person's username | From the link at the top of the chat |
| A chat with no profile link | We get `null` and no error |

### Comment id (1 test, no page)

A link to a reply has two ids. We check that we use the id of the reply.

## What the tests do not check

- **Real scrolling and clicking.** The tests change the saved page to copy what Instagram does.
- **If Instagram changed its HTML.** Check this on the real site, also before the demo.
- **If a text is harmful.** This is the rule matcher (T06).
- **If we check or count the same text twice.** This is the scanner (T11).
- **How the badge looks.** This is the UI kit (T13).

We checked the same selectors on real Instagram. The results are in [`instagram-findings.md`](../../docs/instagram/instagram-findings.md).
