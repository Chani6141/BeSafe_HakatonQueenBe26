// T22: the author of a caption or comment, for the watchlist (only on a severe sexual offense).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { JSDOM } from 'jsdom';
import { findAuthor, findCaption, findComments, findFeedCaptions, findPostRoot } from '../src/content/selectors.ts';

const load = (name: string): Document =>
  new JSDOM(readFileSync(new URL(`./fixtures/${name}.html`, import.meta.url), 'utf8')).window.document;

describe('findAuthor', () => {
  for (const [fixture, caption, comments] of [
    ['post-popup', 'demo_user_2', ['demo_user_3', 'demo_user_5']],
    ['post-full-page', 'demo_user_1', ['demo_user_2', 'demo_user_4']],
  ] as const) {
    it(`${fixture}: the caption's and every comment's author`, () => {
      const root = findPostRoot(load(fixture));
      assert.equal(findAuthor(findCaption(root)!.element), caption);
      assert.deepEqual(findComments(root).map(({ element }) => findAuthor(element)), comments);
    });
  }

  it('feed: the author of each post', () => {
    const authors = findFeedCaptions(load('feed')).map(({ element }) => findAuthor(element));
    assert.deepEqual(authors, ['demo_user_1', 'demo_user_2', 'demo_shop']);
  });

  it('no profile link: null', () => {
    const doc = new JSDOM('<div><span dir="auto">text</span></div>').window.document;
    assert.equal(findAuthor(doc.querySelector('span')!), null);
  });
});
