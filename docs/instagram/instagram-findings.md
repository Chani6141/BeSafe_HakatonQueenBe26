# Where the text is on Instagram

**Task:** T10 · **Checked:** 12 and 13 December 2026, Instagram on a computer, Hebrew interface

This page explains three things:

1. Where the warning badge goes.
2. How we find each text on the page.
3. What to remember, so we do not check the same comment twice.

The code is in [`selectors.ts`](../../extension/src/content/selectors.ts).

**Notes for the team are in colored boxes:** 🟣 purple for Maayan, 🟢 green for Noa.

For now we support only the Hebrew interface. English comes later.

## The short version

- **All 4 texts can be read:** captions, comments, DM messages and the DM draft.
- **Instagram has different HTML in different places:** the main feed, a post in a popup, a post in a full page and the Reels tab. The code handles all of them.
- **The badge goes under the username,** for captions and for comments. The places in the design do not always have enough room.
- **Remember comments by their id, not by their element.** Instagram can delete an element and build it again.

---

## 1. Where the badge goes

> The badges are only a demo. We added them in our own browser. These posts were not really flagged, and the marked comments are invented.

> [!IMPORTANT]
> 🟣 **Maayan (T13): the rules in short**
>
> | Where | Right place |
> |---|---|
> | **Caption** | Own line, under the username and above the text |
> | **Comment or reply** | The same: own line, under the username and above the text |
> | **DM message** | Own line, under the message. There is no username above each message |
> | **DM draft** | Above the text box, as in your design |
>
> **Size in all the pictures:** 22 px high, 12 px font.
>
> **What we need from you:**
> 1. Is the place under the username OK for captions and comments?
> 2. Can the small badge size be part of the UI kit?

The pictures show why each place is wrong or right.

### Caption: not between Share and Save

![Wrong: the badge covers the Share button. Right: the badge is above the caption](images/post-buttons-wrong-right.png)

- **Why it is wrong:** in a full page the free space there is only 8 to 83 px. Even the small badge needs 68 px for "אזהרה" and 103 px for "אזהרה חמורה".
- **Why the new place is right:** it has a full line, and it is clear that the warning is about the text.

### Caption: not at the end

![Wrong: the badge is at the end of a long caption. Right: the badge is at the start](images/post-long-caption-wrong-right.png)

- **Why it is wrong:** the badge touches the text. In a long caption the user sees it only after scrolling, when they have already read the text.
- **Why the new place is right:** the user sees the warning before reading.

### Comment: not next to Reply

![Wrong: the badge is cut. Right: the badge is under the username](images/comment-translation-wrong-right.png)

- **Why it is wrong:** in a full page and on the Reels tab, a comment in another language has one more button: "הצגת התרגום". Only 38 to 97 px are left, so the badge is cut at the edge. Without this button the badge fits, but it is tight.
- **Why the new place is right:** there is always a full line, the user sees the warning before reading, and the rule is the same as for captions.

### DM: not next to a long message

In the small chat window, 3 buttons appear next to the message when the mouse is on it: emoji, reply and more. This picture is a drawing, not a real chat.

![Wrong: the badge covers the 3 buttons. Right: the badge is under the message](images/dm-small-window-wrong-right.png)

- **Why it is wrong:** after a long message and the 3 buttons, only 24 px are left.
- **Why the new place is right:** nothing is covered. In the full chat page there is room next to the message too, but one place for both is simpler.

### How it looks: warning and serious warning

| | Popup | Full page |
|---|---|---|
| **Warning** | ![Warning in a popup](images/popup-warning.png) | ![Warning in a full page](images/full-page-warning.png) |
| **Serious warning** | ![Serious warning in a popup](images/popup-serious-warning.png) | ![Serious warning in a full page](images/full-page-serious-warning.png) |

### Good to know

- **The badge moves the text down:** 33 px in a full page, and up to 51 px in a popup or in the feed. This happens only when there is a warning. In a post with many warnings, the list of comments gets longer.
- **On the Reels tab** the caption is on top of the video. The same rule works there: the username moves up and the badge goes between them.

---

## 2. How we find each text

### The file `selectors.ts`

**Its purpose:** to read the HTML of the Instagram page in the browser and find where each text is. "Where" means the **element** in the HTML, not a point on the screen.

