# QA files: what they are and how to use them

## Render smoke tests

BeSafe CI checks the live deployment at `https://warnly.onrender.com` on pushes and pull requests.
For a manual run, select **BeSafe CI → Run workflow → render** or **all**.
The job checks database readiness, the active rules contract and caching, dashboard assets and deep links,
and the unauthenticated responses for the session and admin rules endpoints.
It uses public GET requests only. A failure can reflect an outage or a difference between the deployed
version and the branch under test. Running these checks does not deploy the branch.

With Node 24, run from the repository root:

```sh
npm ci --ignore-scripts --prefix packages/shared
npm ci --ignore-scripts --prefix docs/qa
npm run test:render --prefix docs/qa
```

**Task:** T16 · **Owner:** Eden · **Version:** 1, 18 December 2026 · **Approval:** waiting for Noa

This folder answers one question: how do we know that BeSafe (Warnly on the screen) works well and respects privacy?

| File | In one line | Who uses it |
|---|---|---|
| [`dataset.csv`](dataset.csv) | Example sentences, each with the correct answer | T17 (the runner in CI), T06 tests, the owner of T15 |
| [`test-cases.md`](test-cases.md) | Steps to check every requirement and the four demo scenarios | QA on integration day (T19) and in rehearsals |
| [`compliance-checklist.md`](compliance-checklist.md) | Privacy promises to check, and a note on Instagram's terms | QA lead, and Noa for approval |
| `README.md` | This guide | Anyone who opens the folder |

