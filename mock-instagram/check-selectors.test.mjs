// Runs the REAL extension/src/content/selectors.ts (T10) against the mock pages.
// From the repo root:  node --test mock-instagram/check-selectors.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.join(here, '..', 'extension');
const { JSDOM } = createRequire(path.join(ext, 'package.json'))('jsdom');
const S = await import(pathToFileURL(path.join(ext, 'src/content/selectors.ts')).href);
const load = async (f) => (await JSDOM.fromFile(path.join(here, f))).window.document;

test('feed: captions and post codes', async () => {
  const caps = S.findFeedCaptions(await load('feed.html'));
  assert.equal(caps.length, 3);
  assert.equal(caps[0].text, 'סיימתי את הפרויקט של הכיתה! 🎉');
  assert.deepEqual(caps.map((c) => c.postCode), ['Cdemo123', 'Cdemo456', 'Cdemo789']);
});

test('post popup: caption, comments and badge spots', async () => {
  const doc = await load('post.html');
  const root = S.findPostRoot(doc);
  assert.equal(root.parentElement.getAttribute('role'), 'dialog');
  assert.equal(S.findCaption(root).text, 'סיימתי את הפרויקט של הכיתה! 🎉');
  const comments = S.findComments(root);
  assert.deepEqual(comments.map((c) => c.id), ['1001', '1002', '1003', '1004', '1005']);
  assert.ok(comments[2].text.startsWith('דנה את מטומטמת'));
  for (const c of comments) assert.ok(S.findCommentBadgeSpot(c.element));
});

test('DM: messages, direction, draft and chat user', async () => {
  const doc = await load('dm.html');
  const msgs = S.findDmMessages(doc);
  assert.equal(msgs.length, 6);
  assert.deepEqual(msgs.map((m) => m.incoming), [true, false, true, false, true, true]);
  assert.equal(S.findMyUsername(doc), 'chani.demo');
  assert.equal(S.findDmUser(doc), 'demo_friend');
  assert.ok(S.findDmDraft(doc));
});