**What is in it:**

| Part | What it does |
|---|---|
| **Selectors** | Patterns that say which element to look for |
| **Find functions** | Find the captions, comments, DM messages and the DM draft that are on the page right now |
| **Badge functions** | Find the place for the badge of a caption or a comment |

**What we get for each text:**

- `text`: what is written. We use it to check if it is harmful.
- `element`: where it is on the page. We use it to place the badge.
- For a comment, also its `id`. For a caption in the feed, also the post code.

The file only reads. It does not decide what is harmful, change the page, save or send anything.

### Implementation details

#### The selectors

All of them are in the `SELECTORS` object at the top of the file.

**Posts and captions**

- **`popupPost`**\
  Finds a post that is open in a popup.\
  We use it to read the popup and not the page behind it.
- **`popupCaption`**\
  Finds the caption in a popup.\
  It is the only `<h1>` in the post.
- **`feedPost`**\
  Finds each post in the main feed.\
  We look for the caption and the post code inside it.
- **`feedCaption`**\
  Finds the caption of a post in the main feed.\
  If the caption is long, this is only the part that is on the page.
- **`reelCaption`**\
  Finds the caption on top of a video in the Reels tab.\
  The caption is inside a button, because a click on it opens the full text.

**Comments**

- **`commentLink`**\
  Finds the date link of a comment, with `/c/` in its address.\
  The comment id is in this address, so this is how we find each comment.
- **`textSpan`**\
  Finds a `span` that holds text, like the text of a comment.\
  The username is in a span like this too, so `findCommentText` picks the right one.

**DM**

- **`dmMessage`**\
  Finds one message in a chat.\
  The quote above a reply is outside this element, so we do not read it.
- **`dmText`**\
  Finds the text inside a message.\
  One big emoji has a different structure, so the code has a second way to find it.
- **`dmMessageGroup`**\
  Finds a message together with the buttons next to it.\
  We need the buttons to know who sent the message.
- **`labeledIcon`**\
  Finds an icon that has a label.\
  The label of a message button has the username of the sender.
- **`menuLink`**\
  Finds the Explore link in Instagram's side menu.\
  From there we find the link to the user's own profile.
- **`dmComposer`**\
  Finds the box where the user types a message.\
  The text in this box is the draft.

#### The functions

**Read text**

- **`readText`**\
  Reads the text of an element the way a person sees it.\
  It keeps line breaks and also reads emoji that are images.

**Find posts, captions and comments**

- **`findPostRoot`**\
  Returns the part of the page that we need to read: the open popup, the Reels comments, or the main page.\
  Call it first, and pass the result to `findCaption` and `findComments`.
- **`findCaption`**\
  Returns the caption of the open post, in a popup or in a full page.\
  If the post has no caption, it returns `null`.
- **`findFeedCaptions`**\
  Returns the captions of all the posts that are on the feed page right now.\
  Each one also has its post code. An ad has no post code, so it is `null`.
- **`findReelCaptions`**\
  Returns the captions that are on the Reels tab right now.\
  Each one belongs to a different video.
- **`findComments`**\
  Returns all the comments and open replies that are on the page right now, each with its id.\
  There is no limit on the number. A comment with no text, like a GIF, is skipped.
- **`readCommentId`**\
  Takes the comment id from the date link.\
  If it is a reply, it returns the id of the reply and not of the comment above it.

**Find DM texts**

- **`findDmMessages`**\
  Returns the messages that are on the page right now, each with `incoming`.\
  `incoming` is `true` for a received message, `false` for a sent one, and `null` when we cannot tell.
- **`findMyUsername`**\
  Returns the username of the person who uses Instagram now, from the side menu.\
  `findDmMessages` uses it to know which messages the user sent.
- **`findDmDraft`**\
  Returns the box and the text that is in it now, before it is sent.\
  If the box is empty the text is empty, and if no chat is open it returns `null`.
- **`findDmUser`**\
  Returns the username of the other person, from the top of the chat.\
  We use it in the key of a message. If there is no profile link, it returns `null`.

**Find the badge place**

- **`findCaptionBadgeSpot`**\
  Gets the element of a caption and returns the element that comes right after the badge.\
  This puts the badge on its own line, between the username and the caption.
