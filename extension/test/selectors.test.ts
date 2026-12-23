import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { JSDOM } from 'jsdom';
import {
  findCaption,
  findCaptionBadgeSpot,
  findCommentBadgeSpot,
  findComments,
  findDmDraft,
  findDmMessages,
  findDmUser,
  findDraftWarningSpot,
  findFeedCaptions,
  findMyUsername,
  findPostRoot,
  findReelCaptions,
  readCommentId,
  readText,
} from '../src/content/selectors.ts';

const load = (name: string): Document =>
  new JSDOM(readFileSync(new URL(`./fixtures/${name}.html`, import.meta.url), 'utf8')).window
    .document;

/** The part of the page that holds only this comment. */
const commentBlock = (text: Element, root: Element): Element => {
  const count = (element: Element): number => findComments(element).length;
  let block = text;
  while (block.parentElement && block !== root && count(block.parentElement) <= 1) {
    block = block.parentElement;
  }
  return block;
};

const COMMENT_TEXTS = ['Great photo, @demo_friend look', 'First line\nsecond line'];

for (const [fixture, ids] of [
  ['post-popup', ['1004', '1006']],
  ['post-full-page', ['1003', '1005']],
] as const) {
  describe(fixture, () => {
    const root = findPostRoot(load(fixture));

    it('reads the caption', () => {
      assert.equal(findCaption(root)?.text, 'Demo caption line one\nline two');
    });

    it('reads only the comment texts, with their ids', () => {
      const comments = findComments(root);
      assert.deepEqual(comments.map((comment) => comment.text), COMMENT_TEXTS);
      assert.deepEqual(comments.map((comment) => comment.id), ids);
    });

    it('puts the caption badge between the username and the caption', () => {
      const caption = findCaption(root)!.element;
      const spot = findCaptionBadgeSpot(caption);
      assert.ok(spot.contains(caption));
      assert.match(spot.previousElementSibling?.textContent ?? '', /demo_user/);
    });

    it('puts each comment badge between its own username and its text', () => {
      for (const comment of findComments(root)) {
        const spot = findCommentBadgeSpot(comment.element);
        assert.equal(readText(spot), comment.text);
        assert.match(spot.previousElementSibling?.textContent ?? '', /^demo_/);
      }
    });

    it('reads the same caption and comments when our badges are on the page', () => {
      const page = findPostRoot(load(fixture));
      const addBadge = (spot: Element): void => {
        const badge = spot.ownerDocument.createElement('div');
        badge.setAttribute('data-warnly-badge', '');
        spot.insertAdjacentElement('beforebegin', badge);
      };
      addBadge(findCaptionBadgeSpot(findCaption(page)!.element));
      findComments(page).forEach((comment) => addBadge(findCommentBadgeSpot(comment.element)));

      assert.equal(findCaption(page)?.text, 'Demo caption line one\nline two');
      assert.deepEqual(findComments(page).map((comment) => comment.text), COMMENT_TEXTS);
    });

    it('finds a new comment that loads while scrolling, and keeps the old ones', () => {
      const page = findPostRoot(load(fixture));
      const last = commentBlock(findComments(page).at(-1)!.element, page);
      const added = last.cloneNode(true) as Element;
      added.querySelectorAll('a[href*="/c/"]').forEach((link) => {
        link.setAttribute('href', '/p/DEMOPOST/c/9999/');
      });
      last.after(added);
      findComments(page).at(-1)!.element.textContent = 'A new comment';

      const comments = findComments(page);
      assert.deepEqual(comments.map((comment) => comment.id), [...ids, '9999']);
      assert.deepEqual(comments.map((comment) => comment.text), [...COMMENT_TEXTS, 'A new comment']);
    });

    it('gives the same id when a comment is deleted and built again', () => {
      const page = findPostRoot(load(fixture));
      const before = findComments(page);
      for (const comment of before) {
        const block = commentBlock(comment.element, page);
        block.replaceWith(block.cloneNode(true));
      }
      const after = findComments(page);
      assert.deepEqual(after.map((comment) => comment.id), before.map((comment) => comment.id));
      assert.deepEqual(after.map((comment) => comment.text), COMMENT_TEXTS);
      after.forEach((comment, i) => assert.notEqual(comment.element, before[i]!.element));
    });

    it('reads emoji in a caption and in a comment, as text and as an image', () => {
      const page = findPostRoot(load(fixture));
      const withEmoji = 'Nice 😀 <img alt="🔥">';
      findCaption(page)!.element.innerHTML = withEmoji;
      findComments(page)[0]!.element.innerHTML = withEmoji;
      assert.equal(findCaption(page)?.text, 'Nice 😀 🔥');
      assert.equal(findComments(page)[0]?.text, 'Nice 😀 🔥');
    });

    it('returns no caption and no comments when they are removed', () => {
      const empty = load(fixture);
      findCaption(findPostRoot(empty))!.element.remove();
      empty.querySelectorAll('a[href*="/c/"]').forEach((link) => link.remove());
      assert.equal(findCaption(findPostRoot(empty)), null);
      assert.deepEqual(findComments(findPostRoot(empty)), []);
    });
  });
}

describe('feed', () => {
  const doc = load('feed');

  it('reads every caption, with the post code or null for an ad', () => {
    assert.deepEqual(
      findFeedCaptions(doc).map(({ text, postCode }) => [text, postCode]),
      [
        ['The start of a long caption', 'DEMOPOST1'],
        ['Line one\nline two', 'DEMOREEL2'],
        ['Buy our demo product', null],
      ],
    );
  });

  it('puts the badge between the username and the caption', () => {
    for (const caption of findFeedCaptions(doc)) {
      const spot = findCaptionBadgeSpot(caption.element);
      assert.match(spot.previousElementSibling?.textContent ?? '', /^demo_/);
    }
  });
});

