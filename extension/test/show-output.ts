/**
 * Prints what selectors.ts reads from each example page in test/fixtures.
 * The tests only say "passed" or "failed". This shows the texts themselves.
 *
 * Run it from the extension folder: npm run show
 *
 * Some terminals show Hebrew letters in reverse order. The text itself is correct.
 */
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import {
  findCaption,
  findComments,
  findDmDraft,
  findDmMessages,
  findDmUser,
  findFeedCaptions,
  findPostRoot,
  findReelCaptions,
} from '../src/content/selectors.ts';

const show = (label: string, text: string): void => {
  console.log(`  ${label}: ${JSON.stringify(text)}`);
};

for (const page of ['post-popup', 'post-full-page', 'feed', 'reels', 'dm-thread']) {
  const html = readFileSync(new URL(`./fixtures/${page}.html`, import.meta.url), 'utf8');
  const doc = new JSDOM(html).window.document;
  const post = findPostRoot(doc);
  console.log(`\n=== ${page} ===`);

  const caption = findCaption(post);
  if (caption) show('caption', caption.text);
  for (const { postCode, text } of findFeedCaptions(doc)) {
    show(`feed caption (post ${postCode ?? 'none, this is an ad'})`, text);
  }
  for (const { text } of findReelCaptions(doc)) show('reel caption', text);
  for (const { id, text } of findComments(post)) show(`comment ${id}`, text);

  const user = findDmUser(doc);
  if (user) show('chat with', user);
  for (const { text, incoming } of findDmMessages(doc)) {
    show(incoming === null ? 'message' : incoming ? 'received message' : 'sent message', text);
  }
  const draft = findDmDraft(doc);
  if (draft) show('draft', draft.text);
}