- **`findCommentBadgeSpot`**\
  Does the same for a comment or a reply.\
  It works in a popup, in a full page and in Reels.

**Helper functions**

These are used only inside the file. Other files cannot call them.

- **`readPostCode`**\
  Takes the post code from the links of a feed post.\
  If there is no such link, like in an ad, it returns `null`.
- **`findCommentText`**\
  Starts from the date link of a comment and finds its text.\
  It has one way for a popup and one way for a full page, because their HTML is different.
- **`isIncoming`**\
  Looks for the user's own username in the labels next to a message.\
  If it is there, the user sent the message. If information is missing, it returns `null`.
- **`readUsername`**\
  Takes the username from a profile link: `/demo_friend/` gives `demo_friend`.\
  If the link is not a profile link, it returns `null`.
- **`climbToSiblingOf`**\
  Goes up from the text until it reaches the element that is next to the username.\
  The badge functions use it to find the line between the username and the text.
- **`withText`**\
  Puts an element and its text together in one result.\
  If there is no text, it returns `null`, so we skip empty elements.

### What stays the same and what changes

We checked this to know what the code can trust.

| | What | What we do |
|---|---|---|
| ✅ **Stays the same** | The comment id and the post code | Use them as keys (part 4) |
| ✅ **Was the same in every post we checked** | The structure. For example, every comment has a date link with its id | Build the selectors on it |
| ⚠️ **Depends on the screen** | Where the caption is: feed, popup, full page or Reels | Look in a different way on each screen |
| ❌ **Changes** | The element. Instagram can delete it and build a new one | Find it again, and do not use it as a key |
| ❌ **Changes** | The place in the list, when new comments load | Do not count on it |
| ❌ **Changes** | The HTML `id` of a DM message | Do not use it. Build a key from the username and the text (part 4) |
| ❌ **Can change** | CSS class names and button labels | Do not use them |

The structure is not a promise. If Instagram changes it, we fix only this file.

### What we do not use

We do not use CSS class names. Instagram creates them automatically and they change.

We also do not need button labels to find a text. They still help us understand the page, so here they are.

### Button labels in Hebrew

| Button | Popup | Full page |
|---|---|---|
| **Reply** | `השב/השיבי` | `השב/השיבי` |
| **Likes on a comment** | `940 לייקים` | `940 לייקים` |
| **Show replies** | `עיין/עייני בתשובות (4)` | `הצגה של כל 4 התשובות` |
| **Show translation** | `הצגת התרגום` | `הצגת התרגום` |
| **Load more comments** | An icon named `טעינת תגובות נוספות` | No button. They load when you scroll |

What we learn from this:

- **The number of buttons changes.** In a full page and on the Reels tab, the translation button can come after Reply. This is one reason not to put the badge there.
- **The same button can have two labels.** "Show replies" is different in a popup and in a full page.
- **Some labels have a male and a female form**, like `השב/השיבי`. Another account may see only one of them. We did not check this.

So the code does not use the words on the buttons. The only thing we read from a label is the username next to a DM message, to know who sent it.

### Comments

Every comment has a date. The date is a link, and the link has the comment id:

```html
<a href="/p/POST_CODE/c/COMMENT_ID/"><time>1d</time></a>
```

This is our starting point in both layouts. From there:

| | Popup | Full page |
|---|---|---|
| **Comment container** | One `<li>` for each comment | No special tag |
| **Text** | The only `span[dir="auto"]` in the `<li>` | The `span[dir="auto"]` in the row after the date |
| **Username** | In an `<h3>` | In the same row as the date |
| **More comments load** | With a button | When you scroll |

**Popup example:**

```html
<li>
  <h3>demo_user</h3>
                                                <!-- the badge goes here -->
  <span dir="auto">This is the comment</span>   <!-- we read this -->
  <a href="/p/POST_CODE/c/111/"><time>1d</time></a>
  <button>940 likes</button>
  <button>Reply</button>
</li>
```

**Full page example:**

```html
<div>
  <span dir="auto">demo_user</span>
  <span dir="auto"><a href="/p/POST_CODE/c/111/"><time>1d</time></a></span>
</div>
                                                         <!-- the badge goes here -->
<div><span dir="auto">This is the comment</span></div>   <!-- we read this -->
<div>
  <div role="button">940 likes</div>
  <div role="button">Reply</div>
</div>
```