Sources: [Product Spec](https://app.notion.com/p/42955cde6d128163b708f52d7de39dfb), [Tech Design](https://app.notion.com/p/42e55cde6d1280498039cdc70fbf7559), [API contract](../api-contract.md) and the [rule engine](../../packages/rule-engine/README.md).

> [!WARNING]
> The dataset has hurtful sentences, because we need them to test the rules. They are mild and made up. All addresses, phone numbers, emails and handles are made up too.

---

## 1. `dataset.csv`

### What it is and why we need it

It is a table of sentences. Each row says if the sentence should be flagged, by which rule and how severe it is. T17 will run every sentence through the matcher and compare. This gives our two quality numbers:

- **Harmful sentences caught:** 85% or more.
- **Safe sentences flagged by mistake:** 10% or less.

### The columns

| Column | Meaning | Allowed values |
|---|---|---|
| `id` | A name that never changes | See "The IDs" |
| `text` | The sentence | Any text. It is empty only in `EDGE-EMPTY` rows |
| `language` | The language the matcher should detect | `he`, `en` |
| `source` | Where the text appears | `post`, `comment`, `dm_incoming` (the spec's "DM history"), `dm_draft` (the spec's "DM input") |
| `should_be_flagged` | The correct answer | `yes`, `no` |
| `expected_rule` | The category that should match | One of the 8 categories, or `none`. Several are joined with `\|`, highest severity first |
| `expected_severity` | The highest expected severity | `medium`, `high`, `none` |
| `notes` | Why the row is here | Free text. For a `yes` row it starts with `assumed keyword: ...` |

`low` is not used, because no category has `low` as its default severity in the spec. The test cases check it by hand.

### The IDs

| Start of the ID | What it tests | Example | Rows |
|---|---|---|---|
| `HARM` | 5 harmful sentences per category, per language | `HARM-HE-SCM-03` | 80 |
| `SAFE` | Ordinary and tricky safe sentences | `SAFE-EN-01` | 96 |
| `FORM` | 10 Hebrew keywords, 8 forms each | `FORM-01-PRE2` | 80 |
| `RED` | Personal details that must become `[REDACTED]` | `RED-ILP-01` | 12 |
| `EDGE` | Unusual texts | `EDGE-MULTI-03` | 20 |
| | | **Total** | **288** |

- **Category codes:** `HAR` harassment, `HAT` hate_speech, `THR` threats, `PER` personal_info, `GRO` grooming_signals, `SEX` sexual_content, `SLF` self_harm, `SCM` scam.
- **Form codes:** `BASE` base word, `FEM` feminine, `PLM` plural masculine, `PLF` plural feminine, `PRE1` one prefix, `PRE2` two prefixes, `MISS` common misspelling, `REP` repeated letters.
- **Redaction codes:** `ILP` Israeli phone, `INT` international phone, `EML` email, `HDL` @handle.
- **Edge codes:** `EMPTY`, `LONG`, `MIX` (Hebrew and English), `EMOJI`, `MULTI` (several rules), `NORM` (spelling tricks).

### How to run it (for T17)

1. Read the file with a real CSV parser, as UTF-8. Do not split lines by commas and do not trim the text: `EDGE-EMPTY-02` is three spaces.
2. Call `matchText(text, compiledRules, source)`.
3. Compare `matched`, `severity` and `language`.
4. Compare `expected_rule` with the **categories** in `displayCategories`, not with rule IDs. This way the file does not change when T15 chooses the rule IDs. Compare without order: when two rules have the same severity, their order depends on T15.
5. Our suggestion for the two numbers: use `HARM` rows for the catch rate and `SAFE` rows for the false alarms. Report `FORM`, `RED` and `EDGE` as separate lists of passes and misses. Otherwise 80 rows of one category would hide the other categories.

The matcher does not redact. For `RED` rows, the text we expect in the database comes after `saved text:` at the end of the notes. The report test in the backend should use it.

### How to add a row

1. Copy a row from the same group and give it the next free number. Never reuse or change an old ID.
2. Fill in all 8 columns. A `no` row gets `none` for both the rule and the severity.
3. If the text has a comma or a quote, put it inside `"..."` and write each inner quote twice.
4. Use only made-up details: `example.com`, `050-1234567`, `202-555-01xx`, `@warnly_fake_...`.
5. Keep the sentence mild. No methods of self-harm, nothing sexual about a person, and no real slurs.
6. Save as UTF-8 **without BOM**. VS Code does this. Excel may break the Hebrew and the phone numbers.

Every miss we find in testing should become a new row.

### What must be aligned with T15

T15 (the real rules) does not exist yet. The keywords in the notes are **our guess**. When `docs/rules/seed-rules.json` is ready, the owners of T15 and T16 need to check:

1. **The keywords.** Each `assumed keyword` should be in T15, or the row should change. Do not copy keywords blindly just to make the test pass.
2. **The top 10 Hebrew keywords.** We chose מטומטם, אידיוט, טיפש, דביל, מכוער, מגעיל, לוזר, סתום, עלוב and פתטי.
3. **Forms the matcher does not build.** It adds only the endings ת, ים and ות. It does not add ה, ית or יות, so `טיפש` does not catch `טיפשה`, and `אידיוט` does not catch `אידיוטית`. In 19 of the 80 `FORM` rows the notes say "T15 must list it": 10 are feminine or plural forms and 9 are misspellings.
4. **Short words that catch normal words.** The letter ו is optional in the matcher. So the keyword `סתום` also catches `סתם` ("just"), and `לוזר` also catches `לזר` ("to a stranger"). A phrase such as `אתה סתום` is safer than the single word.
5. **Apostrophes.** Phones often write `don’t` and not `don't`. The matcher sees two different words, so T15 must list both, or the matcher must treat them as the same.
6. **Severity.** We used the default severity of each category from the spec.
7. **A question about an address.** D3 expects `high`, but `personal_info` is `medium` by default. Our D3 sentence also asks to keep a secret, so it is `high` anyway. A message that asks **only** for an address needs a decision.

### What we know about the results so far

We ran the rows once through the real matcher, with the assumed keywords. This checks that the rows make sense. **It does not measure the quality of the product**, because we wrote both the sentences and the keywords.

- All 80 `HARM` rows matched, with the expected category, severity and language.
- 9 of 96 `SAFE` rows were flagged (9.4%): the jokes and look-alike words described above. If T15 also lists `מגעילה`, it becomes 10 of 96 (10.4%), which is over the target. We kept these rows on purpose, because teens really write like this.
- 20 rows were missed: the 19 forms in point 3 and the apostrophe row in point 5.
- In some short Hebrew texts with an email or a handle, the Latin letters win and the detected language is `en` (for example `RED-HDL-01`). The user would then see an English explanation for a Hebrew comment. The rows describe what the matcher does today. The team should decide if this is what we want.

---

## 2. `test-cases.md`

**What it is:** a list of manual and automatic checks, with steps and the expected result.

**Why we need it:** the spec gives every requirement a "Done when". This file turns it into something a person can do and mark as pass or fail.

**How it is built:** one table per part (extension, backend, dashboard), then D1 to D4, the edge cases from the Tech Design and the scroll test. An ID such as `TC-EXT-5-2` means the second test of requirement EXT-5. Every test starts as `Not run`.

**How to add a test:** put it under its requirement with the next number. Do not invent requirement IDs. They come only from the spec.

---

## 3. `compliance-checklist.md`

**What it is:** the privacy promises from the spec, written as items to check.

**Why we need it:** our users are teenagers. A safety product must not leak what they read and write.

**How it is built:** one section for each of the 7 privacy principles, then what is never stored, security, and Instagram's terms of use. Each item says how to check it and has a place for the proof.

**How to use it:** every item starts as `Not checked`. Change it only after a real check, and write who checked, when, and where the proof is.

## Running T17 and CI

Use Node 24. From the repository root, install once and choose a run.

```sh
npm ci --prefix packages/shared
npm ci --prefix docs/qa
npm run test:metrics --prefix docs/qa
npm test --prefix docs/qa
npm test --prefix docs/qa -- safe edge
npm test --prefix docs/qa -- harm
npm test --prefix docs/qa -- --check20
```

Combine any of harm, safe, form, red and edge. Only selected groups run.
HARM counts flagged rows (minimum 85%). SAFE counts flagged rows (maximum 10%).
These gates apply from 21 December 2026 in Israel. Exact matches also check
language, severity and unordered categories. Other differences are diagnostic.
When both HARM and SAFE are selected, the report counts true positives (TP)
and false negatives (FN) on HARM, true negatives (TN) and false positives
(FP) on SAFE. Precision is TP / (TP + FP), or N/A without positive predictions.
Recall is TP / (TP + FN), the HARM catch rate. Extra categories reduce exact
matches without changing a correct flag. FORM, RED and EDGE stay separate
from these rates. The report lists differences by category and ID.
RED checks matcher output only. Backend tests cover redaction.

The runner loads `docs/rules/seed-rules.json` (array or rules response).
Before 21 December 2026, a rate outside the target produces a warning.
From that date, a missing seed fails the regular run and prints mock results
for diagnosis. Merge T15 before expecting a passing dataset check.
The separate 20-row control always uses the mock. Invalid data or a mismatch
on any individual control row fails the check.
The --check20 regression uses the mock independently. By hand, only HAR-01
and HAR-02 match among HARM-HE-HAR and HARM-HE-HAT (2/10), and none of
SAFE-HE-01 through SAFE-HE-10 match (0/10).

In GitHub Actions, choose BeSafe CI > Run workflow > topic. Choose all, one
package, e2e, dataset, or a dataset group. Pushes and PRs run all checks,
with shared and rule-engine triggered independently on Node 22. Manual runs
reuse those same workflows. The remaining jobs use Node 24. Backend builds
both local packages and generates Prisma Client before typechecking. The
admin and extension builds include typechecking. The extension job also
checks selectors against the mock Instagram pages. Browser tests use
Chromium and the fake server. Same-repository PRs get an updated dataset
comment. Fork and Dependabot PRs can read the job summary.
