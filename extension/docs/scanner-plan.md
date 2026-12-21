# Scanner work plan (T11)

The scanner is the part that runs inside the Instagram page. It finds texts, checks them in the browser, shows the
warnings, and tells the service worker (T12) what to count or report.

**In scope:** the feed, posts (popup and full page), comments, DM messages and the DM draft, with Instagram in Hebrew
and in English.
**Not now:** the Reels tab.

## How it works

```
Instagram changes the page
  -> find the texts            pageTexts.ts, with selectors.ts (T10)
  -> checked before?           resultMemory.ts: yes -> show the saved result, send nothing
  -> check the text            rule engine (T06)
  -> show a badge or warning   UI kit (T13)
  -> count it, without text    MATCH_EVENT -> service worker (T12)
```

## Steps

| # | Step | Done when | Status |
|---|---|---|---|
| 1 | **Base:** selectors that work in both languages and with our badge on the page, and the memory of results | Unit tests pass | Done |
| 2 | **Page reader:** one list of all the texts on the page, each with its source, key and badge place | Right list for the feed, popup, full page and DM. Nothing from the Reels tab. Sent messages are skipped. @usernames are taken out of the text, so a reply is checked and reported without them | Done |
| 3 | **Scan loop:** check after every page change, show badges, remove old ones, send events | 200 comments are checked once each. Moving to another chat or post leaves no old badge | Done |
| 4 | **Reports:** the Report button sends the text only after a click | A retry sends the same `submissionId` and the same data. An item can be reported once | Done |
| 5 | **DM draft:** check half a second after typing stops (it was one second; Eden cut it on 22 December 2026), and show the warning as a floating bubble that rises out of the typing row, with a tail of two circles (draftBubble.ts). It may cover the last messages, and the text in the box is never pushed aside. Badges on messages show the same label as the warning, for example "אזהרה · בינונית" | No check while typing. The warning goes away at once when the text is fixed or the box is empty, without waiting for a pause | Done |
| 6 | **Connect to T12:** get the rules, on/off, new rules without a page refresh, a notice with "retry" when there are no rules | Off means no scan and no badges. The notice does not block Instagram | Done |
| 7 | **Build:** one file without imports, and `content_scripts` in the manifest | `build:ext` gives an extension that Chrome loads | Done |
| 8 | **Browser tests** (Playwright) on a made-up page, in Hebrew and in English | `test:e2e` passes | Done |
| 9 | **Real Instagram,** with the demo accounts, in Hebrew and in English | The EXT test cases in `docs/qa/test-cases.md` are filled in | |
| 10 | **Guide:** this file becomes the guide of the scanner's flow | One guide, no separate plan | |

Steps 1 to 8 do not need Instagram. Step 9 is where we learn if the English page is really built like the Hebrew one.

## English

There are two different languages here, and they do not depend on each other:

- **The language of the text** decides the language of the warning. The rule engine already finds it.
- **The language of Instagram** changes button labels and the direction of the page. The selectors do not look for
  words, so most of them should not care.

T10 checked only the Hebrew interface. One place did depend on it: who sent a DM. The old code thought that any Latin
word in a button label is a username, so a label like "Reply" made the user's own message look like a received one.
This is fixed in step 1. The English tests use the Hebrew fixtures with English labels, so they do not replace step 9.

## Diagram

How the scanner works, from a change on the Instagram page to a badge, a count and a report.

```mermaid
flowchart TB
    classDef instagram fill:#FCE4F0,stroke:#B77D9D,color:#321345
    classDef extension fill:#EDE0FF,stroke:#A38ABB,color:#321345
    classDef backend fill:#E0F0FF,stroke:#7599B8,color:#162E50
    classDef decision fill:#321345,stroke:#BBA5DD,color:#FFFFFF

    subgraph IG["1 · Instagram page"]
        direction LR
        F["Feed captions"]
        PC["Post caption<br/>and comments"]
        DM["DM messages"]
        DR["DM draft<br/>(the typing box)"]
    end

    subgraph CS["2 · Scanner (content script)"]
        ON{"Protection on<br/>and rules loaded?"}
        RD["Read the page<br/>pageTexts.ts + selectors.ts<br/>@usernames taken out"]
        MEM{"Checked before?<br/>resultMemory.ts"}
        RE["Check the text<br/>rule engine (T06)"]
        BADGE["Badge on the text<br/>severity · Why? · Report"]
        WAIT["Wait half a second<br/>after typing stops"]
        BUB["Floating bubble<br/>3 rewrites to copy"]
    end

    subgraph SW["3 · Service worker (T12)"]
        RULES["Rules, on/off"]
        EV["MATCH_EVENT<br/>count, no text"]
        REP["SEND_REPORT<br/>text, only after a click"]
    end

    subgraph BE["4 · Server"]
        GR["GET /rules"]
        PE["POST /events"]
        PR["POST /reports"]
    end

    F --> ON
    PC --> ON
    DM --> ON
    ON -- no --> OFF["Nothing is checked<br/>reminder once per browser session"]
    ON -- yes --> RD
    RD --> MEM
    MEM -- yes --> BADGE
    MEM -- no --> RE
    RE -- matched --> BADGE
    RE -- matched --> EV
    BADGE -- "the user clicks Report" --> REP
    DR --> WAIT --> RE
    RE -- "draft matched" --> BUB
    RULES --> ON
    GR --> RULES
    EV --> PE
    REP --> PR

    class F,PC,DM,DR instagram
    class RD,RE,BADGE,WAIT,BUB,OFF extension
    class RULES,EV,REP,GR,PE,PR backend
    class ON,MEM decision
```