The examples are shorter than the real HTML.

**Replies** are found in the same way. They are on the page only after the user opens them.

**Reels tab:** the comments open in a side panel. The HTML is like in a full page.

**A link to one comment** (`/p/POST_CODE/c/COMMENT_ID/`) opens a full page, but its HTML is like in a popup.

**A comment that is only a GIF** has no text, so the code skips it.

### Captions

Instagram shows the caption like a first comment, but it has no comment id.

- **Popup:** the caption is the only `<h1>` in the post.
- **Full page:** it has no special tag. We find the date that is **not** a link. The caption comes right after that row.
- **Main feed:** the caption is under the action buttons, in `span[dir="auto"] > div > span[dir="auto"]`.
- **Reels tab:** the caption is on top of the video, in a `div[dir="auto"]` inside a button.

**A long caption in the feed is cut.** It ends with "... עוד". The rest of the text is **not on the page** until the user opens it. In one post we had 116 characters before and 569 after. So we can check only the visible part, and we must check again when the user opens the rest.

**On the Reels tab the full caption is on the page**, also when the user sees only part of it.

**A post with no caption** is fine: the code returns nothing.

### DM messages

```html
<div role="button">Quoted message</div>       <!-- the quote in a reply: skip it -->
<div role="article">
  <div role="presentation">                   <!-- the bubble -->
    <span dir="auto"><div dir="auto">This is the message</div></span>
  </div>
</div>
```

- **A reply shows the old message too.** The quote is outside `role="article"`, so we do not read it again.
- **Emoji are images.** We read the emoji from the image's `alt`.
- **One big emoji has no bubble.** The code handles this too.
- **We know who sent each message.** The buttons next to a message have labels like "להשיב להודעה מאת demo_friend". We look only for the username in the label, so this does not depend on the language. If it is the user's own username, the user sent the message.
- **The top of the chat has a link to the other person's profile.** We use the username from this link in the key (part 4).

**Received, sent or draft?** The API contract has two sources for DM texts:

| Text | What our code returns | Source in the contract |
|---|---|---|
| A message the user **received** | `incoming: true` | `dm_incoming` |
| A message the user is **typing** | `findDmDraft` | `dm_draft` |
| A message the user already **sent** | `incoming: false` | None. Skip it |
| We could not tell | `incoming: null` | Do not send an event |

The right time to warn the user about their own message is the draft, before they send it. The plan is to check about 1 second after typing stops, so a message that is sent faster than that gets no warning. Noa (T11): should we also check when the user presses Enter or Send?

### The DM draft

```html
<div role="textbox" contenteditable="true">
  <p>First line<br>Second line 😀</p>
</div>
```

- **Emoji are normal text here**, not images like in messages.
- **A new line is a `<br>`.** If we use `textContent`, the lines stick together: `First lineSecond line`. Our `readText()` keeps them apart.
- **The box stays the same element** after a message is sent. It only becomes empty.
- We only read the box. We never write in it.

---

## 3. What happens when you scroll

This answers the open question in the Tech Design.

| Where | What Instagram does |
|---|---|
| **Comments** | Adds new ones. The old elements stay and are not reused |
| **Replies, closed and opened again** | Deletes the elements and builds new ones. The comment ids stay the same |
| **Posts in the main feed** | Keeps only about 8 posts on the page. When you scroll back, the same post is a new element |
| **DM messages** | Keeps only about 8 to 17 messages on the page. Scrolling removes some and builds others |
| **A DM you just sent** | Is built twice in about half a second |

So an element is not a good way to remember a text. The same comment can come back as a new element.

---

## 4. How not to check the same text twice (T11)

> [!TIP]
> 🟢 **Noa (T11): please add a `Map` next to the `WeakMap`**
>
> The T11 plan has only a `WeakMap`. It remembers the result for an **element**. But Instagram deletes elements and builds new ones for the same text, and then the result is lost.
>
> **What goes wrong without the `Map`:**
> 1. The user closes and opens the replies of a comment.
> 2. Instagram builds new elements for the same replies.
> 3. The `WeakMap` does not know them, so we check them again.
> 4. We send the event again, and the dashboard counts one bad comment twice.
>
> **What we ask for:** a `Map` that remembers the result by a **key** that does not change, like the comment id.
>
> **Who creates the key?** For comments, Instagram creates the id and we only **read** it from the page. We do not invent a new id. We add a word before it, like `comment:`, and use it as the key in **our** `Map`.
>
> **Is it the same id when the comment is built again?** Yes. The element is new, but Instagram gives the same comment the same id.
>
> **What about DM messages?** Their `id` changes, so we do not use it. We build our own key from the other person's username and the text.

