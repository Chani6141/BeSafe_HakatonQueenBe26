import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { JSDOM } from 'jsdom';
import { readPage, readPostCode, type PageText } from '../src/content/pageTexts.ts';
import { findReportUsername } from '../src/content/selectors.ts';

const load = (name: string): Document =>
  new JSDOM(readFileSync(new URL(`./fixtures/${name}.html`, import.meta.url), 'utf8')).window
    .document;

/** The parts of the list that do not depend on the elements. */
const summary = (texts: PageText[]) => texts.map(({ text, source, key }) => ({ text, source, key }));

/** Puts a badge in every place, the way the scanner will. */
const addBadges = (doc: Document, texts: PageText[]): void => {
  for (const { badgeSpot, badgePosition } of texts) {
    const badge = doc.createElement('div');
    badge.setAttribute('data-warnly-badge', '');
    badgeSpot.insertAdjacentElement(badgePosition, badge);
  }
};

const POST = [
  { text: 'Demo caption line one\nline two', source: 'post', key: 'caption:DEMOPOST' },
  // The @mention is separate from the author's profile link.
  { text: 'Great photo, look', source: 'comment' },
  { text: 'First line\nsecond line', source: 'comment' },
];

describe('author lookup on explicit report', () => {
  const authors = (items: PageText[]) =>
    items.map(item => findReportUsername(item.element, item.badgeSpot, item.source));
  for (const [fixture, path, expected] of [
    ['post-popup', '/p/DEMOPOST/', ['demo_user_2', 'demo_user_3', 'demo_user_5']],
    ['post-full-page', '/p/DEMOPOST/', ['demo_user_1', 'demo_user_2', 'demo_user_4']],
    ['feed', '/', ['demo_user_1', 'demo_user_2', 'demo_shop']],
    ['dm-thread', '/direct/t/1/', ['demo_friend', 'demo_friend']],
  ] as const) {
    it(`${fixture}: uses the author of this item even with badges present`, () => {
      const doc = load(fixture);
      const items = readPage(doc, path);
      addBadges(doc, items);
      assert.deepEqual(authors(items), expected);
    });
  }
  it('omits the name in group chats and never falls back to mentions', () => {
    const chat = load('dm-thread');
    chat.querySelector('h2')!.parentElement!.removeAttribute('href');
    assert.deepEqual(authors(readPage(chat, '/direct/t/1/')), [undefined, undefined]);
    const post = load('post-popup');
    post.querySelector('h3 a')!.removeAttribute('href');
    assert.equal(authors(readPage(post, '/p/DEMOPOST/'))[1], undefined);
  });
});

describe('post', () => {
  for (const [fixture, ids] of [
    ['post-popup', ['1004', '1006']],
    ['post-full-page', ['1003', '1005']],
  ] as const) {
    it(`${fixture}: reads the caption and the comments, with their keys`, () => {
      const texts = readPage(load(fixture), '/p/DEMOPOST/');
      assert.deepEqual(summary(texts), [
        POST[0],
        { ...POST[1], key: `comment:${ids[0]}` },
        { ...POST[2], key: `comment:${ids[1]}` },
      ]);
    });

    it(`${fixture}: reads the same list when our badges are on the page`, () => {
      const doc = load(fixture);
      const before = readPage(doc, '/p/DEMOPOST/');
      addBadges(doc, before);
      assert.deepEqual(summary(readPage(doc, '/p/DEMOPOST/')), summary(before));
    });
  }

  it('does not look for a caption in a page that is not a post', () => {
    const texts = readPage(load('post-full-page'), '/demo_user_1/');
    assert.deepEqual(texts.map(({ source }) => source), ['comment', 'comment']);
  });

  it('takes a comment once when it is on the page twice', () => {
    const doc = load('post-popup');
    const comment = doc.querySelector('a[href*="/c/1004/"]')!.closest('ul')!;
    comment.after(comment.cloneNode(true));
    assert.equal(readPage(doc, '/p/DEMOPOST/').filter(({ key }) => key === 'comment:1004').length, 1);
  });
});