describe('feed, after the user opens "... more"', () => {
  it('reads the full caption from the same element', () => {
    const doc = load('feed');
    const before = findFeedCaptions(doc)[0]!;
    before.element.textContent = 'The start of a long caption, and now the rest of it';
    const after = findFeedCaptions(doc)[0]!;
    assert.equal(after.text, 'The start of a long caption, and now the rest of it');
    assert.equal(after.element, before.element);
    assert.equal(after.postCode, before.postCode);
  });
});

describe('reels', () => {
  const doc = load('reels');

  it('reads the caption', () => {
    assert.deepEqual(findReelCaptions(doc).map((caption) => caption.text), ['Demo reel caption']);
  });

  it('puts the caption badge between the username and the caption', () => {
    const spot = findCaptionBadgeSpot(findReelCaptions(doc)[0]!.element);
    assert.match(spot.previousElementSibling?.textContent ?? '', /demo_user_1/);
  });

  it('reads comments from the side panel', () => {
    assert.deepEqual(
      findComments(findPostRoot(doc)).map((comment) => comment.text),
      ['A comment in English', 'תגובה לדוגמה'],
    );
  });

  it('puts each comment badge under the username, also when there is a translation button', () => {
    for (const comment of findComments(findPostRoot(doc))) {
      const spot = findCommentBadgeSpot(comment.element);
      assert.equal(readText(spot), comment.text);
      assert.match(spot.previousElementSibling?.textContent ?? '', /^demo_/);
    }
  });
});

describe('comment id', () => {
  const idOf = (href: string): string | null => {
    const link = new JSDOM('').window.document.createElement('a');
    link.setAttribute('href', href);
    return readCommentId(link);
  };

  it('uses the reply id when there is one', () => {
    assert.equal(idOf('/p/DEMOPOST/c/111/'), '111');
    assert.equal(idOf('/p/DEMOPOST/c/111/r/222/'), '222');
    assert.equal(idOf('/demo_user/'), null);
  });
});

describe('dm-thread', () => {
  const doc = load('dm-thread');

  it('reads messages with emoji, without the quoted message', () => {
    assert.deepEqual(
      findDmMessages(doc).map((message) => message.text),
      ['Hi, how are you?', 'See you soon 😀', 'This is my reply', '😂😂', '❤️'],
    );
  });

  it('knows which messages the user received and which the user sent', () => {
    assert.equal(findMyUsername(doc), 'demo_me');
    assert.deepEqual(
      findDmMessages(doc).map((message) => message.incoming),
      [true, false, false, true, false],
    );
  });

  it('does not guess who sent a message when the side menu is missing', () => {
    const page = load('dm-thread');
    page.querySelector('a[href="/explore/"]')!.remove();
    assert.deepEqual(new Set(findDmMessages(page).map((message) => message.incoming)), new Set([null]));
  });

  describe('in the English interface', () => {
    const inEnglish = (label: (name: string, i: number) => string): Document => {
      const page = load('dm-thread');
      page.querySelectorAll('svg[aria-label]').forEach((icon, i) => {
        const name = icon.getAttribute('aria-label')!.split(' ').at(-1)!;
        icon.setAttribute('aria-label', label(name, i % 3));
      });
      return page;
    };
    const incoming = (page: Document) => findDmMessages(page).map((message) => message.incoming);
    const withName = (name: string, i: number): string =>
      ['Add reaction to', 'Reply to', 'See more options for'][i] + ` message from ${name}`;

    it('knows who sent each message', () => {
      assert.deepEqual(incoming(inEnglish(withName)), [true, false, false, true, false]);
    });

    it('knows it also in a group chat, where there is no profile link', () => {
      const group = inEnglish(withName);
      group.querySelector('h2')!.parentElement!.removeAttribute('href');
      assert.deepEqual(incoming(group), [true, false, false, true, false]);
    });

    it('does not guess when the labels have no username', () => {
      const page = inEnglish((_name, i) => ['React', 'Reply', 'More options'][i]!);
      assert.deepEqual(new Set(incoming(page)), new Set([null]));
    });
  });

  it('reads the draft with its line breaks', () => {
    assert.equal(findDmDraft(doc)?.text, 'First draft line\nSecond draft line 😀');
  });

  it('puts the draft warning above the row with the box and its buttons', () => {
    const box = doc.querySelector('[role="textbox"]')!;
    assert.equal(findDraftWarningSpot(box), doc.querySelector('.composer-row'));
  });

  it('puts the draft warning right above the box when there are no buttons around it', () => {
    const page = load('dm-thread');
    for (const button of page.querySelectorAll('.composer-row > [role="button"]')) button.remove();
    const box = page.querySelector('[role="textbox"]')!;
    assert.equal(findDraftWarningSpot(box), box.parentElement);
  });

  it('reads the username of the person in the chat', () => {
    assert.equal(findDmUser(doc), 'demo_friend');
    assert.equal(findDmUser(load('feed')), null);
  });

  it('reads the username when the name is also above the first message, without a link', () => {
    // Measured on real Instagram, 21 December 2026: a second h2, closer to the messages.
    const page = load('dm-thread');
    const card = page.createElement('div');
    card.innerHTML = '<h2><span>Demo Friend</span></h2><span>demo_friend · Instagram</span>';
    page.querySelector('[role="group"]')!.before(card);
    assert.equal(findDmUser(page), 'demo_friend');
  });

  it('returns no username when the chat has no profile link', () => {
    const group = load('dm-thread');
    group.querySelector('h2')!.parentElement!.removeAttribute('href');
    assert.equal(findDmUser(group), null);
  });
});