### Comments: how to prevent checking twice

**The problem:** one harmful comment can be counted twice in the dashboard.

1. A reply is harmful. We check it, show a badge and send an event. The dashboard shows **1**.
2. The user closes the replies and opens them again. Instagram deletes the elements and builds new ones.
3. It is the same reply, but the code sees a new element and thinks it is a new reply.
4. We check it again and send another event. The dashboard shows **2**, but there is only one harmful reply.

The same thing happens when the user closes a post and opens it again.

**The solution:** remember the comment by its **id**, not by its element. Instagram gives the same comment the same id, also when the element is new.

| | What it remembers | When the reply is built again |
|---|---|---|
| **`WeakMap`** | "I checked this element" | ❌ The element is new, so it does not know it |
| **`Map`** | "I checked comment `111`" | ✅ The id is still `111`, so it knows it |

When the id is already in the `Map`, and the text and the rules did not change, we show the badge again. We do not check the comment again or send another event. The dashboard still shows **1**.

**What this does not solve:** a page refresh clears the `Map`, so the same comment can be counted again after a refresh.

### DM messages: what we do when the `id` changes

**The problem:** when you scroll in a chat, Instagram deletes messages and builds them again. The same message then gets a new HTML `id`.

**The solution:** we do not use this `id`. We build a key from two things that stay the same: **the other person's username** and **the text of the message**.

| | Before scrolling | After scrolling | |
|---|---|---|---|
| **HTML `id`** | `_r_ed_` | `_r_k2_` | ❌ Changed |
| **Username** | `demo_friend` | `demo_friend` | ✅ The same |
| **Text** | `Hi, how are you?` | `Hi, how are you?` | ✅ The same |
| **Our key** | `dm:demo_friend:Hi, how are you?` | `dm:demo_friend:Hi, how are you?` | ✅ The same |

The key is the same, so we show the badge again. We do not check the message again or send another event.

**Why not only the text?** The same text can be in two chats, and these are two different events.

**Where is the username?** In the link at the top of the chat. The function `findDmUser` returns it.

### Who creates what

| Part | Who creates it | Example |
|---|---|---|
| **Comment id** | Instagram. We read it from the comment's link | `111` |
| **Post code** | Instagram. We read it from the post's link or the address | `POST_CODE` |
| **Username in a chat** | Instagram. We read it from the link at the top of the chat | `demo_friend` |
| **The word before it** | Us. It shows the type, so two types never mix | `comment:` |
| **The `Map`** | Us. Instagram does not know about it | `byKey` |
| **`eventId`** | Us. A random id that we send to our server | `a-random-id` |

**Example for a comment:**

```text
Link on the page:   /p/POST_CODE/c/111/
We read:            111              (Instagram's id)
We add the type:    comment:111      (our key)
```

A reply has two ids in its link: `/c/111/r/222/`. Use the second one, `222`. The function `findComments` already returns the right id.

**When Instagram gives no id that stays the same,** we build the whole key from the text. This happens for DM messages (with the username), ads and captions on the Reels tab.

**`eventId` is not the key.** The key finds a saved result on the page and is never sent. The `eventId` is sent to our server, and it does not show which comment it was.

### What is the key, and why

| Text | Key | Why this key |
|---|---|---|
| **Comment or reply** | `comment:111` | The id is in the comment's link. It stays the same when the element is new |
| **Caption in the feed or in a post** | `caption:POST_CODE` | The code is in the post's link. The same post has the same key in the feed, in a popup and in a full page |
| **Caption of an ad, or on the Reels tab** | `caption-text:the text` | An ad has no link to a post. On the Reels tab a few videos are loaded together, and the address shows only the code of the current one |
| **DM message** | `dm:demo_friend:the text` | A message has no id that stays the same, so we use the other person's username and the text |
| **DM draft** | No key | It changes all the time. Check it about 1 second after typing stops |

