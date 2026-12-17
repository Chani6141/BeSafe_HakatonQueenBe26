# @besafe/rule-engine

The shared rule matcher (T06). It checks a text against the safety rules and says
whether it is harmful, how severe, and why. The browser extension and the admin
dashboard both use this same code, so they always give the same answer.

It has no network or database code. It runs in the browser and in Node.

## How it works

1. `compileRules(rules)` builds the search patterns once per rules version.
2. `matchText(text, compiledRules, source)` checks a text and returns a `MatchResult`.

Before matching, the text is cleaned by `normalize`: lowercase, `0/1/@` become `o/i/a`,
niqqud is removed, final Hebrew letters are unified, and letters repeated 3+ times
collapse to one. Hebrew keywords also match with up to two prefixes (ו ה ש ב ל מ כ),
the endings ת / ים / ות, and with or without the letter ו. Words must stand alone
(`מלך` is not flagged, `idiotic` does not match `idiot`).

## Usage

```ts
import { compileRules, matchText } from '@besafe/rule-engine';

// 1. when the rules arrive (GET /rules): compile once and keep the result
const compiled = compileRules(rulesResponse.items);

// 2. for every text: check it
const result = matchText('אתה אידיוט', compiled, 'comment');
// { matched: true, severity: 'high', category: 'harassment',
//   language: 'he', hasSelfHarm: false,
//   displayCategories: [{ category: 'harassment', severity: 'high', explanations: ['עלבון חמור'] }],
//   matchedRuleIds: ['harass_2'], explanations: ['עלבון חמור'], alternatives: [] }
```

### For the extension (content script)

Compile when the rules are loaded from the cache, then call `matchText` on every post,
comment and DM. Use `'post'`, `'comment'` or `'dm_incoming'` for text the user reads,
and `'dm_draft'` for what the user is typing.

### For the dashboard (test box)

Call `matchText(text, compiled, 'comment')` on the text typed in the rules editor.

## Result rules

- Highest severity first; ties follow the order of the rules.
- `explanations` come in the language of the text, in severity order.
- `language` is the detected text language, even without a match.
- Render `displayCategories[0]` first (the support card whenever self-harm matches). Use “Show more” for `displayCategories.slice(1)` when nonempty. Each category appears once, with its highest severity and all its explanations. Top-level category and severity retain the reporting order.
- Only drafts with `hasSelfHarm: false` can receive `alternatives` from the winning rule.

## Commands

```
npm ci            # install
npm run typecheck # types, plus a check that they match packages/shared
npm run build     # build to dist/
npm test          # unit tests
```

The types in `src/types.ts` mirror `packages/shared`. The file
`tests/contract.typecheck.ts` makes `npm run typecheck` fail if they ever differ.
To run it locally, install the shared package once: `cd packages/shared && npm ci`.