describe('feed', () => {
  it('reads every caption, and an ad by its text', () => {
    assert.deepEqual(summary(readPage(load('feed'), '/')), [
      { text: 'The start of a long caption', source: 'post', key: 'caption:DEMOPOST1' },
      { text: 'Line one\nline two', source: 'post', key: 'caption:DEMOREEL2' },
      { text: 'Buy our demo product', source: 'post', key: 'caption-text:Buy our demo product' },
    ]);
  });

  it('a post opened in a popup over the feed: the popup caption gets the badge, not the one behind it', () => {
    const doc = load('feed');
    doc.body.insertAdjacentHTML('beforeend', load('post-popup').body.innerHTML);
    const captions = readPage(doc, '/p/DEMOPOST1/').filter(({ key }) => key === 'caption:DEMOPOST1');
    assert.equal(captions.length, 1);
    assert.equal(captions[0]!.text, 'Demo caption line one\nline two');
    assert.ok(captions[0]!.element.closest('[role="dialog"]'));
  });

  it('puts the badge between the username and the caption', () => {
    for (const { badgeSpot, badgePosition } of readPage(load('feed'), '/')) {
      assert.equal(badgePosition, 'beforebegin');
      assert.match(badgeSpot.previousElementSibling?.textContent ?? '', /^demo_/);
    }
  });
});

describe('reels tab', () => {
  it('reads nothing', () => {
    assert.deepEqual(readPage(load('reels'), '/reels/DEMOREEL/'), []);
  });
});

describe('dm', () => {
  const RECEIVED = [
    { text: 'Hi, how are you?', source: 'dm_incoming', key: 'dm:demo_friend:Hi, how are you?' },
    { text: '😂😂', source: 'dm_incoming', key: 'dm:demo_friend:😂😂' },
  ];

  it('reads only the messages the user received', () => {
    assert.deepEqual(summary(readPage(load('dm-thread'), '/direct/t/1/')), RECEIVED);
  });

  it('reads them on any page, for the small chat window', () => {
    assert.deepEqual(summary(readPage(load('dm-thread'), '/')), RECEIVED);
  });

  it('reads them in the English interface', () => {
    const doc = load('dm-thread');
    doc.querySelectorAll('svg[aria-label]').forEach((icon) => {
      const name = icon.getAttribute('aria-label')!.split(' ').at(-1);
      icon.setAttribute('aria-label', `Reply to message from ${name}`);
    });
    assert.deepEqual(summary(readPage(doc, '/direct/t/1/')), RECEIVED);
  });

  it('gives no key in a group chat, where there is no username', () => {
    const doc = load('dm-thread');
    doc.querySelector('h2')!.parentElement!.removeAttribute('href');
    assert.deepEqual(readPage(doc, '/direct/t/1/').map(({ key }) => key), [null, null]);
  });

  it('puts the badge under the message', () => {
    const doc = load('dm-thread');
    const texts = readPage(doc, '/direct/t/1/');
    for (const { element, badgeSpot, badgePosition } of texts) {
      assert.equal(badgePosition, 'afterend');
      assert.equal(badgeSpot.getAttribute('role'), 'article');
      assert.ok(badgeSpot.contains(element));
    }
    addBadges(doc, texts);
    assert.deepEqual(summary(readPage(doc, '/direct/t/1/')), RECEIVED);
  });
});

describe('post code', () => {
  it('reads it from the address of a post or a reel', () => {
    assert.equal(readPostCode('/p/ABC_1-2/'), 'ABC_1-2');
    assert.equal(readPostCode('/reel/ABC/'), 'ABC');
    assert.equal(readPostCode('/demo_user/p/ABC/'), 'ABC');
    assert.equal(readPostCode('/p/ABC/c/111/'), 'ABC');
    assert.equal(readPostCode('/demo_user/'), null);
    assert.equal(readPostCode('/direct/t/1/'), null);
  });
});