**Do not use as a key:**

- **The element.** It can be deleted and built again.
- **The `id` in the HTML of a message**, like `_r_ed_`. It changes. We saw 13 of 13 change.
- **The place in the list**, like "comment number 3". New comments move it.
- **Only the text of a comment.** Two people can write the same word, and these are two different events.

### What to save for each key

| Save | Why |
|---|---|
| `text` | To see if the text changed: a comment was edited, or the user opened "... עוד" |
| `rulesVersion` | To check again when the rules change |
| `matchedRuleIds` | This is the result. Show the badge again without checking. An empty list means "checked, and it is fine" |
| `eventId` | To not send the same event twice, and to use the same id if the user presses Report |

Save the texts that are fine too. Most comments are fine, so this saves most of the work.

### In code

```ts
interface SavedResult {
  text: string;
  rulesVersion: number; // use the type from the API contract (T01)
  matchedRuleIds: string[];
  eventId: string | null; // null when nothing matched
}

const byElement = new WeakMap<Element, SavedResult>(); // already in the T11 plan
const byKey = new Map<string, SavedResult>(); // new

byKey.set('comment:111', {
  text: 'the comment text',
  rulesVersion: 4,
  matchedRuleIds: ['rule-7'],
  eventId: 'a-random-id',
});
```

**Why keep both?** The `WeakMap` is a quick first check for an element that is still on the page. The `Map` is for an element that is new.

### Special cases

- **The user opens "... עוד".** The text changed, so check again. If the same rules match, keep the old `eventId` and do not send another event.
- **The same post in the feed and in a popup** has one key but two texts: the feed shows the short one. Do not delete the `eventId` when the short text has no match, or opening the post again will send a second event.
- **Two equal messages in one chat** have the same key. Both show the badge, and we send one event.
- **A message you just sent** is built twice in about half a second. The key stops a second event.
- **The small chat window:** the address there is not the chat's address, so we do not use the chat id. The username is at the top of the chat in both places. The function `findDmUser` returns it, and the key is the same in the small window and in the full page.
- **Group chats:** `incoming` worked in one chat that has no link to a profile, probably a group. There is no username for the key there. If `findDmUser` returns `null`, use only the `WeakMap` and do not make a key.

### The steps

```text
A new element appears on the page
  → read the text and make the key
  → is the key saved, with the same text and the same rules version?
      yes → show the saved result. Do not check and do not send an event
      no  → check the text, save the result, and show a badge if needed
```

### Example: 200 comments

1. The page opens with about 15 comments. We check 15.
2. The user scrolls and 15 more are added. We check only the new 15.
3. The user opens the replies. We check them once.
4. The user closes and opens the replies again. They are new elements, but the ids are saved. We show the badges again, check nothing and send nothing.

**Privacy:** keep this list only in the page's memory. Do not save it to disk and do not send it. It disappears when the page is refreshed.

---

## 5. What we checked

| Check | Result |
|---|---|
| Comments in a popup, 10 posts | 407 of 407 found. One more was only a GIF, and we skipped it |
| Comments in a full page, 3 posts | 110 of 110 |
| Comments on the Reels tab | 14 of 14 |
| Captions in the main feed, with 4 ads | 19 of 19 |
| Captions on the Reels tab | Found for 5 of 6 videos. We did not check if the sixth has a caption |
| DM messages, small window and full page | 6 of 6 and 11 of 11, with emoji |
| Who sent each DM message | 16 of 16 match the side of the message on the screen |
| DM draft | Read correctly: 3 lines with emoji |
| The badge under the username of a comment | Fits for 133 of 133 comments: popup 21, full page 96 (54 with a translation button), Reels 16 |
| A post with no caption | Works in a popup and in a full page |

### Not checked yet

- A post with no comments at all
- Group chats with many people
- The Hebrew labels on another account
- The real badge from the UI kit. We used a demo badge

**Later:** Instagram in English.

The tests for this file are explained in [`extension/test`](../../extension/test/README.md).

Instagram can change its HTML at any time. If something stops working, start with `selectors.ts`.

## 6. Decisions for the team

- 🟣 **Maayan (T13):** the place and size of the badge. See the purple box in part 1.
- 🟢 **Noa (T11):** adding the `Map`. See the green box in part 4.
